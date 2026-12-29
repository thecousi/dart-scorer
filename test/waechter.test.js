import test from 'node:test';
import assert from 'node:assert/strict';
import { Waechter } from '../js/waechter.js';
import { polar } from '../js/geometrie.js';
import { wurfName } from '../js/spiel.js';
import { szene, kleinBild } from './szene.js';
import { zufall, kopie, malePfeil, kamera } from './kunstpfeil.js';

const { geo, leer } = szene(900, 1200);
const z = zufall(21);
const mitPfeilen = (...orte) => {
  const b = kopie(leer);
  for (const [r, g] of orte) malePfeil(b, geo, polar(r, g), { neigung: [0.05, -0.08] });
  return b;
};
const mitHand = (b) => {
  const c = kopie(b), { width: W, height: H } = c;
  for (let y = Math.floor(H * 0.3); y < H; y++) for (let x = Math.floor(W * 0.45); x < W; x++) c.data.set([205, 150, 120], (y * W + x) * 4);
  return c;
};
const T20 = [103, 0], S5 = [130, -18], T19 = [103, 198], D16 = [165, 234];

function buehne() {
  const ereignisse = [], w = new Waechter(geo, (art, d) => { if (art !== 'status' && art !== 'leer') ereignisse.push(art === 'wurf' ? wurfName(d.wurf) : art + (d.schonWeiter ? '+' : '')); });
  return {
    w, ereignisse,
    zeige(bild, bilder = 7) {
      // Zwei verrauschte Fassungen reichen und sparen Rechenzeit.
      const f = [kamera(bild, z, { wackeln: 0.3, belichtung: 0.03 }), kamera(bild, z, { wackeln: 0.3, belichtung: 0.03 })], k = f.map((x) => kleinBild(x));
      for (let i = 0; i < bilder; i++) w.tick(k[i % 2], () => f[i % 2]);
    },
  };
}

test('ganze Aufnahme: drei Pfeile, Hand, einzeln ziehen, leer', () => {
  const { zeige, ereignisse, w } = buehne();
  zeige(leer);
  zeige(mitPfeilen(T20));
  zeige(mitPfeilen(T20), 30); // Kontrolle ohne Bewegung darf nichts doppelt zählen
  zeige(mitPfeilen(T20, S5));
  zeige(mitPfeilen(T20, S5, T19));
  w.voll = true;
  assert.deepEqual(ereignisse, ['T20', '5', 'T19']);
  zeige(mitHand(mitPfeilen(T20, S5, T19)));
  zeige(mitPfeilen(S5, T19));
  zeige(mitHand(mitPfeilen(S5)));
  assert.equal(ereignisse.length, 3, 'beim Ziehen kommt kein Wurf dazu');
  zeige(leer);
  w.voll = false;
  assert.deepEqual(ereignisse, ['T20', '5', 'T19', 'gezogen']);
  zeige(mitPfeilen(D16));
  assert.equal(ereignisse.at(-1), 'D16');
});

test('alle auf einmal ziehen, auch nach weniger als drei Pfeilen', () => {
  const { zeige, ereignisse } = buehne();
  zeige(leer);
  zeige(mitPfeilen(D16));
  zeige(mitHand(leer));
  zeige(leer);
  assert.deepEqual(ereignisse, ['D16', 'gezogen']);
});

test('von Hand auf Weiter getippt: Ziehen wechselt nicht noch einmal', () => {
  const { zeige, ereignisse, w } = buehne();
  zeige(leer);
  zeige(mitPfeilen(T19));
  w.naechster();
  zeige(mitHand(mitPfeilen(T19)));
  zeige(leer);
  assert.deepEqual(ereignisse, ['T19', 'gezogen+']);
});

test('Hand vor der leeren Scheibe löst nichts aus', () => {
  const { zeige, ereignisse } = buehne();
  zeige(leer);
  zeige(mitHand(leer));
  zeige(leer);
  assert.deepEqual(ereignisse, []);
});

test('Handy verrutscht während der Aufnahme leicht: Felder bleiben richtig', () => {
  const { zeige, ereignisse } = buehne(), weg = (b, dx, dy) => {
    const c = kopie(b), { width: W, height: H } = b;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (Math.min(H - 1, Math.max(0, y - dy)) * W + Math.min(W - 1, Math.max(0, x - dx))) * 4;
      c.data.set(b.data.subarray(i, i + 4), (y * W + x) * 4);
    }
    return c;
  };
  zeige(leer);
  zeige(weg(mitPfeilen(T20), 6, -4));
  zeige(weg(mitPfeilen(T20, T19), 6, -4));
  zeige(weg(mitPfeilen(T20, T19, D16), 9, -7));
  assert.deepEqual(ereignisse, ['T20', 'T19', 'D16']);
});

test('Lichtfleck nach dem Ziehen: Scheibe gilt trotzdem als leer, kein Geisterwurf', () => {
  const { zeige, ereignisse, w } = buehne(), fleck = kopie(leer), { width: W } = leer;
  for (let y = 60; y < 90; y++) for (let x = 180; x < 260; x++) for (let c = 0; c < 3; c++) fleck.data[(y * W + x) * 4 + c] += 32;
  zeige(leer);
  zeige(mitPfeilen(D16));
  w.voll = true;
  zeige(mitHand(mitPfeilen(D16)));
  zeige(fleck);
  w.voll = false;
  zeige(fleck, 30);
  zeige(leer, 30);
  assert.deepEqual(ereignisse, ['D16', 'gezogen']);
});

test('Undo nach dem Ziehen: Der nächste Pfeil schließt die fertige Aufnahme ab', () => {
  const { zeige, ereignisse, w } = buehne();
  zeige(leer);
  w.voll = true;
  w.bereit();
  assert.match(w.text, /Weiter/);
  const alt = w.melde;
  w.melde = (art, d) => { if (art === 'gezogen') w.voll = false; alt(art, d); };
  zeige(mitPfeilen(D16));
  assert.deepEqual(ereignisse, ['gezogen', 'D16']);
});

/** Ruhiger Arm, der vom rechten Rand ins Bild ragt. */
const mitArm = (bild) => {
  const b = kopie(bild), { width: W, height: H } = b, y0 = Math.floor(H * 0.55);
  for (let y = y0; y < y0 + 60; y++) for (let x = Math.floor(W * 0.72); x < W; x++) b.data.set([190, 140, 110], (y * W + x) * 4);
  return b;
};

test('Arm steht ruhig am Bildrand: kein Wurf, danach zählt der echte Pfeil', () => {
  const { zeige, ereignisse } = buehne();
  zeige(leer);
  zeige(mitArm(leer), 20);
  zeige(leer);
  zeige(mitPfeilen(T20));
  assert.deepEqual(ereignisse, ['T20']);
});

test('Arm bleibt lange im Bild und geht wieder: kein Wurf, nichts geht verloren', () => {
  const { zeige, ereignisse } = buehne();
  zeige(leer);
  zeige(mitPfeilen(T20));
  zeige(mitArm(mitPfeilen(T20)), 100);
  zeige(mitPfeilen(T20), 12);
  zeige(mitPfeilen(T20, T19));
  assert.deepEqual(ereignisse, ['T20', 'T19']);
});

test('Steckender Pfeil wackelt: kein neuer Wurf', () => {
  const { zeige, ereignisse } = buehne(), schief = (n) => { const b = kopie(leer); malePfeil(b, geo, polar(...T20), { neigung: n }); return b; };
  zeige(leer);
  zeige(schief([0.05, -0.05]));
  zeige(schief([0.09, -0.02]), 20);
  zeige(schief([0.06, -0.07]), 20);
  assert.deepEqual(ereignisse, ['T20']);
});
