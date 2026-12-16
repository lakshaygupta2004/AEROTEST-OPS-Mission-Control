import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { collectEvidence } from './evidence.mjs';
import { diagnose } from './workflow.mjs';
import { qeRoot, newWorkflow, writeNew, hash, record, artifact } from './store.mjs';

const datasets = [
  { directory: 'wrong-total', spec: 'wrong-total.spec.js', variant: 'wrong-total', groundTruth: 'app-defect' },
  { directory: 'stale-locator', spec: 'stale-locator.spec.js', variant: 'missing-locator', groundTruth: 'test-script' },
];
function containedFile(root, file) {
  const resolved = fs.realpathSync(file);
  const relative = path.relative(root, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !fs.statSync(resolved).isFile() || fs.lstatSync(file).isSymbolicLink()) throw new Error('Evidence file escaped its approved synthetic dataset');
  return resolved;
}
export async function diagnoseReport(options) {
  if (options.liveAI === options.mock) throw new Error('Choose exactly one of --live-ai or --mock');
  if (typeof options.report !== 'string') throw new Error('--report is required');
  const root = options.root || qeRoot;
  const requested = path.resolve(root, options.report);
  const dataset = datasets.find(item => requested === path.join(root, 'evidence', item.directory, 'report.json'));
  if (!dataset) throw new Error('Only qe/evidence/wrong-total/report.json or qe/evidence/stale-locator/report.json may be diagnosed');
  const sourceDir = path.dirname(requested);
  const expectedReal = path.join(fs.realpathSync(root), 'evidence', dataset.directory);
  if (fs.realpathSync(sourceDir) !== expectedReal) throw new Error('Synthetic evidence directory cannot be redirected');
  const sourceReport = containedFile(expectedReal, requested);
  if (fs.statSync(sourceReport).size > 12000000) throw new Error('Report exceeds safety cap');
  const raw = JSON.parse(fs.readFileSync(sourceReport, 'utf8'));
  let traceCount = 0;
  const inspectAttachments = suite => {
    for (const spec of suite.specs || []) for (const test of spec.tests || []) for (const result of test.results || []) for (const attachment of result.attachments || []) {
      if (attachment.name !== 'trace') continue;
      if (++traceCount > 8 || !attachment.path) throw new Error('Synthetic dataset must contain one to eight actual trace archives');
      containedFile(expectedReal, path.resolve(attachment.path));
    }
    for (const child of suite.suites || []) inspectAttachments(child);
  };
  for (const suite of raw.suites || []) inspectAttachments(suite);
  if (!traceCount) throw new Error('An actual trace archive is required for imported diagnosis');
  const evidence = collectEvidence(sourceDir, dataset.spec);
  if (!evidence.failed || !evidence.tests || evidence.traces.some(trace => !trace.traceEntries || !trace.eventCount)) throw new Error('Dataset must include a failed synthetic test and parsed trace events');
  const { id, dir } = newWorkflow(root);
  const run = crypto.randomUUID(); const runDir = path.join(dir, 'runs', run);
  fs.mkdirSync(runDir, { recursive: true });
  const snapshot = (source, relative, expectedHash) => {
    const destination = path.join(runDir, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    if (hash(fs.readFileSync(destination)) !== expectedHash) throw new Error('Source evidence changed during immutable snapshot creation');
  };
  snapshot(sourceReport, 'report.json', evidence.report.sha256);
  for (const trace of evidence.traces) snapshot(containedFile(expectedReal, path.join(sourceDir, trace.path)), trace.path, trace.sha256);
  writeNew(path.join(runDir, 'evidence.json'), evidence);
  const reference = { datasetId: 'foundation-' + dataset.directory, sourceReport: path.relative(root, requested), variant: dataset.variant, groundTruth: dataset.groundTruth, groundTruthSource: 'fixed synthetic fault fixture, not model inference', reportHash: evidence.report.sha256, traces: evidence.traces.map(trace => ({ id: trace.id, path: trace.path, sha256: trace.sha256 })), imported: true, codeExecuted: false, reportAttachmentPaths: 'Original report bytes retain original attachment paths; evidence.json points to the byte-identical snapshot copies.' };
  writeNew(path.join(dir, 'dataset-reference.json'), reference);
  const referenceArtifact = artifact(dir, 'dataset', 'dataset-reference.json');
  record(dir, { type: 'evidence-import', run, datasetId: reference.datasetId, file: referenceArtifact.file, hash: referenceArtifact.hash, variant: dataset.variant, expectedClassification: dataset.groundTruth, sourceReport: reference.sourceReport, reportHash: reference.reportHash, outputDirectory: path.join('runs', run), codeExecuted: false });
  record(dir, { type: 'run-end', run, candidate: null, imported: true, codeExecuted: false, exitCode: null, failed: evidence.failed, evidenceHash: hash(fs.readFileSync(path.join(runDir, 'evidence.json'))) });
  const result = await diagnose({ ...options, workflow: id, run });
  return { ...result, workflow: id, run, imported: true, codeExecuted: false, datasetReference: path.join(dir, 'dataset-reference.json'), datasetId: reference.datasetId, groundTruth: dataset.groundTruth, telemetry: path.join(dir, 'telemetry.jsonl'), preservedReport: path.join(runDir, 'report.json'), preservedEvidence: path.join(runDir, 'evidence.json') };
}
