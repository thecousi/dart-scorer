import test from 'node:test';
import assert from 'node:assert/strict';
import { neuesSpiel, wirf, weiter, aendere, undo, berechne, average, finishQuote, einPfeilFinish, FEHLWURF } from '../js/spiel.js';
import { checkout } from '../js/checkout.js';

const w = (t) => {
  if (t === '0') return FEHLWURF;
  if (t === 'Bull') return { f: 25, m: 2 };
  const m = { D: 2, T: 3 }[t[0]];
  return m ? { f: +t.slice(1), m } : { f: +t, m: 1 };
};
const wirfAlle = (s, text) => text.split(' ').forEach((t) => (t === '|' ? weiter(s) : assert.ok(wirf(s, w(t)))));
const spiel = (o = {}) => neuesSpiel({ spieler: ['A', 'B'], start: 301, ...o });

test('zählt herunter und wechselt nach drei Pfeilen', () => {
  const s = spiel({ start: 501 });
  wirfAlle(s, 'T20 T20 T20');
  let b = berechne(s);
  assert.equal(b.rest[0], 321);
  assert.equal(b.aktuell.fertig, true);
  assert.equal(b.dran, 0, 'bleibt beim Spieler, bis die Pfeile gezogen sind');
  weiter(s);
  assert.equal(berechne(s).dran, 1);
  wirfAlle(s, '20 5 1 7');
  b = berechne(s);
  assert.deepEqual(b.rest, [314, 475], 'vierter Pfeil gehört dem nächsten Spieler');
});

test('weniger als drei Pfeile: fehlende zählen 0', () => {
  const s = spiel();
  wirfAlle(s, 'T20 |');
  const b = berechne(s);
  assert.equal(b.rest[0], 241);
  assert.equal(b.dran, 1);
  assert.equal(average(b.statistik[0]), 60);
});

for (const [name, wurf, doubleOut, ausgang] of [
  ['Double Out: Rest 1 ist überworfen', 'D20 | | 19', true, 'bust'],
  ['Double Out: unter 0 ist überworfen', 'T20', true, 'bust'],
  ['Double Out: 0 ohne Double ist überworfen', '20 | | 20', true, 'bust'],
  ['Double Out: Double beendet', 'D20', true, 'sieg'],
  ['Single Out: Rest 1 ist erlaubt', '20 19', false, 'offen'],
  ['Single Out: Single beendet', '20 20', false, 'sieg'],
  ['Single Out: unter 0 ist überworfen', 'T20', false, 'bust'],
]) {
  test(name, () => {
    // 301 - 180 - 81 = 40 Rest
    const s = spiel({ doubleOut });
    wirfAlle(s, 'T20 T20 T20 | | T20 20 1 | |');
    assert.equal(berechne(s).rest[0], 40);
    if (wurf === 'D20 | | 19') {
      wirfAlle(s, '20 19');
    } else if (wurf === '20 | | 20') {
      wirfAlle(s, '20 20');
    } else wirfAlle(s, wurf);
    const b = berechne(s);
    assert.equal(b.aktuell.ausgang, ausgang);
    if (ausgang === 'bust') assert.equal(b.rest[0], 40, 'Rest wie vor der Aufnahme');
  });
}

test('Bull zählt als Double', () => {
  const s = spiel();
  wirfAlle(s, 'T20 T20 T20 | | T20 11 0 | | Bull');
  assert.equal(berechne(s).sieger, 0);
});

test('nach dem Sieg nimmt das Spiel keine Würfe mehr an, Undo öffnet es wieder', () => {
  const s = spiel({ doubleOut: false });
  wirfAlle(s, 'T20 T20 T20 | | T20 T20 1');
  assert.equal(berechne(s).sieger, 0);
  assert.equal(wirf(s, w('20')), false);
  assert.equal(weiter(s), false);
  undo(s);
  const b = berechne(s);
  assert.equal(b.sieger, null);
  assert.equal(b.rest[0], 1);
});

const legFuer = (s) => { // wer dran ist, gewinnt das Leg in zwei Aufnahmen
  const p = berechne(s).dran, n = s.regeln.spieler.length;
  wirfAlle(s, 'T20 T20 T20 |');
  for (let i = 1; i < n; i++) weiter(s);
  assert.equal(berechne(s).dran, p);
  wirfAlle(s, 'T20 T20 1');
};

test('Anwurf wechselt je Leg und je Set', () => {
  const s = neuesSpiel({ spieler: ['A', 'B', 'C'], start: 301, doubleOut: false, legs: 2, sets: 2 });
  const start = [];
  for (let i = 0; i < 4; i++) {
    start.push(berechne(s).dran);
    legFuer(s);
    const vorhergesagt = berechne(s).naechster;
    weiter(s);
    assert.equal(berechne(s).dran, vorhergesagt);
  }
  assert.deepEqual(start, [0, 1, 2, 0]);
  const b = berechne(s);
  assert.deepEqual(b.sets, [1, 0, 0], 'A gewinnt Leg 1 und 4');
  assert.deepEqual(b.legs, [0, 0, 0]);
  assert.equal(b.satz, 1);
  assert.equal(b.dran, 1, 'Set 2 beginnt B');
  assert.deepEqual(b.rest, [301, 301, 301]);
});

test('Undo nimmt jede Aktion einzeln bis zum Anfang zurück', () => {
  const s = spiel();
  const staende = [structuredClone(s.aufnahmen)];
  const tue = (f) => { f(); staende.push(structuredClone(s.aufnahmen)); };
  tue(() => wirf(s, w('20')));
  tue(() => wirf(s, w('T19')));
  tue(() => weiter(s));
  tue(() => weiter(s));
  tue(() => aendere(s, 0, 0, w('D20')));
  tue(() => wirf(s, w('5')));
  tue(() => wirf(s, w('5')));
  tue(() => wirf(s, w('5')));
  tue(() => wirf(s, w('1')));
  tue(() => aendere(s, 2, 1, null));
  while (staende.length > 1) {
    assert.deepEqual(s.aufnahmen, staende.pop());
    assert.equal(undo(s), true);
  }
  assert.deepEqual(s.aufnahmen, []);
  assert.equal(undo(s), false);
});

test('Ändern rechnet alles Spätere neu', () => {
  const s = spiel({ start: 501 });
  wirfAlle(s, '20 20 20 | 1 1 1 | 20 20 20');
  assert.equal(aendere(s, 0, 1, w('T20')).verworfen, 0);
  assert.equal(berechne(s).rest[0], 501 - 100 - 60);
  aendere(s, 0, 2, null);
  assert.equal(berechne(s).rest[0], 501 - 80 - 60);
  aendere(s, 0, 2, w('5'));
  assert.equal(berechne(s).rest[0], 501 - 85 - 60);
});

test('Ändern, das ein Leg-Ende verschiebt, verwirft die Aufnahmen danach', () => {
  const s = spiel({ doubleOut: false, legs: 2 });
  legFuer(s);
  wirfAlle(s, '| 20 20 20 | 5');
  const vorher = structuredClone(s.aufnahmen);
  assert.equal(aendere(s, 2, 2, w('0'), true).verworfen, 2);
  assert.deepEqual(s.aufnahmen, vorher, 'Prüfen ändert nichts');
  aendere(s, 2, 2, w('0'));
  let b = berechne(s);
  assert.equal(b.rest[0], 1);
  assert.equal(b.legs[0], 0);
  assert.equal(b.dran, 1);
  undo(s);
  assert.deepEqual(s.aufnahmen, vorher);
  b = berechne(s);
  assert.equal(b.legs[0], 1);
});

test('Ändern in Überwerfen und zurück', () => {
  const s = spiel();
  wirfAlle(s, 'T20 T20 T20 | | 20 20 20');
  aendere(s, 2, 0, w('T20'));
  aendere(s, 2, 1, w('T20'));
  let b = berechne(s);
  assert.equal(b.aktuell.ausgang, 'bust');
  assert.equal(b.aktuell.wuerfe[2].zaehlt, false);
  assert.equal(b.rest[0], 121);
  aendere(s, 2, 1, w('1'));
  assert.equal(berechne(s).rest[0], 40);
});

test('Statistik: Average, Finish-Quote, bestes Leg', () => {
  const s = spiel();
  wirfAlle(s, 'T20 T20 T20 | | T20 20 1 | | 0 D20');
  const st = berechne(s).statistik[0];
  assert.equal(st.pfeile, 8);
  assert.equal(st.punkte, 301);
  assert.equal(st.max180, 1);
  assert.equal(finishQuote(st), 50);
  assert.equal(st.bestesLeg, 8);
  assert.equal(st.hoechstesFinish, 40);
});

test('Checkout Double Out: jeder Vorschlag geht auf, Unmögliches bleibt leer', () => {
  const unmoeglich = [];
  for (let r = 2; r <= 180; r++) {
    const weg = checkout(r, 3, true);
    if (!weg) { unmoeglich.push(r); continue; }
    assert.equal(weg.reduce((a, x) => a + x.f * x.m, 0), r);
    assert.equal(weg.at(-1).m, 2);
  }
  assert.deepEqual(unmoeglich, [159, 162, 163, 165, 166, 168, 169, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180]);
  assert.equal(checkout(1, 3, true), null);
  assert.equal(checkout(100, 1, true), null);
});

test('Checkout Single Out geht auf', () => {
  for (let r = 1; r <= 180; r++) for (const n of [1, 2, 3]) {
    const weg = checkout(r, n, false);
    if (!weg) continue;
    assert.ok(weg.length <= n);
    assert.equal(weg.reduce((a, x) => a + x.f * x.m, 0), r);
  }
  for (let r = 1; r <= 60; r++) assert.equal(!!checkout(r, 1, false), einPfeilFinish(r, false), `Rest ${r}`);
});
