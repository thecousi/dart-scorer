// Alles bleibt auf dem Gerät (localStorage).
const lies = (k, ersatz) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? ersatz; } catch { return ersatz; }
};
const schreib = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
};

export const EINSTELLUNGEN = { spieler: ['Spieler 1', 'Spieler 2'], start: 501, doubleOut: true, legs: 1, sets: 1, ansage: true, auto: false, fotos: true };
export const einstellungenLaden = () => ({ ...EINSTELLUNGEN, ...lies('dart.einstellungen', {}) });
export const einstellungenSpeichern = (e) => schreib('dart.einstellungen', e);

export const spielLaden = () => lies('dart.spiel', null);
export const spielSpeichern = (s) => schreib('dart.spiel', s);
export const spielLoeschen = () => localStorage.removeItem('dart.spiel');

export const kalibrierungLaden = () => lies('dart.kalibrierung', null);
export const kalibrierungSpeichern = (k) => schreib('dart.kalibrierung', k);

export const historieLaden = () => lies('dart.historie', []);
export const historieLoeschen = () => localStorage.removeItem('dart.historie');
/** Legt ein beendetes Spiel ab oder nimmt es wieder heraus (eintrag = null, etwa nach Undo). */
export function historieSetzen(id, eintrag) {
  const alt = historieLaden();
  const neu = alt.filter((x) => x.id !== id);
  if (eintrag) neu.push(eintrag);
  if (eintrag || neu.length !== alt.length) schreib('dart.historie', neu);
}
