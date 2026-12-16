# FRAME Studio v14 · virtual checks

2026-12-16 · macOS arm64 · Node 24.24.0 · Playwright 1.65.2. Headless Chromium and WebKit used simulated frames and the bundled example photograph. Browser profiles used isolated local storage. No personal photographs were used.

| Check | Local result |
|---|---|
| Node tests | 119 passing, including 10 new color, guidance, sequence and ZIP cases |
| Existing camera, lenses, device languages, accessibility | 47 scenarios per engine passed |
| Studio | 11 further scenarios per engine passed, 116 total browser scenarios including the existing 94 |
| Warm offline | Both engines reloaded the versioned URL without a network after warming the model cache, opened a film and produced a pair |
| Capacitor | Synced iOS and Android project assets locally. Native builds run separately on GitHub Actions |
| Static integrity | Project verification and whitespace checks passed |

[Chromium report](v14-chromium-studio.json) · [WebKit report](v14-webkit-studio.json) · [Screen examples](v14-studio.png)

### What mattered

- A representative 1704 × 2272 JPEG kept its original SHA-256 after import and export preparation. The framed PNG retained 1704 × 2272 pixels. Export selected correct JPEG and PNG MIME types.
- Repeating the same edit after another look reproduced the first PNG. The original hash stayed constant. A simulated burst kept three original/developed pairs and selected one pick.
- In an ephemeral WebKit context, native Blob writes to IndexedDB failed while ArrayBuffer writes worked. The fallback stores both in one record and restores both files on load. A forced quota error visibly warned and left both exports available during the session.
- The CPU fallback, with WebGL film rendering and Worker disabled, reproduced the same saved monochrome PNG as the Worker path. GPU preview was exercised separately. [Color sample methodology](../FILM-RESEARCH.ko.md).
- Synthetic translated backgrounds tested horizontal, vertical and diagonal movement, gain changes and partial occlusion. Blank, ambiguous stripe and unrelated fixtures returned no direction. These are translation fixtures, not a physical stabilization benchmark.
- The three-shot flow kept source records and a separate print, and allowed layout changes before saving. Automated axe checks covered the Pass, film, review, story, print and gallery surfaces.
- The system share sheet was stubbed to verify prepared files. Actual saving to iOS Photos, physical camera latency, thermal load, real-world alignment, real distance accuracy, screen reader behavior and store acceptance require independent verification. This release adds no physical-device claims.

### Reproduce

Run `npm ci`, `npm run build`, `npm test`, `npm run check`, then install the pinned engines with `npx playwright install chromium webkit` and run `npm run test:browser -- all`. For offline QA serve `dist` on a cacheable localhost origin, then run `FRAME_TEST_URL="http://127.0.0.1:4182/?v=14" node scripts/qa/offline-smoke.mjs` with that origin. The CI fixture sends no-store headers and is intentionally unsuitable for offline verification.

### Cross-platform follow-up

The first Linux validation found horizontal overflow in the header with large text and a WebKit timeout during the delayed lens test. The mode rail and camera grid now respect the viewport width. The 320px / 200% test additionally checks all three mode buttons, Film and Import. The lens test observes the late track reaching its ended state and asserts the exact number of restart requests. Stale callbacks cannot create a new tracking runner after camera shutdown.

For an additional simulated motion check run `node scripts/qa/handoff-motion.mjs` against the same local server. On both engines horizontal and vertical offsets prompted the correct direction, a blank frame switched to visual alignment, and restoring the reference switched to subject guidance. The test then took a monochrome three-frame burst with the source preserved.
