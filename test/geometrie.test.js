import test from 'node:test';
import assert from 'node:assert/strict';
import { PASSPUNKTE, polar, kalibriere, bildeAb, feldAn, drahtAbstand, farbTreffer, feinabstimmung, nachfuehren } from '../js/geometrie.js';
import { REIHENFOLGE, farbeAn } from '../js/scheibe.js';
import { wurfName } from '../js/spiel.js';

// ähnlich wie die Lage auf den echten Fotos: etwa 40° von der Seite
const SCHRAEG = [[0.571, 0.121], [0.722, 0.360], [0.503, 0.510], [0.322, 0.264]];
const nahe = (a, b, tol) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < tol, `${a} statt ${b}`);

test('Umrechnung trifft die Passpunkte und geht hin und zurück auf', () => {
  const k = kalibriere(SCHRAEG);
  PASSPUNKTE.forEach((p, i) => nahe(bildeAb(k.zuBild, p.mm), SCHRAEG[i], 1e-9));
  for (let g = 0; g < 360; g += 7) for (const r of [0, 50, 170, 220]) nahe(bildeAb(k.zuMm, bildeAb(k.zuBild, polar(r, g))), polar(r, g), 1e-6);
});

test('Passpunkte liegen zwischen den genannten Feldern', () => {
  for (const p of PASSPUNKTE) {
    const nachbarn = [-1, 1].map((d) => feldAn(polar(165, p.grad + d)).f).sort((a, b) => a - b);
    assert.deepEqual(nachbarn, p.name.split(' und ').map(Number).sort((a, b) => a - b));
  }
});

test('jedes Feld wird durch die Schrägansicht richtig erkannt', () => {
  const k = kalibriere(SCHRAEG);
  const an = (r, g) => wurfName(feldAn(bildeAb(k.zuMm, bildeAb(k.zuBild, polar(r, g)))));
  REIHENFOLGE.forEach((f, i) => {
    for (const g of [i * 18 - 8.9, i * 18, i * 18 + 8.9]) {
      assert.equal(an(60, g), `${f}`);
      assert.equal(an(99.1, g), `T${f}`);
      assert.equal(an(106.9, g), `T${f}`);
      assert.equal(an(130, g), `${f}`);
      assert.equal(an(162.1, g), `D${f}`);
      assert.equal(an(169.9, g), `D${f}`);
      assert.equal(an(170.1, g), '0');
    }
  });
  assert.equal(an(6, 40), 'Bull');
  assert.equal(an(7, 40), '25');
  assert.equal(an(16.5, 0), '20');
});

test('Abstand zum Draht', () => {
  assert.ok(Math.abs(drahtAbstand(polar(103, 0)) - 4) < 1e-9);
  assert.ok(drahtAbstand(polar(130, 9.2)) < 0.5);
  assert.ok(drahtAbstand([0, 0]) > 6);
});

test('falsche Reihenfolge wird abgelehnt', () => {
  assert.equal(kalibriere([SCHRAEG[1], SCHRAEG[0], SCHRAEG[2], SCHRAEG[3]]), null);
  assert.equal(kalibriere([SCHRAEG[0], SCHRAEG[0], SCHRAEG[2], SCHRAEG[3]]), null);
  assert.equal(kalibriere(SCHRAEG.slice(0, 3)), null);
});

function kunstbild(breit = 0) { // gezeichnete Scheibe in Schräglage
  const width = 900, height = 1200, data = new Uint8ClampedArray(width * height * 4), k = kalibriere(SCHRAEG);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let [a, b] = bildeAb(k.zuMm, [(x + .5) / width, (y + .5) / height]);
    // Breitere Ringe: den Streifen innen am Ring wie den Ring selbst färben.
    const r = Math.hypot(a, b);
    for (const innen of [99, 162]) if (breit && r < innen && r > innen - breit) { a *= (innen + 1) / r; b *= (innen + 1) / r; }
    const f = farbeAn(a, b) ?? '#4f8fd0';
    for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = parseInt(f.slice(1 + 2 * c, 3 + 2 * c), 16);
  }
  return { data, width, height };
}

test('Feinabstimmung findet aus groben Punkten die richtigen, Verdrehung fällt auf', () => {
  const bild = kunstbild(), soll = kalibriere(SCHRAEG);
  assert.ok(farbTreffer(bild, soll.zuBild) > 0.7);
  const grob = PASSPUNKTE.map((p, i) => bildeAb(soll.zuBild, [p.mm[0] + [4, -3, 2, -4][i], p.mm[1] + [-3, 4, 4, 2][i]]));
  const r = feinabstimmung(bild, grob);
  assert.ok(r.nachher > r.vorher);
  r.punkte.forEach((p, i) => nahe(bildeAb(soll.zuMm, p), PASSPUNKTE[i].mm, 1));
  const verdreht = PASSPUNKTE.map((p) => bildeAb(soll.zuBild, polar(170, p.grad + 18)));
  assert.ok(farbTreffer(bild, kalibriere(verdreht).zuBild) < -0.3);
});

test('Feinabstimmung misst breitere Ringe mit', () => {
  const soll = kalibriere(SCHRAEG);
  const r = feinabstimmung(kunstbild(2), SCHRAEG);
  assert.ok(Math.abs(r.radien.doubleInnen - 160) < 0.7, String(r.radien.doubleInnen));
  assert.ok(Math.abs(r.radien.tripleInnen - 97) < 0.7, String(r.radien.tripleInnen));
  assert.ok(Math.abs(r.radien.tripleAussen - 107) < 0.7, String(r.radien.tripleAussen));
  r.punkte.forEach((p, i) => nahe(bildeAb(soll.zuMm, p), PASSPUNKTE[i].mm, 1));
  assert.deepEqual(feldAn(polar(97.8, 0), r.radien), { f: 20, m: 3 });
});

test('gespeicherte Kalibrierung wird in einem verschobenen, anders gezoomten Bild wiedergefunden', () => {
  const W = 600, H = 800, z = 0.8, du = 0.06, dv = -0.05;
  const alt = [[0.571, 0.233], [0.718, 0.465], [0.505, 0.611], [0.331, 0.364]];
  const neu = alt.map(([u, v]) => [(u - 0.5) * z + 0.5 + du, (v - 0.5) * z + 0.5 + dv]);
  const { zuMm } = kalibriere(neu), data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = farbeAn(...bildeAb(zuMm, [(x + 0.5) / W, (y + 0.5) / H])) ?? '#5a8cc8', i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) data[i + c] = parseInt(f.slice(1 + 2 * c, 3 + 2 * c), 16);
    data[i + 3] = 255;
  }
  const r = nachfuehren({ data, width: W, height: H }, { punkte: alt, format: 0.75 });
  assert.ok(r);
  const k = kalibriere(r.punkte);
  neu.forEach((p, i) => { const m = bildeAb(k.zuMm, p), s = PASSPUNKTE[i].mm; assert.ok(Math.hypot(m[0] - s[0], m[1] - s[1]) < 2.5); });
  assert.equal(nachfuehren({ data: new Uint8ClampedArray(W * H * 4).fill(120), width: W, height: H }, { punkte: alt, format: 0.75 }), null);
});
