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
