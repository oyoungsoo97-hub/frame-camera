# FRAME v11 · lenses and independent body tracking QA

Date: 2026-12-07. Scope: web source, bundled native asset synchronization and desktop browser tests. Native runtime versions and store release identifiers remain unchanged; this is a web/source update, not a signed store release.

## Observed results

| Check | Result | Evidence |
|---|---|---|
| Node unit tests | 89/89 pass | `node --test tests/*.test.mjs` |
| Chrome camera-first regression | 15/15 pass; no page errors | [JSON](v11-chrome-camera.json) |
| Chrome lens/tracking regression | 12/12 pass; no page errors | [JSON](v11-chrome-lenses.json) |
| WebKit camera-first regression | 15/15 pass; no page errors | [JSON](v11-webkit-camera.json) |
| WebKit lens/tracking regression | 12/12 pass; no page errors | [JSON](v11-webkit-lenses.json) |
| Native bridge build and project validation | Pass | `scripts/build-native-bridge.mjs`, `scripts/verify-project.mjs` |
| Capacitor iOS and Android asset synchronization | Pass | `cap sync` |
| Store metadata/source preflight | Pass, submission gates remain | `scripts/store-preflight.mjs`; not `--submission` approval |

Both browsers execute the real bundled pose model using canvas video fixtures. Camera IDs, names, facing metadata and zoom ranges in the lens suite are simulated. The fixture tests verify camera plumbing, not physical optical lens switching or optical quality. Browser screenshots use the generated demonstration portrait.

The 54 browser checks cover immediate camera startup, permission denial, actual model inference, worker fallback, default actual-body display, separate pose and target-outline controls, old-setting migration, persistence, crop/export agreement, three languages, 320×568 / 852×393 / 768×1024 / 393×852 layouts, calibration invalidation, exact-device requests, stream cleanup, failed-switch recovery, zoom readback, cancellation of pending requests, and honest unsupported capability states.

Observed desktop inference in the camera-first fixture was approximately 16–17 ms at the sampled moment; first pose was approximately 141–144 ms after preview started in that run. These are diagnostic samples on this Mac, not statistically established phone performance, permission time, cold-download time, or a product guarantee.

## Visual review

Inspected the live preview, actual joint lines, compact guidance, lens row, lens sheet and separate Korean coaching toggles. The camera-first layout keeps selected aspect ratios; the new controls remain outside the preview except in explicit Full mode.

| Preview with simulated exposed lenses | Camera selection and supported zoom |
|---|---|
| ![Lens capability fixture](../screenshots/v11-lenses-fixture.png) | ![Lens sheet capability fixture](../screenshots/v11-lenses-sheet-fixture.png) |

## Native build and release boundaries

The existing [native build workflow](../../.github/workflows/native.yml) compiles an Android debug APK and iOS simulator app from each push to main. Consult the run for the specific source commit before treating a native build as successful; this document records local/browser verification, not physical-device acceptance. Synchronization alone is not compilation.

Still unverified: physical iPhone 17 Pro / Galaxy / Pixel lens availability, actual optical switching, native permission dialogs, long-run thermals/battery, measured metric accuracy, native depth streams and signed store beta builds. Developer accounts, public support contact and release acceptance remain open. No claim is made that every phone or the original full semantic/metric vision is complete. See [request audit](../REQUEST-AUDIT-V11.ko.md).
