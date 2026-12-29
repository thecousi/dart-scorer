// Sprachansage über die eingebaute Stimme des Handys.
// Safari erlaubt sie erst nach einem Tippen, darum spricht die App beim Spielstart.
let an = true;
let stimme = null;
const s = globalThis.speechSynthesis;

function waehleStimme() {
  const deutsch = s.getVoices().filter((v) => v.lang.startsWith('de'));
  stimme = deutsch.find((v) => v.lang === 'de-AT') ?? deutsch.find((v) => v.default) ?? deutsch[0] ?? null;
}
if (s) {
  waehleStimme();
  s.addEventListener?.('voiceschanged', waehleStimme);
}

export function ansageAn(wert) {
  an = wert;
  if (!an) s?.cancel();
}

export function sprich(text) {
  if (!an || !s) return;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = stimme?.lang ?? 'de-DE';
  if (stimme) u.voice = stimme;
  u.rate = 1.05;
  s.speak(u);
}
