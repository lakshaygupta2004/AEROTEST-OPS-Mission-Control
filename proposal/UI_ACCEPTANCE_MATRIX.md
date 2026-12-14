# Acceptance checks • concept only

| Check | Pass condition | Result and evidence |
|---|---|---|
| Snapshot | Identical Git tree to upstream | Pass at import, tree 309c7ad644d9bfe6be3059d9dfe50d08cea69dc9 |
| Frozen ZIP | Exact SHA-256 | Fail for development ZIP, see [digests](UI_UX_ENHANCEMENT_PLAN.md) |
| Public build | Three Node checks pass | [Recorded run](build-test.txt) |
| Evidence identity | Change runs mid-selection and confirm no old artifact remains | Pending response comparison |
| Approval | Cancel review and confirm zero writes or execution requests | Pending network trace |
| Visual hierarchy | Mode and ID visible at all three [viewport sizes](UI_UX_ENHANCEMENT_PLAN.md) | Pending paired screenshots |
| Reflow | At 320px and 200% zoom only tables scroll sideways | Pending capture |
| Accessibility | Keyboard reaches every action, Escape restores focus, reader announces selection once | Pending keyboard and reader log |
| Contrast | Normal text ≥4.5:1 and meaningful controls ≥3:1 | Pending rendered audit |
| Motion | No displacement with reduced motion and no long animation tasks | Pending [trace](MOTION_SPEC.md) |
| Performance | LCP ≤2.5s, CLS ≤0.1, INP ≤200ms | Pending measurements |
| Integrity | Missing report never shows success or a download link | Pending missing-file fixture |

No proposed UI has been implemented, tested, approved, deployed or verified live. The build checks exercise existing code only.
