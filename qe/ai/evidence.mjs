import fs from 'node:fs';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { hash } from './store.mjs';

const allowedMethods = new Set(['fill', 'click', 'goto', 'expect', 'press', 'toHaveText', 'toBeVisible', 'toBeHidden']);
function normalizedError(message) {
  const text = String(message || '').replace(/\u001b\[[0-9;]*m/g, '');
  const facts = [];
  if (/Timeout|timed out/i.test(text)) facts.push('timeout');
  if (/ECONNREFUSED|ERR_CONNECTION_REFUSED/i.test(text)) facts.push('connection-refused');
  if (/Executable doesn.t exist|browserType.launch|Target page, context or browser has been closed/i.test(text)) facts.push('browser-launch-or-closed');
  if (/toHaveText|Expected string|Received string/i.test(text)) facts.push('text-assertion-mismatch');
  if (/search-input/.test(text)) facts.push('locator-search-input');
  if (/cart-total/.test(text)) facts.push('locator-cart-total');
  const amounts = [...new Set(text.match(/\$\d{1,6}\.\d{2}/g) || [])].slice(0, 6);
  return { facts, amounts, present: Boolean(text), expected: text.match(/Expected(?: string)?:\s*[^$\n]*?(\$\d+\.\d{2})/)?.[1] || null, received: text.match(/Received(?: string)?:\s*[^$\n]*?(\$\d+\.\d{2})/)?.[1] || null };
}
const catalogCents = { 'aurora-backpack': 3999, 'orbit-mug': 1250, 'comet-notebook': 725 };
function quantityIn(node, product) {
  if (!Array.isArray(node)) return null;
  if (String(node[0]).toUpperCase() === 'INPUT' && node[1]?.['data-quantity'] === product && /^\d+$/.test(String(node[1]?.value))) return Number(node[1].value);
  for (const child of node) { if (Array.isArray(child)) { const value = quantityIn(child, product); if (value !== null) return value; } }
  return null;
}
function walkDom(node, result, labelText = '') {
  if (!Array.isArray(node)) return;
  const [tag, attrs] = node;
  if (typeof tag === 'string' && tag.toUpperCase() === 'LABEL') labelText = node.slice(2).filter(child => typeof child === 'string').join('').trim();
  if (typeof tag === 'string' && attrs && !Array.isArray(attrs) && typeof attrs === 'object') {
    if (tag.toUpperCase() === 'INPUT' && attrs['data-testid'] === 'catalog-search' && (attrs['aria-label'] || labelText) === 'Search products') result.search = { tag: 'input', role: 'textbox', accessibleName: 'Search products', testId: 'catalog-search' };
    if (attrs['data-testid'] === 'cart-total') {
      const amounts = JSON.stringify(node.slice(2)).match(/\$\d{1,6}\.\d{2}/g);
      if (amounts) result.total = [...new Set(amounts)].slice(0, 3);
    }
    const product = String(attrs['data-testid'] || '').replace(/^cart-/, '');
    if (tag.toUpperCase() === 'ARTICLE' && Object.hasOwn(catalogCents, product)) {
      const quantity = quantityIn(node, product);
      const unitPrice = '$' + (catalogCents[product] / 100).toFixed(2);
      if (quantity !== null && quantity >= 1 && quantity <= 10 && JSON.stringify(node).includes('Unit price: ' + unitPrice)) (result.items ||= []).push({ product, quantity, unitPriceCents: catalogCents[product] });
    }
  }
  for (const child of node) if (Array.isArray(child)) walkDom(child, result, labelText);
}
export const evidenceParserVersion = '2-call-id-frame-association';
function concreteMethod(event) {
  if (allowedMethods.has(event.method)) return { method: event.method, field: 'method', value: event.method };
  const apiName = event.apiName || event.params?.apiName;
  if (typeof apiName === 'string' && /^[a-zA-Z]+\.[a-zA-Z]+$/.test(apiName)) {
    const method = apiName.split('.').at(-1);
    if (allowedMethods.has(method)) return { method, field: 'apiName', value: apiName };
  }
  return null;
}
export function parseTrace(bytes, source) {
  if (bytes.length > 25000000) throw new Error('Trace archive exceeds 25MB safety cap');
  let totalSize = 0;
  const entries = unzipSync(bytes, { filter: entry => {
    if (!entry.name.endsWith('.trace')) return false;
    totalSize += entry.originalSize;
    if (entry.originalSize > 20000000 || totalSize > 40000000) throw new Error('Trace expanded size exceeds safety cap');
    return true;
  } });
  const evidence = []; const calls = new Map(); const records = []; let eventCount = 0;
  for (const [entryName, contents] of Object.entries(entries)) {
    for (const [lineIndex, line] of strFromU8(contents).split('\n').entries()) {
      if (!line) continue;
      if (++eventCount > 30000) throw new Error('Trace event cap exceeded');
      let event; try { event = JSON.parse(line); } catch { continue; }
      const record = { data: event, traceEntry: path.basename(entryName), entryName, event: eventCount, line: lineIndex + 1 };
      records.push(record);
      if (event.type === 'before' && typeof event.callId === 'string') {
        const selector = String(event.params?.selector || event.params?.locator || event.subtitle || event.title || '');
        record.locator = selector.includes('search-input') ? 'search-input' : selector.includes('cart-total') ? 'cart-total' : null;
        record.method = concreteMethod(event);
        const related = calls.get(event.callId) || []; related.push(record); calls.set(event.callId, related);
      }
      if (event.type === 'frame-snapshot') { record.observed = {}; walkDom(event.snapshot?.html, record.observed); }
    }
  }
  // Test-level pw:api errors can precede frame-level before records in ZIP iteration order.
  for (const record of records) {
    const event = record.data;
    if (event.type === 'after' && event.error) {
      const related = (calls.get(event.callId) || []).filter(before => before.locator);
      const concrete = related.filter(before => before.method);
      const compatible = new Set(related.map(before => before.locator)).size === 1 && new Set(concrete.map(before => before.method.method)).size === 1;
      const before = compatible ? concrete.find(item => item.data.class === 'Frame') || concrete[0] : null;
      const action = before ? { locator: before.locator, method: before.method.method, callId: event.callId, methodEvidence: { traceEntry: before.traceEntry, event: before.event, line: before.line, field: before.method.field, value: before.method.value }, matchedBeforeEvents: related.map(item => ({ traceEntry: item.traceEntry, event: item.event })) } : related.length ? { locator: related[0].locator, method: 'unknown', callId: event.callId } : null;
      if (before && action.locator === 'search-input' && action.method === 'fill') {
        const snapshots = records.filter(item => item.observed && item.entryName === before.entryName);
        const during = snapshots.find(item => item.data.snapshot?.callId === event.callId) || (record.entryName === before.entryName ? snapshots.find(item => item.line > before.line && item.line < record.line) : null);
        const preceding = snapshots.findLast(item => item.line < before.line);
        const snapshot = during?.observed.search ? during : preceding;
        if (snapshot?.observed.search) {
          const snapshotTime = snapshot.data.snapshot?.timestamp; const startTime = before.data.startTime;
          const validTime = !Number.isFinite(snapshotTime) || !Number.isFinite(startTime) || during === snapshot || snapshotTime <= startTime && startTime - snapshotTime <= 15000;
          if (validTime) {
            const id = `${source}:dom-search:call:${event.callId}`;
            if (!evidence.some(item => item.id === id)) evidence.push({ id, source, kind: 'dom-search', observed: snapshot.observed.search, traceEntry: snapshot.traceEntry, event: snapshot.event, line: snapshot.line, relatedCallId: event.callId, association: during === snapshot ? 'snapshot-during-action' : 'nearest-preceding-frame-snapshot', ...(Number.isFinite(snapshotTime) ? { timestamp: snapshotTime } : {}) });
            action.domEvidenceId = id;
          }
        }
      }
      evidence.push({ id: `${source}:error:${evidence.length}`, source, kind: 'trace-error', action, error: normalizedError(event.error.message || event.error.value), traceEntry: record.traceEntry, event: record.event, line: record.line });
    }
    if (record.observed) {
      const observed = record.observed;
      if (observed.search && !evidence.some(e => e.kind === 'dom-search')) evidence.push({ id: `${source}:dom-search`, source, kind: 'dom-search', observed: observed.search, traceEntry: record.traceEntry, event: record.event });
      if (observed.total && !evidence.some(e => e.kind === 'dom-total' && JSON.stringify(e.amounts) === JSON.stringify(observed.total))) evidence.push({ id: `${source}:total:${evidence.length}`, source, kind: 'dom-total', amounts: observed.total, traceEntry: record.traceEntry, event: record.event });
      if (observed.total && observed.items?.length && !evidence.some(e => e.kind === 'dom-cart' && JSON.stringify(e.items) === JSON.stringify(observed.items))) evidence.push({ id: `${source}:cart:${evidence.length}`, source, kind: 'dom-cart', items: observed.items, observedTotal: observed.total[0], independentExpectedTotal: '$' + (observed.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0) / 100).toFixed(2), traceEntry: record.traceEntry, event: record.event });
    }
  }
  return { eventCount, traceEntries: Object.keys(entries).length, parserVersion: evidenceParserVersion, evidence: evidence.slice(0, 60) };
}
export function reextractTraceEvidence(original, runDir) {
  const evidence = original.evidence.filter(item => !String(item.source || '').startsWith('trace:'));
  const traces = original.traces.map(trace => {
    const file = path.resolve(runDir, trace.path);
    const relative = path.relative(runDir, fs.realpathSync(file));
    if (relative.startsWith('..') || path.isAbsolute(relative) || fs.lstatSync(file).isSymbolicLink()) throw new Error('Trace escaped preserved run during re-extraction');
    const bytes = fs.readFileSync(file);
    if (hash(bytes) !== trace.sha256) throw new Error('Preserved trace changed during re-extraction');
    const parsed = parseTrace(bytes, trace.id);
    evidence.push(...parsed.evidence);
    return { ...trace, eventCount: parsed.eventCount, traceEntries: parsed.traceEntries };
  });
  return { ...original, parserVersion: evidenceParserVersion, traces, evidence: evidence.slice(0, 100) };
}
export function collectEvidence(runDir, expectedFile) {
  const reportFile = path.join(runDir, 'report.json');
  if (!fs.existsSync(reportFile)) return { report: null, traces: [], evidence: [{ id: 'runner:no-report', source: 'runner', kind: 'missing-report' }], failed: true, tests: 0 };
  const reportBytes = fs.readFileSync(reportFile);
  if (reportBytes.length > 12000000) throw new Error('Report exceeds safety cap');
  const reportHash = hash(reportBytes); const source = 'report:' + reportHash.slice(0, 16);
  const report = JSON.parse(reportBytes); const evidence = []; const traces = []; let tests = 0; let failed = false;
  const inspect = suite => {
    for (const spec of suite.specs || []) {
      if (expectedFile && path.basename(spec.file.replaceAll('\\', '/')) !== expectedFile) throw new Error('Report includes an unapproved spec');
      for (const test of spec.tests || []) {
        tests++;
        if (test.status !== 'expected') failed = true;
        for (const result of test.results || []) {
          for (const error of result.errors || (result.error ? [result.error] : [])) evidence.push({ id: `${source}:error:${evidence.length}`, source, kind: 'report-error', error: normalizedError(error.message || error.value) });
          for (const attachment of result.attachments || []) {
            if (attachment.name !== 'trace' || !attachment.path) continue;
            const full = path.resolve(attachment.path); const rel = path.relative(runDir, full);
            if (rel.startsWith('..') || path.isAbsolute(rel) || fs.lstatSync(full).isSymbolicLink()) throw new Error('Trace attachment escaped its preserved run directory');
            const bytes = fs.readFileSync(full); const traceHash = hash(bytes); const traceId = 'trace:' + traceHash.slice(0, 16);
            const parsed = parseTrace(bytes, traceId);
            traces.push({ id: traceId, path: rel, sha256: traceHash, eventCount: parsed.eventCount, traceEntries: parsed.traceEntries });
            evidence.push(...parsed.evidence);
          }
        }
      }
    }
    for (const child of suite.suites || []) inspect(child);
  };
  for (const suite of report.suites || []) inspect(suite);
  for (const error of report.errors || []) { failed = true; evidence.push({ id: `${source}:global:${evidence.length}`, source, kind: 'report-error', error: normalizedError(error.message || error.value) }); }
  if (!tests) failed = true;
  if (!evidence.length) evidence.push({ id: source + ':summary', source, kind: failed ? 'run-failed' : 'run-passed' });
  return { parserVersion: evidenceParserVersion, report: { id: source, path: 'report.json', sha256: reportHash }, traces, evidence: evidence.slice(0, 100), failed, tests };
}
export function groundedDiagnosis(bundle) {
  const facts = bundle.evidence;
  const error = facts.find(e => e.kind === 'trace-error' && e.action?.locator === 'search-input' && e.action.method === 'fill' && e.action.methodEvidence && e.action.domEvidenceId);
  const dom = facts.find(e => e.kind === 'dom-search' && e.source === error?.source && e.id === error?.action.domEvidenceId && e.relatedCallId === error?.action.callId);
  const total = facts.find(e => e.kind === 'trace-error' && (e.action?.locator === 'cart-total' || e.error?.facts.includes('locator-cart-total')) && e.error?.amounts.length >= 2);
  const totalDom = facts.find(e => e.kind === 'dom-cart' && e.source === total?.source && e.independentExpectedTotal === total?.error.expected && e.observedTotal === total?.error.received && e.observedTotal !== e.independentExpectedTotal);
  const environmental = facts.find(e => e.error?.facts.some(f => ['connection-refused', 'browser-launch-or-closed'].includes(f)));
  if (error && dom) return { classification: 'test-script', confidence: 0.98, evidence: [error.id, dom.id], reason: 'Failed search-input fill is identified by its call ID and concrete API method; its associated frame snapshot contains catalog-search named Search products.', recommendedAction: 'Propose a locator-only repair for human review.' };
  if (total && totalDom) return { classification: 'app-defect', confidence: 0.95, evidence: [total.id, totalDom.id], reason: 'Trace shows a cart-total mismatch; observed item quantities and fixed catalog prices independently support the asserted amount, not the displayed total.', recommendedAction: 'Investigate cart arithmetic; do not weaken the approved assertion.' };
  if (environmental) return { classification: 'environment-data', confidence: 0.8, evidence: [environmental.id], reason: 'The report records an explicit browser or connection availability error.', recommendedAction: 'Allow at most one unchanged approved-test rerun after checking environment availability.' };
  return { classification: 'uncertain', confidence: 0.2, evidence: facts.slice(0, 2).map(e => e.id), reason: bundle.failed ? 'Available evidence does not establish a single failure cause.' : 'No failure was observed; failure classification is not applicable.', recommendedAction: 'Inspect preserved artifacts; do not modify tests automatically.' };
}
export function guardDiagnosis(proposed, bundle) {
  const grounded = groundedDiagnosis(bundle);
  const guard = { decision: 'accepted', reasonCode: 'supported-citations-and-classification', reason: 'Required evidence references exist and support the proposed classification.', proposedClassification: proposed.classification, admissibleClassification: grounded.classification, requiredEvidence: grounded.evidence, citedEvidence: proposed.evidence };
  try {
    const result = constrainDiagnosis(proposed, bundle);
    if (result.classification !== proposed.classification) {
      guard.decision = 'downgraded'; guard.reasonCode = 'classification-evidence-mismatch'; guard.reason = 'Model classification is not supported by the observed action and DOM evidence.';
    } else if (proposed.classification === 'uncertain') { guard.reasonCode = 'model-explicitly-uncertain'; guard.reason = 'The model explicitly chose uncertainty; no heuristic classification is substituted.'; }
    return { result, guard, resultSource: guard.decision === 'accepted' ? 'model' : 'guard' };
  } catch (error) {
    guard.decision = 'rejected'; guard.reasonCode = /nonexistent/.test(error.message) ? 'nonexistent-evidence-citation' : 'missing-required-evidence-citation'; guard.reason = error.message;
    return { result: { classification: 'uncertain', confidence: 0.2, evidence: grounded.evidence, reason: 'Model diagnosis failed evidence validation; inspect the preserved model proposal and guard decision.', recommendedAction: 'Human investigation required; no automatic repair or retry.' }, guard, resultSource: 'guard' };
  }
}
export function constrainDiagnosis(proposed, bundle) {
  const ids = new Set(bundle.evidence.map(e => e.id));
  if (proposed.evidence.some(id => !ids.has(id))) throw new Error('Diagnosis cites nonexistent evidence');
  const grounded = groundedDiagnosis(bundle);
  if (proposed.classification !== grounded.classification && proposed.classification !== 'uncertain') return { ...grounded, classification: 'uncertain', confidence: 0.2, reason: 'Model classification was not supported by the observed evidence.', recommendedAction: 'Human investigation is required; no automatic repair or retry.' };
  if (proposed.classification !== 'uncertain' && grounded.evidence.some(id => !proposed.evidence.includes(id))) throw new Error('Diagnosis omits the supporting observed evidence');
  return { ...proposed, confidence: Math.min(proposed.confidence, grounded.confidence) };
}
