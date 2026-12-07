# FRAME v12 · zoom controls and automatic device language

Date: 2026-12-07. User-requested follow-up to the [v11 implementation audit](../REQUEST-AUDIT-V11.ko.md).

## Resulting behavior

The main camera now shows **0.5× · 1× · 2× · 4×**, instead of camera names or a Lenses dropdown. Camera input selection remains under Settings → Camera → Camera options. Supported camera zoom is preferred. When an enlargement is not exposed or applied, a digital center crop can provide 2×/4×; the preview, projected body coordinates, scene/quality checks and JPEG export use that same crop. Digital zoom is labeled and reduces saved pixel dimensions rather than inventing additional detail. Zoom changes invalidate metric calibration.

0.5× requires an actual exposed camera zoom range below the current camera's starting zoom. It is disabled otherwise. Merely labeling a device “Ultra wide” does not establish an exact 0.5 ratio, so FRAME does not invent that measurement. The current implementation does not guarantee iPhone Safari will expose 0.5× even when the phone has an ultrawide camera. Zoom values are relative to the selected camera's initial setting, and are not claims of optical magnification.

Language defaults to **Automatic — device language**. The first supported language reported by `navigator.languages` (or `navigator.language`) selects German, English or Korean; no match falls back to English. A legacy cached language without an explicit new manual-mode preference migrates to automatic. Manual choices remain possible and persist. Automatic mode follows browser language changes and rechecks on page return. Native manifests already declare German/English/Korean; physical OS language changes remain a device acceptance check.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Unit suite | 95/95 pass | Includes digital crop geometry, mirrored joint projection, metric invalidation and locale-mode migration |
| Chrome camera-first | 15/15 pass | [JSON](v12-chrome-camera.json) |
| WebKit camera-first | 15/15 pass | [JSON](v12-webkit-camera.json) |
| Chrome zoom/tracking | 14/14 pass | [JSON](v12-chrome-zoom.json) |
| WebKit zoom/tracking | 14/14 pass | [JSON](v12-webkit-zoom.json) |
| Chrome device-language | 7/7 pass | [JSON](v12-chrome-language.json) |
| WebKit device-language | 7/7 pass | [JSON](v12-webkit-language.json) |
| Native bridge / project / store-file preflight | Pass | Submission gates are still open |

72 browser scenarios passed without page errors. The model is real; cameras, camera zoom capabilities and device locale settings are fixtures. The 1×/2×/4× export test compares JPEG dimensions and pixel content to the known input canvas cropped at the expected scale. The reference uses the original fixture canvas because WebKit may suppress drawing an occluded video after a modal opens; this avoids treating occlusion of the test video as a crop failure.

The 0.5× test verifies an actual track constraint and readback using simulated camera capabilities. It does not prove a physical lens moved or that a particular iPhone exposes that zoom. Real-device camera, thermal and metric-accuracy gates from v11 remain open. The hosted native workflow produces debug Android / simulator iOS builds, not signed store submissions.

## Reviewed UI

| Digital zoom with matching saved crop | Automatic device language |
|---|---|
| ![2× digital zoom fixture](../screenshots/v12-digital-zoom.png) | ![Automatic Korean language](../screenshots/v12-auto-language-ko.png) |
