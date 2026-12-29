// Misst die Erkennung mit künstlichen Pfeilen auf echten Fotos: node werkzeug/messung-node.js [Aufnahmen] [Bilder, z. B. 3.1,7.0] [erste Aufnahme]
// Verbessert wird mit den Aufnahmen 0–59. Zur ehrlichen Kontrolle ab 1000 messen.
// Braucht testfotos/leer1.raw/.json und leer2 (private Rohdaten, nicht im Repository).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { availableParallelism } from 'node:os';
import * as G from '../js/geometrie.js';
import * as E from '../js/erkennung.js';
import * as K from '../test/kunstpfeil.js';
import { wurfName } from '../js/spiel.js';

const pfad = (n) => new URL(`../testfotos/${n}`, import.meta.url);
function laden(name) {
  const j = JSON.parse(readFileSync(pfad(`${name}.json`)));
  return { geo: E.bauGeo(j.kal, j.breite, j.hoehe), leer: { data: new Uint8ClampedArray(readFileSync(pfad(`${name}.raw`))), width: j.W, height: j.H } };
}

function aufnahme({ geo, leer }, saat, bilder) {
  const z = K.zufall(saat * 7919 + 13), liste = [];
  let szene = leer;
  const art = K.PFEILE[saat % 4], licht = [z() * 1.2 - 0.6, z() * 0.7];
  const leerBild = K.kamera(leer, z);
  let vorher = leerBild;
  for (let i = 0; i < 3; i++) {
    const mm = G.polar(Math.sqrt(z()) * 172, z() * 360), neigung = [(z() - 0.5) * 0.3, (z() - 0.65) * 0.4];
    szene = K.kopie(szene);
    K.malePfeil(szene, geo, mm, { neigung, art, licht, schatten: 0.55 + z() * 0.4 });
    const nachher = K.kamera(szene, z), t = performance.now();
    const diff = E.unterschied(vorher, nachher), r = E.findePfeil(diff, geo), ms = performance.now() - t;
    if (r.art === 'pfeil' && i && E.beiAnderemPfeil(E.unterschied(leerBild, vorher), r.spitze)) { r.sicher = false; r.grund = 'dicht an anderem Pfeil'; }
    const x = { saat, i, soll: wurfName(G.feldAn(mm, geo.R)), ist: r.wurf ? wurfName(r.wurf) : r.art, sicher: !!r.sicher, grund: r.grund ?? '', ms,
      fehler: r.mm ? Math.hypot(r.mm[0] - mm[0], r.mm[1] - mm[1]) : null };
    // Fehler entlang der Pfeilachse: + heißt über die Spitze hinaus
    if (r.mm) { const p = geo.zuPixel(mm); x.laengs = (r.spitze[0] - p[0]) * r.richtung[0] + (r.spitze[1] - p[1]) * r.richtung[1]; x.quer = -(r.spitze[0] - p[0]) * r.richtung[1] + (r.spitze[1] - p[1]) * r.richtung[0]; }
    if (bilder?.includes(`${saat}.${i}`)) png(`fall-${saat}-${i}.png`, x, geo, mm, nachher, diff, r);
    liste.push(x);
    vorher = nachher;
  }
  return liste;
}

function png(datei, x, geo, mm, bild, diff, r) {
  const hb = 130, Z = 2, w = hb * 4 * Z, h = hb * 2 * Z, roh = Buffer.alloc(h * (w * 3 + 1)), [cx, cy] = geo.zuPixel(mm);
  const setz = (px, py, f) => { if (px >= 0 && py >= 0 && px < w && py < h) f.forEach((v, c) => { roh[py * (w * 3 + 1) + 1 + px * 3 + c] = v; }); };
  for (let y = 0; y < h; y++) for (let s = 0; s < w; s++) {
    const k = s >= w / 2, X = Math.round(cx - hb + (s % (w / 2)) / Z), Y = Math.round(cy - hb + y / Z);
    if (X < 0 || Y < 0 || X >= diff.W || Y >= diff.H) continue;
    const i = Y * diff.W + X, d = Math.min(255, diff.D[i] * 2);
    setz(s, y, k ? [d, diff.maske[i] ? 255 : d, d] : [...bild.data.subarray(i * 4, i * 4 + 3)]);
  }
  for (const [p, f] of [[[cx, cy], [0, 255, 255]], [r.spitze, [255, 230, 0]]]) if (p) for (const k of [0, w / 2]) for (let a = 0; a < 60; a++) {
    setz(Math.round(k + (p[0] - cx + hb) * Z + 9 * Math.cos(a / 9.5)), Math.round((p[1] - cy + hb) * Z + 9 * Math.sin(a / 9.5)), f);
  }
  const teil = (n, d) => { const q = Buffer.concat([Buffer.from(n), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(q)); return Buffer.concat([l, q, c]); };
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(w, 0); kopf.writeUInt32BE(h, 4); kopf[8] = 8; kopf[9] = 2;
  writeFileSync(pfad(datei), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), teil('IHDR', kopf), teil('IDAT', deflateSync(roh)), teil('IEND', Buffer.alloc(0))]));
}

if (isMainThread) {
  const n = +(process.argv[2] ?? 40), bilder = process.argv[3]?.split(','), ab = +(process.argv[4] ?? 0), N = Math.max(1, Math.min(6, availableParallelism() - 2));
  const alles = (await Promise.all(Array.from({ length: N }, (_, w) => new Promise((ok, nein) => {
    new Worker(new URL(import.meta.url), { workerData: { n, w, N, bilder, ab } }).on('message', ok).on('error', nein);
  })))).flat().sort((a, b) => a.saat - b.saat || a.i - b.i);
  const f = alles.filter((x) => x.fehler !== null).map((x) => x.fehler).sort((a, b) => a - b), q = (p) => f[Math.floor(f.length * p)]?.toFixed(2);
  const sicher = alles.filter((x) => x.sicher), falsch = alles.filter((x) => x.soll !== x.ist);
  const nah = alles.filter((x) => x.fehler < 4), mittel = (k) => (nah.reduce((s, x) => s + x[k], 0) / nah.length).toFixed(2);
  console.log(`${alles.length} Würfe, richtig ${alles.length - falsch.length} (${((1 - falsch.length / alles.length) * 100).toFixed(1)} %), ohne Treffer ${alles.length - f.length}`);
  console.log(`Fehler mm: Median ${q(0.5)}, 80 % ${q(0.8)}, 90 % ${q(0.9)}, 95 % ${q(0.95)}; längs ${mittel('laengs')} px, quer ${mittel('quer')} px`);
  console.log(`als sicher gemeldet ${sicher.length}, davon falsch ${sicher.filter((x) => x.soll !== x.ist).length}; ${mittel('ms')} ms je Vergleich`);
  console.log(alles.filter((x) => x.fehler === null || x.fehler > 3).slice(0, 30).map((x) => `${x.saat}.${x.i} ${x.soll}→${x.ist} ${x.fehler?.toFixed(1)} mm${x.sicher ? ' SICHER' : ''} ${x.grund}`).join('\n'));
} else {
  const { n, w, N, bilder, ab } = workerData, fotos = [laden('leer1'), laden('leer2')], liste = [];
  for (let s = ab + w; s < ab + n; s += N) liste.push(...aufnahme(fotos[s % 2], s, bilder));
  parentPort.postMessage(liste);
}
