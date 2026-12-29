// Verbindet Kamera und Wächter: holt laufend Bilder und gibt Ereignisse ans Spiel weiter.
import { bauGeo } from './erkennung.js';
import { farbTreffer } from './geometrie.js';
import { Waechter } from './waechter.js';
import { kameraAn, kameraAus, kameraBild, kameraLaeuft, zoomAuf, zoomBereich } from './strom.js';

const TAKT = 110; // ms zwischen zwei Bildern
const KLEIN = 6;  // Verkleinerung für die Bewegungserkennung

let kal = null, melde = () => {}, waechter = null, geo = null, masse = '', uhr = 0, an = false, voll = false;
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

function vorbereiten(q) {
  const neu = `${q.w}x${q.h}`;
  if (neu === masse) return !!geo;
  masse = neu;
  geo = Math.abs(kal.format - q.w / q.h) < 0.01 ? bauGeo(kal, q.w, q.h) : null;
  if (!geo) { status('Handy anders gedreht als bei der Kalibrierung', true); return false; }
  gross.width = geo.W; gross.height = geo.H;
  klein.width = Math.round(geo.W / KLEIN); klein.height = Math.round(geo.H / KLEIN);
  k.imageSmoothingQuality = 'medium';
  waechter = new Waechter(geo, (art, daten) => {
    if (art === 'leer') {
      const treffer = farbTreffer(daten.bild, geo.zuBild, geo.R);
      waechter.warnung = treffer < 0.3 ? 'Raster passt nicht mehr, bitte neu kalibrieren' : '';
    }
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
