// Beobachtet die Scheibe Bild für Bild und meldet, was passiert ist.
// Läuft ohne Browser-Funktionen, damit sich ganze Aufnahmen automatisch testen lassen.
//
// Ereignisse an melde(art, daten):
//   status   { text }                      für die Anzeige
//   leer     { bild }                      neues Bild der leeren Scheibe
//   wurf     { wurf, sicher, grund, mm, vorher, nachher }
//   unklar   { vorher, nachher }           etwas hat sich verändert, aber kein Pfeil erkennbar
//   gezogen  { schonWeiter }               Scheibe ist wieder leer
import { feldAn, drahtAbstand } from './geometrie.js';
import { unterschied, findePfeil, istEntfernt, beiAnderemPfeil } from './erkennung.js';

const RUHE = 3;          // so viele ruhige Bilder vor einer Auswertung
const KONTROLLE = 25;    // auch ohne Bewegung ab und zu prüfen (Licht ändert sich langsam)
const BEWEGUNG = 0.002;  // Anteil veränderter Bildpunkte von Bild zu Bild
const HAND = 0.1;        // Anteil gegenüber dem letzten Ruhebild: so groß ist nur Hand oder Körper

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
    this.phase = 'werfen';
    this.hand = false;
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
    this.sage('Pfeile ziehen');
  }

  sage(text) {
    if (text === this.text) return;
    this.text = text;
    this.melde('status', { text, warnung: !!this.warnung });
  }

  bereit() {
    if (this.warnung) { this.sage(this.warnung); return; }
    this.sage(this.phase === 'ziehen' || this.voll ? 'Pfeile ziehen' : `Bereit für Pfeil ${Math.min(3, this.pfeile + 1)}`);
  }

  /** klein: verkleinertes Graubild, holeVoll(): Bildausschnitt in voller Größe. */
  tick(klein, holeVoll) {
    const bewegt = this.davor ? anteilAnders(klein, this.davor, 16) > BEWEGUNG : true;
    this.davor = klein;
    if (this.refKlein && anteilAnders(klein, this.refKlein, 22) > HAND) this.hand = true;
    if (bewegt) {
      this.ruhig = 0;
      this.offen = true;
      this.erstes = null;
      return;
    }
    this.ruhig++;
    // Ein Pfeil ist im kleinen Bild winzig, darum zusätzlich mit dem letzten Ruhebild vergleichen.
    if (!this.offen && anteilAnders(klein, this.refKlein, 16) > BEWEGUNG) { this.offen = true; this.ruhig = 1; }
    if (this.ruhig < (this.offen ? RUHE : KONTROLLE)) return;
    if (!this.erstes) { this.erstes = holeVoll(); return; }
    const bild = mittel(this.erstes, holeVoll()); // zwei Bilder gemittelt rauschen weniger
    this.erstes = null;
    this.ruhig = 0;
    this.offen = !this.werteAus(bild, klein);
  }

  merke(bild, klein) {
    this.ref = bild;
    this.refKlein = klein;
    this.hand = false;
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
    let neuZuLeer = null;
    if (this.pfeile || this.phase === 'ziehen') {
      neuZuLeer = unterschied(this.leer, bild);
      if (this.hand || this.phase === 'ziehen') {
        const rest = findePfeil(neuZuLeer, geo);
        if (rest.art === 'nichts' || (rest.art === 'unklar' && rest.flaeche < 160)) {
          const { schonWeiter } = this;
          this.pfeile = 0;
          this.phase = 'werfen';
          this.schonWeiter = false;
          this.leer = bild;
          this.merke(bild, klein);
          this.melde('gezogen', { schonWeiter });
          this.melde('leer', { bild });
          this.bereit();
          return true;
        }
      }
    }
    const diff = unterschied(this.ref, bild), r = findePfeil(diff, geo);
    if (r.art === 'verdeckt') {
      if (++this.verdeckt > 12) this.sage('Scheibe verdeckt oder Handy verrutscht');
      return false;
    }
    if (r.art === 'nichts') {
      if (!this.pfeile && this.phase === 'werfen') this.leer = bild;
      this.merke(bild, klein);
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
    const vorher = this.ref;
    if (r.art === 'unklar') {
      if (r.flaeche > 300) this.pfeile++;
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
    this.merke(bild, klein);
    if (!this.voll) this.melde('wurf', { ...r, vorher, nachher: bild });
    this.bereit();
    return true;
  }
}
