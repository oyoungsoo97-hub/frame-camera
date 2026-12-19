from pathlib import Path
import json,html
root=Path(__file__).resolve().parent.parent
store=root/'store';(store/'metadata').mkdir(parents=True,exist_ok=True)
common={'developer':'Youngsoo Oh','version':'2.2.0','bundle_id':'io.github.oyoungsoo97hub.framecamera','business_model':'paid_download','base_price_eur':2.99,'ads':False,'in_app_purchases':False,'subscriptions':False,'support_url':'https://oyoungsoo97-hub.github.io/frame-camera/support.html','privacy_url':'https://oyoungsoo97-hub.github.io/frame-camera/privacy.html','support_email':None,'release_status':'preparation_only','store_accounts_created':False,'availability_regions':None}
if (store/'release-config.json').exists():common.update(json.loads((store/'release-config.json').read_text()))
(store/'release-config.json').write_text(json.dumps(common,ensure_ascii=False,indent=2)+'\n')
rows={
'de-DE':{'name':'FRAME – Kamera-Coach','subtitle':'Dein Foto. Dein bester Winkel.','short_description':'Live-Hilfe für Position, Bildausschnitt und Pose – direkt in deiner Kamera.','keywords':'kamera,foto,pose,porträt,komposition,reise,selbstauslöser','promotional_text':'Finde deinen Bildausschnitt, probiere eine Pose und folge der Live-Anleitung. Einmal kaufen, ohne Werbung und ohne In-App-Käufe.','description':'''Eine kleine Bewegung kann ein Foto verändern. FRAME hilft dir beim Ausrichten einer Person – mit einer Zielkontur, sichtbaren Richtungshinweisen und passenden Posen.

DEIN LIVE-COACH
Sieh direkt im Kamerabild, wer sich nach links, rechts, näher oder weiter weg bewegen soll. Wähle Reise, Café, Ganzkörper oder eine Sitzpose.

BEWEGUNG IN CM UND M
Gib Körpergröße und Kameraabstand ein. FRAME schätzt daraus die nötige Bewegung. Die Angaben sind keine Tiefensensor-Messungen; Haltung, Zoom und Kalibrierung beeinflussen die Genauigkeit.

MEHR AUSWAHL BEIM FOTOGRAFIEREN
Beste aus 3 speichert drei Bilder und markiert einen Vorschlag anhand von geschätztem Augenstatus, Schärfe und Bewegung. Vergleiche selbst und behalte deinen Favoriten. Timer, Raster und automatische Aufnahme unterstützen dich.

DEINE FOTOS AUF DEINEM GERÄT
Die Bildanalyse läuft lokal. FRAME lädt deine Kamerabilder nicht zu einem KI-Dienst hoch. Fotos bleiben in der lokalen Galerie, bis du sie löschst oder exportierst. Wichtige Fotos solltest du zusätzlich speichern.

DEUTSCH, ENGLISH, 한국어
Wechsle Sprache jederzeit in den Optionen. Sprachansagen hängen von den auf deinem Gerät verfügbaren Stimmen ab.

Einmaliger Kauf. Keine Werbung, keine In-App-Käufe und kein Abonnement. Für eine Person pro Aufnahme. Erkennung und Vorschläge hängen von Licht, Sichtbarkeit und Gerätegeschwindigkeit ab. Die App bewertet weder Schönheit noch Identität.'''},
'en-US':{'name':'FRAME – Camera Coach','subtitle':'Live framing and pose guidance','short_description':'Find your framing, position and pose with guidance directly in your camera.','keywords':'camera,photo,pose,portrait,composition,travel,selftimer','promotional_text':'Find your framing, choose a pose and follow live guidance. One purchase, with no ads, in-app purchases or subscriptions.','description':'''A small move can change a photo. FRAME helps you position one person with an outline, on-screen directions and pose suggestions.

YOUR LIVE COACH
See who should move left, right, closer or farther away. Choose travel, café, full-body or seated poses.

GUIDANCE IN CM AND M
Enter the person's height and camera distance for estimated movement. This is calibrated image geometry, not a depth-sensor measurement. Posture, zoom and your inputs affect accuracy.

MORE CHOICE WHEN YOU SHOOT
Best of 3 saves three frames and highlights a suggestion using estimated eye state, sharpness and movement. Compare the images yourself and keep your favorite. A timer, grid and automatic capture help you frame the moment.

PHOTOS ON YOUR DEVICE
Image analysis runs locally. FRAME does not send camera frames to an AI service. Photos stay in your local gallery until you delete or export them. Save important photos separately.

DEUTSCH, ENGLISH, 한국어
Change language in Options. Spoken guidance depends on the voices installed on your device.

One-time purchase. No ads, in-app purchases or subscriptions. Designed for one person per shot. Detection and suggestions depend on lighting, visibility and device performance. FRAME does not rate beauty or identify people.'''},
'ko-KR':{'name':'FRAME – 나만의 촬영 코치','subtitle':'구도와 포즈를 실시간으로 안내해요','short_description':'카메라 화면에서 위치·구도·포즈를 바로 안내받으세요.','keywords':'카메라,사진,포즈,인물,구도,여행,타이머','promotional_text':'원하는 구도와 포즈를 고르고 실시간 안내를 따라보세요. 한 번 구매하면 광고·인앱 결제·구독 없이 사용할 수 있어요.','description':'''작은 움직임으로 사진이 달라집니다. FRAME은 한 사람의 위치와 포즈를 목표 윤곽선과 화면 속 방향 안내로 도와줍니다.

나만의 실시간 코치
사람이나 카메라가 왼쪽·오른쪽·앞·뒤로 어떻게 움직여야 하는지 확인하세요. 여행, 카페, 전신, 앉은 자세 중에서 선택할 수 있어요.

CM와 M로 이동 안내
키와 카메라 거리를 입력하면 필요한 이동량을 추정합니다. 깊이 센서의 측정값이 아니며, 자세·줌·입력값에 따라 정확도가 달라져요.

3장 중 마음에 드는 사진을 선택
연속 3장을 저장하고 눈 상태·선명도·움직임 추정값으로 베스트 후보를 표시합니다. 직접 비교해 가장 마음에 드는 사진을 고르세요. 타이머, 격자, 자동 촬영도 지원합니다.

사진은 내 기기에
이미지 분석은 기기에서 실행합니다. 카메라 영상을 외부 AI 서비스에 업로드하지 않습니다. 사진은 삭제하거나 내보낼 때까지 기기 내 갤러리에 보관되며, 중요한 사진은 별도로 저장해 주세요.

한국어·영어·독일어
설정에서 언제든 언어를 바꿀 수 있습니다. 음성 안내는 기기에 설치된 음성에 따라 제공됩니다.

한 번 구매. 광고, 인앱 결제, 구독 없음. 한 번에 한 사람의 촬영을 돕습니다. 조명·가림·기기 성능에 따라 인식과 안내가 달라질 수 있으며 외모를 평가하거나 사람을 식별하지 않습니다.'''}
}
for locale,row in rows.items():
 row.update({'apple_category':'PHOTO_AND_VIDEO','google_category':'PHOTOGRAPHY','copyright':'2026 Youngsoo Oh'})
 assert len(row['name'])<=30 and len(row['subtitle'])<=30 and len(row['short_description'])<=80 and len(row['promotional_text'])<=170 and len(row['description'])<=4000 and len(row['keywords'])<=100
 (store/'metadata'/f'{locale}.json').write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n')
# The reviewed multilingual pages are maintained directly in dist/.
# Rebuilding store metadata must not replace the live privacy controls.
for name in ('privacy', 'support', 'terms'):
 source=(root/'dist'/f'{name}.html').read_text(encoding='utf-8')
 if common.get('support_email') and 'mailto:'+common['support_email'] not in source:
  raise SystemExit(f'Update the public address in {name}.html before release.')
print('Prepared localized store metadata. Public pages preserved.')
