# FRAME Camera

**Web v34 · Choose the shot. Hand over the phone.**

Tap **Pass**, choose where to stand and tap **Lock this frame**. Your friend matches the background, checks your position and taps the shutter. If someone may have blinked, you can preview another shot in the burst without changing your pick. [Guide and test notes in Korean](docs/FRAME-v34.ko.md)

**Web v33 · A steadier framing guide**
Look for the thin corners around the main subject. Follow one direction at a time. Four short ticks around the ring mean your position is set. Check the edges before you shoot. A check mark confirms the full composition. [Guide and test notes in Korean](docs/FRAME-v33.ko.md)

**Web v32 · Pick a frame**
Compare three shots and see why FRAME suggested one. Tap another thumbnail and **Choose this shot** to change the gallery cover. **Undo my pick** restores the suggestion. [Implementation and test notes in Korean](docs/FRAME-v32.ko.md)

**Web v31** separates walking bounce from a deliberate pan. In low light, FRAME can locate a nearby face on a brighter analysis copy. Your original stays untouched. Follow the lighting cue even if the dot meets the ring. [Test method and limits](scripts/qa/virtual-framing/LIVE.md#follow-the-visible-guide)

**[Web v34 · Live auto guide](https://oyoungsoo97-hub.github.io/frame-camera/?v=34)** · [iPhone QR code](docs/FRAME-v34-QR.png) · [oyoungsoo97@gmail.com](mailto:oyoungsoo97@gmail.com)

[Deutsch](README.md) · [English](README.en.md) · [한국어](README.ko.md)

**Hand your phone to a friend.** Auto guide shows where to aim and when to shoot. Follow one cue at a time, bring the blue dot into the white ring, then tap the shutter when ready.

The camera picks a subject automatically. It follows areas of contrast, colour and texture in scenery. A single distant person can receive framing guidance before joints are clear enough for pose advice. Tap to override the selection at any time.

**[Open FRAME web v34](https://oyoungsoo97-hub.github.io/frame-camera/?v=34)** · Native 2.2.0 (20200) release candidate

**Frame a landscape** · Move the blue dot into the white ring in the middle. FRAME keeps the same composition as you pan. When the check appears, tap the suggested zoom if you want it. Tap a different subject to start over.

The camera checks framing and light as soon as video is available. When it sees a person, the guide prioritizes pose and position. For scenery, compare the suggested view with the current frame and tap **Apply zoom** to accept it. [Usage and testing in Korean](docs/SCENE-GUIDE-v21.ko.md)

Tap **Auto guide** above the shutter to choose who moves sideways, set a scale, or enable speech and auto capture. Seated poses and extended arms get extra space. Use the manual shutter for tight portraits. [Design and checks in Korean](docs/reports/AUTO-GUIDE-V19.ko.md)

Eye checks and pose tracking now run separately. Choose zoom, aspect ratio and film while permission is pending. Shoot as soon as the preview plays. [Startup measurements](docs/reports/launch-v17.json)

[Changes and limits](docs/RELEASE-v2.2.0.md) · [Test evidence](docs/reports/v16/) · [Store readiness](store/README.md)

<p align="center">
  <img src="docs/reports/v18/01-pan-small.png" width="31%" alt="Pan direction">
  <img src="docs/reports/v18/02-ready-small.png" width="31%" alt="Ready to shoot">
  <img src="docs/reports/v18/03-captured-small.png" width="31%" alt="Photo review">
</p>

*Direction, readiness and a manual capture in a simulated camera session. Device testing and release signing are pending.*

## Try a guided portrait

1. Choose **Settings → Coach → Guided portrait**. FRAME selects full-body framing and the hand-by-ear pose. Body tracking and pose suggestions have separate controls.
2. With the whole person visible, enter their height to estimate sideways movement. Add the current camera distance for forward and backward estimates. Follow the arrows when there is too little information for a number.
3. An instruction to move the person refers to screen direction. An instruction to move the camera is for the photographer. Once aligned, follow the wrist and elbow cues.
4. For hands-free shots, enable **Settings → Camera → Auto capture**. Choose the default 2 s hold or 0.8 s. The shutter ring shows progress. Best of 3 also checks open eyes and a steady image.

## What changes in v16

| Feature | Behavior |
|---|---|
| Interrupted bursts | Each frame is saved before the next exposure. A failed film update keeps a committed checkpoint. Export immediately if a session-only warning appears. |
| Originals | Compare 15 film looks or return to the original. Even unfiltered PNG imports use distinct original and framed filenames. |
| Higher resolution | Compatible manual single shots use a larger still when available. The tap-time video frame remains the fallback. Review shows actual dimensions and digital zoom. |
| Gallery | Browse 24 thumbnails per page. Full files load when opened. |
| Pass and Story | Lock a background before handing the phone over or combine three shots in a 9:16 print. |

> **Before upgrading**, export important photos. This build upgrades the local gallery to schema 2. Version 15 cannot reopen that database. Different website origins and native apps have separate galleries.

## Verification

For v16, 138 logic tests and 71 scenarios per headless browser passed locally. Each platform project matched the 60 sealed web files. Real cameras, sharing, thermal behavior and signed packages still need verification.

[Camera research](docs/CAMERA-LANDSCAPE.ko.md) · [Film research](docs/FILM-RESEARCH.ko.md) · [History](CHANGELOG.md) · [Existing web deployment](https://oyoungsoo97-hub.github.io/frame-camera/) · [Historical 2.1 downloads](https://github.com/oyoungsoo97-hub/frame-camera/releases/tag/qa-evidence-44545407442)

Web v34 retains the v16 gallery schema. Previously downloaded native packages are unchanged.

## Included formats

| Platform | Included | Requirements |
|---|---|---|
| Web / HTML / PWA | `dist/`, including models and WebAssembly | Static HTTPS hosting; Safari or Chrome |
| Apple iOS | `ios/App/App.xcodeproj`, Swift/Capacitor shell | macOS, Xcode 26+, iOS 15.4+; your Apple signing team for a real phone |
| Android | `android/`, Java/Gradle/Capacitor shell | Android Studio, JDK 21, API 36 SDK; runtime Android API 24+ |
| CI artifacts | Android debug APK and iOS simulator `.app.zip` | Available when the corresponding GitHub Actions job succeeds |

These are native projects with a bundled local web interface, not remote-site wrappers. The simulator app cannot be installed on an iPhone. A signed IPA/TestFlight release requires Apple signing; an Android store release requires your own release key. No store submission or signing credential is included.

## Development

```sh
npm ci
npm run build
npm test
npm run check
npm start
```

Node 22.12+ is required. The web server uses Python 3. Opening HTML as a local file does not provide a working module/camera environment.

```sh
npm run build
npx cap sync ios
npm run ios
# or
npx cap sync android
npm run android
```

The app ID is `io.github.oyoungsoo97hub.framecamera`. Native permission strings are localized. Photo export uses Capacitor Filesystem's cache directory and the OS share sheet. No microphone permission is requested.

## Accuracy and privacy

Distance guidance is a calibrated geometric estimate, not a depth-sensor measurement. Keep the person, posture, lens and zoom unchanged and recalibrate after changes. Seated poses do not reuse a standing scale. Horizon detection may find walls or roofs. Gaze tips are not gaze tracking. Face analysis estimates eye state; it does not identify people or rate beauty.

Frames and imported images are processed locally. Gallery data is local to the app/browser origin. A new domain has a separate gallery. Clearing storage or uninstalling may remove photos. Export important images. Device backups and user-selected share destinations are governed by the operating system and your choices.

Build success is not a hardware test. Real iPhone/Android camera, performance, battery and sharing checks remain essential before a production release.

## Documentation

- [Architecture and calculations](docs/ARCHITECTURE.md)
- [Building, signing, hosting and releasing](docs/BUILD-AND-RELEASE.md)
- [Privacy and retention](docs/PRIVACY.md)
- [Localization](docs/LOCALIZATION.md)
- [Testing](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

Version 2.2.0, store preparation / beta. The demo photo is AI-generated. Project code has no additional open-source license grant; bundled third-party materials retain their licenses.
