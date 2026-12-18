# Architecture and algorithms

## Shared application, three delivery targets

`dist/` is the complete web application. The same directory is copied into the iOS and Android projects by Capacitor. Native applications load bundled assets at a local app origin; `capacitor.config.json` intentionally has no remote `server.url`.

```text
Camera / imported image
  → visible crop and mirror transform
  → MediaPipe pose landmarks
  → geometry + selected pose rules
  → optional calibrated metric estimates
  → movement HUD, outline, text and speech
  → capture / local IndexedDB gallery

Low-resolution crop → background/light/horizon suggestions
Face region → MediaPipe face blendshapes → eye state and face sharpness
Native export → temporary cache file → OS share sheet
```

## File map

| File | Responsibility |
|---|---|
| `dist/index.html`, `style.css` | Interface, dialogs, mobile/full-screen layout |
| `dist/app.js` | State, camera lifecycle, model scheduling, rendering, capture, persistence |
| `dist/camera-session.js` | Immediate permission request, bounded waits and cancellation |
| `dist/coach.js` | Crop projection, pose packs, confidence checks, geometric alignment |
| `dist/metric-guide.js` | Calibration, context validation, distance estimates |
| `dist/photo-analysis.js` | Brightness, edges, horizon candidates, sharpness, eye and auto gates |
| `dist/i18n.js`, `translations.js` | Language selection, presentation translation and dynamic templates |
| `scripts/native-entry.js` | Capacitor platform detection and native photo sharing |
| `dist/native-bridge.js` | Reproducible bundled native bridge, usable in ordinary browsers too |
| `dist/sw.js` | Same-origin web caching; disabled in native shells |
| `ios/`, `android/` | Platform projects, permissions, icons and build configuration |

## Camera lifecycle

The launch script requests video immediately. The retry button also calls `getUserMedia` directly. Permission waiting is bounded at 25 seconds; video playback is bounded at 12 seconds. The video is made visible, muted and inline before attaching/playing the stream. Cancellation invalidates the session epoch and stops streams arriving late.

Pose setup overlaps permission and gallery initialization. Failed tracking leaves a manual outline/capture path. Inactive app views disable the video track. A hidden document stops the camera. Capture checks the session epoch and page visibility between frames, so a cancelled session does not continue a stale capture.

Hardware and WebView behavior still need device testing. The native shell does not replace the camera pipeline with AVFoundation or CameraX.

## Image coordinates

The viewfinder uses a center crop (`object-fit: cover`). Landmark projection applies the same crop and front-camera mirror before the guide is evaluated. Arrows therefore describe the displayed image direction. Do not use raw camera coordinates for overlay positions.

Travel, full body and portrait have different target height, top and horizontal center. Seated framing uses visible knees as its lower boundary. Composition recommendations can override the horizontal target, but when automatic framing is enabled or a suggestion is applied. Targets do not jump automatically as the background changes.

## Confidence and pose scoring

Landmarks must exceed visibility thresholds and lie inside the visible frame. Missing joints do not earn a confident score. Full-body poses require feet; seated checks require knees. Pose rules compare wrist/elbow/hip/knee geometry for relaxed arms, hand on hip, one step, wave, hands together, easy seat and thoughtful poses.

Scores measure similarity to a selected guide, not beauty, identity or professional photographic quality. Seated geometry and stylized pose outlines are approximations.

## Metric calibration

Inputs are known person height `H` and current camera distance `D0`. Calibration records raw-image head-to-foot span `h0` and head-to-hip span for portrait mode. The current frame supplies subject span `h`, target span `ht`, lateral normalized displacement `dx` and viewfinder aspect `a`.

For an unchanged camera, posture and focal length:

- estimated current distance: `D = D0 × h0 / h` (using corresponding raw spans);
- visible physical span: `P = H` for full body, or the calibrated proportional portrait span;
- sideways movement: `abs(dx) × a × P / visibleSpan`;
- camera movement: `abs(D × (visibleSpan / ht - 1))`.

The pinhole approximation assumes an upright person and near-level phone. Height and distance input errors propagate. Lens changes, zoom, source/session changes, cropped/uncertain bodies and tracking loss invalidate or suppress the scale. Seated poses do not use it. Rounding uses coarse 5 cm steps and decimeter precision for longer distances; displayed values must remain explicitly approximate.

## Composition assist

A small visible crop is converted to luminance. Reliable person landmarks define a rough exclusion rectangle. Adjacent-pixel edge differences outside that rectangle estimate background clutter on each side. A meaningful difference suggests a left or right third; busy backgrounds suggest a tighter portrait. Otherwise a balanced travel frame is suggested without claiming a clearly better side.

Brightness notices use measured average luminance and a face-region comparison. A possible horizon is a strong horizontally consistent luminance boundary fitted with a line. It may be a wall or roof; the UI states uncertainty. This is not semantic scene understanding.

## Best of 3 and auto capture

The live quality sample uses a small grayscale image for frame change. Sharpness is Laplacian variance, preferably from the face ROI. Face detection estimates eyeBlinkLeft/right blendshapes. Small/unclear faces remain unknown. Eye and sharpness estimates are kept consistent between lower-frequency face checks.

Best of 3 requests up to three video frames. Encoding and persistence finish before each 300 ms pause. Each successful write is a checkpoint. Stopping the camera prevents later exposures. The ranking favors open eyes, then detail and low frame change; it does not claim an objectively best photograph. Quality metadata is stored with each frame.

Quality-based auto capture additionally requires fresh quality/eye timestamps, open eyes, movement below threshold, sufficient sharpness and pose alignment held for 2 seconds by default or 0.8 seconds by explicit selection. Unknown eyes block this mode; manual capture remains available. Disabling Best of 3 permits pose-only automatic capture.

## Persistence

IndexedDB database `frame-camera`, schema 2, store `photos`, key `id`. Records include a PNG (legacy JPEG), optional original file and crop, film ID/version/strength, approximate composition anchors for reframing, timestamp, source mode, style, pose and optional burst/quality metadata. No face embeddings or identity profile are stored. Old single-frame records remain readable.

Language is stored as `frame-language`; framing preferences use `frame-settings`. Storage is origin/app-specific. Moving to a new web domain does not migrate an existing gallery.

The version 1 upgrade populates a lightweight catalog with a cursor and leaves photo bytes in place. The initial query reads metadata only. The gallery renders 24 records per page and loads thumbnails on demand. Old records use at most two concurrent preview decodes per page. Opening a photo fetches its own burst. Story prints fetch the three selected records. A transaction covers the record, metadata and preview. Browser storage can still be evicted. Older builds requesting version 1 cannot reopen an upgraded database.

## Still capture and guidance

Manual single shots may opt into ImageCapture. The already sampled video frame remains the fallback if a second exposure fails or times out. A larger still needs matching orientation and aspect within 1.5% and at most 16 MP. This path preserves the returned file and a cropped PNG. Review shows actual pixel dimensions. Neither this feature nor digital crop guarantees higher optical detail.

The wave target uses wrist, ear or a shoulder-side fallback, and elbow geometry. A rolling three-sample median stabilizes eligible lateral and depth estimates. The display rounds depth to 10 cm increments. The shutter uses fresh unfiltered readiness, resets on gaps, and latches after one shot.

## Native bridge

The ES module imports Capacitor Core, Filesystem and Share. In browsers it takes no native action. In native builds, export writes the selected file or pair to `Directory.Cache/frame-share/` and opens the OS share sheet with the file URIs. The gallery original remains in IndexedDB. Cache files may remain until the OS or app data cleanup removes them.

Permissions: Android CAMERA and INTERNET; iOS camera usage description and photo-add description for explicit saving. The app requests no microphone stream. Android automatic backup is disabled. See the privacy document for OS backup boundaries.

## Studio v14

`shoot.js` orchestrates Pass and Story. `director.js` matches background patches and chooses film suggestions. `darkroom.js` owns the film sheet. `film-preview.js` samples the float cube from `film-engine.js`. Full exports use the direct per-pixel transform through `film-process.js` and `film-worker.js`. `prints.js` makes independent prints and paired ZIPs. IndexedDB retains schema 1 and uses an ArrayBuffer fallback in WebKit stores that reject Blobs. No reference overlay enters the exported frame.
