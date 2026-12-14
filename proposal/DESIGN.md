# Mission Control • concept only

An operator should be able to answer three questions without scrolling. Which run is selected? What needs a decision? Which artifact supports it?

Choose a split workbench over a full-width timeline. A timeline suits the public walkthrough but pushes evidence below the fold during triage. On desktop, reserve eight columns for the active stage and four for a pinned artifact inspector. Keep a six-step ordered list above both. Show the run ID, execution mode and last observation time even when evidence is missing.

## Visual rules

| Role | Proposed value | Usage |
|---|---|---|
| Canvas / panel | #0B1220 / #121D2E | One raised level |
| Primary / secondary | #EDF4F8 / #9FB0C2 | Headings and context |
| Divider | #29374A | Decorative only |
| Focus | #56D8E8 | 2px outline with 3px offset |
| Review / failure | #F2BA65 / #F17B7D | Triangle with Review, cross with Failed |

Use system sans at 16/24 for body, 24/32 for titles and 14/20 system monospace for hashes and times. Use tabular counts. Space related fields 8px apart, rows 16px and sections 24px. Use 20px line icons with accessible names for icon-only buttons. Avoid radar loops, simulated telemetry and color-only badges.

At 1200px use twelve columns with 24px gutters. From 768px use eight columns with 16px gutters and inline evidence below the selection. Below 768px use four columns, 16px margins and 44px targets. Wrap hashes, preserve table headers and confine horizontal scrolling to named table regions.

Selecting a failed case updates the inspector. Keep focus on the selected control and announce the case ID once. Provide a jump link to evidence and a return link. If the artifact is unavailable, retain the case and show the reason. Never infer a pass from an empty list.
