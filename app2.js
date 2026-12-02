// 🎬 Cinephile – Teil 2: Profil (Tagebuch, Raster, Statistik, Serien), Listen, Freunde,
// Gemeinsam wischen, Trailer, Datenschutz.
// Nutzt Bausteine aus index.html: sb, server, speichern, pruefen, element, meldung, toast,
// filmKarte, detailsOeffnen, gesehen, merkliste, profil, schluessel, stunden.

const BILD = 'https://image.tmdb.org/t/p/';
let ich = null;              // mein Eintrag in "nutzer" (Benutzername) – null = noch keiner
let ichId = null;            // meine user_id
let fortschrittDaten = {};   // tmdb_id → staffeln_gesehen
let serienStand = {};        // tmdb_id → { staffeln, naechsteFolge, status }

// ---------- kleine Helfer ----------
function knopf(text, klasse, beiKlick) {
  const k = element('button', klasse || 'nebenKnopf', text);
  k.addEventListener('click', beiKlick);
  return k;
}
function posterBild(pfad, groesse) {
  if (!pfad) return element('div', 'leer');
  const img = element('img', '');
  img.src = BILD + (groesse || 'w185') + pfad;
  img.alt = '';
  img.loading = 'lazy';
  return img;
}
function segmenteEinrichten(id, beiWechsel) {
  document.querySelectorAll('#' + id + ' .segment').forEach((s) => {
    s.addEventListener('click', () => {
      document.querySelectorAll('#' + id + ' .segment').forEach((x) => x.classList.toggle('aktiv', x === s));
      beiWechsel(s.dataset.teil);
    });
  });
}
function teilZeigen(teile, aktiv) {
  teile.forEach((t) => $('teil' + t).classList.toggle('versteckt', t !== aktiv));
}

// Benutzernamen zu user_ids holen → { id: name }
async function namenLaden(ids) {
  if (!ids.length) return {};
  const zeilen = await pruefen(sb.from('nutzer').select('user_id, name').in('user_id', [...new Set(ids)]));
  const namen = {};
  zeilen.forEach((z) => { namen[z.user_id] = z.name; });
  return namen;
}

async function ichLaden() {
  const { data } = await sb.auth.getUser();
  ichId = data.user ? data.user.id : null;
  const zeilen = await pruefen(sb.from('nutzer').select('*').eq('user_id', ichId));
  ich = zeilen[0] || null;
}

// ================= 📚 Listen-Tab =================
let listenTeil = 'Merkliste';
segmenteEinrichten('listenSegmente', (teil) => { listenTeil = teil; listenTabAnzeigen(); });

function listenTabAnzeigen() {
  teilZeigen(['Merkliste', 'EigeneListen'], listenTeil);
  if (listenTeil === 'Merkliste') merklisteAnzeigen();
  else eigeneListenAnzeigen();
}

async function eigeneListenAnzeigen() {
  const ziel = $('teilEigeneListen');
  ziel.innerHTML = '';
  ziel.append(knopf('＋ Neue Liste', 'grosserKnopf', listeErstellen));
  const box = element('div', '');
  box.style.marginTop = '14px';
  box.append(element('div', 'meldung', '⏳ Lade Listen …'));
  ziel.append(box);
  try {
    const listen = await pruefen(sb.from('listen').select('*, listen_eintraege(poster, hinzugefuegt)')
      .eq('user_id', ichId).order('erstellt', { ascending: false }));
    box.innerHTML = '';
    if (!listen.length) box.append(element('div', 'meldung', 'Noch keine Listen. Erstelle z.B. „Beste Horrorfilme“ oder „Mit Freunden schauen“.'));
    listen.forEach((l) => box.append(listenKarte(l, true)));
  } catch (fehler) { box.innerHTML = ''; box.append(element('div', 'meldung fehler', '❌ ' + fehler.message)); }
}

function listenKarte(l, eigene) {
  const karte = element('div', 'listenKarte');
  const eintraege = (l.listen_eintraege || []).sort((a, b) => new Date(b.hinzugefuegt) - new Date(a.hinzugefuegt));
  karte.append(element('div', 'name', l.name),
    element('div', 'klein', eintraege.length + ' Titel' + (eigene ? (l.oeffentlich ? ' · 🌍 öffentlich' : ' · 🔒 privat') : '')));
  const mini = element('div', 'mini');
  eintraege.slice(0, 6).forEach((e) => mini.append(posterBild(e.poster, 'w92')));
  karte.append(mini);
  karte.addEventListener('click', () => listeOeffnen(l.id));
  return karte;
}

async function listeErstellen() {
  const name = (prompt('Name der neuen Liste:') || '').trim().slice(0, 80);
  if (!name) return null;
  try {
    const [l] = await pruefen(sb.from('listen').insert({ name }).select());
    toast('📚 Liste „' + name + '“ erstellt');
    if (listenTeil === 'EigeneListen' && !$('bereichListen').classList.contains('versteckt')) eigeneListenAnzeigen();
    return l;
  } catch (fehler) { toast('❌ ' + fehler.message); return null; }
}

async function listeOeffnen(id) {
  const inhalt = ebeneOeffnen();
  inhalt.append(element('div', 'meldung', '⏳ Lade Liste …'));
  try {
    const [l] = await pruefen(sb.from('listen').select('*, listen_eintraege(*)').eq('id', id));
    if (!l) throw new Error('Liste nicht gefunden');
    l.besitzer = (await namenLaden([l.user_id]))[l.user_id];
    const eigene = l.user_id === ichId;
    inhalt.innerHTML = '';
    inhalt.append(element('h2', '', l.name));
    inhalt.append(element('div', 'klein', (l.listen_eintraege.length) + ' Titel' + (eigene ? '' : ' · von @' + (l.besitzer || '?'))));
    if (l.beschreibung) inhalt.append(element('div', 'beschreibung', l.beschreibung));
    if (eigene) {
      const reihe = element('div', 'knopfReihe');
      reihe.append(
        knopf(l.oeffentlich ? '🌍 Öffentlich' : '🔒 Privat', 'nebenKnopf', async () => {
          await pruefen(sb.from('listen').update({ oeffentlich: !l.oeffentlich }).eq('id', id));
          listeOeffnen(id);
        }),
        knopf('✏️ Umbenennen', 'nebenKnopf', async () => {
          const neu = (prompt('Neuer Name:', l.name) || '').trim().slice(0, 80);
          if (!neu) return;
          await pruefen(sb.from('listen').update({ name: neu }).eq('id', id));
          listeOeffnen(id);
        }),
        knopf('🗑️', 'nebenKnopf', async () => {
          if (!confirm('Liste „' + l.name + '“ löschen?')) return;
          await pruefen(sb.from('listen').delete().eq('id', id));
          ebeneSchliessen(); toast('Liste gelöscht'); listenTabAnzeigen();
        })
      );
      inhalt.append(reihe);
      inhalt.append(element('div', 'klein', 'Titel hinzufügen: auf der Detailseite eines Films auf „📚 Zu Liste“ tippen.'));
    }
    const raster = element('div', 'raster');
    raster.style.marginTop = '14px';
    l.listen_eintraege.sort((a, b) => new Date(b.hinzugefuegt) - new Date(a.hinzugefuegt)).forEach((e) => {
      const film = { id: e.tmdb_id, typ: e.typ, titel: e.titel, jahr: e.jahr, poster: e.poster };
      const kachel = rasterKachel(film, meineSterne(film));
      if (eigene) {
        const weg = element('button', '', '✕');
        weg.style.cssText = 'position:absolute;top:4px;right:4px;width:28px;height:28px;border-radius:50%;background:rgba(0,0,0,.7);color:white;padding:0';
        weg.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          await pruefen(sb.from('listen_eintraege').delete().match({ liste_id: id, tmdb_id: e.tmdb_id, typ: e.typ }));
          kachel.remove();
        });
        kachel.append(weg);
      }
      raster.append(kachel);
    });
    inhalt.append(raster);
  } catch (fehler) { inhalt.innerHTML = ''; inhalt.append(element('div', 'meldung fehler', '❌ ' + fehler.message)); }
}

// Auswahl "Zu welcher Liste hinzufügen?"
async function zuListeHinzufuegen(film) {
  const inhalt = ebeneOeffnen();
  inhalt.append(element('h2', '', '📚 Zu Liste hinzufügen'), element('div', 'klein', film.titel));
  const box = element('div', 'auswahlListe');
  box.style.marginTop = '14px';
  inhalt.append(box);
  const zeichnen = async () => {
    box.innerHTML = '';
    const listen = await pruefen(sb.from('listen').select('id, name, listen_eintraege(tmdb_id, typ)').eq('user_id', ichId).order('erstellt', { ascending: false }));
    listen.forEach((l) => {
      const drin = l.listen_eintraege.some((e) => e.tmdb_id === film.id && e.typ === film.typ);
      const zeile = element('button', '');
      zeile.append(element('span', '', l.name), element('span', '', drin ? '✅' : '＋'));
      zeile.addEventListener('click', async () => {
        try {
          if (drin) await pruefen(sb.from('listen_eintraege').delete().match({ liste_id: l.id, tmdb_id: film.id, typ: film.typ }));
          else await pruefen(sb.from('listen_eintraege').insert({ liste_id: l.id, tmdb_id: film.id, typ: film.typ, titel: film.titel, jahr: film.jahr || '', poster: film.poster || '' }));
          toast(drin ? 'Aus „' + l.name + '“ entfernt' : '📚 Zu „' + l.name + '“ hinzugefügt');
          zeichnen();
        } catch (fehler) { toast('❌ ' + fehler.message); }
      });
      box.append(zeile);
    });
    box.append(knopf('＋ Neue Liste', 'grosserKnopf', async () => { if (await listeErstellen()) zeichnen(); }));
  };
  zeichnen().catch((f) => toast('❌ ' + f.message));
}

// ================= 👤 Profil-Tab =================
let profilTeil = 'Tagebuch';
segmenteEinrichten('profilSegmente', (teil) => { profilTeil = teil; profilAnzeigen(); });

function profilAnzeigen() {
  profilKopfZeichnen();
  teilZeigen(['Tagebuch', 'Raster', 'Statistik', 'Serien'], profilTeil);
  if (profilTeil === 'Tagebuch') gesehenAnzeigen();
  if (profilTeil === 'Raster') rasterAnzeigen();
  if (profilTeil === 'Statistik') statistikAnzeigen();
  if (profilTeil === 'Serien') serienAnzeigen();
}

function profilKopfZeichnen() {
  const ziel = $('profilKopf');
  ziel.innerHTML = '';
  const kopf = element('div', 'profilKopf');
  kopf.append(element('div', 'avatar', ich ? ich.name[0].toUpperCase() : '🎬'));
  const rechts = element('div', '');
  if (ich) rechts.append(element('div', 'profilName', '@' + ich.name));
  else rechts.append(knopf('＋ Benutzername wählen', 'nebenKnopf', benutzernameWaehlen));
  const zahlen = element('div', 'profilZahlen');
  const filme = gesehen.filter((f) => f.typ === 'film').length;
  const serien = gesehen.filter((f) => f.typ === 'serie').length;
  [[filme, 'Filme'], [serien, 'Serien'], [merkliste.length, 'Merkliste']].forEach(([z, t]) => {
    const d = element('div', ''); d.append(element('b', '', String(z)), document.createTextNode(t)); zahlen.append(d);
  });
  rechts.append(zahlen);
  kopf.append(rechts);
  ziel.append(kopf);
}

function rasterKachel(film, sterne) {
  const kachel = element('div', 'rasterKachel');
  if (film.poster) kachel.append(posterBild(film.poster, 'w342'));
  else kachel.append(element('div', 'ersatz', film.titel));
  if (sterne) kachel.append(element('div', 'rasterSterne', sterneAnzeige(sterne)));
  kachel.addEventListener('click', () => detailsVonEbene(film));
  return kachel;
}

function rasterAnzeigen() {
  const ziel = $('teilRaster');
  ziel.innerHTML = '';
  if (!gesehen.length) return ziel.append(element('div', 'meldung', 'Noch nichts gesehen – wische im 🃏 Entdecken-Tab!'));
  const raster = element('div', 'raster');
  [...gesehen].sort((a, b) => new Date(b.gesehenAm || b.datum) - new Date(a.gesehenAm || a.datum))
    .forEach((f) => raster.append(rasterKachel(f, f.sterne)));
  ziel.append(raster);
}

// ---------- 📊 Statistik ----------
let metadatenLaedt = false;
async function metadatenNachladen() {
  const fehlend = gesehen.filter((f) => f.laufzeit == null).slice(0, 40);
  if (!fehlend.length || metadatenLaedt) return false;
  metadatenLaedt = true;
  try {
    const { metadaten } = await server({ aktion: 'metadaten', titel: fehlend.map((f) => ({ id: f.id, typ: f.typ })) });
    const zeilen = fehlend.map((f) => {
      const m = metadaten[schluessel(f)] || { laufzeit: 0, genres: [] };
      f.laufzeit = m.laufzeit; f.genres = m.genres;
      return { tmdb_id: f.id, typ: f.typ, titel: f.titel, laufzeit: m.laufzeit, genres: m.genres };
    });
    await pruefen(sb.from('gesehen').upsert(zeilen));
    return true;
  } finally { metadatenLaedt = false; }
}

async function statistikAnzeigen() {
  const ziel = $('teilStatistik');
  if (!gesehen.length) { ziel.innerHTML = ''; return ziel.append(element('div', 'meldung', 'Bewerte ein paar Titel, dann siehst du hier deine Statistik.')); }
  statistikZeichnen(ziel);
  if (gesehen.some((f) => f.laufzeit == null)) {
    ziel.prepend(element('div', 'klein', '⏳ Berechne Laufzeiten & Genres …'));
    try { while (await metadatenNachladen()) { /* in Paketen à 40 */ } } catch (e) { toast('❌ ' + e.message); }
    if (profilTeil === 'Statistik') statistikZeichnen(ziel);
  }
}

function statistikDaten() {
  const jahr = new Date().getFullYear();
  const minuten = gesehen.reduce((s, f) => s + (f.laufzeit || 0), 0);
  const mitSternen = gesehen.filter((f) => f.sterne);
  const schnitt = mitSternen.length ? mitSternen.reduce((s, f) => s + f.sterne, 0) / mitSternen.length : 0;
  const genres = {};
  gesehen.forEach((f) => (f.genres || []).forEach((g) => { genres[g] = (genres[g] || 0) + (f.sterne >= 4 ? 2 : 1); }));
  const topGenres = Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const diesesJahr = gesehen.filter((f) => new Date(f.gesehenAm || f.datum).getFullYear() === jahr);
  const verteilung = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((n) => [n, gesehen.filter((f) => f.sterne === n).length])
    .filter(([n, z]) => z || n % 1 === 0);
  const top = [...gesehen].filter((f) => f.sterne === 5).sort((a, b) => new Date(b.datum) - new Date(a.datum)).slice(0, 10);
  return { jahr, minuten, schnitt, topGenres, diesesJahr, verteilung, top };
}

function statistikZeichnen(ziel) {
  ziel.innerHTML = '';
  const st = statistikDaten();
  const kacheln = element('div', 'kacheln');
  const kachel = (zahl, text) => { const k = element('div', 'kachel'); k.append(element('b', '', zahl), element('span', '', text)); return k; };
  kacheln.append(
    kachel(String(gesehen.length), 'Titel gesehen'),
    kachel(Math.round(st.minuten / 60) + ' h', 'geschaut (Serien geschätzt)'),
    kachel(st.schnitt ? st.schnitt.toFixed(1) + ' ★' : '–', 'Ø deine Bewertung'),
    kachel(String(st.diesesJahr.length), 'Titel in ' + st.jahr)
  );
  ziel.append(kacheln);

  const balken = (titel, eintraege, max) => {
    ziel.append(element('div', 'abschnitt', titel));
    eintraege.forEach(([name, zahl]) => {
      const zeile = element('div', 'balkenZeile');
      const b = element('div', 'balken'); b.style.width = (max ? (zahl / max) * 100 : 0) + '%';
      const spur = element('div', ''); spur.append(b);
      zeile.append(element('div', 'name', name), spur, element('div', 'zahl', String(zahl)));
      ziel.append(zeile);
    });
  };
  if (st.topGenres.length) balken('🎭 Lieblingsgenres', st.topGenres, st.topGenres[0][1]);
  balken('⭐ Deine Bewertungen', st.verteilung.map(([n, z]) => [sterneAnzeige(n), z]), Math.max(1, ...st.verteilung.map((v) => v[1])));

  if (st.top.length) {
    ziel.append(element('div', 'abschnitt', '🏆 Deine 5-Sterne-Titel'));
    const raster = element('div', 'raster');
    st.top.forEach((f) => raster.append(rasterKachel(f, 5)));
    ziel.append(raster);
  }
  const teilen = knopf('📤 Jahresrückblick ' + st.jahr + ' teilen', 'grosserKnopf', () => {
    const text = '🎬 Mein Cinephile-Jahr ' + st.jahr + ': ' + st.diesesJahr.length + ' Titel, ' +
      Math.round(st.minuten / 60) + ' Stunden insgesamt' +
      (st.topGenres.length ? ', Lieblingsgenre: ' + st.topGenres[0][0] : '') +
      (st.top.length ? '. Top-Titel: ' + st.top.slice(0, 3).map((f) => f.titel).join(', ') : '') + ' 🍿';
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else { navigator.clipboard.writeText(text).then(() => toast('📋 Text kopiert')); }
  });
  teilen.style.marginTop = '20px';
  ziel.append(teilen);
}

// ---------- 📺 Serien-Fortschritt ----------
async function fortschrittLaden() {
  const zeilen = await pruefen(sb.from('fortschritt').select('tmdb_id, staffeln_gesehen'));
  fortschrittDaten = {};
  zeilen.forEach((z) => { fortschrittDaten[z.tmdb_id] = z.staffeln_gesehen; });
}

async function fortschrittSetzen(serie, staffeln) {
  staffeln = Math.max(0, staffeln);
  fortschrittDaten[serie.id] = staffeln;
  await pruefen(sb.from('fortschritt').upsert({ tmdb_id: serie.id, titel: serie.titel, poster: serie.poster || '',
    staffeln_gesehen: staffeln, aktualisiert: new Date().toISOString() }));
}

function meineSerien() {
  const alle = {};
  [...gesehen, ...merkliste].filter((f) => f.typ === 'serie').forEach((f) => { alle[f.id] = f; });
  return Object.values(alle);
}

async function serienAnzeigen() {
  const ziel = $('teilSerien');
  ziel.innerHTML = '';
  const serien = meineSerien();
  if (!serien.length) return ziel.append(element('div', 'meldung', 'Noch keine Serien. Bewerte oder merke dir Serien, dann siehst du hier deinen Fortschritt und neue Staffeln.'));
  ziel.append(element('div', 'meldung', '⏳ Prüfe neue Staffeln …'));
  try {
    await fortschrittLaden();
    const offen = serien.map((s) => s.id).filter((id) => !(id in serienStand));
    if (offen.length) Object.assign(serienStand, (await server({ aktion: 'serienstand', ids: offen })).stand);
  } catch (fehler) { toast('❌ ' + fehler.message); }
  if (profilTeil !== 'Serien') return;
  ziel.innerHTML = '';
  const zeile = (serie) => {
    const stand = serienStand[serie.id] || {};
    const gesehenZahl = fortschrittDaten[serie.id] || 0;
    const karte = element('div', 'karte');
    karte.append(serie.poster ? Object.assign(element('img', 'poster'), { src: BILD + 'w185' + serie.poster }) : element('div', 'poster'));
    const infos = element('div', 'infos');
    infos.append(element('div', 'titel', serie.titel));
    if (stand.staffeln && gesehenZahl > 0 && stand.staffeln > gesehenZahl) infos.append(element('span', 'neu', '🆕 Neue Staffel!'));
    infos.append(element('div', 'jahr', 'Staffel ' + gesehenZahl + ' von ' + (stand.staffeln || '?') + ' gesehen'));
    if (stand.naechsteFolge) infos.append(element('div', 'klein', '📅 Nächste Folge: ' + new Date(stand.naechsteFolge).toLocaleDateString('de-CH')));
    else if (stand.status === 'Ended') infos.append(element('div', 'klein', '✔ Serie abgeschlossen'));
    const zaehler = element('div', 'zaehler');
    const aendern = async (delta) => {
      const neu = Math.min(stand.staffeln || 99, Math.max(0, gesehenZahl + delta));
      try { await fortschrittSetzen(serie, neu); serienAnzeigen(); } catch (f) { toast('❌ ' + f.message); }
    };
    zaehler.append(knopf('−', '', () => aendern(-1)), element('span', 'klein', 'Staffeln'), knopf('＋', '', () => aendern(1)));
    infos.append(zaehler);
    karte.append(infos);
    karte.addEventListener('click', (e) => { if (!e.target.closest('button')) detailsOeffnen(serie); });
    return karte;
  };
  const neu = serien.filter((s) => (fortschrittDaten[s.id] || 0) > 0 && (serienStand[s.id] || {}).staffeln > fortschrittDaten[s.id]);
  const rest = serien.filter((s) => !neu.includes(s));
  if (neu.length) { ziel.append(element('div', 'abschnitt', '🆕 Neue Staffeln für dich')); neu.forEach((s) => ziel.append(zeile(s))); }
  ziel.append(element('div', 'abschnitt', '📺 Alle deine Serien'));
  rest.forEach((s) => ziel.append(zeile(s)));
}

// ================= Benutzername & Privatsphäre =================
async function benutzernameWaehlen() {
  let vorschlag = ich ? ich.name : '';
  while (true) {
    const name = (prompt('Wähle deinen Benutzernamen (3–20 Zeichen: a–z, 0–9, _):', vorschlag) || '').trim().toLowerCase();
    if (!name) return false;
    if (!/^[a-z0-9_]{3,20}$/.test(name)) { alert('Nur a–z, 0–9 und _ erlaubt, 3 bis 20 Zeichen.'); vorschlag = name; continue; }
    const { error } = await sb.from('nutzer').upsert({ name, privat: ich ? ich.privat : false });
    if (error) {
      if (/duplicate|unique/i.test(error.message)) { alert('„' + name + '“ ist leider schon vergeben.'); vorschlag = name; continue; }
      toast('❌ ' + error.message); return false;
    }
    await ichLaden();
    toast('👋 Hallo @' + name + '!');
    profilKopfZeichnen();
    einstellungenProfilZeichnen();
    if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen();
    return true;
  }
}

function einstellungenProfilZeichnen() {
  const ziel = $('einstellungenProfil');
  ziel.innerHTML = '';
  if (!ich) {
    ziel.append(element('div', 'klein', 'Ohne Benutzernamen ist alles privat. Mit Benutzernamen können Freunde dich finden.'));
    ziel.append(knopf('＋ Benutzername wählen', 'nebenKnopf', benutzernameWaehlen));
    return;
  }
  ziel.append(element('div', 'klein', 'Benutzername: @' + ich.name));
  ziel.append(knopf('✏️ Ändern', 'nebenKnopf', benutzernameWaehlen));
  const zeile = element('label', 'umschalter');
  const text = element('div', '');
  text.append(element('b', '', '🔒 Privates Profil'), element('div', 'klein', 'Wenn an: Niemand ausser dir sieht deine Bewertungen und Listen.'));
  const schalter = element('input', '');
  schalter.type = 'checkbox';
  schalter.checked = ich.privat;
  schalter.addEventListener('change', async () => {
    try { await pruefen(sb.from('nutzer').update({ privat: schalter.checked }).eq('user_id', ichId)); ich.privat = schalter.checked;
          toast(schalter.checked ? '🔒 Profil ist jetzt privat' : '🌍 Profil ist jetzt öffentlich'); }
    catch (f) { toast('❌ ' + f.message); schalter.checked = !schalter.checked; }
  });
  zeile.append(text, schalter);
  ziel.append(zeile);
}
$('kontoKnopf').addEventListener('click', () => einstellungenProfilZeichnen());

// ================= 👥 Freunde-Tab =================
async function freundeAnzeigen() {
  const ziel = $('bereichFreunde');
  ziel.innerHTML = '';

  // 🎉 Gemeinsam wischen
  const gross = element('div', 'grossKarte');
  gross.append(element('h3', '', '🎉 Gemeinsam wischen'),
    element('div', 'klein', 'Filmabend? Alle wischen dieselben Karten – sobald alle 👍 sagen, habt ihr einen Match!'));
  const reihe = element('div', 'knopfReihe');
  reihe.append(knopf('Runde starten', 'grosserKnopf', rundeStarten), knopf('Mit Code beitreten', 'nebenKnopf', rundeBeitreten));
  gross.append(reihe);
  ziel.append(gross);

  if (!ich) {
    ziel.append(element('div', 'meldung', 'Wähle einen Benutzernamen, damit Freunde dich finden können.'));
    ziel.append(knopf('＋ Benutzername wählen', 'grosserKnopf', benutzernameWaehlen));
    return;
  }

  // 🔍 Freunde suchen
  ziel.append(element('div', 'abschnitt', '🔍 Freunde finden'));
  const feld = element('input', '');
  feld.placeholder = 'Benutzername suchen …';
  feld.autocapitalize = 'off';
  const treffer = element('div', '');
  let timer = null;
  feld.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = feld.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      treffer.innerHTML = '';
      if (q.length < 2) return;
      const leute = await pruefen(sb.from('nutzer').select('user_id, name').ilike('name', q + '%').neq('user_id', ichId).limit(10));
      if (!leute.length) treffer.append(element('div', 'klein', 'Niemand gefunden.'));
      leute.forEach((p) => treffer.append(personZeile(p)));
    }, 350);
  });
  ziel.append(feld, treffer);

  // Ich folge … + Feed
  const feedBox = element('div', '');
  ziel.append(feedBox);
  feedBox.append(element('div', 'meldung', '⏳ Lade Neuigkeiten …'));
  try {
    const folge = await pruefen(sb.from('folgt').select('gefolgt').eq('follower', ichId));
    const namen = await namenLaden(folge.map((f) => f.gefolgt));
    feedBox.innerHTML = '';
    feedBox.append(element('div', 'abschnitt', '👥 Du folgst (' + Object.keys(namen).length + ')'));
    if (!folge.length) feedBox.append(element('div', 'klein', 'Noch niemandem. Suche oben nach dem Benutzernamen deiner Freunde.'));
    Object.entries(namen).forEach(([user_id, name]) => feedBox.append(personZeile({ user_id, name })));
    if (!Object.keys(namen).length) return;
    const feed = await pruefen(sb.from('gesehen').select('*').in('user_id', Object.keys(namen))
      .order('datum', { ascending: false }).limit(40));
    feedBox.append(element('div', 'abschnitt', '📰 Neuigkeiten'));
    if (!feed.length) feedBox.append(element('div', 'klein', 'Noch keine Aktivität.'));
    feed.forEach((z) => feedBox.append(feedEintrag(z, namen[z.user_id])));
  } catch (fehler) { feedBox.innerHTML = ''; feedBox.append(element('div', 'meldung fehler', '❌ ' + fehler.message)); }
}

function personZeile(p) {
  const zeile = element('div', 'person2');
  const wer = element('div', 'wer');
  wer.append(element('b', '', '@' + p.name));
  zeile.append(element('div', 'avatar klein', p.name[0].toUpperCase()), wer, element('span', 'klein', '›'));
  zeile.addEventListener('click', () => personOeffnen(p.user_id));
  return zeile;
}

function feedEintrag(z, name) {
  const film = { id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster };
  const zeile = element('div', 'feedEintrag');
  zeile.append(posterBild(z.poster, 'w92'));
  const was = element('div', 'was');
  was.append(element('b', '', '@' + (name || '?')), document.createTextNode(' hat '), element('b', '', z.titel),
    document.createTextNode(' bewertet: ' + sterneAnzeige(z.sterne, true)));
  was.append(element('div', 'klein', new Date(z.datum).toLocaleDateString('de-CH')));
  if (z.notiz) {
    const r = element('div', z.spoiler ? 'review spoiler' : 'review', z.notiz);
    if (z.spoiler) r.addEventListener('click', (e) => { e.stopPropagation(); r.classList.remove('spoiler'); });
    was.append(r);
  }
  zeile.append(was);
  zeile.addEventListener('click', () => detailsVonEbene(film));
  return zeile;
}

// Geschmacks-Match: wie ähnlich bewertet ihr dieselben Titel? (mind. 3 gemeinsame)
function geschmacksMatch(ihre) {
  const meine = {};
  gesehen.forEach((f) => { if (f.sterne) meine[f.typ + ':' + f.id] = Number(f.sterne); });
  const gemeinsam = ihre.filter((z) => z.sterne && meine[z.typ + ':' + z.tmdb_id]);
  if (gemeinsam.length < 3) return { prozent: null, gemeinsam: gemeinsam.length };
  const abstand = gemeinsam.reduce((s, z) => s + Math.abs(Number(z.sterne) - meine[z.typ + ':' + z.tmdb_id]), 0) / gemeinsam.length;
  return { prozent: Math.round((1 - abstand / 4) * 100), gemeinsam: gemeinsam.length };
}

async function personOeffnen(userId) {
  const inhalt = ebeneOeffnen();
  inhalt.append(element('div', 'meldung', '⏳ Lade Profil …'));
  try {
    const [[p], ihre, folgerAnzahl, ichFolge, ihreListen] = await Promise.all([
      pruefen(sb.from('nutzer').select('*').eq('user_id', userId)),
      pruefen(sb.from('gesehen').select('*').eq('user_id', userId).order('datum', { ascending: false })),
      sb.from('folgt').select('*', { count: 'exact', head: true }).eq('gefolgt', userId).then((r) => r.count || 0),
      pruefen(sb.from('folgt').select('gefolgt').eq('follower', ichId).eq('gefolgt', userId)),
      pruefen(sb.from('listen').select('*, listen_eintraege(poster, hinzugefuegt)').eq('user_id', userId).order('erstellt', { ascending: false })),
    ]);
    if (!p) throw new Error('Profil nicht gefunden');
    inhalt.innerHTML = '';
    const kopf = element('div', 'profilKopf');
    kopf.append(element('div', 'avatar', p.name[0].toUpperCase()));
    const rechts = element('div', '');
    rechts.append(element('div', 'profilName', '@' + p.name));
    const zahlen = element('div', 'profilZahlen');
    [[ihre.length, 'gesehen'], [folgerAnzahl, 'Follower']].forEach(([z, t]) => {
      const d = element('div', ''); d.append(element('b', '', String(z)), document.createTextNode(t)); zahlen.append(d);
    });
    rechts.append(zahlen);
    kopf.append(rechts);
    inhalt.append(kopf);

    let folgeIch = ichFolge.length > 0;
    const folgenKnopf = knopf(folgeIch ? '✓ Du folgst' : '＋ Folgen', folgeIch ? 'nebenKnopf' : 'grosserKnopf', async () => {
      try {
        if (folgeIch) await pruefen(sb.from('folgt').delete().match({ follower: ichId, gefolgt: userId }));
        else await pruefen(sb.from('folgt').insert({ gefolgt: userId }));
        folgeIch = !folgeIch;
        folgenKnopf.textContent = folgeIch ? '✓ Du folgst' : '＋ Folgen';
        folgenKnopf.className = folgeIch ? 'nebenKnopf' : 'grosserKnopf';
      } catch (f) { toast('❌ ' + f.message); }
    });
    if (userId !== ichId) inhalt.append(folgenKnopf);

    if (p.privat) { inhalt.append(element('div', 'meldung', '🔒 Dieses Profil ist privat.')); return; }

    const m = geschmacksMatch(ihre);
    const matchBox = element('div', 'grossKarte');
    matchBox.style.marginTop = '14px';
    if (m.prozent !== null) {
      matchBox.append(element('div', 'match', m.prozent + ' % Match'),
        element('div', 'klein', 'Geschmacks-Übereinstimmung bei ' + m.gemeinsam + ' gemeinsam bewerteten Titeln'));
    } else {
      matchBox.append(element('b', '', 'Geschmacks-Match'),
        element('div', 'klein', 'Bewertet mindestens 3 gleiche Titel, dann seht ihr, wie gut euer Geschmack passt (bisher ' + m.gemeinsam + ').'));
    }
    inhalt.append(matchBox);

    // Ihre Lieblinge, die ich noch nicht kenne
    const meineKeys = new Set([...gesehen, ...merkliste].map((f) => schluessel(f)));
    const tipps = ihre.filter((z) => Number(z.sterne) >= 4 && !meineKeys.has(z.typ + ':' + z.tmdb_id)).slice(0, 9);
    if (tipps.length) {
      inhalt.append(element('div', 'abschnitt', '💡 Tipps von @' + p.name));
      const raster = element('div', 'raster');
      tipps.forEach((z) => raster.append(rasterKachel({ id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster }, z.sterne)));
      inhalt.append(raster);
    }
    if (ihreListen.length) {
      inhalt.append(element('div', 'abschnitt', '📚 Listen'));
      ihreListen.forEach((l) => inhalt.append(listenKarte(l, false)));
    }
    inhalt.append(element('div', 'abschnitt', '📖 Zuletzt gesehen'));
    ihre.slice(0, 30).forEach((z) => inhalt.append(feedEintrag(z, p.name)));
  } catch (fehler) { inhalt.innerHTML = ''; inhalt.append(element('div', 'meldung fehler', '❌ ' + fehler.message)); }
}

// ================= 🎉 Gemeinsam wischen =================
let runde = null;          // aktuelle Runde
let rundenStapel = [];
let rundenSeite = 0;
let rundenTimer = null;
let meineStimmen = new Set();
let bekannteMatches = new Set();

async function rundeStarten() {
  try {
    const { data, error } = await sb.rpc('runde_erstellen', {
      p_kategorie: kategorie === 'fuerdich' ? 'beliebt' : kategorie,
      p_land: profil.land,
      p_dienste: nurMeine ? profil.dienste : [],
    });
    if (error) throw new Error(error.message);
    rundeOeffnen(data);
  } catch (f) { toast('❌ ' + f.message); }
}

async function rundeBeitreten() {
  const code = (prompt('Code der Runde (6 Zeichen):') || '').trim().toUpperCase();
  if (!code) return;
  const { data, error } = await sb.rpc('runde_beitreten', { p_code: code });
  if (error) return toast('❌ ' + (/nicht gefunden/i.test(error.message) ? 'Code nicht gefunden' : error.message));
  rundeOeffnen(data);
}

async function rundeOeffnen(r) {
  runde = r;
  rundenStapel = []; rundenSeite = 0; bekannteMatches = new Set();
  const inhalt = ebeneOeffnen(() => { clearInterval(rundenTimer); runde = null; });
  inhalt.append(element('h2', '', '🎉 Gemeinsam wischen'));
  inhalt.append(element('div', 'klein', 'Teile diesen Code mit deinen Freunden:'));
  inhalt.append(element('div', 'code', r.code));
  const teilen = knopf('📤 Code teilen', 'nebenKnopf', () => {
    const text = '🎬 Gemeinsam Film aussuchen in Cinephile! Code: ' + r.code + '\n' + location.origin + location.pathname;
    if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard.writeText(text).then(() => toast('📋 Kopiert'));
  });
  teilen.style.width = '100%';
  inhalt.append(teilen);
  inhalt.append(Object.assign(element('div', 'klein'), { id: 'rundenMitglieder' }));
  inhalt.append(Object.assign(element('div', ''), { id: 'rundenMatches' }));
  const stapelBox = element('div', 'stapel');
  stapelBox.id = 'rundenStapel';
  inhalt.append(stapelBox);
  const knoepfe = element('div', 'swipeKnoepfe');
  const nein = knopf('', 'rund gross', () => rundeAbstimmen(false));
  nein.style.color = '#FF4D5E'; nein.textContent = '✕'; nein.style.fontSize = '28px';
  const ja = knopf('', 'rund gross', () => rundeAbstimmen(true));
  ja.style.color = '#34D399'; ja.textContent = '✓'; ja.style.fontSize = '28px';
  knoepfe.append(nein, ja);
  inhalt.append(knoepfe);
  inhalt.append(element('div', 'hinweis', '→ würde ich schauen · ← eher nicht'));

  try {
    const stimmen = await pruefen(sb.from('runden_stimmen').select('tmdb_id, typ').eq('runde_id', r.id).eq('user_id', ichId));
    meineStimmen = new Set(stimmen.map((s) => s.typ + ':' + s.tmdb_id));
  } catch (e) { meineStimmen = new Set(); }
  await rundenStapelFuellen();
  rundeAktualisieren();
  clearInterval(rundenTimer);
  rundenTimer = setInterval(rundeAktualisieren, 4000);
}

async function rundenStapelFuellen() {
  while (runde && rundenStapel.length < 5 && rundenSeite < 50) {
    rundenSeite++;
    const { titel } = await server({ aktion: 'entdecken', kategorie: runde.kategorie, seite: rundenSeite, land: runde.land, dienste: runde.dienste });
    if (!titel.length) break;
    titel.forEach((t) => { if (!meineStimmen.has(schluessel(t))) rundenStapel.push(t); });
  }
  rundenStapelZeichnen();
}

function rundenStapelZeichnen() {
  const box = $('rundenStapel');
  if (!box) return;
  box.innerHTML = '';
  if (!rundenStapel.length) return box.append(element('div', 'meldung', 'Keine Karten mehr 🎉 Warte auf die anderen …'));
  if (rundenStapel[1]) box.append(swipeKarte(rundenStapel[1], true));
  const oben = swipeKarte(rundenStapel[0], true);
  oben.classList.remove('dahinter');
  einfachWischen(oben, rundenStapel[0]);
  box.append(oben);
}

// Einfaches Links/Rechts-Wischen für Runden
function einfachWischen(karte, film) {
  let x0 = 0, dx = 0, aktiv = false;
  karte.addEventListener('pointerdown', (e) => { aktiv = true; x0 = e.clientX; dx = 0; karte.style.transition = 'none'; karte.setPointerCapture(e.pointerId); });
  karte.addEventListener('pointermove', (e) => {
    if (!aktiv) return;
    dx = e.clientX - x0;
    karte.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 15 + 'deg)';
  });
  const los = () => {
    if (!aktiv) return; aktiv = false; karte.style.transition = '';
    if (dx > 110) return rundeAbstimmen(true);
    if (dx < -110) return rundeAbstimmen(false);
    if (Math.abs(dx) < 6) detailsVonEbene(film);
    karte.style.transform = '';
  };
  karte.addEventListener('pointerup', los);
  karte.addEventListener('pointercancel', los);
}

let rundeBeschaeftigt = false;
async function rundeAbstimmen(ja) {
  const film = rundenStapel[0];
  if (!film || !runde || rundeBeschaeftigt) return;
  rundeBeschaeftigt = true;
  const karte = $('rundenStapel').lastElementChild;
  if (karte) { karte.style.transition = 'transform .3s ease-in'; karte.style.transform = 'translateX(' + (ja ? 600 : -600) + 'px) rotate(' + (ja ? 30 : -30) + 'deg)'; }
  meineStimmen.add(schluessel(film));
  sb.from('runden_stimmen').upsert({ runde_id: runde.id, tmdb_id: film.id, typ: film.typ, titel: film.titel,
    jahr: film.jahr || '', poster: film.poster || '', ja }).then(({ error }) => { if (error) toast('❌ ' + error.message); else if (ja) rundeAktualisieren(); });
  setTimeout(() => {
    rundenStapel.shift();
    rundenStapelZeichnen();
    rundeBeschaeftigt = false;
    if (rundenStapel.length < 5) rundenStapelFuellen().catch((f) => toast('❌ ' + f.message));
  }, 250);
}

async function rundeAktualisieren() {
  if (!runde) return;
  try {
    const [mitglieder, stimmen] = await Promise.all([
      pruefen(sb.from('runden_mitglieder').select('user_id').eq('runde_id', runde.id)),
      pruefen(sb.from('runden_stimmen').select('user_id, tmdb_id, typ, titel, jahr, poster').eq('runde_id', runde.id).eq('ja', true)),
    ]);
    const namen = await namenLaden(mitglieder.map((m) => m.user_id));
    const box = $('rundenMitglieder');
    if (!box) return;
    box.textContent = '👥 ' + mitglieder.length + ' dabei: ' + mitglieder.map((m) => m.user_id === ichId ? 'du' : (namen[m.user_id] ? '@' + namen[m.user_id] : 'Gast')).join(', ') +
      (mitglieder.length < 2 ? ' – warte auf Freunde …' : '');
    if (mitglieder.length < 2) return;
    const zaehlung = {};
    stimmen.forEach((s) => { const k = s.typ + ':' + s.tmdb_id; (zaehlung[k] ||= { s, n: 0 }).n++; });
    const matches = Object.entries(zaehlung).filter(([, v]) => v.n >= mitglieder.length).map(([k, v]) => ({ k, ...v.s }));
    const ziel = $('rundenMatches');
    ziel.innerHTML = '';
    matches.forEach((m) => {
      const banner = element('div', 'matchBanner');
      banner.append(element('div', '', '🎉 MATCH! Alle wollen:'), element('div', 'titel2', m.titel + ' (' + m.jahr + ')'));
      banner.addEventListener('click', () => detailsVonEbene({ id: m.tmdb_id, typ: m.typ, titel: m.titel, jahr: m.jahr, poster: m.poster }));
      ziel.append(banner);
      if (!bekannteMatches.has(m.k)) {
        bekannteMatches.add(m.k);
        toast('🎉 Match: ' + m.titel);
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      }
    });
  } catch (e) { /* nächster Versuch in 4 s */ }
}

// ================= Ebene (Overlay) =================
let ebeneBeimSchliessen = null;
function ebeneOeffnen(beimSchliessen) {
  if (ebeneBeimSchliessen) ebeneBeimSchliessen();
  ebeneBeimSchliessen = beimSchliessen || null;
  $('ebene').classList.remove('versteckt');
  $('ebene').style.zIndex = 13;      // über der Detailseite …
  $('detail').style.zIndex = '';
  $('ebene').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  const inhalt = $('ebeneInhalt');
  inhalt.innerHTML = '';
  return inhalt;
}
function ebeneSchliessen() {
  if (ebeneBeimSchliessen) ebeneBeimSchliessen();
  ebeneBeimSchliessen = null;
  $('ebene').classList.add('versteckt');
  $('ebeneInhalt').innerHTML = '';
  document.body.style.overflow = '';
}
$('ebeneZurueck').addEventListener('click', ebeneSchliessen);
// … ausser man öffnet aus der Ebene heraus einen Film: dann kommt die Detailseite nach oben
function detailsVonEbene(film) {
  if (!$('ebene').classList.contains('versteckt')) $('detail').style.zIndex = 14;
  detailsOeffnen(film);
}

// ================= 🎞️ Trailer (gedrückt halten) & Videos =================
function videoZeigen(key) {
  $('trailerEbene').classList.remove('versteckt');
  const inhalt = $('trailerInhalt');
  inhalt.innerHTML = '';
  const video = element('iframe', 'trailer');
  video.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(key) + '?autoplay=1&playsinline=1';
  video.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  video.allowFullscreen = true;
  const zu = knopf('✕ Schliessen', 'nebenKnopf', trailerSchliessen);
  zu.style.cssText = 'display:block;margin:14px auto 0';
  inhalt.append(video, zu);
}
function trailerSchliessen() { $('trailerEbene').classList.add('versteckt'); $('trailerInhalt').innerHTML = ''; }
$('trailerEbene').addEventListener('click', (e) => { if (e.target.id === 'trailerEbene') trailerSchliessen(); });

async function trailerZeigen(film) {
  if (navigator.vibrate) navigator.vibrate(30);
  $('trailerEbene').classList.remove('versteckt');
  $('trailerInhalt').innerHTML = '';
  $('trailerInhalt').append(element('div', 'meldung', '⏳ Lade Trailer …'));
  try {
    const d = await server({ aktion: 'details', id: film.id, typ: film.typ });
    if (d.trailer) videoZeigen(d.trailer);
    else { $('trailerInhalt').innerHTML = ''; $('trailerInhalt').append(element('div', 'meldung', 'Kein Trailer gefunden 🤷'), knopf('Schliessen', 'nebenKnopf', trailerSchliessen)); }
  } catch (f) { trailerSchliessen(); toast('❌ ' + f.message); }
}

// ================= Detailseite: Tagebuch, Listen, Serien, Videos, Spotify =================
function detailsErweitern(inhalt, d, kurz, stelle, extra) {
  if (stelle === 'oben') {
    const reihe = element('div', 'zeileMitte');
    reihe.append(knopf('📚 Zu Liste', 'merken', () => zuListeHinzufuegen(kurz)));
    inhalt.append(reihe);
    const eintrag = gesehen.find((g) => g.id === d.id && g.typ === d.typ);
    if (eintrag) inhalt.append(tagebuchBox(eintrag));
  }
  if (stelle === 'mitte') {
    if (d.typ === 'serie' && d.staffelListe && d.staffelListe.length) inhalt.append(...staffelBereich(d, kurz));
    const weitere = (d.videos || []).filter((v) => v.key !== d.trailer);
    if (weitere.length) {
      inhalt.append(element('div', 'abschnitt', '🎬 Mehr Videos'));
      const reihe = element('div', 'videoReihe');
      weitere.forEach((v) => {
        const k = element('div', 'videoKachel');
        const bild = element('img', '');
        bild.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(v.key) + '/mqdefault.jpg';
        bild.alt = '';
        bild.loading = 'lazy';
        k.append(bild, element('div', '', v.name));
        k.addEventListener('click', () => videoZeigen(v.key));
        reihe.append(k);
      });
      inhalt.append(reihe);
    }
  }
  if (stelle === 'soundtrack') {
    // Spotify-Player, falls der Server einen Soundtrack findet (sonst bleibt der Link)
    server({ aktion: 'soundtrack', titel: d.titel, originaltitel: d.originaltitel }).then(({ album }) => {
      if (!album || offenerFilm === null) return;
      const player = element('iframe', 'spotifyPlayer');
      player.src = 'https://open.spotify.com/embed/album/' + encodeURIComponent(album.id) + '?utm_source=cinephile';
      player.allow = 'encrypted-media';
      player.loading = 'lazy';
      extra.replaceWith(player);
    }).catch(() => {});
  }
}

function tagebuchBox(eintrag) {
  const box = element('div', 'tagebuchBox');
  box.append(element('b', '', '📖 Dein Tagebuch'));
  const zeile = element('div', 'zeileMitte');
  const datum = element('input', '');
  datum.type = 'date';
  datum.value = eintrag.gesehenAm || '';
  datum.max = new Date().toISOString().slice(0, 10);
  zeile.append(element('span', 'klein', 'Gesehen am'), datum);
  const text = element('textarea', '');
  text.placeholder = 'Deine Gedanken / Review (optional) …';
  text.maxLength = 5000;
  text.value = eintrag.notiz || '';
  const spoilerZeile = element('label', 'zeileMitte');
  const spoiler = element('input', '');
  spoiler.type = 'checkbox';
  spoiler.checked = !!eintrag.spoiler;
  spoiler.style.cssText = 'width:20px;height:20px;margin:0';
  spoilerZeile.append(spoiler, element('span', 'klein', 'Enthält Spoiler (wird für andere verschwommen)'));
  const sichern = knopf('Speichern', 'grosserKnopf', async () => {
    sichern.style.opacity = 0.5;
    try {
      await speichern({ aktion: 'tagebuch', id: eintrag.id, typ: eintrag.typ, notiz: text.value.trim(), gesehenAm: datum.value, spoiler: spoiler.checked });
      toast('📖 Tagebuch gespeichert');
    } catch (e) { /* Toast kommt von speichern */ }
    sichern.style.opacity = 1;
  });
  box.append(zeile, text, spoilerZeile, sichern);
  if (!ich || ich.privat) box.append(element('div', 'klein', '🔒 Nur du siehst das.'));
  else box.append(element('div', 'klein', '🌍 Deine Follower sehen Bewertung und Review.'));
  return box;
}

function staffelBereich(d, kurz) {
  const titel = element('div', 'abschnitt', '📺 Dein Fortschritt');
  const reihe = element('div', 'staffelReihe');
  const zeichnen = () => {
    reihe.innerHTML = '';
    const bis = fortschrittDaten[d.id] || 0;
    d.staffelListe.forEach((s) => {
      const k = element('button', s.nr <= bis ? 'staffel gesehen' : 'staffel');
      k.append(document.createTextNode((s.nr <= bis ? '✓ ' : '') + 'Staffel ' + s.nr), element('small', '', s.folgen + ' Folgen' + (s.datum ? ' · ' + s.datum.slice(0, 4) : '')));
      k.addEventListener('click', async () => {
        const neu = s.nr === bis ? s.nr - 1 : s.nr;
        try { await fortschrittSetzen(kurz, neu); zeichnen(); toast(neu ? '✓ Bis Staffel ' + neu + ' gesehen' : 'Fortschritt zurückgesetzt'); }
        catch (f) { toast('❌ ' + f.message); }
      });
      reihe.append(k);
    });
  };
  fortschrittLaden().then(zeichnen).catch(zeichnen);
  zeichnen();
  const hinweis = element('div', 'klein', 'Tippe auf die letzte Staffel, die du fertig geschaut hast.' + (d.naechsteFolge ? ' 📅 Nächste Folge: ' + new Date(d.naechsteFolge).toLocaleDateString('de-CH') : ''));
  return [titel, hinweis, reihe];
}

// ================= 🔐 Datenschutz: Export & Konto löschen =================
$('exportKnopf').addEventListener('click', async () => {
  try {
    const [g, m, p, n, l, f, fo] = await Promise.all([
      pruefen(sb.from('gesehen').select('*').eq('user_id', ichId)),
      pruefen(sb.from('merkliste').select('*')),
      pruefen(sb.from('profil').select('*')),
      pruefen(sb.from('nutzer').select('*').eq('user_id', ichId)),
      pruefen(sb.from('listen').select('*, listen_eintraege(*)').eq('user_id', ichId)),
      pruefen(sb.from('fortschritt').select('*')),
      pruefen(sb.from('folgt').select('*').eq('follower', ichId)),
    ]);
    const { data } = await sb.auth.getUser();
    const daten = { exportiert: new Date().toISOString(), email: data.user.email, nutzer: n, profil: p,
      gesehen: g, merkliste: m, listen: l, serienFortschritt: f, folgt: fo };
    const datei = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
    const link = element('a', '');
    link.href = URL.createObjectURL(datei);
    link.download = 'cinephile-daten-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(link); link.click(); link.remove();
    toast('⬇️ Deine Daten wurden heruntergeladen');
  } catch (f) { toast('❌ ' + f.message); }
});

$('loeschenKnopf').addEventListener('click', async () => {
  if (!confirm('Konto wirklich löschen?\n\nAlle deine Bewertungen, Listen und Einstellungen werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden.')) return;
  if ((prompt('Zur Sicherheit: Tippe LÖSCHEN ein') || '').trim().toUpperCase() !== 'LÖSCHEN') return toast('Abgebrochen');
  const { error } = await sb.rpc('konto_loeschen');
  if (error) return toast('❌ ' + error.message);
  localStorage.clear();
  await sb.auth.signOut();
  alert('Dein Konto und alle Daten wurden gelöscht.');
  location.reload();
});

// Beim Start: meinen Benutzernamen laden
sb.auth.getSession().then(({ data }) => { if (data.session) ichLaden().then(() => {
  if (!$('bereichProfil').classList.contains('versteckt')) profilKopfZeichnen();
}).catch(() => {}); });
sb.auth.onAuthStateChange((ereignis) => { if (ereignis === 'SIGNED_IN') setTimeout(() => ichLaden().catch(() => {}), 0); });
