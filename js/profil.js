// 👤 Sofaclub – Helfer, Listen-Tab, Profil (Tagebuch, Raster, Statistik, Serien), Benutzername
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
  ziel.append(knopf(t('＋ Neue Liste'), 'grosserKnopf', listeErstellen));
  const box = element('div', '');
  box.style.marginTop = '14px';
  box.append(element('div', 'meldung', t('⏳ Lade Listen …')));
  ziel.append(box);
  try {
    const listen = await pruefen(sb.from('listen').select('*, listen_eintraege(poster, hinzugefuegt)')
      .eq('user_id', ichId).order('erstellt', { ascending: false }));
    box.innerHTML = '';
    if (!listen.length) box.append(element('div', 'meldung', t('Noch keine Listen. Erstelle z.B. „Beste Horrorfilme“ oder „Mit Freunden schauen“.')));
    listen.forEach((l) => box.append(listenKarte(l, true)));
  } catch (fehler) { box.innerHTML = ''; box.append(element('div', 'meldung fehler', '❌ ' + fehler.message)); }
}

function listenKarte(l, eigene) {
  const karte = element('div', 'listenKarte');
  const eintraege = (l.listen_eintraege || []).sort((a, b) => new Date(b.hinzugefuegt) - new Date(a.hinzugefuegt));
  karte.append(element('div', 'name', l.name),
    element('div', 'klein', t('{n} Titel', { n: eintraege.length }) + (eigene ? ' · ' + (l.oeffentlich ? t('🌍 öffentlich') : t('🔒 privat')) : '')));
  const mini = element('div', 'mini');
  eintraege.slice(0, 6).forEach((e) => mini.append(posterBild(e.poster, 'w92')));
  karte.append(mini);
  karte.addEventListener('click', () => listeOeffnen(l.id));
  return karte;
}

async function listeErstellen() {
  const name = ((await eingabe({ titel: t('Name der neuen Liste:'), platzhalter: t('z. B. Lieblingsfilme'), max: 80 })) || '').slice(0, 80);
  if (!name) return null;
  try {
    const [l] = await pruefen(sb.from('listen').insert({ name }).select());
    toast(t('📚 Liste „{name}“ erstellt', { name }));
    if (listenTeil === 'EigeneListen' && !$('bereichListen').classList.contains('versteckt')) eigeneListenAnzeigen();
    return l;
  } catch (fehler) { toast('❌ ' + fehler.message); return null; }
}

async function listeOeffnen(id) {
  const inhalt = ebeneOeffnen();
  inhalt.append(element('div', 'meldung', t('⏳ Lade Liste …')));
  try {
    const [l] = await pruefen(sb.from('listen').select('*, listen_eintraege(*)').eq('id', id));
    if (!l) throw new Error(t('Liste nicht gefunden'));
    l.besitzer = (await namenLaden([l.user_id]))[l.user_id];
    const eigene = l.user_id === ichId;
    inhalt.innerHTML = '';
    inhalt.append(element('h2', '', l.name));
    inhalt.append(element('div', 'klein', t('{n} Titel', { n: l.listen_eintraege.length }) + (eigene ? '' : ' · ' + t('von @{name}', { name: l.besitzer || '?' }))));
    if (l.beschreibung) inhalt.append(element('div', 'beschreibung', l.beschreibung));
    if (eigene) {
      const reihe = element('div', 'knopfReihe');
      reihe.append(
        knopf(l.oeffentlich ? t('🌍 Öffentlich') : t('🔒 Privat'), 'nebenKnopf', async () => {
          await pruefen(sb.from('listen').update({ oeffentlich: !l.oeffentlich }).eq('id', id));
          listeOeffnen(id);
        }),
        knopf(t('✏️ Umbenennen'), 'nebenKnopf', async () => {
          const neu = ((await eingabe({ titel: t('Neuer Name:'), wert: l.name, max: 80 })) || '').slice(0, 80);
          if (!neu) return;
          await pruefen(sb.from('listen').update({ name: neu }).eq('id', id));
          listeOeffnen(id);
        }),
        knopf('🗑️', 'nebenKnopf', async () => {
          if (!confirm(t('Liste „{name}“ löschen?', { name: l.name }))) return;
          await pruefen(sb.from('listen').delete().eq('id', id));
          ebeneSchliessen(); toast(t('Liste gelöscht')); listenTabAnzeigen();
        })
      );
      inhalt.append(reihe);
      inhalt.append(element('div', 'klein', t('Titel hinzufügen: auf der Detailseite eines Films auf „📚 Zu Liste“ tippen.')));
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
  inhalt.append(element('h2', '', t('📚 Zu Liste hinzufügen')), element('div', 'klein', film.titel));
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
          toast(drin ? t('Aus „{name}“ entfernt', { name: l.name }) : t('📚 Zu „{name}“ hinzugefügt', { name: l.name }));
          zeichnen();
        } catch (fehler) { toast('❌ ' + fehler.message); }
      });
      box.append(zeile);
    });
    box.append(knopf(t('＋ Neue Liste'), 'grosserKnopf', async () => { if (await listeErstellen()) zeichnen(); }));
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
  else rechts.append(knopf(t('＋ Benutzername wählen'), 'nebenKnopf', benutzernameWaehlen));
  const zahlen = element('div', 'profilZahlen');
  const filme = gesehen.filter((f) => f.typ === 'film').length;
  const serien = gesehen.filter((f) => f.typ === 'serie').length;
  [[filme, 'Filme'], [serien, 'Serien'], [merkliste.length, 'Merkliste']].forEach(([z, t]) => {
    const d = element('div', ''); d.append(element('b', '', String(z)), document.createTextNode(window.t(t))); zahlen.append(d);
  });
  rechts.append(zahlen);
  kopf.append(rechts);
  ziel.append(kopf);
  eigeneFavoritenZeichnen();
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
  if (!gesehen.length) return ziel.append(element('div', 'meldung', t('Noch nichts gesehen – wische im 🃏 Entdecken-Tab!')));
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
  if (!gesehen.length) { ziel.innerHTML = ''; return ziel.append(element('div', 'meldung', t('Bewerte ein paar Titel, dann siehst du hier deine Statistik.'))); }
  statistikZeichnen(ziel);
  if (gesehen.some((f) => f.laufzeit == null)) {
    ziel.prepend(element('div', 'klein', t('⏳ Berechne Laufzeiten & Genres …')));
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
    kachel(String(gesehen.length), t('Titel gesehen')),
    kachel(t('{n} h', { n: Math.round(st.minuten / 60) }), t('geschaut (Serien geschätzt)')),
    kachel(st.schnitt ? st.schnitt.toFixed(1) + ' ★' : '–', t('Ø deine Bewertung')),
    kachel(String(st.diesesJahr.length), t('Titel in {jahr}', { jahr: st.jahr }))
  );
  ziel.append(kacheln);
  if (st.diesesJahr.length) {
    const rueck = element('div', 'grossKarte');
    rueck.style.marginTop = '14px';
    rueck.append(element('h3', '', t('🎉 Dein Sofaclub-Jahr {jahr}', { jahr: st.jahr })),
      element('div', 'klein', t('Deine Zahlen und Highlights als Bild – perfekt für die Instagram-Story.')),
      knopf(t('📤 Jahresrückblick {jahr} teilen', { jahr: st.jahr }), 'grosserKnopf', jahrTeilen));
    ziel.append(rueck);
  }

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
  if (st.topGenres.length) balken(t('🎭 Lieblingsgenres'), st.topGenres, st.topGenres[0][1]);
  balken(t('⭐ Deine Bewertungen'), st.verteilung.map(([n, z]) => [sterneAnzeige(n), z]), Math.max(1, ...st.verteilung.map((v) => v[1])));

  if (st.top.length) {
    ziel.append(element('div', 'abschnitt', t('🏆 Deine 5-Sterne-Titel')));
    const raster = element('div', 'raster');
    st.top.forEach((f) => raster.append(rasterKachel(f, 5)));
    ziel.append(raster);
  }
  const pro = knopf(t('⭐ Gefällt dir Sofaclub? Pro kommt bald'), 'textKnopf', proOeffnen);
  ziel.append(pro);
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
  if (!serien.length) return ziel.append(element('div', 'meldung', t('Noch keine Serien. Bewerte oder merke dir Serien, dann siehst du hier deinen Fortschritt und neue Staffeln.')));
  ziel.append(element('div', 'meldung', t('⏳ Prüfe neue Staffeln …')));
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
    if (stand.staffeln && gesehenZahl > 0 && stand.staffeln > gesehenZahl) infos.append(element('span', 'neu', t('🆕 Neue Staffel!')));
    infos.append(element('div', 'jahr', t('Staffel {a} von {b} gesehen', { a: gesehenZahl, b: stand.staffeln || '?' })));
    if (stand.naechsteFolge) infos.append(element('div', 'klein', t('📅 Nächste Folge: {datum}', { datum: new Date(stand.naechsteFolge).toLocaleDateString(LOCALE) })));
    else if (stand.status === 'Ended') infos.append(element('div', 'klein', t('✔ Serie abgeschlossen')));
    const zaehler = element('div', 'zaehler');
    const aendern = async (delta) => {
      const neu = Math.min(stand.staffeln || 99, Math.max(0, gesehenZahl + delta));
      try { await fortschrittSetzen(serie, neu); serienAnzeigen(); } catch (f) { toast('❌ ' + f.message); }
    };
    zaehler.append(knopf('−', '', () => aendern(-1)), element('span', 'klein', t('Staffeln')), knopf('＋', '', () => aendern(1)));
    infos.append(zaehler);
    karte.append(infos);
    karte.addEventListener('click', (e) => { if (!e.target.closest('button')) detailsOeffnen(serie); });
    return karte;
  };
  const neu = serien.filter((s) => (fortschrittDaten[s.id] || 0) > 0 && (serienStand[s.id] || {}).staffeln > fortschrittDaten[s.id]);
  const rest = serien.filter((s) => !neu.includes(s));
  if (neu.length) { ziel.append(element('div', 'abschnitt', t('🆕 Neue Staffeln für dich'))); neu.forEach((s) => ziel.append(zeile(s))); }
  ziel.append(element('div', 'abschnitt', t('📺 Alle deine Serien')));
  rest.forEach((s) => ziel.append(zeile(s)));
}

// ================= Benutzername & Privatsphäre =================
async function benutzernameWaehlen() {
  const name = await eingabe({
    titel: t('👤 Dein Benutzername'),
    text: t('So finden dich deine Freunde. 3–20 Zeichen: a–z, 0–9, _'),
    wert: ich ? ich.name : '', platzhalter: 'z.B. filmfan_92', max: 20, ok: t('Speichern'),
    pruefen: async (roh) => {
      const n = roh.toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(n)) return t('Nur a–z, 0–9 und _ erlaubt, 3 bis 20 Zeichen.');
      const { error } = await sb.from('nutzer').upsert({ name: n, privat: ich ? ich.privat : true });
      if (!error) return '';
      if (/duplicate|unique/i.test(error.message)) return t('„{name}“ ist leider schon vergeben.', { name: n });
      return '❌ ' + error.message;
    },
  });
  if (!name) return false;
  await ichLaden();
  toast(t('👋 Hallo @{name}!', { name: name.toLowerCase() }));
  profilKopfZeichnen();
  einstellungenProfilZeichnen();
  if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen();
  return true;
}

function einstellungenProfilZeichnen() {
  const ziel = $('einstellungenProfil');
  ziel.innerHTML = '';
  if (!ich) {
    ziel.append(element('div', 'klein', t('Ohne Benutzernamen ist alles privat. Mit Benutzernamen können Freunde dich finden.')));
    ziel.append(knopf(t('＋ Benutzername wählen'), 'nebenKnopf', benutzernameWaehlen));
    return;
  }
  ziel.append(element('div', 'klein', t('Benutzername: @{name}', { name: ich.name })));
  ziel.append(knopf(t('✏️ Ändern'), 'nebenKnopf', benutzernameWaehlen));
  const zeile = element('label', 'umschalter');
  const text = element('div', '');
  text.append(element('b', '', t('🔒 Privates Profil')), element('div', 'klein', t('Wenn an: Nur Leute, denen du folgst, sehen deine Bewertungen und Listen.')));
  const schalter = element('input', '');
  schalter.type = 'checkbox';
  schalter.checked = ich.privat;
  schalter.addEventListener('change', async () => {
    try { await pruefen(sb.from('nutzer').update({ privat: schalter.checked }).eq('user_id', ichId)); ich.privat = schalter.checked;
          toast(schalter.checked ? t('🔒 Profil ist jetzt privat') : t('🌍 Profil ist jetzt öffentlich')); }
    catch (f) { toast('❌ ' + f.message); schalter.checked = !schalter.checked; }
  });
  zeile.append(text, schalter);
  ziel.append(zeile);
  blockiertListeZeichnen(ziel);
}
$('kontoKnopf').addEventListener('click', () => einstellungenProfilZeichnen());
