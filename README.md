# Dart-Scorer

Punktezähler für Steeldarts, der komplett im Browser am Handy läuft. 301 und 501, Single oder Double Out, 1 bis 4 Spieler, Legs und Sets.

Stand: Schritt 1 von 3 (manuelle Eingabe). Es folgen Kamera mit Kalibrierung und die automatische Erkennung.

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

Die Adresse nutzt HTTPS. Das braucht Safari ab Schritt 2 für die Kamera.

## Bedienung

- **Double** oder **Triple** gilt für den nächsten Wurf. 0 ist ein Fehlwurf.
- Der Knopf unten rechts bedeutet „Pfeile gezogen“. Fehlende Pfeile zählen als 0. Nach drei Pfeilen kannst du auch gleich den ersten Wurf des nächsten Spielers eintippen.
- Einen Wurf antippen, um ihn zu ändern oder zu löschen. Ältere Würfe stehen im **Verlauf**.
- **Undo** nimmt die letzte Aktion zurück, auch eine Änderung oder „Weiter“.

## Daten

Spielstand und Statistik liegen nur auf dem Handy (localStorage). Testfotos gehören in den Ordner `testfotos/`, den Git ignoriert.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/spiel.js` | Regeln, Undo, Änderungen, Statistik |
| `js/checkout.js` | Checkout-Vorschläge |
| `js/scheibe.js` | Maße und Zeichnung der Scheibe |
| `js/ansage.js` | Sprachansage |
| `js/speicher.js` | Speichern am Gerät |
| `js/app.js` | Oberfläche |
| `sw.js` | Offline-Betrieb |
