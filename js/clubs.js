// 🎬 Sofaclub – Clubs: kleine Gruppen mit gemeinsamer Liste, Abstimmung, Club-Bewertung und Club-Feed

const CLUB_EMOJIS = ['🍿', '🎬', '🛋️', '👻', '🚀', '💘', '😂', '🔥', '🎭', '🦸', '🐉', '🍕'];
const clubLink = (c) => APP_ADRESSE + '?club=' + c.code + (ich ? '&einladung=' + encodeURIComponent(ich.name) : '');

async function meineClubs() {
  const id = await meineId();
  if (!id) return [];
  const mitglied = await pruefen(sb.from('club_mitglieder').select('club_id').eq('user_id', id));
  if (!mitglied.length) return [];
  return pruefen(sb.from('clubs').select('*, club_mitglieder(count)').in('id', mitglied.map((m) => m.club_id)).order('erstellt', { ascending: false }));
}

// Bereich im Freunde-Tab
function clubsBereich() {
  const box = element('div', 'clubsBereich');
  box.append(element('div', 'abschnitt', t('🎬 Deine Clubs')));
  const liste = element('div', '');
  liste.append(element('div', 'klein', t('⏳ Lade …')));
  box.append(liste);
  const reihe = element('div', 'knopfReihe');
  reihe.append(knopf(t('＋ Club gründen'), 'grosserKnopf', clubGruenden), knopf(t('Mit Code beitreten'), 'nebenKnopf', clubMitCode));
  box.append(reihe);
  meineClubs().then((clubs) => {
    liste.innerHTML = '';
    if (!clubs.length) liste.append(element('div', 'klein', t('Gründe einen Club für deinen Filmabend: gemeinsame Liste, abstimmen, was ihr schaut, und eure Bewertungen vergleichen.')));
    clubs.forEach((c) => {
      const z = element('button', 'clubZeile');
      const n = (c.club_mitglieder && c.club_mitglieder[0] && c.club_mitglieder[0].count) || 1;
      z.append(element('div', 'clubEmoji', c.emoji), element('div', 'was'));
      z.lastChild.append(element('b', '', c.name), element('div', 'klein', t('{n} Mitglieder', { n })));
      z.append(element('span', 'klein', '›'));
      z.addEventListener('click', () => clubOeffnen(c.id));
      liste.append(z);
    });
  }).catch((f) => { liste.innerHTML = ''; liste.append(element('div', 'meldung fehler', '❌ ' + f.message)); });
  return box;
}

async function nameNoetig() {
  if (ich) return true;
  toast(t('Wähle zuerst einen Benutzernamen, damit dich die anderen erkennen.'));
  return benutzernameWaehlen();
}

async function clubGruenden() {
  if (!(await nameNoetig())) return null;
  const name = await eingabe({ titel: t('＋ Club gründen'), text: t('Wie soll euer Club heissen?'), platzhalter: t('z. B. Filmabend-Gang'), max: 40, ok: t('Gründen') });
  if (!name) return null;
  try {
    const emoji = CLUB_EMOJIS[Math.floor(Math.random() * CLUB_EMOJIS.length)];
    const [c] = await pruefen(sb.from('clubs').insert({ name, emoji }).select());
    toast(t('🎉 Club „{name}“ gegründet', { name }));
    if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen();
    clubOeffnen(c.id, true);
    return c;
  } catch (f) { toast('❌ ' + f.message); return null; }
}

async function clubMitCode() {
  const code = await eingabe({ titel: t('Mit Code beitreten'), text: t('Code des Clubs (8 Zeichen):'), platzhalter: 'AB12CD34', max: 12 });
  if (code) clubBeitreten(code);
}
async function clubBeitreten(code) {
  if (!(await nameNoetig())) return;
  const { data, error } = await sb.rpc('club_beitreten', { p_code: code });
  if (error) return toast('❌ ' + (/nicht gefunden/i.test(error.message) ? t('Code nicht gefunden') : /voll/i.test(error.message) ? t('Dieser Club ist voll (50 Mitglieder).') : error.message));
  toast(t('🎉 Willkommen im Club!'));
  if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen();
  clubOeffnen(data);
}

// Link ?club=CODE merken, nach der Anmeldung beitreten
(function clubLinkMerken() {
  const code = (new URLSearchParams(location.search).get('club') || '').toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return;
  try { localStorage.setItem('clubLink', code); } catch (e) { /* privat */ }
  const rest = new URLSearchParams(location.search);
  rest.delete('club');
  history.replaceState(null, '', location.pathname + (rest.toString() ? '?' + rest : ''));
  const box = $('anmelden');
  if (box) box.prepend(element('div', 'grossKarte einladungHinweis', t('🎬 Du wurdest in einen Sofaclub-Club eingeladen! Melde dich an, um beizutreten.')));
})();
async function clubEinladungAnnehmen() {
  let code = null;
  try { code = localStorage.getItem('clubLink'); localStorage.removeItem('clubLink'); } catch (e) { return; }
  if (code) clubBeitreten(code);
}

async function clubEinladen(c) {
  await teilenOderKopieren({ title: c.emoji + ' ' + c.name,
    text: t('Komm in unseren Club „{name}“ auf Sofaclub 🍿', { name: c.name }), url: clubLink(c) });
}

// ================= Club-Seite =================
async function clubOeffnen(clubId, neu) {
  const inhalt = ebeneOeffnen();
  const nr = ebeneNr;
  inhalt.append(element('div', 'meldung', t('⏳ Lade …')));
  try {
    const id = await meineId();
    const [[c], mitglieder, titel, stimmen, bewertungen] = await Promise.all([
      pruefen(sb.from('clubs').select('*').eq('id', clubId)),
      pruefen(sb.from('club_mitglieder').select('user_id, beigetreten').eq('club_id', clubId)),
      pruefen(sb.from('club_titel').select('*').eq('club_id', clubId).order('hinzugefuegt', { ascending: false })),
      pruefen(sb.from('club_stimmen').select('typ, tmdb_id, user_id').eq('club_id', clubId)),
      sb.rpc('club_bewertungen', { p_club: clubId }).then((r) => { if (r.error) throw r.error; return r.data || []; }),
    ]);
    if (!c) throw new Error(t('Club nicht gefunden'));
    const namen = await namenLaden([...new Set([...mitglieder.map((m) => m.user_id), ...bewertungen.map((b) => b.user_id)])]);
    if (nr !== ebeneNr) return;
    inhalt.innerHTML = '';
    const gruender = c.erstellt_von === id;

    // Kopf
    const kopf = element('div', 'clubKopf');
    kopf.append(element('div', 'clubEmoji gross', c.emoji), element('h2', '', c.name),
      element('div', 'klein', t('{n} Mitglieder', { n: mitglieder.length }) + ' · ' + mitglieder.map((m) => '@' + (namen[m.user_id] || '?')).join(', ')));
    inhalt.append(kopf);
    const einladen = knopf(t('📨 Freunde in den Club einladen'), 'grosserKnopf', () => clubEinladen(c));
    inhalt.append(einladen);
    if (neu || mitglieder.length < 2) inhalt.append(element('div', 'klein mitte', t('Code: {code} – oder schick den Link per WhatsApp.', { code: c.code })));

    // 🗳️ Abstimmung
    const offen = titel.filter((x) => !x.geschaut);
    const stimmenVon = (x) => stimmen.filter((s) => s.typ === x.typ && s.tmdb_id === x.tmdb_id);
    offen.sort((a, b) => stimmenVon(b).length - stimmenVon(a).length || new Date(b.hinzugefuegt) - new Date(a.hinzugefuegt));
    inhalt.append(element('div', 'abschnitt', t('🗳️ Was schauen wir als Nächstes?')));
    if (!offen.length) inhalt.append(element('div', 'klein', t('Noch keine Vorschläge. Füge Titel hinzu – auf jeder Filmseite über „🎬 Zu Club“ oder hier aus deiner Merkliste.')));
    offen.forEach((x, i) => {
      const film = { id: x.tmdb_id, typ: x.typ, titel: x.titel, jahr: x.jahr, poster: x.poster };
      const s = stimmenVon(x);
      const meine = s.some((v) => v.user_id === id);
      const zeile = element('div', 'clubTitel' + (i === 0 && s.length ? ' fuehrt' : ''));
      const bild = posterBild(x.poster, 'w92');
      bild.addEventListener('click', () => detailsVonEbene(film));
      const was = element('div', 'was');
      const titelZeile = element('b', '', (i === 0 && s.length ? '🏆 ' : '') + x.titel);
      titelZeile.addEventListener('click', () => detailsVonEbene(film));
      was.append(titelZeile, element('div', 'klein', [x.jahr, t('von @{name}', { name: namen[x.von] || '?' })].filter(Boolean).join(' · ')));
      if (s.length) was.append(element('div', 'klein', '👍 ' + s.map((v) => '@' + (namen[v.user_id] || '?')).join(', ')));
      const knoepfe = element('div', 'knoepfe');
      knoepfe.append(knopf((meine ? '👍 ' : '👍🏻 ') + s.length, meine ? 'stimme an' : 'stimme', async () => {
        try {
          if (meine) await pruefen(sb.from('club_stimmen').delete().match({ club_id: clubId, typ: x.typ, tmdb_id: x.tmdb_id, user_id: id }));
          else await pruefen(sb.from('club_stimmen').insert({ club_id: clubId, typ: x.typ, tmdb_id: x.tmdb_id }));
          clubOeffnen(clubId);
        } catch (f) { toast('❌ ' + f.message); }
      }));
      knoepfe.append(knopf(t('✅ Geschaut'), 'textKnopf', async () => {
        try { await pruefen(sb.from('club_titel').update({ geschaut: new Date().toISOString() }).match({ club_id: clubId, typ: x.typ, tmdb_id: x.tmdb_id })); toast(t('🍿 Jetzt bewerten! Eure Club-Bewertung erscheint unten.')); clubOeffnen(clubId); }
        catch (f) { toast('❌ ' + f.message); }
      }));
      if (x.von === id || gruender) {
        knoepfe.append(knopf('✕', 'textKnopf', async () => {
          try { await pruefen(sb.from('club_titel').delete().match({ club_id: clubId, typ: x.typ, tmdb_id: x.tmdb_id })); clubOeffnen(clubId); }
          catch (f) { toast('❌ ' + f.message); }
        }));
      }
      zeile.append(bild, was, knoepfe);
      inhalt.append(zeile);
    });
    inhalt.append(knopf(t('＋ Aus meiner Merkliste vorschlagen'), 'nebenKnopf', () => ausMerklisteVorschlagen(c)));

    // ✅ Zusammen geschaut + Club-Bewertung
    const geschaut = titel.filter((x) => x.geschaut).sort((a, b) => new Date(b.geschaut) - new Date(a.geschaut));
    if (geschaut.length) {
      inhalt.append(element('div', 'abschnitt', t('✅ Zusammen geschaut ({n})', { n: geschaut.length })));
      const raster = element('div', 'raster');
      geschaut.forEach((x) => {
        const film = { id: x.tmdb_id, typ: x.typ, titel: x.titel, jahr: x.jahr, poster: x.poster };
        const b = bewertungen.filter((v) => v.typ === x.typ && v.tmdb_id === x.tmdb_id && v.sterne);
        const schnitt = b.length ? b.reduce((s, v) => s + Number(v.sterne), 0) / b.length : 0;
        const k = rasterKachel(film, null);
        if (schnitt) k.append(element('div', 'rasterSterne', '⌀ ' + schnitt.toFixed(1) + ' ★ (' + b.length + ')'));
        raster.append(k);
      });
      inhalt.append(raster);
    }

    // 📰 Club-Feed: Bewertungen der Mitglieder zu Club-Titeln
    if (bewertungen.length) {
      inhalt.append(element('div', 'abschnitt', t('📰 Club-Feed')));
      bewertungen.slice(0, 30).forEach((b) => {
        const x = titel.find((y) => y.typ === b.typ && y.tmdb_id === b.tmdb_id);
        if (!x) return;
        const z = { ...b, titel: x.titel, jahr: x.jahr, poster: x.poster };
        const zeile = element('div', 'feedEintrag');
        zeile.append(posterBild(x.poster, 'w92'));
        const was = element('div', 'was');
        was.append(element('b', '', '@' + (namen[b.user_id] || '?')), document.createTextNode(' ' + t('hat') + ' '), element('b', '', x.titel),
          document.createTextNode(' ' + t('bewertet:') + ' ' + sterneAnzeige(b.sterne, true)));
        if (b.notiz) {
          const r = element('div', b.spoiler ? 'review spoiler' : 'review', b.notiz);
          if (b.spoiler) r.addEventListener('click', (e) => { e.stopPropagation(); r.classList.remove('spoiler'); });
          was.append(r);
        }
        zeile.append(was);
        zeile.addEventListener('click', () => detailsVonEbene({ id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster }));
        inhalt.append(zeile);
      });
    }

    // ⚙️ Club verwalten
    inhalt.append(element('div', 'abschnitt', t('⚙️ Club')));
    const verwalten = element('div', 'knopfReihe');
    if (gruender) {
      verwalten.append(knopf(t('✏️ Umbenennen'), 'nebenKnopf', async () => {
        const neuName = await eingabe({ titel: t('Neuer Name:'), wert: c.name, max: 40 });
        if (!neuName) return;
        try { await pruefen(sb.from('clubs').update({ name: neuName }).eq('id', clubId)); clubOeffnen(clubId); } catch (f) { toast('❌ ' + f.message); }
      }));
      verwalten.append(knopf(t('🗑️ Club löschen'), 'nebenKnopf', async () => {
        if (!confirm(t('Club „{name}“ wirklich löschen? Liste und Abstimmungen gehen verloren.', { name: c.name }))) return;
        try { await pruefen(sb.from('clubs').delete().eq('id', clubId)); ebeneSchliessen(); toast(t('Club gelöscht')); if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen(); }
        catch (f) { toast('❌ ' + f.message); }
      }));
    } else {
      verwalten.append(knopf(t('🚪 Club verlassen'), 'nebenKnopf', async () => {
        if (!confirm(t('Club „{name}“ verlassen?', { name: c.name }))) return;
        try { await pruefen(sb.from('club_mitglieder').delete().match({ club_id: clubId, user_id: id })); ebeneSchliessen(); if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen(); }
        catch (f) { toast('❌ ' + f.message); }
      }));
    }
    inhalt.append(verwalten);
    inhalt.append(element('div', 'klein', t('🔒 Im Club sehen alle Mitglieder eure Bewertungen der Club-Titel – auch bei privatem Profil.')));
  } catch (f) {
    inhalt.innerHTML = '';
    inhalt.append(element('div', 'meldung fehler', '❌ ' + f.message));
  }
}

async function titelInClub(c, film) {
  try {
    await pruefen(sb.from('club_titel').insert({ club_id: c.id, typ: film.typ, tmdb_id: film.id, titel: film.titel, jahr: film.jahr || null, poster: film.poster || null }));
    toast(t('🎬 „{titel}“ ist jetzt in {club}', { titel: film.titel, club: c.name }));
    return true;
  } catch (f) {
    toast(/duplicate|unique/i.test(f.message) ? t('Schon im Club') : '❌ ' + f.message);
    return false;
  }
}

function ausMerklisteVorschlagen(c) {
  const inhalt = ebeneOeffnen(() => setTimeout(() => clubOeffnen(c.id), 0));
  inhalt.append(element('h2', '', t('＋ Aus meiner Merkliste vorschlagen')));
  if (!merkliste.length) return inhalt.append(element('div', 'meldung', t('Deine Merkliste ist leer.')));
  const raster = element('div', 'raster');
  merkliste.forEach((f) => {
    const k = element('button', 'rasterKachel');
    k.append(f.poster ? posterBild(f.poster, 'w342') : element('div', 'ersatz', f.titel));
    k.addEventListener('click', async () => { if (await titelInClub(c, f)) k.classList.add('gewaehlt'); });
    raster.append(k);
  });
  inhalt.append(raster);
}

// Von der Detailseite: „🎬 Zu Club“
async function zuClubHinzufuegen(film) {
  const clubs = await meineClubs().catch(() => []);
  if (clubs.length === 1) return titelInClub(clubs[0], film);
  const inhalt = ebeneOeffnen();
  inhalt.append(element('h2', '', t('🎬 Zu welchem Club?')), element('div', 'klein', film.titel));
  clubs.forEach((c) => {
    const z = element('button', 'clubZeile');
    z.append(element('div', 'clubEmoji', c.emoji), element('b', '', c.name));
    z.addEventListener('click', async () => { if (await titelInClub(c, film)) ebeneSchliessen(); });
    inhalt.append(z);
  });
  inhalt.append(knopf(t('＋ Club gründen'), clubs.length ? 'nebenKnopf' : 'grosserKnopf', async () => {
    const c = await clubGruenden();
    if (c) titelInClub(c, film);
  }));
}
