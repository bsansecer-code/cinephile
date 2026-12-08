// 🎉 Sofaclub – Gemeinsam wischen
// Ablauf: Wartezimmer (Film/Serie, Stimmung, Dienste) → „Los geht's“ baut EINEN Stapel für alle (max. 30 Karten:
// zuerst Titel von euren Merklisten, dann passende beliebte Titel, nichts was jemand schon gesehen hat)
// → wischen → Match (alle 👍) oder Top 3 → „🍿 Das schauen wir!“ → Heute Abend.
let runde = null;              // aktuelle Runde (Zeile aus „runden“)
let rundenTimer = null;
let meineStimmen = new Set();
let bekannteMatches = new Set();
let rundenAnsicht = '';        // 'warten' | 'wischen' | 'fertig' | 'gewaehlt'
let rundenStimmen = [];        // alle Stimmen der Runde
let rundenMitglieder = [];
const rundenWahl = { typ: 'film', stimmung: [], nurDienste: true };
const STIMMUNGEN = [['lustig', '😂 Lustig'], ['spannend', '😱 Spannend'], ['romantisch', '❤️ Romantisch'], ['mindblow', '🤯 Mindblow'],
  ['gruselig', '👻 Gruselig'], ['familie', '👨‍👩‍👧 Familie'], ['drama', '😢 Drama']];
const RUNDE_MAX = 30;

async function rundeStarten() {
  try {
    const { data, error } = await sb.rpc('runde_erstellen', { p_kategorie: 'beliebt', p_land: profil.land, p_dienste: [] });
    if (error) throw new Error(error.message);
    rundeOeffnen(data);
  } catch (f) { toast('❌ ' + f.message); }
}

// Link ?runde=CODE merken, nach der Anmeldung direkt beitreten
(function rundeLinkMerken() {
  const code = (new URLSearchParams(location.search).get('runde') || '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return;
  try { localStorage.setItem('rundeLink', code); } catch (e) { /* privat */ }
  const rest = new URLSearchParams(location.search);
  rest.delete('runde');
  history.replaceState(null, '', location.pathname + (rest.toString() ? '?' + rest : ''));
  const box = $('anmelden');
  if (box) box.prepend(element('div', 'grossKarte einladungHinweis', t('🎉 Du wurdest zum gemeinsamen Wischen eingeladen! Melde dich an, um mitzumachen.')));
})();
async function rundeLinkAnnehmen() {
  let code = null;
  try { code = localStorage.getItem('rundeLink'); localStorage.removeItem('rundeLink'); } catch (e) { return; }
  if (code) rundeBeitreten(code);
}

async function rundeBeitreten(mitCode) {
  const code = (typeof mitCode === 'string' ? mitCode : ((await eingabe({ titel: t('Mit Code beitreten'), text: t('Code der Runde (6 Zeichen):'), platzhalter: 'ABC123', max: 10 })) || '')).toUpperCase().trim();
  if (!code) return;
  const { data, error } = await sb.rpc('runde_beitreten', { p_code: code });
  if (error) return toast('❌ ' + (/nicht gefunden/i.test(error.message) ? t('Code nicht gefunden') : error.message));
  rundeOeffnen(data);
}

const rundenSchluessel = (f) => f.typ + ':' + (f.tmdb_id || f.id);

async function rundeOeffnen(r) {
  runde = r; bekannteMatches = new Set(); rundenAnsicht = ''; rundenStimmen = []; rundenMitglieder = [];
  rundenWahl.nurDienste = !!(profil.dienste && profil.dienste.length);
  const inhalt = ebeneOeffnen(() => { clearInterval(rundenTimer); runde = null; });
  inhalt.append(element('h2', '', t('🎉 Gemeinsam wischen')));
  inhalt.append(element('div', 'klein', t('Teile diesen Code mit deinen Freunden:')));
  inhalt.append(element('div', 'code', r.code));
  const teilen = knopf(t('📤 Code teilen'), 'nebenKnopf', () => teilenOderKopieren({
    text: t('🎬 Gemeinsam Film aussuchen in Sofaclub! Code: {code}', { code: r.code }), url: APP_ADRESSE + '?runde=' + r.code }));
  teilen.style.width = '100%';
  inhalt.append(teilen);
  inhalt.append(Object.assign(element('div', 'klein'), { id: 'rundenMitglieder' }));
  inhalt.append(Object.assign(element('div', ''), { id: 'rundenMatches' }));
  inhalt.append(Object.assign(element('div', ''), { id: 'rundenBereich' }));
  try {
    const stimmen = await pruefen(sb.from('runden_stimmen').select('tmdb_id, typ').eq('runde_id', r.id).eq('user_id', ichId));
    meineStimmen = new Set(stimmen.map(rundenSchluessel));
  } catch (e) { meineStimmen = new Set(); }
  await rundeAktualisieren();
  clearInterval(rundenTimer);
  rundenTimer = setInterval(rundeAktualisieren, 4000);
}

const rundenRest = () => (runde && runde.stapel || []).filter((f) => !meineStimmen.has(rundenSchluessel(f)));

function rundeZeichnen() {
  if (!runde || !$('rundenBereich')) return;
  const soll = runde.gewaehlt ? 'gewaehlt' : !runde.stapel ? 'warten' : rundenRest().length ? 'wischen' : 'fertig';
  if (soll === rundenAnsicht && soll !== 'fertig') return;
  rundenAnsicht = soll;
  const ziel = $('rundenBereich');
  ziel.innerHTML = '';
  if (soll === 'warten') wartezimmer(ziel);
  else if (soll === 'wischen') wischAnsicht(ziel);
  else if (soll === 'fertig') top3Ansicht(ziel);
  else heuteAbendAnsicht(ziel);
}

// ================= Wartezimmer =================
function wartezimmer(ziel) {
  const chipReihe = (optionen, aktiv, beiKlick) => {
    const reihe = element('div', 'chips');
    optionen.forEach(([wert, name]) => {
      const c = element('button', 'chip' + (aktiv(wert) ? ' aktiv' : ''), t(name));
      c.dataset.wert = wert;
      c.addEventListener('click', () => { beiKlick(wert); reihe.querySelectorAll('.chip').forEach((k) => k.classList.toggle('aktiv', aktiv(k.dataset.wert))); });
      reihe.append(c);
    });
    return reihe;
  };
  ziel.append(element('div', 'abschnitt', t('Was schauen wir?')));
  ziel.append(chipReihe([['film', '🎬 Film'], ['serie', '📺 Serie']], (w) => rundenWahl.typ === w, (w) => { rundenWahl.typ = w; }));
  ziel.append(element('div', 'abschnitt', t('Stimmung (bis zu 2)')));
  ziel.append(chipReihe(STIMMUNGEN, (w) => rundenWahl.stimmung.includes(w), (w) => {
    const s = rundenWahl.stimmung;
    if (s.includes(w)) s.splice(s.indexOf(w), 1); else { s.push(w); if (s.length > 2) s.shift(); }
  }));
  ziel.append(chipReihe([['ja', '📺 Nur auf unseren Diensten']], () => rundenWahl.nurDienste, () => { rundenWahl.nurDienste = !rundenWahl.nurDienste; }));
  const los = knopf(t('▶️ Los geht\'s'), 'grosserKnopf', async () => {
    los.disabled = true; los.textContent = t('Karten werden gemischt …');
    try { await stapelBauen(); } catch (f) { toast('❌ ' + f.message); }
    if (document.contains(los)) { los.disabled = false; los.textContent = t('▶️ Los geht\'s'); }
  });
  los.style.width = '100%';
  ziel.append(los);
  ziel.append(element('div', 'hinweis', t('Jeder in der Runde kann starten – wer zuerst auf „Los geht\'s“ tippt, startet für alle.')));
  ziel.append(element('div', 'hinweis', t('Zuerst kommen Titel von euren Merklisten. Was jemand schon gesehen hat, kommt nicht. Wer später dazukommt, bekommt dieselben Karten.')));
}

async function stapelBauen() {
  await rundeAktualisieren();          // hat schon jemand anderes gestartet?
  if (!runde || runde.stapel) return;
  const { data: prep, error } = await sb.rpc('runde_vorbereiten', { p_runde: runde.id });
  if (error) throw new Error(error.message);
  const typ = rundenWahl.typ;
  const gesehenSet = new Set(prep.gesehen || []);
  const dienste = rundenWahl.nurDienste ? (prep.dienste || []) : [];
  const schon = new Set();
  const neu = (f) => { const k = rundenSchluessel(f); if (gesehenSet.has(k) || schon.has(k)) return false; schon.add(k); return true; };
  // 1) Merklisten (wer am meisten gemeinsam hat, zuerst)
  let merk = (prep.merkliste || []).filter((m) => m.typ === typ)
    .map((m) => ({ id: m.tmdb_id, typ: m.typ, titel: m.titel, jahr: m.jahr || '', poster: m.poster || '', merk: m.anzahl }))
    .filter(neu).slice(0, 40);
  // 2) Passende beliebte Titel
  const entdeckt = [];
  for (let seite = 1; seite <= 5 && entdeckt.length < RUNDE_MAX; seite++) {
    const { titel } = await server({ aktion: 'rundenstapel', typ, stimmung: rundenWahl.stimmung, seite, land: profil.land, dienste });
    if (!titel || !titel.length) break;
    titel.filter(neu).forEach((f) => entdeckt.push(f));
  }
  // 3) Wo läuft's? (Merkliste-Titel ohne passenden Dienst fallen weg, wenn „Nur auf unseren Diensten“)
  if (dienste.length) {
    const pruefliste = [...merk, ...entdeckt].slice(0, 60);
    const { verfuegbar = {} } = await server({ aktion: 'verfuegbarkeit', titel: pruefliste.map((f) => ({ id: f.id, typ: f.typ })), land: profil.land, dienste }).catch(() => ({}));
    [...merk, ...entdeckt].forEach((f) => { const v = verfuegbar[rundenSchluessel(f)]; if (v) f.meineDienste = v.slice(0, 3); });
    merk = merk.filter((f) => f.meineDienste && f.meineDienste.length);
  }
  const stapel = [...merk.slice(0, 15), ...entdeckt].slice(0, RUNDE_MAX).map((f) => ({
    id: f.id, typ: f.typ, titel: String(f.titel || '').slice(0, 200), jahr: String(f.jahr || '').slice(0, 10), poster: f.poster || '',
    tmdb: Number(f.tmdb) || 0, beschreibung: String(f.beschreibung || '').slice(0, 400), merk: f.merk || 0,
    meineDienste: (f.meineDienste || []).map((d) => ({ id: d.id, name: d.name, logo: d.logo })),
  }));
  if (!stapel.length) return toast(t('Keine passenden Titel gefunden – probiert eine andere Stimmung.'));
  const { data, error: f2 } = await sb.rpc('runde_starten', { p_runde: runde.id, p_stapel: stapel });
  if (f2) throw new Error(f2.message);
  runde = data;
  rundeZeichnen();
}

// ================= Wischen =================
function wischAnsicht(ziel) {
  ziel.append(Object.assign(element('div', 'klein rundenFortschritt'), { id: 'rundenFortschritt' }));
  const stapelBox = element('div', 'stapel');
  stapelBox.id = 'rundenStapel';
  ziel.append(stapelBox);
  const knoepfe = element('div', 'swipeKnoepfe');
  const nein = knopf('✕', 'rund gross', () => rundeAbstimmen(false));
  nein.style.color = '#FF4D5E'; nein.style.fontSize = '28px';
  const ja = knopf('✓', 'rund gross', () => rundeAbstimmen(true));
  ja.style.color = '#34D399'; ja.style.fontSize = '28px';
  knoepfe.append(nein, ja);
  ziel.append(knoepfe);
  ziel.append(element('div', 'hinweis', t('→ würde ich schauen · ← eher nicht')));
  rundenStapelZeichnen();
}

function rundenKarte(film, oben) {
  const f = { ...film };
  if (f.merk) f.grund = f.merk > 1 ? t('Steht bei {n} von euch auf der Merkliste', { n: f.merk }) : t('Steht bei jemandem von euch auf der Merkliste');
  const k = swipeKarte(f, true);
  if (oben) { k.classList.remove('dahinter'); einfachWischen(k, film); }
  return k;
}

function rundenStapelZeichnen() {
  const box = $('rundenStapel');
  if (!box) return;
  const rest = rundenRest();
  const gesamt = (runde.stapel || []).length;
  if ($('rundenFortschritt')) $('rundenFortschritt').textContent = t('Karte {i} von {n}', { i: Math.min(gesamt - rest.length + 1, gesamt), n: gesamt });
  box.innerHTML = '';
  if (!rest.length) return rundeZeichnen();
  if (rest[1]) box.append(rundenKarte(rest[1], false));
  box.append(rundenKarte(rest[0], true));
}

// Einfaches Links/Rechts-Wischen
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
  const film = rundenRest()[0];
  if (!film || !runde || rundeBeschaeftigt) return;
  rundeBeschaeftigt = true;
  const karte = $('rundenStapel') && $('rundenStapel').lastElementChild;
  if (karte) { karte.style.transition = 'transform .3s ease-in'; karte.style.transform = 'translateX(' + (ja ? 600 : -600) + 'px) rotate(' + (ja ? 30 : -30) + 'deg)'; }
  meineStimmen.add(rundenSchluessel(film));
  sb.from('runden_stimmen').upsert({ runde_id: runde.id, tmdb_id: film.id, typ: film.typ, titel: film.titel,
    jahr: film.jahr || '', poster: film.poster || '', ja }).then(({ error }) => { if (error) toast('❌ ' + error.message); else rundeAktualisieren(); });
  setTimeout(() => { rundeBeschaeftigt = false; rundenStapelZeichnen(); }, 250);
}

// ================= Auswertung =================
function rundenZaehlung() {
  const z = {};
  rundenStimmen.filter((s) => s.ja).forEach((s) => { const k = rundenSchluessel(s); (z[k] ||= { s, n: 0 }).n++; });
  return Object.entries(z).map(([k, v]) => ({ k, n: v.n, film: { id: v.s.tmdb_id, typ: v.s.typ, titel: v.s.titel, jahr: v.s.jahr, poster: v.s.poster } }))
    .sort((a, b) => b.n - a.n);
}

function matchesZeichnen() {
  const ziel = $('rundenMatches');
  if (!ziel) return;
  ziel.innerHTML = '';
  if (runde.gewaehlt || rundenMitglieder.length < 2) return;
  rundenZaehlung().filter((m) => m.n >= rundenMitglieder.length).forEach((m) => {
    const banner = element('div', 'matchBanner');
    banner.append(element('div', '', t('🎉 MATCH! Alle wollen:')), element('div', 'titel2', m.film.titel + (m.film.jahr ? ' (' + m.film.jahr + ')' : '')));
    const reihe = element('div', 'knopfReihe');
    reihe.append(knopf(t('🍿 Das schauen wir!'), 'grosserKnopf', () => rundeWaehlen(m.film)),
      knopf(t('Details & Trailer'), 'nebenKnopf', () => detailsVonEbene(m.film)));
    banner.append(reihe);
    ziel.append(banner);
    if (!bekannteMatches.has(m.k)) {
      bekannteMatches.add(m.k);
      toast(t('🎉 Match:') + ' ' + m.film.titel);
      if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
    }
  });
}

function top3Ansicht(ziel) {
  const gesamt = (runde.stapel || []).length;
  const fertig = rundenMitglieder.filter((m) => (m.user_id === ichId && !rundenRest().length) || rundenStimmen.filter((s) => s.user_id === m.user_id).length >= gesamt).length;
  ziel.append(element('h3', '', t('🏁 Alle Karten durch!')));
  ziel.append(element('div', 'klein', t('{x} von {y} sind fertig', { x: fertig, y: rundenMitglieder.length })));
  const top = rundenZaehlung().slice(0, 3);
  if (!top.length) {
    ziel.append(element('div', 'meldung', t('Noch kein 👍. Startet eine neue Runde mit einer anderen Stimmung.')));
  } else {
    ziel.append(element('div', 'abschnitt', t('🏆 Eure Top 3')));
    top.forEach((m, i) => {
      const zeile = element('div', 'clubTitel' + (i === 0 ? ' fuehrt' : ''));
      const bild = m.film.poster ? posterBild(m.film.poster, 'w154') : element('div', 'leer');
      bild.addEventListener('click', () => detailsVonEbene(m.film));
      const mitte = element('div', 'was');
      mitte.append(element('b', '', m.film.titel), element('div', 'klein', '👍 ' + t('{n} von {m}', { n: m.n, m: rundenMitglieder.length })));
      zeile.append(bild, mitte, knopf(t('🍿 Das schauen wir!'), 'merken', () => rundeWaehlen(m.film)));
      ziel.append(zeile);
    });
  }
  ziel.append(knopf(t('🔄 Neue Runde'), 'nebenKnopf', rundeStarten));
}

async function rundeWaehlen(film) {
  const { data, error } = await sb.rpc('runde_waehlen', { p_runde: runde.id, p_film: { id: film.id, typ: film.typ, titel: film.titel, jahr: film.jahr || '', poster: film.poster || '' } });
  if (error) return toast('❌ ' + error.message);
  runde = data;
  if (!istGemerkt(film) && !gesehen.some((g) => g.id === film.id && g.typ === film.typ)) {
    await speichern({ aktion: 'merken', film, id: film.id, typ: film.typ }).catch(() => {});
  }
  rundeZeichnen(); matchesZeichnen();
}

function heuteAbendAnsicht(ziel) {
  clearInterval(rundenTimer);
  const film = runde.gewaehlt;
  const karte = element('div', 'heuteAbend');
  if (film.poster) karte.append(posterBild(film.poster, 'w342'));
  karte.append(element('div', 'klein', t('🍿 Heute Abend schaut ihr:')), element('h2', '', film.titel + (film.jahr ? ' (' + film.jahr + ')' : '')));
  ziel.append(karte);
  const reihe = element('div', 'knopfReihe');
  reihe.append(knopf(t('Details & Trailer'), 'grosserKnopf', () => detailsVonEbene(film)));
  if (!istGemerkt(film) && !gesehen.some((g) => g.id === film.id && g.typ === film.typ)) {
    const m = knopf(t('＋ Auf meine Merkliste'), 'nebenKnopf', async () => { await merkenUmschalten(film); m.remove(); });
    reihe.append(m);
  }
  ziel.append(reihe);
  ziel.append(element('div', 'hinweis', t('Viel Spass beim Schauen! Bewerten nicht vergessen ⭐')));
  ziel.append(knopf(t('🔄 Neue Runde'), 'nebenKnopf', rundeStarten));
}

// ================= Alle 4 Sekunden: wer ist da, Stimmen, Start, Wahl =================
async function rundeAktualisieren() {
  if (!runde) return;
  const id = runde.id;
  try {
    const [zeile, mitglieder, stimmen] = await Promise.all([
      pruefen(sb.from('runden').select('*').eq('id', id)),
      pruefen(sb.from('runden_mitglieder').select('user_id').eq('runde_id', id)),
      pruefen(sb.from('runden_stimmen').select('user_id, tmdb_id, typ, titel, jahr, poster, ja').eq('runde_id', id)),
    ]);
    if (!runde || runde.id !== id) return;
    // nie zurückfallen: eine ältere Antwort darf Stapel/Wahl nicht wieder löschen
    if (zeile[0]) runde = { ...zeile[0], stapel: zeile[0].stapel || runde.stapel, gewaehlt: zeile[0].gewaehlt || runde.gewaehlt };
    rundenMitglieder = mitglieder; rundenStimmen = stimmen;
    const namen = await namenLaden(mitglieder.map((m) => m.user_id));
    const box = $('rundenMitglieder');
    if (!box) return;
    box.textContent = t('👥 {n} dabei:', { n: mitglieder.length }) + ' ' + mitglieder.map((m) => m.user_id === ichId ? t('du') : (namen[m.user_id] ? '@' + namen[m.user_id] : t('Gast'))).join(', ') +
      (mitglieder.length < 2 ? ' – ' + t('warte auf Freunde …') : '');
    rundeZeichnen();
    matchesZeichnen();
  } catch (e) { /* nächster Versuch in 4 s */ }
}
