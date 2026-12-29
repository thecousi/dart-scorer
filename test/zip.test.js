import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSchreiben, zipLesen } from '../js/zip.js';

test('ZIP schreiben und wieder lesen', () => {
  const dateien = [{ name: 'a/daten.json', daten: new TextEncoder().encode('{"ä":1}') }, { name: 'a/leer.jpg', daten: new Uint8Array(0) }, { name: 'b.bin', daten: Uint8Array.from({ length: 5000 }, (_, i) => i * 7) }];
  const zip = zipLesen(new Uint8Array(Buffer.concat(zipSchreiben(dateien))));
  assert.deepEqual([...zip.keys()], dateien.map((d) => d.name));
  for (const d of dateien) assert.deepEqual([...zip.get(d.name)], [...d.daten]);
});
