// 🃏 Sofaclub – Entdecken (Wischen)
// ================= 🃏 Entdecken (Swipen) =================
let kategorie = localStorage.getItem('kategorie') || 'beliebt';
let stapel = [];               // Karten, die noch kommen
let seiten = {};               // welche Seite pro Kategorie schon geladen ist
let fertig = {};               // Kategorie hat keine weiteren Titel mehr
let laedt = false;
let letzteAktion = null;       // für "Rückgängig"
let uebersprungen = new Set();  // "Später entscheiden" – kommt nach einem Neustart wieder
let ausgeblendet = new Set();   // "Nicht für mich" – kommt nie wieder (in der Datenbank)
localStorage.removeItem('uebersprungen');

const schluessel = (f) => f.typ + ':' + f.id;

// Satzende-Muster (ältere iPhones kennen «(?<=» nicht → einfachere Variante)
let SATZENDE;
try { SATZENDE = new RegExp('(?<=[^\\d\\s][.!?…]["“”»«)]?)\\s+(?=[„"«(\\p{Lu}])', 'u'); }
catch (e) { SATZENDE = /\s+(?=[A-ZÄÖÜ„"«(])/; }
// Kurzfassung für die Karte: ganze Sätze bis ca. 150 Zeichen, sonst am Wortende kürzen
function kurzfassung(text, max = 160) {
  text = (text || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  // Satzende: . ! ? … (nicht nach Ziffern wie «50. Hungerspiele»), danach Leerzeichen + Grossbuchstabe
  const saetze = text.split(SATZENDE);
  let kurz = '';
  for (const satz of saetze) { const neu = kurz ? kurz + ' ' + satz : satz; if (neu.length > max) break; kurz = neu; }
  if (kurz.length >= 60) return /[.!?…"“”»)]$/.test(kurz) ? kurz : kurz + ' …';
  const schnitt = text.slice(0, max);
  let ende = schnitt.slice(0, Math.max(schnitt.lastIndexOf(' '), 60));
  // nicht mit «die», «am», «50.» o. ä. aufhören
  for (let i = 0; i < 3 && /\s(\S{1,3}|\d+\.?)$/.test(ende); i++) ende = ende.replace(/\s(\S{1,3}|\d+\.?)$/, '');
  return ende.replace(/[,;:\s–-]+$/, '') + ' …';
}
function bekannt(f) {
  return uebersprungen.has(schluessel(f)) || ausgeblendet.has(schluessel(f)) ||
    gesehen.some((g) => g.id === f.id && g.typ === f.typ) ||
    merkliste.some((m) => m.id === f.id && m.typ === f.typ);
}
function uebersprungenSpeichern() { /* nur für diese Sitzung */ }

document.querySelectorAll('#kategorien .chip').forEach((chip) => {
  chip.classList.toggle('aktiv', chip.dataset.kategorie === kategorie);
  chip.addEventListener('click', () => {
    kategorie = chip.dataset.kategorie;
    localStorage.setItem('kategorie', kategorie);
    document.querySelectorAll('#kategorien .chip').forEach((c) => c.classList.toggle('aktiv', c === chip));
    stapel = [];
    letzteAktion = null;
    if (kategorie === 'fuerdich') fertig.fuerdich = false;   // Empfehlungen frisch berechnen
    stapelZeichnen();
    stapelAuffuellen();
  });
});

// Holt neue Karten, bis genug im Stapel sind
async function stapelAuffuellen() {
  if (laedt || fertig[kategorie] || stapel.length >= 5) return;
  laedt = true;
  const fuer = kategorie;
  if (stapel.length === 0) stapelZeichnen();      // zeigt "Lade …"
  try {
    for (let versuch = 0; versuch < 4 && stapel.length < 5 && !fertig[fuer]; versuch++) {
      let neue;
      if (fuer === 'fuerdich') {
        await warteschlange;                         // erst alle Bewertungen fertig speichern
        neue = (await server({ aktion: 'empfehlungen' })).empfehlungen;
        if (nurMeine && profil.dienste.length) neue = neue.filter((f) => f.meineDienste && f.meineDienste.length);
        fertig[fuer] = true;                         // Empfehlungen kommen in einem Stück
      } else {
        seiten[fuer] = (seiten[fuer] || 0) + 1;
        neue = (await server({ aktion: 'entdecken', kategorie: fuer, seite: seiten[fuer],
                               dienste: nurMeine ? profil.dienste : [] })).titel;
        if (neue.length === 0 || seiten[fuer] >= 50) fertig[fuer] = true;
      }
      if (fuer !== kategorie) return;              // inzwischen andere Kategorie gewählt
      neue.forEach((f) => {
        if (!bekannt(f) && !stapel.some((s) => schluessel(s) === schluessel(f))) stapel.push(f);
      });
    }
  } catch (fehler) {
    toast('❌ ' + fehler.message);
  } finally {
    laedt = false;
  }
  if (fuer === kategorie) stapelZeichnen();
}

function stapelZeichnen() {
  const ziel = $('stapel');
  ziel.innerHTML = '';
  if (stapel.length === 0) {
    if (laedt || !fertig[kategorie]) { ziel.append(platzhalterKarte()); return; }
    let text = '';
    if (!laedt && fertig[kategorie]) {
      text = kategorie === 'fuerdich'
        ? t('Keine Empfehlungen mehr. Wische mehr Titel nach rechts und bewerte sie – dann findet Sofaclub mehr für dich.')
        : t('Du hast alles in dieser Kategorie durch! 🎉 Wähl oben eine andere.');
    }
    ziel.append(element('div', 'meldung', text));
    return;
  }
  // Die zweite Karte liegt dahinter, die erste obendrauf
  $('ambiente').style.backgroundImage = stapel[0].poster
    ? 'url(https://image.tmdb.org/t/p/w342' + stapel[0].poster + ')' : '';
  if (stapel[1]) ziel.append(swipeKarte(stapel[1], true));
  ziel.append(swipeKarte(stapel[0], false));
}

function swipeKarte(film, dahinter) {
  const karte = element('div', dahinter ? 'swipeKarte dahinter' : 'swipeKarte');
  if (film.poster) {
    const bild = element('img', '');
    bild.src = 'https://image.tmdb.org/t/p/w500' + film.poster;
    bild.alt = '';
    karte.append(bild);
  }
  karte.append(
    element('div', 'stempel gut', t('GESEHEN')),
    element('div', 'stempel schlecht', t('NICHT FÜR MICH')),
    element('div', 'stempel merken', t('WILL ICH SEHEN'))
  );
  const info = element('div', 'kartenInfo');
  info.append(
    element('div', 'typ ' + film.typ, film.typ === 'serie' ? t('📺 Serie') : t('🎬 Film')),
    element('div', 'kartenTitel', film.titel),
    element('div', 'kartenZeile', film.jahr)
  );
  if (film.tmdb) {
    const w = element('div', 'wertung');
    w.append(element('b', '', '★ '), document.createTextNode(film.tmdb.toFixed(1)));
    karte.append(w);
  }
  if (film.meineDienste && film.meineDienste.length) karte.append(dienstLogos(film.meineDienste));
  if (film.beschreibung) info.append(element('div', 'kartenText', kurzfassung(film.beschreibung)));
  if (film.grund) info.append(element('div', 'grund', '💡 ' + (film.grundTitel ? t('Weil du „{titel}“ {sterne} gegeben hast', { titel: film.grundTitel, sterne: film.grundSterne }) : film.grund)));
  karte.append(info);
  if (!dahinter) wischenEinrichten(karte, film);
  return karte;
}

// Finger-Gesten auf der obersten Karte
function wischenEinrichten(karte, film) {
  let startX = 0, startY = 0, dx = 0, dy = 0, aktiv = false;
  const stempel = {
    gut: karte.querySelector('.stempel.gut'),
    schlecht: karte.querySelector('.stempel.schlecht'),
    merken: karte.querySelector('.stempel.merken'),
  };

  let druckTimer = null;
  karte.addEventListener('pointerdown', (e) => {
    clearTimeout(druckTimer);
    druckTimer = setTimeout(() => {           // 0.5 s gedrückt halten = Trailer
      if (aktiv && Math.abs(dx) < 8 && Math.abs(dy) < 8) { aktiv = false; karte.style.transform = ''; trailerZeigen(film); }
    }, 500);
    aktiv = true; startX = e.clientX; startY = e.clientY; dx = 0; dy = 0;
    karte.style.transition = 'none';
    karte.setPointerCapture(e.pointerId);
  });
  karte.addEventListener('pointermove', (e) => {
    if (!aktiv) return;
    dx = e.clientX - startX;
    dy = e.clientY - startY;
    karte.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx / 15 + 'deg)';
    stempel.gut.style.opacity = Math.max(0, Math.min(1, dx / 100));
    stempel.schlecht.style.opacity = Math.max(0, Math.min(1, -dx / 100));
    stempel.merken.style.opacity = Math.abs(dx) < 60 ? Math.max(0, Math.min(1, -dy / 100)) : 0;
  });
  const loslassen = () => {
    clearTimeout(druckTimer);
    if (!aktiv) return;
    aktiv = false;
    karte.style.transition = '';
    if (dx > 110) return entscheiden('gesehen');
    if (dx < -110) return entscheiden('nein');
    if (dy < -110 && Math.abs(dx) < 80) return entscheiden('merken');
    // Kaum bewegt = angetippt → Details öffnen
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) detailsOeffnen(film);
    karte.style.transform = '';
    Object.values(stempel).forEach((s) => (s.style.opacity = 0));
  };
  karte.addEventListener('pointerup', loslassen);
  karte.addEventListener('pointercancel', loslassen);
}

// Was passiert bei rechts/links/hoch/Knöpfen
//  → gesehen (danach Sterne wählen) · ↑ will ich sehen · ← nicht für mich · Später entscheiden
const AKTIONEN = {
  gesehen: { gesehen: true, richtung: [1, 0] },
  merken:  { merken: true, richtung: [0, -1], text: t('📌 Will ich sehen') },
  nein:    { nein: true, richtung: [-1, 0], text: t('🙅 Nicht für mich') },
  skip:    { skip: true, richtung: [0, 1], text: t('⏭ Später') },
};

let fliegt = false;            // gerade fliegt eine Karte weg (verhindert Doppel-Tippen)
function entscheiden(art, sterne) {
  const film = stapel[0];
  if (!film || fliegt) return;
  const a = AKTIONEN[art];
  if (blattFilm && sterne === undefined) { $('bewertungBlatt').classList.remove('offen'); blattFilm = null; blattRueckruf = null; }
  // "Gesehen" → zuerst nach den Sternen fragen
  if (a.gesehen && sterne === undefined) return bewertungFragen(film);
  fliegt = true;
  const karte = $('stapel').lastElementChild;
  if (karte && karte.classList.contains('swipeKarte')) {
    // Karte aus dem Bild fliegen lassen
    karte.style.transition = 'transform 0.35s ease-in';
    karte.style.transform = 'translate(' + a.richtung[0] * 600 + 'px,' + a.richtung[1] * 800 + 'px) rotate(' + a.richtung[0] * 30 + 'deg)';
    const s = karte.querySelector(a.merken ? '.stempel.merken' : a.nein ? '.stempel.schlecht' : '.stempel.gut');
    if (s && !a.skip) s.style.opacity = 1;
  }

  // Sofort lokal merken (damit die App nicht warten muss) …
  let text = a.text;
  if (a.gesehen) {
    gesehen.push({ ...film, sterne: sterne, datum: new Date().toISOString() });
    speichern({ aktion: 'bewerten', film: film, sterne: sterne });
    text = sterne ? t('👁 Gesehen') + ' · ' + sterneAnzeige(sterne) : t('👁 Gesehen');
    if (navigator.vibrate) navigator.vibrate(15);
  } else if (a.merken) {
    merkliste.push({ ...film, datum: new Date().toISOString() });
    speichern({ aktion: 'merken', film: film });
  } else if (a.nein) {
    ausgeblendet.add(schluessel(film));
    speichern({ aktion: 'ausblenden', film: film });
  } else {
    uebersprungen.add(schluessel(film));
  }
  tabBeschriftung();
  if (a.gesehen && sterne) empfehlungen = null;   // neue Bewertung → Empfehlungen neu berechnen

  letzteAktion = { film: film, art: art };
  toast(text + ': ' + film.titel, rueckgaengig);

  setTimeout(() => {
    fliegt = false;
    stapel.shift();
    stapelZeichnen();
    stapelAuffuellen();
  }, 250);
}

// ⭐ Bewertungs-Blatt: "Wie fandest du …?" – wird auch beim Start-Assistenten benutzt
// beiAntwort(wert): Zahl = Sterne, null = ohne Bewertung, undefined = abgebrochen
let blattFilm = null;
let blattRueckruf = null;
function bewertungFragen(film) {
  const karte = $('stapel').lastElementChild;
  if (karte && karte.classList.contains('swipeKarte')) {
    karte.style.transition = 'transform 0.2s';
    karte.style.transform = 'translate(30px,-20px) rotate(4deg) scale(0.96)';
    const s = karte.querySelector('.stempel.gut'); if (s) s.style.opacity = 1;
  }
  sterneBlatt(film, (wert) => {
    if (stapel[0] !== film) return;
    if (wert === undefined) {                     // abgebrochen → Karte zurück
      const k = $('stapel').lastElementChild;
      if (k) { k.style.transform = ''; k.querySelectorAll('.stempel').forEach((s) => (s.style.opacity = 0)); }
      return;
    }
    entscheiden('gesehen', wert);
  });
}
function sterneBlatt(film, beiAntwort, mitOhne) {
  blattFilm = film;
  blattRueckruf = beiAntwort;
  $('bewertungOhne').classList.toggle('versteckt', mitOhne === false);
  $('bewertungFrage').textContent = t('Wie fandest du „{titel}“?', { titel: film.titel });
  $('bewertungWert').textContent = '';
  const ziel = $('bewertungSterne');
  ziel.replaceWith(sterneWaehler(0, (wert, fertig) => {
    $('bewertungWert').textContent = sterneAnzeige(wert) + '  ' + wert.toLocaleString(LOCALE);
    if (fertig) setTimeout(() => bewertungSchliessen(wert), 180);
  }, 'bewertungSterne'));
  $('bewertungBlatt').classList.add('offen');
}
function bewertungSchliessen(wert) {
  $('bewertungBlatt').classList.remove('offen');
  const rueckruf = blattRueckruf;
  blattFilm = null; blattRueckruf = null;
  if (rueckruf) rueckruf(wert);
}
$('bewertungAbbrechen').addEventListener('click', () => bewertungSchliessen(undefined));
$('bewertungOhne').addEventListener('click', () => bewertungSchliessen(null));

// ↩️ Letzte Entscheidung zurücknehmen
function rueckgaengig() {
  if (fliegt) return;
  if (!letzteAktion) return toast(t('Nichts zum Rückgängigmachen'));
  const { film, art } = letzteAktion;
  letzteAktion = null;
  const a = AKTIONEN[art];
  if (a.gesehen) {
    gesehen = gesehen.filter((g) => !(g.id === film.id && g.typ === film.typ));
    speichern({ aktion: 'entfernen', id: film.id, typ: film.typ });
  } else if (a.merken) {
    merkliste = merkliste.filter((m) => !(m.id === film.id && m.typ === film.typ));
    speichern({ aktion: 'vergessen', id: film.id, typ: film.typ });
  } else if (a.nein) {
    ausgeblendet.delete(schluessel(film));
    speichern({ aktion: 'einblenden', id: film.id, typ: film.typ });
  } else {
    uebersprungen.delete(schluessel(film));
  }
  tabBeschriftung();
  stapel = [film, ...stapel.filter((s) => schluessel(s) !== schluessel(film))];
  stapelZeichnen();
  toast(t('↩️ Zurückgenommen:') + ' ' + film.titel);
}

$('knopfGut').addEventListener('click', () => entscheiden('gesehen'));
$('knopfSchlecht').addEventListener('click', () => entscheiden('nein'));
$('knopfMerken').addEventListener('click', () => entscheiden('merken'));
$('knopfSkip').addEventListener('click', () => entscheiden('skip'));
$('knopfZurueck').addEventListener('click', rueckgaengig);
