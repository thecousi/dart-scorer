// Gezeichnete Scheibe in Schräglage als Kamerabild für die Tests.
import { farbeAn } from '../js/scheibe.js';
import { bauGeo } from '../js/erkennung.js';
import { RADIUS } from '../js/scheibe.js';

export const KAL = { punkte: [[0.571, 0.233], [0.718, 0.465], [0.505, 0.611], [0.331, 0.364]], radien: RADIUS };
export function szene(breite = 1200, hoehe = 1600) {
  const geo = bauGeo(KAL, breite, hoehe), { W, H } = geo, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mm = geo.zuMillimeter([x + 0.5, y + 0.5]), i = (y * W + x) * 4;
    const f = farbeAn(...mm) ?? '#101010', korn = ((x * 7 + y * 13) % 11) - 5;
    for (let c = 0; c < 3; c++) data[i + c] = parseInt(f.slice(1 + 2 * c, 3 + 2 * c), 16) * 0.85 + 12 + korn;
    data[i + 3] = 255;
  }
  return { geo, leer: { data, width: W, height: H } };
}
/** Verkleinertes Graubild, wie es die App für die Bewegungserkennung nutzt. */
export function kleinBild({ data, width: W, height: H }, f = 6) {
  const w = Math.floor(W / f), h = Math.floor(H / f), aus = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let a = 0; a < f; a += 2) for (let b = 0; b < f; b += 2) { const i = ((y * f + a) * W + x * f + b) * 4; s += data[i] + data[i + 1] * 2 + data[i + 2]; }
    aus[y * w + x] = s / (4 * Math.ceil(f / 2) ** 2);
  }
  return aus;
}
