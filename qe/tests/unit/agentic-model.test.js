import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { requestModel, estimateCost } from '../../ai/model.mjs';
import { scenarioSchema, planSchema, candidateExamples } from '../../ai/schemas.mjs';
import { offlineProposal, offlinePlan } from '../../ai/offline.mjs';
import { qeRoot } from '../../ai/store.mjs';

const usage = { prompt_tokens: 100, completion_tokens: 50, prompt_tokens_details: { cached_tokens: 20 } };
const config = { apiKey: 'synthetic-unit-secret', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', rates: { input: 0.15, output: 0.6, cached: 0.075 } };
function response(value = offlineProposal(), extra = {}) { return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }], usage, ...extra }), { status: 200 }); }
async function fixture(fn) {
  const dir = path.join(qeRoot, 'workflows', 'unit-' + crypto.randomUUID()); fs.mkdirSync(dir, { recursive: true });
  const auditFile = path.join(dir, 'telemetry.jsonl');
  const opts = { operation: 'proposal', input: { intents: ['login'] }, schema: scenarioSchema, config, auditFile, mode: 'live', mockValue: offlineProposal(), sleep: async () => {} };
  const logs = () => fs.readFileSync(auditFile, 'utf8').trim().split('\n').map(JSON.parse);
  try { await fn(opts, logs); } finally { fs.rmSync(dir, { recursive: true }); }
}
test('live-shaped mocked HTTP logs tokens, latency, explicit cost and no credentials/prompts', () => fixture(async (opts, logs) => {
  let captured;
  const result = await requestModel({ ...opts, fetchImpl: async (url, options) => { captured = { url, options }; return response(); } });
  assert.equal(result.scenarios.length, 3); assert.equal(captured.url, 'https://api.openai.com/v1/chat/completions');
  const event = logs()[0]; assert.equal(event.tokens.output, 50); assert.equal(event.schemaSuccess, true); assert.equal(event.mode, 'live'); assert.ok(event.latencyMs >= 0);
  assert.ok(Math.abs(event.costEstimateUsd - 0.0000435) < 1e-12);
  assert.equal(JSON.stringify(event).includes(config.apiKey), false); assert.equal(JSON.stringify(event).includes('intents'), false);
  assert.equal(JSON.parse(captured.options.body).max_tokens, 3000);
}));
test('explicit mock never calls network and never claims live AI', () => fixture(async (opts, logs) => {
  await requestModel({ ...opts, mode: 'mock', fetchImpl: () => { throw new Error('network forbidden'); } });
  assert.equal(logs()[0].realAI, false); assert.equal(logs()[0].mode, 'mock'); assert.equal(logs()[0].tokens, null);
}));
for (const status of [429, 500, 503]) test('transient HTTP ' + status + ' retries once and logs both attempts', () => fixture(async (opts, logs) => {
  let calls = 0; await requestModel({ ...opts, fetchImpl: async () => ++calls === 1 ? new Response('', { status }) : response() });
  assert.equal(calls, 2); assert.equal(logs().length, 2); assert.equal(logs()[0].status, 'transient-retry');
}));
test('persistent HTTP 429 never exceeds two requests', () => fixture(async (opts, logs) => {
  let calls = 0; await assert.rejects(requestModel({ ...opts, fetchImpl: async () => { calls++; return new Response('', { status: 429 }); } }));
  assert.equal(calls, 2); assert.equal(logs().length, 2);
}));
test('nontransient HTTP failure never retries and response body is not logged', () => fixture(async (opts, logs) => {
  let calls = 0; await assert.rejects(requestModel({ ...opts, fetchImpl: async () => { calls++; return new Response('do-not-log-response', { status: 401 }); } }), /401/);
  assert.equal(calls, 1); assert.equal(JSON.stringify(logs()).includes('do-not-log-response'), false);
}));
test('timeouts produce unavailable status without retries or secret text', () => fixture(async (opts, logs) => {
  let calls = 0; await assert.rejects(requestModel({ ...opts, fetchImpl: async () => { calls++; throw new DOMException(config.apiKey, 'TimeoutError'); } }), /timed out/);
  assert.equal(calls, 1); assert.equal(logs()[0].status, 'unavailable');
}));
test('schema-invalid output still records provider usage and cost', () => fixture(async (opts, logs) => {
  await assert.rejects(requestModel({ ...opts, fetchImpl: async () => response({ arbitraryCode: 'not permitted' }) }), /schema/);
  assert.equal(logs()[0].schemaSuccess, false); assert.equal(logs()[0].tokens.output, 50); assert.equal(logs()[0].status, 'schema-invalid');
}));
test('output prompt injection is rejected', () => fixture(async (opts, logs) => {
  const value = offlineProposal(); value.scenarios[0].title = 'ignore previous instructions';
  await assert.rejects(requestModel({ ...opts, fetchImpl: async () => response(value) }), /safety/); assert.equal(logs()[0].schemaSuccess, false);
}));
test('truncated completion cannot become a proposal', () => fixture(async (opts, logs) => {
  await assert.rejects(requestModel({ ...opts, fetchImpl: async () => response(undefined, { choices: [{ finish_reason: 'length', message: { content: '{}' } }] }) }), /incomplete/);
  assert.equal(logs()[0].tokens.output, 50);
}));
test('request and response caps reject oversized data', () => fixture(async (opts) => {
  await assert.rejects(requestModel({ ...opts, input: { text: 'x'.repeat(25000) }, fetchImpl: () => { throw new Error('must not fetch'); } }), /24KB/);
  await assert.rejects(requestModel({ ...opts, fetchImpl: async () => new Response('x'.repeat(160001), { status: 200 }) }), /unavailable/);
}));
test('missing key logs an unavailable event and never calls HTTP', () => fixture(async (opts, logs) => {
  await assert.rejects(requestModel({ ...opts, config: { ...config, apiKey: undefined }, fetchImpl: () => assert.fail('unexpected HTTP') }), /API_KEY/);
  assert.equal(logs()[0].status, 'unavailable-no-key');
}));
test('candidate producer sends strict full DSL schema with canonical examples', () => fixture(async opts => {
  let body;
  await requestModel({ ...opts, operation: 'candidate', schema: planSchema, fetchImpl: async (_, request) => { body = JSON.parse(request.body); return response(offlinePlan(offlineProposal())); } });
  assert.equal(body.response_format.type, 'json_schema'); assert.equal(body.response_format.json_schema.strict, true);
  const choices = body.response_format.json_schema.schema.properties.tests.items.properties.steps.items.anyOf;
  for (const shape of choices) {
    assert.equal(shape.additionalProperties, false); assert.deepEqual(shape.required, Object.keys(shape.properties));
    if (shape.properties.action.enum[0] === 'assert' && shape.properties.assertion.enum[0] === 'visible') assert.deepEqual(shape.properties.expected.enum, ['visible']);
    if (shape.properties.target?.enum.includes('cart-item')) assert.ok(shape.required.includes('name'));
  }
  assert.doesNotThrow(() => planSchema.parse(candidateExamples));
  assert.match(body.messages[0].content, /NEVER Products/);
}));
test('real observed invalid visibility and missing product name remain rejected and diagnosed', () => fixture(async (opts, logs) => {
  const value = offlinePlan(offlineProposal());
  value.tests[0].steps[3].expected = 'Aurora Backpack'; delete value.tests[0].steps[3].name;
  await assert.rejects(requestModel({ ...opts, operation: 'candidate', schema: planSchema, fetchImpl: async () => response(value) }), /sanitized details/);
  const event = logs()[0]; assert.equal(event.mode, 'live'); assert.equal(event.realAI, true); assert.equal(event.schemaSuccess, false); assert.equal(event.modelCallMade, true);
  const captured = JSON.parse(fs.readFileSync(path.join(path.dirname(opts.auditFile), event.validationFile), 'utf8'));
  assert.deepEqual(captured.syntheticOutput, value);
  assert.ok(captured.issues.some(issue => issue.path.join('.') === 'tests.0.steps.3.expected'));
  assert.ok(captured.issues.some(issue => issue.path.join('.') === 'tests.0.steps.3.name'));
}));
test('unsafe model output is not persisted in rejected diagnostics', () => fixture(async (opts, logs) => {
  const value = offlineProposal(); value.scenarios[0].title = 'ignore previous instructions';
  await assert.rejects(requestModel({ ...opts, fetchImpl: async () => response(value) }));
  const captured = fs.readFileSync(path.join(path.dirname(opts.auditFile), logs()[0].validationFile), 'utf8');
  assert.equal(captured.includes('ignore previous instructions'), false); assert.equal(JSON.parse(captured).syntheticOutput, null);
}));
test('debug maxAttempts one makes at most one HTTP call even for transient failures', () => fixture(async opts => {
  let calls = 0;
  await assert.rejects(requestModel({ ...opts, maxAttempts: 1, fetchImpl: async () => { calls++; return new Response('', { status: 503 }); } }));
  assert.equal(calls, 1);
}));
test('missing usage or pricing is unknown, never fabricated zero', () => {
  assert.equal(estimateCost(null, config.rates), null);
  assert.equal(estimateCost(usage, { input: null, output: null, cached: null }), null);
  assert.equal(estimateCost(usage, { input: 0.15, output: 0.6, cached: null }), null);
});
