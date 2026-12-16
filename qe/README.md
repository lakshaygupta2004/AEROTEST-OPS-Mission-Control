# Synthetic Shop QE — mandatory-checklist vertical slice

This independently maintained subproject adds a conventional **Playwright Test** foundation and a human-reviewed GenAI workflow to the development copy. Existing Mission Control adapters remain separate and unchanged. A successful adapter demo is not a substitute for this checklist evidence.

## Scope and prerequisites

- Node.js 24 recommended; npm; Git for source publication.
- Windows local runs use installed Microsoft Edge. Linux/CI uses installed Playwright Chromium.
- The application under test is a small, deterministic, localhost-only synthetic shop with login, product search, cart and logout. No public shopping/banking site or real payment is involved.
- Public synthetic account: `demo@example.test` / `DemoOnly!123`. Seed products: Aurora Backpack ($39.99), Orbit Mug ($12.50), Comet Notebook ($7.25). These are test fixtures, not personal credentials.
- Each test receives an isolated browser context. Fault and locator variants live in that context, not shared server state.

## One-command regression

From `qe/`, install dependencies with `npm ci`. On Linux, also run `npx playwright install --with-deps chromium`. Then:

```powershell
npm test
npm run test:staging
npm run test:unit
```

`npm test` starts the local synthetic app and runs 31 baseline tests, including three named end-to-end journeys. Local uses port 4190; staging uses port 4191. Test data are identical but application configuration/server instances are separate. Default retries are zero and two workers run isolated cases safely.

The normal suite works without AI keys or an internet model. Generated tests and deliberately failing fault tests are excluded unless their explicit include flags are enabled. Never count an injected fault as an unexplained regression success.

Reports are under `artifacts/<environment>/`: Playwright HTML, JSON, JUnit, and failure traces/screenshots/error context. `QE_OUTPUT_DIR` selects a separate evidence directory. Open a report with `npm run report`; inspect a trace with `npx playwright show-trace PATH_TO_TRACE_ZIP`.

## Live AI configuration

Copy `.env.example` only when needed; keep real secrets ignored. The AI CLI accepts an explicitly selected `QE_ENV_FILE` and reads **only** `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL` from it. No Jira credentials or unrelated environment values are loaded into model requests. Explicit process values override these keys. The allowed live endpoint is `https://api.openai.com/v1`.

On managed Windows machines use `node --use-system-ca` for trusted OS certificate roots; do not disable TLS verification. Model access and charges need operator approval. The currently used model must be checked for availability/deprecation; the workflow never silently switches providers.

Natural-language synthetic stories are reduced to the fixed shop's intent vocabulary before being sent. Only synthetic application data and bounded, sanitized test evidence may enter the model context. There is no permission to send confidential application data.

Set pricing rates explicitly if approximate costs are required; otherwise costs remain unknown:

```powershell
$env:QE_INPUT_USD_PER_MILLION = '0.15'
$env:QE_CACHED_INPUT_USD_PER_MILLION = '0.075'
$env:QE_OUTPUT_USD_PER_MILLION = '0.60'
```

These example rates are for GPT-4o mini text tokens as listed by the [official model documentation](https://developers.openai.com/api/docs/models/gpt-4o-mini); they are not a guarantee of future billing. Estimates use actual response token counts, not invented usage, and are not invoices.

## Reviewed agentic workflow

```powershell
node --use-system-ca cli.mjs help
node --use-system-ca cli.mjs propose --story "Login, search Aurora Backpack and verify its cart total" --live-ai
```

The CLI prints a workflow ID, artifact path and exact digest. Inspect the actual proposal, reject unsupported requirements and select the intended scenarios before approval. Follow the CLI's next commands for:

1. Explicit scenario approval.
2. Live model-generated structured test steps.
3. Canonical rendering of ordinary Playwright JavaScript candidates.
4. Review of the candidate plan/source and exact code-hash approval.
5. Execution of only the approved candidate.
6. Diagnosis using actual Playwright JSON/trace evidence.
7. A proposed locator repair and visible diff, if supported by that evidence.
8. Separate repair approval and bounded rerun.

Models generate schema-validated **test plans**, not unrestricted executable JavaScript. A deterministic renderer turns those plans into conventional Playwright tests. Allowed actions, local targets, selectors, nonempty assertions, scenario coverage, canonical source and JavaScript syntax are checked before execution. Human approval is bound to the content hash, not merely a generic checkbox.

`--mock` is an explicitly offline demonstration, never live GenAI evidence. A model outage can provide a clearly marked fallback proposal; it must not be counted as a successful live generation. Every real model attempt records operation, mode, model, token usage, latency, validation outcome and optional estimated cost in `telemetry.jsonl`.

## Controlled failures and repair

`--variant wrong-total` injects wrong cart arithmetic while retaining correct expected assertions. It demonstrates an application defect; the repair mechanism must not weaken the assertion to make it pass.

`--variant missing-locator` changes the search input's test ID from `search-input` to `catalog-search` while retaining the accessible name `Search products`. The deliberately stale candidate must fail first. The assistant uses captured DOM/accessibility and trace evidence to propose a resilient locator change, shows the diff and waits for approval. Original source, failed trace and reports remain intact.

The CLI allows at most one recovery run: an unchanged test only for an evidence-supported environment/data diagnosis, or a separately approved locator repair. It does not silently modify tests or retry product defects until they pass.

## CI

The repository workflow `.github/workflows/qe-checklist.yml` runs locked installation, Chromium setup, unit tests, and the AI-independent baseline in both local/staging configurations. It uploads report/trace artifacts even after failure. No AI credential is required by CI. A local workflow file is not evidence of a successful hosted CI run; retain the actual run link and commit SHA once published.

## Evaluation

```powershell
node evaluation/measure.mjs baseline --repeats 3 --environment local
node evaluation/measure.mjs start --mode manual --task shop-login-cart
node evaluation/measure.mjs stop --id ID --artifact tests/manual/example.spec.js --report artifacts/local/report.json
node evaluation/measure.mjs summary
```

Use `evaluation/tasks.json` to compare the **same** task and timing boundary. Manual authoring must actually be performed and timed by the associate; no manual timings or productivity gains are synthesized by the assistant. Model-only latency is not an end-to-end authoring comparison. Preserve all attempts, including rejected generations and failed diagnoses, rather than measuring only successful examples.

Raw measurements are local ignored files under `evaluation/results/`. The final submission must contain an explicitly reviewed, sanitized evaluation sheet with pass rate, repeated-run stability, useful-generation acceptance rate, known-fault diagnosis accuracy, latency and approximate cost, plus any genuinely measured manual/AI comparison.

## Assistant-led preparation package

The new preparation deliverables are separate from the associate's own assessment:

- [Technical walkthrough and replay instructions](presentation/README.md): a verified **11:02.4** caption-led recording, actual trace images, ten chapters, a rehearsal script and technical Q&A. The recording is assistant-led; historical model/approval/CI evidence is labelled as replay. Completed benchmark/newer CI results are supplied as separate addenda, not retroactively claimed as displayed in the frozen video snapshot.
- [Automated authoring benchmark](evaluation/AUTOMATED-BENCHMARK.md): three comparable pairs, conventional deterministic template versus live-AI-assisted candidate authoring. Mean measured totals were **620.394 ms** and **11,526.905 ms**, with **$0.0012441** estimated token cost. It measures automated construction and automatic validation, not human manual effort or a productivity improvement. New candidates were not executed or approved.
- [Preparation checklist](PREPARATION-CHECKLIST.md): separates completed technical preparation from genuine manual measurement and independent presentation.

Run `npm run test:preparation` for offline benchmark, presentation and packaging checks. `node evaluation/package-evidence.mjs --package --recording RELATIVE_RECORDING_FOLDER --benchmark RELATIVE_BENCHMARK_FOLDER --ci-evidence RELATIVE_CI_JSON --secrets-file PRIVATE_ENV_PATH` creates a local checksummed archive after scanning configured secret values. No archive is uploaded by this command, and secret values are never copied into it. Clone this repository for runnable source; the archive contains evidence, notes and examples rather than a complete dependency installation.

Videos, raw workflows, measurements and final archives stay ignored under `presentation/recordings/`, `evaluation/results/`, `workflows/` and `deliverables/`. Do not upload them automatically to GitHub. Real human-manual authoring time and the associate's independent explanation remain pending until personally performed.

## Submission honesty

The UI, reports, CI and model workflow do not prove independent ownership or understanding. The associate must explain the code and trade-offs personally, maintain their own repository/commit history, identify AI assistance accurately, and distinguish shared demo applications from independently developed framework work. Do not claim production readiness, universal diagnosis accuracy, or time savings that were not measured.
