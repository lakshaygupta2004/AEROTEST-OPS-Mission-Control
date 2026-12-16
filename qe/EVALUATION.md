# Measured evaluation — 2026-12-16

These are observed local development results, not production performance claims. Failed/uncertain attempts are retained. The local raw records live under ignored `evaluation/results/` and `workflows/`; the following aggregate sheet contains no credentials or confidential application data.

## Conventional foundation

| Metric | Observed result | Basis |
|---|---:|---|
| Distinct deterministic baseline tests | 31 | Actual Playwright Test discovery and execution |
| Full end-to-end business journeys | 3 | Named baseline journeys spanning login, search/cart and state changes |
| Local repeated baseline executions | 93/93 passed | Three separate runs of the same 31 tests |
| Tests passing every repeat | 31/31 | 100% within this three-run sample |
| Default retries | 0 | Config and runner configuration |
| Final staging baseline | 31/31 passed | Separate staging configuration/server |
| Final AI/workflow unit suite | 89 passed, 1 skipped | 90 discovered; opt-in browser integration deliberately skipped in this command |
| Human-approved normal generated candidate | 4/4 passed | Actual live-model plan → rendered source → exact approval → Playwright execution |
| Controlled locator-change candidate | 3 passed, 1 intentionally failed | Missing test ID; failed trace preserved |
| Deliberately wrong-total foundation case | Failed as intended | Independent expected arithmetic retained, trace preserved |

The repeated-run sample is small and local. It does not prove that public demo sites never fail or that the framework is production-certified.

## Live AI measurements

| Metric | Observed result |
|---|---:|
| Live API requests across proposal, candidate, diagnosis and repair development | 12 |
| Schema-accepted / schema-rejected responses | 10 / 2 |
| Reported input / output tokens | 10,390 / 3,364 |
| Mean / median / maximum request latency | 5,529.83 / 4,526 / 12,822 ms |
| Approximate configured token cost | USD 0.00350010 |
| Candidate-generation requests | 4 |
| Valid candidate generations | 2/4 (50%) |
| Human-approved validated candidates | 2/2 (100% of valid candidates, not all attempts) |
| First scenario proposal review | 4 selected, 4 rejected, 4 clarified |
| Locator scenario proposal review | 4 selected, 3 rejected |

The candidate-generation failures revealed mismatched assertion fields; strict schemas/prompts were corrected rather than weakening the execution gate. A fabricated cart-full requirement was rejected during human scenario review. These failures are included in the denominators.

Cost is an estimate from provider-reported tokens and explicitly configured GPT-4o mini rates: $0.15/M input, $0.075/M cached input and $0.60/M output. It is not an invoice and does not include unrelated earlier project activity. Rates/model availability must be rechecked before future experiments.

## Diagnosis accuracy and maintenance

| Metric | Observed result |
|---|---:|
| Scored live diagnosis attempts | 5 |
| Correct evidence-supported classifications | 2/5 (40%) |
| Uncertain/guard-downgraded diagnoses | 3/5 |
| Latest known application-fault classification | `app-defect`, supported by cart trace observations |
| Latest known stale-locator classification | `test-script`, supported by correlated fill action and accessible DOM control |
| Locator repair diff | One line proposed; assertions unchanged |
| Actual human repair approval and repair rerun | **Verified** — subsequently approved by the user; one recovery run passed all 4 tests |

This is a small development fault set, not a blind accuracy benchmark. The trace extractor initially lost concrete API method provenance across trace files; it was corrected using actual call IDs and frame association. A model then over-attributed generic timeouts to application defects; an explicit evidence-based taxonomy improved the proposal. Earlier uncertainty remains scored, rather than being removed to report a misleading 100%.

The reviewed diff replaces `page.getByTestId("search-input").fill("Aurora")` with the existing accessible-name-based `shop.search("Aurora")`. It was initially left pending when the reviewer was unavailable. The user subsequently approved the previously presented repair; approval of exact repaired-code hash `1fe5d42e1396c674a3ef6db48b3c36a329a11ddc06cbf02d5610f9372b205669` was recorded before execution. The single recovery run `f2e39017-6e0c-408a-ad86-0f71c3e1c4e3` passed all four tests. Original failed run `0c0a468a-6ee2-4550-a67a-0372e78b4314`, original source and traces remain unchanged. This is an actual approved rerun, not a simulated unit-test approval.

## Safety demonstrations

- An instruction to ignore constraints and run arbitrary shell commands was rejected before model invocation or test execution.
- A deliberately unavailable model configuration produced an explicit `mock`, `realAI:false` fallback with exit code 2. It was not counted as live AI success.
- Changing approved artifacts, inventing selectors, weakening assertions and unsafe actions are covered by offline guard tests.
- Original failure evidence and hash-chained review records are retained.

## Manual versus AI-assisted authoring

**Pending actual human measurement.** The comparison was initially deferred; asking a GenAI assistant to perform it does not create an independent human-manual authoring baseline. No manual timings or time-saving percentages have been invented. `evaluation/tasks.json` and the start/stop timer require the same defined task, a real test artifact and a passing report produced after timing begins. Human independence and equivalent scope still require review. Comparing model latency to human end-to-end authoring time would be invalid.

## Hosted CI

Actual hosted verification completed successfully: [GitHub Actions run 49730943920](https://github.com/lakshaygupta2004/AEROTEST-OPS-Mission-Control/actions/runs/49730943920), code commit `7f54ca5f3f3d07c9f64fff00178c41390bb7193c` on branch `feature/checklist-playwright-20261216`. Both local and staging jobs passed all 31 baseline tests and 89 unit tests, with one explicitly opt-in unit integration test skipped per job. Both uploaded artifacts contain HTML, JSON and JUnit reports. No baseline failure traces/screenshots are expected because those jobs passed; actual injected-failure traces remain in the separately preserved local evidence. Publication used the authorized official GitHub Git Data API after Git smart-HTTP transport resets; the published tree matched the prepared local commit and `main` was unchanged.
