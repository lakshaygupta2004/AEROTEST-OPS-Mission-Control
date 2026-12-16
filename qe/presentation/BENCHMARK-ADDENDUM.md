# Post-recording addendum — automated authoring benchmark

**Assistant-led preparation, not independent associate delivery.** This separate addendum is not presented as content shown in the recorded video. The video's 12-request historical AI snapshot remains a distinct earlier measurement.

The benchmark agent reported completion and verification for `automated-authoring-2026-12-16T06-29-42-229Z`. Its source files are under `evaluation/results/` and its methodology is documented in `evaluation/AUTOMATED-BENCHMARK.md`.

| Measure | Result |
|---|---:|
| Comparable paired repetitions | 3 |
| Additional live gpt-4o-mini requests | 3 |
| Model failures / retries | 0 / 0 |
| Deterministic template mean / median total | 620.394 / 627.434 ms |
| Live-AI-assisted mean / median total | 11,526.905 / 10,413.671 ms |
| Mean paired AI-minus-template | +10,906.512 ms |
| Input tokens / cached input / output tokens | 5,754 / 3,584 / 1,083 |
| Estimated cost | $0.0012441 |

**AI was slower than the deterministic template in this benchmark.** This is an automated pipeline comparison, not human/manual authoring productivity. Fixed ordering, warm caches, and three repetitions limit generalization. Pricing is an estimate, not an invoice.

All six candidate source hashes matched `417df540f6590579ee3dd5c9427130e8838d82324c71e3c4e51157e444791925`. No browser execution or new approval occurred. Human review remains pending, and human-review timing is null. The benchmark agent reported ten offline tests passed.

## Fresh publication CI — separate from the recorded chapter

The parent subsequently reported successful hosted run **49737239528** for preparation code commit `47626b980…`. Both local and staging jobs passed: **31 baseline tests, 89 unit tests, one unit skip, and 22 preparation tests** per job. This is distinct from the older recorded run 49730943920 shown in the video. The recording does not show or execute this fresh CI run.

Reference: https://github.com/lakshaygupta2004/AEROTEST-OPS-Mission-Control/actions/runs/49737239528

After that publication, the recording source received bounded-lifecycle diagnostics and a remote-browser cleanup fix: remote Playwright videos must use `saveAs()`, not `video.path()`. A follow-up publication/CI is needed before claiming this earlier successful run covered those final source changes. These changes do not alter the saved video stream.
