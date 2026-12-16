import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { qeRoot, hash, jsonBytes } from '../ai/store.mjs';
import { planSchema } from '../ai/schemas.mjs';
import { requestModel } from '../ai/model.mjs';
import { render } from '../ai/renderer.mjs';
import {
  REFERENCE, parseArgs, guardExecution, timed, aggregate, normalizePlan, comparePlans,
  summarize, sanitizedOutput, capturedFetch, runMethod, csvReport, htmlReport,
} from './authoring-benchmark.mjs';

const open = () => ({ action: 'open', fault: 'none', locator: 'normal' });
const login = (password = 'DemoOnly!123') => ({ action: 'login', user: 'demo@example.test', password });
const assertion = (target, kind, expected, name) => ({ action: 'assert', target, assertion: kind, expected, ...(name ? { name } : {}) });
const plan = planSchema.parse({ tests: [
  { scenarioId: 'S1', title: 'Synthetic unit fixture: valid login', steps: [open(), login(), assertion('products-heading', 'visible', 'visible')] },
  { scenarioId: 'S2', title: 'Synthetic unit fixture: invalid login', steps: [open(), login('InvalidSynthetic!'), assertion('login-error', 'text', 'Invalid email or password.'), assertion('products-heading', 'hidden', 'hidden')] },
  { scenarioId: 'S4', title: 'Synthetic unit fixture: single item', steps: [open(), login(), { action: 'addProduct', name: 'Aurora Backpack' }, { action: 'openCart' }, assertion('cart-item', 'visible', 'visible', 'Aurora Backpack'), assertion('cart-total', 'text', '$39.99')] },
  { scenarioId: 'S6', title: 'Synthetic unit fixture: two items', steps: [open(), login(), { action: 'addProduct', name: 'Aurora Backpack' }, { action: 'addProduct', name: 'Orbit Mug' }, { action: 'openCart' }, assertion('cart-total', 'text', '$52.49')] },
] });
const reference = { plan, planHash: hash(jsonBytes(plan)), codeHash: hash(render(plan)) };
const config = { apiKey: 'unit-test-credential-not-real', baseUrl: 'https://api.openai.com/v1', model: 'offline-test', rates: { input: 0.15, cached: 0.075, output: 0.60 } };
function scratch(t) {
  const folder = path.join(qeRoot, 'evaluation', 'results', 'automated-authoring-unit-' + randomUUID());
  fs.mkdirSync(folder, { recursive: true });
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test('explicit live flag and bounded repeats required; all execution and approval switches rejected', () => {
  assert.deepEqual(parseArgs(['--live-ai', '--repeats', '3']), { repeats: 3 });
  assert.deepEqual(parseArgs(['--repeats=1', '--live-ai']), { repeats: 1 });
  for (const args of [[], ['--repeats', '3'], ['--live-ai'], ['--live-ai', '--repeats', '4'], ['--live-ai', '--repeats', '0'], ['--live-ai', '--repeats', '1.5'], ['--mock', '--repeats', '3'], ['--live-ai', '--repeats', '3', '--execute'], ['--live-ai', '--repeats', '3', '--approve'], ['--live-ai', '--live-ai', '--repeats', '1']]) assert.throws(() => parseArgs(args));
});

test('execution guard refuses an approved-hash claim without reading fixtures or writing approval logs', t => {
  const folder = scratch(t);
  assert.throws(() => guardExecution({ codeHash: REFERENCE.codeHash, approved: true }), /execution is disabled/);
  const result = spawnSync(process.execPath, [path.join(qeRoot, 'evaluation', 'authoring-benchmark.mjs'), '--live-ai', '--repeats', '3', '--execute'], { cwd: qeRoot, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /execution and approval are forbidden/);
  assert.deepEqual(fs.readdirSync(folder), []);
});

test('monotonic timer measures successful and failed operations without fabricated durations', async () => {
  const ticks = [11, 28, 40, 49];
  const now = () => ticks.shift();
  assert.deepEqual(await timed(async () => 'candidate', now), { ok: true, value: 'candidate', elapsedMs: 17 });
  const failed = await timed(() => { throw new Error('bad output'); }, now);
  assert.equal(failed.ok, false);
  assert.equal(failed.elapsedMs, 9);
  assert.match(failed.error.message, /bad output/);
});

test('aggregation includes zeros, excludes null/unavailable and calculates odd/even medians', () => {
  assert.deepEqual(aggregate([0, 10, 20, null, NaN]), { count: 3, mean: 10, median: 10 });
  assert.deepEqual(aggregate([5, 1, 3, 11]), { count: 4, mean: 5, median: 4 });
  assert.deepEqual(aggregate([null, undefined]), { count: 0, mean: null, median: null });
});

test('comparability tolerates cosmetic titles and independent test order but requires exact meaningful actions', () => {
  const cosmetic = structuredClone(reference.plan);
  cosmetic.tests.reverse(); cosmetic.tests[0].title = 'Different display title';
  assert.deepEqual(normalizePlan(cosmetic), normalizePlan(reference.plan));
  assert.equal(comparePlans(cosmetic, reference.plan).comparable, true);
  const wrongTotal = structuredClone(reference.plan);
  wrongTotal.tests[3].steps.at(-1).expected = '$39.99';
  const result = comparePlans(wrongTotal, reference.plan);
  assert.equal(result.exactCoverage, true);
  assert.equal(result.requiredAssertions, false);
  assert.equal(result.comparable, false);
  const differentAction = structuredClone(reference.plan);
  differentAction.tests[3].steps[3].name = 'Comet Notebook';
  assert.equal(comparePlans(differentAction, reference.plan).requiredAssertions, true);
  assert.equal(comparePlans(differentAction, reference.plan).comparable, false);
  const duplicate = structuredClone(reference.plan);
  duplicate.tests[3] = duplicate.tests[0];
  assert.equal(comparePlans(duplicate, reference.plan).exactCoverage, false);
  const missing = structuredClone(reference.plan); missing.tests.pop();
  assert.equal(comparePlans(missing, reference.plan).comparable, false);
  const noNegativeAssertion = structuredClone(reference.plan); noNegativeAssertion.tests[1].steps.pop();
  assert.equal(comparePlans(noNegativeAssertion, reference.plan).requiredAssertions, false);
});

test('failed/noncomparable pairs are counted but excluded from paired differences', () => {
  const row = (repetition, method, totalMs, comparable = true, status = 'validated') => ({ repetition, method, totalMs, status, comparison: { comparable }, automatedReviewMs: status === 'failed' ? null : 2, attempts: [] });
  const runs = [row(1, 'conventional-automated', 10), row(1, 'live-ai-assisted', 110), row(2, 'conventional-automated', 10), row(2, 'live-ai-assisted', 500, false, 'failed'), row(3, 'conventional-automated', 10), row(3, 'live-ai-assisted', 200, false)];
  const result = summarize(runs);
  assert.equal(result.comparablePairs, 1);
  assert.equal(result.meanPairedAiMinusConventionalMs, 100);
  assert.equal(result.medianPairedAiMinusConventionalMs, 100);
  assert.equal(result.methods['live-ai-assisted'].allAttemptTotalMs.count, 3);
  assert.equal(result.methods['live-ai-assisted'].failed, 1);
  assert.equal(result.methods['live-ai-assisted'].comparableTotalMs.count, 1);
  assert.equal(result.pairs[1].aiMinusConventionalMs, null);
});

test('credential redaction and unsafe output suppression', () => {
  assert.deepEqual(sanitizedOutput('public ' + config.apiKey, config.apiKey), { retained: true, syntheticOutput: 'public [REDACTED]' });
  assert.equal(sanitizedOutput('process.exit()').retained, false);
});

test('transport wrapper caps physical calls and captures bounded synthetic responses without network', async () => {
  const budget = { calls: 0 }, captures = [];
  let count = 0;
  const fetch = capturedFetch(budget, captures, async () => { count++; return new Response('{"synthetic":true}', { status: 200 }); });
  for (let n = 0; n < 3; n++) {
    const response = await fetch('unused');
    const reader = response.body.getReader();
    while (!(await reader.read()).done) {}
  }
  await assert.rejects(fetch('unused'), /cap reached/);
  assert.equal(count, 3); assert.equal(budget.calls, 3); assert.equal(captures.length, 3);
  assert.equal(Buffer.concat(captures[0].chunks).toString(), '{"synthetic":true}');
});

test('schema-invalid model output is sanitized, preserved, charged and never invisibly retried', async t => {
  const folder = scratch(t), auditFile = path.join(folder, 'model-attempts.jsonl');
  let calls = 0;
  await assert.rejects(requestModel({ operation: 'candidate', input: { synthetic: true }, schema: planSchema, config, auditFile, mode: 'live', timeoutMs: 35000, maxAttempts: 1,
    fetchImpl: async () => {
      calls++;
      return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: '{"tests":[]}' } }], usage: { prompt_tokens: 100, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 20 } } }), { status: 200 });
    },
  }), /schema\/safety validation/);
  assert.equal(calls, 1);
  const entry = JSON.parse(fs.readFileSync(auditFile, 'utf8').trim());
  assert.equal(entry.status, 'schema-invalid');
  assert.equal(entry.tokens.total, 110);
  assert.ok(Math.abs(entry.costEstimateUsd - 0.0000195) < 1e-12);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(folder, entry.validationFile), 'utf8')).syntheticOutput, { tests: [] });
});

test('real conventional render and automatic review measured offline; no candidate execution or approval', async t => {
  const folder = scratch(t);
  const budget = { calls: 0 };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Offline test attempted network'); };
  t.after(() => { globalThis.fetch = originalFetch; });
  const run = await runMethod({ repetition: 1, method: 'conventional-automated', folder, reference, config, input: {}, budget });
  assert.equal(run.status, 'validated'); assert.equal(run.comparison.comparable, true);
  assert.equal(run.codeHash, reference.codeHash); assert.equal(run.planHash, reference.planHash);
  assert.equal(run.referenceHashMatch, false);
  assert.ok(run.automatedReviewMs > 0); assert.ok(run.totalMs >= run.automatedReviewMs + run.authoringMs + run.canonicalRenderingMs);
  assert.equal(run.plannedHumanReviewMs, null); assert.equal(run.executionNotRun, true); assert.equal(run.humanReviewPending, true);
  assert.equal(run.approvedForExecution, false); assert.equal(budget.calls, 0);
  assert.equal(fs.existsSync(path.join(folder, 'ledger.jsonl')), false);
  assert.deepEqual(fs.readdirSync(folder).sort(), ['candidate.plan.json', 'candidate.spec.js', 'measurement.json']);
  const report = { runs: [run], definitions: { method: '<synthetic>' }, summary: {}, environment: {}, limitations: ['No execution'] };
  assert.equal(csvReport(report).trim().split('\n').length, 2);
  assert.match(htmlReport(report), /&lt;synthetic&gt;/);
  assert.match(htmlReport(report), /Execution not run/);
});
