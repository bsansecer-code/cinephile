// 🎬 Cinephile – Detailseite
// ================= Detailseite =================
$('zurueckKnopf').addEventListener('click', detailsSchliessen);

function detailsSchliessen() {
  offenerFilm = null;
  $('detail').classList.add('versteckt');
  $('detailInhalt').innerHTML = '';             // stoppt auch den Trailer
  document.body.style.overflow = '';
}

async function detailsOeffnen(film, landAnzeige) {
  offenerFilm = film;
  $('detail').classList.remove('versteckt');
  $('detail').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  $('detailInhalt').innerHTML = '';
  $('detailInhalt').append(platzhalterDetails(film));
  try {
    const d = await server({ aktion: 'details', id: film.id, typ: film.typ, land: landAnzeige || profil.land });
    if (offenerFilm !== film) return;
    $('detailInhalt').style.paddingTop = '';
    $('detailInhalt').innerHTML = '';
    detailsAnzeigen(d);
  } catch (fehler) {
    $('detailInhalt').innerHTML = '';
    $('detailInhalt').append(element('div', 'meldung fehler', '❌ ' + fehler.message));
  }
}

function detailsAnzeigen(d) {
  const ziel = $('detailInhalt');
  if (d.hintergrund || d.poster) {
    const bild = element('img', 'hintergrund');
    bild.src = 'https://image.tmdb.org/t/p/w780' + (d.hintergrund || d.poster);
    ziel.append(bild);
  }
  const inhalt = element('div', 'detailInhalt');
  if (!d.hintergrund && !d.poster) inhalt.style.paddingTop = '70px';
  ziel.append(inhalt);

  inhalt.append(element('div', 'typ ' + d.typ, d.typ === 'serie' ? '📺 Serie' : '🎬 Film'));
  inhalt.append(element('h2', '', d.titel));
  const teile = [d.jahr];
  if (d.typ === 'serie' && d.staffeln) teile.push(d.staffeln + (d.staffeln === 1 ? ' Staffel' : ' Staffeln') + ' · ' + d.folgen + ' Folgen');
  if (d.laufzeit) teile.push(d.typ === 'serie' ? 'ca. ' + d.laufzeit + ' Min./Folge' : stunden(d.laufzeit));
  if (d.genres.length) teile.push(d.genres.join(', '));
  inhalt.append(element('div', 'unterzeile', teile.join(' · ')));
  if (d.originaltitel && d.originaltitel !== d.titel) {
    inhalt.append(element('div', 'klein', 'Originaltitel: ' + d.originaltitel));
  }

  const bewertungen = element('div', 'bewertungen');
  bewertungen.style.marginTop = '12px';
  bewertungen.append(element('div', 'badge', 'TMDB ' + d.tmdb.toFixed(1) + ' / 10'));
  inhalt.append(bewertungen);

  const kurz = { id: d.id, typ: d.typ, titel: d.titel, jahr: d.jahr, poster: d.poster };
  inhalt.append(element('div', 'klein', 'Deine Bewertung:'), sterneElement(kurz));
  if (meineSterne(kurz) === 0) inhalt.append(merkKnopf(kurz));
  detailsErweitern(inhalt, d, kurz, 'oben');

  inhalt.append(element('div', 'abschnitt', 'Worum geht es?'));
  inhalt.append(element('div', 'beschreibung', d.beschreibung || 'Keine deutsche Beschreibung vorhanden.'));

  if (d.trailer) {
    inhalt.append(element('div', 'abschnitt', '🎞️ Trailer'));
    const video = element('iframe', 'trailer');
    video.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(d.trailer) + '?playsinline=1';
    video.allow = 'encrypted-media; picture-in-picture; fullscreen';
    video.allowFullscreen = true;
    inhalt.append(video);
  }

  const s = d.streaming;
  inhalt.append(element('div', 'abschnitt', '📺 Wo streamen?'));
  const landWahl = $('land').cloneNode(true);
  landWahl.removeAttribute('id');
  landWahl.value = s.land;
  landWahl.style.marginBottom = '12px';
  landWahl.addEventListener('change', () => {
    // Nur für diese Ansicht – dein Land änderst du in ⚙️ Einstellungen
    detailsOeffnen(offenerFilm, landWahl.value);
  });
  inhalt.append(landWahl);
  let gefunden = false;
  [['Im Abo', s.abo], ['Leihen', s.leihen], ['Kaufen', s.kaufen]].forEach(([name, liste]) => {
    if (!liste.length) return;
    gefunden = true;
    inhalt.append(element('div', 'klein', name));
    const zeile = element('div', 'anbieterZeile');
    liste.forEach((a) => {
      const kasten = element('div', name === 'Im Abo' && profil.dienste.includes(a.id) && s.land === profil.land ? 'anbieter meins' : 'anbieter');
      if (a.logo) {
        const logo = element('img', '');
        logo.src = 'https://image.tmdb.org/t/p/w92' + a.logo;
        logo.alt = '';
        kasten.append(logo);
      }
      kasten.append(element('span', '', a.name));
      zeile.append(kasten);
    });
    inhalt.append(zeile);
  });
  if (!gefunden) inhalt.append(element('div', 'klein', 'Aktuell bei keinem Streaming-Dienst in diesem Land.'));
  if (s.link) {
    const mehr = element('a', 'link klein', 'Alle Angebote ansehen ↗');
    mehr.href = s.link;
    mehr.target = '_blank';
    inhalt.append(mehr);
  }

  detailsErweitern(inhalt, d, kurz, 'mitte');
  inhalt.append(element('div', 'abschnitt', '🎵 Soundtrack'));
  const spotify = element('a', 'spotify', '▶ Soundtrack auf Spotify');
  spotify.href = 'https://open.spotify.com/search/' + encodeURIComponent((d.originaltitel || d.titel) + ' soundtrack');
  spotify.target = '_blank';
  inhalt.append(spotify);
  detailsErweitern(inhalt, d, kurz, 'soundtrack', spotify);

  besetzungZeigen(inhalt, d);      // js/personen.js – Personen antippbar
  aehnlicheZeigen(inhalt, d);
  inhalt.append(element('p', 'quelle', 'Daten: TMDB · Streaming: JustWatch'));
}

// 169 → "2 Std. 49 Min."
function stunden(minuten) {
  const h = Math.floor(minuten / 60);
  const m = minuten % 60;
  return (h ? h + ' Std. ' : '') + m + ' Min.';
}
