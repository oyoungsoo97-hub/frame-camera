# FRAME Camera

**Web v34 · Du wählst den Bildausschnitt. Jemand anderes macht das Foto.**

Öffne **Übergabe**, wähle deinen Platz und tippe auf **Ausschnitt fixieren**. Wer fotografiert, gleicht den Hintergrund ab, prüft deine Position und löst aus. Bei einem möglichen Blinzeln kannst du ein anderes Serienbild ansehen und deine Auswahl behalten. [Anleitung und Tests auf Koreanisch](docs/FRAME-v34.ko.md)

**Web v33 · Ruhigere Kameraführung**
Die feinen Ecken zeigen das Hauptmotiv. Folge jeweils einer Richtungsangabe. Vier kurze Striche am Kreis zeigen, dass die Position passt. Prüfe noch die Bildränder. Das Häkchen bestätigt den Bildaufbau. [Funktionsweise und Tests auf Koreanisch](docs/FRAME-v33.ko.md)

**Web v32 · Dein Bild aus der Serie**
Vergleiche nach der Aufnahme alle drei Bilder. FRAME erklärt seinen Vorschlag. Tippe auf ein anderes Foto und dann auf **Als Titelbild wählen**. Mit **Meine Wahl aufheben** stellst du den Vorschlag wieder her. [Details und Tests auf Koreanisch](docs/FRAME-v32.ko.md)

**Web v31** gleicht Schwankungen beim Gehen für jede Richtung einzeln aus. Bei wenig Licht kann FRAME ein nahes Gesicht auf einer aufgehellten Analysekopie erkennen. Das Original bleibt unverändert. Achte auf den Lichthinweis, auch wenn der Punkt im Kreis liegt. [Testverfahren und Grenzen](scripts/qa/virtual-framing/LIVE.md#follow-the-visible-guide)

**[Web v34 · Live-Auto-Guide](https://oyoungsoo97-hub.github.io/frame-camera/?v=34)** · [QR-Code fürs iPhone](docs/FRAME-v34-QR.png) · [oyoungsoo97@gmail.com](mailto:oyoungsoo97@gmail.com)

[Deutsch](README.md) · [English](README.en.md) · [한국어](README.ko.md)

**Gib dein Handy weiter.** Der Auto-Guide zeigt, wohin du schwenkst und wann du auslöst. Folge jeweils einem Hinweis und bringe den blauen Punkt in den weißen Kreis.

FRAME wählt das Motiv automatisch aus. Bei Landschaften folgt die Kamera Bereichen mit auffälligen Farben, Kontrasten und Strukturen. Bei einer einzelnen Person in der Ferne kann FRAME schon den Bildausschnitt empfehlen, bevor sich die Haltung beurteilen lässt. Tippe auf das gewünschte Motiv, um die Auswahl zu ändern.

**[FRAME Web v34 öffnen](https://oyoungsoo97-hub.github.io/frame-camera/?v=34)** · Native Testversion 2.2.0 (20200)

**Landschaft aufnehmen** · Bring den blauen Punkt in den weißen Kreis in der Bildmitte. Der Bildausschnitt bleibt während des Schwenks auf dasselbe Motiv ausgerichtet. Sobald das Häkchen erscheint, kannst du den vorgeschlagenen Zoom übernehmen. Tippe auf ein anderes Motiv, um neu zu beginnen.

Die Kamera prüft Licht und Bildaufbau ab dem ersten verfügbaren Bild. Sobald eine Person sichtbar ist, stehen Haltung und Position im Vordergrund. Bei Landschaften kannst du den vorgeschlagenen Ausschnitt vergleichen und mit **Zoom anwenden** übernehmen. [Anleitung und Tests auf Koreanisch](docs/SCENE-GUIDE-v21.ko.md)

Tippe über dem Auslöser auf **Auto-Guide**. Wähle, wer sich seitlich bewegt, richte cm-Angaben ein oder aktiviere Sprachhinweise und automatisches Auslösen. Der Guide lässt Platz für sitzende Personen und ausgestreckte Arme. Bei Nahporträts löst du selbst aus. [Konzept und Tests auf Koreanisch](docs/reports/AUTO-GUIDE-V19.ko.md)

Augenerkennung und Posenerkennung laufen getrennt. Zoom, Bildformat und Film lassen sich schon vor der Kamerafreigabe wählen. Sobald die Vorschau läuft, kannst du auslösen. [Messwerte zum Start](docs/reports/launch-v17.json)

[Änderungen](docs/RELEASE-v2.2.0.md) · [Prüfprotokolle](docs/reports/v16/) · [Store-Vorbereitung](store/README.md)

<p align="center">
  <img src="docs/reports/v18/01-pan-small.png" width="31%" alt="Schwenkrichtung">
  <img src="docs/reports/v18/02-ready-small.png" width="31%" alt="Bereit zur Aufnahme">
  <img src="docs/reports/v18/03-captured-small.png" width="31%" alt="Ergebnis">
</p>

*Schwenkrichtung, Aufnahmebereitschaft und Ergebnis mit einer simulierten Kamera. Gerätetests und Signierung stehen noch aus.*

## Ein Porträt mit Anleitung aufnehmen

1. Wähle **Einstellungen → Coach → Porträt mit Anleitung**. FRAME zeigt die Ganzkörperkontur und die Zielpose mit einer Hand neben dem Ohr. Körpererkennung und Posenempfehlung sind getrennt steuerbar.
2. Sobald Kopf und Füße sichtbar sind, gib die Körpergröße ein. Sie dient zur Schätzung seitlicher Schritte. Mit dem aktuellen Kameraabstand kann FRAME auch die Bewegung nach vorne oder hinten schätzen. Fehlen verlässliche Angaben, folge den Pfeilen.
3. Die Richtung der Person bezieht sich auf das Kamerabild. Bei einem Kamerahinweis bewegt sich die fotografierende Person. Wenn der Bildausschnitt stimmt, achte auf die Hinweise zu Handgelenk und Ellenbogen.
4. Aktiviere bei Bedarf unter **Einstellungen → Kamera** die automatische Aufnahme. Die Haltedauer beträgt standardmäßig 2 Sekunden, optional 0,8 Sekunden. Der Ring um den Auslöser zeigt den Fortschritt. „Beste aus 3“ prüft zusätzlich offene Augen und Bildruhe.

## Änderungen in v16

| Funktion | Verhalten |
|---|---|
| Serienaufnahme | Jedes Foto wird vor der nächsten Aufnahme gespeichert. Schlägt die Filmbearbeitung fehl, bleibt die gespeicherte Fassung erhalten. Bei einem Hinweis zur temporären Speicherung sofort exportieren. |
| Originale | Vergleiche 15 Filmlooks mit dem Original. Auch bei PNG-Importen ohne Filter erhalten Ausschnitt und Original eigene Dateinamen. |
| Höhere Auflösung | Bei manuellen Einzelaufnahmen verwendet FRAME ein größeres Foto, sofern das Gerät es unterstützt. Andernfalls bleibt das Videobild vom Auslösezeitpunkt erhalten. Die Ansicht zeigt die Pixelmaße und den digitalen Zoom. |
| Galerie | Pro Seite werden 24 Vorschaubilder angezeigt. Die volle Auflösung wird bei Bedarf geladen. |
| Übergabe und Story | Lege den Hintergrund vor der Übergabe fest oder kombiniere drei Aufnahmen zu einem Bild im Format 9:16. |

> **Vor dem Update** wichtige Fotos exportieren. v16 aktualisiert die lokale Galerie auf Datenbankschema 2. Die ältere v15 kann diese Datenbank nicht öffnen. Verschiedene Webadressen und native Apps besitzen getrennte Galerien.

## Prüfstand

Für v16 wurden 138 Logiktests und je 71 Szenarien in Chromium und WebKit lokal erfolgreich ausgeführt. Für beide Plattformprojekte wurden die Prüfsummen von 60 Webdateien bestätigt. Echte Kameras, Teilen, Wärmeentwicklung und signierte Pakete sind noch zu prüfen.

[Kameravergleich](docs/CAMERA-LANDSCAPE.ko.md) · [Filmrecherche](docs/FILM-RESEARCH.ko.md) · [Verlauf](CHANGELOG.md) · [Bestehende Web-App](https://oyoungsoo97-hub.github.io/frame-camera/) · [Frühere Pakete für 2.1](https://github.com/oyoungsoo97-hub/frame-camera/releases/tag/qa-evidence-44545407442)

Web v34 behält das Galerieformat von v16. Bereits heruntergeladene App-Pakete bleiben unverändert.

## Was enthalten ist

| Format | Projekt / Ausgabe | Verwendung |
|---|---|---|
| HTML / PWA | `dist/index.html` mit allen lokalen Ressourcen | Statisches HTTPS-Hosting, iPhone Safari, Android Chrome |
| Apple iOS | `ios/App/App.xcodeproj` | Xcode-Projekt, iOS 15.4+, Signierung im eigenen Apple-Team |
| iOS-Simulator | GitHub-Actions-Artefakt `FRAME-iOS-Simulator` | `.app.zip` für Xcode Simulator, nicht für ein echtes iPhone |
| Android | `android/` | Android-Studio-/Gradle-Projekt, Android 7 / API 24+ |
| Android-Testdatei | GitHub-Actions-Artefakt `FRAME-Android-debug` | Debug-APK nach erfolgreichem Build |

Der erfolgreiche Status eines Builds ist in GitHub Actions sichtbar. Eine vorhandene Workflow-Datei allein belegt keinen erfolgreichen Build. Store-Veröffentlichungen, ein signiertes iOS-IPA und ein signiertes Android-Release-AAB sind nicht automatisch eingerichtet.

## Lokal entwickeln

Zum Bauen brauchst du Node.js ab 22.12 und npm. Der einfache lokale Webserver verwendet Python 3.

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
