# FRAME Camera

**[웹 v21 · 실시간 자동 가이드](https://oyoungsoo97-hub.github.io/frame-camera/?v=21)** · [oyoungsoo97@gmail.com](mailto:oyoungsoo97@gmail.com)

[Deutsch](README.md) · [English](README.en.md) · [한국어](README.ko.md)

**친구에게 폰을 건네 보세요.** 자동 가이드가 카메라를 어디로 돌릴지, 언제 찍으면 좋은지 한 번에 한 가지씩 알려 줍니다. 파란 점을 흰 원에 맞추고 촬영 신호가 뜨면 셔터를 누르세요.

**[FRAME v21 웹앱 열기](https://oyoungsoo97-hub.github.io/frame-camera/?v=21)** · 네이티브 2.2.0 (20200) 검증 후보

자동 가이드가 첫 화면에서 빛과 구도를 확인하고, 인물이 보이면 자세와 위치를 안내합니다. 풍경을 비추면 추천 구도와 현재 화면을 비교할 수 있습니다. **줌 적용**을 누를 때만 확대됩니다. [사용법과 검증 범위](docs/SCENE-GUIDE-v21.ko.md)

셔터 위 **자동 가이드**에서 좌우로 움직일 사람, cm 기준, 음성 안내와 자동 촬영을 고를 수 있습니다. 앉은 자세와 팔을 뻗은 자세에 맞춰 여백을 조정합니다. 얼굴 위주의 근접 사진은 직접 셔터를 누르세요. [설계와 검증](docs/reports/AUTO-GUIDE-V19.ko.md)

첫 눈 감지와 포즈 분석을 분리했습니다. 카메라 권한을 기다리는 동안 줌·비율·필름을 선택할 수 있고 첫 영상부터 촬영할 수 있습니다. [시작 성능 측정](docs/reports/launch-v17.json)

[변경 사항](docs/RELEASE-v2.2.0.md) · [한국어 검증 보고서](docs/reports/CAMERA-V16-QA.md) · [전체 테스트 기록](docs/reports/v16/) · [스토어 준비](store/README.md)

<p align="center">
  <img src="docs/reports/v18/01-pan-small.png" width="31%" alt="방향 안내">
  <img src="docs/reports/v18/02-ready-small.png" width="31%" alt="촬영 준비 완료">
  <img src="docs/reports/v18/03-captured-small.png" width="31%" alt="촬영 결과">
</p>

*가상 카메라에서 방향 안내, 촬영 준비, 직접 촬영 결과를 확인했습니다. 실기기와 출시 서명은 아직 검증하지 않았습니다.*

## 귀 옆에 손을 두는 전신 사진 찍기

1. **설정 → 코치 → 가이드 인물 촬영**을 선택하면 전신 구도와 목표 윤곽이 표시됩니다. 신체 추적과 포즈 추천은 따로 켜거나 끌 수 있습니다.
2. 머리부터 두 발까지 보이게 한 뒤 키를 입력합니다. 좌우 이동은 키로 추정합니다. 현재 카메라와 사람 사이의 거리도 알면 앞뒤 이동을 추정할 수 있습니다. 정보가 부족하면 화살표를 따르세요.
3. **사람 이동**은 화면을 기준으로 합니다. **카메라 이동**은 촬영자에게 하는 안내입니다. 위치가 맞으면 손목과 팔꿈치 안내를 따라 손을 귀 옆에 두세요.
4. 자동으로 찍으려면 **설정 → 카메라 → 자동 촬영**을 켜세요. 유지 시간은 기본 2초 또는 0.8초입니다. 셔터 테두리에서 진행률을 확인하세요. 3장 모드에서는 눈 뜸과 안정성도 확인합니다.

## 이번 버전에서 바뀐 점

| 기능 | 동작 |
|---|---|
| 사진 보호 | 연사 한 장마다 먼저 저장합니다. 필름 저장에 실패해도 이미 저장된 사진을 유지합니다. 세션 전용 경고가 보이면 창을 닫기 전에 내보내세요. |
| 원본과 보정본 | 필름 15종과 원본을 비교합니다. 필름 없이 불러온 PNG도 원본과 구도 적용본의 이름을 구분합니다. |
| 고해상도 사진 | 수동 단일 촬영에서 지원되는 경우 더 큰 사진을 사용합니다. 조건에 맞지 않으면 셔터를 누른 순간의 영상 프레임을 사용합니다. |
| 줌과 비율 | 기기가 지원하는 배율을 우선하고 추가 확대는 디지털로 처리합니다. 촬영 결과에서 실제 크기를 확인할 수 있습니다. |
| 갤러리 | 미리보기를 24장씩 불러옵니다. 원본은 사진을 열거나 내보낼 때 읽습니다. |
| 부탁과 스토리 | 배경과 인물 위치를 고정해 휴대폰을 건네거나 세 컷을 하나의 9:16 사진으로 만들 수 있습니다. |

> **업데이트 전** 중요한 사진을 내보내세요. 이 버전은 기존 기기 갤러리를 v2 형식으로 이전합니다. v15는 이전된 저장소를 직접 열 수 없습니다. 다른 주소와 네이티브 앱은 저장소를 따로 사용합니다.

## 무엇을 확인했나요?

v16에서는 로직 테스트 138건과 헤드리스 Chromium·WebKit 각 71건이 통과했습니다. 웹 파일 60개의 해시가 양쪽 플랫폼 프로젝트와 일치했습니다. 실제 아이폰과 안드로이드의 카메라, 발열, 사진 공유는 추가 검증이 필요합니다.

[촬영 방식 조사](docs/CAMERA-LANDSCAPE.ko.md) · [필름 색감 연구](docs/FILM-RESEARCH.ko.md) · [이전 버전](CHANGELOG.md) · [기존 공개 웹앱](https://oyoungsoo97-hub.github.io/frame-camera/) · [이전 2.1 빌드](https://github.com/oyoungsoo97-hub/frame-camera/releases/tag/qa-evidence-44545407442)

v16에서 v21로 업데이트해도 갤러리 형식은 같습니다. 이전에 내려받은 설치 파일은 자동으로 변경되지 않습니다.

## 제공하는 형식

| 플랫폼 | 파일 | 필요한 환경 |
|---|---|---|
| HTML / 웹 / PWA | `dist/` 전체 | HTTPS 정적 호스팅, Safari 또는 Chrome |
| 애플 iOS | `ios/App/App.xcodeproj` | macOS, Xcode 26 이상, iOS 15.4 이상, 실제 아이폰용 Apple 서명 |
| 안드로이드 | `android/` Gradle 프로젝트 | Android Studio, JDK 21, API 36 SDK; 실행은 API 24 이상 |
| 자동 빌드 결과 | Android 디버그 APK, iOS 시뮬레이터 `.app.zip` | 해당 GitHub Actions 작업이 성공한 뒤 다운로드 |

iOS와 Android는 웹 화면과 모델을 앱 안에 포함하는 Capacitor 네이티브 프로젝트입니다. 외부 웹사이트를 불러오는 방식이 아닙니다. 시뮬레이터 앱은 실제 아이폰에 설치할 수 없습니다. IPA/TestFlight에는 Apple 서명과 개발자 계정 설정이 필요하고, Android 스토어 배포에는 별도 릴리스 서명 키가 필요합니다. 스토어 등록과 서명 정보는 포함하지 않습니다.

## 개발 및 빌드

Node.js 22 이상이 필요하며, 간단한 웹 서버에는 Python 3를 사용합니다.

```sh
npm ci
npm run build
npm test
npm run check
npm start
```

`index.html`을 파일로 바로 열면 카메라와 모델이 제대로 작동하지 않습니다. 웹 카메라는 HTTPS 또는 개발용 localhost에서 사용하세요.

```sh
npm run build
npx cap sync ios
npm run ios
# Android:
npx cap sync android
npm run android
```

앱 ID는 `io.github.oyoungsoo97hub.framecamera`입니다. iOS는 Xcode에서 본인의 서명 팀을 선택하세요. Android는 `android/`에서 `./gradlew assembleDebug`로 테스트 APK를 만들 수 있습니다. 자세한 빌드와 배포 절차는 [빌드 문서](docs/BUILD-AND-RELEASE.md)에 있습니다.

## 정확도와 개인정보

한 사람의 촬영을 대상으로 합니다. cm/m는 입력값과 영상 기하를 이용한 추정이며 LiDAR·ARKit 깊이 측정값이 아닙니다. 사람·자세·렌즈·줌이 바뀌면 다시 보정하세요. 앉은 자세에는 서 있는 키 기준 보정을 적용하지 않습니다.

시선 안내는 지시문이며 실제 시선 추적이 아닙니다. 벽이나 지붕을 수평선으로 인식할 수 있습니다. 눈·선명도 분석은 불확실하며 외모를 평가하거나 사람을 식별하지 않습니다.

앱은 사진이나 영상을 서버로 전송하지 않습니다. 갤러리는 앱/브라우저 주소별 로컬 저장소에 보관됩니다. 주소가 바뀌면 별도 갤러리가 열리고, 데이터 삭제나 앱 제거 시 사진이 사라질 수 있습니다. 중요한 사진은 내보내세요. OS 백업 및 공유 대상은 기기 설정과 사용자의 선택에 따릅니다.

빌드 성공은 실제 기기에서 카메라가 검증됐다는 뜻이 아닙니다. 배포 전 실제 iPhone과 Android에서 카메라·성능·배터리·공유 기능을 확인해야 합니다.

## 자세한 문서

[구조와 계산](docs/ARCHITECTURE.md) · [빌드와 서명](docs/BUILD-AND-RELEASE.md) · [개인정보](docs/PRIVACY.md) · [번역](docs/LOCALIZATION.md) · [테스트](docs/TESTING.md) · [문제 해결](docs/TROUBLESHOOTING.md) · [외부 구성요소](THIRD_PARTY_NOTICES.md)

버전 2.2.0, 스토어 출시 준비 / 베타. 예시 사진은 AI 생성 이미지입니다. 프로젝트 코드는 공개만으로 추가 오픈소스 이용허락이 부여되지 않으며, 외부 라이브러리와 모델에는 각각의 라이선스가 적용됩니다.
