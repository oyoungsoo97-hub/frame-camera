# FRAME 필름 연구와 색 처리

카메라 미리보기 및 갤러리에서 원본과 15가지 색을 선택한다. 색의 이름은 FRAME의 프리셋 이름이다. 아래 표에서 **제조사 설명**과 **FRAME에서 정한 수치**를 구분했다. 프로젝트는 필름 제조사와 무관하다.

## 자료를 읽은 방법

필름의 특성 곡선은 대개 로그 노광량에 대한 현상 후 농도다. 스마트폰 화면에서 계산하는 sRGB 픽셀과 단위가 다르다. 네거티브는 인화지·스캔·현상·반전, 슬라이드는 투과광, 흑백은 현상 조건에 따라서도 달라진다. [Kodak 컬러 네거티브 제품 비교](https://business.kodakmoments.com/sites/default/files/files/products/KODAK_PROFESSIONAL_Color_Negative_Film_Brochure_English_2017.pdf)와 [Fujifilm 데이터시트 모음](https://www.fujifilm.com/sg/en/consumer/support/films/negative-and-reversal)으로 제품 간 성향을 확인한 뒤, 톤 분리·색 강도·그림자와 밝은 영역의 색 방향을 독립적으로 설계했다. 표준 조명에서 실제 필름과 ColorChecker를 대조한 실측 자료는 없다. 아래 감도 숫자는 필름 이름의 일부다. 카메라의 ISO나 노출 범위를 바꾸지 않는다.

| 앱 이름 | 필름별 1차 자료와 관찰 | FRAME 구현 의도 | 대비 지수 / 채도 배수 |
|---|---|---|---|
| Portrait 160 | [Portra 160](https://www.kodakprofessional.com/sites/default/files/2025-07/e4051.pdf) · 자연스러운 피부와 부드러운 재현 | 주황 계열을 보호하고 중간 명암을 완만하게 | 0.94 / 0.92 |
| Portrait 400 | [Portra 400](https://www.kodakprofessional.com/sites/default/files/2025-07/e4050.pdf) · 다양한 조명에서 피부색과 색 균형 | 따뜻한 밝은 영역과 절제한 차가운 그림자 | 0.98 / 0.98 |
| Portrait 800 | [Portra 800](https://kodakprofessional.com/sites/default/files/wysiwyg/pro/resources/e4040_portra_800.pdf) · 까다로운 빛에서 피부와 색 재현 | 400보다 깊은 명암과 적색 소폭 증가 | 1.07 / 1.07 |
| Vivid 100 | [Ektar 100](https://kodakprofessional.com/sites/default/files/2025-07/e4046.pdf) · 높은 채도, 미립자 | 녹색과 청색을 추가로 강조하고 피부색 과포화를 억제 | 1.13 / 1.22 |
| Golden 200 | [Gold 200](https://www.kodak.com/en/still-film/product/consumer/gold-200-film/) · 주광용, 넓은 노출 관용도 | 따뜻한 주광과 금빛 하이라이트 | 1.04 / 1.10 |
| Everyday 400 | [UltraMax 400](https://www.kodak.com/en/still-film/product/consumer/ultramax-400-film/) · 다양한 환경에서 쓰는 주광용 컬러 네거티브 | 또렷한 대비와 푸른색 강조 | 1.12 / 1.16 |
| Chrome 100 | [Ektachrome E100](https://www.kodak.com/en/still-film/product/professional/ektachrome-e100-film/) · 중립적인 회색과 슬라이드의 색 분리 | 중성 채널 이득을 1에 가깝게 유지 | 1.13 / 1.09 |
| Cinema 500T | [VISION3 500T](https://www.kodak.com/content/products-brochures/Film/VISION3_5219_7219_Technical-data.pdf) · 텅스텐 기준과 밝은 부분의 관용도 | 차가운 그림자와 밝은 끝을 누른 곡선 | 0.94 / 0.94 |
| Pastel 400H | [PRO 400H](https://asset.fujifilm.com/www/sg/files/2020-06/69d42731a2b3b07ebf68191f791c2bca/films_pro-400h_datasheet_01.pdf) · 부드러운 계조와 중성색 재현 | 낮은 대비와 녹색 주변 최대 −4° 색상 이동 | 0.92 / 0.90 |
| Vivid 50 | [Velvia 50](https://asset.fujifilm.com/www/sg/files/2020-06/0658ca00168258280c0cb6afe5df8754/films_velvia-50_datasheet_01.pdf) · 강렬한 풍경 색 | 가장 높은 대비·채도, 풍경 위주 | 1.23 / 1.30 |
| Natural 100F | [Provia 100F](https://asset.fujifilm.com/www/sg/files/2020-06/900400ca1f8b7a728587153f75ba792f/films_provia-100f_datasheet_01.pdf) · 파스텔부터 원색까지 계조 | 중성에 가까운 색 균형과 적당한 대비 | 1.09 / 1.06 |
| Night 800T | [CineStill 800T](https://cinestill.film/collections/135/products/800tungsten-c41-36exp-35mm-high-speed-color-negative-135) · 텅스텐 조명 환경 | 푸른 주변광과 따뜻한 광원 색을 분리. 번짐 효과 생략 | 1.06 / 1.08 |
| Silver HP5 | [Ilford HP5 Plus](https://www.ilfordphoto.com/hp5-plus-sheet-film?___from_store=ilford_uk&___store=ilford_brochure) · 중간 대비, 폭넓은 활용 | 그림자를 열고 선형 RGB를 25/60/15로 혼합 | 1.02 / 흑백 |
| Silver Delta | [Delta 100](https://www.ilfordphoto.com/amfile/file/download/file/3/product/681/) · 섬세한 입자와 디테일 | 선형 RGB 휘도 21.26/71.52/7.22와 분명한 계조 | 1.10 / 흑백 |
| Silver Acros | [Neopan Acros II](https://asset.fujifilm.com/www/sg/files/2020-11/baff344faf436907010b257386563793/films_neopan100acros2_135_01_0.pdf) · 정색성에 가까운 오르토팬 특성과 질감 | RGB 23/67/10과 깊은 중간 명암 | 1.15 / 흑백 |

## 픽셀 처리

1. 캔버스로 읽은 sRGB를 선형 RGB로 디코딩하고 채널별 이득을 적용한다. [W3C 색공간 변환 참고 자료](https://www.w3.org/TR/css-color-4/#color-conversion-code)를 참고했다.
2. OKLab의 밝기 L에 `black + (1 − black − white) / (1 + exp(−contrast × log(L / (1 − L))))`을 적용한다. 경계는 별도로 처리한다. 색상각을 기준으로 녹색과 청색의 채도, 녹색 회전, 주황 영역 보호를 연속 가중한다. 얼굴 위치나 인종으로 색을 정하지 않는다.
3. 어두운 쪽은 `4L(1−L)²`, 밝은 쪽은 `4L²(1−L)` 가중치로 a,b에 작은 색 차를 준다. 흑백은 선형 RGB를 혼합한 뒤 명도 곡선만 쓴다.
4. 선형 RGB로 되돌린 값이 표시 영역을 벗어나면 같은 목표 L의 중립점 방향으로 채도를 줄인다. 원본과 변환값은 선형 공간에서 강도에 따라 혼합하고 sRGB로 한 번 인코딩한다. 알파 바이트는 색 변환에서 바꾸지 않는다.
5. 저장은 행 128개씩 Worker에서 직접 계산한다. 실패 시 원본 행을 다시 읽어 메인 스레드에서 이어간다. 미리보기는 이 수식으로 생성한 33³ 부동소수점 LUT를 8개 꼭짓점으로 보간한다. WebGL2가 없으면 미리보기 해상도와 빈도를 낮춘다. 최종 파일의 계산은 동일하다. 공간 블러·그레인·반투명 채색을 쓰지 않는다.
6. 추천은 현재 사진의 작은 사본에서 어두운 픽셀, 밝은 픽셀, 녹색·따뜻한 색 비중과 인물 검출 여부를 본다. ISO·조도 센서 측정이나 생성형 모델의 판단은 하지 않는다.

## 검증과 한계

`tests/studio.test.mjs`는 15개 프로필 × 3,375개 RGB 표본 × 3채널을 비교한다. 채널별 시작값은 1, 3, 5이며 간격은 17이다. 밝은 청록색 등에서 보간하기 전에 색역을 압축하던 초기 방식의 최대 오차는 51.55였다. 압축을 보간 뒤에 수행하도록 바꿔 평균 절대 오차 0.0653, 최대 2.906을 얻었다. 단위는 0~255 sRGB 코드값이다. 이는 CPU 보간과 직접 수식의 표본 비교다. 화면 디스플레이, GPU, 제조사 필름과의 색차는 측정하지 않았다.

카메라는 브라우저가 전달한 영상에 선택한 화면 비율·줌·전면 반전을 적용한 **필름 전 프레임**을 PNG로 저장한다. 가져온 사진은 저장할 때 선택한 원본 파일과 구도 정보를 보관한다. 결과 PNG는 선택한 영역의 해상도를 유지한다. 파일에 센서 RAW, 이미 소실된 밝은 영역, HDR 또는 넓은 색역을 복구하지 못한다. 8비트 sRGB에서 반올림과 색역 축소가 발생할 수 있다. 필름 강도 0과 원본 선택은 색 변환을 건너뛴다.

갤러리는 기기 안의 앱 저장소다. 사진 앱으로 자동 전송하지 않는다. **두 장 내보내기**는 시스템 공유가 가능하면 두 파일을 함께 보내고, 일반 브라우저에서는 ZIP을 제공한다. 원본은 위치 등 메타데이터를 포함할 수 있다. 앱에서 한 쌍을 삭제하면 두 파일 모두 삭제된다. 인화한 합성본은 독립 항목이다. PNG·연사·고해상도 입력은 메모리와 공간을 많이 쓴다. 브라우저 한도를 넘으면 실패할 수 있으므로 중요한 사진은 외부로 내보낸다.
