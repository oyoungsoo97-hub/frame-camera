**[FRAME v15](https://oyoungsoo97-hub.github.io/frame-camera/?v=15)** · FRAME startet die Kamera in der Gerätesprache. Der Auslöser nimmt das Bild auch beim Einlesen der Galerie sofort auf. Über Einstellungen → App → Sprache → Automatisch folgst du wieder der Gerätesprache. [QA](docs/reports/CAMERA-V15-QA.md)

**FRAME Studio v14** · Übergabe fixiert Hintergrund und Position. Story führt durch drei Aufnahmen für eine 9:16-Collage. Die drei Kreise öffnen 15 Filmlooks. In der Galerie kannst du das Original vergleichen, beide Dateien exportieren oder eine Aufnahme nachstellen. Importierte Originale können Standortdaten enthalten.

[FRAME Studio](https://oyoungsoo97-hub.github.io/frame-camera/?v=15) · [41 Apps · KO](docs/CAMERA-LANDSCAPE.ko.md) · [15 Films · KO](docs/FILM-RESEARCH.ko.md) · [QA](docs/reports/CAMERA-V14-QA.md)

> **Update v13:** Ruhigere Hinweise, kontextuelle cm-Einrichtung, Posen nach Stimmung und Sichtbarkeit, größere lesbare Texte und Tastaturbedienung. Chromium/WebKit-Prüfungen sind vor der Web-Veröffentlichung erforderlich. [UI-Kriterien](docs/UI-QUALITY.ko.md) · [Prüfbericht](docs/reports/CAMERA-V13-QA.md). Virtuelle Tests sind keine Messungen an einem physischen iPhone.

[Store-Vorbereitung 2.1: Unterlagen und geprüfte native Pakete](https://github.com/oyoungsoo97-hub/frame-camera/releases/tag/qa-evidence-44545407442)

> **Update v12:** Direkt über dem Auslöser stehen 0,5× · 1× · 2× · 4×. Unterstützter Kamerazoom wird bevorzugt; nötigenfalls wird 2×/4× als Digitalzoom auf Vorschau, Körperkoordinaten und Foto angewandt. 0,5× bleibt ohne passende Kamerafunktion deaktiviert. Körper-Tracking und Posen-Coach bleiben getrennt. [Prüfung](docs/reports/CAMERA-V12-QA.md). Die Sprache folgt standardmäßig dem Gerät (DE/EN/KO; sonst Englisch).

> **Kamera-Design v10:** FRAME öffnet direkt die Kamera. Ein Hinweis führt durch die Aufnahme; weitere Funktionen liegen unter Kamera / Coach / App. Bildformat 3:4, 9:16, 1:1 oder Voll, mit identischem Vorschau- und Fotoausschnitt. [Design-Recherche (Koreanisch)](docs/DESIGN-RESEARCH.ko.md) · [Technische Recherche](docs/RESEARCH-CAMERA-FIRST.ko.md) · [Prüfung](docs/TESTING.md). Vorhandene 2.1-Release-Pakete und QA-Berichte dokumentieren ältere Builds.

# FRAME — Kamera-Coach

**[Deutsch](README.md) · [English](README.en.md) · [한국어](README.ko.md)**

FRAME hilft einer Person, Position, Bildausschnitt und Pose beim Fotografieren anzupassen. Die Analyse läuft auf dem Gerät. Die Oberfläche und die Sprachanleitung unterstützen **Deutsch, Englisch und Koreanisch**.

- [Web-App](https://oyoungsoo97-hub.github.io/frame-camera/)
- [Native Builds und Downloads](https://github.com/oyoungsoo97-hub/frame-camera/releases/tag/qa-evidence-44545407442)
- [Vollständige Bau- und Release-Anleitung](docs/BUILD-AND-RELEASE.md)

> Version 2.1.0 in Store-Vorbereitung / Beta. [Teststatus und offene Freigabeschritte](store/README.md). Die veröffentlichten v2.0.0-Dateien bleiben historische Builds. Web, iOS und Android teilen dieselbe Kameralogik. iOS und Android sind echte native Capacitor-Projekte mit lokal gebündelter Web-Oberfläche. Es wird keine entfernte Website in der App geladen. Ein iOS-Simulator-Build ist keine auf einem iPhone installierbare IPA; für das iPhone ist Apple-Signierung erforderlich.

## Vorschau

| Deutsch | English | 한국어 |
|---|---|---|
| ![Deutsche Demo](docs/screenshots/v13-de.png) | ![English demo](docs/screenshots/v13-en.png) | ![한국어 데모](docs/screenshots/v13-ko.png) |

Die Bilder zeigen den aktuellen Kamera-Bildschirm mit synthetischem Testvideo. Es sind keine Aufnahmen einer physischen Handykamera.

## Was enthalten ist

| Format | Projekt / Ausgabe | Verwendung |
|---|---|---|
| HTML / PWA | `dist/index.html` mit allen lokalen Ressourcen | Statisches HTTPS-Hosting, iPhone Safari, Android Chrome |
| Apple iOS | `ios/App/App.xcodeproj` | Xcode-Projekt, iOS 15.4+, Signierung im eigenen Apple-Team |
| iOS-Simulator | GitHub-Actions-Artefakt `FRAME-iOS-Simulator` | `.app.zip` für Xcode Simulator, nicht für ein echtes iPhone |
| Android | `android/` | Android-Studio-/Gradle-Projekt, Android 7 / API 24+ |
| Android-Testdatei | GitHub-Actions-Artefakt `FRAME-Android-debug` | Debug-APK nach erfolgreichem Build |

Der erfolgreiche Status eines Builds ist in GitHub Actions sichtbar. Eine vorhandene Workflow-Datei allein belegt keinen erfolgreichen Build. Store-Veröffentlichungen, ein signiertes iOS-IPA und ein signiertes Android-Release-AAB sind nicht automatisch eingerichtet.

## Funktionen

- Vollbildkamera mit Auslöser, Bildaufbau-Hilfe und Optionsblatt.
- Richtungspfeile direkt im Kamerabild; Zielkontur und Gelenke optional unter Coach.
- Kalibrierte **cm/m-Schätzwerte** für seitliche Bewegungen und Kameraabstand.
- Reise, Café, Ganzkörper und Sitzend: sieben Posen mit Hand- und Blicktipps.
- Bildaufbau-Vorschläge anhand von Helligkeit, Hintergrundkanten und möglichem Horizont.
- **Beste aus 3**: drei Fotos speichern und einen Kandidaten nach Augenstatus, Schärfe und Bildänderung markieren.
- Automatische Aufnahme nach zwei Sekunden passender Ausrichtung; mit „Beste aus 3“ zusätzlich frische Augen- und Stabilitätsprüfung.
- Vorder-/Rückkamera, Raster, 3:4-/9:16-/1:1-/Voll-Ausschnitt, 3-/5-Sekunden-Timer, Fotoimport.
- Lokale Galerie und Export. Native Apps verwenden den Teilen-Dialog des Betriebssystems.
- Automatische Sprachwahl nach Gerätesprache, manuelle Auswahl und gespeicherte Präferenz.

## Schnell ausprobieren

1. Öffne die [Web-App](https://oyoungsoo97-hub.github.io/frame-camera/) in Safari oder Chrome.
2. Wähle unter **Einstellungen → App → Sprache** Deutsch, English oder 한국어.
3. Beim Öffnen wird Kamerazugriff angefragt. Erlaube ihn oder wähle auf dem Kamerabildschirm die ausdrücklich gekennzeichnete Demo.
4. Wähle Situation und Pose, folge der Kontur und dem Pfeil.
5. Unter **cm / m einrichten** gibst du Körpergröße und aktuellen Kameraabstand ein. Kalibriere aufrecht, mit Kopf und beiden Füßen im Bild.
6. Fotografiere; die Galerie zeigt alle Kandidaten. Exportiere wichtige Fotos.

Im Web: Safari → Teilen → Zum Home-Bildschirm. Für die native iOS-App: Projekt in Xcode öffnen, eigenes Team auswählen und auf dem gekoppelten iPhone starten.

## Lokal entwickeln

Benötigt: Node.js 22+, npm; Python 3 nur für den einfachen lokalen Webserver.

```sh
npm ci
npm run build
npm test
npm run check
npm start
```

`npm start` startet den lokalen Server. Öffne nicht einfach `index.html` als Datei: JavaScript-Module, Modelle und Kamera benötigen einen Server. Kamera im Web erfordert HTTPS; `localhost` ist die Entwicklungs-Ausnahme.

### iOS

```sh
npm run build
npx cap sync ios
npm run ios
```

Xcode 26+ und macOS sind erforderlich. Unter **Signing & Capabilities** dein Team auswählen. Die Projektkennung lautet `io.github.oyoungsoo97hub.framecamera`; passe sie bei Bedarf in der Capacitor-Konfiguration und beiden nativen Projekten an. Kamera-Berechtigungstexte sind in allen drei Sprachen hinterlegt.

### Android

```sh
npm run build
npx cap sync android
npm run android
# Alternativ mit installiertem JDK 21 und Android SDK:
cd android
./gradlew assembleDebug
```

Ausgabe: `android/app/build/outputs/apk/debug/app-debug.apk`. Eine Release-Signierung mit dauerhaftem Keystore wird separat eingerichtet. Keine Schlüssel oder Zugangsdaten ins Repository hochladen.

## Grenzen und Genauigkeit

Die App unterstützt eine Person. cm/m sind Schätzungen aus deiner Kalibrierung und Bildgeometrie — keine LiDAR-/ARKit-Messungen. Person, Haltung, Kamera und Zoom müssen gleich bleiben. Sitzposen verwenden visuelle Hinweise ohne stehende Maßstabs-Kalibrierung.

Blicktipps sind Anweisungen; Blickrichtung wird nicht gemessen. Eine vermeintliche Horizontlinie kann eine Mauer sein. Augenstatus und Schärfe sind unsichere Messgrößen. Der Vorschlag bewertet weder Schönheit noch Identität. Das Web-Kamerabild ersetzt keine native ProRAW-/HDR-Foto-Pipeline.

Ein erfolgreicher Build belegt die Kompilierung, nicht die Kamerafunktion auf realer Hardware. Vor einer Store-Veröffentlichung sind Tests auf echten iPhones und Android-Geräten nötig.

## Dokumentation

- [Bedienung auf Deutsch](docs/USER-GUIDE.de.md)
- [Architecture and algorithms](docs/ARCHITECTURE.md)
- [Build, signing and deployment](docs/BUILD-AND-RELEASE.md)
- [Privacy and storage](docs/PRIVACY.md)
- [Languages and translation workflow](docs/LOCALIZATION.md)
- [Tests and device checklist](docs/TESTING.md)
- [Verification record](docs/VERIFICATION.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Changelog](CHANGELOG.md)

Projektcode erhält durch die Veröffentlichung keine zusätzliche Open-Source-Lizenz. Drittanbieter-Bibliotheken und Modelle behalten ihre jeweiligen Lizenzen. Das Demofoto ist KI-generiert und kein hochgeladenes Nutzerfoto.
