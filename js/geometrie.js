// Entzerrung: rechnet zwischen Scheibe (mm ab Mitte, y nach unten) und Bild (0–1 je Achse) um.
import { RADIUS, REIHENFOLGE } from './scheibe.js';

/** Die vier Drahtkreuzungen am Außenrand des Doppelrings, im Uhrzeigersinn. */
export const PASSPUNKTE = [
  { name: '20 und 1', grad: 9 }, { name: '6 und 10', grad: 99 },
  { name: '3 und 19', grad: 189 }, { name: '11 und 14', grad: 279 },
].map((p) => ({ ...p, mm: polar(RADIUS.doubleAussen, p.grad) }));

export function polar(r, grad) {
  const w = grad * Math.PI / 180;
  return [r * Math.sin(w), -r * Math.cos(w)];
}

/** Homographie, die vier Punkte `von` auf `nach` abbildet (9 Werte) oder null. */
export function homographie(von, nach) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = von[i], [u, v] = nach[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let s = 0; s < 8; s++) {
    let p = s;
    for (let z = s + 1; z < 8; z++) if (Math.abs(A[z][s]) > Math.abs(A[p][s])) p = z;
    if (Math.abs(A[p][s]) < 1e-12) return null;
    [A[s], A[p]] = [A[p], A[s]];
    for (let z = 0; z < 8; z++) {
      if (z === s) continue;
      const f = A[z][s] / A[s][s];
      if (f) for (let k = s; k < 9; k++) A[z][k] -= f * A[s][k];
    }
  }
  return [...A.map((zeile, i) => zeile[8] / zeile[i]), 1];
}

export function bildeAb(h, [x, y]) {
  const n = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / n, (h[3] * x + h[4] * y + h[5]) / n];
}

/** Aus vier Bildpunkten die Umrechnung in beide Richtungen. null, wenn sie nicht passen. */
export function kalibriere(punkte) {
  if (punkte?.length !== 4) return null;
  // Im Uhrzeigersinn und nach außen gewölbt, sonst ist die Reihenfolge falsch.
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [punkte[i], punkte[(i + 1) % 4], punkte[(i + 2) % 4]];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 1e-4) return null;
  }
  const mm = PASSPUNKTE.map((p) => p.mm);
  const zuBild = homographie(mm, punkte), zuMm = homographie(punkte, mm);
  return zuBild && zuMm ? { zuBild, zuMm } : null;
}

/** Feld an einer Stelle der Scheibe als Wurf { f, m }. */
export function feldAn([x, y], R = RADIUS) {
  const r = Math.hypot(x, y);
  if (r <= R.bull) return { f: 25, m: 2 };
  if (r <= R.bullAussen) return { f: 25, m: 1 };
  if (r > R.doubleAussen) return { f: 0, m: 1 };
  const grad = (Math.atan2(x, -y) * 180 / Math.PI + 369) % 360;
  const f = REIHENFOLGE[Math.floor(grad / 18) % 20];
  if (r >= R.doubleInnen) return { f, m: 2 };
  if (r >= R.tripleInnen && r <= R.tripleAussen) return { f, m: 3 };
  return { f, m: 1 };
}

/** Abstand zum nächsten Draht in mm. Klein heißt: Ergebnis unsicher. */
export function drahtAbstand([x, y], R = RADIUS) {
  const r = Math.hypot(x, y);
  let d = Math.min(...[R.bull, R.bullAussen, R.tripleInnen, R.tripleAussen, R.doubleInnen, R.doubleAussen].map((k) => Math.abs(r - k)));
  if (r > R.bullAussen && r < R.doubleAussen) {
    const g = (Math.atan2(x, -y) * 180 / Math.PI + 369) % 18;
    d = Math.min(d, r * Math.sin(Math.min(g, 18 - g) * Math.PI / 180));
  }
  return d;
}

// ---------- Feinabstimmung über die Farben der Ringe ----------
// Die Ringe sind nicht bei jeder Scheibe genormt 8 mm breit (KOTO King Pro: etwa 10 mm).
// Darum werden neben den vier Punkten auch die Ringradien an das Bild angepasst.
// Fest bleibt nur der Außenrand des Doppelrings, er gibt den Maßstab vor.
const RINGE = ['doubleInnen', 'tripleAussen', 'tripleInnen'];

function proben(R) {
  const liste = [];
  for (let i = 0; i < 20; i++) {
    const rot = i % 2 === 0;
    for (const [innen, aussen] of [[R.tripleInnen, R.tripleAussen], [R.doubleInnen, R.doubleAussen]]) {
      for (const dg of [-6, -2, 2, 6]) for (const t of [0.8, 2, 3.2]) {
        for (const [r, soll] of [[innen + t, 1], [aussen - t, 1], [innen - t, 0], [aussen + t, 0]]) liste.push({ mm: polar(r, i * 18 + dg), rot, soll });
      }
      // Knapp neben den Drähten: legt die Drehung fest.
      const mitte = (innen + aussen) / 2;
      for (const g of [-8.4, -7.6, 7.6, 8.4]) liste.push({ mm: polar(mitte, i * 18 + g), rot, soll: 1 });
    }
  }
  return liste;
}

/**
 * Wie gut passen Rot und Grün im Bild zum Raster? Gut sind Werte ab etwa 0,5.
 * Negativ heißt: Rot und Grün vertauscht, das Raster ist um ein Feld verdreht.
 * bild: { data, width, height } wie ImageData.
 */
export function farbTreffer(bild, zuBild, R = RADIUS) {
  let summe = 0, gewicht = 0;
  const { data, width, height } = bild;
  for (const p of proben(R)) {
    const [u, v] = bildeAb(zuBild, p.mm);
    const x = Math.floor(u * width), y = Math.floor(v * height);
    if (p.soll) gewicht++;
    if (!(x >= 0 && y >= 0 && x < width && y < height)) continue;
    const k = (y * width + x) * 4, r = data[k], g = data[k + 1], b = data[k + 2];
    const hell = Math.max(r, g, b) + 25;
    const rot = Math.max(0, Math.min(1, (r - Math.max(g, b)) / hell * 1.8));
    const gruen = Math.max(0, Math.min(1, (g - Math.max(r, b)) / hell * 2.6));
    const w = p.rot ? rot - gruen : gruen - rot;
    summe += p.soll ? w : -Math.abs(w);
  }
  return summe / gewicht;
}

/** Verschiebt die vier grob getippten Punkte, bis das Raster zu den Farben passt. */
export function feinabstimmung(bild, punkte, maxMm = 14) {
  const start = kalibriere(punkte);
  if (!start) return null;
  const vorher = farbTreffer(bild, start.zuBild);
  const mm = PASSPUNKTE.map((p) => p.mm);
  // Werte 0–7: Punkte in Millimetern auf der Scheibe verschieben, dann passt die
  // Schrittweite in jeder Richtung. Werte 8–10: Ringradien.
  const bilde = (d) => mm.map((p, i) => bildeAb(start.zuBild, [p[0] + d[2 * i], p[1] + d[2 * i + 1]]));
  const radien = (d) => ({ ...RADIUS, ...Object.fromEntries(RINGE.map((n, i) => [n, RADIUS[n] + d[8 + i]])) });
  const guete = (d) => {
    const k = kalibriere(bilde(d));
    return k ? farbTreffer(bild, k.zuBild, radien(d)) : -9;
  };
  const einheit = Array.from({ length: 11 }, (_, i) => Array.from({ length: 11 }, (_, k) => +(k === i)));
  // Neben einzelnen Punkten auch gemeinsam verschieben, drehen und strecken.
  const gemeinsam = [() => [1, 0], () => [0, 1], ([x, y]) => [-y / 170, x / 170], ([x, y]) => [x / 170, y / 170],
    ([x]) => [x / 170, 0], ([, y]) => [0, y / 170]].map((f) => [...mm.flatMap(f), 0, 0, 0]);
  const richtungen = [...gemeinsam, ...einheit];
  let best = guete(Array(11).fill(0)), d = Array(11).fill(0);
  for (const schritte of [[6, 3, 1.5, 0.8, 0.4], [2, 1, 0.5, 0.25, 0.12]]) for (const schritt of schritte) {
    for (let runde = 0, besser = true; besser && runde < 12; runde++) {
      besser = false;
      for (const richtung of richtungen) for (const s of [schritt, -schritt]) {
        const neu = d.map((v, k) => v + s * richtung[k]);
        if (neu.some((v, k) => Math.abs(v) > (k < 8 ? maxMm : 4))) continue;
        const g = guete(neu);
        if (g > best + 1e-6) { best = g; d = neu; besser = true; }
      }
    }
  }
  return { punkte: bilde(d), radien: radien(d), vorher, nachher: best };
}
