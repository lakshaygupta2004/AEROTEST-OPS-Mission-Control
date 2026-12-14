# Motion • concept only

[Flask CSS](../ui/static/style.css) uses 200ms sidebar and backdrop transitions and a global reduced-motion rule. [Public CSS](../web/styles.css) uses 180ms button color transitions with a no-transition override. These observations are from source inspection.

| Event | Proposed transition | Reduced motion |
|---|---|---|
| Filter or keyboard focus | Immediate | Immediate |
| Inspector selection | Opacity 120ms ease-out | Immediate |
| Mobile drawer | Translate 200ms ease-out, close 150ms ease-in | Instant with focus transfer |
| Stage completion | Checkmark opacity 140ms linear | Static labelled state |
| Public walkthrough | User-triggered 6px shift over 220ms ease-out | Static steps |

Update semantic state before motion starts. Cancel obsolete transitions on rapid input. Never animate counts through fabricated values. Limit concurrent animations to two, use transform and opacity, and avoid animation libraries. Record a performance trace during ten rapid selections. Target 16.7ms frames at 60Hz and no animation task above 50ms. Repeat with reduced motion and verify no ongoing movement.
