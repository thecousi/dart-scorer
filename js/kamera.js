// Kameraseite: Livebild, Kalibrierung mit vier Punkten, Test durch Antippen.
import { PASSPUNKTE, kalibriere, bildeAb, feldAn, drahtAbstand, feinabstimmung, farbTreffer, nachfuehren, polar } from './geometrie.js';
import { RADIUS, REIHENFOLGE } from './scheibe.js';
import { wurfName, wert } from './spiel.js';
import { video, kameraAn, kameraAus, kameraBild, kameraLaeuft, zoomBereich, zoomAuf, ganzesBild } from './strom.js';
import { kalibrierungLaden, kalibrierungSpeichern } from './speicher.js';

const $ = (id) => document.getElementById(id);
const flaeche = $('flaeche');
const stift = flaeche.getContext('2d');
const MAX_SEITE = 2000; // größer bringt nichts und kostet Speicher
const FEIN = 0.35;      // Punkt folgt dem Finger langsamer, das macht ihn genauer

let phase = 'live';     // live | punkte | pruefen
let standbild = null;   // Canvas mit aufgenommenem Foto
let ausDatei = false;   // Foto geladen statt aufgenommen: gilt nicht fürs Livebild
let kal = kalibrierungLaden();
let punkte = [];        // während der Kalibrierung, 0–1 je Achse
let radien = RADIUS;
let gewaehlt = -1;
let probe = null;       // angetippte Stelle beim Prüfen
let griff = null;       // laufende Fingerbewegung
let offen = false;
let meldung = '';
let zoom = kal?.zoom ?? 1;
let sitzt = null;       // Kalibrierung, die im Livebild wiedergefunden wurde
let suche = 0;

// ---------- Kamera ----------
async function kameraStarten() {
  if (kameraLaeuft()) { await zoomEinrichten(); zeichneBedienung(); wiederfinden(); return; }
  melde('Kamera startet …');
  const fehler = await kameraAn();
  if (!offen) return;
  if (!fehler) await zoomEinrichten();
  melde(fehler && `${fehler} Du kannst stattdessen ein Foto laden.`);
  if (!fehler) wiederfinden();
}

/** Sucht die Scheibe im Livebild und legt das gespeicherte Raster neu darauf. */
function wiederfinden(warte = 900) {
  clearTimeout(suche);
  sitzt = null;
  if (!kal) return;
  meldung = 'Gespeicherte Kalibrierung wird gesucht …';
  zeichneBedienung();
  suche = setTimeout(() => {
    if (!offen || standbild || phase !== 'live') return;
    const bild = ganzesBild();
    if (!bild) { wiederfinden(500); return; }
    const r = nachfuehren(bild, kal);
    if (r) {
      sitzt = kal = { ...kal, ...r, zoom, ausDatei: false, format: bild.width / bild.height };
      kalibrierungSpeichern(kal);
    }
    melde(r ? '' : 'Die Kalibrierung ist gespeichert, aber die Scheibe ist im Bild nicht zu finden. Ist sie ganz zu sehen, dann kalibriere neu.');
  }, warte);
}

async function zoomEinrichten() {
  const bereich = zoomBereich();
  $('zoomfeld').dataset.da = bereich ? '1' : '';
  if (!bereich) return;
  const regler = $('zoom');
  regler.min = bereich.min;
  regler.max = Math.min(bereich.max, bereich.min * 5);
  regler.step = 0.05;
  zoom = Math.min(+regler.max, Math.max(bereich.min, zoom));
  regler.value = zoom;
  await zoomSetzen();
}
async function zoomSetzen() {
  $('zoomwert').textContent = `${zoom.toLocaleString('de-AT', { maximumFractionDigits: 1 })}×`;
  await zoomAuf(zoom);
}
$('zoom').addEventListener('input', (e) => { zoom = +e.target.value; zoomSetzen(); wiederfinden(700); });

document.addEventListener('visibilitychange', () => {
  if (!offen) return;
  // iOS friert die Kamera im Hintergrund ein, darum danach neu starten.
  if (document.visibilityState === 'hidden') kameraAus();
  else if (!standbild) kameraStarten();
});

// ---------- Bildquelle ----------
function quelle() {
  if (standbild) return { bild: standbild, w: standbild.width, h: standbild.height };
  return kameraBild();
}

function aufnehmen(bild, w, h) {
  const f = Math.min(1, MAX_SEITE / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * f);
  c.height = Math.round(h * f);
  c.getContext('2d', { willReadFrequently: true }).drawImage(bild, 0, 0, c.width, c.height);
  return c;
}

const pixel = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

/** Liegt die Kalibrierung auf dem aktuellen Bild? */
function passt(q) {
  return kal && q && Math.abs(kal.format - q.w / q.h) < 0.01 && (!!standbild || sitzt === kal);
}

/** Weniger als 1,2 Bildpunkte je Millimeter: Pfeilspitzen sind dann kaum noch zu sehen. */
function klein(q) {
  const k = kalibriere(kal.punkte), [a, b] = [bildeAb(k.zuBild, polar(170, 0)), bildeAb(k.zuBild, polar(170, 180))];
  return Math.hypot((a[0] - b[0]) * q.w, (a[1] - b[1]) * q.h) / 340 < 1.2;
}

// ---------- Zeichnen ----------
function lage(q) {
  const B = flaeche.clientWidth, H = flaeche.clientHeight;
  const s = Math.min(B / q.w, H / q.h);
  return { x: (B - q.w * s) / 2, y: (H - q.h * s) / 2, w: q.w * s, h: q.h * s };
}

export function raster(ctx, zuBild, R, nach, staerke = 1) {
  const linie = (pts) => {
    ctx.beginPath();
    pts.forEach((p, i) => { const [x, y] = nach(bildeAb(zuBild, p)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
  };
  ctx.lineWidth = staerke;
  ctx.strokeStyle = '#3df2ff';
  for (const r of [R.bull, R.bullAussen, R.tripleInnen, R.tripleAussen, R.doubleInnen, R.doubleAussen]) {
    linie(Array.from({ length: 73 }, (_, i) => polar(r, i * 5)));
  }
  for (let g = 9; g < 360; g += 18) linie([polar(R.bullAussen, g), polar(R.doubleAussen, g)]);
}

function kreuz(ctx, x, y, farbe, r = 9) {
  for (const [b, f] of [[4, '#000a'], [2, farbe]]) {
    ctx.lineWidth = b;
    ctx.strokeStyle = f;
    ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + r);
    ctx.stroke();
  }
}

function aktuelleKalibrierung(q) {
  if (phase === 'punkte') {
    const k = punkte.length === 4 && kalibriere(punkte);
    return k ? { ...k, radien } : null;
  }
  if (!passt(q)) return null;
  const k = kalibriere(kal.punkte);
  return k ? { ...k, radien: kal.radien } : null;
}

function zeichne() {
  if (!offen) return;
  requestAnimationFrame(zeichne);
  const dpr = Math.min(3, devicePixelRatio || 1);
  const B = flaeche.clientWidth, H = flaeche.clientHeight;
  if (flaeche.width !== Math.round(B * dpr) || flaeche.height !== Math.round(H * dpr)) {
    flaeche.width = Math.round(B * dpr);
    flaeche.height = Math.round(H * dpr);
  }
  stift.setTransform(dpr, 0, 0, dpr, 0, 0);
  stift.clearRect(0, 0, B, H);
  const q = quelle();
  if (!q) return;
  const l = lage(q);
  const nach = ([u, v]) => [l.x + u * l.w, l.y + v * l.h];
  stift.drawImage(q.bild, l.x, l.y, l.w, l.h);
  const k = aktuelleKalibrierung(q);
  if (k) {
    raster(stift, k.zuBild, k.radien, nach);
    // Zahlen zeigen, ob das Raster richtig herum liegt.
    stift.font = '700 13px sans-serif';
    stift.textAlign = 'center';
    stift.textBaseline = 'middle';
    REIHENFOLGE.forEach((f, i) => {
      const [x, y] = nach(bildeAb(k.zuBild, polar(135, i * 18)));
      stift.lineWidth = 3;
      stift.strokeStyle = '#000c';
      stift.strokeText(f, x, y);
      stift.fillStyle = '#fff';
      stift.fillText(f, x, y);
    });
  }
  if (phase === 'punkte') punkte.forEach((p, i) => kreuz(stift, ...nach(p), i === gewaehlt ? '#ffd34d' : '#fff'));
  if (phase === 'pruefen' && probe) kreuz(stift, ...nach(probe), '#ffd34d', 12);
  if (griff) lupe(q, k, phase === 'pruefen' ? probe : punkte[gewaehlt], griff.x, B);
}

function lupe(q, k, p, fingerX, B) {
  if (!p) return;
  const r = 72, mx = fingerX < B / 2 ? B - r - 10 : r + 10, my = r + 10;
  const l = lage(q), faktor = 5;
  stift.save();
  stift.beginPath();
  stift.arc(mx, my, r, 0, 7);
  stift.fillStyle = '#000';
  stift.fill();
  stift.clip();
  const x = mx - p[0] * l.w * faktor, y = my - p[1] * l.h * faktor;
  stift.drawImage(q.bild, x, y, l.w * faktor, l.h * faktor);
  if (k) raster(stift, k.zuBild, k.radien, ([u, v]) => [x + u * l.w * faktor, y + v * l.h * faktor]);
  kreuz(stift, mx, my, '#ffd34d', 24);
  stift.restore();
  stift.lineWidth = 3;
  stift.strokeStyle = '#f6e8c6';
  stift.beginPath();
  stift.arc(mx, my, r, 0, 7);
  stift.stroke();
}

// ---------- Finger ----------
const klemme = (v) => Math.min(1, Math.max(0, v));

flaeche.addEventListener('pointerdown', (e) => {
  const q = quelle();
  if (!q || griff || phase === 'live') return;
  if (phase === 'pruefen' && !passt(q)) return;
  e.preventDefault();
  const l = lage(q), box = flaeche.getBoundingClientRect();
  const x = e.clientX - box.left, y = e.clientY - box.top;
  const p = [klemme((x - l.x) / l.w), klemme((y - l.y) / l.h)];
  let start = p;
  if (phase === 'punkte') {
    const abstand = punkte.map(([u, v]) => Math.hypot(l.x + u * l.w - x, l.y + v * l.h - y));
    const nah = abstand.length ? abstand.indexOf(Math.min(...abstand)) : -1;
    if (nah >= 0 && (punkte.length === 4 || abstand[nah] < 26)) { gewaehlt = nah; start = punkte[nah]; } else { punkte.push(p); gewaehlt = punkte.length - 1; griff = { neu: true }; }
  } else probe = p;
  griff = { ...griff, id: e.pointerId, x, y, start };
  try { flaeche.setPointerCapture(e.pointerId); } catch { /* egal */ }
  zeichneBedienung();
});

flaeche.addEventListener('pointermove', (e) => {
  if (!griff || e.pointerId !== griff.id) return;
  const q = quelle();
  if (!q) return;
  const l = lage(q), box = flaeche.getBoundingClientRect();
  const p = [klemme(griff.start[0] + (e.clientX - box.left - griff.x) * FEIN / l.w),
    klemme(griff.start[1] + (e.clientY - box.top - griff.y) * FEIN / l.h)];
  if (phase === 'pruefen') probe = p; else punkte[gewaehlt] = p;
  zeichneBedienung();
});

function loslassen(e) {
  if (!griff || e.pointerId !== griff.id) return;
  const { neu } = griff;
  griff = null;
  // Nach dem vierten Punkt einmal automatisch ausrichten, danach zählt die Handarbeit.
  if (phase === 'punkte' && neu && punkte.length === 4) ausrichten();
  else if (phase === 'punkte' && punkte.length === 4) beurteile();
  zeichneBedienung();
}
flaeche.addEventListener('pointerup', loslassen);
flaeche.addEventListener('pointercancel', loslassen);

function ausrichten() {
  const bild = pixel(standbild);
  const k = kalibriere(punkte);
  if (!k) { meldung = 'Die Punkte passen nicht zusammen. Tippe sie in der angezeigten Reihenfolge an.'; return; }
  if (farbTreffer(bild, k.zuBild) > -0.2) {
    const r = feinabstimmung(bild, punkte);
    if (r && r.nachher > 0.35) { punkte = r.punkte; radien = r.radien; }
  }
  beurteile(bild);
}

function beurteile(bild = pixel(standbild)) {
  const k = kalibriere(punkte);
  if (!k) { meldung = 'Die Punkte passen nicht zusammen. Tippe sie in der angezeigten Reihenfolge an.'; return; }
  const g = farbTreffer(bild, k.zuBild, radien);
  meldung = g < -0.2 ? 'Das Raster liegt daneben oder ist um ein Feld verdreht. Tippe auf „Von vorne“ und achte auf die Zahlen.'
    : g < 0.35 ? 'Das Raster passt noch nicht gut. Zieh die Punkte auf die Drahtkreuzungen.'
      : 'Das Raster sitzt. Prüfe die Drähte und die Zahlen, dann speichern.';
}

// ---------- Bedienung ----------
function melde(text) { meldung = text; zeichneBedienung(); }

function zeichneBedienung() {
  const q = quelle();
  const knoepfe = [];
  let titel = 'Kamera', text = meldung, ergebnis = '';
  if (phase === 'live') {
    if (!text) {
      text = passt(q) ? `Kalibrierung gespeichert und Scheibe gefunden.${klein(q) ? ' Die Scheibe ist aber recht klein: Zoom näher heran.' : ' Liegt das Raster auf den Drähten, ist alles bereit.'}`
        : 'Stell das Handy fest auf, sodass die ganze Scheibe im Bild ist. Dann nimm ein Bild auf.';
    }
    knoepfe.push(['aufnahme', kal ? 'Neu kalibrieren' : 'Bild aufnehmen', !q]);
    if (passt(q)) knoepfe.unshift(['pruefen', 'Felder testen']);
    knoepfe.push(['foto', 'Foto laden']);
  } else if (phase === 'punkte') {
    titel = 'Kalibrieren';
    if (punkte.length < 4) text = `Punkt ${punkte.length + 1} von 4: Tippe außen am Doppelring auf den Draht zwischen ${PASSPUNKTE[punkte.length].name}. Halten und schieben macht es genauer.`;
    else if (griff) text = 'Loslassen, wenn das gelbe Kreuz auf der Drahtkreuzung liegt.';
    knoepfe.push(['speichern', 'Speichern', punkte.length < 4 || !kalibriere(punkte)], ['vonvorne', 'Von vorne', !punkte.length], ['abbruch', 'Abbrechen']);
  } else {
    titel = 'Felder testen';
    text = standbild ? 'Gespeichert. Tippe zum Testen auf ein beliebiges Feld im Bild.' : 'Tippe auf ein beliebiges Feld im Bild.';
    if (probe && passt(q)) {
      const mm = bildeAb(kalibriere(kal.punkte).zuMm, probe);
      const w = feldAn(mm, kal.radien), d = drahtAbstand(mm, kal.radien);
      ergebnis = `${w.f ? wurfName(w) : 'Kein Feld'} <small>${wert(w)} ${wert(w) === 1 ? 'Punkt' : 'Punkte'}</small>`;
      text = d < 1.5 ? 'Sehr knapp am Draht, hier kann das Ergebnis kippen.' : `${d.toLocaleString('de-AT', { maximumFractionDigits: 0 })} mm bis zum nächsten Draht.`;
    }
    knoepfe.push(['live', 'Fertig']);
    if (standbild) knoepfe.push(['aufnahme2', 'Neues Bild', !kameraLaeuft() && !navigator.mediaDevices]);
  }
  $('ktitel').textContent = titel;
  $('kinfo').textContent = phase === 'live' && q ? `${q.w} × ${q.h}` : '';
  $('ktext').textContent = text;
  $('kergebnis').innerHTML = ergebnis;
  $('kergebnis').hidden = phase !== 'pruefen' || !ergebnis;
  $('zoomfeld').hidden = phase !== 'live' || !kameraLaeuft() || !$('zoomfeld').dataset.da;
  const neu = knoepfe.map(([id, t, aus], i) => `<button class="knopf ${i ? 'leise' : 'stark'}" data-k="${id}"${aus ? ' disabled' : ''}>${t}</button>`).join('');
  if ($('kknoepfe').innerHTML !== neu) $('kknoepfe').innerHTML = neu;
}

function kalibrierungBeginnen(canvas, datei = false) {
  standbild = canvas;
  ausDatei = datei;
  phase = 'punkte';
  punkte = [];
  radien = RADIUS;
  gewaehlt = -1;
  meldung = '';
  zeichneBedienung();
}

const TASTEN = {
  aufnahme() { const q = quelle(); if (q) kalibrierungBeginnen(aufnehmen(q.bild, q.w, q.h)); },
  foto() { $('fotodatei').click(); },
  vonvorne() { kalibrierungBeginnen(standbild, ausDatei); },
  abbruch() { zurueckZuLive(); },
  live() { zurueckZuLive(); },
  aufnahme2() { standbild = null; probe = null; kameraStarten(); },
  pruefen() { phase = 'pruefen'; probe = null; meldung = ''; },
  speichern() {
    kal = { punkte, radien, zoom, ausDatei, format: standbild.width / standbild.height, guete: farbTreffer(pixel(standbild), kalibriere(punkte).zuBild, radien), datum: Date.now() };
    sitzt = null;
    navigator.storage?.persist?.().catch(() => {}); // Safari bitten, die Daten nicht aufzuräumen
    if (!kalibrierungSpeichern(kal) || !kalibrierungLaden()) return melde('Speichern hat nicht geklappt, der Speicher ist voll.');
    // Gleich am aufgenommenen Bild testen.
    phase = 'pruefen';
    probe = null;
    meldung = '';
  },
};
function zurueckZuLive() {
  standbild = null;
  phase = 'live';
  probe = null;
  meldung = '';
  kameraStarten();
}
$('kknoepfe').addEventListener('click', (e) => {
  TASTEN[e.target.dataset.k]?.();
  zeichneBedienung();
});

$('fotodatei').addEventListener('change', async (e) => {
  const datei = e.target.files[0];
  e.target.value = '';
  if (!datei) return;
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    kalibrierungBeginnen(aufnehmen(bild, bild.naturalWidth, bild.naturalHeight), true);
  } catch {
    melde('Dieses Foto lässt sich nicht öffnen.');
  } finally {
    URL.revokeObjectURL(url);
  }
});
video.addEventListener('resize', zeichneBedienung);
video.addEventListener('loadeddata', zeichneBedienung);

export function kameraOeffnen() {
  offen = true;
  kal = kalibrierungLaden(); // im Spiel nachgeführt
  zoom = kal?.zoom ?? zoom;
  phase = 'live';
  standbild = null;
  probe = null;
  griff = null;
  meldung = '';
  zeichneBedienung();
  requestAnimationFrame(zeichne);
  kameraStarten();
}

export function kameraSchliessen() {
  if (!offen) return;
  offen = false;
  clearTimeout(suche);
  kameraAus();
  standbild = null;
}
