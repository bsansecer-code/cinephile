// 🎭 Sofaclub – Besetzung, Personen-Seiten (Schauspiel, Regie) und ähnliche Titel

// Auf der Detailseite: Regie + Besetzung, antippbar
function besetzungZeigen(inhalt, d) {
  const leute = [...(d.regie || []), ...(d.schauspieler || [])];
  if (!leute.length) return;
  inhalt.append(element('div', 'abschnitt', t('🎭 Besetzung & Regie')));
  const reihe = element('div', 'besetzung');
  leute.forEach((p) => {
    const person = element('button', 'person');
    const foto = element(p.bild ? 'img' : 'div', p.bild ? '' : 'leer');
    if (p.bild) { foto.src = 'https://image.tmdb.org/t/p/w185' + p.bild; foto.alt = ''; foto.loading = 'lazy'; }
    person.append(foto, element('div', 'name', p.name), element('div', 'rolle', rolleText(p.rolle)));
    if (p.rolle === 'Regie' || p.rolle === 'Idee') person.classList.add('regie');
    if (p.id) person.addEventListener('click', () => personOeffnenTmdb(p.id, p.name));
    reihe.append(person);
  });
  inhalt.append(reihe);
}

const rolleText = (r) => (/^(self|himself|herself)$/i.test(r || '') ? t('als sich selbst') : (r || '').split(', ').map((x) => (['Regie', 'Idee', 'Drehbuch'].includes(x) ? t(x) : x)).join(', '));

// "Ähnliche Titel" als Poster-Reihe
function aehnlicheZeigen(inhalt, d) {
  if (!d.aehnlich || !d.aehnlich.length) return;
  inhalt.append(element('div', 'abschnitt', t('🍿 Ähnliche Titel')));
  inhalt.append(posterReihe(d.aehnlich, (film) => detailsOeffnen(film)));
}

function posterReihe(titel, beiTipp) {
  const reihe = element('div', 'posterReihe');
  titel.forEach((film) => {
    const k = element('button', 'posterKachel');
    const bild = element('div', 'bild');
    if (film.poster) {
      const img = element('img', '');
      img.src = 'https://image.tmdb.org/t/p/w185' + film.poster; img.alt = ''; img.loading = 'lazy';
      bild.append(img);
    }
    const s = meineSterne(film);
    if (s) bild.append(element('div', 'rasterSterne', sterneAnzeige(s)));
    else if (gesehen.some((g) => g.id === film.id && g.typ === film.typ)) bild.append(element('div', 'gesehenMarke', '✓'));
    k.append(bild, element('div', 'titelKlein', film.titel), element('div', 'klein', film.jahr || ''));
    k.addEventListener('click', () => beiTipp(film));
    reihe.append(k);
  });
  return reihe;
}

// Personen-Seite in der Ebene
async function personOeffnenTmdb(id, name) {
  const inhalt = ebeneOeffnen();
  const nr = ebeneNr;
  inhalt.append(platzhalterPerson(name));
  try {
    const p = await server({ aktion: 'person', id });
    if (nr !== ebeneNr) return;                 // inzwischen etwas anderes geöffnet
    inhalt.innerHTML = '';
    personZeichnen(inhalt, p);
  } catch (fehler) {
    inhalt.innerHTML = '';
    inhalt.append(element('div', 'meldung fehler', '❌ ' + fehler.message));
  }
}

function alterText(geboren, gestorben) {
  if (!geboren) return '';
  const bis = gestorben ? new Date(gestorben) : new Date();
  const g = new Date(geboren);
  let jahre = bis.getFullYear() - g.getFullYear();
  if (bis < new Date(bis.getFullYear(), g.getMonth(), g.getDate())) jahre--;
  const datum = g.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
  return gestorben ? '* ' + datum + ' · † ' + t('mit {n}', { n: jahre }) : '* ' + datum + ' (' + jahre + ')';
}

function personZeichnen(inhalt, p) {
  const kopf = element('div', 'personKopf');
  const foto = element(p.bild ? 'img' : 'div', 'personFoto');
  if (p.bild) { foto.src = 'https://image.tmdb.org/t/p/w342' + p.bild; foto.alt = ''; }
  const text = element('div', '');
  text.append(element('h2', '', p.name), element('div', 'klein', t(p.bereich || '')));
  const alter = alterText(p.geboren, p.gestorben);
  if (alter) text.append(element('div', 'klein', alter));
  if (p.ort) text.append(element('div', 'klein', '📍 ' + p.ort));
  kopf.append(foto, text);
  inhalt.append(kopf);

  // Wie viel davon kenne ich?
  const meine = p.alle.filter((t) => gesehen.some((g) => g.id === t.id && g.typ === t.typ));
  const fortschritt = element('div', 'personFortschritt');
  const anteil = p.alle.length ? Math.round((meine.length / p.alle.length) * 100) : 0;
  const balken = element('div', 'spur'); const fuellung = element('div', 'balken'); fuellung.style.width = anteil + '%'; balken.append(fuellung);
  fortschritt.append(element('b', '', t('Du hast {a} von {b} Titeln gesehen', { a: meine.length, b: p.alle.length })), balken);
  const bewertet = meine.map((t) => meineSterne(t)).filter(Boolean);
  if (bewertet.length >= 2) {
    const schnitt = bewertet.reduce((a, b) => a + b, 0) / bewertet.length;
    fortschritt.append(element('div', 'klein', t('Deine Ø-Bewertung: {n} ★', { n: schnitt.toFixed(1) })));
  }
  inhalt.append(fortschritt);

  if (p.bio) {
    const bio = element('div', 'beschreibung bio', p.bio);
    bio.addEventListener('click', () => bio.classList.toggle('offen'));
    inhalt.append(bio);
  }
  if (p.bekannt.length) {
    inhalt.append(element('div', 'abschnitt', t('⭐ Bekannt für')));
    inhalt.append(posterReihe(p.bekannt, detailsVonEbene));
  }

  inhalt.append(element('div', 'abschnitt', t('🎬 Alle Titel ({n})', { n: p.alle.length })));
  const chips = element('div', 'chips');
  const raster = element('div', 'raster');
  let filterWahl = 'alle';
  const zeichnen = () => {
    raster.innerHTML = '';
    const liste = p.alle.filter((t) => filterWahl === 'alle' ||
      (filterWahl === 'gesehen') === gesehen.some((g) => g.id === t.id && g.typ === t.typ));
    if (!liste.length) raster.append(element('div', 'klein', filterWahl === 'gesehen' ? t('Noch keinen gesehen.') : t('Du kennst alle! 🏆')));
    liste.forEach((t) => {
      const zelle = element('div', 'personTitel');
      const kachel = rasterKachel(t, meineSterne(t));
      if (!meineSterne(t) && gesehen.some((g) => g.id === t.id && g.typ === t.typ)) kachel.append(element('div', 'gesehenMarke', '✓'));
      zelle.append(kachel, element('div', 'titelKlein', t.titel + (t.jahr && t.jahr !== '–' ? ' (' + t.jahr + ')' : '')));
      if (t.rolle) zelle.append(element('div', 'klein', rolleText(t.rolle)));
      raster.append(zelle);
    });
  };
  [['alle', 'Alle'], ['gesehen', '✓ Gesehen'], ['offen', 'Noch nicht gesehen']].forEach(([wert, name]) => {
    const c = element('button', wert === 'alle' ? 'chip aktiv' : 'chip', t(name));
    c.addEventListener('click', () => {
      filterWahl = wert;
      chips.querySelectorAll('.chip').forEach((x) => x.classList.toggle('aktiv', x === c));
      zeichnen();
    });
    chips.append(c);
  });
  inhalt.append(chips, raster);
  zeichnen();
  inhalt.append(element('p', 'quelle', t('Daten: TMDB')));
}
