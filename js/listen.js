// 📋 Sofaclub – Suche, Merkliste, Gesehen, Bausteine (Karten, Sterne)
// ================= 🔍 Suche (Ergebnisse beim Tippen) =================
let suchTimer = null;
let letzteSuche = '';
$('suchfeld').addEventListener('input', () => {
  clearTimeout(suchTimer);
  suchTimer = setTimeout(suchen, 450);           // kurz warten, bis du fertig getippt hast
});
$('suchfeld').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { clearTimeout(suchTimer); $('suchfeld').blur(); suchen(); }
});

async function suchen() {
  const text = $('suchfeld').value.trim();
  if (text.length < 2 || text === letzteSuche) return;
  letzteSuche = text;
  meldung('meldungSuche', t('⏳ Suche …'));
  try {
    const daten = await server({ aktion: 'suche', text: text });
    if (text !== $('suchfeld').value.trim()) return;   // inzwischen weitergetippt
    suchErgebnisse = daten.titel;
    suchPersonen = daten.personen || [];
    sucheAnzeigen();
  } catch (fehler) {
    letzteSuche = '';
    meldung('meldungSuche', '❌ ' + fehler.message, true);
  }
}

let suchFilter = 'alle';
let suchPersonen = [];
document.querySelectorAll('#filterSuche .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    suchFilter = chip.dataset.filter;
    document.querySelectorAll('#filterSuche .chip').forEach((k) => k.classList.toggle('aktiv', k === chip));
    if (letzteSuche) sucheAnzeigen();
  });
});

const BEREICHE = { Acting: 'Schauspiel', Directing: 'Regie', Writing: 'Drehbuch' };
function personSuchZeile(p) {
  const zeile = element('button', 'personZeile');
  const foto = element(p.bild ? 'img' : 'div', 'foto');
  if (p.bild) { foto.src = 'https://image.tmdb.org/t/p/w185' + p.bild; foto.alt = ''; foto.loading = 'lazy'; }
  const text = element('div', 'text');
  text.append(element('b', '', p.name));
  const bereich = BEREICHE[p.bereich] ? t(BEREICHE[p.bereich]) : '';
  const info = [bereich, p.bekannt.length ? t('bekannt aus {titel}', { titel: p.bekannt.join(', ') }) : ''].filter(Boolean).join(' · ');
  if (info) text.append(element('div', 'klein', info));
  zeile.append(foto, text);
  zeile.addEventListener('click', () => personOeffnenTmdb(p.id, p.name));
  return zeile;
}

function sucheAnzeigen() {
  const ziel = $('listeSuche');
  ziel.innerHTML = '';
  const titel = suchFilter === 'person' ? [] : suchErgebnisse.filter((f) => suchFilter === 'alle' || f.typ === suchFilter);
  // Bei "Alle": passende Personen oben (höchstens 3), wenn sie wirklich gemeint sein könnten
  const personen = suchFilter === 'person' ? suchPersonen
    : suchFilter === 'alle' ? suchPersonen.filter((p, i) => i < 3 && (p.beliebt >= 3 || i === 0 && !titel.length)) : [];
  meldung('meldungSuche', !titel.length && !personen.length ? t('Nichts gefunden 🤷') : '');
  if (personen.length) {
    if (suchFilter === 'alle') ziel.append(element('div', 'abschnitt', t('🎭 Personen')));
    personen.forEach((p) => ziel.append(personSuchZeile(p)));
    if (suchFilter === 'alle' && suchPersonen.length > personen.length) {
      ziel.append(knopf(t('Alle Personen anzeigen ({n})', { n: suchPersonen.length }), 'textKnopf', () => $('filterSuche').querySelector('[data-filter="person"]').click()));
    }
  }
  if (titel.length && personen.length && suchFilter === 'alle') ziel.append(element('div', 'abschnitt', t('🎬 Filme & Serien')));
  titel.forEach((film) => ziel.append(filmKarte(film, false)));
}

// ================= 📌 Merkliste =================
function merklisteAnzeigen() {
  $('listeMerkliste').innerHTML = '';
  meldung('meldungMerkliste', merkliste.length === 0
    ? t('Noch nichts gemerkt. Wische im 🃏 Entdecken-Tab eine Karte nach oben oder tippe auf „📌 Merken“.')
    : t('Schon gesehen? Einfach mit ⭐ bewerten – dann wandert der Titel zu „Gesehen“.'));
  const imAbo = (f) => (verfuegbar[schluessel(f)] || []).length > 0;
  const gefiltert = merkFilterAnwenden(merkliste);
  if (gefiltert) {
    if (!profil.dienste.length) meldung('meldungMerkliste', t('Wähle zuerst deine Abos (⚙️), dann zeigen wir dir, was du heute Abend schauen kannst.'));
    else if (!gefiltert.length) meldung('meldungMerkliste', merkFilter === 'kurz' ? t('Nichts unter 90 Minuten in deinen Abos.') : t('Gerade läuft nichts aus deiner Merkliste in deinen Abos.'));
    else meldung('meldungMerkliste', t('{n} Titel aus deiner Merkliste laufen in deinen Abos – die kürzesten zuerst.', { n: gefiltert.length }));
    gefiltert.forEach((film) => $('listeMerkliste').append(filmKarte(film, false)));
    return;
  }
  const sortiert = [...merkliste].sort((a, b) => (imAbo(b) - imAbo(a)) || (new Date(b.datum) - new Date(a.datum)));
  const anzahl = sortiert.filter(imAbo).length;
  if (merkliste.length && profil.dienste.length) $('listeMerkliste').append(element('div', 'klein alarmHinweis', t('🔔 Läuft ein Titel neu bei deinen Abos, sagen wir dir Bescheid.')));
  if (anzahl) $('listeMerkliste').append(element('div', 'abschnitt', t('▶ Jetzt in deinen Abos ({n})', { n: anzahl })));
  sortiert.forEach((film, i) => {
    if (anzahl && i === anzahl) $('listeMerkliste').append(element('div', 'abschnitt', t('Weitere')));
    $('listeMerkliste').append(filmKarte(film, false));
  });
}

// ================= ✅ Gesehen =================
document.querySelectorAll('#filterGesehen .chip').forEach((knopf) => {
  knopf.addEventListener('click', () => {
    filter = knopf.dataset.filter;
    document.querySelectorAll('#filterGesehen .chip').forEach((k) => k.classList.toggle('aktiv', k === knopf));
    gesehenAnzeigen();
  });
});

function gesehenAnzeigen() {
  $('listeGesehen').innerHTML = '';
  const auswahl = gesehen.filter((f) => filter === 'alle' || f.typ === filter);
  meldung('meldungGesehen', auswahl.length === 0
    ? t('Hier ist noch nichts. Am schnellsten geht es im 🃏 Entdecken-Tab: einfach wischen!')
    : '');
  auswahl
    .sort((a, b) => new Date(b.gesehenAm || b.datum) - new Date(a.gesehenAm || a.datum))
    .forEach((film) => $('listeGesehen').append(filmKarte(film, true)));
}

// ================= Bewerten, Entfernen, Merken (in Listen) =================
function bewerten(film, sterne) {
  return speichern({ aktion: 'bewerten', film: film, sterne: sterne })
    .then(() => toast(t('{sterne} für „{titel}“ gespeichert', { sterne: sterneAnzeige(sterne), titel: film.titel })));
}

function entfernen(film) {
  if (!confirm(t('„{titel}“ aus deiner Liste entfernen?', { titel: film.titel }))) return;
  speichern({ aktion: 'entfernen', id: film.id, typ: film.typ });
}

function merkenUmschalten(film) {
  const aktion = istGemerkt(film) ? 'vergessen' : 'merken';
  return speichern({ aktion: aktion, film: film, id: film.id, typ: film.typ })
    .then(() => toast(aktion === 'merken' ? t('📌 Gemerkt:') + ' ' + film.titel : t('Von der Merkliste entfernt')));
}

function allesNeuZeichnen() {
  tabBeschriftung();
  if (!$('bereichSuche').classList.contains('versteckt')) sucheAnzeigen();
  if (!$('bereichListen').classList.contains('versteckt')) merklisteAnzeigen();
  if (!$('bereichProfil').classList.contains('versteckt')) profilAnzeigen();
}

// ================= Bausteine =================
function meineSterne(film) {
  const eintrag = gesehen.find((f) => f.id === film.id && f.typ === film.typ);
  return eintrag ? eintrag.sterne : 0;
}

function istGemerkt(film) {
  return merkliste.some((f) => f.id === film.id && f.typ === film.typ);
}

// ★★★½ als Text
function sterneAnzeige(n, mitLeeren) {
  n = Number(n) || 0;
  const t = '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '');
  return mitLeeren ? t + '☆'.repeat(5 - Math.ceil(n)) : t;
}

// Sterne-Wähler mit halben Sternen: linke Hälfte = ½, rechte Hälfte = ganz. Auch Wischen über die Sterne geht.
// beiWahl(wert, fertig) – fertig = Finger losgelassen / getippt
function sterneWaehler(aktuell, beiWahl, id) {
  const box = element('div', 'sterne');
  if (id) box.id = id;
  const zeichnen = (wert) => {
    box.querySelectorAll('.stern').forEach((st, i) => {
      st.className = 'stern' + (wert >= i + 1 ? ' voll' : wert >= i + 0.5 ? ' halb' : '');
    });
  };
  for (let i = 1; i <= 5; i++) box.append(element('button', 'stern', '★'));
  const wertBei = (x) => {
    const sterne = [...box.querySelectorAll('.stern')];
    for (let i = 0; i < sterne.length; i++) {
      const r = sterne[i].getBoundingClientRect();
      if (x < r.right) return x < r.left + r.width * 0.38 ? i + 0.5 : i + 1;   // linkes Drittel = ½
    }
    return 5;
  };
  let ziehen = false, wert = aktuell;
  box.addEventListener('pointerdown', (e) => {
    if (!e.target.classList.contains('stern')) return;
    e.preventDefault(); ziehen = true;
    wert = Math.max(0.5, wertBei(e.clientX)); zeichnen(wert); beiWahl(wert, false);
  });
  box.addEventListener('pointermove', (e) => {
    if (!ziehen) return;
    const neu = Math.max(0.5, wertBei(e.clientX));
    if (neu !== wert) { wert = neu; zeichnen(wert); beiWahl(wert, false); if (navigator.vibrate) navigator.vibrate(5); }
  });
  const los = () => { if (!ziehen) return; ziehen = false; beiWahl(wert, true); };
  box.addEventListener('pointerup', los);
  box.addEventListener('pointercancel', los);
  box.addEventListener('click', (e) => e.stopPropagation());
  zeichnen(aktuell);
  return box;
}

// ⭐ in Listen & Detailseite – tippen = bewerten
function sterneElement(film) {
  const box = sterneWaehler(meineSterne(film) || 0, async (wert, fertig) => {
    if (!fertig) return;
    box.style.opacity = 0.4;
    try { await bewerten(film, wert); } catch (e) { /* Meldung kommt schon vom Toast */ }
    box.replaceWith(sterneElement(film));
  });
  return box;
}

// 📌 Merken-Knopf
function merkKnopf(film) {
  const gemerkt = istGemerkt(film);
  const knopf = element('button', gemerkt ? 'merken gemerkt' : 'merken', gemerkt ? t('📌 Gemerkt ✓') : t('📌 Merken'));
  knopf.addEventListener('click', async () => {
    knopf.style.opacity = 0.4;
    try { await merkenUmschalten(film); } catch (e) { /* Meldung kommt schon vom Toast */ }
    knopf.replaceWith(merkKnopf(film));
  });
  return knopf;
}

function filmKarte(film, mitEntfernen) {
  const karte = element('div', 'karte');
  const poster = element(film.poster ? 'img' : 'div', 'poster');
  if (film.poster) poster.src = 'https://image.tmdb.org/t/p/w342' + film.poster;

  const infos = element('div', 'infos');
  infos.append(
    element('div', 'typ ' + film.typ, film.typ === 'serie' ? t('📺 Serie') : t('🎬 Film')),
    element('div', 'titel', film.titel),
    element('div', 'jahr', film.jahr)
  );
  if (film.tmdb) infos.append(element('div', 'tmdb', 'TMDB ' + film.tmdb.toFixed(1) + ' / 10'));
  const dauer = dauerText(film);
  if (dauer) infos.append(element('div', 'dauer', dauer));
  const meine = film.meineDienste || verfuegbar[schluessel(film)];
  if (meine && meine.length) {
    const zeile = dienstLogos(meine);
    zeile.prepend(element('span', '', t('▶ Im Abo:')));
    infos.append(zeile);
  }
  infos.append(sterneElement(film));
  const eintrag = gesehen.find((g) => g.id === film.id && g.typ === film.typ);
  if (mitEntfernen && eintrag && (eintrag.notiz || eintrag.gesehenAm)) {
    const datum = eintrag.gesehenAm ? '📅 ' + new Date(eintrag.gesehenAm).toLocaleDateString(LOCALE) : '';
    infos.append(element('div', 'tagebuchZeile', [datum, eintrag.notiz ? '✍️ „' + eintrag.notiz.slice(0, 120) + (eintrag.notiz.length > 120 ? '…“' : '“') : ''].filter(Boolean).join('  ')));
  }
  if (!mitEntfernen && meineSterne(film) === 0) infos.append(merkKnopf(film));
  if (mitEntfernen) {
    const knopf = element('button', 'entfernen', t('✕ Entfernen'));
    knopf.addEventListener('click', () => entfernen(film));
    infos.append(knopf);
  }
  karte.append(poster, infos);

  // Tippen auf die Karte (aber nicht auf Knöpfe) öffnet die Detailseite
  karte.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    detailsOeffnen(film);
  });
  return karte;
}

// Erstellt ein HTML-Element. textContent = sicher (kein fremdes HTML).
function element(tag, klasse, text) {
  const el = document.createElement(tag);
  el.className = klasse;
  if (text !== undefined) el.textContent = text;
  return el;
}

function meldung(id, text, istFehler) {
  $(id).className = istFehler ? 'meldung fehler' : 'meldung';
  $(id).textContent = text;
}
