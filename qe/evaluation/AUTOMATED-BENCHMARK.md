# Automated authoring benchmark — actual measured results

**This is not manual/human authoring, a human productivity experiment, or a generated-test execution report.** Both methods produce candidates for the same four previously reviewed synthetic scenarios. Every candidate remains `executionNotRun: true`, `humanReviewPending: true`, `plannedHumanReviewMs: null`, and `approvedForExecution: false` in this benchmark.

## Saved run

QE-relative folder: `evaluation\results\automated-authoring-2026-12-16T06-29-42-229Z`.

- `report.html`: self-contained readable report, with full telemetry and definitions; no external resources.
- `report.json`: actual results, `schemaVersion: "automated-authoring/v1"`.
- `report.schema.json`: JSON Schema draft 2020-12 generated from the script's Zod report contract.
- `measurements.csv`: six method/pair rows; blank nullable durations/tokens are unavailable, not zero.
- `verification.json`: persisted candidate-hash, JSON/CSV/HTML consistency and unchanged-ledger checks.
- `pair-N-METHOD\`: fresh candidate plan/spec, individual measurement; AI directories additionally hold `model-attempts.jsonl` and sanitized response content.

Results are covered by the existing `evaluation/results/` ignore rule. This extracted checkout has no Git metadata; the ignore rule was inspected directly. No original workflows, approvals, source renderer/model modules, framework files or generated-test destinations were modified.

## Results

All three pairs were comparable. All six candidates passed **automatic schema/safety/canonical/syntax/equivalence validation**, not browser execution. Three actual model requests succeeded; zero model failures, zero retries, zero missing usage estimates.

| Pair | Conventional automated total ms | Live-AI-assisted total ms | AI minus conventional ms |
|---|---:|---:|---:|
| 1 | 629.3560 | 15291.6262 | 14662.2702 |
| 2 | 627.4344 | 8875.4189 | 8247.9845 |
| 3 | 604.3905 | 10413.6708 | 9809.2803 |
| Mean | 620.3936 | 11526.9053 | 10906.5117 |
| Median | 627.4344 | 10413.6708 | 9809.2803 |

Mean measured final automatic-review time: conventional **615.2148 ms**, AI-assisted **605.5597 ms**. It includes canonical regeneration and Node syntax-check subprocess startup. Human review time is unknown, never reported as zero.

| AI attempt | Requested model | Request latency ms | Input tokens | Cached input subset | Output tokens | Estimated USD |
|---|---|---:|---:|---:|---:|---:|
| 1 | gpt-4o-mini | 14570 | 1918 | 0 | 361 | 0.0005043 |
| 2 | gpt-4o-mini | 8221 | 1918 | 1792 | 361 | 0.0003699 |
| 3 | gpt-4o-mini | 9825 | 1918 | 1792 | 361 | 0.0003699 |

Total: **5754 input tokens (3584 cached), 1083 output tokens; estimated USD 0.0012441**. Rates per million tokens: input 0.15, cached input 0.075, output 0.60. Cached tokens are part of input, not additional tokens. Estimates are not billing statements.

## Fixed task and provenance

Source workflow: `15d6c1e7-1672-4e2e-aaf4-402a20b2762c`.

Reviewed fixture: `reviewed-proposal-ad13b0de-749a-4b20-bb6e-e23c6e443554.json`, SHA-256 `31b7a8c89b7abc9b936cabf4e00515793c160b4b55b063fe330de05113edcd56`.

Reference plan: `candidate-2e0a60c0-27a8-491b-9832-ffa8faa8857b.plan.json`, SHA-256 `bcaaa06cb7f0595bf462951b17453e53280f93873d52b109c7bd134af0b1502c`.

All six fresh candidates have that same plan hash and canonical code SHA-256 **`417df540f6590579ee3dd5c9427130e8838d82324c71e3c4e51157e444791925`**. Historical approval was verified read-only; matching it does not trigger execution or create a new approval.

- **S1:** valid synthetic login, Products heading visible.
- **S2:** invalid synthetic login, exact error text, Products heading hidden.
- **S4:** add Aurora Backpack once, open cart, item visible, total `$39.99`.
- **S6:** add one Aurora Backpack and one Orbit Mug, open cart, total `$52.49`.

Quantity one in S4 is checked indirectly by the fixed single add, item visibility and total. The existing renderer has no direct quantity-field assertion. S6 is the fixed two-product, unit-quantity case, not exhaustive arithmetic coverage.

## Methods and boundaries

**Conventional automated:** deterministic `structuredClone` template instantiation of the previously approved reference plan. The fixture was previously AI-authored and human-approved. This method is not from-scratch authoring, and its historical preparation costs are excluded.

**Live AI assisted:** actual `requestModel` candidate generation using the existing `planSchema`, candidate response schema and whitelist configuration loader. The prompt contains the same reviewed scenarios plus a pre-authored, explicitly bounded action/assertion brief. This strongly constrains synthesis; it is not unconstrained from-scratch generation. Only known synthetic application fixtures are supplied.

Both use `performance.now()` around fresh candidate-plan creation, canonical rendering, candidate writes/hashes, and final automatic schema/safety/exact-coverage/canonical/syntax/semantic review via the existing `validatePlan`, `render`, and `validateCode` contracts. Internal renderer validation occurs during rendering; the model wrapper's schema check and audit writes occur inside AI authoring time. Final review is separately measured, not estimated. Source imports, credential/environment setup, reference loading, task-brief preparation, directory setup, report generation/verification, human think time and browser execution are excluded.

Comparability requires exact one-time coverage of S1/S2/S4/S6, all meaningful reference assertions, and normalized plan equality. Only titles, object-key ordering and independent test order are ignored. Ordered steps, fixture values, faults, assertion targets and expected values must match. Variations are reported as noncomparable and excluded from paired comparisons, not repaired or silently retried. Failure durations remain in all-attempt aggregates.

Every pair runs conventional first, then AI. Warm caches, fixed order, network variability and background load are uncontrolled. The second and third model responses reported cached input. Three pairs on one machine support only descriptive observations; **no causal productivity, raw manual improvement, or human time-saving claim is supported**. AI was slower than template instantiation in this run.

## Environment and controls

Node `v24.24.0` with `--use-system-ca`; Windows `10.0.26200`, x64; installed Zod `4.6.7`, Playwright `1.66.0` (not invoked). Actual source hashes and version metadata are in `report.json`.

CLI requires `--live-ai` and an explicit repeat count from 1 through 3. Every model request has a 35000 ms timeout. The three-physical-call budget is enforced separately; `maxAttempts: 1` deliberately disables the optional transient retry to preserve one request for each pair. Schema-invalid outputs are never automatically retried. Safe failed output is retained; unsafe or malformed content is withheld with a response hash. No browser ports are used, and all execution/approval CLI switches are refused even for approved-reference hashes.

Credentials were read using `QE_ENV_FILE` and the existing three-name whitelist loader, never printed or copied. The authorized original credential file was used for this run.

## Offline checks and invocation

Offline tests exercise timing, aggregation, equivalence, credential sanitization, physical call caps, invalid-output retention/cost, canonical rendering, and refusal to execute or append approvals. **10 tests passed** in an isolated project-local fixture root containing only public source modules and test-created synthetic data, without existing workflows, private results or credentials. Test plans are constructed inline; paths use platform-neutral Node APIs and subprocesses use `process.execPath`. Validation ran on Windows, not a Linux runner. Mock transport responses in tests do not make network requests. Unit scratch folders are created only under the ignored automated-authoring result prefix and removed afterward. All 29 files from the recorded live experiment remained byte-identical during this offline verification.

From the QE directory, with the authorized portable Node executable on PATH:

```powershell
node --use-system-ca --test .\evaluation\authoring-benchmark.test.mjs
```

A fresh Git clone intentionally does not include private workflow history. Exact reproduction of this particular fixed-input experiment requires restoring the verified source workflow identified above from the local evidence archive's `evidence/workflows/` into the ignored `qe/workflows/` directory, without editing its files or approval ledger. Those historical approvals are read-only provenance, not approvals of newly generated benchmark candidates. The public offline tests instead create their own synthetic fixtures and need none of that history.

A new live run spends additional API calls and requires separate authorization; the recorded three-call experiment is already complete. Its invocation, with `QE_ENV_FILE` supplied privately through the environment, was:

```powershell
$env:QE_INPUT_USD_PER_MILLION = '0.15'
$env:QE_CACHED_INPUT_USD_PER_MILLION = '0.075'
$env:QE_OUTPUT_USD_PER_MILLION = '0.60'
node --use-system-ca .\evaluation\authoring-benchmark.mjs --live-ai --repeats 3
```
