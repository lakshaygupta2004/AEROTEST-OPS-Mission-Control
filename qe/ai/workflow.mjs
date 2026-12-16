import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { scenarioSchema, planSchema, diagnosisSchema, repairSchema, reviewerEditsSchema } from './schemas.mjs';
import { syntheticIntent, loadModelConfig, safeError, checkSafe } from './safety.mjs';
import { requestModel, audit } from './model.mjs';
import { qeRoot, newWorkflow, workflowPath, hash, writeNew, readLedger, record, readVerified, requireApproval, approve, artifact, verifiedScenario } from './store.mjs';
import { render, validatePlan, validateCode, exactDiff } from './renderer.mjs';
import { collectEvidence, groundedDiagnosis, guardDiagnosis, reextractTraceEvidence, evidenceParserVersion } from './evidence.mjs';
import { offlineProposal, offlinePlan } from './offline.mjs';

function modeOptions(options, dir) {
  if (options.liveAI === options.mock) throw new Error('Choose exactly one of --live-ai or --mock; mock never satisfies live AI requirements');
  return { mode: options.liveAI ? 'live' : 'mock', config: options.liveAI ? loadModelConfig(options.env || process.env) : null, auditFile: path.join(dir, 'telemetry.jsonl'), ...(options.modelOverrides || {}) };
}
function proposalRecord(dir) {
  const entry = readLedger(dir).findLast(e => e.type === 'artifact' && e.kind === 'scenario' && e.reviewed);
  if (!entry) throw new Error('Explicit human scenario selection is required; use review --select before approval');
  const result = verifiedScenario(dir, entry.hash);
  scenarioSchema.parse(result.envelope.proposal);
  return result;
}
function candidateRecord(dir, candidateId) {
  const entries = readLedger(dir).filter(e => e.type === 'artifact' && ['candidate', 'repair'].includes(e.kind));
  const entry = candidateId ? entries.find(e => e.id === candidateId) : entries.at(-1);
  if (!entry) throw new Error('No matching candidate');
  const code = readVerified(dir, entry.file, entry.hash);
  const plan = JSON.parse(readVerified(dir, entry.planFile, entry.planHash));
  verifiedScenario(dir, entry.scenarioHash);
  requireApproval(dir, 'scenario', entry.scenarioHash);
  validateCode(path.join(dir, entry.file), plan);
  if (entry.kind === 'repair') {
    const parent = candidateRecord(dir, entry.parentCandidate);
    requireApproval(dir, parent.entry.kind, parent.entry.hash);
    const diff = readVerified(dir, entry.diffFile, entry.diffHash);
    readVerified(dir, entry.patchFile, entry.patchHash);
    if (diff !== exactDiff(parent.code, code, parent.entry.file, entry.file)) throw new Error('Repair diff does not match the exact candidate change');
    loadRun(dir, entry.run);
  }
  return { entry, plan, code };
}
function validateVariant(plan, variant, repaired = false) {
  for (const step of plan.tests.flatMap(t => t.steps).filter(s => s.action === 'open')) {
    if (step.fault !== (variant === 'wrong-total' ? 'wrong-total' : 'none') || step.locator !== (variant === 'missing-locator' ? 'renamed-search' : 'normal')) throw new Error('Plan does not preserve the approved synthetic variant');
  }
  if (variant === 'missing-locator' && !repaired && !plan.tests.some(t => t.steps.some(s => s.action === 'search' && s.locator === 'search-input'))) throw new Error('Missing-locator demonstration requires an explicit search-input step');
  if (variant === 'wrong-total' && !plan.tests.some(t => t.steps.some(s => s.action === 'assert' && s.target === 'cart-total' && s.assertion === 'text' && /^\$\d+\.\d{2}$/.test(s.expected) && s.expected !== '$0.00'))) throw new Error('Wrong-total demonstration requires a nonzero cart-total text assertion');
}
export async function propose(options) {
  const intent = syntheticIntent(options.story);
  const variant = options.variant || 'normal';
  if (!['normal', 'wrong-total', 'missing-locator'].includes(variant)) throw new Error('Unsupported synthetic variant');
  const { id, dir } = newWorkflow(options.root || qeRoot);
  const client = modeOptions(options, dir);
  let proposal; let mode = client.mode; let unavailable = null;
  try { proposal = await requestModel({ ...client, operation: 'proposal', input: { ...intent, variant }, schema: scenarioSchema, mockValue: offlineProposal() }); }
  catch (error) {
    unavailable = safeError(error); mode = 'mock'; proposal = scenarioSchema.parse(offlineProposal());
    audit(client.auditFile, { operation: 'proposal-fallback', mode: 'mock', model: 'deterministic-offline', status: 'fallback', schemaSuccess: true, latencyMs: 0, tokens: null, usage: null, costEstimateUsd: null, realAI: false });
  }
  const envelope = { mode, realAI: mode === 'live', fallback: Boolean(unavailable), unavailable, variant, intent, proposal };
  writeNew(path.join(dir, 'proposal.json'), envelope);
  const entry = artifact(dir, 'scenario', 'proposal.json', { mode, realAI: envelope.realAI });
  return { workflow: id, path: path.join(dir, 'proposal.json'), hash: entry.hash, mode, realAI: envelope.realAI, unavailable, telemetry: client.auditFile, next: `review --workflow ${id} --select SCENARIO_IDS` };
}
export function review(options) {
  const root = options.root || qeRoot; const dir = workflowPath(options.workflow, root);
  const ledger = readLedger(dir);
  if (ledger.some(e => e.type === 'artifact' && ['candidate', 'repair'].includes(e.kind))) throw new Error('Scenario review is frozen after candidate creation; start a new workflow for changed requirements');
  const original = ledger.find(e => e.type === 'artifact' && e.kind === 'scenario' && !e.reviewed && e.file === 'proposal.json');
  if (!original) throw new Error('Original AI proposal not found');
  const { envelope } = verifiedScenario(dir, original.hash, false);
  const source = scenarioSchema.parse(envelope.proposal);
  if (typeof options.select !== 'string' || !/^S[1-9][0-9]?(?:,S[1-9][0-9]?)*$/.test(options.select)) throw new Error('--select requires explicit comma-separated scenario IDs, such as S1,S2,S3');
  const selectedIds = options.select.split(',');
  if (new Set(selectedIds).size !== selectedIds.length || selectedIds.some(id => !source.scenarios.some(s => s.id === id))) throw new Error('Selection contains duplicate or unknown scenario IDs');
  let changes = []; let reason = options.reason || 'Explicit reviewer selection; unselected scenarios rejected.'; let reviewerFileHash = null;
  if (options.edits) {
    const file = path.resolve(root, options.edits);
    const relative = path.relative(fs.realpathSync(root), fs.realpathSync(file));
    if (relative.startsWith('..') || path.isAbsolute(relative) || path.extname(file) !== '.json' || fs.lstatSync(file).isSymbolicLink() || fs.statSync(file).size > 8192) throw new Error('Reviewer edits must be a regular JSON file within qe, at most 8KB');
    const bytes = fs.readFileSync(file); reviewerFileHash = hash(bytes);
    const document = reviewerEditsSchema.parse(checkSafe(JSON.parse(bytes.toString('utf8'))));
    changes = document.edits; reason = options.reason || document.reason;
    if (new Set(changes.map(e => e.id)).size !== changes.length || changes.some(e => !selectedIds.includes(e.id))) throw new Error('Edits must target distinct selected scenario IDs only');
  }
  checkSafe(reason);
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 240) throw new Error('Reviewer reason must contain 1-240 characters');
  const proposal = scenarioSchema.parse(checkSafe({ scenarios: selectedIds.map(id => ({ ...source.scenarios.find(s => s.id === id), ...changes.find(e => e.id === id) })) }));
  const rejectedIds = source.scenarios.filter(s => !selectedIds.includes(s.id)).map(s => s.id);
  const edits = changes.map(change => ({ id: change.id, before: source.scenarios.find(s => s.id === change.id), after: proposal.scenarios.find(s => s.id === change.id) }));
  const reviewId = crypto.randomUUID(); const file = `reviewed-proposal-${reviewId}.json`;
  const reviewData = { id: reviewId, sourceHash: original.hash, sourceFile: original.file, selectedIds, rejectedIds, edits, reason, reviewerFileHash, reviewedBy: 'explicit-human-cli' };
  writeNew(path.join(dir, file), { ...envelope, proposal, review: reviewData });
  const entry = artifact(dir, 'scenario', file, { id: reviewId, reviewed: true, sourceHash: original.hash, sourceFile: original.file, mode: envelope.mode, realAI: envelope.realAI });
  record(dir, { type: 'scenario-review', reviewId, file, hash: entry.hash, sourceHash: original.hash, selectedIds, rejectedIds, selectedCount: selectedIds.length, rejectedCount: rejectedIds.length, editedCount: edits.length, edits, reason, approved: false });
  return { workflow: options.workflow, review: reviewId, path: path.join(dir, file), hash: entry.hash, originalHash: original.hash, selectedIds, rejectedIds, editedCount: edits.length, mode: envelope.mode, realAI: envelope.realAI, approved: false, next: `approve --workflow ${options.workflow} --kind scenario --hash ${entry.hash}` };
}
export function approveArtifact(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  const entry = approve(dir, options.kind, options.hash);
  return { workflow: options.workflow, approved: entry.kind, hash: entry.hash, ledger: path.join(dir, 'ledger.jsonl') };
}
export async function candidate(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  const { entry: scenario, envelope } = proposalRecord(dir);
  requireApproval(dir, 'scenario', scenario.hash);
  if (readLedger(dir).some(e => e.type === 'artifact' && e.kind === 'candidate')) throw new Error('A candidate already exists; begin a new workflow for revised plans');
  const client = modeOptions(options, dir);
  if (client.mode === 'live' && !envelope.realAI) throw new Error('Live candidate requires an approved live proposal; offline fallback is not real AI');
  const raw = await requestModel({ ...client, operation: 'candidate', input: { approved: { variant: envelope.variant, intent: envelope.intent, proposal: envelope.proposal }, variantRequirements: envelope.variant === 'missing-locator' ? 'Every open uses locator renamed-search, fault none. Include search-input search in the happy test intentionally to demonstrate a stale locator.' : envelope.variant === 'wrong-total' ? 'Every open uses fault wrong-total, locator normal. Keep correct arithmetic assertions to expose the app defect.' : 'Every open uses fault none and locator normal.' }, schema: planSchema, mockValue: offlinePlan(envelope.proposal, envelope.variant) });
  const plan = validatePlan(raw, envelope.proposal.scenarios.map(s => s.id));
  validateVariant(plan, envelope.variant);
  const id = crypto.randomUUID(); const planFile = `candidate-${id}.plan.json`; const file = `candidate-${id}.spec.js`;
  writeNew(path.join(dir, planFile), plan); writeNew(path.join(dir, file), render(plan));
  const validation = validateCode(path.join(dir, file), plan);
  const entry = artifact(dir, 'candidate', file, { id, planFile, planHash: hash(fs.readFileSync(path.join(dir, planFile))), scenarioHash: scenario.hash, mode: client.mode, realAI: client.mode === 'live' });
  return { workflow: options.workflow, candidate: id, path: path.join(dir, file), plan: path.join(dir, planFile), hash: entry.hash, validation, mode: client.mode, realAI: entry.realAI, next: `approve --workflow ${options.workflow} --kind candidate --hash ${entry.hash}` };
}
function childEnvironment(output) {
  const result = {};
  for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'COMSPEC', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'TEMP', 'TMP', 'CI', 'PLAYWRIGHT_BROWSERS_PATH']) if (process.env[key]) result[key] = process.env[key];
  const env = process.env.QE_ENV || 'local';
  if (!['local', 'staging'].includes(env)) throw new Error('QE_ENV must be local or staging');
  const channel = process.env.QE_BROWSER_CHANNEL;
  if (channel && !['chromium', 'msedge', 'chrome'].includes(channel)) throw new Error('Unsupported browser channel');
  return { ...result, QE_ENV: env, QE_OUTPUT_DIR: output, QE_INCLUDE_GENERATED: 'true', ...(channel ? { QE_BROWSER_CHANNEL: channel } : {}) };
}
export async function executeApproved(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  const lock = path.join(dir, 'execution.lock');
  let descriptor;
  try { descriptor = fs.openSync(lock, 'wx', 0o600); } catch { throw new Error('Workflow execution is already locked; concurrent or interrupted execution requires investigation'); }
  try { return await executeUnlocked(options); }
  finally { fs.closeSync(descriptor); fs.unlinkSync(lock); }
}
async function executeUnlocked(options) {
  const root = options.root || qeRoot; const dir = workflowPath(options.workflow, root);
  const { entry, plan, code } = candidateRecord(dir, options.candidate);
  requireApproval(dir, entry.kind, entry.hash);
  const existing = readLedger(dir).filter(e => e.type === 'run-start');
  if (existing.length >= 2) throw new Error('Bounded recovery exhausted: at most two total executions per workflow');
  if (existing.length) {
    const previous = existing[0];
    if (entry.kind === 'repair') {
      if (entry.parentCandidate !== previous.candidate) throw new Error('Repair must descend from the original executed candidate');
    } else {
      if (!options.retry || previous.candidate !== entry.id) throw new Error('Repeat execution requires --retry of the same approved candidate');
      const decision = readLedger(dir).findLast(e => e.type === 'diagnosis' && e.run === previous.run);
      if (!decision) throw new Error('Retry requires an evidence-backed environment diagnosis');
      const diagnosis = JSON.parse(readVerified(dir, decision.file, decision.hash));
      if (diagnosis.result.classification !== 'environment-data' || groundedDiagnosis(loadRun(dir, previous.run).evidence).classification !== 'environment-data') throw new Error('Only environment-data classification permits one unchanged retry');
    }
  } else if (entry.kind === 'repair') throw new Error('A repair cannot execute before the original approved test');
  const generatedDir = path.join(root, 'tests', 'generated'); fs.mkdirSync(generatedDir, { recursive: true });
  const generatedFile = `reviewed-${options.workflow}-${entry.id}.spec.js`; const target = path.join(generatedDir, generatedFile);
  if (fs.existsSync(target)) {
    if (fs.lstatSync(target).isSymbolicLink() || fs.readFileSync(target, 'utf8') !== code) throw new Error('Previously generated approved spec has changed');
  } else writeNew(target, code);
  validateCode(target, plan);
  const run = crypto.randomUUID(); const runDir = path.join(dir, 'runs', run); fs.mkdirSync(runDir, { recursive: true });
  const env = childEnvironment(runDir);
  const variant = verifiedScenario(dir, entry.scenarioHash).envelope.variant;
  record(dir, { type: 'run-start', run, candidate: entry.id, hash: entry.hash, generatedFile, recovery: existing.length === 1, environment: env.QE_ENV, variant, expectedClassification: entry.kind === 'repair' || variant === 'normal' ? 'none' : variant === 'wrong-total' ? 'app-defect' : 'test-script', outputDirectory: path.join('runs', run) });
  const runner = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
  const log = fs.openSync(path.join(runDir, 'runner.log'), 'wx', 0o600);
  let exitCode; let timedOut = false;
  try {
    exitCode = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [runner, 'test', generatedFile.replaceAll('.', '\\.') + '$', '--workers=1', '--retries=0', '--trace=on'], { cwd: root, env, shell: false, windowsHide: true, stdio: ['ignore', log, log] });
      const timer = setTimeout(() => { timedOut = true; child.kill(); }, 240000);
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('exit', code => { clearTimeout(timer); resolve(code ?? 1); });
    });
  } finally { fs.closeSync(log); }
  if (hash(fs.readFileSync(target)) !== entry.hash) throw new Error('Approved spec changed during execution; results cannot be trusted');
  const evidence = collectEvidence(runDir, generatedFile);
  writeNew(path.join(runDir, 'evidence.json'), evidence);
  record(dir, { type: 'run-end', run, candidate: entry.id, exitCode, timedOut, failed: evidence.failed, evidenceHash: hash(fs.readFileSync(path.join(runDir, 'evidence.json'))) });
  return { workflow: options.workflow, run, candidate: entry.id, exitCode, timedOut, passed: exitCode === 0 && !evidence.failed, output: runDir, report: path.join(runDir, 'report.json'), traces: evidence.traces, evidence: path.join(runDir, 'evidence.json'), next: `diagnose --workflow ${options.workflow} --run ${run} --${entry.mode === 'live' ? 'live-ai' : 'mock'}` };
}
function loadRun(dir, run) {
  const entry = readLedger(dir).find(e => e.type === 'run-end' && e.run === run);
  if (!entry) throw new Error('Completed run not found');
  const runDir = path.join(dir, 'runs', entry.run);
  const original = JSON.parse(readVerified(runDir, 'evidence.json', entry.evidenceHash));
  if (original.report && hash(fs.readFileSync(path.join(runDir, original.report.path))) !== original.report.sha256) throw new Error('Preserved report changed');
  for (const trace of original.traces) {
    const file = path.resolve(runDir, trace.path);
    if (path.relative(runDir, file).startsWith('..') || hash(fs.readFileSync(file)) !== trace.sha256) throw new Error('Preserved trace changed or escaped run directory');
  }
  const extraction = readLedger(dir).findLast(event => event.type === 'evidence-extraction' && event.run === run);
  const evidenceReference = extraction ? { file: extraction.file, hash: extraction.evidenceHash, parserVersion: extraction.parserVersion } : { file: 'evidence.json', hash: entry.evidenceHash, parserVersion: original.parserVersion || '1' };
  const evidence = extraction ? JSON.parse(readVerified(runDir, extraction.file, extraction.evidenceHash)) : original;
  if (extraction) {
    const sources = bundle => JSON.stringify({ report: bundle.report, traces: bundle.traces.map(trace => ({ id: trace.id, path: trace.path, sha256: trace.sha256 })), tests: bundle.tests, failed: bundle.failed });
    if (extraction.originalEvidenceHash !== entry.evidenceHash || sources(evidence) !== sources(original)) throw new Error('Re-extracted evidence does not reference the original immutable run sources');
  }
  return { entry, evidence, runDir, evidenceReference };
}
export function reextract(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  const { entry, evidence, runDir, evidenceReference } = loadRun(dir, options.run);
  const refreshed = reextractTraceEvidence(evidence, runDir);
  const file = `evidence-${crypto.randomUUID()}.json`;
  writeNew(path.join(runDir, file), refreshed);
  const evidenceHash = hash(fs.readFileSync(path.join(runDir, file)));
  record(dir, { type: 'evidence-extraction', run: options.run, file, evidenceHash, originalEvidenceHash: entry.evidenceHash, previousEvidenceHash: evidenceReference.hash, parserVersion: evidenceParserVersion, reportHash: refreshed.report?.sha256 || null, traceHashes: refreshed.traces.map(trace => trace.sha256), codeExecuted: false });
  return { workflow: options.workflow, run: options.run, path: path.join(runDir, file), hash: evidenceHash, originalEvidenceHash: entry.evidenceHash, parserVersion: evidenceParserVersion, codeExecuted: false, realAI: false, groundedPreview: groundedDiagnosis(refreshed), next: `diagnose --workflow ${options.workflow} --run ${options.run} --live-ai` };
}
export async function diagnose(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  const { evidence, evidenceReference } = loadRun(dir, options.run);
  const client = modeOptions(options, dir); const baseline = groundedDiagnosis(evidence);
  let mode = client.mode; let unavailable = null; let result; let modelProposal = null; let guard = null; let resultSource = 'offline';
  try {
    modelProposal = await requestModel({ ...client, operation: 'diagnosis', input: { failed: evidence.failed, evidence: evidence.evidence }, schema: diagnosisSchema, mockValue: baseline });
    const checked = guardDiagnosis(modelProposal, evidence);
    result = checked.result; guard = checked.guard; resultSource = client.mode === 'mock' ? 'offline' : checked.resultSource;
  } catch (error) {
    mode = 'mock'; unavailable = safeError(error); result = baseline;
    guard = { decision: 'unavailable', reasonCode: 'no-schema-valid-live-proposal' };
    audit(client.auditFile, { operation: 'diagnosis-fallback', mode: 'mock', model: 'deterministic-offline', status: 'fallback', schemaSuccess: true, latencyMs: 0, tokens: null, usage: null, costEstimateUsd: null, realAI: false });
  }
  const file = `diagnosis-${crypto.randomUUID()}.json`;
  writeNew(path.join(dir, file), { mode, realAI: mode === 'live', unavailable, run: options.run, evidenceReference, report: evidence.report, traces: evidence.traces, modelProposal, proposalSource: client.mode === 'live' ? 'model' : 'offline', guard, resultSource, result });
  const entry = record(dir, { type: 'diagnosis', run: options.run, file, hash: hash(fs.readFileSync(path.join(dir, file))), mode, classification: result.classification, modelClassification: modelProposal?.classification || null, guardDecision: guard.decision, guardReasonCode: guard.reasonCode, resultSource, evidenceFile: evidenceReference.file, evidenceHash: evidenceReference.hash, parserVersion: evidenceReference.parserVersion });
  return { path: path.join(dir, file), hash: entry.hash, mode, realAI: mode === 'live', unavailable, modelProposal, guard, resultSource, ...result };
}
export async function repair(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  if (readLedger(dir).some(e => e.type === 'artifact' && e.kind === 'repair')) throw new Error('At most one repair proposal per workflow');
  const { entry: run, evidence, evidenceReference } = loadRun(dir, options.run);
  const decision = readLedger(dir).findLast(e => e.type === 'diagnosis' && e.run === options.run);
  if (!decision) throw new Error('Diagnose the failed run before proposing a repair');
  if (decision.evidenceHash !== evidenceReference.hash) throw new Error('Diagnosis predates the current evidence extraction; diagnose again before repair');
  const diagnosis = JSON.parse(readVerified(dir, decision.file, decision.hash));
  if (diagnosis.result.classification !== 'test-script' || groundedDiagnosis(evidence).classification !== 'test-script') throw new Error('Locator repair requires actual failed-action and matching DOM/accessibility evidence');
  if (options.liveAI && (diagnosis.mode !== 'live' || diagnosis.resultSource !== 'model' || diagnosis.guard?.decision !== 'accepted')) throw new Error('Live repair requires a genuinely supported live model diagnosis, not an offline fallback or guard substitution');
  const { entry: original, plan, code } = candidateRecord(dir, run.candidate);
  requireApproval(dir, original.kind, original.hash);
  if (original.kind !== 'candidate') throw new Error('Only the original candidate may be repaired');
  const locations = [];
  plan.tests.forEach((test, testIndex) => test.steps.forEach((step, stepIndex) => { if (step.action === 'search' && step.locator === 'search-input') locations.push({ testIndex, stepIndex }); }));
  if (locations.length !== 1) throw new Error('Repair requires exactly one unambiguous stale search step');
  const client = modeOptions(options, dir);
  const mockValue = { ...locations[0], from: 'search-input', to: 'search-role', evidence: groundedDiagnosis(evidence).evidence, reason: 'Observed label Search products provides a stable accessible textbox locator.' };
  const patch = await requestModel({ ...client, operation: 'repair', input: { plan, evidence: evidence.evidence, allowedChange: mockValue }, schema: repairSchema, mockValue });
  const known = new Set(evidence.evidence.map(e => e.id));
  if (patch.evidence.some(id => !known.has(id)) || groundedDiagnosis(evidence).evidence.some(id => !patch.evidence.includes(id))) throw new Error('Repair lacks required trace and DOM citations');
  if (patch.testIndex !== locations[0].testIndex || patch.stepIndex !== locations[0].stepIndex) throw new Error('Repair targets an unsupported step');
  const revised = structuredClone(plan); revised.tests[patch.testIndex].steps[patch.stepIndex].locator = patch.to;
  const { envelope } = proposalRecord(dir); validateVariant(revised, envelope.variant, true);
  const newCode = render(revised); const id = crypto.randomUUID();
  const file = `repair-${id}.spec.js`, planFile = `repair-${id}.plan.json`, diffFile = `repair-${id}.diff`, patchFile = `repair-${id}.json`;
  writeNew(path.join(dir, file), newCode); writeNew(path.join(dir, planFile), revised); writeNew(path.join(dir, patchFile), patch);
  const diff = exactDiff(code, newCode, original.file, file); writeNew(path.join(dir, diffFile), diff);
  const validation = validateCode(path.join(dir, file), revised);
  const entry = artifact(dir, 'repair', file, { id, planFile, planHash: hash(fs.readFileSync(path.join(dir, planFile))), scenarioHash: original.scenarioHash, parentCandidate: original.id, run: options.run, diffFile, diffHash: hash(diff), patchFile, patchHash: hash(fs.readFileSync(path.join(dir, patchFile))), mode: client.mode, realAI: client.mode === 'live' });
  return { workflow: options.workflow, candidate: id, path: path.join(dir, file), hash: entry.hash, mode: client.mode, realAI: entry.realAI, applied: false, validation, diffPath: path.join(dir, diffFile), diff, next: `approve --workflow ${options.workflow} --kind repair --hash ${entry.hash}` };
}
export function status(options) {
  const dir = workflowPath(options.workflow, options.root || qeRoot);
  return { workflow: options.workflow, directory: dir, ledger: readLedger(dir), telemetry: path.join(dir, 'telemetry.jsonl') };
}
