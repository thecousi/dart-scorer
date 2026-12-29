// Kleines ZIP ohne Kompression (JPEGs sind schon komprimiert): schreiben und lesen.
const TABELLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc(d) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABELLE[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** dateien: [{ name, daten: Uint8Array }] → Liste von Stücken für einen Blob. */
export function zipSchreiben(dateien) {
  const teile = [], verzeichnis = [];
  let ort = 0;
  for (const { name, daten } of dateien) {
    const n = new TextEncoder().encode(name), pruef = crc(daten);
    const kopf = (zentral) => {
      const v = new DataView(new ArrayBuffer(zentral ? 46 : 30));
      let p = 0;
      const u16 = (x) => { v.setUint16(p, x, true); p += 2; }, u32 = (x) => { v.setUint32(p, x, true); p += 4; };
      u32(zentral ? 0x02014b50 : 0x04034b50);
      if (zentral) u16(20);
      u16(20); u16(0x0800); u16(0); u16(0); u16(0x5c21); // fester Zeitstempel
      u32(pruef); u32(daten.length); u32(daten.length); u16(n.length); u16(0);
      if (zentral) { u16(0); u16(0); u16(0); u32(0); u32(ort); }
      return new Uint8Array(v.buffer);
    };
    verzeichnis.push(kopf(true), n);
    teile.push(kopf(false), n, daten);
    ort += 30 + n.length + daten.length;
  }
  const groesse = verzeichnis.reduce((s, t) => s + t.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, dateien.length, true); e.setUint16(10, dateien.length, true);
  e.setUint32(12, groesse, true); e.setUint32(16, ort, true);
  return [...teile, ...verzeichnis, new Uint8Array(e.buffer)];
}

/** Liest ein mit zipSchreiben erzeugtes ZIP: Map von Name auf Uint8Array. */
export function zipLesen(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), aus = new Map();
  let p = 0;
  while (p + 30 <= d.length && v.getUint32(p, true) === 0x04034b50) {
    const g = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), x = v.getUint16(p + 28, true), start = p + 30 + n + x;
    if (v.getUint16(p + 8, true) !== 0) throw new Error('Komprimiertes ZIP wird nicht unterstützt');
    aus.set(new TextDecoder().decode(d.subarray(p + 30, p + 30 + n)), d.subarray(start, start + g));
    p = start + g;
  }
  return aus;
}
