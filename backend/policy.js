import { createHash, verify, createPublicKey } from "node:crypto";
export const own = "https://aerotest-mission-ui.vercel.app";
export const air = "https://www.air.irctc.co.in";
export function trusted(body, env = process.env) {
  try {
    const { device, time, signature, ...data } = body;
    if (
      !env.DEVICE_SHA256 ||
      !Number.isSafeInteger(time) ||
      Math.abs(Date.now() - time) > 60000
    )
      return false;
    const der = Buffer.from(device, "base64");
    if (createHash("sha256").update(der).digest("hex") !== env.DEVICE_SHA256)
      return false;
    const key = createPublicKey({ key: der, type: "spki", format: "der" });
    return verify(
      "sha256",
      Buffer.from(JSON.stringify({ time, data })),
      { key, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64"),
    );
  } catch {
    return false;
  }
}
export function authorize(b, operator, env = process.env) {
  if (
    !b.approved ||
    !Array.isArray(b.cases) ||
    !b.cases.length ||
    b.cases.length > 12
  )
    throw Error("Review 1–12 checks before executing.");
  const u = new URL(b.url);
  const permitted = [
    own,
    ...(operator
      ? (env.ALLOWED_ORIGINS || "").split(",").map((v) => v.trim())
      : []),
  ];
  if (
    !permitted.includes(u.origin) ||
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    (!operator && u.pathname !== "/")
  )
    throw Error(
      "Target requires a paired device and an approved HTTPS origin.",
    );
  const ids = new Set();
  for (const c of b.cases) {
    if (
      !/^[A-Z0-9_-]{1,70}$/.test(c.id) ||
      ids.has(c.id) ||
      !/^P[0-4]$/.test(c.priority) ||
      !/^S[1-5]$/.test(c.severity)
    )
      throw Error("Invalid case identity or classification.");
    ids.add(c.id);
    if (
      !c.selected ||
      !["load", "title", "text", "flight"].includes(c.check) ||
      typeof c.expected !== "string" ||
      c.expected.length > 240 ||
      (["text", "title"].includes(c.check) && !c.expected.trim())
    )
      throw Error("Invalid or unmapped check.");
    if (
      c.check === "flight" &&
      (!operator ||
        u.href !== air + "/" ||
        !b.flightApproval ||
        env.AEROTEST_LIVE_SEARCH_ENABLED !== "true" ||
        env.AEROTEST_LIVE_LOGIN_POPUP_ENABLED !== "true" ||
        b.cases.length !== 1)
    )
      throw Error(
        "Pre-booking needs separate approval, live flags and an isolated run.",
      );
    for (const k of ["priority", "severity", "kind", "status"]) {
      const values = b.filters?.[k];
      if (
        values?.length &&
        (!Array.isArray(values) || !values.includes(c[k] || "Unexecuted"))
      )
        throw Error("Case outside approved scope.");
    }
  }
  return u;
}
export function flatten(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  return (
    (node.text || "") +
    (node.content || []).map(flatten).join("") +
    (["paragraph", "heading", "hardBreak"].includes(node.type) ? "\n" : "")
  );
}
