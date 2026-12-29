// Pfeilerkennung: vergleicht zwei Bilder der Scheibe und sucht die Spitze des neuen Pfeils.
// Reine Rechnung ohne Browser-Funktionen. Bilder sind { data, width, height } wie ImageData.
import { kalibriere, bildeAb, polar, feldAn, drahtAbstand } from './geometrie.js';

const AUSSCHNITT_MM = 235; // Umkreis um die Scheibenmitte, der untersucht wird
const MAX_SEITE = 1150;

/**
 * Alles, was sich aus der Kalibrierung für ein Kamerabild ergibt:
 * Bildausschnitt, Umrechnung im Ausschnitt und die Lage der Kamera im Raum.
 */
export function bauGeo(kal, breite, hoehe) {
  const k = kalibriere(kal.punkte);
  if (!k) return null;
  const ecken = Array.from({ length: 72 }, (_, i) => bildeAb(k.zuBild, polar(AUSSCHNITT_MM, i * 5)));
  const grenze = (i, f, mal) => Math.min(mal, Math.max(0, Math.round(f(...ecken.map((e) => e[i])) * mal)));
  const x = grenze(0, Math.min, breite), y = grenze(1, Math.min, hoehe);
  const w = grenze(0, Math.max, breite) - x, h = grenze(1, Math.max, hoehe) - y;
  if (w < 60 || h < 60) return null;
  const s = Math.min(1, MAX_SEITE / Math.max(w, h));
  const W = Math.round(w * s), H = Math.round(h * s);
  const innen = kalibriere(kal.punkte.map(([u, v]) => [(u * breite - x) / w, (v * hoehe - y) / h]));
  const projiziere = kameraLage(k.zuBild, breite, hoehe);
  return {
    ausschnitt: { x, y, w, h }, W, H, R: kal.radien, ...innen,
    zuPixel: (mm) => { const [u, v] = bildeAb(innen.zuBild, mm); return [u * W, v * H]; },
    zuMillimeter: ([px, py]) => bildeAb(innen.zuMm, [px / W, py / H]),
    /** Punkt im Raum, z = Abstand vor der Scheibe in mm. */
    raum: (mx, my, z) => { const [a, b] = projiziere(mx, my, z); return [(a - x) * s, (b - y) * s]; },
  };
}

/** Lage der Kamera aus der Entzerrung, unter der Annahme quadratischer Pixel und mittiger Optik. */
function kameraLage(h, b, hh) {
  const c = [0, 1, 2].map((i) => [b * h[i] - b / 2 * h[6 + i], hh * h[3 + i] - hh / 2 * h[6 + i], h[6 + i]]);
  const [h1, h2, h3] = c;
  // 1/f² aus: beide Achsen der Scheibe stehen senkrecht aufeinander und sind gleich lang.
  const a1 = h1[0] * h2[0] + h1[1] * h2[1], b1 = h1[2] * h2[2];
  const a2 = h1[0] ** 2 + h1[1] ** 2 - h2[0] ** 2 - h2[1] ** 2, b2 = h1[2] ** 2 - h2[2] ** 2;
  let f = Math.sqrt(-(a1 * a1 + a2 * a2) / (a1 * b1 + a2 * b2));
  const seite = Math.max(b, hh);
  if (!(f > 0.5 * seite && f < 8 * seite)) f = 1.3 * seite;
  const strahl = (v) => [v[0] / f, v[1] / f, v[2]];
  let [r1, r2, t] = [strahl(h1), strahl(h2), strahl(h3)];
  const l = 2 / (Math.hypot(...r1) + Math.hypot(...r2)) * Math.sign(t[2]);
  [r1, r2, t] = [r1, r2, t].map((v) => v.map((z) => z * l));
  const rein = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  return (x, y, z) => {
    const q = [0, 1, 2].map((i) => r1[i] * x + r2[i] * y - rein[i] * z + t[i]);
    return [f * q[0] / q[2] + b / 2, f * q[1] / q[2] + hh / 2];
  };
}

/** Bild aus der alten Lage der Scheibe in die neue umrechnen. */
export function umrechnen(bild, alt, neu) {
  const { W, H } = neu, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = alt.zuPixel(neu.zuMillimeter([x + 0.5, y + 0.5]));
    const fx = Math.max(0, Math.min(bild.width - 1.001, u - 0.5)), fy = Math.max(0, Math.min(bild.height - 1.001, v - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), a = fx - x0, b = fy - y0, k = (y0 * bild.width + x0) * 4, i = (y * W + x) * 4, z = bild.width * 4;
    for (let c = 0; c < 3; c++) data[i + c] = (bild.data[k + c] * (1 - a) + bild.data[k + 4 + c] * a) * (1 - b) + (bild.data[k + z + c] * (1 - a) + bild.data[k + z + 4 + c] * a) * b;
    data[i + 3] = 255;
  }
  return { data, width: W, height: H };
}

function median(werte) {
  werte.sort((a, b) => a - b);
  return werte.length ? werte[werte.length >> 1] : 0;
}

/** Um wie viele Pixel ist b gegen a verrutscht (Scheibe oder Handy leicht bewegt)? */
function verschiebung(a, b, W, H, weit = 12) {
  const stellen = [];
  for (let y = 14; y < H - 14; y += 6) for (let x = 14 + (y % 5); x < W - 14; x += 7) {
    const i = (y * W + x) * 4 + 1;
    const g = Math.abs(a[i + 8] - a[i - 8]) + Math.abs(a[i + W * 8] - a[i - W * 8]);
    if (g > 60) stellen.push(i);
  }
  if (stellen.length < 200) return [0, 0];
  const schritt = Math.max(1, Math.floor(stellen.length / 3000)), q = [];
  for (let k = 0; k < stellen.length; k += schritt) if (a[stellen[k]] > 60) q.push(b[stellen[k]] / a[stellen[k]]);
  const gewinn = q.length > 50 ? median(q) : 1;
  const kosten = (dx, dy) => {
    let s = 0;
    for (let k = 0; k < stellen.length; k += schritt) s += Math.min(40, Math.abs(b[stellen[k] + (dy * W + dx) * 4] - a[stellen[k]] * gewinn));
    return s;
  };
  let best = [0, 0], min = kosten(0, 0) * 0.97; // im Zweifel nicht verschieben
  // Erst grob, dann auf den Pixel genau.
  const suche = (mx, my, r, s) => {
    for (let dy = my - r; dy <= my + r; dy += s) for (let dx = mx - r; dx <= mx + r; dx += s) {
      const k = kosten(dx, dy);
      if (k < min) { min = k; best = [dx, dy]; }
    }
  };
  suche(0, 0, 1, 1);
  suche(0, 0, weit, 2);
  suche(...best, 1, 1);
  return best;
}

/** Bild um ganze Pixel verschoben, damit es wieder auf dem alten liegt. */
function verschoben(b, W, H, dx, dy) {
  const aus = new Uint8ClampedArray(b.length);
  for (let y = 0; y < H; y++) {
    const q = Math.min(H - 1, Math.max(0, y + dy));
    for (let x = 0; x < W; x++) {
      const p = (q * W + Math.min(W - 1, Math.max(0, x + dx))) * 4, i = (y * W + x) * 4;
      aus[i] = b[p]; aus[i + 1] = b[p + 1]; aus[i + 2] = b[p + 2]; aus[i + 3] = 255;
    }
  }
  return aus;
}

/**
 * Unterschied zweier Bilder, 0–255 je Pixel. Gleicht vorher Helligkeit und Farbstich aus
 * (Safari regelt die Belichtung ständig nach), auch örtlich, und verzeiht 1 Pixel Wackeln.
 */
export function unterschied(vorher, nachher) {
  const { width: W, height: H, data: a } = vorher;
  const [vx, vy] = verschiebung(a, nachher.data, W, H);
  const b = vx || vy ? verschoben(nachher.data, W, H, vx, vy) : nachher.data;
  const n = W * H, soll = new Int16Array(n * 3);
  const KX = 7, KY = 9;
  for (let c = 0; c < 3; c++) {
    const q = [];
    for (let i = 0; i < n; i += 37) if (a[i * 4 + c] > 60 && a[i * 4 + c] < 235 && b[i * 4 + c] < 250) q.push(b[i * 4 + c] / a[i * 4 + c]);
    const gewinn = q.length > 50 ? median(q) : 1;
    const kachel = [];
    for (let ky = 0; ky < KY; ky++) for (let kx = 0; kx < KX; kx++) {
      const d = [];
      const x1 = Math.floor((kx + 1) * W / KX), y1 = Math.floor((ky + 1) * H / KY);
      for (let y = Math.floor(ky * H / KY); y < y1; y += 5) for (let x = Math.floor(kx * W / KX); x < x1; x += 5) {
        const i = (y * W + x) * 4 + c;
        d.push(b[i] - a[i] * gewinn);
      }
      kachel.push(Math.max(-25, Math.min(25, median(d))));
    }
    for (let y = 0; y < H; y++) {
      const fy = Math.max(0, Math.min(KY - 1.001, (y + 0.5) / H * KY - 0.5)), y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < W; x++) {
        const fx = Math.max(0, Math.min(KX - 1.001, (x + 0.5) / W * KX - 0.5)), x0 = Math.floor(fx), tx = fx - x0;
        const k = y0 * KX + x0;
        const v = (kachel[k] * (1 - tx) + kachel[k + 1] * tx) * (1 - ty) + (kachel[k + KX] * (1 - tx) + kachel[k + KX + 1] * tx) * ty;
        const i = y * W + x;
        soll[i * 3 + c] = a[i * 4 + c] * gewinn + v;
      }
    }
  }
  const D = new Uint8Array(n), dunkel = new Uint8Array(n), bunt = new Uint8Array(n), heller = new Uint8Array(n), nachbarn = Int32Array.of(0, 1, -1, W, -W);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, r = b[i * 4], g = b[i * 4 + 1], bl = b[i * 4 + 2];
    // Abstand zum Farbbereich der Nachbarpixel: An Drähten und Kanten bleibt Wackeln so folgenlos.
    const m = i * 3;
    // Schwarze Felder: Ein schwarzer Pfeil hebt sich dort kaum ab.
    if (soll[m] < 75 && soll[m + 1] < 75 && soll[m + 2] < 75) dunkel[i] = 1;
    if (Math.max(soll[m] - soll[m + 1], soll[m + 1] - soll[m]) > 45) bunt[i] = 1; // rote und grüne Felder
    let min = Math.max(Math.abs(r - soll[m]), Math.abs(g - soll[m + 1]), Math.abs(bl - soll[m + 2]));
    if (min <= 10) { D[i] = min; continue; } // der Normalfall, spart fast die ganze Rechenzeit
    min = 0;
    for (let c = 0; c < 3; c++) {
      const v = b[i * 4 + c];
      let lo = 999, hi = -999;
      for (let k = 0; k < 5; k++) { const s = soll[(i + nachbarn[k]) * 3 + c]; if (s < lo) lo = s; if (s > hi) hi = s; }
      const d = v < lo ? lo - v : v > hi ? v - hi : 0;
      if (d > min) min = d;
    }
    if (min > 12) {
      // Schatten: dieselbe Farbe, nur gleichmäßig dunkler. Es zählt dann nur, was davon abweicht.
      const j = i * 3, s0 = soll[j], s1 = soll[j + 1], s2 = soll[j + 2];
      const q = (r * s0 + g * s1 + bl * s2) / (s0 * s0 + s1 * s1 + s2 * s2 + 1);
      if (q > 0.38 && q < 1) {
        const rest = Math.max(Math.abs(r - q * s0), Math.abs(g - q * s1), Math.abs(bl - q * s2));
        min = Math.min(min, rest * 1.3);
      }
    }
    D[i] = min;
    if (r > soll[m] + 8 && g > soll[m + 1] + 8 && bl > soll[m + 2] + 4) heller[i] = 1;
  }
  // Rauschen schätzen, damit dunkle Räume keine Fehlalarme auslösen.
  const probe = [];
  for (let i = 0; i < n; i += 41) probe.push(D[i]);
  probe.sort((p, q) => p - q);
  const schwelle = Math.max(20, Math.min(45, probe[Math.floor(probe.length * 0.85)] * 2.5));
  // Auf Schwarz ist das Signal schwach, aber zusammenhängend: über 5 × 5 dunkle Pixel gemittelt sticht es heraus.
  const glatt = glaetten(D, dunkel, W, H), dp = [];
  for (let i = 0; i < n; i += 23) if (dunkel[i]) dp.push(glatt[i]);
  const grenze = dp.length > 200 ? Math.max(8, Math.min(20, median(dp) * 2.2)) : 255;
  const maske = new Uint8Array(n);
  let anzahl = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (glatt[i] > grenze) { maske[i] = 1; anzahl++; continue; }
    if (D[i] <= schwelle) continue;
    let nah = 0;
    for (let dy = -W; dy <= W; dy += W) for (let dx = -1; dx <= 1; dx++) if (D[i + dy + dx] > schwelle) nah++;
    if (nah >= 4) { maske[i] = 1; anzahl++; }
  }
  return { D, maske, bunt, heller, dunkel, glatt, grenze, schwelle, anteil: anzahl / n, W, H, verschoben: [vx, vy] };
}

/** Mittel von D über die dunklen Pixel im Umkreis, 0 auf hellem Grund. */
function glaetten(D, dunkel, W, H) {
  const S = new Uint32Array((W + 1) * (H + 1)), N = new Uint32Array((W + 1) * (H + 1)), aus = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0, s = 0, z = 0; x < W; x++) {
    const i = y * W + x, k = (y + 1) * (W + 1) + x + 1;
    if (dunkel[i]) { s += Math.min(60, D[i]); z++; }
    S[k] = S[k - W - 1] + s;
    N[k] = N[k - W - 1] + z;
  }
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (!dunkel[y * W + x]) continue;
    const a = (y - 2) * (W + 1) + x - 2, b = (y + 3) * (W + 1) + x - 2, z = N[b + 5] - N[b] - N[a + 5] + N[a];
    if (z >= 8) aus[y * W + x] = (S[b + 5] - S[b] - S[a + 5] + S[a]) / z;
  }
  return aus;
}

/** Zusammenhängende Flecken der Maske, größter zuerst. */
function flecken({ maske, W, H }, mindestens) {
  const gesehen = new Uint8Array(maske.length), liste = [];
  for (let s = 0; s < maske.length; s++) {
    if (!maske[s] || gesehen[s]) continue;
    const punkte = [s];
    gesehen[s] = 1;
    for (let k = 0; k < punkte.length; k++) {
      const p = punkte[k], px = p % W;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const q = p + dy * W + dx;
        if (q >= 0 && q < W * H && Math.abs((q % W) - px) <= 2 && maske[q] && !gesehen[q]) { gesehen[q] = 1; punkte.push(q); }
      }
    }
    if (punkte.length >= mindestens) liste.push(punkte);
  }
  return liste.sort((p, q) => q.length - p.length);
}

/** Längster fast lückenloser Lauf in einer Reihe belegter Abschnitte. */
function lauf(belegt, luecke) {
  let best = { summe: 0, von: 0, bis: 0 }, von = -1, bis = -1, summe = 0;
  for (let i = 0; i < belegt.length; i++) {
    if (!belegt[i]) continue;
    if (von < 0 || i - bis > luecke) { von = i; summe = 0; }
    bis = i;
    summe++;
    if (summe > best.summe) best = { summe, von, bis };
  }
  return best;
}

/**
 * Sucht im Unterschied zweier Bilder einen Pfeil.
 * Ergebnis: { art: 'nichts' | 'verdeckt' | 'fremd' | 'unklar' | 'pfeil', ... }
 * 'fremd': Licht, Schatten, Arm oder Ähnliches, jedenfalls kein Pfeil.
 * Bei 'pfeil': spitze (Pixel), mm, wurf { f, m }, sicher (true/false), grund.
 */
export function findePfeil(diff, geo) {
  const { D, W, H, schwelle, anteil } = diff;
  if (anteil > 0.09) return { art: 'verdeckt', anteil };
  // Größe eines Millimeters in Pixeln, senkrecht zur stärksten Verkürzung.
  const [ax, ay] = geo.zuPixel([0, -100]), [bx, by] = geo.zuPixel([0, 100]);
  const pxMm = Math.hypot(ax - bx, ay - by) / 200;
  const teile = flecken(diff, Math.max(10, 6 * pxMm * pxMm));
  const flaeche = teile.reduce((s, t) => s + t.length, 0) / (pxMm * pxMm);
  // Ein Pfeil hat immer deutlich veränderte Stellen (Flight, Schaft, heller Untergrund). Lichtflecken nicht.
  let stark = 0;
  for (const t of teile) for (const p of t) if (D[p] > 50) stark++;
  if (flaeche < 60 || stark < 30 * pxMm * pxMm) return { art: 'nichts', anteil, flaeche };

  // Erwartete Richtung: Pfeile stehen ungefähr senkrecht aus der Scheibe.
  const punkte = teile.flat();
  const schwer = teile[0].reduce((s, p) => [s[0] + p % W, s[1] + Math.floor(p / W)], [0, 0]).map((v) => v / teile[0].length);
  const mitte = geo.zuMillimeter(schwer);
  const fuss = geo.raum(mitte[0], mitte[1], 0), kopf = geo.raum(mitte[0], mitte[1], 130);
  const basis = Math.atan2(kopf[1] - fuss[1], kopf[0] - fuss[0]);
  const laenge = Math.hypot(kopf[0] - fuss[0], kopf[1] - fuss[1]);

  // Gerade mit der längsten Abdeckung. t läuft vom Flight (klein) zur Spitze (groß).
  const TB = 4, OB = 3, schritt = Math.max(1, Math.floor(punkte.length / 4000));
  const luecke = Math.ceil(16 * pxMm / TB);
  let best = null;
  for (let grad = -40; grad <= 40; grad += 2) {
    const w = basis + grad * Math.PI / 180, ux = -Math.cos(w), uy = -Math.sin(w);
    let tMin = Infinity, tMax = -Infinity, oMin = Infinity, oMax = -Infinity;
    for (let i = 0; i < punkte.length; i += schritt) {
      const x = punkte[i] % W, y = Math.floor(punkte[i] / W), t = x * ux + y * uy, o = -x * uy + y * ux;
      if (t < tMin) tMin = t; if (t > tMax) tMax = t; if (o < oMin) oMin = o; if (o > oMax) oMax = o;
    }
    const nt = Math.floor((tMax - tMin) / TB) + 1, no = Math.floor((oMax - oMin) / OB) + 1;
    const feld = new Uint8Array(nt * no);
    for (let i = 0; i < punkte.length; i += schritt) {
      const x = punkte[i] % W, y = Math.floor(punkte[i] / W);
      feld[Math.floor((-x * uy + y * ux - oMin) / OB) * nt + Math.floor((x * ux + y * uy - tMin) / TB)] = 1;
    }
    // Schmale Stellen (Spitze, Barrel, Schaft) zählen voll, der breite Flight kaum.
    const summe = new Uint16Array(nt * (no + 1));
    for (let o = 0; o < no; o++) for (let t = 0; t < nt; t++) summe[(o + 1) * nt + t] = summe[o * nt + t] + feld[o * nt + t];
    const rand = Math.ceil(11 * pxMm / OB), schmal = Math.ceil(9 * pxMm / OB);
    for (let o = 0; o < no; o++) {
      const belegt = new Uint8Array(nt);
      for (let t = 0; t < nt; t++) belegt[t] = summe[Math.min(no, o + 2) * nt + t] > summe[Math.max(0, o - 1) * nt + t] ? 1 : 0;
      const l = lauf(belegt, luecke);
      let guete = 0;
      for (let t = l.von; t <= l.bis; t++) if (belegt[t]) guete += summe[Math.min(no, o + rand + 1) * nt + t] - summe[Math.max(0, o - rand) * nt + t] <= schmal ? 1 : 0.25;
      guete *= 1 - Math.abs(grad) * 0.004;
      if (!best || guete > best.guete) best = { guete, grad, ux, uy, o0: oMin + (o + 0.5) * OB, t0: tMin + l.von * TB, t1: tMin + (l.bis + 1) * TB, summe: l.summe * TB };
    }
  }
  if (best.summe < Math.min(0.28 * laenge, 24 * pxMm)) return { art: 'unklar', anteil, flaeche };

  // Achse verfeinern: Schwerpunkte der schmalen Abschnitte (Barrel, Schaft, Spitze, nicht Flight).
  let { ux, uy, o0, t0, t1 } = best;
  const breit = 5.5 * pxMm;
  for (let runde = 0; runde < 3; runde++) {
    const n = Math.ceil((t1 - t0) / TB) + 1, s = Array.from({ length: n }, () => [0, 0, 0]);
    for (const p of punkte) {
      const x = p % W, y = Math.floor(p / W), t = x * ux + y * uy, o = -x * uy + y * ux - o0;
      if (Math.abs(o) > breit * [1.7, 1.3, 1][runde] || t < t0 || t > t1) continue;
      const k = s[Math.floor((t - t0) / TB)], g = 1;
      k[0] += g; k[1] += g * o; k[2] += g * o * o;
    }
    let sw = 0, st = 0, so = 0, stt = 0, sto = 0;
    s.forEach(([g, go, goo], i) => {
      if (!g) return;
      const m = go / g, streu = Math.sqrt(Math.max(0, goo / g - m * m));
      if (streu > breit * 0.5) return;
      const t = (i + 0.5) * TB, w = 1 + i / n; // zur Spitze hin stärker gewichten
      sw += w; st += w * t; so += w * m; stt += w * t * t; sto += w * t * m;
    });
    const nenner = sw * stt - st * st;
    if (sw < 4 || Math.abs(nenner) < 1e-6) break;
    const steig = Math.max(-0.4, Math.min(0.4, (sw * sto - st * so) / nenner)), ab = (so - steig * st) / sw;
    // Neue Achse durch den Punkt bei t0
    const px = ux * t0 - uy * (o0 + ab), py = uy * t0 + ux * (o0 + ab);
    const l = Math.hypot(1, steig), nx = (ux - uy * steig) / l, ny = (uy + ux * steig) / l;
    const lang = t1 - t0;
    [ux, uy] = [nx, ny];
    t0 = px * ux + py * uy;
    t1 = t0 + lang;
    o0 = -px * uy + py * ux;
  }

  // An der Achse entlang zur Spitze gehen und dabei der hellsten Linie folgen.
  // Zählt nur, was sich von beiden Seiten abhebt, nicht eine insgesamt leicht veränderte Fläche.
  const { dunkel, glatt, grenze } = diff;
  const wertBei = (t, o) => {
    let sum = 0;
    for (let q = -1; q <= 1; q++) {
      const x = Math.round(ux * (t + q) - uy * o), y = Math.round(uy * (t + q) + ux * o);
      if (x >= 0 && y >= 0 && x < W && y < H) sum += D[y * W + x];
    }
    return sum / 3;
  };
  const darf = 7 * pxMm, neben = 5 * pxMm;
  const istDunkel = (t, o) => {
    const x = Math.round(ux * t - uy * o), y = Math.round(uy * t + ux * o);
    return x >= 0 && y >= 0 && x < W && y < H && dunkel[y * W + x];
  };
  /** Liegt bei t etwas Pfeilartiges nahe der Spur? Ergebnis: seitliche Lage oder null. */
  const treffer = (t, spur, breite) => {
    if (istDunkel(t, spur)) {
      let g = 0, go = 0;
      for (let k = -breite; k <= breite; k++) {
        const x = Math.round(ux * t - uy * (spur + k)), y = Math.round(uy * t + ux * (spur + k));
        const v = x >= 0 && y >= 0 && x < W && y < H ? glatt[y * W + x] : 0;
        if (v > grenze) { g++; go += spur + k; }
      }
      return g ? go / g : null;
    }
    const fein = schwelle * 0.7;
    let max = 0, g = 0, go = 0;
    for (let k = -breite; k <= breite; k++) {
      const v = wertBei(t, spur + k);
      if (v > max) max = v;
      if (v > fein) { g += v; go += v * (spur + k); }
    }
    const rand = (wertBei(t, spur - neben) + wertBei(t, spur + neben)) / 2;
    // Am Barrel liegen auch die Seiten auf dem Pfeil, dort reicht die Stärke allein.
    return max <= fein || (max < 2.2 * schwelle && max < rand * 1.5 + 5) ? null : go / g;
  };
  let ende = t0 + (t1 - t0) * 0.4, spur = o0, oEnde = o0, luecken = 0;
  for (let t = ende; t < t1 - darf || (luecken <= darf && t - ende <= 45 * pxMm); t++) {
    const luecke = t - ende - 1, breite = 4 + Math.min(3, Math.floor(luecke * 0.2));
    const o = treffer(t, spur, breite);
    // Hinter einer Lücke muss es deutlich weitergehen, einzelnes Rauschen zählt nicht.
    let weiter = o !== null;
    if (weiter && luecke > 3) {
      let n = 0;
      for (let q = 1; q <= 6; q++) if (treffer(t + q, spur, breite) !== null) n++;
      weiter = n >= 5;
    }
    if (!weiter) { luecken += istDunkel(t, spur) ? 0.2 : 1; continue; }
    spur += (o - spur) * 0.2;
    ende = t;
    oEnde = spur;
    luecken = 0;
  }
  ende -= 0.5;
  const spitze = [ux * ende - uy * oEnde + 0.5, uy * ende + ux * oEnde + 0.5]; // Pixelmitte
  const mm = geo.zuMillimeter(spitze);
  const wurf = feldAn(mm, geo.R), draht = drahtAbstand(mm, geo.R);
  const abweichung = Math.abs(((Math.atan2(-uy, -ux) - basis) * 180 / Math.PI + 540) % 360 - 180);
  const lang = (ende - t0) / laenge;

  if (lang < 0.3 || lang > 1.8 || istFremd(diff, ux, uy, ende, oEnde, pxMm)) return { art: 'fremd', anteil, flaeche };

  // Ein neuer Pfeil verändert nur einen schmalen Streifen. Überall Kanten heißt: Handy bewegt.
  let nah = 0;
  for (const p of punkte) if (Math.abs(-(p % W) * uy + Math.floor(p / W) * ux - o0) < 32 * pxMm) nah++;
  if (nah < punkte.length * 0.5) return { art: 'verdeckt', anteil, flaeche };

  let grund = '';
  if (draht < 1.5) grund = 'knapp am Draht';
  else if (lang < 0.5) grund = 'Pfeil nur teilweise sichtbar';
  else if (abweichung > 32) grund = 'Pfeil steckt ungewöhnlich schräg';
  else if (flaeche > 9000) grund = 'viel Bewegung im Bild';
  return { art: 'pfeil', spitze, richtung: [ux, uy], mm, wurf, draht, sicher: !grund, grund, anteil, flaeche };
}

/**
 * Sieht die Veränderung aus wie etwas anderes als ein Pfeil? Gemessen an echten Pfeilen und nachgestellten Störungen:
 * Vor dem Flight ist ein Pfeil höchstens 11 mm breit, Arme und Lichtflecken sind breiter.
 * Licht macht alles nur heller. Das tut auch ein silberner Pfeil auf Schwarz, darum zählt es nur, wenn es breit ist.
 * Glanz auf den roten und grünen Ringen endet an deren Rand, ein Pfeil ragt darüber hinaus.
 */
function istFremd({ maske, D, bunt, heller, W, H }, ux, uy, ende, o0, pxMm) {
  const breiten = [], halb = 30 * pxMm;
  const belegt = (t, o) => {
    const x = Math.round(ux * t - uy * o), y = Math.round(uy * t + ux * o);
    return x >= 0 && y >= 0 && x < W && y < H && maske[y * W + x];
  };
  for (let t = ende - 40 * pxMm; t < ende - 6 * pxMm; t += 2) {
    // Nur was mit der Achse zusammenhängt, nicht Flecken daneben.
    let n = 0;
    for (const s of [-1, 1]) for (let k = s > 0 ? 0 : 1, luecke = 0; k <= halb && luecke <= 3; k++) {
      if (belegt(t, o0 + s * k)) { n++; luecke = 0; } else luecke++;
    }
    breiten.push(n / pxMm);
  }
  breiten.sort((p, q) => p - q);
  const breite = breiten[breiten.length >> 1];
  if (breite > 13 || breiten[Math.floor(breiten.length * 0.8)] > 16) return true;
  let stark = 0, farbig = 0, hell = 0;
  for (let i = 0; i < D.length; i++) if (maske[i] && D[i] > 28) { stark++; farbig += bunt[i]; hell += heller[i]; }
  return farbig > stark * 0.96 || (hell > stark * 0.96 && breite > 9.5);
}

/** Hat sich nur ein steckender Pfeil bewegt? Dann wird an einer Seite etwa so viel frei, wie an der anderen dazukommt. */
export function istWackler(diff, altZuLeer, neuZuLeer) {
  let frei = 0, dazu = 0;
  for (let i = 0; i < diff.maske.length; i++) {
    if (!diff.maske[i]) continue;
    const alt = altZuLeer.maske[i], neu = neuZuLeer.maske[i];
    if (alt && !neu) frei++;
    if (neu && !alt) dazu++;
  }
  return frei > dazu * 0.55;
}

/** Ist die Veränderung ein verschwundener Pfeil? Dann ähnelt das neue Bild der leeren Scheibe mehr als das alte. */
export function istEntfernt(diff, altZuLeer, neuZuLeer) {
  let alt = 0, neu = 0;
  for (let i = 0; i < diff.maske.length; i++) if (diff.maske[i]) { alt += altZuLeer.D[i]; neu += neuZuLeer.D[i]; }
  return neu < alt * 0.6;
}

/** Steckt an dieser Stelle schon ein anderer Pfeil, der die Spitze verdecken könnte? */
export function beiAnderemPfeil(altZuLeer, [x, y], umkreis = 7) {
  let n = 0;
  for (let dy = -umkreis; dy <= umkreis; dy++) for (let dx = -umkreis; dx <= umkreis; dx++) {
    const px = Math.round(x + dx), py = Math.round(y + dy);
    if (px >= 0 && py >= 0 && px < altZuLeer.W && py < altZuLeer.H) n += altZuLeer.maske[py * altZuLeer.W + px];
  }
  return n > umkreis * 2;
}
