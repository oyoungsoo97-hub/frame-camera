# Changelog

## Web v29 · Reach the center and hold the shot

- Keep the white scene ring centered, including while the blue dot finishes an axis. A wide automatic view follows image texture through a pan. Limit corrections for an unnamed background to the middle third of the finder.
- Sample movement more frequently while framing a wide scene. Show a short hold cue, confirm with a new measurement and tolerate small movements after alignment. Still require fresh evidence for zoom. Scene guidance never triggers the portrait shutter.
- Add a [browser regression](tests/browser/composition.mjs) that steers a virtual camera using only the two visible markers, holds the result, simulates shake and deliberately moves out of alignment. [Test method and limits](scripts/qa/virtual-framing/LIVE.md)

## Web v28 · Steadier automatic framing

- Pin the Capacitor CLI dependency `plist` to 5.0.1 for [GHSA-rwwr-mcmf-whxp](https://github.com/advisories/GHSA-rwwr-mcmf-whxp). Use Node 22.12 or later to load it from CommonJS. Keep the existing high-severity audit gate.
- Keep the main dish in the composition even when the detector finds several smaller bowls first. Seek distinct edges on flat surfaces and use nearby food and table evidence through brief occlusions.
- Brake short reversals of the automatic scene marker. Keep current measurements for camera actions. Require 900 ms of stable framing for a set and restart the timer when coverage is uncertain.
- Check every annotated pair, small reversals, rapid cue returns and false portraits in the optional strict [video audit](scripts/qa/virtual-framing/LIVE.md). See the [retest notes](docs/TABLE-GUIDE-v28.ko.md).

## Web v27 · Local candidate for tabletop composition

- Group related subjects and follow the set through movement and brief occlusions. Keep a single instruction, separate recognition from shape support and preserve manual subject selection.
- Suggest height, arrangement or lighting changes when the frame provides evidence. Preview supported crops. Uncertain regions cannot authorize zoom or alignment.
- Compare coverage, balance, edge space and lighting in Best of 3 only if all three exposures have usable measurements. Preserve existing storage checkpoints and fallback ranking.
- Add repeatable local camera playback checks, target-zone scoring and separate burst verification. See [the video protocol](scripts/qa/virtual-framing/LIVE.md) and [Korean test notes](docs/TABLE-GUIDE.ko.md).

## Web v26 · Follow moving subjects

- Share the last visible dot and ring geometry between the two guide layers, including the return from a level line. Recompute the action, distance and capture eligibility from current observations.
- Follow multiple distinct people together when the object detector can see the group. Retain manual subject selection. Allow framing with a verified face in shade, with a light warning and no automatic capture.
- Continue wide composition guidance during handheld motion when the new frame still has distributed visual structure. A provisional guide cannot suggest a crop or approve alignment.
- Add [real footage playback and scoring](scripts/qa/virtual-framing/LIVE.md) using local files. Record interruptions, position changes on reappearance, actual video updates and motion of both markers.

## Web v25 · Refine the handoff to portraits

- Carry the visible position of a nearby scene marker into the first portrait cue. Limit travel along the diagonal as well as each axis.
- Let the optional object detector recheck the centre of an empty scan for a single distant person. Run this in the worker at a limited rate and map the result back to the full view without changing camera zoom.

## Web v24 · Automatic subject guidance

- Follow larger areas of contrast, colour and texture in landscapes and night scenes. Compare nearby patterns with a reference frame as the camera moves.
- Reduce false portrait switches from tiny poses near lights, buildings and crowds. Use an independently detected distant person for framing only. Manual selection and shutter controls remain available.
- Smooth the portrait target when an arm, head angle or movement axis changes. Use live measurements for guidance and shutter safety.
- Add a no-tap browser regression that requires a visible, moving target, plus an opt-in comparison of 35 local camera scenes. See [the test protocol](scripts/qa/virtual-framing/LIVE.md).

## Web v23 · Keep the target steady

- Check actual feature size and spatial agreement before using a contrast peak for live guidance. Repeated text, isolated highlights and thin lines can otherwise resemble a subject or skyline.
- Keep the crop corners centered. Ignore small changes in the displayed dot while measuring alignment against fresh frames. Require spatial confirmation before switching subjects.
- When there is no clear target, keep the shutter available and allow a tap to choose one. Automatic guidance resumes on a clear scene. Photo imports retain their existing crop behavior.
- Verify that the cached entry belongs to the installing version. The app settings show the running web version.
- Added synthetic tests for text, competing objects, small shakes, panning and automatic recovery in [unit](tests/guide-lock.test.mjs) and [browser](tests/browser/composition.mjs) coverage.

## Web v22 · Stable live guidance

- Keep the selected third and framing style while the subject moves. Recheck the live view before applying a suggested zoom.
- Separate leveling, aiming, zoom and capture. Place a single instruction above the scene, a white ring at center and the zoom control below.
- Confirm changes in portrait guidance, immediately revoke stale capture readiness and suppress measurements on tracking loss.
- Exercise midline jitter, changing angles, brief tracking loss, subject replacement and the camera controls in [guide tests](tests/guide-lock.test.mjs).

## Web v21 · Live scene and portrait guidance

- Start the camera and pose worker in parallel. Use the first available frame for light and composition while the models load. Switch to portrait guidance as soon as the person is visible.
- Offer an optional local object detector, a tap target and five framing styles. Compare the suggested crop with the current view before changing zoom. The usual 0.5×, 1×, 2× and 4× controls remain available according to device capabilities.
- Keep the wider frame with a guided digital crop, preserve imported originals and add a composition review to the gallery. No new permissions or external image processing.
- Run the live camera by default. Keep the scenic photos exclusively in the browser test suite. [Usage and limitations in Korean](docs/SCENE-GUIDE-v21.ko.md)

## Web v20 · Local data controls

- Add support and privacy information, local data controls and a link preview.

## Web v19 · Adaptive framing

- Protect visible hands, shoes and seated gestures. Account for the direction of a profile and limit unnecessary changes in camera distance.
- Offer manual close-up cues without inventing scale, pose matches or shutter readiness. Recover from short tracking gaps and try a shadow lift only on a small analysis buffer.
- Check saved frames from the real camera workflow against manually marked bounds in a local [portrait comparison](docs/reports/AUTO-GUIDE-V19.ko.md). No test images ship with this change.
- The gallery format, native version and opt-in shutter settings are unchanged.

## Web v18 · Auto guide

- Start with one camera cue and show the pan target in viewfinder coordinates. Switch who moves, set scale or opt into voice and automatic release from the central shooting control.
- Adapt to the visible crop. Hold the selected third through motion, support manual close portraits and recognize natural pocket poses. Keep the original tracking and manual controls.
- Verify the path from pan to manual review with the real bundled model on simulated input. [Evidence and limits](docs/reports/AUTO-GUIDE-V18.ko.md).
- Refresh the three store drafts and validate UTF-8 keyword byte lengths. The native version and gallery schema are unchanged.

## Web v17 · Camera startup

- Isolate blink detection from the viewfinder and pose worker. Use CPU inference on browsers without worker support and scale only the analysis copy.
- Allow film, 1×/2×/4× zoom and ratio selection during permission. Never queue a photo while there is no camera frame. The first usable preview unlocks capture.
- Keep the first PNG checkpoint independent of eye analysis. Reject stale session results and bound optional burst scoring. Gallery schema 2 is unchanged.
- [Launch measurements](docs/reports/launch-v17.json) cover one eight-second simulated session per case. Longest gap between animation callbacks on the test host fell from 3,383 to 33 ms in Chromium and from 154 to 37 ms in WebKit. Cold camera and network latency depend on the device. Physical iPhone testing is still pending.

## 2.2.0 · v16 · release candidate

[Version notes](docs/RELEASE-v2.2.0.md) · [Local test results](docs/reports/v16/) · [한국어 검증 기록](docs/reports/CAMERA-V16-QA.md)

- Per-shot gallery checkpoints, conflict-free paired exports, v1 migration and on-demand previews.
- Optional compatible high-resolution single shots, zoom readback and output dimensions.
- Guided full-body portrait, wrist and elbow cues, calibrated distance smoothing, visible 2 s or 0.8 s auto hold.
- Cross-platform asset checksums and regression coverage. Native device validation remains pending.

## Studio v15 · 2026-12-16

- Start one permission request and prepare the pose worker in parallel at document start. Bundle camera controls, appearance and translations in the first response.
- Capture the frame on tap while the gallery opens. Reuse cached public resources and continue guiding composition without waiting for pose detection.
- Choose the locale before requesting permission. Follow native device preferences and keep explicit language overrides. Localize help and privacy navigation.
- Rebuild the generated `dist/index.html` with `npm run build` after editing `scripts/camera.html`, `scripts/launch.js` or the UI modules and styles in `dist/`.

## Studio v14 · 2026-12-16

- Added Pass background registration, subject anchors and saved-frame reuse.
- Added three guided stories and 1080 × 1920 layouts.
- Added 15 non-destructive film looks, live preview, exact original imports, pair export, favorites and storage fallback.
- Added Studio coverage to browser release gates.

## 2.1.0 — preparation, not a store release

- Fixed a visually confirmed collapsed full-screen photo frame on Android 12 / WebView 91: guard dynamic viewport units behind CSS feature detection. Native layout and screenshot tests now require a visible photo frame and decoded image, and screenshot capture waits for analysis to finish.

- Replaced regex lookbehind that prevented translations from parsing on Safari/iOS 15.
- Set iOS minimum to 15.4 and Android WebView minimum to 90; added old-WebView update screen and viewport-height fallbacks.
- Added native background camera shutdown and Android back handling; iOS permission alerts do not trigger native background shutdown.
- Added three-language public privacy/support pages accessible in mobile Options.
- Fixed first-photo gallery initialization racing with capture; added explicit export warning and paused automatic capture when a photo cannot be persisted.
- Prepared paid-download metadata (€2.99), signing configuration, release audits and explicit device/account release gates.
- Added native integration suites, generated-demo screenshots and a report distinguishing simulator/emulator checks from missing hardware acceptance.

## 2.0.0 — 2026-11-19

- Shared HTML/PWA, generated iOS/Xcode and Android/Gradle projects.
- German, English and Korean UI, guidance, errors, accessibility and speech locale.
- Persistent language choice and immediate switching, including shooting options.
- Native photo export via the OS share sheet; localized iOS permission resources.
- Native launcher icons, camera permissions and iOS privacy manifest.
- GitHub Pages and Android/iOS-simulator build workflows.
- Detailed user, architecture, privacy, localization, testing and release documentation.
- 60 automated checks at initial v2 verification; hardware validation remains separate.

## 1.0.5 / web release 6.2 — 2026-11-19

- Full-screen shooting and an options sheet.
- Background/light/possible-horizon composition assistance.
- Best of 3 with eye state, sharpness and frame-change checks.
- Travel, café, full-body and seated pose packs.

## Earlier web betas — 2026-11-18

- Camera startup fixes validated by the user in iPhone Safari.
- English royal-blue/white/black interface.
- Visible movement arrows and calibrated cm/m estimates.
