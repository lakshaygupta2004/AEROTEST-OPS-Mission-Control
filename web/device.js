const api = new URL(
  "api/control",
  document.querySelector("meta[name=api]").content,
).href;
const db = new Promise((ok, fail) => {
  const r = indexedDB.open("aerotest-mc", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("records");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => fail(r.error);
});
export async function store(method, ...args) {
  const tx = (await db).transaction("records", "readwrite");
  const r = tx.objectStore("records")[method](...args);
  return new Promise((ok, fail) => {
    tx.oncomplete = () => ok(r.result);
    tx.onabort = () => fail(tx.error);
  });
}
const base64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
export async function hash(bytes) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
async function device() {
  let key = await store("get", "device");
  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    await store("put", key, "device");
  }
  return {
    der: await crypto.subtle.exportKey("spki", key.publicKey),
    privateKey: key.privateKey,
  };
}
export async function fingerprint() {
  return hash((await device()).der);
}
export async function call(data, signal) {
  const { der, privateKey } = await device();
  const time = Date.now();
  const signature = base64(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      privateKey,
      new TextEncoder().encode(JSON.stringify({ time, data })),
    ),
  );
  const r = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: signal || AbortSignal.timeout(36000),
    body: JSON.stringify({ ...data, device: base64(der), time, signature }),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "API returned " + r.status,
    );
  return data.action === "execute" ? r : r.json();
}
export async function health() {
  const r = await fetch(api, { signal: AbortSignal.timeout(10000) });
  return (await r.json()).status === "ok";
}
