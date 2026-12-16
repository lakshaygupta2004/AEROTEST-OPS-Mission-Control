# Assistant-led walkthrough: technical rehearsal Q&A

This is preparation material, **not independent associate delivery**. Suggested answers describe the recorded implementation without claiming personal authorship. The associate should verify understanding and explain the code independently.

## What does the application do?
A deterministic localhost-only synthetic shop supports login, product search, cart actions, and totals. Fixed data makes expected outcomes reproducible. It is not a production application.

## Where does Playwright fit?
The conventional Playwright runner executes browser tests. Fixtures provide isolated state; page objects implement reusable interactions. Assertions check observable business outcomes rather than only successful clicks. The baseline does not require AI credentials.

## What does AI actually generate?
A bounded structured test-plan DSL, not unrestricted executable JavaScript. Schema and semantic validation check supported actions, selectors, assertions, and coverage. A canonical renderer then emits conventional Playwright source for separate review and approval.

## What was rejected during human scenario review?
The normal proposal contained eight scenarios. Four selected scenarios were edited, and four were rejected, including unsupported cart-full scope. The retained scenarios were S1, S2, S4, and S6. Valid JSON alone does not establish valid requirements.

## Why are there separate approvals?
Scenario approval binds the reviewed requirements. Candidate approval binds exact generated code. Repair approval binds changed code. A hash change invalidates reliance on a previous approval. Local approval records provide an audit trail, not enterprise authentication.

## What proved the stale locator was a test problem?
The original search trace correlated a failed `search-input` action with observed DOM-search evidence for the intended control. The accepted live-model diagnosis cited both references. Three earlier uncertain attempts are preserved and included in measurements.

## What exactly changed in the repair?
One line changed from `page.getByTestId("search-input").fill("Aurora")` to `shop.search("Aurora")`. The five assertions were unchanged. One explicit user repair approval preceded one bounded recovery run. That run passed four tests, while four original trace archives remained intact.

## Why not fix the wrong-total failure the same way?
Its observed item quantities and fixed prices support the existing expected arithmetic, not the displayed total. That is an application defect. The correct action is to report the defect and preserve the assertion, not adjust the expected value until the test passes.

## What happens when the model is uncertain or unavailable?
Uncertain diagnosis stops recovery and calls for more evidence. The unavailable-model demonstration explicitly recorded requested live mode, actual mock mode, `realAI: false`, and exit code 2. Mock output is not included as live-generation success.

## What safety evidence exists?
One supplied unsafe instruction was rejected before model invocation and before test execution. The supported DSL and synthetic scope constrain execution. This is evidence for specific controls, not proof against all injection attacks or a production security assessment.

## Which regression is fresh and which is replayed?
The original evaluation summary reports 93/93 executions across three repetitions of 31 tests. The distinct fresh preparation report is `evaluation/results/preparation-fresh-20261216/regression/report.json`: 31 passed, two workers, zero retries. Its timestamp is displayed from the actual report. The parent performed that fresh run; the recording only displays it.

## Is the hosted CI run happening in the recording?
No. Run 49730943920 is historical hosted evidence, read-only reverified by the parent. Local and staging both succeeded with 31 baseline and 89 unit tests passed, one unit skip. The recording makes no external request. Recorded code commit starts `7f54ca5`; supplied feature documentation tip starts `1d5ee12`; main remains at the supplied `5a7d824`.

## How successful was the model?
The recorded measurement snapshot contains 12 live requests. Candidate generation accepted 2/4 requests, or 50%. Human approval was 2/2 validated candidates, a different denominator. Diagnosis scored 2/5 correct, or 40%, counting three uncertain attempts. Small synthetic fault sets do not establish universal accuracy.

## What did AI cost and how fast was it?
The snapshot records 10,390 input and 3,364 output tokens, mean latency about 5.53 seconds and median 4.526 seconds. Estimated cost is $0.0035001 across twelve priced requests. This estimate uses configured rates and reported tokens, not an invoice. Later benchmark requests are outside that historical snapshot.

## Is an authoring speedup established?
Not in the original measurement snapshot. A separate paired authoring benchmark was awaiting completion when this recording began. Do not claim productivity gains from request latency, token counts, or assistant activity alone. Independent human manual-authoring timing is still required for a genuine human-versus-AI comparison.

## How is the video genuine rather than padded?
The script records a real headed Edge browser for approximately 660 elapsed seconds. Ten chapters each last 66 seconds; four substantive evidence/caption beats per chapter change every 16.5 seconds. Long panels scroll through their content. Video metadata is verified to be 600–720 seconds, seeks are decoded, playback must advance, and the finalized WebM is checksummed. No looping, slowed playback, freeze-frame extension, or artificial timestamp padding is applied. Remuxing copies the captured stream without changing its speed.

## What should an associate rehearse independently?
Explain one generated assertion, trace the fixture and page-object calls, justify each rejected scenario, read the repair diff, distinguish application defects from test defects, reproduce conventional regression if authorized, and discuss unsupported scope. Do not say “I wrote” or “I independently demonstrated” based on this assistant-led material.
