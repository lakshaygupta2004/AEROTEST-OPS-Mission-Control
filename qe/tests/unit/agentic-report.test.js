import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { diagnoseReport } from '../../ai/diagnose-report.mjs';
import { candidate, executeApproved, repair, diagnose } from '../../ai/workflow.mjs';
import { qeRoot, hash, writeNew, readLedger } from '../../ai/store.mjs';
import { parseArgs } from '../../cli.mjs';

async function fixture(fn) {
  const root = path.join(qeRoot, 'workflows', 'unit-report-' + crypto.randomUUID());
  const sourceDir = path.join(root, 'evidence', 'wrong-total'); fs.mkdirSync(sourceDir, { recursive: true });
  const trace = path.join(sourceDir, 'trace.zip');
  const events = [
    { type: 'before', callId: 'c', method: 'expect', params: { selector: 'cart-total' } },
    { type: 'frame-snapshot', snapshot: { html: ['BODY', {}, ['ARTICLE', { 'data-testid': 'cart-aurora-backpack' }, ['P', {}, 'Unit price: $39.99'], ['INPUT', { 'data-quantity': 'aurora-backpack', value: '1' }]], ['STRONG', { 'data-testid': 'cart-total' }, '$40.99']] } },
    { type: 'after', callId: 'c', error: { message: 'toHaveText Expected: "$39.99" Received: "$40.99"' } },
  ];
  fs.writeFileSync(trace, zipSync({ 'trace.trace': strToU8(events.map(JSON.stringify).join('\n')) }));
  const report = path.join(sourceDir, 'report.json');
  const data = { suites: [{ specs: [{ file: 'wrong-total.spec.js', tests: [{ status: 'unexpected', results: [{ errors: [{ message: 'toHaveText cart-total Expected: "$39.99" Received: "$40.99"' }], attachments: [{ name: 'trace', path: trace }] }] }] }] }] };
  writeNew(report, data);
  try { await fn({ root, report, mock: true }, { root, sourceDir, trace, report, data }); } finally { fs.rmSync(root, { recursive: true }); }
}
test('report import preserves exact source bytes, records separate ground truth, and never executes code', () => fixture(async (options, source) => {
  const reportHash = hash(fs.readFileSync(source.report)); const traceHash = hash(fs.readFileSync(source.trace));
  const result = await diagnoseReport(options);
  assert.equal(result.classification, 'app-defect'); assert.equal(result.groundTruth, 'app-defect'); assert.equal(result.mode, 'mock'); assert.equal(result.realAI, false); assert.equal(result.codeExecuted, false);
  assert.equal(hash(fs.readFileSync(source.report)), reportHash); assert.equal(hash(fs.readFileSync(source.trace)), traceHash);
  assert.equal(hash(fs.readFileSync(result.preservedReport)), reportHash);
  const snapshot = JSON.parse(fs.readFileSync(result.preservedEvidence, 'utf8'));
  assert.equal(hash(fs.readFileSync(path.join(path.dirname(result.preservedReport), snapshot.traces[0].path))), traceHash);
  const reference = JSON.parse(fs.readFileSync(result.datasetReference, 'utf8'));
  assert.equal(reference.datasetId, 'foundation-wrong-total'); assert.equal(reference.reportHash, reportHash); assert.equal(reference.codeExecuted, false);
  const ledger = readLedger(path.dirname(result.datasetReference));
  assert.equal(ledger.filter(e => e.type === 'run-start' || e.type === 'approval').length, 0);
  assert.equal(ledger.find(e => e.type === 'evidence-import').expectedClassification, 'app-defect');
  assert.equal(ledger.find(e => e.type === 'run-end').exitCode, null);
  assert.equal(fs.existsSync(path.join(source.root, 'tests', 'generated')), false);
  const imported = { root: source.root, workflow: result.workflow, run: result.run, mock: true };
  await assert.rejects(candidate(imported), /selection is required/);
  await assert.rejects(executeApproved(imported), /No matching candidate/);
  await assert.rejects(repair(imported), /Locator repair requires/);
  fs.writeFileSync(source.report, '{}');
  assert.equal((await diagnose(imported)).classification, 'app-defect');
}));
test('diagnose-report rejects arbitrary reports, absent mode and unsupported CLI options', () => fixture(async (options, source) => {
  await assert.rejects(diagnoseReport({ ...options, report: path.join(source.root, 'report.json') }), /Only qe/);
  await assert.rejects(diagnoseReport({ ...options, report: 'https://example.invalid/report.json' }), /Only qe/);
  await assert.rejects(diagnoseReport({ ...options, mock: undefined }), /Choose exactly/);
  assert.throws(() => parseArgs(['diagnose-report', '--live-ai']), /report is required/);
  assert.throws(() => parseArgs(['diagnose-report', '--report', 'x', '--workflow', 'id']), /Unknown/);
  assert.deepEqual(parseArgs(['diagnose-report', '--report', 'evidence\\wrong-total\\report.json', '--mock']).options, { report: 'evidence\\wrong-total\\report.json', mock: true });
}));
test('import requires actual trace events, a failed run and the allowlisted fixture filename', () => fixture(async (options, source) => {
  const testResult = source.data.suites[0].specs[0].tests[0];
  testResult.results[0].attachments = [];
  fs.writeFileSync(source.report, JSON.stringify(source.data));
  await assert.rejects(diagnoseReport(options), /actual trace archive/);
  testResult.results[0].attachments = [{ name: 'trace', path: source.trace }];
  testResult.status = 'expected'; fs.writeFileSync(source.report, JSON.stringify(source.data));
  await assert.rejects(diagnoseReport(options), /failed synthetic test/);
  testResult.status = 'unexpected'; source.data.suites[0].specs[0].file = 'unrelated.spec.js'; fs.writeFileSync(source.report, JSON.stringify(source.data));
  await assert.rejects(diagnoseReport(options), /unapproved spec/);
}));
test('trace attachments cannot escape the fixed synthetic dataset', () => fixture(async (options, source) => {
  const external = path.join(source.root, 'outside.zip'); fs.copyFileSync(source.trace, external);
  source.data.suites[0].specs[0].tests[0].results[0].attachments[0].path = external;
  fs.writeFileSync(source.report, JSON.stringify(source.data));
  await assert.rejects(diagnoseReport(options), /escaped/);
}));
