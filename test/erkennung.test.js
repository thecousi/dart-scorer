import test from 'node:test';
import assert from 'node:assert/strict';
import { unterschied, findePfeil } from '../js/erkennung.js';
import { polar, feldAn } from '../js/geometrie.js';
import { wurfName } from '../js/spiel.js';
import { szene } from './szene.js';
import { zufall, kopie, malePfeil, kamera, PFEILE } from './kunstpfeil.js';

const { geo, leer } = szene();

test('ohne Pfeil: Belichtung, Rauschen und Verrutschen zählen nicht als Veränderung', () => {
  const z = zufall(3);
  for (const verschieben of [0, 3]) {
    const b = kamera(leer, z, { belichtung: 0.15 });
    if (verschieben) b.data.copyWithin(0, verschieben * 4);
    assert.equal(findePfeil(unterschied(kamera(leer, z), b), geo).art, 'nichts');
  }
});

test('große Veränderung gilt als verdeckt', () => {
  const b = kopie(leer);
  b.data.fill(120, 0, b.data.length * 0.4);
  assert.equal(findePfeil(unterschied(leer, b), geo).art, 'verdeckt');
});

test('findet die Spitze künstlicher Pfeile auf etwa 1,5 mm', () => {
  const z = zufall(11), schlecht = [];
  for (let n = 0; n < 12; n++) {
    const mm = polar(Math.sqrt(z()) * 165, z() * 360), b = kopie(leer);
    malePfeil(b, geo, mm, { neigung: [(z() - 0.5) * 0.3, (z() - 0.65) * 0.4], art: PFEILE[n % 4], licht: [z() - 0.5, z() * 0.6] });
    const r = findePfeil(unterschied(kamera(leer, z), kamera(b, z)), geo);
    const fehler = r.mm ? Math.hypot(r.mm[0] - mm[0], r.mm[1] - mm[1]) : 99;
    if (fehler > 1.6) schlecht.push(`${wurfName(feldAn(mm))}: ${r.art} ${fehler.toFixed(1)} mm`);
  }
  assert.ok(schlecht.length <= 1, schlecht.join(', '));
});
