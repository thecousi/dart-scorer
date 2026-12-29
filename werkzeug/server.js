// Kleiner Server zum Testen am PC: npm start, dann http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = normalize(fileURLToPath(new URL('..', import.meta.url)));
const typ = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer(async (req, res) => {
  try {
    const pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const datei = normalize(join(wurzel, pfad.endsWith('/') ? `${pfad}index.html` : pfad));
    if (!datei.startsWith(wurzel) || datei.includes(`${sep}.git`)) throw new Error('verboten');
    const inhalt = await readFile(datei);
    res.writeHead(200, { 'Content-Type': `${typ[extname(datei)] ?? 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(inhalt);
  } catch {
    res.writeHead(404).end('Nicht gefunden');
  }
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
