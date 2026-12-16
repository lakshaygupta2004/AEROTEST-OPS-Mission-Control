import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const workflows = join(root, "workflows");
async function json(path) { try { return JSON.parse(await readFile(path, "utf8")); } catch { return null; } }
async function lines(path) { try { return (await readFile(path, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line)); } catch { return []; } }
const calls = [], artifacts = [], approvals = [], reviews = [], diagnoses = [], runResults = [];
for (const folder of await readdir(workflows, { withFileTypes: true })) {
  if (!folder.isDirectory() || !/^[0-9a-f-]{36}$/.test(folder.name)) continue;
  const path = join(workflows, folder.name);
  const ledger = await lines(join(path, "ledger.jsonl"));
  calls.push(...(await lines(join(path, "telemetry.jsonl"))).map((item) => ({ ...item, workflow: folder.name })));
  artifacts.push(...ledger.filter((item) => item.type === "artifact" && item.kind === "candidate").map((item) => ({ ...item, workflow: folder.name })));
  approvals.push(...ledger.filter((item) => item.type === "approval" && item.kind === "candidate").map((item) => ({ ...item, workflow: folder.name })));
  reviews.push(...ledger.filter((item) => item.type === "scenario-review").map((item) => ({ workflow: folder.name, selected: item.selectedCount, rejected: item.rejectedCount, edited: item.editedCount })));
  const dataset = await json(join(path, "dataset-reference.json"));
  for (const event of ledger.filter((item) => item.type === "diagnosis")) {
    if (typeof event.file !== "string" || !/^diagnosis-[0-9a-f-]+\.json$/.test(event.file)) continue;
    const data = await json(join(path, event.file));
    const start = ledger.find((item) => item.type === "run-start" && item.run === event.run);
    const variant = start?.variant;
    const expected = start?.expectedClassification || dataset?.groundTruth || (variant === "wrong-total" ? "app-defect" : variant === "missing-locator" ? "test-script" : null);
    if (data?.result && data.mode === "live") diagnoses.push({ workflow: folder.name, file: event.file, run: event.run, expected, classification: data.result.classification, confidence: data.result.confidence, evidenceCount: data.result.evidence?.length || 0, correct: expected ? expected === data.result.classification : null });
  }
  for (const event of ledger.filter((item) => item.type === "run-start" && /^[0-9a-f-]{36}$/.test(item.run))) {
    const report = await json(join(path, "runs", event.run, "report.json"));
    if (report?.stats) runResults.push({ workflow: folder.name, run: event.run, variant: event.variant, recovery: event.recovery, stats: report.stats });
  }
}
const live = calls.filter((call) => call.mode === "live");
const requests = live.filter((call) => Number.isInteger(call.httpStatus));
const generated = live.filter((call) => call.operation === "candidate");
const liveArtifacts = artifacts.filter((item) => item.mode === "live");
const approved = liveArtifacts.filter((item) => approvals.some((approval) => approval.workflow === item.workflow && approval.hash === item.hash));
const scored = diagnoses.filter((item) => item.expected);
const latency = requests.map((item) => item.latencyMs).filter(Number.isFinite).sort((a, b) => a - b);
const measuredCosts = requests.filter((call) => Number.isFinite(call.costEstimateUsd));
const summary = {
  measuredAt: new Date().toISOString(),
  liveModel: {
    requests: requests.length,
    schemaAccepted: requests.filter((call) => call.schemaSuccess === true).length,
    schemaRejected: requests.filter((call) => call.schemaSuccess === false).length,
    tokens: { input: requests.reduce((sum, call) => sum + (call.tokens?.input || 0), 0), output: requests.reduce((sum, call) => sum + (call.tokens?.output || 0), 0) },
    latencyMs: { mean: latency.length ? latency.reduce((a, b) => a + b, 0) / latency.length : null, median: latency.length ? (latency[Math.floor((latency.length - 1) / 2)] + latency[Math.floor(latency.length / 2)]) / 2 : null, maximum: latency.at(-1) || null },
    costEstimateUsd: measuredCosts.length === requests.length ? measuredCosts.reduce((sum, call) => sum + call.costEstimateUsd, 0) : null,
    pricedRequestCount: measuredCosts.length,
    pricingCaveat: "Estimate from explicit configured USD-per-million rates and provider-reported tokens; not an invoice.",
  },
  generation: {
    liveCandidateRequests: generated.length,
    schemaValidRequests: generated.filter((call) => call.schemaSuccess === true).length,
    requestAcceptanceRate: generated.length ? generated.filter((call) => call.schemaSuccess === true).length / generated.length : null,
    validatedCandidateArtifacts: liveArtifacts.length,
    humanApprovedCandidates: approved.length,
    humanApprovalRateOfValidatedCandidates: liveArtifacts.length ? approved.length / liveArtifacts.length : null,
    unapprovedCandidatesAreNotAssumedRejected: true,
    scenarioReviews: reviews,
  },
  diagnosis: {
    scoredAttempts: scored.length,
    correct: scored.filter((item) => item.correct).length,
    accuracy: scored.length ? scored.filter((item) => item.correct).length / scored.length : null,
    uncertain: scored.filter((item) => item.classification === "uncertain").length,
    evaluations: diagnoses,
    limitation: "Small known synthetic fault set, including development attempts; not a universal accuracy claim. Ground truth is used only for scoring, never as model diagnosis input.",
  },
  executionResults: runResults,
  manualAuthoringComparison: { status: "pending-user-measurement", speedup: null, note: "User chose to defer actual manual timing. No productivity improvement is claimed." },
};
const output = join(root, "evaluation", "results");
await mkdir(output, { recursive: true });
await writeFile(join(output, "ai-measurements.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
