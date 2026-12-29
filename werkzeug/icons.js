// Zeichnet die App-Symbole aus den Scheibenmaßen: npm run icons
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { farbeAn } from '../js/scheibe.js';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function teil(name, daten) {
  const kopf = Buffer.concat([Buffer.from(name), daten]);
  const laenge = Buffer.alloc(4), pruef = Buffer.alloc(4);
  laenge.writeUInt32BE(daten.length);
  pruef.writeUInt32BE(crc32(kopf));
  return Buffer.concat([laenge, kopf, pruef]);
}
for (const n of [180, 192, 512]) {
  const S = 4, zeilen = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const summe = [0, 0, 0];
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      const mm = (v) => ((v / n) - 0.5) * 400;
      rgb(farbeAn(mm(x + (a + .5) / S), mm(y + (b + .5) / S)) ?? '#0b3b2c').forEach((v, i) => { summe[i] += v; });
    }
    summe.forEach((v, i) => { zeilen[y * (n * 3 + 1) + 1 + x * 3 + i] = Math.round(v / S / S); });
  }
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(n, 0); kopf.writeUInt32BE(n, 4); kopf[8] = 8; kopf[9] = 2;
  writeFileSync(new URL(`../icons/icon-${n}.png`, import.meta.url), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), teil('IHDR', kopf), teil('IDAT', deflateSync(zeilen, { level: 9 })), teil('IEND', Buffer.alloc(0))]));
}
