// Sprachansage über die eingebaute Stimme des Handys.
// Safari am iPhone ist heikel: Die erste Ansage muss direkt beim Tippen starten,
// und speak() unmittelbar nach cancel() bleibt oft stumm.
let an = true;
let laufend = null; // Verweis behalten, sonst räumt Safari die Ansage mitten im Satz weg
let warten = 0;
const s = globalThis.speechSynthesis;

function rede(text, melde) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE'; // Stimme wählt das Handy selbst
  u.onstart = () => melde?.('start');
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
