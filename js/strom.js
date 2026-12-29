// Kamerastrom, gemeinsam genutzt von der Kameraseite und der Erkennung im Spiel.
export const video = document.getElementById('video');
let strom = null;
let laeuftAn = null;

const FEHLER = {
  NotAllowedError: 'Kein Zugriff auf die Kamera. Erlaube ihn in den iPhone-Einstellungen unter Safari oder „Apps“, Kamera, und öffne die App neu.',
  NotFoundError: 'Keine Kamera gefunden.',
  NotReadableError: 'Die Kamera wird gerade von einer anderen App benutzt.',
};

export const kameraLaeuft = () => !!strom;
export const kameraBild = () => (strom && video.videoWidth ? { bild: video, w: video.videoWidth, h: video.videoHeight } : null);

/** Startet die Kamera. Ergebnis: '' oder ein verständlicher Fehlertext. */
export function kameraAn() {
  if (strom) return Promise.resolve('');
  laeuftAn ??= starten().finally(() => { laeuftAn = null; });
  return laeuftAn;
}

const WUNSCH = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } };
let gewollt = false;
async function starten() {
  if (!navigator.mediaDevices?.getUserMedia) return 'Hier gibt es keinen Kamerazugriff (nur über HTTPS).';
  gewollt = true;
  try {
    const neu = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: WUNSCH,
    });
    if (!gewollt) { neu.getTracks().forEach((t) => t.stop()); return ''; }
    strom = neu;
    video.srcObject = strom;
    await video.play().catch(() => {});
    return '';
  } catch (e) {
    return FEHLER[e.name] ?? `Kamera startet nicht (${e.name}).`;
  }
}

export function kameraAus() {
  gewollt = false;
  strom?.getTracks().forEach((t) => t.stop());
  strom = null;
  video.srcObject = null;
}

export const zoomBereich = () => {
  const z = strom?.getVideoTracks()[0]?.getCapabilities?.().zoom;
  return z && z.max > z.min ? z : null;
};
// Die Bildgröße muss mit, sonst darf der Browser sie beim Zoomen zurücksetzen.
export const zoomAuf = (zoom) => strom?.getVideoTracks()[0]?.applyConstraints({ width: WUNSCH.width, height: WUNSCH.height, advanced: [{ zoom }] }).catch(() => {});

/** Ganzes Kamerabild als Pixel, höchstens max groß. */
export function ganzesBild(max = 2000) {
  const q = kameraBild();
  if (!q) return null;
  const f = Math.min(1, max / Math.max(q.w, q.h)), c = document.createElement('canvas');
  c.width = Math.round(q.w * f);
  c.height = Math.round(q.h * f);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(q.bild, 0, 0, c.width, c.height);
  return x.getImageData(0, 0, c.width, c.height);
}
