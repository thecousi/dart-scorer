// Zeichnet künstliche Pfeile perspektivisch richtig in ein Bild (nur für Tests).
export function zufall(saat) {
  let s = saat % 2147483647 || 1;
  const z = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 5; i++) z();
  return z;
}
export const PFEILE = [
  { barrel: [150, 150, 155], schaft: [30, 30, 32], flight: [200, 30, 40] },
  { barrel: [60, 60, 62], schaft: [20, 20, 22], flight: [25, 25, 28] },
  { barrel: [175, 170, 160], schaft: [220, 220, 220], flight: [40, 90, 200] },
  { barrel: [120, 110, 80], schaft: [60, 60, 60], flight: [235, 235, 235] },
];
export const kopie = (b) => ({ data: new Uint8ClampedArray(b.data), width: b.width, height: b.height });

/** mm: Einstich, neigung: [seitlich, hoch] als Steigung, licht: Schattenversatz je mm Höhe. */
export function malePfeil(bild, geo, mm, { neigung = [0, 0], art = PFEILE[0], licht = [0.25, 0.5], schatten = 0.7 } = {}) {
  const { data, width: W, height: H } = bild;
  const p = (z) => geo.raum(mm[0] + neigung[0] * z, mm[1] + neigung[1] * z, z);
  const s = (z) => geo.zuPixel([mm[0] + (neigung[0] + licht[0]) * z, mm[1] + (neigung[1] + licht[1]) * z]);
  const [ax, ay] = geo.zuPixel([mm[0], mm[1] - 10]), [bx, by] = geo.zuPixel([mm[0], mm[1] + 10]);
  const pxMm = Math.hypot(ax - bx, ay - by) / 20;
  const strecke = (a, b, r0, r1, male) => {
    const r = Math.max(r0, r1) + 1.5, l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); y <= Math.min(H - 1, Math.max(a[1], b[1]) + r); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); x <= Math.min(W - 1, Math.max(a[0], b[0]) + r); x++) {
        const t = Math.min(1, Math.max(0, ((x + .5 - a[0]) * (b[0] - a[0]) + (y + .5 - a[1]) * (b[1] - a[1])) / l2));
        const d = Math.hypot(x + .5 - a[0] - t * (b[0] - a[0]), y + .5 - a[1] - t * (b[1] - a[1]));
        const deck = Math.min(1, Math.max(0, r0 + (r1 - r0) * t - d + 0.5));
        if (deck > 0) male((y * W + x) * 4, deck, d / Math.max(r0, r1));
      }
    }
  };
  if (schatten < 1) {
    const dunkel = new Float32Array(W * H);
    const m = (r) => (i, deck) => { dunkel[i / 4] = Math.max(dunkel[i / 4], deck * r); };
    strecke(s(0), s(35), 1 * pxMm, 1.2 * pxMm, m(1));
    strecke(s(35), s(85), 3 * pxMm, 3 * pxMm, m(.9));
    strecke(s(85), s(120), 2.5 * pxMm, 2.5 * pxMm, m(.7));
    strecke(s(120), s(155), 14 * pxMm, 14 * pxMm, m(.6));
    for (let i = 0; i < W * H; i++) if (dunkel[i]) for (let c = 0; c < 3; c++) data[i * 4 + c] *= 1 - dunkel[i] * (1 - schatten);
  }
  const farbe = (f) => (i, deck, rand) => {
    const hell = 1.15 - 0.5 * rand;
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * (1 - deck) + f[c] * hell * deck;
  };
  // Flight als zwei gekreuzte Flächen, von vorne nach hinten übermalt
  for (const [dx, dy] of [[0, 1], [1, 0]]) for (let q = -18; q <= 18; q += 1.5) {
    const f = (z) => geo.raum(mm[0] + neigung[0] * z + dx * q, mm[1] + neigung[1] * z + dy * q, z);
    strecke(f(118 + Math.abs(q) * .6), f(155), 1.1 * pxMm, 1.1 * pxMm, farbe(art.flight.map((v) => v * (dx ? .8 : 1))));
  }
  strecke(p(82), p(125), 2.4 * pxMm, 2.4 * pxMm, farbe(art.schaft));
  strecke(p(33), p(83), 3.4 * pxMm, 3.4 * pxMm, farbe(art.barrel));
  strecke(p(0), p(34), 0.3 * pxMm, 1.2 * pxMm, farbe([150, 150, 150]));
}

/** Belichtung, Farbstich, Rauschen und leichtes Wackeln wie bei einer Handykamera. */
export function kamera(bild, z, { rauschen = 3, wackeln = 0.4, belichtung = 0.08 } = {}) {
  const { data: a, width: W, height: H } = bild, aus = kopie(bild), b = aus.data;
  const g = 1 + (z() * 2 - 1) * belichtung, farbe = [0, 1, 2].map(() => g * (1 + (z() * 2 - 1) * 0.02));
  const dx = z() * wackeln, dy = z() * wackeln;
  const rausch = Float32Array.from({ length: 65521 }, () => (z() + z() + z() - 1.5) * 2 * rauschen); // Tabelle statt Einzelwürfe
  let ri = Math.floor(z() * 65521);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) for (let c = 0; c < 3; c++) {
    const i = (y * W + x) * 4 + c;
    const v = (a[i] * (1 - dx) + a[i + 4] * dx) * (1 - dy) + (a[i + W * 4] * (1 - dx) + a[i + W * 4 + 4] * dx) * dy;
    b[i] = v * farbe[c] + rausch[ri = (ri + 1) % 65521];
  }
  return aus;
}
