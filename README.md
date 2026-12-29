# Dart-Scorer

Punktezähler für Steeldarts, der komplett im Browser am Handy läuft. 301 und 501, Single oder Double Out, 1 bis 4 Spieler, Legs und Sets.

Die Kamera zählt auf Wunsch mit: Sie vergleicht das Bild vor und nach jedem Wurf. Die Erkennung läuft komplett auf dem Handy und ist selbst geschrieben, ohne OpenCV.js.

## Am PC testen

```
npm start
```

Dann http://localhost:4173 öffnen. `npm test` prüft die Spielregeln. Es müssen keine Pakete installiert werden.

## Aufs iPhone bringen (GitHub Pages)

1. Auf GitHub ein leeres, öffentliches Repository `dart-scorer` anlegen und den Code auf den Branch `main` hochladen.
2. Im Repository unter **Settings → Pages** bei **Source** „Deploy from a branch“ wählen, dann Branch `main` und Ordner `/ (root)`, und speichern.
3. Kurz warten, bis dort die Adresse steht: `https://NAME.github.io/dart-scorer/`
4. Adresse am iPhone in **Safari** öffnen, **Teilen → Zum Home-Bildschirm**.

Die Adresse nutzt HTTPS. Das braucht Safari für die Kamera.

## Bedienung

- **Double** oder **Triple** gilt für den nächsten Wurf. 0 ist ein Fehlwurf.
- Der Knopf unten rechts bedeutet „Pfeile gezogen“. Fehlende Pfeile zählen als 0. Nach drei Pfeilen kannst du auch gleich den ersten Wurf des nächsten Spielers eintippen.
- Einen Wurf antippen, um ihn zu ändern oder zu löschen. Ältere Würfe stehen im **Verlauf**.
- **Undo** nimmt die letzte Aktion zurück, auch eine Änderung oder „Weiter“.

## Kamera kalibrieren

1. Handy fest aufstellen, seitlich etwa 30–45°, ganze Scheibe im Bild. Startseite → **Kamera einrichten** → **Bild aufnehmen**.
2. Vier Drahtkreuzungen am Außenrand des Doppelrings antippen: 20/1, 6/10, 3/19, 11/14. Ungefähr genügt, danach richtet sich das Raster an den Farben der Ringe aus und misst auch die Ringbreite.
3. Raster und Zahlen prüfen, **Speichern**, dann Felder zum Test antippen.

Die Kalibrierung bleibt gespeichert. Beim Start sucht die App die Scheibe im Bild und legt das Raster neu darauf, auch wenn Handy oder Zoom sich etwas verändert haben. Nur wenn das nicht klappt, neu kalibrieren. Im Spiel zeigt ein Tippen auf die Statuszeile das Kamerabild mit Raster.

## Kamera zählt mit

1. Nach dem Kalibrieren auf der Startseite **Kamera zählt mit** einschalten und mit **leerer Scheibe** starten.
2. Warten, bis oben „Bereit für Pfeil 1“ steht, dann werfen. Gelb gestrichelte Würfe sind unsicher, bitte prüfen.
3. Pfeile ziehen. Ist die Scheibe wieder leer, ist der nächste Spieler dran.

Würfe neben die Scheibe sieht die Kamera nicht, sie zählen beim Ziehen als 0. Treffen alle drei Pfeile die Scheibe nicht, auf **Weiter** tippen. Stimmt etwas nicht mehr: Menü → **Scheibe ist leer, neu erfassen**.

## Testfotos

Zu jedem Wurf speichert die App das Bild davor und danach mit dem richtigen Feld (höchstens 150, abschaltbar). **Testfotos → Als Datei vorbereiten** macht daraus ein ZIP. Am PC wertet http://localhost:4173/werkzeug/auswertung.html es mit der aktuellen Erkennung neu aus.

## Daten

Spielstand und Statistik liegen nur auf dem Handy (localStorage). Testfotos gehören in den Ordner `testfotos/`, den Git ignoriert.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/spiel.js` | Regeln, Undo, Änderungen, Statistik |
| `js/checkout.js` | Checkout-Vorschläge |
| `js/scheibe.js` | Maße und Zeichnung der Scheibe |
| `js/geometrie.js` | Entzerrung, Feld aus Bildpunkt, automatisches Ausrichten |
| `js/kamera.js` | Kameraseite und Kalibrierung |
| `js/strom.js` | Kamerastrom |
| `js/erkennung.js` | Bildvergleich, Pfeilspitze finden |
| `js/waechter.js` | Ablauf: Wurf, Hand im Bild, Pfeile gezogen |
| `js/auto.js` | Verbindet Kamera, Wächter und Spiel |
| `js/fotos.js`, `js/zip.js` | Testfotos speichern und exportieren |
| `js/ansage.js` | Sprachansage |
| `js/speicher.js` | Speichern am Gerät |
| `js/app.js` | Oberfläche |
| `sw.js` | Offline-Betrieb |
