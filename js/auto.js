// Verbindet Kamera und Wächter: holt laufend Bilder und gibt Ereignisse ans Spiel weiter.
import { bauGeo, umrechnen } from './erkennung.js';
import { farbTreffer, nachfuehren, kalibriere } from './geometrie.js';
import { raster } from './kamera.js';
import { kalibrierungSpeichern } from './speicher.js';
import { Waechter } from './waechter.js';
import { kameraAn, kameraAus, kameraBild, kameraLaeuft, zoomAuf, zoomBereich, ganzesBild } from './strom.js';

const TAKT = 110; // ms zwischen zwei Bildern
const KLEIN = 6;  // Verkleinerung für die Bewegungserkennung

let kal = null, melde = () => {}, waechter = null, geo = null, masse = '', uhr = 0, an = false, voll = false;
let guete = 0;       // wie gut das Raster beim Ausrichten saß
let letzte = null;   // zuletzt erkannter Wurf, fürs Livebild
const gross = document.createElement('canvas'), klein = document.createElement('canvas');
const g = gross.getContext('2d', { willReadFrequently: true }), k = klein.getContext('2d', { willReadFrequently: true });

const status = (text, warnung = false) => melde('status', { text, warnung });

export const autoAktiv = () => an;
export const autoAufnahme = () => (geo ? { kal: { punkte: kal.punkte, radien: kal.radien }, breite: +masse.split('x')[0], hoehe: +masse.split('x')[1] } : null);

export async function autoStart(kalibrierung, rueckruf) {
  autoStopp();
  kal = kalibrierung;
  melde = rueckruf;
  an = true;
  await starteKamera();
}
async function starteKamera() {
  status('Kamera startet');
  pause = 0;
  const fehler = await kameraAn();
  if (!an) { kameraAus(); return; }
  if (fehler) { status(fehler, true); return; }
  if (zoomBereich()) await zoomAuf(kal.zoom ?? 1);
  masse = '';
  clearTimeout(uhr);
  uhr = setTimeout(takt, 600); // Zoom und Belichtung kurz einschwingen lassen
}

export function autoStopp() {
  an = false;
  clearTimeout(uhr);
  waechter = geo = null;
  masse = '';
}
export const autoNaechster = () => waechter?.naechster();
export const autoNeuStart = () => waechter?.neuStart();
/** Aufnahme im Spiel ist fertig: bis zum Ziehen keine Würfe mehr annehmen. */
export function autoVoll(wert) {
  voll = wert;
  if (!waechter || waechter.voll === wert) return;
  waechter.voll = wert;
  if (waechter.leer) waechter.bereit();
}

let pause = 0;
function takt() {
  if (!an) return;
  const beginn = performance.now(), q = kameraBild();
  try {
    if (q && vorbereiten(q)) {
      const a = geo.ausschnitt;
      k.drawImage(q.bild, a.x, a.y, a.w, a.h, 0, 0, klein.width, klein.height);
      const d = k.getImageData(0, 0, klein.width, klein.height).data, grau = new Uint8Array(klein.width * klein.height);
      for (let i = 0; i < grau.length; i++) grau[i] = (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) >> 2;
      waechter.tick(grau, () => {
        g.drawImage(q.bild, a.x, a.y, a.w, a.h, 0, 0, geo.W, geo.H);
        return g.getImageData(0, 0, geo.W, geo.H);
      });
    }
  } catch (e) {
    console.error(e);
    status(`Fehler in der Erkennung: ${e.message}`, true);
  }
  uhr = setTimeout(takt, Math.max(20, TAKT - (performance.now() - beginn)));
}

/** Legt das gespeicherte Raster auf die Scheibe im aktuellen Bild. Dauert etwa eine Sekunde. */
function ausrichten() {
  const bild = ganzesBild(), r = bild && nachfuehren(bild, kal);
  if (!r) return false;
  kal = { ...kal, ...r, ausDatei: false, format: bild.width / bild.height };
  kalibrierungSpeichern(kal);
  return true;
}

/** Mitten in der Aufnahme bewegt: neu ausrichten und die gemerkten Bilder auf die neue Lage umrechnen. */
function nachziehen(q) {
  const alt = geo, vorher = kal.punkte;
  if (!ausrichten()) return; // jemand steht davor, später noch einmal
  const weg = Math.max(...kal.punkte.map((p, i) => Math.hypot((p[0] - vorher[i][0]) * q.w, (p[1] - vorher[i][1]) * q.h)));
  if (weg < 2.5) { waechter.neuesLicht(); return; }
  geo = bauGeo(kal, q.w, q.h);
  gross.width = geo.W; gross.height = geo.H;
  klein.width = Math.round(geo.W / KLEIN); klein.height = Math.round(geo.H / KLEIN);
  waechter.umziehen(geo, (bild) => umrechnen(bild, alt, geo));
}

function vorbereiten(q) {
  const neu = `${q.w}x${q.h}`;
  if (neu === masse) return !!geo;
  geo = null;
  if (performance.now() < pause) return false;
  if (!ausrichten()) {
    status('Scheibe nicht gefunden: frei machen oder neu kalibrieren', true);
    pause = performance.now() + 2000;
    return false;
  }
  geo = bauGeo(kal, q.w, q.h);
  if (!geo) return false;
  masse = neu;
  letzte = null;
  guete = 0;
  gross.width = geo.W; gross.height = geo.H;
  klein.width = Math.round(geo.W / KLEIN); klein.height = Math.round(geo.H / KLEIN);
  k.imageSmoothingQuality = 'medium';
  waechter = new Waechter(geo, (art, daten) => {
    if (art === 'verrutscht') { nachziehen(q); return; }
    if (art === 'leer') {
      // Bei jeder leeren Scheibe prüfen, ob sich das Handy bewegt hat, und dann neu ausrichten.
      const treffer = farbTreffer(daten.bild, geo.zuBild, geo.R);
      letzte = null;
      if (!guete) guete = treffer;
      else if (treffer < guete - 0.05) { masse = ''; status('Raster wird nachgezogen'); return; }
    }
    if (art === 'wurf') letzte = daten;
    melde(art, daten);
  });
  waechter.voll = voll;
  return true;
}

document.addEventListener('visibilitychange', () => {
  if (!an) return;
  // iOS friert die Kamera im Hintergrund ein, danach wird neu gestartet.
  if (document.visibilityState === 'hidden') { clearTimeout(uhr); kameraAus(); } else if (!kameraLaeuft()) starteKamera();
});

/** Zeichnet Kamerabild, Raster und die zuletzt erkannte Spitze. */
export function autoBildZeichnen(c) {
  const q = kameraBild();
  if (!q) return;
  const a = geo?.ausschnitt ?? { x: 0, y: 0, w: q.w, h: q.h }, x = c.getContext('2d');
  c.width = Math.min(1000, a.w);
  c.height = Math.round(c.width * a.h / a.w);
  x.drawImage(q.bild, a.x, a.y, a.w, a.h, 0, 0, c.width, c.height);
  if (!geo) return;
  const k = kalibriere(kal.punkte);
  raster(x, k.zuBild, kal.radien, ([u, v]) => [(u * q.w - a.x) / a.w * c.width, (v * q.h - a.y) / a.h * c.height], 1.5);
  if (!letzte) return;
  const f = c.width / geo.W, [sx, sy] = letzte.spitze.map((v) => v * f);
  x.strokeStyle = '#ffd34d';
  x.lineWidth = 4;
  x.beginPath();
  x.arc(sx, sy, 16, 0, 7);
  x.moveTo(sx, sy);
  x.lineTo(sx - letzte.richtung[0] * 120, sy - letzte.richtung[1] * 120);
  x.stroke();
}
