// Beobachtet die Scheibe Bild für Bild und meldet, was passiert ist.
// Läuft ohne Browser-Funktionen, damit sich ganze Aufnahmen automatisch testen lassen.
//
// Ereignisse an melde(art, daten):
//   status   { text }                      für die Anzeige
//   leer     { bild }                      neues Bild der leeren Scheibe
//   wurf     { wurf, sicher, grund, mm, vorher, nachher }
//   unklar   { vorher, nachher }           etwas hat sich verändert, aber kein Pfeil erkennbar
//   gezogen  { schonWeiter }               Scheibe ist wieder leer
//   verrutscht                             ruhiges Bild, passt aber nicht mehr: neu ausrichten
import { feldAn, drahtAbstand } from './geometrie.js';
import { unterschied, findePfeil, istEntfernt, istWackler, beiAnderemPfeil } from './erkennung.js';

const RUHE = 3;          // so viele ruhige Bilder vor einer Auswertung
const KONTROLLE = 25;    // auch ohne Bewegung ab und zu prüfen (Licht ändert sich langsam)
const BEWEGUNG = 0.002;  // Anteil veränderter Bildpunkte von Bild zu Bild
const HAND = 0.05;       // so viel mehr ist vorübergehend verändert, wenn eine Hand im Bild ist

/** Anteil deutlich veränderter Bildpunkte, nachdem Helligkeit und Kontrast angeglichen sind. */
function anteilAnders(a, b, ab) {
  const l = a.length;
  let ma = 0, mb = 0, bb = 0, abSumme = 0;
  for (let i = 0; i < l; i++) { ma += a[i]; mb += b[i]; bb += b[i] * b[i]; abSumme += a[i] * b[i]; }
  ma /= l; mb /= l;
  const gewinn = Math.max(0.7, Math.min(1.4, (abSumme / l - ma * mb) / Math.max(1, bb / l - mb * mb)));
  const versatz = Math.max(-25, Math.min(25, ma - gewinn * mb));
  let n = 0;
  for (let i = 0; i < l; i++) if (Math.abs(a[i] - gewinn * b[i] - versatz) > ab) n++;
  return n / l;
}

function mittel(x, y) {
  const data = new Uint8ClampedArray(x.data.length);
  for (let i = 0; i < data.length; i++) data[i] = (x.data[i] + y.data[i] + 1) >> 1;
  return { data, width: x.width, height: x.height };
}

function starkVeraendert({ D, maske }) {
  const liste = [];
  for (let i = 0; i < D.length; i++) if (maske[i] && D[i] > 40) liste.push(i);
  return liste;
}

export class Waechter {
  constructor(geo, melde) {
    this.geo = geo;
    this.melde = melde;
    this.warnung = ''; // geht der normalen Anzeige vor
    this.voll = false; // Aufnahme im Spiel ist fertig: keine weiteren Würfe annehmen
    this.neuStart();
  }

  /** Von vorne: Das nächste ruhige Bild gilt als leere Scheibe. */
  neuStart() {
    this.leer = this.ref = this.refKlein = this.davor = this.erstes = null;
    this.pfeile = 0;
    this.masken = [];   // je Pfeil die deutlich veränderten Bildpunkte
    this.reste = 0;
    this.fremd = 0;     // so oft lag zuletzt etwas im Bild, das kein Pfeil ist
    this.frueher = null; // Bild davor, falls es wieder verschwindet
    this.zweifel = null; // unsicherer Wurf, der sich noch bestätigen muss
    this.neuesLichtGilt = false;
    this.phase = 'werfen';
    this.hand = this.gross = false;
    this.spitzenwert = 0;
    this.schonWeiter = false;
    this.offen = true;
    this.ruhig = 0;
    this.verdeckt = 0;
    this.sage('Scheibe wird erfasst');
  }

  /** Im Spiel wurde von Hand auf „Weiter“ getippt. Pfeile in der Scheibe gehören dann noch zur alten Aufnahme. */
  naechster() {
    if (!this.pfeile) return;
    this.phase = 'ziehen';
    this.schonWeiter = true;
    this.offen = true; // sie können schon draußen sein
    this.sage('Pfeile ziehen');
  }

  sage(text) {
    if (text === this.text) return;
    this.text = text;
    this.melde('status', { text, warnung: !!this.warnung });
  }

  bereit() {
    if (this.warnung) { this.sage(this.warnung); return; }
    this.sage(this.phase === 'ziehen' || (this.voll && this.pfeile) ? 'Pfeile ziehen' : this.voll ? 'Scheibe leer, „Weiter“ tippen' : `Bereit für Pfeil ${Math.min(3, this.pfeile + 1)}`);
  }

  /** klein: verkleinertes Graubild, holeVoll(): Bildausschnitt in voller Größe. */
  tick(klein, holeVoll) {
    const bewegt = this.davor ? anteilAnders(klein, this.davor, 16) > BEWEGUNG : true;
    this.davor = klein;
    const anders = this.refKlein ? anteilAnders(klein, this.refKlein, 22) : 0;
    this.spitzenwert = Math.max(this.spitzenwert, anders);
    if (bewegt) {
      this.ruhig = 0;
      this.offen = true;
      this.erstes = null;
      return;
    }
    this.ruhig++;
    // Ein Pfeil ist im kleinen Bild winzig, darum zusätzlich mit dem letzten Ruhebild vergleichen.
    if (!this.offen && this.refKlein && anteilAnders(klein, this.refKlein, 16) > BEWEGUNG) { this.offen = true; this.ruhig = 1; }
    if (this.ruhig < (this.offen ? RUHE : KONTROLLE)) return;
    if (!this.erstes) { this.erstes = holeVoll(); return; }
    const bild = mittel(this.erstes, holeVoll()); // zwei Bilder gemittelt rauschen weniger
    this.erstes = null;
    this.ruhig = 0;
    // Eine Hand geht wieder weg, ein Ruck am Handy bleibt: Es zählt, was vorübergehend anders war.
    this.hand ||= this.spitzenwert - anders > HAND;
    this.gross ||= this.spitzenwert - anders > 0.15;
    this.offen = !this.werteAus(bild, klein);
  }

  /** frueher: Bild ohne die Störung, die gerade als neuer Untergrund übernommen wurde. */
  merke(bild, klein, frueher = null) {
    this.ref = bild;
    this.refKlein = klein;
    this.hand = false;
    this.spitzenwert = 0;
    this.fremd = 0;
    this.frueher = frueher;
    this.zweifel = null;
    this.gross = false; // Hand oder Körper verdeckte einen großen Teil
    this.verdeckt = 0;
  }

  /** Stecken die gemerkten Pfeile noch? Es zählt nur, wo sie waren, nicht Licht oder Schatten daneben. */
  steckenNoch(neuZuLeer) {
    return this.masken.some((m) => {
      let n = 0;
      for (const i of m) if (neuZuLeer.D[i] > 28) n++;
      return n > m.length * 0.3;
    });
  }

  /** Scheibe ist leer: Aufnahme abschließen und von vorne beobachten. */
  gezogen(bild, klein) {
    const { schonWeiter } = this;
    this.pfeile = 0;
    this.masken = [];
    this.phase = 'werfen';
    this.schonWeiter = false;
    this.reste = 0;
    this.leer = bild;
    this.merke(bild, klein);
    this.melde('gezogen', { schonWeiter });
    this.melde('leer', { bild });
    this.bereit();
    return true;
  }

  /** Handy wurde bewegt: Bilder auf die neue Lage umrechnen, damit die Aufnahme weiterläuft. */
  umziehen(geo, umrechnen) {
    this.geo = geo;
    const alteBreite = this.leer.width, neu = (m) => {
      const b = { data: new Uint8ClampedArray(this.leer.data.length), width: alteBreite, height: this.leer.height };
      for (const i of m) b.data[i * 4] = 255;
      const c = umrechnen(b), l = [];
      for (let i = 0; i < c.width * c.height; i++) if (c.data[i * 4] > 127) l.push(i);
      return l;
    };
    this.masken = this.masken.map(neu);
    this.leer = umrechnen(this.leer);
    this.ref = umrechnen(this.ref);
    this.refKlein = null;
    this.frueher = this.zweifel = null;
    this.erstes = this.davor = null;
    this.offen = true;
    this.ruhig = this.verdeckt = 0;
  }

  /** Die Scheibe ist frei und sitzt richtig, sieht aber ganz anders aus, etwa nach dem Einschalten von Licht. */
  neuesLicht() {
    this.neuesLichtGilt = true;
    this.offen = true;
    this.verdeckt = 0;
  }

  /** false heißt: bald noch einmal ansehen. */
  werteAus(bild, klein) {
    const { geo } = this;
    if (!this.leer) {
      this.leer = bild;
      this.merke(bild, klein);
      this.melde('leer', { bild });
      this.bereit();
      return true;
    }
    if (this.neuesLichtGilt) {
      this.neuesLichtGilt = false;
      if (this.phase === 'ziehen' || (this.voll && this.pfeile)) return this.gezogen(bild, klein);
      if (!this.pfeile) this.leer = bild;
      this.merke(bild, klein);
      this.bereit();
      return true;
    }
    const wartet = this.phase === 'ziehen' || (this.voll && this.pfeile > 0);
    let neuZuLeer = null;
    if (this.pfeile || wartet) {
      neuZuLeer = unterschied(this.leer, bild);
      if (this.hand || wartet) {
        const rest = findePfeil(neuZuLeer, geo);
        if (rest.art !== 'verdeckt' && !this.steckenNoch(neuZuLeer)) {
          // Bleibt trotzdem etwas übrig, das wie ein Pfeil aussieht, etwas warten, aber nicht ewig.
          if ((rest.art !== 'pfeil' && rest.art !== 'fremd') || ++this.reste > 5) return this.gezogen(bild, klein);
          return false;
        }
        this.reste = 0;
      }
    }
    let diff = unterschied(this.ref, bild), r = findePfeil(diff, geo);
    if (r.art !== 'nichts' && r.art !== 'verdeckt' && this.frueher) {
      // Vielleicht ist nur wieder weg, was vorhin störte. Dann zählt der Vergleich mit dem Bild davor.
      const d2 = unterschied(this.frueher, bild), r2 = findePfeil(d2, geo);
      if (r2.art === 'nichts' || (r2.art === 'pfeil' && r.art === 'fremd')) {
        diff = d2; r = r2;
        this.ref = this.frueher;
        this.frueher = null;
        if (!this.pfeile) this.leer = this.ref;
      }
    }
    if (r.art === 'fremd') {
      this.zweifel = null;
      // Arm oder Schulter im Bild: warten, bis sie weg sind. Bleibt es, ist es neues Licht und gehört ab jetzt dazu.
      if (++this.fremd < 8) return false;
      if (!this.pfeile && this.phase === 'werfen') this.leer = bild;
      this.merke(bild, klein, this.frueher ?? this.ref);
      this.bereit();
      return true;
    }
    this.fremd = 0;
    if (r.art === 'verdeckt') {
      if (++this.verdeckt >= 3 && this.verdeckt % 3 === 0) {
        this.sage('Scheibe verdeckt oder Handy bewegt');
        this.melde('verrutscht', {});
      }
      return false;
    }
    if (r.art === 'nichts') {
      if (!this.pfeile && this.phase === 'werfen') this.leer = bild;
      this.merke(bild, klein, this.frueher);
      this.bereit();
      return true;
    }
    if (this.phase === 'ziehen') {
      this.merke(bild, klein);
      this.bereit();
      return true;
    }
    const altZuLeer = this.pfeile ? unterschied(this.leer, this.ref) : null;
    if (altZuLeer && istEntfernt(diff, altZuLeer, neuZuLeer)) {
      // Mit Hand im Bild wird gezogen, ohne ist ein Pfeil herausgefallen.
      if (this.hand) this.phase = 'ziehen';
      this.merke(bild, klein);
      this.bereit();
      return true;
    }
    if (altZuLeer && istWackler(diff, altZuLeer, neuZuLeer)) {
      // Ein steckender Pfeil hat sich bewegt, etwa weil der nächste daneben einschlug. Kein neuer Wurf.
      this.masken.push(starkVeraendert(diff));
      this.merke(bild, klein);
      this.bereit();
      return true;
    }
    if (!this.pfeile && this.gross) {
      // Vor einem Wurf ist nie eine Hand im Bild: Da wurde etwas gezogen oder verändert, nicht geworfen.
      this.leer = bild;
      this.merke(bild, klein);
      this.melde('leer', { bild });
      this.bereit();
      return true;
    }
    if (!r.sicher && r.grund !== 'knapp am Draht') {
      // Im Zweifel ein zweites Mal hinsehen: Ein Pfeil steckt noch genauso, eine Bewegung oder ein Lichtblitz nicht.
      const z = this.zweifel;
      this.zweifel = r;
      if (!z || z.art !== r.art || (r.mm && Math.hypot(z.mm[0] - r.mm[0], z.mm[1] - r.mm[1]) > 5)) return false;
    }
    // Aufnahme ist im Spiel fertig, die Scheibe war aber schon leer: Der Nächste wirft bereits.
    if (this.voll && !this.pfeile) this.melde('gezogen', { schonWeiter: false });
    const vorher = this.ref, maske = starkVeraendert(diff);
    if (r.art === 'unklar') {
      if (r.flaeche > 300) { this.pfeile++; this.masken.push(maske); }
      this.merke(bild, klein);
      if (r.flaeche > 300 && !this.voll) this.melde('unklar', { vorher, nachher: bild });
      this.bereit();
      return true;
    }
    const [vx, vy] = altZuLeer?.verschoben ?? [0, 0];
    if (vx || vy) {
      // Das Handy hat sich seit der leeren Scheibe leicht bewegt, das Raster gilt für die leere.
      r.spitze = [r.spitze[0] - vx, r.spitze[1] - vy];
      r.mm = geo.zuMillimeter(r.spitze);
      r.wurf = feldAn(r.mm, geo.R);
      r.draht = drahtAbstand(r.mm, geo.R);
      if (r.draht < 1.5) { r.sicher = false; r.grund ||= 'knapp am Draht'; }
    }
    if (altZuLeer && beiAnderemPfeil(altZuLeer, r.spitze)) { r.sicher = false; r.grund = 'dicht an anderem Pfeil'; }
    this.pfeile++;
    this.masken.push(vx || vy ? maske.map((i) => i - vx - vy * diff.W).filter((i) => i >= 0 && i < diff.D.length) : maske);
    this.merke(bild, klein);
    if (!this.voll) this.melde('wurf', { ...r, vorher, nachher: bild });
    this.bereit();
    return true;
  }
}
