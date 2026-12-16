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
