// 👥 Sofaclub – Freunde, Feed, Geschmacks-Match, Gemeinsam wischen
// ================= 👥 Freunde-Tab =================
async function freundeAnzeigen() {
  const ziel = $('bereichFreunde');
  ziel.innerHTML = '';

  // 🎉 Gemeinsam wischen
  const gross = element('div', 'grossKarte');
  gross.append(element('h3', '', t('🎉 Gemeinsam wischen')),
    element('div', 'klein', t('Filmabend? Alle wischen dieselben Karten – sobald alle 👍 sagen, habt ihr einen Match!')));
  const reihe = element('div', 'knopfReihe');
  reihe.append(knopf(t('Runde starten'), 'grosserKnopf', rundeStarten), knopf(t('Mit Code beitreten'), 'nebenKnopf', rundeBeitreten));
  gross.append(reihe);
  ziel.append(gross);
  ziel.append(clubsBereich());

  if (!ich) {
    ziel.append(element('div', 'meldung', t('Wähle einen Benutzernamen, damit Freunde dich finden können.')));
    ziel.append(knopf(t('＋ Benutzername wählen'), 'grosserKnopf', benutzernameWaehlen));
    return;
  }

  // 🔍 Freunde suchen
  ziel.append(element('div', 'abschnitt', t('🔍 Freunde finden')));
  const feld = element('input', '');
  feld.placeholder = t('Benutzername suchen …');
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
      if (!leute.length) treffer.append(element('div', 'klein', t('Niemand gefunden.')));
      leute.forEach((p) => treffer.append(personZeile(p)));
    }, 350);
  });
  ziel.append(feld, treffer);
  const einladen = knopf(t('📨 Freunde zu Sofaclub einladen'), 'nebenKnopf', freundeEinladen);
  einladen.style.cssText = 'width:100%;margin-top:12px';
  ziel.append(einladen);

  // Ich folge … + Feed
  const feedBox = element('div', '');
  ziel.append(feedBox);
  feedBox.append(element('div', 'meldung', t('⏳ Lade Neuigkeiten …')));
  try {
    const folge = await pruefen(sb.from('folgt').select('gefolgt').eq('follower', ichId));
    const namen = await namenLaden(folge.map((f) => f.gefolgt));
    feedBox.innerHTML = '';
    feedBox.append(element('div', 'abschnitt', t('👥 Du folgst ({n})', { n: Object.keys(namen).length })));
    if (!folge.length) feedBox.append(element('div', 'klein', t('Noch niemandem. Suche oben nach dem Benutzernamen deiner Freunde.')));
    Object.entries(namen).forEach(([user_id, name]) => feedBox.append(personZeile({ user_id, name })));
    if (!Object.keys(namen).length) return;
    const feed = await pruefen(sb.from('gesehen').select('*').in('user_id', Object.keys(namen))
      .order('datum', { ascending: false }).limit(40));
    feedBox.append(element('div', 'abschnitt', t('📰 Neuigkeiten')));
    if (!feed.length) feedBox.append(element('div', 'klein', t('Noch keine Aktivität.')));
    const info = await reaktionenLaden(feed).catch(() => ({}));
    feed.forEach((z) => feedBox.append(feedEintrag(z, namen[z.user_id], info[reaktionsSchluessel(z.user_id, z.typ, z.tmdb_id)])));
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

function feedEintrag(z, name, info) {
  const film = { id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster };
  const zeile = element('div', 'feedEintrag');
  zeile.append(posterBild(z.poster, 'w92'));
  const was = element('div', 'was');
  was.append(element('b', '', '@' + (name || '?')), document.createTextNode(' ' + t('hat') + ' '), element('b', '', z.titel),
    document.createTextNode(' ' + t('bewertet:') + ' ' + sterneAnzeige(z.sterne, true)));
  was.append(element('div', 'klein', new Date(z.datum).toLocaleDateString(LOCALE) +
    (z.nochmal && z.nochmal.length ? ' · ' + t('🔁 {n}× gesehen', { n: z.nochmal.length + 1 }) : '')));
  if (z.notiz) {
    const r = element('div', z.spoiler ? 'review spoiler' : 'review', z.notiz);
    if (z.spoiler) r.addEventListener('click', (e) => { e.stopPropagation(); r.classList.remove('spoiler'); });
    was.append(r);
  }
  was.append(reaktionsLeiste(z, info));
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
  inhalt.append(element('div', 'meldung', t('⏳ Lade Profil …')));
  try {
    if (userId !== ichId && await istBlockiert(userId)) {
      const [n] = await pruefen(sb.from('nutzer').select('name').eq('user_id', userId));
      inhalt.innerHTML = '';
      inhalt.append(element('div', 'profilName', '@' + (n ? n.name : '?')));
      return blockiertAnzeigen(inhalt, userId, n ? n.name : '?');
    }
    const [[p], ihre, folgerAnzahl, ichFolge, ihreListen, folgtMir, favoriten] = await Promise.all([
      pruefen(sb.from('nutzer').select('*').eq('user_id', userId)),
      pruefen(sb.from('gesehen').select('*').eq('user_id', userId).order('datum', { ascending: false })),
      sb.from('folgt').select('*', { count: 'exact', head: true }).eq('gefolgt', userId).then((r) => r.count || 0),
      pruefen(sb.from('folgt').select('gefolgt').eq('follower', ichId).eq('gefolgt', userId)),
      pruefen(sb.from('listen').select('*, listen_eintraege(poster, hinzugefuegt)').eq('user_id', userId).order('erstellt', { ascending: false })),
      pruefen(sb.from('folgt').select('follower').eq('follower', userId).eq('gefolgt', ichId)),
      favoritenLaden(userId).catch(() => []),
    ]);
    if (!p) throw new Error(t('Profil nicht gefunden'));
    inhalt.innerHTML = '';
    const kopf = element('div', 'profilKopf');
    kopf.append(element('div', 'avatar', p.name[0].toUpperCase()));
    const rechts = element('div', '');
    rechts.append(element('div', 'profilName', '@' + p.name));
    const zahlen = element('div', 'profilZahlen');
    [[ihre.length, 'gesehen'], [folgerAnzahl, 'Follower']].forEach(([z, t]) => {
      const d = element('div', ''); d.append(element('b', '', String(z)), document.createTextNode(window.t(t))); zahlen.append(d);
    });
    rechts.append(zahlen);
    kopf.append(rechts);
    inhalt.append(kopf);

    let folgeIch = ichFolge.length > 0;
    const folgenKnopf = knopf(folgeIch ? t('✓ Du folgst') : t('＋ Folgen'), folgeIch ? 'nebenKnopf' : 'grosserKnopf', async () => {
      try {
        if (folgeIch) await pruefen(sb.from('folgt').delete().match({ follower: ichId, gefolgt: userId }));
        else await pruefen(sb.from('folgt').insert({ gefolgt: userId }));
        folgeIch = !folgeIch;
        folgenKnopf.textContent = folgeIch ? t('✓ Du folgst') : t('＋ Folgen');
        folgenKnopf.className = folgeIch ? 'nebenKnopf' : 'grosserKnopf';
      } catch (f) { toast('❌ ' + f.message); }
    });
    if (userId !== ichId) inhalt.append(folgenKnopf, schutzKnoepfe(userId, p.name, () => personOeffnen(userId)));

    if (p.privat && userId !== ichId && !folgtMir.length) {
      const box = element('div', 'meldung', t('🔒 Dieses Profil ist privat.'));
      box.append(element('div', 'klein', t('Nur Leute, denen @{name} folgt, sehen die Bewertungen.', { name: p.name })));
      inhalt.append(box); return;
    }

    if (favoriten.length) inhalt.append(favoritenReihe(favoriten, userId === ichId));
    const m = geschmacksMatch(ihre);
    const matchBox = element('div', 'grossKarte');
    matchBox.style.marginTop = '14px';
    if (m.prozent !== null) {
      matchBox.append(element('div', 'match', t('{n} % Match', { n: m.prozent })),
        element('div', 'klein', t('Geschmacks-Übereinstimmung bei {n} gemeinsam bewerteten Titeln', { n: m.gemeinsam })));
    } else {
      matchBox.append(element('b', '', t('Geschmacks-Match')),
        element('div', 'klein', t('Bewertet mindestens 3 gleiche Titel, dann seht ihr, wie gut euer Geschmack passt (bisher {n}).', { n: m.gemeinsam })));
    }
    inhalt.append(matchBox);

    // Ihre Lieblinge, die ich noch nicht kenne
    const meineKeys = new Set([...gesehen, ...merkliste].map((f) => schluessel(f)));
    const tipps = ihre.filter((z) => Number(z.sterne) >= 4 && !meineKeys.has(z.typ + ':' + z.tmdb_id)).slice(0, 9);
    if (tipps.length) {
      inhalt.append(element('div', 'abschnitt', t('💡 Tipps von @{name}', { name: p.name })));
      const raster = element('div', 'raster');
      tipps.forEach((z) => raster.append(rasterKachel({ id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster }, z.sterne)));
      inhalt.append(raster);
    }
    if (ihreListen.length) {
      inhalt.append(element('div', 'abschnitt', t('📚 Listen')));
      ihreListen.forEach((l) => inhalt.append(listenKarte(l, false)));
    }
    inhalt.append(element('div', 'abschnitt', t('📖 Zuletzt gesehen')));
    const zuletzt = ihre.slice(0, 30);
    const info = await reaktionenLaden(zuletzt).catch(() => ({}));
    zuletzt.forEach((z) => inhalt.append(feedEintrag(z, p.name, info[reaktionsSchluessel(z.user_id, z.typ, z.tmdb_id)])));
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
  const code = ((await eingabe({ titel: t('Mit Code beitreten'), text: t('Code der Runde (6 Zeichen):'), platzhalter: 'ABC123', max: 10 })) || '').toUpperCase();
  if (!code) return;
  const { data, error } = await sb.rpc('runde_beitreten', { p_code: code });
  if (error) return toast('❌ ' + (/nicht gefunden/i.test(error.message) ? t('Code nicht gefunden') : error.message));
  rundeOeffnen(data);
}

async function rundeOeffnen(r) {
  runde = r;
  rundenStapel = []; rundenSeite = 0; bekannteMatches = new Set();
  const inhalt = ebeneOeffnen(() => { clearInterval(rundenTimer); runde = null; });
  inhalt.append(element('h2', '', t('🎉 Gemeinsam wischen')));
  inhalt.append(element('div', 'klein', t('Teile diesen Code mit deinen Freunden:')));
  inhalt.append(element('div', 'code', r.code));
  const teilen = knopf(t('📤 Code teilen'), 'nebenKnopf', () => {
    const text = t('🎬 Gemeinsam Film aussuchen in Sofaclub! Code: {code}', { code: r.code }) + '\n' + location.origin + location.pathname;
    if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard.writeText(text).then(() => toast(t('📋 Kopiert')));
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
    box.textContent = t('👥 {n} dabei:', { n: mitglieder.length }) + ' ' + mitglieder.map((m) => m.user_id === ichId ? t('du') : (namen[m.user_id] ? '@' + namen[m.user_id] : t('Gast'))).join(', ') +
      (mitglieder.length < 2 ? ' – ' + t('warte auf Freunde …') : '');
    if (mitglieder.length < 2) return;
    const zaehlung = {};
    stimmen.forEach((s) => { const k = s.typ + ':' + s.tmdb_id; (zaehlung[k] ||= { s, n: 0 }).n++; });
    const matches = Object.entries(zaehlung).filter(([, v]) => v.n >= mitglieder.length).map(([k, v]) => ({ k, ...v.s }));
    const ziel = $('rundenMatches');
    ziel.innerHTML = '';
    matches.forEach((m) => {
      const banner = element('div', 'matchBanner');
      banner.append(element('div', '', t('🎉 MATCH! Alle wollen:')), element('div', 'titel2', m.titel + ' (' + m.jahr + ')'));
      banner.addEventListener('click', () => detailsVonEbene({ id: m.tmdb_id, typ: m.typ, titel: m.titel, jahr: m.jahr, poster: m.poster }));
      ziel.append(banner);
      if (!bekannteMatches.has(m.k)) {
        bekannteMatches.add(m.k);
        toast(t('🎉 Match:') + ' ' + m.titel);
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      }
    });
  } catch (e) { /* nächster Versuch in 4 s */ }
}
