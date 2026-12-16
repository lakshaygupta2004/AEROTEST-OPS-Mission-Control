# Individual checklist demonstration

This is a **10–12 minute presentation plan**, not a claim that a recording of that duration has already been made. Rehearse independently and retain five minutes for questions. Use actual local evidence/CI results; do not replace a blocked live model call with an undisclosed mock.

## Preparation

1. Install locked dependencies and browser requirements from the README.
2. Keep the private model configuration outside Git. On Windows use `node --use-system-ca`.
3. Close other runners on ports 4190/4191. Do not share output directories between runs.
4. Open the actual proposal, candidate source, failed trace, repair diff and report paths printed by the CLI. Keep the GitHub Actions run and corresponding commit open once verified.
5. State the application scope: a seeded localhost shop, not a live commercial application. Public demo-site adapters elsewhere in the project are a separate capability.

## Sequence

| Approximate presentation slot | Demonstration | Evidence and boundary |
|---|---|---|
| 0–2 min | Explain conventional Playwright structure, seed data, local/staging and three business journeys | Point to fixtures, page objects, config and baseline inventory. Explain why UI polish is not the core acceptance criterion. |
| 2–4 min | Enter a plain-English synthetic story; obtain real model scenarios; select/reject proposals | Show structured output and reject unsupported invented requirements. Review the exact scenario digest. |
| 4–6 min | Generate candidate test plan and actual Playwright source; inspect validations; approve and run | Show allowed selectors/actions, assertions, syntax result and exact code approval. Explain deterministic rendering versus unrestricted AI code execution. |
| 6–8 min | Show the deliberately wrong total and actual trace-based defect diagnosis | Open the failed trace and independently observed item prices/quantities. Keep the correct expected total. The defect report must cite evidence, not claim model certainty alone. |
| 8–10 min | Show a changed locator, original failure, AI suggestion and diff; approve before rerunning | Original evidence remains immutable. Only the locator changes; no assertion is removed. Explain the one-recovery limit. |
| 10–12 min | Run/show AI-independent regression, hosted CI and negative safety demonstration | Show actual results and CI commit; reject an unsafe instruction or display clearly labelled unavailable-model fallback. Summarize measured metrics and pending manual comparison honestly. |

## Core commands

Run `node cli.mjs help` for current commands. A normal flow is:

```powershell
node --use-system-ca cli.mjs propose --story "Login, search Aurora Backpack and verify its cart total" --live-ai
node cli.mjs review --workflow ID --select S1,S2,S3
node cli.mjs approve --workflow ID --kind scenario --hash REVIEWED_HASH
node --use-system-ca cli.mjs candidate --workflow ID --live-ai
node cli.mjs approve --workflow ID --kind candidate --hash CODE_HASH
node cli.mjs run --workflow ID --candidate CANDIDATE_ID
```

Scenario IDs are examples: select the actual happy/negative/edge scenarios returned in the current proposal, not blind hardcoded IDs. Approval commands are performed only after the individual has reviewed their exact artifacts.

For locator maintenance, create a separate proposal with `--variant missing-locator`, review and approve its candidate, and run it to capture a real failure. Then:

```powershell
node --use-system-ca cli.mjs diagnose --workflow ID --run FAILED_RUN --live-ai
node --use-system-ca cli.mjs repair --workflow ID --run FAILED_RUN --live-ai
node cli.mjs approve --workflow ID --kind repair --hash REPAIR_HASH
node cli.mjs run --workflow ID --candidate REPAIR_ID
```

An uncertain diagnosis must remain uncertain. If a trace extractor is corrected, `reextract` creates a new evidence version; it does not rewrite the original failed run. Re-diagnose against that exact version, preserve the earlier uncertainty in evaluation, and do not weaken a repair guard merely to finish the demo.

The foundation fault reports can be inspected without executing new code:

```powershell
node --use-system-ca cli.mjs diagnose-report --report evidence\wrong-total\report.json --live-ai
```

That import is restricted to approved synthetic evidence and cannot authorize code generation or repair by itself.

## Independent explanation questions

- Why use Playwright Test rather than only browser-driving scripts?
- How are tests isolated, and why are blanket retries disabled?
- What differentiates an application defect from a stale selector or environment failure?
- Which exact model output can become executable, and which checks intervene?
- What breaks an existing approval after an edit?
- Why must an unchanged product expectation survive a locator repair?
- Which measurements include rejected attempts, and which claims remain unmeasured?
- Which parts were AI-assisted, and which design decisions can you personally explain?

The associate must answer these questions themselves. A prepared script or assistant-generated explanation is not proof of independent understanding.

## Technical rehearsal notes — explain in your own words

- **Playwright Test vs browser scripts:** the runner owns test discovery, fixtures, isolated contexts, workers, assertions, retries and reports. The older Node browser worker alone did not provide this conventional suite.
- **Why a local synthetic shop:** known seed prices and context-local state make expected outcomes repeatable. Controlled wrong totals and renamed locators can be introduced without modifying someone else's live application.
- **What AI actually generates:** structured scenario proposals and bounded test-plan steps. A deterministic renderer creates ordinary Playwright code. The model does not receive unrestricted execution rights, arbitrary selectors or arbitrary network targets.
- **How review is enforced:** scenario approval, candidate-code approval and repair approval are separate ledger events bound to exact hashes. Editing an approved artifact invalidates its approval; a general request to build the system is not a substitute.
- **How diagnosis uses evidence:** the wrong-total case compares observed item quantities and prices to the asserted total. The locator case correlates the failed fill action's call ID with the frame snapshot showing the accessible Search products control. Unsupported model classifications are downgraded to uncertain.
- **Why original failures remain:** a passing rerun does not erase the original defect or test-script issue. The old source, trace and report are immutable evidence; only the separately approved candidate is rerun.
- **The verified repair:** the user approved replacing the stale test-ID lookup with the existing accessible-name page-object method. One recovery run passed 4/4 tests; all five assertions were retained. The limit prevents repeated attempts from hiding an unresolved defect.
- **Why zero blanket retries:** repeated successful reruns can conceal flakiness. A justified, logged recovery is separate from the normal deterministic regression policy.
- **What measurements prove:** 93/93 baseline executions demonstrate only this local three-run sample. Two valid candidate generations out of four requests and two correct diagnoses out of five development attempts include the unsuccessful attempts. Neither figure proves universal model quality.
- **What is still not measured:** there is no independent human-manual authoring time. Model latency or assistant execution time must not be relabelled as manual effort or used to claim productivity gains.

## Genuine manual exercise — do not outsource its measurement

For a valid personal comparison, use the fixed `shop-login-cart` task in `evaluation/tasks.json`. Start the timer before writing your own test without AI assistance, execute that exact file successfully, then stop the timer with its artifact and report. Repeat the same task in an explicitly AI-assisted session using the same timing boundary. The timer checks that the report postdates the exercise and contains the exact passing test file; personal independence still requires your truthful declaration. Until those sessions occur, leave the comparison pending.
