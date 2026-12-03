// 🍿 Sofaclub – Start-Assistent für neue Nutzer + Lade-Platzhalter

const START_ZIEL = 5;   // ab so vielen Bewertungen gibt es gute Empfehlungen

async function startZeigen() {
  const inhalt = ebeneOeffnen();
  $('ebeneZurueck').classList.add('versteckt');
  const nr = ebeneNr;
  let bewertet = 0;

  inhalt.append(element('h2', '', t('🍿 Was hast du schon gesehen?')));
  inhalt.append(element('div', 'klein', t('Tippe auf Titel, die du kennst, und gib Sterne. Ab {n} Bewertungen weiss Sofaclub, was dir gefällt.', { n: START_ZIEL })));
  const leiste = element('div', 'startLeiste');
  const spur = element('div', 'spur'); const balken = element('div', 'balken'); spur.append(balken);
  const zaehler = element('div', 'klein', t('{a} von {b}', { a: 0, b: START_ZIEL }));
  const weiter = knopf(t('Überspringen'), 'nebenKnopf', () => startBeenden(bewertet));
  leiste.append(spur, zaehler, weiter);
  inhalt.append(leiste);
  const wechsel = element('div', 'klein', t('Du kommst von Letterboxd?') + ' ');
  const link = element('button', 'link', t('📥 Alles importieren'));
  link.addEventListener('click', () => { localStorage.setItem('startFertig', '1'); $('ebeneZurueck').classList.remove('versteckt'); letterboxdWaehlen(); });
  wechsel.append(link);
  inhalt.append(wechsel);

  const raster = element('div', 'raster');
  for (let i = 0; i < 12; i++) raster.append(element('div', 'rasterKachel skelett'));
  inhalt.append(raster);

  const aktualisieren = () => {
    balken.style.width = Math.min(100, (bewertet / START_ZIEL) * 100) + '%';
    zaehler.textContent = t('{a} von {b}', { a: bewertet, b: START_ZIEL });
    if (bewertet >= START_ZIEL) { weiter.textContent = t('Weiter zu deinen Empfehlungen ›'); weiter.className = 'grosserKnopf'; }
  };

  try {
    const { titel } = await server({ aktion: 'start' });
    if (nr !== ebeneNr) return;
    raster.innerHTML = '';
    titel.forEach((film) => {
      const k = rasterKachel(film, 0).cloneNode(true);   // Kopie ohne Standard-Klick (Details)
      k.addEventListener('click', () => {
        sterneBlatt(film, (wert) => {
          if (wert === undefined) return;
          const schon = gesehen.some((g) => g.id === film.id && g.typ === film.typ);
          if (!schon) bewertet++;
          gesehen = gesehen.filter((g) => !(g.id === film.id && g.typ === film.typ));
          gesehen.push({ ...film, sterne: wert, datum: new Date().toISOString() });
          speichern({ aktion: 'bewerten', film, sterne: wert });
          k.querySelectorAll('.rasterSterne, .gesehenMarke').forEach((x) => x.remove());
          k.append(wert ? element('div', 'rasterSterne', sterneAnzeige(wert)) : element('div', 'gesehenMarke', '✓'));
          k.classList.add('gewaehlt');
          aktualisieren();
        });
      });
      raster.append(k);
    });
  } catch (fehler) {
    raster.innerHTML = '';
    raster.append(element('div', 'meldung fehler', '❌ ' + fehler.message));
  }
}

function startBeenden(bewertet) {
  localStorage.setItem('startFertig', '1');
  $('ebeneZurueck').classList.remove('versteckt');
  ebeneSchliessen();
  tabZeigen('Entdecken');
  if (bewertet >= START_ZIEL) {
    empfehlungen = null;
    const chip = document.querySelector('#kategorien .chip[data-kategorie="fuerdich"]');
    if (chip) chip.click();
    toast(t('✨ Deine persönlichen Empfehlungen sind bereit'));
  }
}

// ---------- Lade-Platzhalter (statt "⏳ Lade …") ----------
function platzhalterKarte() {
  const k = element('div', 'swipeKarte skelett');
  const info = element('div', 'kartenInfo');
  info.append(element('div', 'skelettZeile breit'), element('div', 'skelettZeile'));
  k.append(info);
  return k;
}

function platzhalterDetails(film) {
  const box = element('div', 'platzhalterDetails');
  const bild = element('div', 'skelett bildFlaeche');
  if (film && film.poster) {
    const img = element('img', '');
    img.src = 'https://image.tmdb.org/t/p/w342' + film.poster; img.alt = '';
    bild.append(img);
  }
  box.append(bild);
  const text = element('div', 'detailInhalt');
  if (film && film.titel) text.append(element('h2', '', film.titel));
  ['breit', '', 'breit', 'breit', ''].forEach((b) => text.append(element('div', 'skelettZeile ' + b)));
  box.append(text);
  return box;
}

function platzhalterPerson(name) {
  const box = element('div', '');
  const kopf = element('div', 'personKopf');
  const text = element('div', '');
  text.append(element('h2', '', name || ''), element('div', 'skelettZeile'));
  kopf.append(element('div', 'personFoto skelett'), text);
  box.append(kopf);
  const reihe = element('div', 'raster');
  for (let i = 0; i < 6; i++) reihe.append(element('div', 'rasterKachel skelett'));
  box.append(reihe);
  return box;
}
