# mandatorychecklist — assistant-led technical walkthrough

**Assistant-led, not independent associate delivery.** This bundle replays curated historical synthetic evidence; it does not run the application, invoke models, grant approvals, or visit external services. The separately labelled fresh preparation regression was executed by the parent before recording, not by the video script.

## Watch

From `qe`, using Node 22+ (the provided portable Node 24 works):

```powershell
node presentation\server.mjs
```

Open **http://127.0.0.1:4186/player.html** for the finalized recording or **http://127.0.0.1:4186/** for interactive evidence. The server binds loopback only and serves an explicit allowlist of presentation assets; it cannot serve project files or environment credentials. If port 4186 is occupied, do not stop an unrelated process.

The video is intentionally **silent and fully caption-led**. Forty technical explanations accompany evidence panels, code, actual trace screenshots, and a progress indicator. Ten 66-second chapters provide about eleven minutes of normal-paced reading. Captions contain the full technical narrative; audio is not required.

## Repeat recording

Stop only your own presentation server before recording, because the recorder owns port 4186 while it runs. Existing curated assets suffice; rebuilding is optional and requires the preserved evidence tree.

```powershell
node presentation\build.mjs
node presentation\record.mjs --record
```

The explicit `--record` flag consents only to recording the static local replay. It cannot trigger model calls, application tests, approvals, or repair execution. Recording uses the installed Edge selected by `..\backend\browser.js`, a new nonpersistent context, headed mode, and Playwright `launchServer`/`connect`. It requires at least 600 and at most 720 elapsed seconds. The browser video is saved before context closure, then remuxed losslessly by the installed Playwright FFmpeg to provide seekable WebM metadata. Shutdown operations are bounded and affect only the recorder's own browser.

The recorder verifies browser-reported duration, dimensions, decoded seeks at multiple chapters, and advancing playback before writing `recording.json`. It prints the finalized path and SHA-256. Each run is stored under `presentation\recordings\<UTC timestamp>\`; videos are intentionally ignored by Git. No speed changes or synthetic duration extensions are used.

## Files and provenance

- `index.html`, `data.json`: static evidence replay with escaped text rendering.
- `player.html`: actual video player with chapter jump controls.
- `SCRIPT.md`: complete chapter-by-chapter narrative and timestamps.
- `QA.md`: technical rehearsal answers without false personal claims.
- `chapters.vtt`: chapter metadata.
- `assets\trace-*.jpg`: selected real images from the original failing search trace.
- `source-manifest.json`: SHA-256 hashes for source evidence and four original trace archives; no private workflow copies.
- `recording.json`: finalized video duration, elapsed time, seek/playback checks, and SHA-256; generated and ignored.
- `recordings\<timestamp>\manifest.json`: run-specific recording verification.
- `recordings\<timestamp>\playback-verified.png`: screenshot from the verified player.

## Chapters

| Start | Chapter |
|---|---|
| 00:00 | Scope, business story, architecture |
| 01:06 | Historical live AI and human scenario review |
| 02:12 | Generated source gate and passing execution |
| 03:18 | Injected failure and original trace evidence |
| 04:24 | Trace-backed diagnosis and uncertainty |
| 05:30 | Visible repair, explicit approval, bounded rerun |
| 06:36 | Non-AI regression, recorded CI, fresh preparation regression |
| 07:42 | Safety rejection versus unavailable-model fallback |
| 08:48 | Honest measurements and remaining manual work |
| 09:54 | Technical Q&A and evidence handoff |

## Public-safe publication / clean-clone tests

Publish only the presentation root files `index.html`, `player.html`, `data.json`, `source-manifest.json`, `chapters.vtt`, `SCRIPT.md`, `QA.md`, `README.md`, `BENCHMARK-ADDENDUM.md`, `.gitignore`, `build.mjs`, `server.mjs`, `record.mjs`, `bundle.mjs`, `verify-recording.mjs`, `presentation.test.mjs`, and `assets/trace-0.jpg`, `assets/trace-1.jpg`, `assets/trace-2.jpg`. These contain curated synthetic fields, source hashes, relative provenance identifiers and synthetic-shop images, not workflow copies, real credentials or machine-specific paths.

Offline tests require the checked-in curated `data.json`, `source-manifest.json`, images, HTML, and `.mjs` source files. Run `node --test presentation/presentation.test.mjs`. They do not read raw workflow/evaluation files, launch browsers, invoke models, or require backend browser dependencies. Importing the recorder is inert; browser dependencies are dynamically loaded only after explicit recording consent. The source manifest documents previously verified raw-source hashes; public-clone tests validate the metadata and bundled images, not unavailable raw archives.

Do **not** publish `recordings/` or generated `recording.json` to Git. The standalone recording folder is separately packaged as `walkthrough/`; its `index.html` embeds the metadata and works offline with relative `walkthrough.webm` and assets. Historical raw traces/workflows remain outside the public bundle.

## Interpretation limits

Historical AI measurements are a timestamped snapshot, not a claim about later benchmark requests. The video replays a frozen preparation snapshot; any benchmark-pending wording in that snapshot is historical. Completed paired benchmark results and newer CI results are supplied separately in `BENCHMARK-ADDENDUM.md`, not retroactively claimed to have been displayed in the recording. No independent human-versus-AI speedup is claimed. Hosted CI is recorded evidence, not a new run. Human approvals are historical approvals, not newly granted by the assistant. Local synthetic results do not establish production reliability, enterprise authorization, universal model accuracy, or independent associate competence.
