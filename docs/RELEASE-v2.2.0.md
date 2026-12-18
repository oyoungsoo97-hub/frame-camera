# FRAME Camera 2.2.0 · v16

[Deutsch](../README.md) · [English](../README.en.md) · [한국어](../README.ko.md) · [Test evidence](reports/v16/) · [Korean QA report](reports/CAMERA-V16-QA.md)

**Candidate build 20200.** This change includes the built web app, Android and iOS project sources, tests and documentation. No production signing, store submission or physical device approval is included.

## Before opening an existing gallery

Export important images from the previous version first. The first open upgrades the local IndexedDB database from version 1 to 2. The upgrade retains the photo records and creates a lightweight catalog. A v15 app that requests database version 1 cannot open a migrated gallery. For a test or a rollback, use an isolated browser profile with disposable fixtures. Closing a tab containing a session-only shot can lose that shot. Export it first.

## What changed

| Area | Expected result | Implementation |
|---|---|---|
| Burst recovery | Each successful write survives cancellation of later exposures. A failed grading update keeps the stored checkpoint. | [Capture loop](../dist/capture-session.js), [shutter integration](../dist/app.js) |
| Files and sharing | Original and framed PNGs have distinct names. Native sharing uses an isolated folder per export. | [File and ZIP generation](../dist/prints.js), [native bridge](../scripts/native-entry.js) |
| Gallery | The first query loads metadata. Pages show 24 images, using previews no larger than 192 px. Related burst frames load on demand. | [Storage](../dist/gallery-storage.js), [story mode](../dist/shoot.js) |
| Capture detail | A manual single shot can keep a larger camera still and its framed PNG. Digital crop and actual dimensions are visible at review. | [Still selection](../dist/still.js), [stream constraints](../dist/camera-session.js) |
| Guided portrait | Full-body framing and the hand-by-ear pose share a wrist and elbow target. Automatic shutter remains a separate choice. | [Pose scoring](../dist/coach.js), [live cues](../dist/live-coach.js) |
| Distance | A three-sample median stabilizes eligible values. Forward and backward instructions round to 10 cm. Lost confidence suppresses amounts. | [Metric calculations](../dist/metric-guide.js), [confidence checks](../dist/quality-engine.js) |
| Source and build consistency | SHA-256 checks cover web inputs and assets. The release audits also compare the files embedded in packages. | [Manifest](../bundle-integrity.json), [verification](../scripts/bundle-integrity.mjs), [package check](../scripts/ci/check_packaged_assets.py) |

## When a setting changes the result

- **Auto capture** starts off. A continuous valid pose must last 2 seconds by default, or 0.8 seconds if selected. Losing alignment restarts the hold. Best of 3 also requires open eyes, stability and adequate sharpness.
- **High-resolution still** switches off Best of 3. A compatible manual single shot can use a separate exposure. Its timing and field of view can differ slightly from the preview. The app keeps the sampled frame when the request fails, exceeds 3.5 seconds, returns a smaller image, exceeds 16 MP or differs too much in aspect or orientation.
- **Distance** depends on the calibration and the person staying upright. Height alone supports sideways estimates. Moving the camera forward or back requires the starting camera distance. Changing the zoom or lens requires calibration again.
- **Local storage** can be limited or cleared by the OS. An interrupted write cannot guarantee recovery. Local sharing and the browser download path still require the user to export important photos.

## What was measured

| Local check | Result |
|---|---|
| Node | [138 passed](reports/v16/unit.log) |
| Chromium and WebKit | [71 passed per engine](reports/v16/browser-release.log), including eight recovery scenarios on each |
| Storage | [53 legacy fixtures](reports/v16/browser/chromium/recovery/report.json) across three pages, reload after page hide, second-write quota failure and byte comparison of an imported PNG |
| Geometry | [1,275 simulated projections](reports/v16/virtual-distance.json) with 206 estimates suppressed |
| Ad timing | [97 recorded landmark samples](reports/v16/ad-replay.json) with a 1.08 s aligned interval at the assumed sampling rate. Only the short pose-only hold fits that interval. |
| Web distribution | [Two matching builds](reports/v16/build.log) and 60 web files verified in both local platform projects |
| Earlier packages | [All four 2.1 packages rejected](reports/v16/packaged-check.log) as stale by the v16 asset comparison |

## Reproduce the checks

Use a checkout with the pinned dependencies and Playwright engines available. The [build guide](BUILD-AND-RELEASE.md) covers preparing a clean checkout. The prebuilt web files are in [dist](../dist/).

```sh
node scripts/verify-project.mjs
node scripts/build-native-bridge.mjs
git diff --exit-code -- dist bundle-integrity.json
node --test tests/*.test.mjs
node scripts/qa/virtual-distance.mjs
node scripts/run-browser-tests.mjs all
node scripts/store-preflight.mjs
```

The [submission check](reports/v16/submission.log) with `--submission` intentionally returns 2 until the release conditions are met. Desktop browser tests cannot establish actual phone performance, optical detail, temperature, OS sharing behavior or real-world movement accuracy. Follow the [device checklist](TESTING.md#real-device-release-checklist) and [store checklist](../store/README.md) before release.
