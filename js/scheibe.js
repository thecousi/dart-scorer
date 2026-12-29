// Maße und Aufbau der Dartscheibe (Millimeter ab Mittelpunkt).
// Schritt 2 (Kalibrierung) und 3 (Erkennung) nutzen dieselben Werte.
export const REIHENFOLGE = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const RADIUS = {
  bull: 6.35, bullAussen: 15.9,
  tripleInnen: 99, tripleAussen: 107,
  doubleInnen: 162, doubleAussen: 170,
  scheibe: 225.5,
};

const FARBE = { schwarz: '#17140f', hell: '#f1e2bd', rot: '#d5281f', gruen: '#0a7a48' };

/** Farbe an einem Punkt der Scheibe, x nach rechts und y nach unten. null = außerhalb. */
export function farbeAn(x, y) {
  const r = Math.hypot(x, y);
  if (r > RADIUS.scheibe) return null;
  if (r <= RADIUS.bull) return FARBE.rot;
  if (r <= RADIUS.bullAussen) return FARBE.gruen;
  if (r > RADIUS.doubleAussen) return FARBE.schwarz;
  const grad = (Math.atan2(x, -y) * 180 / Math.PI + 369) % 360;
  const gerade = Math.floor(grad / 18) % 2 === 0;
  const ring = r >= RADIUS.doubleInnen || (r >= RADIUS.tripleInnen && r <= RADIUS.tripleAussen);
  if (ring) return gerade ? FARBE.rot : FARBE.gruen;
  return gerade ? FARBE.schwarz : FARBE.hell;
}

function ringstueck(innen, aussen, i) {
  const p = (r, g) => {
    const w = g * Math.PI / 180;
    return `${(r * Math.sin(w)).toFixed(2)} ${(-r * Math.cos(w)).toFixed(2)}`;
  };
  const a = i * 18 - 9, b = a + 18;
  return `M${p(innen, a)}L${p(aussen, a)}A${aussen} ${aussen} 0 0 1 ${p(aussen, b)}L${p(innen, b)}A${innen} ${innen} 0 0 0 ${p(innen, a)}Z`;
}

/** Zeichnet die Scheibe als SVG-Text. */
export function scheibeSvg() {
  const R = RADIUS;
  const felder = REIHENFOLGE.map((zahl, i) => {
    const flaeche = i % 2 ? FARBE.hell : FARBE.schwarz;
    const ring = i % 2 ? FARBE.gruen : FARBE.rot;
    const w = i * 18 * Math.PI / 180;
    return `<path d="${ringstueck(R.bullAussen, R.doubleInnen, i)}" fill="${flaeche}"/>`
      + `<path d="${ringstueck(R.tripleInnen, R.tripleAussen, i)}" fill="${ring}"/>`
      + `<path d="${ringstueck(R.doubleInnen, R.doubleAussen, i)}" fill="${ring}"/>`
      + `<text x="${(197 * Math.sin(w)).toFixed(1)}" y="${(-197 * Math.cos(w)).toFixed(1)}">${zahl}</text>`;
  }).join('');
  return `<svg viewBox="-226 -226 452 452" aria-hidden="true"><circle r="${R.scheibe}" fill="${FARBE.schwarz}"/>`
    + `<g stroke="#b9b4a6" stroke-width=".9">${felder}`
    + `<circle r="${R.bullAussen}" fill="${FARBE.gruen}"/><circle r="${R.bull}" fill="${FARBE.rot}"/></g></svg>`;
}
