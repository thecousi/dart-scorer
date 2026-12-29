// Testfotos: Bild vor und nach jedem Wurf mit dem richtigen Feld. Bleiben in der Datenbank des Handys.
import { zipSchreiben } from './zip.js';

const MAX = 150; // ältere Aufnahmen fallen weg, damit der Speicher nicht vollläuft
let db = null;

function oeffnen() {
  db ??= new Promise((ok, nein) => {
    const a = indexedDB.open('dart-fotos', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('bilder', { keyPath: 'id' });
    a.onsuccess = () => ok(a.result);
    a.onerror = () => { db = null; nein(a.error); };
  });
  return db;
}
async function tue(modus, f) {
  const d = await oeffnen();
  return new Promise((ok, nein) => {
    const t = d.transaction('bilder', modus), r = f(t.objectStore('bilder'));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => nein(t.error);
  });
}

async function jpeg(bild) {
  const c = document.createElement('canvas');
  c.width = bild.width;
  c.height = bild.height;
  c.getContext('2d').putImageData(new ImageData(bild.data, bild.width, bild.height), 0, 0);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
  return blob.arrayBuffer();
}

/** angaben: { id, kal, breite, hoehe, erkannt, wahr } */
export async function fotoSpeichern(angaben, vorher, nachher) {
  const satz = { ...angaben, zeit: Date.now(), vorher: await jpeg(vorher), nachher: await jpeg(nachher) };
  await tue('readwrite', (s) => s.put(satz));
  const ids = await tue('readonly', (s) => s.getAllKeys());
  if (ids.length > MAX) await tue('readwrite', (s) => { ids.sort().slice(0, ids.length - MAX).forEach((id) => s.delete(id)); });
}

/** Trägt nach, welches Feld es wirklich war. null = es war gar kein Wurf. */
export function wahrheit(id, wahr) {
  return tue('readwrite', (s) => {
    const r = s.get(id);
    r.onsuccess = () => { if (r.result) s.put({ ...r.result, wahr }); };
  });
}

const gleich = (a, b) => (a && b ? a.f === b.f && a.m === b.m : a === b);
export async function fotoStand() {
  const alle = await tue('readonly', (s) => s.getAll());
  return {
    anzahl: alle.length,
    richtig: alle.filter((x) => gleich(x.erkannt && { f: x.erkannt.f, m: x.erkannt.m }, x.wahr)).length,
    mb: alle.reduce((s, x) => s + x.vorher.byteLength + x.nachher.byteLength, 0) / 1e6,
  };
}
export const fotosLoeschen = () => tue('readwrite', (s) => s.clear());

export async function fotosAlsZip() {
  const alle = await tue('readonly', (s) => s.getAll()), dateien = [];
  for (const { vorher, nachher, ...rest } of alle) {
    dateien.push({ name: `${rest.id}/daten.json`, daten: new TextEncoder().encode(JSON.stringify(rest)) },
      { name: `${rest.id}/vorher.jpg`, daten: new Uint8Array(vorher) }, { name: `${rest.id}/nachher.jpg`, daten: new Uint8Array(nachher) });
  }
  return new File(zipSchreiben(dateien), `dart-testfotos-${alle.length}.zip`, { type: 'application/zip' });
}
