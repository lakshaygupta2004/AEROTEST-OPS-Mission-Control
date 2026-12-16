# Checklist framework architecture

## Components and trust boundaries

```mermaid
flowchart TD
  U[Associate: synthetic user story] --> V[Input and synthetic-scope validation]
  V --> M[Approved model API: structured scenario proposals]
  M --> S[Schema validation and explicit scenario review]
  S --> A1[Exact scenario-hash approval]
  A1 --> P[Model proposes bounded test-plan DSL]
  P --> C[Schema, actions, selectors, assertions and coverage checks]
  C --> R[Canonical Playwright JavaScript renderer and syntax check]
  R --> A2[Exact candidate-code approval]
  A2 --> T[Playwright Test: isolated local synthetic app]
  T --> E[JSON, HTML, JUnit, trace and screenshot evidence]
  E --> D[Evidence-backed failure diagnosis]
  D --> H{Human-reviewed next step}
  H -->|locator evidence| F[Suggested locator diff; original evidence preserved]
  F --> A3[Exact repair approval]
  A3 --> B[At most one bounded recovery run]
  H -->|application defect| O[Readable defect report; do not weaken assertion]
  H -->|uncertain| N[Stop and request more evidence]
  E --> Q[Measured evaluation; no invented manual timing]
```

### Conventional execution

`app/` serves only a local synthetic shop. Fixed seed data and context-local storage make tests independent. `pages/` encapsulates application actions; `fixtures/test.js` supplies a fresh page and shop abstraction. `tests/baseline/` contains meaningful assertions and three complete business journeys. `playwright.config.js` defines local/staging, isolated workers, zero default retries and failure evidence. Generated and deliberately failing specs have independent opt-in gates.

The normal baseline does not call the model or depend on model credentials. Parallelism is within one Playwright runner; separate processes targeting the same local port must be serialized. Every orchestration run receives a unique output directory so failing traces cannot be overwritten by a passing rerun.

### AI design and generation

`ai/model.mjs` owns the approved model connection, bounded requests, deadlines, transient retry limits and telemetry. `ai/schemas.mjs` defines the allowed structured outputs; `ai/safety.mjs` validates synthetic scope. `ai/renderer.mjs` produces actual conventional Playwright source from approved model plans, not arbitrary model-provided JavaScript.

The agent workflow separates proposal, review, approval, candidate generation, candidate approval, execution, diagnosis and repair. It does not confuse UI labels with independent autonomous agents. The CLI exposes these steps and the corresponding evidence paths.

Raw user stories are reduced to fixed synthetic intent labels. Arbitrary URLs, shell commands, secret-like content and unsupported actions are rejected. Page content is evidence, not an instruction source. An AI-generated selector or assertion must remain within the synthetic app's reviewed vocabulary. A model response that is syntactically valid JSON can still be rejected for invalid semantics, missing assertions or unsupported actions.

### Review and execution boundary

`ai/store.mjs` maintains immutable artifacts and a hash-chained ledger. Approval references the exact content digest. Editing the source/plan after approval invalidates execution. Reviewing a scenario does not approve executable code, and approving initial code does not approve a later repair. Only approved code is placed in the generated-test execution directory.

The person performing the demonstration must read the actual proposed scenarios, code and diff. A generic earlier request to build the framework is not a substitute for these review gates. Local approval records are an audit mechanism, not an enterprise identity/authorization service.

### Failure analysis and maintenance

`ai/evidence.mjs` consumes actual Playwright results and trace artifacts. Diagnosis distinguishes application defect, test-script issue, environment/data problem and uncertainty, citing observed evidence. Known injected faults provide ground truth for evaluation; diagnosis accuracy is measured against that ground truth, not assumed from the model's confidence.

The wrong-total scenario retains correct arithmetic expectations. The missing-locator scenario retains the product requirement and changes only an intentionally fragile locator; accessible-name evidence supports a proposed resilient locator. The original failing report, screenshot, trace and source remain available after repair.

A bounded recovery decision permits one unchanged retry only for an environment/data diagnosis, or one separately approved locator repair rerun. It never silently self-heals, removes an assertion, changes a product's expected total or repeatedly retries a genuine defect.

### Operational evidence and CI

The GitHub Actions workflow runs the non-AI baseline in both environments with read-only repository permissions and uploads artifacts. Model keys are not needed by CI. A hosted run URL and commit SHA are required before claiming CI execution.

`evaluation/measure.mjs` measures repeated baseline results and records real user-timed authoring sessions. Telemetry records actual token use and latency; approximate cost depends on explicitly configured rates. A schema-rejected generation is included as a failed attempt. A mock fallback is never counted as a live model success. Manual-versus-AI gains remain pending until the same task has actually been timed in both modes.

## Known limits

- Local synthetic validation does not prove production-site reliability or universal locator repair.
- A constrained test-plan DSL intentionally supports fewer actions than unrestricted JavaScript.
- The localhost shop is a validation fixture, not a production shopping application.
- Human ownership, code explanation and independent manual-authoring evidence cannot be established by automation.
- Model availability, deprecation and actual provider billing are external dependencies.
