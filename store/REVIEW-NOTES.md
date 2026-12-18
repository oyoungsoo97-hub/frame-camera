# App Review / Play review notes — English draft

FRAME is a paid, locally processing camera coach for one person. No account, login, ads, in-app purchases or subscription. German, English and Korean are selectable in Options; device language supplies the initial choice.

## Review path

1. Launch and allow camera access on a physical device. Auto guide is the default for the live preview. The shutter is available once the preview plays. Pose and eye models may still be starting.
2. Frame one upright person slightly to the right of center against a simple background. Follow the first cue. If asked to pan, move the phone until the blue dot meets the white ring. Follow any further cues, then tap the shutter. With a face and shoulders alone expect a manual portrait cue.
3. Tap **Auto guide** above the shutter. Switch between **Photographer** and **Subject** for horizontal guidance. With the full body clearly visible use **Set cm / m** to enter height and, optionally, measured distance. Uncertain detections should withhold estimates. Without camera access, **Try demo** runs the bundled model on a labeled example. Feet may not be sufficiently clear to calibrate this example.
4. Try rear/front cameras, timer and Best of 3. Automatic capture requires sufficiently fresh alignment/stability signals and, with Best of 3, an eye-state signal. It may deliberately refuse to auto-capture under poor visibility.
5. Take a photo. The local gallery persists after relaunch. Open a photo and use Save/Share to present the operating system's native share sheet. Deleting removes the local gallery entry, not copies already exported.
6. In Options, open Privacy policy / Help & support. Locking or backgrounding the app stops the camera; the user restarts it on return.

## Important limits

Centimeter/meter directions are **estimates from user calibration and image geometry**, not LiDAR/ARKit/depth measurements. Person size, posture, visibility, zoom and camera changes affect accuracy. Seated poses use visual guidance without applying the standing distance scale. Suggested eye state and sharpness can be uncertain; no identity or attractiveness assessment is performed. Images are not sent to an AI service.

iOS Simulator cannot establish physical camera correctness. Please review camera functionality on real hardware. Native app/model files are bundled; the app does not load a remote website to supply its interface.

## Before pasting into a store console

Add the owner's reviewer contact details privately in the console. Confirm actual tested device/OS versions, attach final native screenshots, remove any unresolved beta caveats only after their acceptance tests pass, and ensure that these instructions match the signed uploaded version. No demo credentials are required.
