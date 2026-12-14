# Evidence-first workbench • concept only

The independent source snapshot comes from [342db7d](https://github.com/lakshaygupta2004/AEROTEST-OPS/commit/342db7ddd49dcd7a2a93ec2d1c7bf13c3ac75903). Its 248 files differ in count from the described 344-file release. The available development ZIP hashes to f08f7aef2ffce225b9a323bfcfa185cc17934f327d536caf59ec76dbec791722. The expected frozen digest is 2606a5b9838dff1dc7096b09df5c6e367034043bd781e8f3bc7a27b8e209e37f. Neither the release nor its validation receipt was verified. Existing README links refer to the original project.

## Inventory and proposed changes

The [page guide](../documentation/FLASK_UI_GUIDE.md) and [templates](../ui/templates) establish source coverage only. Each right-hand entry is planned.

| Existing surface | Proposed behavior |
|---|---|
| Public web/index.html and hosted demo | Show a labelled replay walkthrough from requirement to evidence. Distinguish owner actions. |
| Mission Control and run detail | Put mode, run ID and next unresolved review before stage counts. |
| New run and issue search | Preview scope and source. Preserve entered fields on validation errors. |
| Requirements, scenarios and cases | Filter by requirement and keep parent IDs visible as rows expand. |
| Automation and script view | Pair a read-only diff with eligibility reasons. Keep approval separate from execution. |
| Execution | Distinguish replay, synthetic and restricted external modes. Show stale updates explicitly. |
| Evidence and traceability | Open the selected case alongside its artifact and highlight missing links. |
| Defects | Preview changes and require explicit confirmation before Jira writes. |
| Reports and hosted downloads | Display format and availability. Distinguish Allure results from generated HTML. |
| Questions | Cite source artifacts and disclose gaps when no evidence matches. |

## Sequence

1. Obtain the matching baseline, verify its manifest and capture the same synthetic run at 1440×900, 820×1180 and 390×844. No screenshots were captured for this proposal.
2. After authorization, start with read-only evidence selection. Compare the case ID, run ID and artifact path with the original response. Reject mismatches and clear stale selections on run change.
3. Gate wider rollout on the [acceptance matrix](UI_ACCEPTANCE_MATRIX.md). Extend to traceability before approval controls. Preserve server-side checks.
4. If focus, evidence or permissions regress, revert the isolated UI commit and repeat the baseline checks. Leave artifacts and approval records intact.

No live external execution, deployment or formal acceptance is established by this proposal.
