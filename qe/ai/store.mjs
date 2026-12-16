import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const qeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const hash = data => crypto.createHash('sha256').update(data).digest('hex');
export const jsonBytes = data => JSON.stringify(data, null, 2) + '\n';
export function writeNew(file, data) { fs.writeFileSync(file, typeof data === 'string' ? data : jsonBytes(data), { flag: 'wx', mode: 0o600 }); }
export function workflowPath(id, root = qeRoot) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid workflow ID');
  const target = path.join(root, 'workflows', id);
  if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) throw new Error('Workflow symlinks are forbidden');
  return target;
}
export function newWorkflow(root = qeRoot) {
  const id = crypto.randomUUID(); const dir = workflowPath(id, root);
  fs.mkdirSync(dir, { recursive: true });
  return { id, dir };
}
export function readLedger(dir) {
  const file = path.join(dir, 'ledger.jsonl');
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean); let prev = null;
  return lines.map(line => {
    const entry = JSON.parse(line); const { entryHash, ...data } = entry;
    if (data.previousHash !== prev || hash(JSON.stringify(data)) !== entryHash) throw new Error('Approval ledger integrity failure');
    prev = entryHash; return entry;
  });
}
export function record(dir, event) {
  const entries = readLedger(dir);
  const data = { sequence: entries.length, time: new Date().toISOString(), ...event, previousHash: entries.at(-1)?.entryHash || null };
  const entry = { ...data, entryHash: hash(JSON.stringify(data)) };
  fs.appendFileSync(path.join(dir, 'ledger.jsonl'), JSON.stringify(entry) + '\n', { mode: 0o600 });
  return entry;
}
export function readVerified(dir, filename, expectedHash) {
  if (path.basename(filename) !== filename) throw new Error('Unsafe artifact path');
  const file = path.join(dir, filename);
  if (fs.lstatSync(file).isSymbolicLink()) throw new Error('Artifact symlinks are forbidden');
  const bytes = fs.readFileSync(file);
  if (hash(bytes) !== expectedHash) throw new Error('Artifact changed after creation or approval; generate and approve a new candidate');
  return bytes.toString('utf8');
}
export function verifiedScenario(dir, exactHash, requireReview = true) {
  const entry = readLedger(dir).find(e => e.type === 'artifact' && e.kind === 'scenario' && e.hash === exactHash);
  if (!entry || requireReview && !entry.reviewed) throw new Error('Explicit human scenario selection is required; use review --select before approval');
  const envelope = JSON.parse(readVerified(dir, entry.file, entry.hash));
  if (entry.reviewed) {
    const original = verifiedScenario(dir, entry.sourceHash, false);
    if (original.entry.reviewed || original.entry.file !== 'proposal.json') throw new Error('Reviewed scenario must preserve its original AI proposal provenance');
  }
  return { entry, envelope };
}
export function requireApproval(dir, kind, exactHash) {
  const entries = readLedger(dir);
  if (!entries.some(e => e.type === 'approval' && e.kind === kind && e.hash === exactHash)) throw new Error(`Human approval required for exact ${kind} hash ${exactHash}`);
}
export function approve(dir, kind, exactHash) {
  if (!['scenario', 'candidate', 'repair'].includes(kind) || !/^[a-f0-9]{64}$/.test(exactHash)) throw new Error('Approval requires kind and exact 64-character SHA-256 hash');
  const source = readLedger(dir).find(e => e.type === 'artifact' && e.kind === kind && e.hash === exactHash);
  if (!source) throw new Error('Hash does not identify a reviewable artifact');
  readVerified(dir, source.file, source.hash);
  if (kind === 'scenario') verifiedScenario(dir, exactHash);
  if (source.planFile) readVerified(dir, source.planFile, source.planHash);
  if (source.diffFile) readVerified(dir, source.diffFile, source.diffHash);
  if (source.patchFile) readVerified(dir, source.patchFile, source.patchHash);
  if (source.scenarioHash) { verifiedScenario(dir, source.scenarioHash); requireApproval(dir, 'scenario', source.scenarioHash); }
  if (readLedger(dir).some(e => e.type === 'approval' && e.kind === kind && e.hash === exactHash)) throw new Error('This exact artifact was already approved');
  return record(dir, { type: 'approval', kind, hash: exactHash, approvedBy: 'explicit-human-cli', artifactId: source.id || null });
}
export function artifact(dir, kind, file, extra = {}) {
  const bytes = fs.readFileSync(path.join(dir, file));
  return record(dir, { type: 'artifact', kind, file, hash: hash(bytes), ...extra });
}
