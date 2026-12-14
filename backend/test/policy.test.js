import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { authorize, own, air, trusted, flatten } from "../policy.js";
const c = {
  id: "KEY-1",
  selected: true,
  priority: "P1",
  severity: "S2",
  check: "load",
  expected: "",
};
const b = { url: own, approved: true, cases: [c] };
test("public scope is restricted to a fixed homepage", () => {
  assert.equal(authorize(b, false).origin, own);
  for (const url of [
    air,
    "http://127.0.0.1",
    own + "/private",
    own + "?token=x",
    own + ".example.com",
  ])
    assert.throws(() => authorize({ ...b, url }, false));
});
test("rejects empty, mismatched, unapproved and duplicate steps", () => {
  for (const patch of [
    { cases: [] },
    { approved: false },
    { cases: [c, c] },
    { filters: { severity: ["S1"] } },
    { cases: [{ ...c, check: "manual" }] },
  ])
    assert.throws(() => authorize({ ...b, ...patch }, false));
});
test("device signatures bind the exact plan", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const der = publicKey.export({ type: "spki", format: "der" });
  const env = { DEVICE_SHA256: createHash("sha256").update(der).digest("hex") };
  const time = Date.now();
  const signature = sign(
    "sha256",
    Buffer.from(JSON.stringify({ time, data: b })),
    { key: privateKey, dsaEncoding: "ieee-p1363" },
  ).toString("base64");
  const request = { ...b, time, signature, device: der.toString("base64") };
  assert.ok(trusted(request, env));
  assert.ok(!trusted({ ...request, url: air }, env));
  assert.ok(!trusted(request, {}));
});
test("Jira paragraphs preserve separate lines", () =>
  assert.equal(
    flatten({ type: "paragraph", content: [{ text: "Given a page" }] }),
    "Given a page\n",
  ));
