// Spiellogik ohne Oberfläche.
// Gespeichert werden nur die Aufnahmen (Würfe). Spielstand, Legs, Sets und
// Statistik entstehen immer neu daraus, deshalb bleiben Korrekturen stimmig.
//
// Wurf: { f: Feld 0–20 oder 25, m: 1 | 2 | 3 }. Fehlwurf ist { f: 0, m: 1 }.
// Aufnahme: { wuerfe: [...], zu: true, sobald die Pfeile gezogen sind }.

export const FEHLWURF = Object.freeze({ f: 0, m: 1 });

export const wert = (w) => w.f * w.m;

export function gueltig(w) {
  if (!w || ![1, 2, 3].includes(w.m)) return false;
  if (w.f === 0) return w.m === 1;
  if (w.f === 25) return w.m < 3;
  return Number.isInteger(w.f) && w.f >= 1 && w.f <= 20;
}

export function wurfName(w) {
  if (w.f === 0) return '0';
  if (w.f === 25) return w.m === 2 ? 'Bull' : '25';
  return ['', '', 'D', 'T'][w.m] + w.f;
}

export function neuesSpiel({ spieler, start = 501, doubleOut = true, legs = 1, sets = 1 }) {
  if (!spieler?.length || spieler.length > 4) throw new Error('1 bis 4 Spieler');
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    beginn: Date.now(),
    regeln: { spieler: [...spieler], start, doubleOut, legs, sets },
    aufnahmen: [],
    protokoll: [],
  };
}

/** Lässt sich dieser Rest mit einem einzigen Pfeil beenden? */
export function einPfeilFinish(rest, doubleOut) {
  if (rest === 50 || (rest >= 2 && rest <= 40 && rest % 2 === 0)) return true;
  if (doubleOut) return false;
  return (rest >= 1 && rest <= 20) || rest === 25 || (rest <= 60 && rest > 0 && rest % 3 === 0);
}

const leereStatistik = () => ({
  punkte: 0, pfeile: 0, hoechste: 0, ab100: 0, ab140: 0, max180: 0,
  finishVersuche: 0, finishTreffer: 0, hoechstesFinish: 0, bestesLeg: 0, legs: 0,
});

export function berechne(spiel) {
  const { spieler, start, doubleOut, legs: legsProSet, sets: setsZumSieg } = spiel.regeln;
  const n = spieler.length;
  const rest = Array(n).fill(start);
  const legs = Array(n).fill(0);
  const sets = Array(n).fill(0);
  const legPfeile = Array(n).fill(0);
  const statistik = Array.from({ length: n }, leereStatistik);
  const aufnahmen = [];
  let satz = 0, leg = 0, dran = 0, sieger = null;

  for (let i = 0; i < spiel.aufnahmen.length && sieger === null; i++) {
    const roh = spiel.aufnahmen[i];
    const letzte = i === spiel.aufnahmen.length - 1;
    const p = dran, s = statistik[p], vorher = rest[p];
    let r = vorher, ausgang = 'offen', gezaehlt = 0;

    const wuerfe = roh.wuerfe.map((w) => {
      if (ausgang !== 'offen') return { ...w, zaehlt: false };
      gezaehlt++;
      if (einPfeilFinish(r, doubleOut)) s.finishVersuche++;
      const danach = r - wert(w);
      if (danach < 0 || (doubleOut && (danach === 1 || (danach === 0 && w.m !== 2)))) ausgang = 'bust';
      else {
        r = danach;
        if (r === 0) ausgang = 'sieg';
      }
      return { ...w, zaehlt: true };
    });

    const fertig = ausgang !== 'offen' || wuerfe.length >= 3 || !!roh.zu || !letzte;
    if (ausgang === 'bust') r = vorher;
    const punkte = vorher - r;
    // Fehlende oder verfallene Pfeile zählen beim Average mit, außer beim Finish.
    const pfeile = fertig && ausgang !== 'sieg' ? 3 : gezaehlt;
    rest[p] = r;
    legPfeile[p] += pfeile;
    s.punkte += punkte;
    s.pfeile += pfeile;
    s.hoechste = Math.max(s.hoechste, punkte);
    if (punkte === 180) s.max180++;
    else if (punkte >= 140) s.ab140++;
    else if (punkte >= 100) s.ab100++;

    const a = { index: i, spieler: p, satz, leg, vorher, danach: r, wuerfe, punkte, ausgang, fertig, satzSieg: false };
    aufnahmen.push(a);

    if (ausgang === 'sieg') {
      s.finishTreffer++;
      s.legs++;
      s.hoechstesFinish = Math.max(s.hoechstesFinish, punkte);
      s.bestesLeg = s.bestesLeg ? Math.min(s.bestesLeg, legPfeile[p]) : legPfeile[p];
      legs[p]++;
      if (legs[p] >= legsProSet) {
        sets[p]++;
        a.satzSieg = true;
        if (sets[p] >= setsZumSieg) sieger = p;
      }
    }

    // Erst wenn die Pfeile gezogen sind, geht es mit dem Nächsten weiter.
    if ((roh.zu || !letzte) && sieger === null) {
      if (ausgang === 'sieg') {
        if (a.satzSieg) { legs.fill(0); satz++; leg = 0; } else leg++;
        rest.fill(start);
        legPfeile.fill(0);
        dran = (satz + leg) % n;
      } else dran = (dran + 1) % n;
    }
  }

  const ende = spiel.aufnahmen.at(-1);
  const aktuell = ende && (!ende.zu || sieger !== null) ? aufnahmen.at(-1) : null;
  const naechster = aktuell?.ausgang === 'sieg'
    ? (aktuell.satzSieg ? satz + 1 : satz + leg + 1) % n
    : (dran + 1) % n;
  return { rest, legs, sets, statistik, aufnahmen, satz, leg, dran, naechster, aktuell, sieger };
}

function merke(spiel, ab) {
  spiel.protokoll.push({ ab, alt: structuredClone(spiel.aufnahmen.slice(ab)) });
}

/** Trägt einen Wurf ein. Ist die Aufnahme voll, beginnt die des nächsten Spielers. */
export function wirf(spiel, w) {
  if (!gueltig(w)) throw new Error('Ungültiger Wurf');
  const stand = berechne(spiel);
  if (stand.sieger !== null) return false;
  merke(spiel, Math.max(0, spiel.aufnahmen.length - 1));
  const wurf = { f: w.f, m: w.m };
  if (w.foto) wurf.foto = w.foto;          // Testfoto zu diesem Wurf
  if (w.unsicher) wurf.unsicher = true;    // von der Kamera erkannt, aber bitte prüfen
  if (stand.aktuell && !stand.aktuell.fertig) spiel.aufnahmen.at(-1).wuerfe.push(wurf);
  else {
    if (spiel.aufnahmen.length) spiel.aufnahmen.at(-1).zu = true;
    spiel.aufnahmen.push({ wuerfe: [wurf], zu: false });
  }
  return true;
}

/** Pfeile gezogen: Aufnahme schließen, fehlende Pfeile zählen als 0. */
export function weiter(spiel) {
  const stand = berechne(spiel);
  if (stand.sieger !== null) return false;
  merke(spiel, Math.max(0, spiel.aufnahmen.length - 1));
  if (stand.aktuell) spiel.aufnahmen.at(-1).zu = true;
  else spiel.aufnahmen.push({ wuerfe: [], zu: true });
  return true;
}

/**
 * Ändert Wurf j der Aufnahme i. w = null löscht ihn, j = Anzahl der Würfe ergänzt einen.
 * Verschiebt sich dadurch ein Leg-Ende, passen spätere Aufnahmen nicht mehr dazu.
 * Sie fallen weg, ihre Anzahl steht in `verworfen`. Mit nurPruefen bleibt alles, wie es ist.
 */
export function aendere(spiel, i, j, w, nurPruefen = false) {
  if (w !== null && !gueltig(w)) throw new Error('Ungültiger Wurf');
  const ziel = spiel.aufnahmen[i];
  if (!ziel || j < 0 || j > ziel.wuerfe.length || j > 2) throw new Error('Diesen Wurf gibt es nicht');
  const neu = structuredClone(spiel.aufnahmen);
  if (w === null) neu[i].wuerfe.splice(j, 1);
  else {
    const foto = neu[i].wuerfe[j]?.foto;
    neu[i].wuerfe[j] = { f: w.f, m: w.m, ...(foto && { foto }) };
  }

  const sieg = (stand, k) => stand.aufnahmen[k]?.ausgang === 'sieg';
  const alt = berechne(spiel);
  const danach = berechne({ ...spiel, aufnahmen: neu });
  let verworfen = 0;
  for (let k = i; k < neu.length; k++) {
    if (sieg(alt, k) !== sieg(danach, k)) {
      verworfen = neu.length - k - 1;
      neu.length = k + 1;
      break;
    }
  }
  if (!nurPruefen) {
    merke(spiel, i);
    spiel.aufnahmen = neu;
  }
  return { verworfen };
}

/** Nimmt die letzte Aktion zurück, egal ob Wurf, Weiter oder Änderung. */
export function undo(spiel) {
  const letzter = spiel.protokoll.pop();
  if (!letzter) return false;
  spiel.aufnahmen.splice(letzter.ab, Infinity, ...letzter.alt);
  return true;
}

export const average = (s) => (s.pfeile ? (s.punkte / s.pfeile) * 3 : 0);
export const finishQuote = (s) => (s.finishVersuche ? (s.finishTreffer / s.finishVersuche) * 100 : null);

/** Zählt die Statistik mehrerer Spiele zusammen. */
export function summiere(liste) {
  const summe = leereStatistik();
  for (const s of liste) {
    for (const k of ['punkte', 'pfeile', 'ab100', 'ab140', 'max180', 'finishVersuche', 'finishTreffer', 'legs']) summe[k] += s[k];
    for (const k of ['hoechste', 'hoechstesFinish']) summe[k] = Math.max(summe[k], s[k]);
    if (s.bestesLeg) summe.bestesLeg = summe.bestesLeg ? Math.min(summe.bestesLeg, s.bestesLeg) : s.bestesLeg;
  }
  return summe;
}
