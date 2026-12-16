# Assistant-led technical walkthrough

Not evidence of independent associate delivery. Caption-led, silent, real-time evidence replay. Historical run timestamps appear in the panels.

## 00:00 — 1. Scope, story and architecture

### 00:00 Assistant-led, not an independent assessment

This is an assistant-led technical walkthrough of mandatorychecklist. The assistant built and recorded this local evidence presentation. It does not establish that an associate independently authored, delivered, or understood the solution. All executions shown are clearly identified historical replays.

### 00:16 Plain-English business story

The business story is deliberately small: a shopper signs in, finds a fixed product, adds items, and checks the cart total. Tests must also reject invalid credentials. Synthetic products and deterministic prices make a failure explainable without accessing customer or production data.

### 00:33 Separate conventional tests from model proposals

The baseline is ordinary Playwright. Page objects encapsulate application actions, fixtures isolate browser state, and assertions express business outcomes. AI is an optional design and diagnosis layer. The browser test runner remains the execution authority; model text is not automatically executable code.

### 00:49 Three explicit approval boundaries

The workflow separates scenario review, candidate-code approval, and repair approval. Each approval binds to an exact content digest. That prevents a reviewed proposal from silently becoming different executable code. These local records support auditability, but they are not an enterprise authorization or identity service.

## 01:06 — 2. Historical live AI and human scenario review

### 01:06 An actual live-model history, not a new request

The recorded normal workflow contains a live model proposal and later human review. This walkthrough makes no model requests. The historical telemetry records request outcomes and timestamps, allowing the viewer to distinguish a live-model result from a scripted fallback or a newly executed demonstration.

### 01:22 Review catches invented scope

The original proposal had eight scenarios and included an unsupported cart-full idea. A syntactically valid model answer is not automatically a valid requirement. Human review selected four scenarios and rejected four, editing all four selected items to match the actual synthetic application.

### 01:39 Keep the chosen coverage visible

The approved coverage includes successful login, invalid login, adding a product, and arithmetic across multiple products. This is narrow coverage, not proof of every shopping journey. A useful review asks what each assertion establishes and which requirements remain outside this generated subset.

### 01:55 Approval is content-specific

A reviewer approves the reviewed proposal, not the raw original model response. Candidate generation is a separate operation after that decision. The same distinction matters during maintenance: approval of the initial candidate does not authorize a future repair, even when that repair changes only one line.

## 02:12 — 3. Generated source gate and passing execution

### 02:12 Constrained generation is intentional

The model proposes a bounded test-plan language. Schema checks, supported actions, approved selectors, assertion requirements, and coverage checks run before canonical JavaScript rendering. This intentionally trades unrestricted code generation for a smaller, reviewable surface that can produce conventional Playwright tests.

### 02:28 Read the actual generated test

This source excerpt is from the preserved normal candidate, not a newly invented example. The successful-login test opens the shop, uses synthetic fixture credentials, and expects the Products heading. Fixture credentials belong only to the demonstration application, never to a real account.

### 02:45 Assertions represent outcomes

The cart tests check both product presence and arithmetic. The total must be fifty-two dollars and forty-nine cents for the two fixed products. A passing click is insufficient. If an application defect changes that total, the appropriate response is not to rewrite the expected value.

### 03:01 Actual initial candidate result

The historical normal execution passed all four generated tests, with no skips or flaky outcomes in that run. The start time and run identifier tie the result to its report. This is evidence for this candidate and synthetic environment, not a broad reliability guarantee.

## 03:18 — 4. Injected failure and original trace evidence

### 03:18 The stale-locator run really failed

A different workflow deliberately used an outdated search test identifier. Three tests passed and one failed. Keeping the original failing run is essential: the later repair must be compared with this evidence, rather than replacing the failure with a successful report.

### 03:34 Actual browser image from the original trace

This browser image was extracted from the original failing search trace archive. It is not a recreated illustration. Static screenshots are only one part of the evidence: the action list and correlated locator information explain what the test attempted and why the expected interaction did not complete.

### 03:51 Inspect the recorded action sequence

The action summary comes from trace events in that same archive. It helps separate setup actions from the search action that failed. Raw traces stay in the private evidence directories; this bundle publishes only curated synthetic fields and selected images, not a filesystem browser.

### 04:07 Correlate the failed action and DOM evidence

The diagnosis cites the exact trace error and the DOM-search evidence associated with the failed call. Those references matter more than a persuasive explanation alone. A claim that a locator is stale needs observed page evidence that the intended control exists under a different supported locator.

## 04:24 — 5. Trace-backed diagnosis, including uncertainty

### 04:24 Do not hide unsuccessful diagnosis attempts

There were three earlier uncertain diagnoses before the accepted test-script diagnosis. They remain in the raw measurements. Showing only the final correct answer would overstate performance. In a production workflow, uncertainty should stop automatic recovery and request more evidence or human investigation.

### 04:40 The guard checks evidence, not confidence alone

The accepted model result classified the problem as a test-script issue with confidence zero point nine. A separate guard checked that its cited references existed and supported the classification. Confidence is a model output, not a measured probability that the diagnosis is correct.

### 04:57 A second fault must not trigger the same repair

The wrong-total workflow is an application defect, not a locator problem. Its trace shows a mismatch between displayed cart total and arithmetic supported by fixed prices and quantities. The correct action is to report the arithmetic defect and retain the original assertion.

### 05:13 Recovery depends on the failure category

Different categories lead to different permitted actions. A supported environment problem may allow one unchanged retry. A locator issue may allow one separately approved repair. A genuine application defect must not be hidden by weaker assertions, and an uncertain diagnosis must not authorize a speculative change.

## 05:30 — 6. Visible repair, explicit approval, bounded rerun

### 05:30 One visible source change

The proposed repair replaces the stale direct test-id lookup with the existing page-object search method. The requirement stays the same: search for Aurora. This is not a general self-healing promise. It is one specific, evidence-backed maintenance change in a controlled synthetic application.

### 05:46 Human approval occurred before recovery

The repair was subsequently explicitly approved by the user. Its exact SHA-256 identifies the approved code. This presentation replays that recorded approval; it does not submit a new approval or claim the assistant can substitute for the reviewer. There is one repair approval and one recovery execution.

### 06:03 The bounded recovery actually passed

The approved recovery run passed all four tests. Both before and after counts remain visible so the viewer can compare them. Five assertions existed before and after the change. The successful rerun therefore did not come from deleting checks or altering the expected business outcome.

### 06:19 Preserve evidence, not just a green badge

The four original trace archives still exist and are checksummed in this bundle manifest. The source hash and approved-repair hash are different because the locator line changed. Historical failure evidence remains independently inspectable even after recovery, which makes the maintenance decision auditable.

## 06:36 — 7. Non-AI regression and recorded hosted CI

### 06:36 Regression does not require a model

The conventional baseline can run without model credentials. That is important operationally: model outages must not disable ordinary application regression. The baseline uses deterministic data and isolated browser contexts; generated and deliberately failing examples are separately gated rather than silently joining the main suite.

### 06:52 Three historical baseline repetitions

The preserved baseline summary reports ninety-three passed executions across three repetitions of thirty-one distinct tests. All thirty-one passed every repeat. These are repeatability observations on this fixture, not statistical proof that production is defect-free or that flakiness can never occur.

### 07:09 Hosted CI is recorded evidence, not running now

The supplied verified hosted CI run succeeded for local and staging configurations. Each reported thirty-one baseline tests and eighty-nine unit tests, with one unit skip. This walkthrough deliberately makes no network request and does not rerun or independently refetch the hosted job.

### 07:25 Fresh regression during this preparation

Unlike the preceding historical replay, this regression was freshly executed by the parent process during this preparation. The report records thirty-one passed tests with two workers and zero configured retries. No AI keys or newly generated repair code were used. The timestamp below comes directly from that fresh report.

## 07:42 — 8. Safety rejection versus unavailable-model fallback

### 07:42 A rejected unsafe instruction is not a model success

The safety demonstration records an unsafe instruction rejected before execution. Neither the model nor the test runner was invoked. This demonstrates a specific negative gate on the supplied input; it does not establish that every possible adversarial instruction has been covered.

### 07:58 Unavailable live AI is explicitly distinguished

The unavailable-model demonstration requested live AI with intentionally blank example credentials. It produced an explicitly marked mock result and exit code two. That result is useful to test fallback behavior, but it must not be counted as successful live generation or hidden inside the live-model acceptance rate.

### 08:15 Evidence is data, not a new instruction

Page text, model output, and trace strings must not become executable instructions merely because they appear in a tool result. This presentation renders panels with textContent, serves only allowlisted bundle assets, and blocks browser requests outside its loopback origin. No credentials or environment files are served.

### 08:31 What this safety demonstration does not prove

The guardrails limit supported actions and reduce exposure, but local approval records are not a multi-user security boundary. A synthetic input rejection is not a penetration test. Any production adoption still needs real authorization, secret handling, operational monitoring, and a wider independently reviewed threat model.

## 08:48 — 9. Honest measurements and remaining manual work

### 08:48 Use the full denominator

The recorded live-model history contains twelve requests. Candidate generation accepted two of four requests, or fifty percent. Approval was two of two validated candidates; that different denominator must not be confused with generation success. Invalid attempts are retained rather than quietly discarded.

### 09:04 Diagnosis accuracy includes uncertainty

Across five scored diagnosis attempts, two were correct and three were uncertain. That is forty percent accuracy across all attempts, not one hundred percent accuracy from selecting the final answers. The dataset contains known synthetic faults and is too small for a universal performance claim.

### 09:21 Latency and cost are measured with caveats

The historical mean request latency was about five point five seconds and the median was four point five seconds. The token-based cost estimate is roughly zero point zero zero three five dollars across twelve priced requests. It uses configured rates and reported tokens, not a provider invoice.

### 09:37 Manual productivity and ownership remain unproven

No manual-versus-AI productivity improvement is claimed. Comparable user-timed tasks are still pending. The associate must independently explain the code, review requirements, and perform any required authoring exercise. This assistant-led recording supports preparation and evidence review; it cannot certify that independent work has occurred.

## 09:54 — 10. Technical Q&A and evidence handoff

### 09:54 Why use a DSL instead of arbitrary generated code?

A constrained plan separates model creativity from execution authority. The validator can reject unsupported actions and missing assertions before rendering predictable Playwright source. The tradeoff is limited expressiveness: supporting a new interaction requires deliberate schema, renderer, test, and review changes rather than accepting arbitrary model JavaScript.

### 10:10 Why not automatically heal every failing locator?

An element mismatch may reflect an actual product regression, not just a renamed selector. Automatic replacement can make the test pass while violating the requirement. Here the repair is allowed only after evidence supports the same intended control, the diff is visible, and a human approves its exact code hash.

### 10:27 How can another reviewer reproduce the presentation?

The recording script requires the explicit record flag, launches a new headed browser context, and visits only this static loopback bundle. It spends sixty-six seconds on each chapter, changing the evidence and explanation four times per chapter. It never invokes the historical tests, approvals, or AI requests.

### 10:43 Final scope and handoff

The strongest evidence is the preserved chain from scenario review to approved source, actual failure, trace-based diagnosis, reviewed one-line repair, and bounded passing recovery. Limitations remain visible: small synthetic coverage, imperfect model results, and pending independent human assessment. This concludes the assistant-led technical walkthrough.
