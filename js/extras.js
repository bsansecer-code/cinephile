// ✨ Sofaclub – Ebene, Trailer, Erweiterungen der Detailseite, Datenschutz
// ================= Ebene (Overlay) =================
let ebeneBeimSchliessen = null;
let ebeneNr = 0;             // zählt hoch bei jedem Öffnen/Schliessen (gegen verspätete Antworten)
function ebeneOeffnen(beimSchliessen) {
  ebeneNr++;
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
  ebeneNr++;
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
  const zu = knopf(t('✕ Schliessen'), 'nebenKnopf', trailerSchliessen);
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
    else { $('trailerInhalt').innerHTML = ''; $('trailerInhalt').append(element('div', 'meldung', t('Kein Trailer gefunden 🤷')), knopf(t('Schliessen'), 'nebenKnopf', trailerSchliessen)); }
  } catch (f) { trailerSchliessen(); toast('❌ ' + f.message); }
}

// ================= Detailseite: Tagebuch, Listen, Serien, Videos, Spotify =================
function detailsErweitern(inhalt, d, kurz, stelle, extra) {
  if (stelle === 'oben') {
    const reihe = element('div', 'zeileMitte');
    reihe.append(knopf(t('📚 Zu Liste'), 'merken', () => zuListeHinzufuegen(kurz)));
    inhalt.append(reihe);
    const eintrag = gesehen.find((g) => g.id === d.id && g.typ === d.typ);
    if (eintrag) inhalt.append(tagebuchBox(eintrag));
    detailsSozial(inhalt, d, kurz, reihe);
  }
  if (stelle === 'mitte') {
    if (d.typ === 'serie' && d.staffelListe && d.staffelListe.length) inhalt.append(...staffelBereich(d, kurz));
    const weitere = (d.videos || []).filter((v) => v.key !== d.trailer);
    if (weitere.length) {
      inhalt.append(element('div', 'abschnitt', t('🎬 Mehr Videos')));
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
      player.src = 'https://open.spotify.com/embed/album/' + encodeURIComponent(album.id) + '?utm_source=sofaclub';
      player.allow = 'encrypted-media';
      player.loading = 'lazy';
      extra.replaceWith(player);
    }).catch(() => {});
  }
}

function tagebuchBox(eintrag) {
  const box = element('div', 'tagebuchBox');
  box.append(element('b', '', t('📖 Dein Tagebuch')));
  const zeile = element('div', 'zeileMitte');
  const datum = element('input', '');
  datum.type = 'date';
  datum.value = eintrag.gesehenAm || '';
  datum.max = new Date().toISOString().slice(0, 10);
  zeile.append(element('span', 'klein', t('Gesehen am')), datum);
  const text = element('textarea', '');
  text.placeholder = t('Deine Gedanken / Review (optional) …');
  text.maxLength = 5000;
  text.value = eintrag.notiz || '';
  const spoilerZeile = element('label', 'zeileMitte');
  const spoiler = element('input', '');
  spoiler.type = 'checkbox';
  spoiler.checked = !!eintrag.spoiler;
  spoiler.style.cssText = 'width:20px;height:20px;margin:0';
  spoilerZeile.append(spoiler, element('span', 'klein', t('Enthält Spoiler (wird für andere verschwommen)')));
  const sichern = knopf(t('Speichern'), 'grosserKnopf', async () => {
    sichern.style.opacity = 0.5;
    try {
      await speichern({ aktion: 'tagebuch', id: eintrag.id, typ: eintrag.typ, notiz: text.value.trim(), gesehenAm: datum.value, spoiler: spoiler.checked });
      toast(t('📖 Tagebuch gespeichert'));
    } catch (e) { /* Toast kommt von speichern */ }
    sichern.style.opacity = 1;
  });
  const teilen = knopf(t('📤 Als Bild teilen'), 'nebenKnopf', () => bewertungTeilen({ ...eintrag, notiz: text.value.trim(), spoiler: spoiler.checked }));
  teilen.style.cssText = 'width:100%;margin-top:10px';
  box.append(zeile, text, spoilerZeile, sichern, teilen, nochmalBereich(eintrag), eigeneReaktionen(eintrag));
  if (!ich) box.append(element('div', 'klein', t('🔒 Nur du siehst das.')));
  else if (ich.privat) box.append(element('div', 'klein', t('🔒 Nur Leute, denen du folgst, sehen das.')));
  else box.append(element('div', 'klein', t('🌍 Deine Follower sehen Bewertung und Review.')));
  return box;
}

function staffelBereich(d, kurz) {
  const titel = element('div', 'abschnitt', t('📺 Dein Fortschritt'));
  const reihe = element('div', 'staffelReihe');
  const zeichnen = () => {
    reihe.innerHTML = '';
    const bis = fortschrittDaten[d.id] || 0;
    d.staffelListe.forEach((s) => {
      const k = element('button', s.nr <= bis ? 'staffel gesehen' : 'staffel');
      k.append(document.createTextNode((s.nr <= bis ? '✓ ' : '') + t('Staffel {n}', { n: s.nr })), element('small', '', t('{n} Folgen', { n: s.folgen }) + (s.datum ? ' · ' + s.datum.slice(0, 4) : '')));
      k.addEventListener('click', async () => {
        const neu = s.nr === bis ? s.nr - 1 : s.nr;
        try { await fortschrittSetzen(kurz, neu); zeichnen(); toast(neu ? t('✓ Bis Staffel {n} gesehen', { n: neu }) : t('Fortschritt zurückgesetzt')); }
        catch (f) { toast('❌ ' + f.message); }
      });
      reihe.append(k);
    });
  };
  fortschrittLaden().then(zeichnen).catch(zeichnen);
  zeichnen();
  const hinweis = element('div', 'klein', t('Tippe auf die letzte Staffel, die du fertig geschaut hast.') + (d.naechsteFolge ? ' ' + t('📅 Nächste Folge: {datum}', { datum: new Date(d.naechsteFolge).toLocaleDateString(LOCALE) }) : ''));
  return [titel, hinweis, reihe];
}

// ================= 🔐 Datenschutz: Export & Konto löschen =================
$('exportKnopf').addEventListener('click', async () => {
  try {
    const [g, m, p, n, l, f, fo, li, ko] = await Promise.all([
      pruefen(sb.from('gesehen').select('*').eq('user_id', ichId)),
      pruefen(sb.from('merkliste').select('*').eq('user_id', ichId)),
      pruefen(sb.from('profil').select('*')),
      pruefen(sb.from('nutzer').select('*').eq('user_id', ichId)),
      pruefen(sb.from('listen').select('*, listen_eintraege(*)').eq('user_id', ichId)),
      pruefen(sb.from('fortschritt').select('*')),
      pruefen(sb.from('folgt').select('*').eq('follower', ichId)),
      pruefen(sb.from('likes').select('*').eq('user_id', ichId)),
      pruefen(sb.from('kommentare').select('*').eq('user_id', ichId)),
    ]);
    const { data } = await sb.auth.getUser();
    const daten = { exportiert: new Date().toISOString(), email: data.user.email, nutzer: n, profil: p,
      gesehen: g, merkliste: m, listen: l, serienFortschritt: f, folgt: fo, likes: li, kommentare: ko };
    const datei = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
    const link = element('a', '');
    link.href = URL.createObjectURL(datei);
    link.download = 'sofaclub-daten-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(link); link.click(); link.remove();
    toast(t('⬇️ Deine Daten wurden heruntergeladen'));
  } catch (f) { toast('❌ ' + f.message); }
});

$('loeschenKnopf').addEventListener('click', async () => {
  if (!confirm(t('Konto wirklich löschen?\n\nAlle deine Bewertungen, Listen und Einstellungen werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden.'))) return;
  if ((prompt(t('Zur Sicherheit: Tippe {wort} ein', { wort: t('LÖSCHEN') })) || '').trim().toUpperCase() !== t('LÖSCHEN')) return toast(t('Abgebrochen'));
  const { error } = await sb.rpc('konto_loeschen');
  if (error) return toast('❌ ' + error.message);
  localStorage.clear();
  await sb.auth.signOut();
  alert(t('Dein Konto und alle Daten wurden gelöscht.'));
  location.reload();
});

// Beim Start: meinen Benutzernamen laden
sb.auth.getSession().then(({ data }) => { if (data.session) ichLaden().then(() => {
  if (!$('bereichProfil').classList.contains('versteckt')) profilKopfZeichnen();
  einladungAnnehmen().then(clubEinladungAnnehmen).then(rundeLinkAnnehmen);
}).catch(() => {}); });
sb.auth.onAuthStateChange((ereignis) => { if (ereignis === 'SIGNED_IN') setTimeout(() => ichLaden().then(einladungAnnehmen).then(clubEinladungAnnehmen).then(rundeLinkAnnehmen).catch(() => {}), 0); });
