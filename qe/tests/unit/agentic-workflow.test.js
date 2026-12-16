import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { propose, review, candidate, approveArtifact, executeApproved, diagnose, repair } from '../../ai/workflow.mjs';
import { qeRoot, workflowPath, hash, writeNew, record, readLedger } from '../../ai/store.mjs';
import { parseTrace, collectEvidence, groundedDiagnosis, constrainDiagnosis, guardDiagnosis } from '../../ai/evidence.mjs';

const traceEvents = [
  { type: 'before', callId: 'call1', method: 'fill', params: { selector: 'internal:testid=[data-testid="search-input"s]' } },
  { type: 'frame-snapshot', snapshot: { html: ['HTML', {}, ['BODY', {}, ['LABEL', {}, 'Search products ', ['INPUT', { type: 'text', 'data-testid': 'catalog-search' }]]]] } },
  { type: 'after', callId: 'call1', error: { message: 'Timeout waiting for search-input' } },
];
function archive(events = traceEvents) { return zipSync({ '0-trace.trace': strToU8(events.map(JSON.stringify).join('\n')), 'resources/private-source.txt': strToU8('NEVER_FORWARD') }); }
async function withWorkflow(fn, variant = 'normal') {
  const root = path.join(qeRoot, 'workflows', 'unit-' + crypto.randomUUID()); fs.mkdirSync(root, { recursive: true });
  try {
    const original = await propose({ root, story: 'As a synthetic shopper I login and search Aurora Backpack and check cart total', mock: true, variant });
    const options = { root, workflow: original.workflow, mock: true };
    const proposal = review({ ...options, select: 'S1,S2,S3' });
    await fn(options, proposal, workflowPath(proposal.workflow, root));
  } finally { fs.rmSync(root, { recursive: true }); }
}
async function approvedCandidate(options, proposal) {
  approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash });
  const result = await candidate(options);
  approveArtifact({ ...options, kind: 'candidate', hash: result.hash });
  return result;
}
function seedRun(dir, candidateId, events = traceEvents) {
  const run = crypto.randomUUID(); const runDir = path.join(dir, 'runs', run); fs.mkdirSync(runDir, { recursive: true });
  const tracePath = path.join(runDir, 'trace.zip'); fs.writeFileSync(tracePath, archive(events));
  writeNew(path.join(runDir, 'report.json'), { suites: [{ specs: [{ file: 'approved.spec.js', tests: [{ status: 'unexpected', results: [{ status: 'failed', errors: [{ message: 'Timeout waiting for search-input' }], attachments: [{ name: 'trace', path: tracePath }] }] }] }] }] });
  const evidence = collectEvidence(runDir, 'approved.spec.js'); writeNew(path.join(runDir, 'evidence.json'), evidence);
  record(dir, { type: 'run-start', run, candidate: candidateId });
  record(dir, { type: 'run-end', run, candidate: candidateId, exitCode: 1, evidenceHash: hash(fs.readFileSync(path.join(runDir, 'evidence.json'))) });
  return { run, runDir, evidence };
}
test('candidate generation is impossible without scenario exact-hash approval', () => withWorkflow(async (options) => {
  await assert.rejects(candidate(options), /approval required/);
}));
test('wrong approval hash and duplicate approval are rejected', () => withWorkflow(async (options, proposal) => {
  assert.throws(() => approveArtifact({ ...options, kind: 'scenario', hash: 'a'.repeat(64) }), /reviewable/);
  approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash });
  assert.throws(() => approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash }), /already approved/);
}));
test('candidate is ordinary JS but never generated/executed without approval', () => withWorkflow(async (options, proposal) => {
  approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash }); const result = await candidate(options);
  assert.match(fs.readFileSync(result.path, 'utf8'), /await shop\.search/);
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /approval required/);
  assert.equal(fs.existsSync(path.join(options.root, 'tests', 'generated')), false);
}));
test('editing scenario after approval blocks generation', () => withWorkflow(async (options, proposal) => {
  approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash }); fs.appendFileSync(proposal.path, ' ');
  await assert.rejects(candidate(options), /changed after/);
}));
test('editing candidate code after approval blocks execution', () => withWorkflow(async (options, proposal) => {
  const result = await approvedCandidate(options, proposal); fs.appendFileSync(result.path, '\n');
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /changed after/);
}));
test('editing candidate plan after approval blocks execution', () => withWorkflow(async (options, proposal) => {
  const result = await approvedCandidate(options, proposal); fs.appendFileSync(result.plan, ' ');
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /changed after/);
}));
test('concurrent run lock prevents duplicate execution', () => withWorkflow(async (options, proposal, dir) => {
  const result = await approvedCandidate(options, proposal);
  fs.writeFileSync(path.join(dir, 'execution.lock'), 'test-held-lock');
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /already locked/);
}));
test('repair diff tampering prevents human approval', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate);
  await diagnose({ ...options, run: run.run }); const revised = await repair({ ...options, run: run.run });
  fs.appendFileSync(revised.diffPath, 'changed');
  assert.throws(() => approveArtifact({ ...options, kind: 'repair', hash: revised.hash }), /changed after/);
}, 'missing-locator'));
test('hash-chained ledger detects rewritten approval entries', () => withWorkflow(async (options, proposal, dir) => {
  approveArtifact({ ...options, kind: 'scenario', hash: proposal.hash });
  const ledger = path.join(dir, 'ledger.jsonl'); fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace('explicit-human-cli', 'changed-human-cli'));
  assert.throws(() => readLedger(dir), /integrity/);
}));
test('live unavailability emits honest deterministic fallback, which cannot enter live candidate stage', async () => {
  const root = path.join(qeRoot, 'workflows', 'unit-' + crypto.randomUUID()); fs.mkdirSync(root, { recursive: true });
  try {
    const proposal = await propose({ root, story: 'As a shopper I login and search products', liveAI: true, env: {} });
    assert.equal(proposal.realAI, false); assert.equal(proposal.mode, 'mock'); assert.match(proposal.unavailable, /API_KEY/);
    const selected = review({ root, workflow: proposal.workflow, select: 'S1,S2,S3' });
    approveArtifact({ root, workflow: proposal.workflow, kind: 'scenario', hash: selected.hash });
    await assert.rejects(candidate({ root, workflow: proposal.workflow, liveAI: true, env: {} }), /approved live proposal/);
  } finally { fs.rmSync(root, { recursive: true }); }
});
test('actual ZIP parser extracts failed action and observed accessible label, ignores resources', () => {
  const parsed = parseTrace(archive(), 'trace:unit');
  assert.equal(parsed.eventCount, 3); assert.equal(parsed.traceEntries, 1);
  assert.equal(parsed.evidence.find(e => e.kind === 'dom-search').observed.accessibleName, 'Search products');
  assert.equal(parsed.evidence.find(e => e.kind === 'trace-error').action.locator, 'search-input');
  assert.equal(JSON.stringify(parsed).includes('NEVER_FORWARD'), false);
});
test('ambiguous and invented evidence cannot support confident classification', () => {
  const bundle = { failed: true, evidence: [{ id: 'report:unknown', kind: 'report-error', error: { facts: ['timeout'], amounts: [] } }] };
  const baseline = groundedDiagnosis(bundle); assert.equal(baseline.classification, 'uncertain');
  assert.throws(() => constrainDiagnosis({ ...baseline, evidence: ['invented'] }, bundle), /nonexistent/);
  assert.equal(constrainDiagnosis({ ...baseline, classification: 'app-defect' }, bundle).classification, 'uncertain');
});
test('diagnosis guard distinguishes model uncertainty, rejected citations and class mismatch without substituting a confident result', () => {
  const evidence = { failed: true, evidence: parseTrace(archive(), 'trace:unit').evidence };
  const supported = groundedDiagnosis(evidence);
  const accepted = guardDiagnosis(supported, evidence); assert.equal(accepted.resultSource, 'model'); assert.equal(accepted.guard.decision, 'accepted');
  const uncertain = guardDiagnosis({ ...supported, classification: 'uncertain', confidence: 0.4, reason: 'Model is uncertain.' }, evidence);
  assert.equal(uncertain.result.classification, 'uncertain'); assert.equal(uncertain.resultSource, 'model'); assert.equal(uncertain.guard.reasonCode, 'model-explicitly-uncertain');
  const mismatch = guardDiagnosis({ ...supported, classification: 'app-defect' }, evidence);
  assert.equal(mismatch.result.classification, 'uncertain'); assert.equal(mismatch.resultSource, 'guard'); assert.equal(mismatch.guard.reasonCode, 'classification-evidence-mismatch');
  const fabricated = guardDiagnosis({ ...supported, evidence: ['invented'] }, evidence);
  assert.equal(fabricated.result.classification, 'uncertain'); assert.equal(fabricated.guard.decision, 'rejected'); assert.equal(fabricated.guard.reasonCode, 'nonexistent-evidence-citation');
});
test('schema-valid live-shaped proposal and guard outcome are preserved separately and no expected label is sent', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate);
  const baseline = groundedDiagnosis(run.evidence);
  const modelProposal = { ...baseline, classification: 'app-defect', confidence: 0.9, reason: 'Timeout interpreted as application failure.' };
  let requestInput;
  const result = await diagnose({ ...options, mock: undefined, liveAI: true, run: run.run, env: { OPENAI_API_KEY: 'unit-only-synthetic-key' }, modelOverrides: { fetchImpl: async (_, request) => {
    requestInput = JSON.parse(JSON.parse(request.body).messages[1].content);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(modelProposal) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
  } } });
  const saved = JSON.parse(fs.readFileSync(result.path, 'utf8'));
  assert.deepEqual(saved.modelProposal, modelProposal); assert.equal(saved.result.classification, 'uncertain'); assert.equal(saved.guard.decision, 'downgraded'); assert.equal(saved.resultSource, 'guard'); assert.equal(saved.mode, 'live');
  assert.deepEqual(Object.keys(requestInput).sort(), ['evidence', 'failed']);
  const event = readLedger(dir).findLast(e => e.type === 'diagnosis'); assert.equal(event.modelClassification, 'app-defect'); assert.equal(event.guardReasonCode, 'classification-evidence-mismatch');
}));
test('wrong total trace plus observed DOM classifies app defect, not a script repair', () => {
  const events = [
    { type: 'before', callId: 'c', method: 'expect', params: { selector: 'cart-total' } },
    { type: 'frame-snapshot', snapshot: { html: ['BODY', {}, ['ARTICLE', { 'data-testid': 'cart-aurora-backpack' }, ['P', {}, 'Unit price: $39.99'], ['INPUT', { 'data-quantity': 'aurora-backpack', value: '1' }]], ['STRONG', { 'data-testid': 'cart-total' }, '$40.99']] } },
    { type: 'after', callId: 'c', error: { message: 'toHaveText Expected: "$\u001b[7m39\u001b[27m.99" Received: "$\u001b[7m40\u001b[27m.99"' } },
  ];
  const bundle = { failed: true, evidence: parseTrace(archive(events), 'trace:total').evidence };
  assert.equal(groundedDiagnosis(bundle).classification, 'app-defect');
});
test('repair uses observed trace evidence, produces exact diff and requires its own approval', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate);
  const decision = await diagnose({ ...options, run: run.run }); assert.equal(decision.classification, 'test-script');
  await assert.rejects(repair({ ...options, mock: undefined, liveAI: true, run: run.run }), /genuinely supported live model/);
  const result = await repair({ ...options, run: run.run });
  assert.equal(result.applied, false); assert.match(result.diff, /-.*getByTestId\("search-input"\)/); assert.match(result.diff, /\+.*shop\.search/);
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /approval required/);
  assert.equal(fs.existsSync(path.join(options.root, 'tests', 'generated')), false);
  assert.equal(hash(fs.readFileSync(original.path)), original.hash);
  approveArtifact({ ...options, kind: 'repair', hash: result.hash });
  fs.appendFileSync(result.path, '\n');
  await assert.rejects(executeApproved({ ...options, candidate: result.candidate }), /changed after/);
}, 'missing-locator'));
test('repair cannot proceed without diagnosis or DOM evidence', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate, [traceEvents[0], traceEvents[2]]);
  await assert.rejects(repair({ ...options, run: run.run }), /Diagnose/);
  const decision = await diagnose({ ...options, run: run.run }); assert.equal(decision.classification, 'uncertain');
  await assert.rejects(repair({ ...options, run: run.run }), /DOM/);
}, 'missing-locator'));
test('original report/trace tampering blocks diagnosis', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate);
  fs.appendFileSync(path.join(run.runDir, 'trace.zip'), 'changed');
  await assert.rejects(diagnose({ ...options, run: run.run }), /trace changed/);
}));
test('retry is forbidden for ambiguous or script failures and capped globally', () => withWorkflow(async (options, proposal, dir) => {
  const original = await approvedCandidate(options, proposal); const run = seedRun(dir, original.candidate);
  await diagnose({ ...options, run: run.run });
  await assert.rejects(executeApproved({ ...options, candidate: original.candidate }), /requires --retry/);
  await assert.rejects(executeApproved({ ...options, candidate: original.candidate, retry: true }), /environment-data/);
  record(dir, { type: 'run-start', run: crypto.randomUUID(), candidate: original.candidate });
  await assert.rejects(executeApproved({ ...options, candidate: original.candidate, retry: true }), /exhausted/);
}));
