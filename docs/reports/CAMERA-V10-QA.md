# FRAME v10 camera-first verification

Date: 2026-12-07. Application code and browser fixtures are committed with this report.

| Check | Result | Scope |
|---|---|---|
| Node logic tests | 79 / 79 passed | Camera lifecycle, crop, calibration, uncertainty, pose, gallery, localization, composition |
| Chrome browser | 15 / 15 passed | Real bundled model; synthetic video; Worker inference and forced main-thread fallback |
| Playwright WebKit 26.5 | 15 / 15 passed | Real bundled model; synthetic video; Worker inference and forced main-thread fallback |
| JavaScript page errors | 0 in both runs | Recorded during the browser scenarios |
| Asset/native configuration checks | Passed | Local assets and pinned dependencies |
| Capacitor iOS and Android sync | Passed | Updated web source bundled into both native projects |
| Store metadata preflight | Passed with existing release gates | Not store approval or native physical-device certification |

Browser checks cover 320×568, 393×852, 852×393 and 768×1024; all four image ratios; capture/export ratio equality; labeled demo/import; opt-in overlays; three languages; height-only calibration; clearing calibration without ending tracking; scene transition; and three repeated camera stops/restarts with tracks released. Import and calibration return to the image instead of leaving it covered by settings.

Evidence: [Chrome JSON](v10-chrome.json), [WebKit JSON](v10-webkit.json), [portable browser fixture](../../tests/browser/camera-first.mjs), [test instructions](../TESTING.md).

A module Worker initially failed because the bundled WASM loader calls `importScripts`. The implementation now uses a classic Worker with a dynamically imported model wrapper; both tested engines ran actual Worker inference after this fix. The deliberate Worker-unavailable path also passes. Desktop inference timings are not phone performance claims.

Native compiler results are tracked separately in [Build native apps](https://github.com/oyoungsoo97-hub/frame-camera/actions/workflows/native.yml) for the corresponding commit. Existing 2.1 native instrumented-test artifacts are historical and do not establish coverage for this UI revision. No physical iPhone 17 Pro, OEM Android camera, LiDAR, heat, battery or signed-store-install test was performed during this design task.
