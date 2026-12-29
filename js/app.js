import { neuesSpiel, wirf, weiter, aendere, undo, berechne, wurfName, average, finishQuote, summiere, FEHLWURF } from './spiel.js';
import { checkout } from './checkout.js';
import { scheibeSvg } from './scheibe.js';
import { ansageAn, ansageTesten, sprich } from './ansage.js';
import { kameraOeffnen, kameraSchliessen } from './kamera.js';
import * as speicher from './speicher.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
const zahl = (x, stellen = 1) => x.toLocaleString('de-AT', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

let einst = speicher.einstellungenLaden();
let spiel = speicher.spielLaden();
let mal = 1;          // 1 = Single, 2 = Double, 3 = Triple für den nächsten Wurf
let auswahl = null;   // { i, j }: dieser Wurf wird gerade geändert
let letztesWeiter = 0;

function zeige(id) {
  if (id !== 'kamera') kameraSchliessen();
  for (const s of ['start', 'spiel', 'statistik', 'kamera']) $(s).hidden = s !== id;
  scrollTo(0, 0);
  if (id === 'spiel' || id === 'kamera') wachBleiben();
  else sperre?.release().catch(() => {});
}

function oeffne(dialog) { if (!dialog.open) dialog.showModal(); }

function fragen(text, ja) {
  $('fragetext').textContent = text;
  $('frageja').textContent = ja;
  const d = $('frage');
  oeffne(d);
  // Antwort direkt beim Tippen, nicht über das später eintreffende close-Ereignis.
  return new Promise((fertig) => {
    $('frageja').onclick = () => { d.close(); fertig(true); };
    $('fragenein').onclick = () => { d.close(); fertig(false); };
    d.oncancel = () => fertig(false);
  });
}

// ---------- Bildschirm anlassen ----------
let sperre = null;
async function wachBleiben() {
  try { sperre = await navigator.wakeLock?.request('screen'); } catch { /* geht nicht, etwa im Stromsparmodus */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !($('spiel').hidden && $('kamera').hidden)) wachBleiben();
});

// ---------- Startseite ----------
function startZeigen() {
  $('form').elements.start.value = String(einst.start);
  $('form').elements.out.value = einst.doubleOut ? 'double' : 'single';
  $('ansage').checked = einst.ansage;
  spielerZeichnen();
  stufenZeichnen();
  const offen = spiel && berechne(spiel).sieger === null;
  $('fortsetzen').hidden = !offen;
  if (offen) $('fortsetzen').textContent = `Weiterspielen: ${spiel.regeln.start}, ${spiel.regeln.spieler.join(' – ')}`;
  zeige('start');
}

function spielerZeichnen() {
  $('spielerliste').innerHTML = einst.spieler.map((name, i) => `<div class="spielerzeile">
    <input id="spieler${i}" data-spieler="${i}" value="${esc(name)}" maxlength="16" aria-label="Name Spieler ${i + 1}" placeholder="Spieler ${i + 1}" enterkeyhint="done">
    ${einst.spieler.length > 1 ? `<button type="button" data-weg="${i}" aria-label="Spieler ${i + 1} entfernen">Entfernen</button>` : ''}</div>`).join('');
  $('spielerplus').hidden = einst.spieler.length >= 4;
}

function stufenZeichnen() {
  for (const k of ['legs', 'sets']) {
    $(k).textContent = einst[k];
    document.querySelector(`[data-stufe=${k}][data-um="-1"]`).disabled = einst[k] <= 1;
  }
}

$('spielerliste').addEventListener('input', (e) => { einst.spieler[+e.target.dataset.spieler] = e.target.value; });
$('spielerliste').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
});
$('spielerliste').addEventListener('click', (e) => {
  const i = e.target.dataset.weg;
  if (i === undefined) return;
  einst.spieler.splice(+i, 1);
  spielerZeichnen();
});
$('spielerplus').onclick = () => {
  einst.spieler.push(freierName(einst.spieler));
  spielerZeichnen();
};
function freierName(vergeben, n = vergeben.length + 1) {
  while (vergeben.includes(`Spieler ${n}`)) n++;
  return `Spieler ${n}`;
}
$('form').addEventListener('click', (e) => {
  const { stufe, um } = e.target.dataset;
  if (!stufe) return;
  einst[stufe] = Math.min(15, Math.max(1, einst[stufe] + +um));
  stufenZeichnen();
});

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  einst.start = +f.start.value;
  einst.doubleOut = f.out.value === 'double';
  einst.ansage = $('ansage').checked;
  // Leere und doppelte Namen eindeutig machen, sonst vermischt sich die Statistik.
  const namen = [];
  const eingaben = einst.spieler.map((x) => x.trim());
  for (const [i, roh] of eingaben.entries()) {
    let name = roh || freierName([...eingaben, ...namen], i + 1);
    for (let k = 2; namen.includes(name); k++) name = `${roh} (${k})`;
    namen.push(name);
  }
  einst.spieler = namen;
  if (spiel && berechne(spiel).sieger === null && spiel.aufnahmen.length
    && !await fragen('Es läuft noch ein Spiel. Beim Start eines neuen geht es verloren.', 'Neues Spiel starten')) return;
  speicher.einstellungenSpeichern(einst);
  spielStarten(einst);
});

function spielStarten(regeln) {
  ansageAn(einst.ansage);
  spiel = neuesSpiel(regeln);
  auswahl = null;
  mal = 1;
  speicher.spielSpeichern(spiel);
  zeige('spiel');
  zeichne();
  sprich(`${spiel.regeln.spieler[0]} beginnt`);
}

$('fortsetzen').onclick = () => {
  einst.ansage = $('ansage').checked;
  speicher.einstellungenSpeichern(einst);
  ansageAn(einst.ansage);
  zeige('spiel');
  zeichne();
};

// ---------- Tastenfeld ----------
$('tasten').innerHTML = '<button class="breit d" data-mal="2">Double</button><button class="breit t" data-mal="3">Triple</button><button class="neben undo" id="undo">Undo</button>'
  + Array.from({ length: 20 }, (_, i) => `<button data-feld="${i + 1}"></button>`).join('')
  + '<button data-feld="0" aria-label="Fehlwurf">0</button><button data-feld="25">25</button><button data-feld="50">Bull</button><button class="breit weiter" id="weiter"></button>';

$('tasten').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.mal) {
    mal = mal === +b.dataset.mal ? 1 : +b.dataset.mal;
    zeichne();
  } else if (b.dataset.feld) {
    const f = +b.dataset.feld;
    eingabe(f === 0 ? FEHLWURF : f === 50 ? { f: 25, m: 2 } : { f, m: mal });
  } else if (b.id === 'undo') {
    if (auswahl) { auswahl = null; mal = 1; zeichne(); } else zuruecknehmen();
  } else if (b.id === 'weiter') {
    const b2 = berechne(spiel);
    if (auswahl) aendern(null);
    else if (b2.sieger !== null) ergebnisZeigen(b2);
    else pfeileGezogen();
  }
});

/** Ein Wurf, egal ob getippt oder später von der Kamera erkannt. */
function eingabe(w) {
  if (auswahl) return aendern(w);
  if (!wirf(spiel, w)) return;
  mal = 1;
  nachAenderung();
  const a = berechne(spiel).aktuell;
  if (a?.fertig) ansagen(a);
}

/** Pfeile sind aus der Scheibe: nächster Spieler. */
function pfeileGezogen() {
  // Ein versehentlicher Doppeltipp soll keinen Spieler überspringen.
  if (Date.now() - letztesWeiter < 700) return;
  if (!weiter(spiel)) return;
  letztesWeiter = Date.now();
  mal = 1;
  nachAenderung();
  const b = berechne(spiel);
  const { spieler, doubleOut } = spiel.regeln;
  const rest = b.rest[b.dran];
  const teile = [];
  if (spieler.length > 1) teile.push(spieler[b.dran]);
  if (checkout(rest, 3, doubleOut)) teile.push(`${rest} Rest`);
  if (teile.length) sprich(teile.join(', '));
}

async function aendern(w) {
  const { i, j } = auswahl;
  const { verworfen } = aendere(spiel, i, j, w, true);
  if (verworfen) {
    const text = verworfen === 1 ? 'die Aufnahme danach' : `die ${verworfen} Aufnahmen danach`;
    if (!await fragen(`Dadurch verschiebt sich das Ende eines Legs. ${text[0].toUpperCase()}${text.slice(1)} ${verworfen === 1 ? 'wird' : 'werden'} gelöscht.`, 'Trotzdem ändern')) return;
  }
  aendere(spiel, i, j, w);
  auswahl = null;
  mal = 1;
  nachAenderung();
}

function zuruecknehmen() {
  if (!undo(spiel)) return;
  mal = 1;
  auswahl = null;
  letztesWeiter = 0;
  nachAenderung();
}

function nachAenderung() {
  if (!speicher.spielSpeichern(spiel)) $('legstand').textContent = 'Speicher voll';
  const b = berechne(spiel);
  speicher.historieSetzen(spiel.id, b.sieger === null ? null : {
    id: spiel.id, datum: Date.now(), start: spiel.regeln.start, doubleOut: spiel.regeln.doubleOut, sieger: b.sieger,
    spieler: spiel.regeln.spieler.map((name, i) => ({ name, sets: b.sets[i], legs: b.statistik[i].legs, statistik: b.statistik[i] })),
  });
  zeichne();
  if (b.sieger !== null) ergebnisZeigen(b);
  else if ($('ergebnis').open) $('ergebnis').close();
}

function ansagen(a) {
  const name = spiel.regeln.spieler[a.spieler];
  const b = berechne(spiel);
  if (b.sieger !== null) sprich(`${a.punkte}. ${name} gewinnt das Spiel!`);
  else if (a.ausgang === 'sieg') sprich(`${a.punkte}. ${a.satzSieg ? 'Set' : 'Leg'} für ${name}!`);
  else if (a.ausgang === 'bust') sprich(`Überworfen. ${a.danach} Rest`);
  else sprich(`${a.punkte}. ${a.danach} Rest`);
}

// ---------- Spielanzeige ----------
function zeichne() {
  const b = berechne(spiel);
  const { spieler, doubleOut, legs, sets } = spiel.regeln;
  const a = auswahl ? b.aufnahmen[auswahl.i] : b.aktuell;
  const p = a ? a.spieler : b.dran;
  const wuerfe = a?.wuerfe ?? [];

  $('name').textContent = spieler[p];
  $('rest').textContent = a ? a.danach : b.rest[p];
  $('spiel').classList.toggle('bust', a?.ausgang === 'bust');
  $('legstand').textContent = `${spiel.regeln.start} ${doubleOut ? 'Double' : 'Single'} Out`
    + (sets > 1 ? `, Set ${b.satz + 1}` : '') + (sets > 1 || legs > 1 ? `, Leg ${b.leg + 1}` : '');

  let hinweis = '';
  if (auswahl) {
    const w = wuerfe[auswahl.j];
    hinweis = w ? `Pfeil ${auswahl.j + 1} (${wurfName(w)}) ändern` : `Pfeil ${auswahl.j + 1} ergänzen`;
  } else if (a?.ausgang === 'bust') hinweis = 'Überworfen';
  else if (a?.ausgang === 'sieg') hinweis = b.sieger !== null ? 'Spiel gewonnen!' : a.satzSieg ? 'Set gewonnen!' : 'Leg gewonnen!';
  else if (!a?.fertig) {
    const weg = checkout(b.rest[p], 3 - wuerfe.length, doubleOut);
    if (weg) hinweis = weg.map(wurfName).join('  ');
  }
  $('hinweis').textContent = hinweis;

  document.querySelectorAll('#wuerfe button').forEach((knopf, j) => {
    const w = wuerfe[j];
    knopf.textContent = w ? wurfName(w) : '–';
    knopf.disabled = !w;
    knopf.setAttribute('aria-label', w ? `Pfeil ${j + 1}: ${wurfName(w)}, ändern` : `Pfeil ${j + 1}: noch nicht geworfen`);
    knopf.classList.toggle('verfallen', w?.zaehlt === false);
    knopf.classList.toggle('gewaehlt', auswahl?.j === j);
  });
  $('summe').textContent = a?.punkte ?? 0;

  $('stand').hidden = spieler.length === 1 && legs === 1 && sets === 1;
  $('stand').innerHTML = spieler.map((name, i) => `<li${i === p ? ' class="dran"' : ''}><span>${esc(name)}</span><b>${b.rest[i]}</b>${
    sets > 1 ? `${b.sets[i]} S ${b.legs[i]} L` : legs > 1 ? `${b.legs[i]} ${b.legs[i] === 1 ? 'Leg' : 'Legs'}` : ''}</li>`).join('');

  for (const k of $('tasten').querySelectorAll('[data-mal]')) k.setAttribute('aria-pressed', mal === +k.dataset.mal);
  for (const k of $('tasten').querySelectorAll('[data-feld]')) {
    const f = +k.dataset.feld;
    if (f >= 1 && f <= 20) k.textContent = ['', '', 'D', 'T'][mal] + f;
    if (f === 25) k.disabled = mal === 3;
  }
  $('undo').textContent = auswahl ? 'Zurück' : 'Undo';
  $('undo').disabled = !auswahl && !spiel.protokoll.length;
  const weiterKnopf = $('weiter');
  weiterKnopf.textContent = auswahl ? 'Löschen'
    : b.sieger !== null ? 'Ergebnis'
      : a?.ausgang === 'sieg' ? 'Nächstes Leg'
      : spieler.length > 1 ? `Weiter: ${spieler[b.naechster]}` : 'Weiter';
  weiterKnopf.disabled = !!auswahl && !wuerfe[auswahl.j];
  weiterKnopf.classList.toggle('jetzt', !auswahl && !!a?.fertig);
}

$('wuerfe').addEventListener('click', (e) => {
  const j = e.target.dataset.wurf;
  if (j === undefined) return;
  const i = auswahl?.i ?? berechne(spiel).aktuell?.index;
  if (i === undefined) return;
  auswahl = auswahl?.j === +j ? null : { i, j: +j };
  mal = 1;
  zeichne();
});

// ---------- Verlauf ----------
function statistikTabelle(spieler) {
  const zeilen = [
    ['3-Dart-Average', (s) => zahl(average(s))],
    ['Höchste Aufnahme', (s) => s.hoechste],
    ['100+ / 140+ / 180', (s) => `${s.ab100} / ${s.ab140} / ${s.max180}`],
    ['Finish-Quote', (s) => (finishQuote(s) === null ? '–' : `${zahl(finishQuote(s), 0)} %`)],
    ['Höchstes Finish', (s) => s.hoechstesFinish || '–'],
    ['Bestes Leg (Pfeile)', (s) => s.bestesLeg || '–'],
    ['Gewonnene Legs', (s) => s.legs],
  ];
  return `<div class="tab"><table><thead><tr><th></th>${spieler.map((x) => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${
    zeilen.map(([t, f]) => `<tr><th scope="row">${t}</th>${spieler.map((x) => `<td>${f(x.statistik)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

$('verlaufauf').onclick = () => {
  const b = berechne(spiel);
  const { spieler, sets } = spiel.regeln;
  let html = '', gruppe = null;
  for (const a of [...b.aufnahmen].reverse()) {
    const g = (sets > 1 ? `Set ${a.satz + 1}, ` : '') + `Leg ${a.leg + 1}`;
    if (g !== gruppe) { html += `<h3>${g}</h3>`; gruppe = g; }
    const knoepfe = [0, 1, 2].map((j) => {
      const w = a.wuerfe[j];
      // Fehlende Pfeile einer abgeschlossenen Aufnahme lassen sich nachtragen.
      const ergaenzbar = !w && j === a.wuerfe.length && a.fertig && a.ausgang === 'offen';
      if (!w && !ergaenzbar) return '<span></span>';
      return `<button data-i="${a.index}" data-j="${j}" class="${w ? (w.zaehlt ? '' : 'verfallen') : 'leer'}" aria-label="${esc(spieler[a.spieler])}, Pfeil ${j + 1}, ${w ? wurfName(w) : 'fehlt'}">${w ? wurfName(w) : '+'}</button>`;
    }).join('');
    html += `<div class="zeile"><span>${esc(spieler[a.spieler])}</span>${knoepfe}<b${a.ausgang === 'bust' ? ' class="bust"' : ''}>${a.punkte}</b><i>${a.danach}</i></div>`;
  }
  html = html || '<p>Noch keine Würfe.</p>';
  html += `<h3>Statistik dieses Spiels</h3>${statistikTabelle(spieler.map((name, i) => ({ name, statistik: b.statistik[i] })))}`;
  $('verlaufinhalt').innerHTML = html;
  oeffne($('verlauf'));
  $('verlauf').scrollTop = 0;
};
$('verlaufinhalt').addEventListener('click', (e) => {
  const { i, j } = e.target.dataset;
  if (i === undefined) return;
  auswahl = { i: +i, j: +j };
  mal = 1;
  $('verlauf').close();
  zeichne();
});

// ---------- Menü und Ergebnis ----------
document.querySelectorAll('[data-ansagetest]').forEach((k) => {
  k.onclick = () => ansageTesten((text) => {
    const p = k.nextElementSibling;
    p.hidden = false;
    p.textContent = text;
  });
});
document.querySelectorAll('[data-zu]').forEach((k) => { k.onclick = () => k.closest('dialog').close(); });
$('menue').onclick = () => { $('ansage2').checked = einst.ansage; oeffne($('menuedialog')); };
$('ansage2').onchange = (e) => {
  einst.ansage = e.target.checked;
  speicher.einstellungenSpeichern(einst);
  ansageAn(einst.ansage);
  sprich('Ansage ein');
};
$('zumstart').onclick = () => { $('menuedialog').close(); auswahl = null; startZeigen(); };
$('abbrechen').onclick = async () => {
  $('menuedialog').close();
  if (!await fragen('Spiel abbrechen? Es zählt dann nicht für die Statistik.', 'Spiel abbrechen')) return;
  spielVerlassen();
};

function spielVerlassen() {
  spiel = null;
  auswahl = null;
  speicher.spielLoeschen();
  startZeigen();
}

function ergebnisZeigen(b) {
  const namen = spiel.regeln.spieler;
  $('etitel').textContent = namen.length > 1 ? `${namen[b.sieger]} gewinnt` : 'Geschafft';
  $('ergebnisinhalt').innerHTML = statistikTabelle(namen.map((name, i) => ({ name, statistik: b.statistik[i] })));
  oeffne($('ergebnis'));
}
$('revanche').onclick = () => {
  $('ergebnis').close();
  const r = spiel.regeln;
  // Bei der Revanche beginnt der Nächste.
  spielStarten({ ...r, spieler: [...r.spieler.slice(1), r.spieler[0]] });
};
$('neu').onclick = () => { $('ergebnis').close(); spielVerlassen(); };
$('ergebnisundo').onclick = () => { $('ergebnis').close(); zuruecknehmen(); };

// ---------- Statistikseite ----------
function statistikZeigen() {
  const h = speicher.historieLaden();
  const nachName = new Map();
  for (const s of h) for (const [i, x] of s.spieler.entries()) {
    const e = nachName.get(x.name) ?? { name: x.name, liste: [], siege: 0 };
    e.liste.push(x.statistik);
    if (i === s.sieger && s.spieler.length > 1) e.siege++;
    nachName.set(x.name, e);
  }
  $('statinhalt').innerHTML = !h.length
    ? '<p>Nach deinem ersten beendeten Spiel siehst du hier Average, Finish-Quote und Bestwerte für jeden Namen.</p>'
    : [...nachName.values()].sort((a, b) => b.liste.length - a.liste.length).map((e) => {
      const spiele = e.liste.length;
      return `<h2>${esc(e.name)}</h2><p class="klein">${spiele} ${spiele === 1 ? 'Spiel' : 'Spiele'}, ${e.siege} gegen andere gewonnen</p>${statistikTabelle([{ name: 'Gesamt', statistik: summiere(e.liste) }])}`;
    }).join('')
    + `<h2>Letzte Spiele</h2>${h.slice(-20).reverse().map((s) => `<div class="spielkarte"><b>${esc(s.spieler[s.sieger].name)}</b> gewinnt ${s.start} ${s.doubleOut ? 'Double' : 'Single'} Out<br><span class="klein">${
      new Date(s.datum).toLocaleDateString('de-AT')}, ${s.spieler.map((x) => `${esc(x.name)} Ø ${zahl(average(x.statistik))}`).join(', ')}</span></div>`).join('')}`
    + '<button class="knopf leise" id="statloeschen">Statistik löschen</button>';
  zeige('statistik');
}
$('zurkamera').onclick = () => { zeige('kamera'); kameraOeffnen(); };
$('kzurueck').onclick = startZeigen;
$('zurstatistik').onclick = statistikZeigen;
$('statzurueck').onclick = startZeigen;
$('statinhalt').addEventListener('click', async (e) => {
  if (e.target.id !== 'statloeschen') return;
  if (!await fragen('Alle gespeicherten Ergebnisse löschen? Das lässt sich nicht rückgängig machen.', 'Alles löschen')) return;
  speicher.historieLoeschen();
  statistikZeigen();
});

// ---------- Schrift ausmessen ----------
// Je nach Schrift sitzen Ziffern verschieden hoch in der Zeile (am iPhone deutlich zu hoch).
// --hoehe: Ziffernhöhe, --versatz: Abstand zur Zeilenmitte, beides in em.
function schriftMessen() {
  const wurzel = document.documentElement;
  const c = document.createElement('canvas').getContext('2d');
  c.font = `700 100px ${getComputedStyle(wurzel).getPropertyValue('--zahl')}`;
  const m = c.measureText('0');
  const hoehe = m.actualBoundingBoxAscent / 100;
  const versatz = hoehe / 2 - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200;
  if (!(hoehe > 0.4 && hoehe < 1.2) || !Number.isFinite(versatz)) return;
  wurzel.style.setProperty('--hoehe', hoehe.toFixed(3));
  wurzel.style.setProperty('--versatz', versatz.toFixed(3));
}

// ---------- Start ----------
schriftMessen();
$('scheibe').innerHTML = scheibeSvg();
ansageAn(einst.ansage);
if (spiel && berechne(spiel).sieger === null && spiel.aufnahmen.length) { zeige('spiel'); zeichne(); } else startZeigen();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
