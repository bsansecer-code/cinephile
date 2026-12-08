// ⭐ Sofaclub – Top 4 im Profil, 🔁 Nochmal geschaut, 🌙 Heute Abend (Filter in der Merkliste)

// ================= ⭐ Top 4 =================
const favoritenLaden = (userId) => pruefen(sb.from('favoriten').select('*').eq('user_id', userId).order('platz'));
const favoritAlsFilm = (f) => ({ id: f.tmdb_id, typ: f.typ, titel: f.titel, jahr: f.jahr, poster: f.poster });

function favoritenReihe(liste, eigene) {
  const box = element('div', 'top4');
  const kopf = element('div', 'abschnitt top4Kopf', eigene ? t('⭐ Meine Top 4') : t('⭐ Top 4'));
  if (eigene) kopf.append(knopf(liste.length ? t('Ändern') : t('＋ Auswählen'), 'textKnopf', favoritenBearbeiten));
  box.append(kopf);
  const reihe = element('div', 'top4Reihe');
  for (let platz = 1; platz <= 4; platz++) {
    const f = liste.find((x) => x.platz === platz);
    if (f) {
      const film = favoritAlsFilm(f);
      reihe.append(rasterKachel(film, meineSterne(film) || null));
    } else if (eigene) {
      const leer = element('button', 'top4Leer', '＋');
      leer.setAttribute('aria-label', t('＋ Auswählen'));
      leer.addEventListener('click', favoritenBearbeiten);
      reihe.append(leer);
    }
  }
  box.append(reihe);
  return box;
}

// Im eigenen Profil unter dem Kopf
async function eigeneFavoritenZeichnen() {
  const ziel = $('profilKopf');
  if (!ziel) return;
  try {
    const id = await meineId();
    if (!id || !gesehen.length) return;
    const liste = await favoritenLaden(id);
    const alt = ziel.querySelector('.top4');
    const neu = favoritenReihe(liste, true);
    if (alt) alt.replaceWith(neu); else ziel.append(neu);
  } catch (e) { /* offline – egal */ }
}

async function favoritenBearbeiten() {
  const inhalt = ebeneOeffnen(() => setTimeout(eigeneFavoritenZeichnen, 0));
  const nr = ebeneNr;
  inhalt.append(element('h2', '', t('⭐ Deine Top 4')),
    element('div', 'klein', t('Deine 4 Lieblingstitel – sie stehen ganz oben in deinem Profil.')));
  const id = await meineId();
  let liste = [];
  try { liste = await favoritenLaden(id); } catch (f) { inhalt.append(element('div', 'meldung fehler', '❌ ' + f.message)); return; }
  if (nr !== ebeneNr) return;
  const plaetze = element('div', 'top4Reihe top4Bearbeiten');
  const feld = element('input', '');
  feld.type = 'search'; feld.placeholder = t('In deinen gesehenen Titeln suchen …');
  const raster = element('div', 'raster');
  inhalt.append(plaetze, feld, raster);

  async function speichernUnd(aktion) {
    try { await aktion; liste = await favoritenLaden(id); zeichnen(); } catch (f) { toast('❌ ' + f.message); }
  }
  function zeichnen() {
    plaetze.innerHTML = '';
    for (let platz = 1; platz <= 4; platz++) {
      const f = liste.find((x) => x.platz === platz);
      const slot = element('div', f ? 'top4Platz' : 'top4Platz leer');
      if (f) {
        slot.append(posterBild(f.poster, 'w185'));
        const weg = element('button', 'top4Weg', '✕');
        weg.setAttribute('aria-label', t('✕ Entfernen'));
        weg.addEventListener('click', () => speichernUnd(pruefen(sb.from('favoriten').delete().match({ user_id: id, platz }))));
        slot.append(weg);
      } else slot.append(element('span', '', String(platz)));
      plaetze.append(slot);
    }
    raster.innerHTML = '';
    const suche = feld.value.trim().toLowerCase();
    const drin = new Set(liste.map((f) => f.typ + ':' + f.tmdb_id));
    [...gesehen]
      .filter((g) => !drin.has(schluessel(g)) && (!suche || g.titel.toLowerCase().includes(suche)))
      .sort((a, b) => (b.sterne || 0) - (a.sterne || 0) || new Date(b.datum) - new Date(a.datum))
      .slice(0, 60)
      .forEach((g) => {
        const k = element('button', 'rasterKachel');
        k.append(g.poster ? posterBild(g.poster, 'w342') : element('div', 'ersatz', g.titel));
        if (g.sterne) k.append(element('div', 'rasterSterne', sterneAnzeige(g.sterne)));
        k.addEventListener('click', () => {
          const frei = [1, 2, 3, 4].find((p) => !liste.some((f) => f.platz === p));
          if (!frei) return toast(t('Alle 4 Plätze sind voll – entferne zuerst einen.'));
          speichernUnd(pruefen(sb.from('favoriten').insert({ platz: frei, typ: g.typ, tmdb_id: g.id, titel: g.titel, jahr: g.jahr, poster: g.poster || null })));
        });
        raster.append(k);
      });
  }
  feld.addEventListener('input', zeichnen);
  zeichnen();
}

// ================= 🔁 Nochmal geschaut =================
function nochmalBereich(eintrag) {
  const box = element('div', 'nochmal');
  async function aendern(neu) {
    try {
      const id = await meineId();
      const daten = { nochmal: neu };
      if (neu.length > (eintrag.nochmal || []).length) daten.datum = new Date().toISOString();  // erscheint wieder im Feed
      await pruefen(sb.from('gesehen').update(daten).match({ user_id: id, typ: eintrag.typ, tmdb_id: eintrag.id }));
      eintrag.nochmal = neu;
      if (daten.datum) eintrag.datum = daten.datum;
      zeichnen();
      if (daten.datum) toast(t('🔁 {n}× gesehen', { n: neu.length + 1 }));
    } catch (f) { toast('❌ ' + f.message); }
  }
  function zeichnen() {
    box.innerHTML = '';
    const liste = eintrag.nochmal || [];
    box.append(knopf(t('🔁 Nochmal geschaut'), 'nebenKnopf', () => aendern([...liste, new Date().toISOString().slice(0, 10)])));
    if (liste.length) {
      const info = element('div', 'klein', t('{n}× gesehen · zuletzt {datum}', {
        n: liste.length + 1, datum: new Date(liste[liste.length - 1]).toLocaleDateString(LOCALE) }));
      info.append(document.createTextNode(' '), knopf(t('↩︎ Rückgängig'), 'textKnopf', () => aendern(liste.slice(0, -1))));
      box.append(info);
    }
  }
  zeichnen();
  return box;
}

// ================= 🌙 Heute Abend =================
document.querySelectorAll('#filterMerkliste .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    merkFilter = chip.dataset.filter;
    document.querySelectorAll('#filterMerkliste .chip').forEach((k) => k.classList.toggle('aktiv', k === chip));
    merklisteAnzeigen();
  });
});
function dauerText(film) {
  const min = laufzeiten[schluessel(film)];
  if (!min) return '';
  return '⏱ ' + (film.typ === 'serie' ? t('ca. {n} Min./Folge', { n: min }) : stunden(min));
}
// Welche Merkliste-Titel passen zum Filter? (null = kein Filter)
function merkFilterAnwenden(liste) {
  if (merkFilter === 'alle') return null;
  const imAbo = (f) => (verfuegbar[schluessel(f)] || []).length > 0;
  const lang = (f) => laufzeiten[schluessel(f)] || 999;
  return liste.filter((f) => imAbo(f) && (merkFilter !== 'kurz' || lang(f) <= 90)).sort((a, b) => lang(a) - lang(b));
}
