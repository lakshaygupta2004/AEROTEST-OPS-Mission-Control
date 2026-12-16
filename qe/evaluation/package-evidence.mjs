import { readFile, writeFile, mkdir, readdir, stat, realpath } from "node:fs/promises";
import { resolve, join, relative, isAbsolute, sep, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { parseEnv } from "node:util";
import { zipSync, unzipSync, strToU8 } from "fflate";

const root = fileURLToPath(new URL("../", import.meta.url));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const workflows = [
  "15d6c1e7-1672-4e2e-aaf4-402a20b2762c",
  "45790cff-f4f1-4a6c-a29a-7fb25f1f232e",
  "71d02720-2fb2-4df3-bfab-b14c1ba1b423",
  "5362978a-f29d-46f6-b463-47ffaecdb7f1",
];
const forbiddenNames = /^(?:\.env(?!\.example$)|\.git$|node_modules$|\.runtime$|profile$|.*\.(?:pem|key|p12|pfx)$)/i;
const allowedExtensions = new Set([".md", ".txt", ".log", ".json", ".jsonl", ".js", ".mjs", ".html", ".css", ".xml", ".png", ".jpg", ".jpeg", ".svg", ".zip", ".diff", ".webm", ".yml", ".yaml", ".woff", ".woff2"]);
export function assertSafeName(name) {
  if (!name || name.includes("\\") || name.startsWith("/") || name.split("/").some((part) => !part || part === "." || part === ".." || forbiddenNames.test(part))) throw Error("Unsafe bundle entry name.");
}
export function scanSecrets(bytes, secrets, label) {
  const text = Buffer.from(bytes).toString("utf8");
  if (secrets.some((secret) => text.includes(secret))) throw Error("A configured secret was found; packaging stopped for " + label);
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) throw Error("Private key material is forbidden in evidence packages.");
}
export function verifyBundle(bytes) {
  const entries = unzipSync(bytes);
  if (!entries["bundle-manifest.json"]) throw Error("Missing package manifest.");
  const manifest = JSON.parse(new TextDecoder().decode(entries["bundle-manifest.json"]));
  for (const [name, entry] of Object.entries(manifest.files)) {
    assertSafeName(name);
    if (!entries[name] || entries[name].length !== entry.bytes || sha(entries[name]) !== entry.sha256) throw Error("Package entry mismatch: " + name);
  }
  if (Object.keys(entries).some((name) => name !== "bundle-manifest.json" && !manifest.files[name])) throw Error("Unmanifested bundle entry.");
  return manifest;
}
export async function main(argv = process.argv.slice(2)) {
  const get = (name) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
  if (!argv.includes("--package") || !get("--recording") || !get("--benchmark")) throw Error("Use --package --recording DIR --benchmark DIR [--secrets-file PRIVATE_ENV]; no publication is performed.");
  const canonicalRoot = await realpath(root);
  async function within(directory) {
    const resolved = await realpath(resolve(root, directory));
    if (!resolved.startsWith(canonicalRoot + sep)) throw Error("Evidence input must be inside qe.");
    return resolved;
  }
  const recording = await within(get("--recording"));
  const benchmark = await within(get("--benchmark"));
  let secrets = [];
  if (get("--secrets-file")) {
    const values = parseEnv(await readFile(resolve(get("--secrets-file")), "utf8"));
    secrets = Object.entries(values).filter(([key, value]) => /PASSWORD|SECRET|TOKEN|API_KEY/i.test(key) && value.length >= 8).map(([, value]) => value);
  }
  const entries = {}, inventory = {};
  let total = 0;
  async function add(file, name) {
    assertSafeName(name);
    const size = (await stat(file)).size;
    if (size > 250 * 1024 * 1024 || total + size > 750 * 1024 * 1024) throw Error("Evidence package exceeds the bounded size limit.");
    const bytes = await readFile(file);
    scanSecrets(bytes, secrets, name);
    if (name.endsWith(".zip")) {
      const nested = unzipSync(bytes);
      let inflated = 0;
      for (const [entry, content] of Object.entries(nested)) {
        assertSafeName(entry);
        inflated += content.length;
        if (inflated > 150 * 1024 * 1024) throw Error("Nested trace archive exceeds inspection bounds.");
        scanSecrets(content, secrets, name + "/" + entry);
      }
    }
    if (entries[name]) throw Error("Duplicate package entry.");
    total += bytes.length;
    inventory[name] = { bytes: bytes.length, sha256: sha(bytes) };
    entries[name] = [new Uint8Array(bytes), { level: [".webm", ".zip", ".png", ".jpg"].includes(extname(name)) ? 0 : 1 }];
  }
  async function tree(source, target) {
    const canonical = await realpath(source);
    if (!canonical.startsWith(canonicalRoot + sep)) throw Error("Evidence tree escapes qe.");
    for (const item of await readdir(source, { withFileTypes: true })) {
      if (item.isSymbolicLink()) throw Error("Symlink evidence is not packaged.");
      if (forbiddenNames.test(item.name)) continue;
      const file = join(source, item.name), name = target + "/" + item.name;
      if (item.isDirectory()) await tree(file, name);
      else if (item.isFile() && (allowedExtensions.has(extname(item.name)) || item.name === ".env.example")) await add(file, name);
    }
  }
  for (const name of ["README.md", "ARCHITECTURE.md", "DEMO.md", "EVALUATION.md", "SUBMISSION.md", "THIRD-PARTY.md", "PREPARATION-CHECKLIST.md", "package.json", "package-lock.json", "playwright.config.js", ".env.example"])
    await add(join(root, name), "framework/" + name);
  await tree(join(root, "examples"), "framework/examples");
  await add(join(root, "evaluation", "AUTOMATED-BENCHMARK.md"), "evaluation/AUTOMATED-BENCHMARK.md");
  for (const id of workflows) await tree(join(root, "workflows", id), "evidence/workflows/" + id);
  await tree(join(root, "evaluation", "results", "preparation-fresh-20261216", "regression"), "evidence/fresh-regression");
  await tree(join(root, "evaluation", "results", "baseline-local-2026-12-16T05-29-33-019Z"), "evidence/prior-baseline-repeats");
  for (const name of ["summary.json", "ai-measurements.json", "safety-demonstration.json"]) await add(join(root, "evaluation", "results", name), "evaluation/" + name);
  await tree(benchmark, "evaluation/automated-authoring");
  await tree(recording, "walkthrough");
  await add(join(root, "..", ".github", "workflows", "qe-checklist.yml"), "ci/qe-checklist.yml");
  const links = {
    sourceBranch: "https://github.com/lakshaygupta2004/AEROTEST-OPS-Mission-Control/tree/feature/checklist-playwright-20261216/qe",
    verifiedCI: "https://github.com/lakshaygupta2004/AEROTEST-OPS-Mission-Control/actions/runs/49730943920",
    testedCodeCommit: "7f54ca5f3f3d07c9f64fff00178c41390bb7193c",
    note: "Previously verified hosted run; do not label as a new CI execution. Any newer run is documented separately.",
  };
  if (get("--ci-evidence")) {
    const ciPath = await within(get("--ci-evidence"));
    const ciBytes = await readFile(ciPath);
    if (ciBytes.length > 16000) throw Error("CI reference is too large.");
    scanSecrets(ciBytes, secrets, "ci/preparation-run.json");
    let reference;
    try { reference = JSON.parse(ciBytes.toString("utf8")); }
    catch { throw Error("CI reference must be valid JSON."); }
    if (!/^https:\/\/github\.com\/lakshaygupta2004\/AEROTEST-OPS-Mission-Control\/actions\/runs\/\d+$/.test(reference.runUrl || "") ||
        !/^[0-9a-f]{40}$/.test(reference.headSha || "") || !["success", "failure", "cancelled"].includes(reference.conclusion))
      throw Error("Expected a scoped actual CI run reference.");
    links.preparationRun = reference;
  }
  const intro = "ASSISTANT-LED CHECKLIST PREPARATION\n\nThis package contains real synthetic application evidence, a recorded assistant-led walkthrough, and an AUTOMATED authoring comparison. It is not evidence of the user's independent personal presentation or human manual-authoring effort. Those remain pending.\n\nFresh regression is under evidence/fresh-regression. Historical approvals, generated execution, original failures and the single approved repair rerun are under evidence/workflows, with original timestamps. Never relabel replayed evidence as fresh execution.\n\nThe framework folder contains setup notes and actual examples, not a complete source checkout. Clone the repository branch in ci/links.json for runnable framework/tool sources and npm ci. Open the walkthrough player from its folder. Serve Playwright HTML reports with Playwright show-report if browser local-file restrictions interfere. Use npx playwright show-trace for trace.zip.\n\nThe bundle manifest hashes every included file. This local package may contain machine paths in real runner evidence; it is not automatically uploaded to GitHub. No credentials/configured secrets were found by the packaging scan. Public synthetic fixture passwords are not real accounts.\n";
  for (const [name, text] of [["README.txt", intro], ["ci/links.json", JSON.stringify(links, null, 2)]]) {
    const bytes = strToU8(text); inventory[name] = { bytes: bytes.length, sha256: sha(bytes) }; entries[name] = bytes;
  }
  const manifest = { version: 1, createdAt: new Date().toISOString(), scope: "Assistant-led preparation; only synthetic data; no independent-human completion claim", fresh: ["evidence/fresh-regression", "evaluation/automated-authoring", "walkthrough"], historical: ["evidence/workflows", "evidence/prior-baseline-repeats", "ci/links.json"], pendingHumanItems: ["Genuine manual-authoring baseline", "Individual presentation and independent explanation"], configuredSecretScan: get("--secrets-file") ? "performed; values never included" : "not requested", files: inventory };
  entries["bundle-manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  const bytes = zipSync(entries, { level: 1 });
  const verified = verifyBundle(bytes);
  const folder = join(root, "deliverables", "checklist-preparation-" + new Date().toISOString().replace(/[:.]/g, "-"));
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "checklist-preparation.zip"), bytes);
  await writeFile(join(folder, "bundle-manifest.json"), JSON.stringify(verified, null, 2));
  await writeFile(join(folder, "archive-sha256.txt"), sha(bytes) + "  checklist-preparation.zip\n");
  console.log(JSON.stringify({ folder, fileCount: Object.keys(inventory).length, bytes: bytes.length, sha256: sha(bytes), verified: true, pendingHumanItems: manifest.pendingHumanItems }, null, 2));
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
