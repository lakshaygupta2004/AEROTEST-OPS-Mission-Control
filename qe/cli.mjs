import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { propose, review, candidate, approveArtifact, executeApproved, diagnose, repair, reextract, status } from './ai/workflow.mjs';
import { safeError } from './ai/safety.mjs';
import { diagnoseReport } from './ai/diagnose-report.mjs';

export const help = `Synthetic Shop QE — reviewed model plans, deterministic Playwright code

node cli.mjs help
node cli.mjs propose --story "As a synthetic shopper I login, search Aurora Backpack and check cart total" --live-ai [--variant normal|wrong-total|missing-locator]
node cli.mjs review --workflow ID --select S1,S2,S3 [--edits workflows\\ID\\reviewer.json] [--reason "review rationale"]
node cli.mjs approve --workflow ID --kind scenario --hash REVIEWED_PROPOSAL_SHA256
node cli.mjs candidate --workflow ID --live-ai
node cli.mjs approve --workflow ID --kind candidate --hash EXACT_CODE_SHA256
node cli.mjs run --workflow ID [--candidate ID]
node cli.mjs reextract --workflow ID --run RUN_ID
node cli.mjs diagnose --workflow ID --run RUN_ID --live-ai
node cli.mjs diagnose-report --report evidence\\wrong-total\\report.json --live-ai
node cli.mjs repair --workflow ID --run RUN_ID --live-ai
node cli.mjs approve --workflow ID --kind repair --hash EXACT_REPAIR_CODE_SHA256
node cli.mjs run --workflow ID --candidate REPAIR_ID
node cli.mjs run --workflow ID --candidate ORIGINAL_ID --retry
node cli.mjs status --workflow ID

Replace --live-ai with --mock for deterministic OFFLINE demonstrations; mock is not GenAI.
Review proposal.json, then explicitly select scenario IDs with review; original proposal approval alone is forbidden.
Each selection must retain happy, negative and edge coverage. Review writes a NEW immutable proposal/hash and rejection/edit audit.
Optional reviewer JSON: {"edits":[{"id":"S1","expected":"Products heading is visible."}],"reason":"Clarify implemented behavior"}.
Only selected title/expected fields can be edited; IDs and kinds cannot change. Original AI output is never overwritten.
Review does not approve: inspect the reviewed file and explicitly approve its new hash. New reviews require new approval.
Review candidate .plan.json and .spec.js before code approval.
Repair returns an exact .diff and new code hash without applying it. Review both before repair approval.
Only run copies approved code into tests/generated/. Original run artifacts are never overwritten.
At most one recovery run: same unchanged candidate only after environment-data diagnosis, OR approved locator repair.
--variant missing-locator injects renamed-search and intentionally plans search-input; diagnose/repair use its actual trace DOM.
--variant wrong-total retains correct arithmetic assertions against an injected app defect; assertion repair is forbidden.
No approval-reusing variant fork is provided: create/review a fresh workflow when changing variants.
diagnose-report only accepts foundation evidence/wrong-total/report.json or evidence/stale-locator/report.json.
It copies byte-identical reports/traces into a new diagnosis-only workflow, executes NO code, and preserves originals.
Dataset-reference.json and evidence-import ledger events record fixed fixture ground truth, separately from model diagnosis.
Imported evidence cannot authorize generation, execution, retry, or repair; those still require a reviewed workflow.
reextract verifies original report/trace hashes and writes a NEW evidence-<ID>.json plus evidence-extraction ledger event.
Original evidence.json, diagnoses and run-end hashes remain immutable. No test or AI is run by reextract.
Subsequent diagnose uses the latest extraction; repair requires a diagnosis tied to that exact evidence hash.
Every diagnosis preserves modelProposal, guard.decision/reasonCode/reason, resultSource and final result separately.
Classification mismatch or unsupported citations remain uncertain, never a substituted confident model result.
Diagnosis requests contain only observed evidence and failure status, not variant labels or heuristic expected classes.

Natural-English story is locally reduced to fixed synthetic intent labels; raw prose is not sent.
Live candidate requests use a strict provider JSON Schema plus local validation; models return test steps, NEVER executable JS.
Canonical rendering creates ordinary Playwright tests. Rejected responses retain sanitized validation issues and safe synthetic
plans only in rejected-<operation>-<ID>.json. Unsafe output is omitted. Telemetry distinguishes live calls from schema success.
Syntax, structural whitelist, allowed actions/selectors, assertions, coverage and exact approval hashes gate execution.
The credentials file is parsed only for OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL; no other secrets are loaded.
QE_ENV_FILE selects that file. Explicit environment values override its three whitelisted values.
Endpoint is restricted to https://api.openai.com/v1; TLS remains enabled. Default model gpt-4o-mini is not silently changed.
Pricing is unknown unless QE_INPUT_USD_PER_MILLION and QE_OUTPUT_USD_PER_MILLION are configured.
Optional cached rate: QE_CACHED_INPUT_USD_PER_MILLION. Rates are USD per million tokens, not invented defaults.
QE_ENV=local|staging selects isolated app ports 4190|4191. No external application targets are accepted.

Outputs: workflows/<ID>/proposal.json, candidate-<ID>.plan.json/.spec.js, repair-<ID>.diff,
ledger.jsonl (append-only hash chain), telemetry.jsonl (operation, mode, model, status, schemaSuccess,
latencyMs, tokens, usage, costEstimateUsd), runs/<RUN_ID>/{report.json,evidence.json,test-results/,html-report/,junit.xml}.
Live failure gives an explicitly offline proposal fallback; it cannot satisfy live candidate generation.
Each request is capped at 24KB / 3000 completion tokens, timeout35s, with one retry only for HTTP429/5xx.
No raw prompts, credentials, project source, Jira content, history or unrelated environment data enter telemetry/model requests.
`;

export function parseArgs(args) {
  const command = args[0] || 'help';
  if (command === '--help' || command === '-h') return { command: 'help', options: {} };
  const allowed = {
    propose: ['story', 'variant', 'live-ai', 'mock'], review: ['workflow', 'select', 'edits', 'reason'], candidate: ['workflow', 'live-ai', 'mock'],
    approve: ['workflow', 'kind', 'hash'], run: ['workflow', 'candidate', 'retry'],
    diagnose: ['workflow', 'run', 'live-ai', 'mock'], 'diagnose-report': ['report', 'live-ai', 'mock'], repair: ['workflow', 'run', 'live-ai', 'mock'],
    reextract: ['workflow', 'run'], status: ['workflow'], help: [],
  };
  if (!Object.hasOwn(allowed, command)) throw new Error('Unknown command; use help');
  const options = {}; const seen = new Set();
  for (let index = 1; index < args.length; index++) {
    const key = args[index].startsWith('--') ? args[index].slice(2) : '';
    if (!allowed[command].includes(key) || seen.has(key)) throw new Error('Unknown or duplicate option; use help');
    seen.add(key);
    const property = key === 'live-ai' ? 'liveAI' : key;
    if (['live-ai', 'mock', 'retry'].includes(key)) options[property] = true;
    else {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error('Option value is required; use help');
      options[property] = value;
    }
  }
  if (!['help', 'propose', 'diagnose-report'].includes(command) && !options.workflow) throw new Error('--workflow is required');
  if (command === 'diagnose-report' && !options.report) throw new Error('--report is required');
  if (['diagnose', 'repair', 'reextract'].includes(command) && !options.run) throw new Error('--run is required');
  if (command === 'approve' && (!options.kind || !options.hash)) throw new Error('--kind and --hash are required');
  if (command === 'propose' && !options.story) throw new Error('--story is required');
  if (command === 'review' && !options.select) throw new Error('--select is required');
  return { command, options };
}
export async function main(args = process.argv.slice(2)) {
  const { command, options } = parseArgs(args);
  if (command === 'help') { console.log(help); return; }
  const handlers = { propose, review, candidate, approve: approveArtifact, run: executeApproved, diagnose, 'diagnose-report': diagnoseReport, repair, reextract, status };
  const result = await handlers[command](options);
  console.log(JSON.stringify(result, null, 2));
  if (command === 'run' && !result.passed) process.exitCode = 1;
  if (result.unavailable) process.exitCode = 2;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(JSON.stringify({ status: 'unavailable-or-rejected', error: safeError(error) })); process.exitCode = 2; });
}
