// Sprachansage über die eingebaute Stimme des Handys.
// Safari am iPhone ist heikel: Die erste Ansage muss direkt beim Tippen starten,
// und speak() unmittelbar nach cancel() bleibt oft stumm.
let an = true;
let laufend = null; // Verweis behalten, sonst räumt Safari die Ansage mitten im Satz weg
let warten = 0;
let frist = 0;
let frei = false; // hat das iPhone nach einem Tippen schon gesprochen?
const s = globalThis.speechSynthesis;

function freigeschaltet() {
  if (frei) return;
  frei = true;
  document.dispatchEvent(new Event('stimme'));
}

function rede(text, melde, versuch = 1) {
  const u = new SpeechSynthesisUtterance(text);
  let begonnen = false;
  clearTimeout(frist);
  // Manchmal hängt die Sprachausgabe am iPhone. Dann einmal neu anstoßen.
  if (versuch === 1) frist = setTimeout(() => {
    if (begonnen || laufend !== u) return;
    s.cancel();
    warten = setTimeout(rede, 150, text, melde, 2);
  }, 1500);
  u.lang = 'de-DE'; // Stimme wählt das Handy selbst
  u.onstart = () => { begonnen = true; freigeschaltet(); melde?.('start'); };
  u.onend = () => melde?.('ende');
  u.onerror = (e) => melde?.('fehler', e.error);
  laufend = u;
  s.resume();
  s.speak(u);
}

function starte(text, melde) {
  clearTimeout(warten);
  if (s.speaking || s.pending) {
    s.cancel();
    warten = setTimeout(rede, 150, text, melde);
  } else rede(text, melde);
}

/**
 * Safari spricht erst, wenn die erste Ansage direkt beim Tippen beginnt. Zählt nur die Kamera, tippt aber
 * niemand. Darum schaltet das erste Tippen irgendwo die Stimme mit einem stummen Satz frei.
 */
function freischalten() {
  if (frei || !an || s.speaking || s.pending) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  u.lang = 'de-DE';
  s.speak(u);
  freigeschaltet();
}
if (s && globalThis.document) {
  document.addEventListener('click', freischalten); // nach dem eigentlichen Knopf, der vielleicht selbst spricht
}
/** Muss erst noch getippt werden, damit Ansagen zu hören sind? */
export const stimmeGesperrt = () => an && !!s && !frei;

export function ansageAn(wert) {
  an = wert;
  if (an || !s) return;
  clearTimeout(warten);
  s.cancel();
}

export function sprich(text) {
  if (an && s) starte(text);
}

/** Spricht einen Probesatz und meldet verständlich, was passiert ist. */
export function ansageTesten(zeige) {
  if (!s) return zeige('Dieser Browser kann nicht sprechen.');
  let begonnen = false;
  zeige('Ansage wird gestartet …');
  const frist = setTimeout(() => {
    if (!begonnen) zeige('Keine Reaktion vom Handy. Schließe die App ganz, öffne sie neu und teste noch einmal.');
  }, 4000);
  starte('Einhundertachtzig', (art, fehler) => {
    clearTimeout(frist);
    if (art === 'fehler') zeige(`Fehler bei der Ansage: ${fehler}`);
    else {
      begonnen = true;
      zeige('Das Handy spricht. Hörst du nichts, schalte den Stummmodus aus und stell die Lautstärke lauter.');
    }
  });
}
