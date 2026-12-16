# Actual synthetic workflow examples

`generated/approved-login-cart.spec.js` is the unmodified source from a live-model structured plan, canonical rendering, explicit human scenario/code approval and a successful four-test localhost run. It is an example, not part of the default baseline. Its synthetic credentials are fixed application fixtures, not personal secrets.

`app-defect-diagnosis.json` is the sanitized result of an actual live-model diagnosis of the intentionally wrong cart total. It cites trace evidence and explicitly recommends investigating arithmetic rather than weakening the expected result. Full local reports/traces contain execution paths and are retained separately; the example does not fabricate an attachment or a hosted CI result.

`locator-diagnosis.json` is a sanitized live diagnosis using call-correlated trace/DOM evidence. `pending-locator-repair.diff` is an actual AI-proposed one-line repair, **not approved or applied**: the reviewer was unavailable at the mandatory approval prompt. Preserve that distinction in presentations; no repaired live pass is claimed.

The original approved code digest is `417df540f6590579ee3dd5c9427130e8838d82324c71e3c4e51157e444791925`. Generating an equivalent file later still requires fresh review and approval through the CLI; this example does not grant approval to arbitrary generated code.
