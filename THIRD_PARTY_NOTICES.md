# Third-party notices and provenance

## MediaPipe

`@mediapipe/tasks-vision` 0.10.21 is bundled under `dist/vendor/`. The Apache-2.0 license is included as `LICENSE-mediapipe.txt`; upstream documentation is retained in `MEDIAPIPE-README.md`.

Official model assets:

- [Pose Landmarker Lite, float16 v1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
- [Face Landmarker, float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
- [EfficientDet Lite0, int8 v1](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite) · [Object Detector documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector) · [Model card](https://www.kaggle.com/models/tensorflow/efficientdet/tfLite/lite0-detection-metadata/1). Local optional inference. SHA-256 `0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb`.

[Pose documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) · [Face documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)

## Capacitor and build tooling

Capacitor Core/CLI/iOS/Android 8.6.2, App 8.1.2, Filesystem 8.1.5 and Share 8.0.3 are official Ionic/OutSystems packages. Their MIT license notices are retained in `licenses/` and copied into the distributed `dist/licenses/`. The package lock records exact registry dependency resolutions and integrity values. esbuild 0.27.0 is build tooling under MIT; its notice is also retained.

Generated platform projects include the official Gradle wrapper and platform scaffolding. Their original package licenses remain applicable. GitHub Actions reference official actions for checkout, setup, artifact storage and Pages publishing.

## Images and original application

The example portrait was generated for FRAME with an image-generation tool, not taken from the user's camera. The original prompt is retained in `IMAGE-PROMPT.txt`. FRAME's original icon is used for web and native launcher assets. Native icon sizing is generated from the existing icon.

No additional open-source license is assigned to the original project code by this release. Public source visibility is separate from a redistribution license. Do not remove bundled third-party notices when repackaging.

## FRAME Camera web v32

© 2026 Youngsoo Oh, to the extent rights are held, for original FRAME contributions. No claim is made over third-party products, assets, models, generic camera functions or algorithms.

LensBlock and Pelli Instant were product references. The v32 changes implement FRAME's own viewfinder geometry checks, burst ranking, local gallery selection and review interface. No source, trained weights, LUTs, text, icons, example media or interface assets from either product were bundled. The existing MediaPipe runtime and model files are unchanged. The advisory design and selection checklists used during development are not shipped with the app.

See [implementation and test scope](docs/FRAME-v32.ko.md) and the component notices above. Public visibility and this notice do not confer ownership over material created by others.

## Scene test photographs

The repository includes these unchanged files as browser test inputs only. They are excluded from the web and native bundles.

- [Stuttgarter Fernsehturm](https://commons.wikimedia.org/wiki/File:Stuttgarter_Fernsehturm.jpg) © Roger Kreja, Stuttgart, 2007. [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/). File `tests/fixtures/scene/stuttgart-view.jpg`. The browser tests produce alternate crops. Our adaptations of this photograph, including the cropped versions in screenshots, are offered under the same license. Retain the author, source, license and description of changes if sharing adaptations.
- [Neues Schloss mit Riesenrad Stuttgart-Mitte](https://commons.wikimedia.org/wiki/File:Landappbw_516610_1818_Neues_Schloss_mit_Riesenrad_Stuttgart-Mitte.jpg) by wkrauth, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). File `tests/fixtures/scene/stuttgart-square.jpg`.
- [Neues Schloss Stuttgart](https://commons.wikimedia.org/wiki/File:Landappbw_545751_1818_Neues_Schloss_Stuttgart.jpg) by Martin Hahn, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). File `tests/fixtures/scene/stuttgart-night.jpg`.
