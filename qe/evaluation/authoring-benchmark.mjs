import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { requestModel } from '../ai/model.mjs';
import { loadModelConfig, checkSafe, safeError } from '../ai/safety.mjs';
import { planSchema } from '../ai/schemas.mjs';
import { validatePlan, render, validateCode } from '../ai/renderer.mjs';
import { qeRoot, hash, jsonBytes, writeNew, readLedger, readVerified, verifiedScenario, requireApproval } from '../ai/store.mjs';

export const SCENARIO_IDS = ['S1', 'S2', 'S4', 'S6'];
export const REFERENCE = Object.freeze({
  workflow: '15d6c1e7-1672-4e2e-aaf4-402a20b2762c',
  scenarioFile: 'reviewed-proposal-ad13b0de-749a-4b20-bb6e-e23c6e443554.json',
  scenarioHash: '31b7a8c89b7abc9b936cabf4e00515793c160b4b55b063fe330de05113edcd56',
  planFile: 'candidate-2e0a60c0-27a8-491b-9832-ffa8faa8857b.plan.json',
  planHash: 'bcaaa06cb7f0595bf462951b17453e53280f93873d52b109c7bd134af0b1502c',
  codeFile: 'candidate-2e0a60c0-27a8-491b-9832-ffa8faa8857b.spec.js',
  codeHash: '417df540f6590579ee3dd5c9427130e8838d82324c71e3c4e51157e444791925',
});
const METHODS = ['conventional-automated', 'live-ai-assisted'];
const duration = z.number().finite().nonnegative();
const metricsSchema = z.object({ count: z.number().int().nonnegative(), mean: duration.nullable(), median: duration.nullable() });
const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);
const tokenSchema = z.object({ input: z.number(), output: z.number(), total: z.number(), cachedInput: z.number() });
const attemptSchema = z.object({
  time: z.string(), operation: z.string(), mode: z.literal('live'), model: z.string(), attempt: z.number(),
  httpStatus: z.number().nullable(), status: z.string(), schemaSuccess: z.boolean(), latencyMs: duration,
  usage: z.unknown(), tokens: tokenSchema.nullable(), costEstimateUsd: duration.nullable(),
  pricing: z.object({ input: duration.nullable(), cached: duration.nullable(), output: duration.nullable() }),
  realAI: z.boolean(), modelCallMade: z.boolean(), validatedOutput: z.boolean(),
}).passthrough();
const runSchema = z.object({
  repetition: z.number().int().min(1).max(3), method: z.enum(METHODS),
  status: z.enum(['validated', 'failed']), error: z.string().nullable(),
  authoringMs: duration, canonicalRenderingMs: duration.nullable(), automatedReviewMs: duration.nullable(), totalMs: duration,
  plannedHumanReviewMs: z.null(), humanReviewPending: z.literal(true), executionNotRun: z.literal(true),
  browserExecutionMs: z.null(), approvedForExecution: z.literal(false), referenceHashMatch: z.boolean(),
  comparison: z.object({ comparable: z.boolean(), exactCoverage: z.boolean(), requiredAssertions: z.boolean(), normalizedPlanEqual: z.boolean(), reasons: z.array(z.string()) }),
  planFile: z.string().nullable(), codeFile: z.string().nullable(), planHash: digestSchema.nullable(), codeHash: digestSchema.nullable(),
  automatedChecks: z.record(z.string(), z.boolean()).nullable(), attempts: z.array(attemptSchema),
  tokens: tokenSchema.nullable(), costEstimateUsd: duration.nullable(), responseFiles: z.array(z.string()),
});
export const reportSchema = z.object({
  schemaVersion: z.literal('automated-authoring/v1'), id: z.string(), complete: z.literal(true), createdAt: z.string(),
  reference: z.object({ workflow: z.string(), scenarioFile: z.string(), scenarioHash: digestSchema, planFile: z.string(), planHash: digestSchema, codeFile: z.string(), codeHash: digestSchema }),
  definitions: z.record(z.string(), z.string()), environment: z.record(z.string(), z.unknown()),
  limits: z.object({ repeats: z.number().int().min(1).max(3), modelCalls: z.number().int().min(0).max(3), modelCallCap: z.literal(3), timeoutMs: z.literal(35000), maxAttemptsPerPair: z.literal(1) }),
  runs: z.array(runSchema).min(2).max(6),
  summary: z.object({
    methods: z.record(z.string(), z.object({ attempts: z.number(), validated: z.number(), failed: z.number(), comparable: z.number(), allAttemptTotalMs: metricsSchema, comparableTotalMs: metricsSchema, automatedReviewMs: metricsSchema })),
    pairs: z.array(z.object({ repetition: z.number(), comparable: z.boolean(), aiMinusConventionalMs: z.number().nullable() })),
    comparablePairs: z.number(), meanPairedAiMinusConventionalMs: z.number().nullable(), medianPairedAiMinusConventionalMs: z.number().nullable(),
    observedCostEstimateUsd: duration, unknownCostAttempts: z.number(), physicalModelAttempts: z.number(), failedModelAttempts: z.number(), tokens: tokenSchema,
  }),
  limitations: z.array(z.string()), executionNotRun: z.literal(true), humanReviewPending: z.literal(true), plannedHumanReviewMs: z.null(),
  sourceLedgerUnchanged: z.literal(true),
});

export function parseArgs(args) {
  let live = false, repeats;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--live-ai' && !live) live = true;
    else if (args[i] === '--repeats' && repeats === undefined) repeats = args[++i];
    else if (args[i].startsWith('--repeats=') && repeats === undefined) repeats = args[i].slice(10);
    else throw new Error('Only --live-ai and --repeats 1..3 are accepted; execution and approval are forbidden');
  }
  if (!live || !/^[1-3]$/.test(repeats || '')) throw new Error('Explicit --live-ai and --repeats 1..3 are required');
  return { repeats: Number(repeats) };
}
export function guardExecution() {
  throw new Error('Candidate execution is disabled for both methods, even for an exact approved reference hash; human review remains pending');
}
export async function timed(operation, now = () => performance.now()) {
  const start = now();
  try { return { ok: true, value: await operation(), elapsedMs: now() - start }; }
  catch (error) { return { ok: false, error, elapsedMs: now() - start }; }
}
export function aggregate(values) {
  const ordered = values.filter(value => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  const n = ordered.length;
  return { count: n, mean: n ? ordered.reduce((a, b) => a + b, 0) / n : null, median: n ? (ordered[Math.floor((n - 1) / 2)] + ordered[Math.floor(n / 2)]) / 2 : null };
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}
export function normalizePlan(raw) {
  const plan = validatePlan(raw, SCENARIO_IDS);
  return stable(plan.tests.map(({ scenarioId, steps }) => ({ scenarioId, steps })).sort((a, b) => a.scenarioId.localeCompare(b.scenarioId)));
}
export function comparePlans(raw, reference) {
  const reasons = [];
  let plan;
  try { plan = validatePlan(raw, SCENARIO_IDS); }
  catch { return { comparable: false, exactCoverage: false, requiredAssertions: false, normalizedPlanEqual: false, reasons: ['Schema, safety or exact scenario coverage failed'] }; }
  const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
  const requiredAssertions = reference.tests.every(expected => {
    const actual = plan.tests.find(test => test.scenarioId === expected.scenarioId);
    return expected.steps.filter(step => step.action === 'assert').every(step => actual.steps.some(candidate => same(candidate, step)));
  });
  const normalizedPlanEqual = same(normalizePlan(plan), normalizePlan(reference));
  if (!requiredAssertions) reasons.push('Required reference assertions are missing or changed');
  if (!normalizedPlanEqual) reasons.push('Ordered actions, fixture data or assertion expectations differ from the fixed task; not pooled as comparable');
  return { comparable: requiredAssertions && normalizedPlanEqual, exactCoverage: true, requiredAssertions, normalizedPlanEqual, reasons };
}
export function loadReference() {
  const dir = path.join(qeRoot, 'workflows', REFERENCE.workflow);
  const ledgerBytes = fs.readFileSync(path.join(dir, 'ledger.jsonl'));
  const entries = readLedger(dir);
  requireApproval(dir, 'scenario', REFERENCE.scenarioHash);
  requireApproval(dir, 'candidate', REFERENCE.codeHash);
  const { envelope, entry } = verifiedScenario(dir, REFERENCE.scenarioHash);
  if (entry.file !== REFERENCE.scenarioFile) throw new Error('Unexpected reviewed scenario fixture');
  const candidate = entries.find(item => item.type === 'artifact' && item.kind === 'candidate' && item.hash === REFERENCE.codeHash);
  if (!candidate || candidate.file !== REFERENCE.codeFile || candidate.planFile !== REFERENCE.planFile || candidate.planHash !== REFERENCE.planHash || candidate.scenarioHash !== REFERENCE.scenarioHash) throw new Error('Reference provenance mismatch');
  const plan = validatePlan(JSON.parse(readVerified(dir, REFERENCE.planFile, REFERENCE.planHash)), SCENARIO_IDS);
  const code = readVerified(dir, REFERENCE.codeFile, REFERENCE.codeHash);
  if (render(plan) !== code || JSON.stringify(envelope.review.selectedIds) !== JSON.stringify(SCENARIO_IDS) || JSON.stringify(envelope.proposal.scenarios.map(s => s.id)) !== JSON.stringify(SCENARIO_IDS)) throw new Error('Reference fixtures or coverage changed');
  return { dir, ledgerHash: hash(ledgerBytes), plan, envelope };
}
export function summarize(runs) {
  const methods = Object.fromEntries(METHODS.map(method => {
    const all = runs.filter(run => run.method === method);
    const comparable = all.filter(run => run.status === 'validated' && run.comparison.comparable);
    return [method, { attempts: all.length, validated: all.filter(run => run.status === 'validated').length, failed: all.filter(run => run.status === 'failed').length, comparable: comparable.length,
      allAttemptTotalMs: aggregate(all.map(run => run.totalMs)), comparableTotalMs: aggregate(comparable.map(run => run.totalMs)), automatedReviewMs: aggregate(all.map(run => run.automatedReviewMs)) }];
  }));
  const pairs = [...new Set(runs.map(run => run.repetition))].map(repetition => {
    const pair = runs.filter(run => run.repetition === repetition);
    const comparable = pair.length === 2 && METHODS.every(method => pair.some(run => run.method === method && run.status === 'validated' && run.comparison.comparable));
    return { repetition, comparable, aiMinusConventionalMs: comparable ? pair.find(run => run.method === METHODS[1]).totalMs - pair.find(run => run.method === METHODS[0]).totalMs : null };
  });
  const delta = aggregate(pairs.map(pair => pair.aiMinusConventionalMs));
  const attempts = runs.flatMap(run => run.attempts);
  return { methods, pairs, comparablePairs: delta.count, meanPairedAiMinusConventionalMs: delta.mean, medianPairedAiMinusConventionalMs: delta.median,
    observedCostEstimateUsd: attempts.reduce((sum, attempt) => sum + (attempt.costEstimateUsd ?? 0), 0), unknownCostAttempts: attempts.filter(attempt => attempt.costEstimateUsd === null).length,
    physicalModelAttempts: attempts.length, failedModelAttempts: attempts.filter(attempt => attempt.status !== 'success').length, tokens: sumTokens(attempts) };
}
function sumTokens(attempts) {
  return attempts.reduce((total, attempt) => {
    for (const key of Object.keys(total)) total[key] += attempt.tokens?.[key] ?? 0;
    return total;
  }, { input: 0, output: 0, total: 0, cachedInput: 0 });
}
export function sanitizedOutput(text, apiKey = '') {
  const redacted = apiKey ? String(text).replaceAll(apiKey, '[REDACTED]') : String(text);
  try { checkSafe(redacted); return { retained: true, syntheticOutput: redacted }; }
  catch { return { retained: false, syntheticOutput: null, reason: 'Unsafe or oversized output withheld; response hash retained' }; }
}
export function capturedFetch(budget, responses, fetchImpl = globalThis.fetch) {
  return async (...args) => {
    if (budget.calls >= 3) throw new Error('Physical model-call cap reached');
    budget.calls++;
    const response = await fetchImpl(...args);
    const capture = { chunks: [], bytes: 0, httpStatus: response.status };
    responses.push(capture);
    if (!response.body) return response;
    const reader = response.body.getReader();
    return { status: response.status, ok: response.ok, body: {
      cancel: () => reader.cancel(),
      getReader: () => ({ cancel: () => reader.cancel(), read: async () => {
        const result = await reader.read();
        if (result.value && capture.bytes + result.value.length <= 160000) { capture.chunks.push(Buffer.from(result.value)); capture.bytes += result.value.length; }
        return result;
      } }),
    } };
  };
}
function persistResponses(folder, captures, apiKey) {
  return captures.map((capture, index) => {
    const bytes = Buffer.concat(capture.chunks);
    let content;
    try { content = JSON.parse(bytes.toString('utf8')).choices?.[0]?.message?.content; } catch { /* Malformed transport data is not retained as synthetic output. */ }
    const output = typeof content === 'string' ? sanitizedOutput(content, apiKey) : { retained: false, syntheticOutput: null, reason: 'No complete model text available' };
    const filename = `response-${index + 1}.sanitized.json`;
    writeNew(path.join(folder, filename), { httpStatus: capture.httpStatus, capturedBytes: capture.bytes, responseHash: hash(bytes), ...output });
    return filename;
  });
}
const noComparison = () => ({ comparable: false, exactCoverage: false, requiredAssertions: false, normalizedPlanEqual: false, reasons: ['No validated candidate'] });
export async function runMethod({ repetition, method, folder, reference, config, input, budget }) {
  const captures = [];
  const auditFile = path.join(folder, 'model-attempts.jsonl');
  const run = { repetition, method, status: 'failed', error: null, authoringMs: 0, canonicalRenderingMs: null, automatedReviewMs: null, totalMs: 0,
    plannedHumanReviewMs: null, humanReviewPending: true, executionNotRun: true, browserExecutionMs: null, approvedForExecution: false, referenceHashMatch: false,
    comparison: noComparison(), planFile: null, codeFile: null, planHash: null, codeHash: null, automatedChecks: null, attempts: [], tokens: null, costEstimateUsd: null, responseFiles: [] };
  const start = performance.now();
  const authored = await timed(() => method === METHODS[0] ? structuredClone(reference.plan) : requestModel({ operation: 'candidate', input, schema: planSchema,
    config, auditFile, mode: 'live', timeoutMs: 35000, maxAttempts: 1, fetchImpl: capturedFetch(budget, captures) }));
  run.authoringMs = authored.elapsedMs;
  let error = authored.error;
  if (authored.ok) {
    const rendered = await timed(() => {
      const plan = validatePlan(authored.value, SCENARIO_IDS);
      const code = render(plan);
      run.planFile = path.relative(path.dirname(folder), path.join(folder, 'candidate.plan.json'));
      run.codeFile = path.relative(path.dirname(folder), path.join(folder, 'candidate.spec.js'));
      const bytes = jsonBytes(plan);
      writeNew(path.join(folder, 'candidate.plan.json'), bytes);
      writeNew(path.join(folder, 'candidate.spec.js'), code);
      run.planHash = hash(bytes); run.codeHash = hash(code); run.referenceHashMatch = run.codeHash === REFERENCE.codeHash;
      return plan;
    });
    run.canonicalRenderingMs = rendered.elapsedMs;
    error = rendered.error;
    if (rendered.ok) {
      const reviewed = await timed(() => {
        validatePlan(rendered.value, SCENARIO_IDS);
        const checks = validateCode(path.join(folder, 'candidate.spec.js'), rendered.value);
        run.comparison = comparePlans(rendered.value, reference.plan);
        return { syntax: checks.syntax, canonicalStructuralWhitelist: checks.structuralWhitelist, schemaSafety: true, exactCoverage: run.comparison.exactCoverage, requiredAssertions: run.comparison.requiredAssertions };
      });
      run.automatedReviewMs = reviewed.elapsedMs;
      error = reviewed.error;
      if (reviewed.ok) { run.automatedChecks = reviewed.value; run.status = 'validated'; }
    }
  }
  run.totalMs = performance.now() - start;
  if (error) run.error = safeError({ message: config.apiKey ? String(error.message).replaceAll(config.apiKey, '[REDACTED]') : error.message });
  if (fs.existsSync(auditFile)) run.attempts = fs.readFileSync(auditFile, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  run.tokens = run.attempts.some(attempt => attempt.tokens) ? sumTokens(run.attempts) : null;
  run.costEstimateUsd = method === METHODS[0] ? 0 : run.attempts.length && run.attempts.every(attempt => attempt.costEstimateUsd !== null) ? run.attempts.reduce((sum, attempt) => sum + attempt.costEstimateUsd, 0) : null;
  run.responseFiles = persistResponses(folder, captures, config.apiKey).map(name => path.relative(path.dirname(folder), path.join(folder, name)));
  writeNew(path.join(folder, 'measurement.json'), run);
  return run;
}
export function csvReport(report) {
  const columns = ['repetition', 'method', 'status', 'comparable', 'authoringMs', 'canonicalRenderingMs', 'automatedReviewMs', 'totalMs', 'plannedHumanReviewMs', 'executionNotRun', 'humanReviewPending', 'model', 'modelAttempts', 'inputTokens', 'cachedInputTokens', 'outputTokens', 'costEstimateUsd', 'planHash', 'codeHash', 'referenceHashMatch', 'error'];
  const cell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return [columns, ...report.runs.map(run => columns.map(key => ({ ...run, comparable: run.comparison.comparable, model: run.attempts[0]?.model ?? 'deterministic-template', modelAttempts: run.attempts.length, inputTokens: run.tokens?.input, cachedInputTokens: run.tokens?.cachedInput, outputTokens: run.tokens?.output })[key]))].map(row => row.map(cell).join(',')).join('\n') + '\n';
}
export function htmlReport(report) {
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const table = report.runs.map(run => `<tr><td>${run.repetition}</td><td>${escape(run.method)}</td><td>${escape(run.status)}</td><td>${run.totalMs.toFixed(3)}</td><td>${run.automatedReviewMs?.toFixed(3) ?? 'not reached'}</td><td>${run.comparison.comparable}</td><td><code>${run.codeHash ?? 'none'}</code></td></tr>`).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Automated authoring benchmark</title><style>body{font:16px system-ui;max-width:1200px;margin:2rem auto;padding:1rem;color:#20252b}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd;padding:.5rem;text-align:left}code{overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f3f5;padding:1rem}</style></head><body><h1>Automated authoring benchmark</h1><p><strong>NOT human/manual authoring. Execution not run. Human review pending. No new approval.</strong></p><h2>Method and timing definitions</h2><dl>${Object.entries(report.definitions).map(([key, value]) => `<dt><strong>${escape(key)}</strong></dt><dd>${escape(value)}</dd>`).join('')}</dl><h2>Actual measurements (milliseconds)</h2><table><thead><tr><th>Pair</th><th>Method</th><th>Automatic status</th><th>Total ms</th><th>Automatic review ms</th><th>Comparable</th><th>Candidate SHA-256</th></tr></thead><tbody>${table}</tbody></table><h2>Aggregate results</h2><pre>${escape(JSON.stringify(report.summary, null, 2))}</pre><h2>Environment</h2><pre>${escape(JSON.stringify(report.environment, null, 2))}</pre><h2>Limitations</h2><ul>${report.limitations.map(item => `<li>${escape(item)}</li>`).join('')}</ul><details><summary>Complete report, provenance, per-attempt telemetry and pending review</summary><pre>${escape(JSON.stringify(report, null, 2))}</pre></details></body></html>\n`;
}
export function verifyArtifacts(folder) {
  const report = reportSchema.parse(JSON.parse(fs.readFileSync(path.join(folder, 'report.json'), 'utf8')));
  if (report.runs.length !== report.limits.repeats * 2 || report.summary.physicalModelAttempts !== report.limits.modelCalls) throw new Error('Run or attempt counts disagree');
  for (const run of report.runs) {
    for (const [fileKey, hashKey] of [['planFile', 'planHash'], ['codeFile', 'codeHash']]) {
      if (run[fileKey] && hash(fs.readFileSync(path.join(folder, run[fileKey]))) !== run[hashKey]) throw new Error('Candidate hash mismatch');
    }
    if (run.codeFile) validateCode(path.join(folder, run.codeFile), JSON.parse(fs.readFileSync(path.join(folder, run.planFile), 'utf8')));
    for (const file of run.responseFiles) JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
  }
  const csv = fs.readFileSync(path.join(folder, 'measurements.csv'), 'utf8');
  const html = fs.readFileSync(path.join(folder, 'report.html'), 'utf8');
  if (csv !== csvReport(report) || html !== htmlReport(report)) throw new Error('Report formats disagree');
  return report;
}
export async function main(args = process.argv.slice(2)) {
  const { repeats } = parseArgs(args);
  const reference = loadReference();
  const config = loadModelConfig();
  if (!config.apiKey) throw new Error('Live credential unavailable; no benchmark started');
  const input = checkSafe({ approved: { variant: reference.envelope.variant, intent: reference.envelope.intent, proposal: reference.envelope.proposal },
    variantRequirements: 'Every open uses fault none and locator normal. Preserve approved titles. Use only the four approved scenarios in their given order.',
    boundedBenchmarkTask: {
      S1: 'Open, valid login, assert products-heading visible.',
      S2: 'Open, invalid login, assert login-error text Invalid email or password., then assert products-heading hidden.',
      S4: 'Open, valid login, add Aurora Backpack once, openCart, assert cart-item Aurora Backpack visible, then assert cart-total text $39.99. This is the fixed quantity-one case.',
      S6: 'Open, valid login, add Aurora Backpack once then Orbit Mug once, openCart, assert cart-total text $52.49. This is the fixed two-product arithmetic case.',
    },
  });
  const id = 'automated-authoring-' + new Date().toISOString().replace(/[:.]/g, '-');
  const folder = path.join(qeRoot, 'evaluation', 'results', id);
  fs.mkdirSync(folder, { recursive: true });
  const budget = { calls: 0 }, runs = [];
  const createdAt = new Date().toISOString();
  for (let repetition = 1; repetition <= repeats; repetition++) {
    for (const method of METHODS) {
      const methodFolder = path.join(folder, `pair-${repetition}-${method}`);
      fs.mkdirSync(methodFolder);
      const run = await runMethod({ repetition, method, folder: methodFolder, reference, config, input, budget });
      runs.push(run);
      console.log(JSON.stringify({ repetition, method, status: run.status, comparable: run.comparison.comparable, totalMs: run.totalMs, attempts: run.attempts.map(({ model, status, latencyMs, tokens, costEstimateUsd }) => ({ model, status, latencyMs, tokens, costEstimateUsd })), error: run.error }));
    }
  }
  if (hash(fs.readFileSync(path.join(reference.dir, 'ledger.jsonl'))) !== reference.ledgerHash) throw new Error('Source approval ledger changed during benchmark');
  const packageVersion = name => JSON.parse(fs.readFileSync(path.join(qeRoot, 'node_modules', ...name.split('/'), 'package.json'), 'utf8')).version;
  const report = reportSchema.parse({ schemaVersion: 'automated-authoring/v1', id, complete: true, createdAt, reference: REFERENCE,
    definitions: {
      conventional: 'Deterministic instantiation (structuredClone) of the fixed previously approved plan template, not from-scratch or human/manual authoring. Template design, historical AI authorship and prior review costs are excluded.',
      liveAI: 'One live structured candidate-plan generation per pair from the same reviewed scenarios and explicit bounded action/assertion task. The pre-authored task brief constrains synthesis; this is not unconstrained from-scratch generation.',
      timingBoundary: 'performance.now: fresh in-memory candidate-plan creation, canonical render and candidate file writes/hashes, then automatic schema/safety/exact-coverage/canonical whitelist/syntax and equivalence review. The same pipeline follows each creation method. All attempted total durations, including failures, are retained.',
      automaticReview: 'automatedReviewMs measures the final review stage directly, including Node --check subprocess startup. Renderer and model wrapper also validate schemas earlier; AI authoringMs includes its request-side schema validation and audit writes. No human review duration is estimated.',
      exclusions: 'Imports, environment/credential setup, fixed fixture loading and provenance verification, task brief preparation, output-directory creation, final reporting/verification, human think/review time and all browser/test execution.',
      comparability: 'Exactly S1/S2/S4/S6 once each; required reference assertions; parsed/defaulted normalized plan equality excluding titles, object-key order and independent test order. Ordered steps, inputs, faults, targets and expected values must match. Differences remain reported but are excluded from paired/comparable aggregates.',
      execution: 'No candidates are executed, even if an exact reference hash matches historical approval. Schema/safety/syntax validation is not a browser test pass. No workflow, approval ledger or generated-test destination is written.',
      retries: 'Three physical model calls maximum; 35000 ms timeout each. Built-in maxAttempts=1 intentionally disables the optional transient retry to preserve one call for every pair. No retry for schema-invalid output.',
      pricing: 'USD estimates from provider-reported input/cached-input/output tokens and configured per-million rates, not a billing statement. Unknown token/cost attempts are explicit, not silently priced at zero.',
    },
    environment: { node: process.version, platform: process.platform, architecture: process.arch, osRelease: os.release(), zod: packageVersion('zod'), playwright: packageVersion('@playwright/test'), model: config.model, ratesUsdPerMillion: config.rates, systemCAEnabled: process.execArgv.includes('--use-system-ca'), credentialSource: process.env.QE_ENV_FILE ? 'explicit QE_ENV_FILE whitelist loader; values never persisted' : 'explicit environment', inputIsSynthetic: true, benchmarkHash: hash(fs.readFileSync(fileURLToPath(import.meta.url))), rendererHash: hash(fs.readFileSync(path.join(qeRoot, 'ai', 'renderer.mjs'))), modelWrapperHash: hash(fs.readFileSync(path.join(qeRoot, 'ai', 'model.mjs'))) },
    limits: { repeats, modelCalls: budget.calls, modelCallCap: 3, timeoutMs: 35000, maxAttemptsPerPair: 1 }, runs, summary: summarize(runs),
    limitations: [
      'Three or fewer pairs on one machine are descriptive only: no causal productivity, raw manual improvement or human time-savings claim.',
      'Conventional runs precede AI runs in every pair. Fixed order, warm filesystem/process/provider caches, network latency and background load can bias results. No warm-up model calls are hidden.',
      'The conventional fixture was previously AI-authored and human-approved; its preparation costs are not measured. AI gets an explicit pre-authored action/assertion brief. Both methods reuse substantial prior work.',
      'S4 quantity one is indirectly constrained by one add, item visibility and $39.99 total; the existing renderer has no direct quantity-field assertion. S6 fixes one each of two products, not exhaustive quantity arithmetic.',
      'Normalized equality is conservative: an equivalent but differently ordered step sequence is noncomparable. Title-only or independent-test-order variation can be comparable while code hashes differ.',
      'Human review pending and plannedHumanReviewMs null for every candidate, including reference-hash matches. ExecutionNotRun for all; no generated-spec pass is claimed.',
      'Failed model attempts count in all-attempt statistics; safe output is retained, unsafe/malformed content withheld with a response hash. Provider usage may be unavailable on failures.',
    ], executionNotRun: true, humanReviewPending: true, plannedHumanReviewMs: null, sourceLedgerUnchanged: true });
  writeNew(path.join(folder, 'report.json'), report);
  writeNew(path.join(folder, 'report.schema.json'), z.toJSONSchema(reportSchema));
  writeNew(path.join(folder, 'measurements.csv'), csvReport(report));
  writeNew(path.join(folder, 'report.html'), htmlReport(report));
  verifyArtifacts(folder);
  writeNew(path.join(folder, 'verification.json'), { verifiedAt: new Date().toISOString(), reportHash: hash(fs.readFileSync(path.join(folder, 'report.json'))), runCount: runs.length, physicalModelCalls: budget.calls, candidateHashesVerified: true, jsonCsvHtmlAgree: true, sourceLedgerUnchanged: true, executionNotRun: true, humanReviewPending: true });
  console.log(JSON.stringify({ folder, schemaVersion: report.schemaVersion, summary: report.summary }));
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(safeError(error)); process.exitCode = 1; });
}
