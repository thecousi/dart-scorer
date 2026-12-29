// Checkout-Vorschläge: probiert alle Wege durch und nimmt den leichtesten.
import { wert } from './spiel.js';

const DOPPEL = { 20: 0, 16: 0.3, 8: 0.8, 18: 0.9, 12: 1, 10: 1, 4: 1.5, 14: 1.5, 6: 1.6, 2: 2.5, 1: 4 };
const FELDER = [];
for (let f = 20; f >= 1; f--) for (const m of [3, 2, 1]) FELDER.push({ f, m });
FELDER.push({ f: 25, m: 1 }, { f: 25, m: 2 });

function muehe({ f, m }) {
  if (f === 25) return m === 2 ? 6 : 3;
  if (m === 1) return 1 + (20 - f) * 0.02;
  return m === 3 ? 4 + (20 - f) * 0.5 : 6 + (20 - f) * 0.1;
}

function mueheLetzter(w, doubleOut) {
  if (!doubleOut) return muehe(w);
  if (w.f === 25) return 4;
  return DOPPEL[w.f] ?? 3;
}

const speicher = new Map();

/** Bester Weg als Liste von Würfen oder null, wenn es mit so vielen Pfeilen nicht geht. */
export function checkout(rest, pfeile, doubleOut) {
  if (pfeile < 1 || rest < 1 || rest > 180) return null;
  const schluessel = `${rest}/${pfeile}/${doubleOut}`;
  if (speicher.has(schluessel)) return speicher.get(schluessel);
  const letzte = doubleOut ? FELDER.filter((w) => w.m === 2) : FELDER;
  let bester = null, bestwert = Infinity;
  const pruefe = (weg, summe) => {
    const w = weg.at(-1);
    const m = weg.slice(0, -1).reduce((a, x) => a + muehe(x), 0) + mueheLetzter(w, doubleOut)
      // Double Out: weniger Pfeile gehen immer vor.
      + (doubleOut ? weg.length * 100 : 0);
    if (summe === rest && m < bestwert) { bestwert = m; bester = weg; }
  };
  for (const l of letzte) {
    const offen = rest - wert(l);
    if (offen === 0) pruefe([l], rest);
    if (offen <= 0 || pfeile < 2) continue;
    for (const a of FELDER) {
      const offen2 = offen - wert(a);
      if (offen2 === 0) pruefe([a, l], rest);
      if (offen2 <= 0 || pfeile < 3) continue;
      // b nie höher als a: spart doppelte Wege und stellt den größeren Wurf voran.
      for (const b of FELDER) if (wert(b) === offen2 && offen2 <= wert(a)) pruefe([a, b, l], rest);
    }
  }
  // Single Out: Reihenfolge ist egal, der höchste Wurf steht vorn.
  if (bester && !doubleOut) bester = [...bester].sort((a, b) => wert(b) - wert(a));
  speicher.set(schluessel, bester);
  return bester;
}
