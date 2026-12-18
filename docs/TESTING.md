# Testing and verification

## Automated suite

Run `npm test` (Node built-in test runner; no extra test framework). The v16 run passed [138 checks](reports/v16/unit.log). The suite covers camera behavior, localization and storage.

- Camera permission is requested immediately; timeout, denial, cancel and late-stream cleanup.
- Video visibility/mute/inline ordering and bounded playback startup.
- Visible crop, front-camera mirroring, missing/occluded joints and pose alignment.
- Direction and amount calculations, movement convergence and scale invalidation.
- Decimal input parsing, centimeter/meter formatting and seated calibration suppression.
- Background contrast, brightness and possible horizontal-edge behavior.
- Sharpness, frame change, eye uncertainty, burst ranking and fresh auto-capture gates.
- Locale preference/fallback, complete catalog entries, metric directions/amounts, composed guidance and native permission resources.
- Safari 15-compatible translation parsing.
- Burst checkpoint timing, paired PNG filenames, high-resolution fallback and short-hold timing.
- Initial gallery load ordering, blocked/late database opening, timeouts, committed writes and storage quota/abort failures.

`npm run check` verifies HTML asset references, required models/runtime files, pinned native runtimes and bundled native asset configuration. `npm run build` reproduces the native bridge.


## Browser scenarios

[Local v16 browser records](reports/v16/) cover 71 cases per engine. Run `node scripts/run-browser-tests.mjs all` with preinstalled Chromium and WebKit. To run just the [recovery scenarios](../tests/browser/recovery.mjs), set `FRAME_ONLY_SUITE=recovery`.

1. Start with a fresh page. Camera access is requested immediately. Denial stays in the camera view with retry and an explicit demo option.
2. Switch de → en → ko → de; verify labels, guidance, dialogs, poses and persistence after reload.
3. Analyze the generated demo photo with the actual model. Calibrate hypothetical values, then verify translated cm/m guidance.
4. Test 390×844 and 390×664 layouts: no horizontal overflow, visible shutter, accessible Options and long German/Korean text.
5. Exercise composition, seated pack, gallery and dialog close/back behavior.
6. Synthetic-video checks can validate live frame processing/capture without exposing the developer's real camera. Keep test fixtures outside production `dist/`.

Earlier versions were verified with synthetic video for camera start, framing direction, three-frame capture, eye detection and persistence. Those checks are useful regression evidence but do not prove native hardware performance.

## Native build checks

GitHub Actions produces an Android debug APK and iOS simulator app only after successful compilation. Inspect the [native workflow runs](https://github.com/oyoungsoo97-hub/frame-camera/actions/workflows/native.yml) for the exact commit. An artifact proves a package was built, not that camera access works on a physical phone.

The development Mac used for initial v2 preparation has command-line tools but no full Xcode, Android SDK or JDK. Native compilation is therefore delegated to the committed CI workflows unless the local environment is subsequently installed.

## Real-device release checklist

- [ ] Back up an existing gallery, migrate a disposable copy and verify exact original exports.
- [ ] Interrupt a burst during encoding, reopen the app and check each committed frame.
- [ ] Compare actual pixel dimensions on manual high-resolution stills, fallback images and zoom crops.
- [ ] Mark known lateral and depth offsets. Repeat under several lighting conditions and note suppressed estimates.
- [ ] Check the 0.8 s and 2 s shutter holds, loss of tracking and double-trigger prevention.

- [ ] iPhone: first permission, deny/retry via Settings, rear and front camera.
- [ ] Android: first permission, denial, permission restoration, front/rear switch.
- [ ] Background, lock screen and return: no stale recording or stuck preview.
- [ ] Portrait and landscape safe areas; options and shutter remain reachable.
- [ ] Stable tracking in daylight, low light, backlight and partial occlusion.
- [ ] cm/m estimates with measured reference distance; calibration invalidation.
- [ ] Seated visual guidance never displays standing-distance estimates.
- [ ] Burst selection with open eyes, a blink and deliberately blurred frames.
- [ ] Auto capture does not fire on unknown eyes, stale measurements or lost pose.
- [ ] Import, local gallery, share sheet and save-to-photos behavior.
- [ ] Language switching, persistence, voice and screen-reader labels in de/en/ko.
- [ ] Extended use: heat, battery, frame rate, low storage and offline behavior.
- [ ] Signing, version upgrade and data retention for release packages.

Record device model, OS/WebView version, app commit, date and actual result. Do not mark unchecked items complete based on source inspection or a simulator build.

## Store preparation suite

`.github/workflows/store-checks.yml` runs hosted XCTest in actual iPhone/iPad WKWebViews and Android instrumentation in actual emulator WebViews. See [the current report](../store/reports/TEST-REPORT.md). Tests exercise bundled model inference, all three languages, responsive layout, capture, persisted gallery deletion, native file operations and Android emulated camera/background behavior. Screenshots are captured from the native app windows with the generated demo image. They are not physical-camera photographs.

Android permission is pre-granted in these automated tests; first-time system dialog, denial/recovery and actual OEM camera performance are explicitly real-device gates. iOS Simulator does not prove camera functionality. No test claims all devices are supported.

### Software-rendered fold layout

The fold-sized Android CI configuration uses 906×1088 pixels at 210 dpi. This preserves the approximately 690×829 dp viewport of 1812×2176 at 420 dpi, while reducing software-renderer load. The earlier full-pixel emulator run stalled. This is responsive-layout coverage, not physical Fold5 graphics, hinge, camera or performance validation. The native test assertions are unchanged; Android's JavaScript callback allowance is longer for software shader compilation.


## Current camera-first browser regression

`tests/browser/camera-first.mjs` runs 15 end-to-end scenarios using Playwright and the real bundled MediaPipe model. Camera frames come from a canvas-based fixture, never from a developer's physical camera. Install Playwright in your development environment, serve `dist/` at localhost:4182, then run:

```sh
FRAME_TEST_OUTPUT=/tmp/frame-chrome node tests/browser/camera-first.mjs
FRAME_WEBKIT=1 FRAME_TEST_OUTPUT=/tmp/frame-webkit node tests/browser/camera-first.mjs
```

`FRAME_TEST_URL` overrides the served origin. `PLAYWRIGHT_MODULE` optionally points to an existing Playwright ESM entry, and `CHROME_PATH` optionally selects an installed Chrome executable. Install Playwright's Chromium/WebKit runtimes beforehand. Output JSON and screenshots are written to `FRAME_TEST_OUTPUT`; fixtures are never included in `dist/`.

The suite covers camera behavior, localization and storage. camera-first permission denial, explicitly labeled demo, default-on body tracking, independent pose coaching and optional target outline, calibration with height only, clearing calibration without stopping tracking, de/en/ko switching, four capture aspect ratios, 320×568 / 852×393 / 768×1024 / 393×852 layouts, person-to-scenery transition, three stop/resume cycles, and fallback when Workers are unavailable. Chrome verifies actual Worker inference; WebKit verifies whichever supported path runs. MediaPipe's bundled loader requires a classic Worker because it uses `importScripts`; its ES module wrapper is dynamically imported inside that worker.

These tests do not certify every iOS/Android phone, signed store packages, sensor depth, physical-camera image quality, or phone thermal performance. Current build results must be checked for the exact commit; previous store QA reports are historical evidence.


## Zoom, lenses and tracking regression

`tests/browser/lenses-tracking.mjs` adds 14 scenarios per browser. Use the same environment variables and runtime setup as the camera-first suite:

```sh
FRAME_TEST_OUTPUT=/tmp/frame-chrome node tests/browser/lenses-tracking.mjs
FRAME_WEBKIT=1 FRAME_TEST_OUTPUT=/tmp/frame-webkit node tests/browser/lenses-tracking.mjs
```

Coverage: exposed lenses and exact device selection, old stream cleanup, tracking restart, calibration reset on lens/zoom changes, readback of zoom and silently ignored constraints, failed-lens recovery, facing/mirroring, independent coaching/tracking, persisted choices, v10 preference migration, late-stream cancellation, compact multilingual layouts and unsupported capabilities. Lens identifiers and zoom ranges are test fixtures: these tests do not prove physical telephoto switching. See [v11 request audit](REQUEST-AUDIT-V11.ko.md) and [QA evidence](reports/CAMERA-V11-QA.md).


v12 adds direct 0.5× / 1× / 2× / 4× controls. The browser suite verifies saved image dimensions and pixel content against the expected source crop at 1×, 2× and 4×, while unit tests verify cropped/mirrored landmark coordinates and calibration invalidation. An exposed 0.5× camera range is exercised separately; unsupported zoom-out is disabled. See [v12 evidence](reports/CAMERA-V12-QA.md).


## Automatic device language

`tests/browser/auto-language.mjs` adds 7 checks per browser: initial ko-KR, de-DE, en-GB and unsupported ja-JP fallback; migration of old cached English; explicit manual choice/reload/return to auto; and live device-language changes. The default uses the first supported language reported by the phone/browser, with English when none match. Manual choices are stored separately from automatic mode. Device locale fixtures are not a physical OS-language-change test.

## v13 required browser gate and virtual checks

Use Node 22+ and the pinned dependencies; do not silently substitute a globally installed Playwright.

```sh
npm ci
npm run build
npm test
npm run check
npx playwright install --with-deps chromium webkit
npm run test:browser -- all
```

The runner serves `dist` below `/frame-camera/` on an isolated random localhost port. Chromium and WebKit run camera, zoom/tracking, language, and accessibility/keyboard/text-resize suites. A failed suite returns nonzero. Reports and screenshots are written to `artifacts/browser/` and uploaded even if CI fails. Pages `deploy` requires both browser jobs; tagged beta `release` also requires the reusable browser workflow. Debug build artifacts are not store submissions.

The actual bundled model is exercised with canvas-stream input. Calibration confidence tests separately use clearly labeled ideal or uncertain landmarks injected only by Playwright routing; production has no test hook. This keeps geometry/control tests deterministic without claiming real optical accuracy. Service workers are blocked in route-dependent fixtures so cached modules cannot bypass the fixture. These browser scenarios do not certify offline behavior.

Optional local experiments with `npm start` (or a static server):

```sh
FRAME_TEST_URL=http://localhost:4173/ node scripts/qa/measure-render.mjs
FRAME_TEST_URL=http://localhost:4173/ FRAME_SOAK_SECONDS=900 node scripts/qa/soak.mjs
node scripts/qa/virtual-distance.mjs
```

`FRAME_TEST_OUTPUT` selects the local report directory. The soak uses real elapsed time, not an accelerated clock, and a real pose model with a static synthetic camera stream. It asserts continuing frame processing, no recorded errors, and stopped camera tracks at the end. Browser/headless results do not establish iPhone speed, thermal behavior, battery use, physical distance accuracy, VoiceOver or TalkBack usability.

`?diagnostics=1` enables local bounded timing counters at `window.__frameDiagnostics.snapshot()`. No photographs, landmarks, identifiers or telemetry uploads are included. Normal camera UI stays uncluttered. Distance simulation reports ideal pinhole calculations and deterministic coordinate noise; its errors must never be advertised as measured phone-camera accuracy.
