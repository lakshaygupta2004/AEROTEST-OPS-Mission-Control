import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { parseTrace, groundedDiagnosis } from '../../ai/evidence.mjs';
import { qeRoot, newWorkflow, writeNew, record, readLedger, hash } from '../../ai/store.mjs';
import { reextract, diagnose, repair } from '../../ai/workflow.mjs';

// Minimal actual Playwright format: test.trace closes the API call; Frame.fill has no after event on test timeout.
function records() {
  return {
    'test.trace': [
      { type: 'before', callId: 'gfyr@284', startTime: 7160.986, class: 'Test', method: 'pw:api', title: 'Fill "Aurora"', subtitle: "getByTestId('search-input')", params: { locator: "getByTestId('search-input')", value: 'Aurora' } },
      { type: 'after', callId: 'gfyr@284', endTime: 21686.996, error: { message: "Error: locator.fill: Test timeout of 15000ms exceeded. waiting for getByTestId('search-input')" } },
    ],
    '1-trace.trace': [
      { type: 'frame-snapshot', snapshot: { callId: 'gfyr@282', pageId: 'page@synthetic', frameId: 'frame@synthetic', timestamp: 7159.457, html: ['LABEL', {}, 'Search products ', ['INPUT', { type: 'text', 'data-testid': 'catalog-search' }]] } },
      { type: 'before', callId: 'gfyr@284', startTime: 7161.33, class: 'Frame', method: 'fill', params: { selector: 'internal:testid=[data-testid="search-input"s]', value: 'Aurora', strict: true } },
    ],
  };
}
const zip = value => zipSync(Object.fromEntries(Object.entries(value).map(([name, events]) => [name, strToU8(events.map(JSON.stringify).join('\n'))])));
const bundle = value => ({ failed: true, evidence: parseTrace(zip(value), 'trace:actual-format').evidence });
for (const reverse of [false, true]) test('cross-entry call-ID association works with ZIP entry order ' + (reverse ? 'reversed' : 'normal'), () => {
  const data = records(); const input = reverse ? Object.fromEntries(Object.entries(data).reverse()) : data;
  const result = bundle(input); const error = result.evidence.find(e => e.kind === 'trace-error');
  assert.equal(error.action.method, 'fill'); assert.equal(error.action.callId, 'gfyr@284');
  assert.equal(error.action.methodEvidence.traceEntry, '1-trace.trace'); assert.equal(error.action.methodEvidence.field, 'method'); assert.equal(error.action.methodEvidence.value, 'fill');
  const dom = result.evidence.find(e => e.id === error.action.domEvidenceId);
  assert.equal(dom.relatedCallId, 'gfyr@284'); assert.equal(dom.association, 'nearest-preceding-frame-snapshot');
  assert.equal(groundedDiagnosis(result).classification, 'test-script');
});
test('unknown pw:api method is not fabricated from title or error message', () => {
  const data = records(); data['1-trace.trace'].pop();
  const result = bundle(data); assert.equal(result.evidence.find(e => e.kind === 'trace-error').action.method, 'unknown');
  assert.equal(groundedDiagnosis(result).classification, 'uncertain');
});
test('explicit apiName is a supported concrete method source', () => {
  const data = records(); data['1-trace.trace'][1].method = 'pw:api'; data['1-trace.trace'][1].apiName = 'locator.fill';
  const error = bundle(data).evidence.find(e => e.kind === 'trace-error');
  assert.equal(error.action.method, 'fill'); assert.equal(error.action.methodEvidence.field, 'apiName');
});
test('unrelated call IDs and conflicting method evidence cannot justify repair', () => {
  const unrelated = records(); unrelated['1-trace.trace'][1].callId = 'other-call';
  assert.equal(groundedDiagnosis(bundle(unrelated)).classification, 'uncertain');
  const conflict = records(); conflict['test.trace'][0].method = 'click';
  assert.equal(groundedDiagnosis(bundle(conflict)).classification, 'uncertain');
});
test('DOM in another frame trace or stale snapshot cannot justify repair', () => {
  const unrelated = records(); unrelated['2-trace.trace'] = [unrelated['1-trace.trace'].shift()];
  assert.equal(groundedDiagnosis(bundle(unrelated)).classification, 'uncertain');
  const stale = records(); stale['1-trace.trace'][0].snapshot.timestamp = 1; stale['1-trace.trace'][1].startTime = 20000;
  assert.equal(groundedDiagnosis(bundle(stale)).classification, 'uncertain');
});
test('re-extraction creates a new hash without rewriting original evidence or uncertain diagnosis', async () => {
  const root = path.join(qeRoot, 'workflows', 'unit-reextract-' + crypto.randomUUID());
  const { id, dir } = newWorkflow(root); const run = crypto.randomUUID(); const runDir = path.join(dir, 'runs', run); fs.mkdirSync(runDir, { recursive: true });
  try {
    const bytes = zip(records()); fs.writeFileSync(path.join(runDir, 'trace.zip'), bytes);
    writeNew(path.join(runDir, 'report.json'), { synthetic: true }); const reportHash = hash(fs.readFileSync(path.join(runDir, 'report.json')));
    const parsed = parseTrace(bytes, 'trace:actual-format');
    const legacy = { report: { id: 'report:unit', path: 'report.json', sha256: reportHash }, traces: [{ id: 'trace:actual-format', path: 'trace.zip', sha256: hash(bytes), eventCount: parsed.eventCount, traceEntries: parsed.traceEntries }], evidence: parsed.evidence.map(item => item.kind === 'trace-error' ? { ...item, action: { locator: 'search-input', method: 'action' } } : item), failed: true, tests: 1 };
    writeNew(path.join(runDir, 'evidence.json'), legacy); const originalHash = hash(fs.readFileSync(path.join(runDir, 'evidence.json')));
    record(dir, { type: 'run-end', run, candidate: 'none', evidenceHash: originalHash });
    const options = { root, workflow: id, run, mock: true };
    const initial = await diagnose(options); assert.equal(initial.classification, 'uncertain'); const diagnosisHash = hash(fs.readFileSync(initial.path));
    const priorLedger = readLedger(dir).map(entry => entry.entryHash);
    const fresh = reextract(options); assert.equal(fresh.groundedPreview.classification, 'test-script'); assert.notEqual(fresh.hash, originalHash); assert.equal(fresh.codeExecuted, false);
    assert.equal(hash(fs.readFileSync(path.join(runDir, 'evidence.json'))), originalHash); assert.equal(hash(fs.readFileSync(initial.path)), diagnosisHash);
    assert.deepEqual(readLedger(dir).slice(0, priorLedger.length).map(entry => entry.entryHash), priorLedger);
    await assert.rejects(repair(options), /predates/);
    const updated = await diagnose(options); assert.equal(updated.classification, 'test-script'); assert.notEqual(updated.path, initial.path);
    const latest = readLedger(dir).findLast(entry => entry.type === 'diagnosis'); assert.equal(latest.evidenceHash, fresh.hash);
    fs.appendFileSync(path.join(runDir, 'trace.zip'), 'changed'); assert.throws(() => reextract(options), /trace changed/);
  } finally { fs.rmSync(root, { recursive: true }); }
});
