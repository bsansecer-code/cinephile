// 🎬 Sofaclub – Kern: Speicher, Anmeldung, Einstellungen, Start, Datenbank, Tabs, Toast
const $ = (id) => document.getElementById(id);   // Abkürzung
const TABS = ['Entdecken', 'Suche', 'Listen', 'Freunde', 'Profil'];

// ================= Gedächtnis der App =================
let gesehen = [];         // deine bewerteten Titel (aus deiner Datenbank)
let merkliste = [];       // was du noch sehen willst
let suchErgebnisse = [];  // die letzten Suchergebnisse
let filter = 'alle';      // Filter im Gesehen-Tab
let offenerFilm = null;   // welcher Titel gerade in der Detailseite offen ist
let empfehlungen = null;  // "Für dich"-Liste (null = noch nicht geladen)

// ================= Start =================
document.documentElement.dataset.design = localStorage.getItem('design') || 'kino';
// Profil: Land + Meine Dienste (wird in deiner Datenbank gespeichert)
let profil = { land: localStorage.getItem('land') || 'CH', dienste: [] };
let nurMeine = localStorage.getItem('nurMeine') !== 'nein';
$('land').value = profil.land;

// ================= Konto (Supabase) =================
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
// Erst starten, wenn alle Skripte (auch app2.js) geladen sind
const domBereit = new Promise((fertig) => document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', fertig) : fertig());
let gestartet = false;

sb.auth.onAuthStateChange((ereignis, sitzung) => {
  if (ereignis === 'PASSWORD_RECOVERY') return bildschirm('neuesPasswort');
  if (sitzung && !gestartet) { gestartet = true; domBereit.then(appStarten); }
  if (!sitzung && ereignis !== 'INITIAL_SESSION') location.reload();
  if (!sitzung && ereignis === 'INITIAL_SESSION') bildschirm('anmelden');
});

function bildschirm(name) {
  ['anmelden', 'neuesPasswort'].forEach((n) => $(n).classList.toggle('versteckt', n !== name));
}

function zugangsdaten() {
  const email = $('emailFeld').value.trim();
  const passwort = $('passwortFeld').value;
  if (!email.includes('@') || passwort.length < 8) {
    meldung('meldungAnmelden', t('Bitte E-Mail und ein Passwort mit mind. 8 Zeichen eingeben.'), true);
    return null;
  }
  return { email, password: passwort };
}

$('anmeldenKnopf').addEventListener('click', async () => {
  const d = zugangsdaten(); if (!d) return;
  meldung('meldungAnmelden', t('⏳ Melde an …'));
  const { error } = await sb.auth.signInWithPassword(d);
  if (error) meldung('meldungAnmelden', error.message === 'Email not confirmed'
    ? t('Bitte bestätige zuerst deine E-Mail (Link im Posteingang, evtl. Spam).')
    : t('Anmelden fehlgeschlagen: E-Mail oder Passwort falsch.'), true);
});

$('registrierenKnopf').addEventListener('click', async () => {
  const d = zugangsdaten(); if (!d) return;
  meldung('meldungAnmelden', t('⏳ Erstelle Konto …'));
  const { data, error } = await sb.auth.signUp({ ...d, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) return meldung('meldungAnmelden', /rate limit/i.test(error.message) ? t('⏳ Gerade melden sich viele an. Bitte versuch es in einer Stunde nochmal.') : '❌ ' + error.message, true);
  if (!data.session) meldung('meldungAnmelden', t('📧 Fast geschafft! Öffne den Bestätigungs-Link in deiner E-Mail (evtl. im Spam). Danach hier anmelden.'));
});

$('vergessenKnopf').addEventListener('click', async () => {
  const email = $('emailFeld').value.trim();
  if (!email.includes('@')) return meldung('meldungAnmelden', t('Gib oben zuerst deine E-Mail ein.'), true);
  await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  meldung('meldungAnmelden', t('📧 Falls ein Konto existiert, kommt gleich eine E-Mail zum Zurücksetzen.'));
});

$('neuesPasswortKnopf').addEventListener('click', async () => {
  const passwort = $('neuesPasswortFeld').value;
  if (passwort.length < 8) return meldung('meldungNeuesPasswort', t('Mindestens 8 Zeichen.'), true);
  const { error } = await sb.auth.updateUser({ password: passwort });
  if (error) return meldung('meldungNeuesPasswort', '❌ ' + error.message, true);
  $('neuesPasswort').classList.add('versteckt');
  if (!gestartet) { gestartet = true; appStarten(); }
  toast(t('✅ Passwort geändert'));
});

// ================= ⚙️ Einstellungen =================
let anbieterCache = {};          // Anbieter-Liste pro Land
let profilGeaendert = false;

$('kontoKnopf').addEventListener('click', () => einstellungenOeffnen());
$('abmeldenKnopf').addEventListener('click', () => {
  if (!confirm(t('Wirklich abmelden?'))) return;
  localStorage.removeItem('cacheListen');
  sb.auth.signOut();
});

// 📴 Offline & schneller Start: Service Worker (siehe sw.js)
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// ✨ Immer die neuste Version: Beim Zurückkommen in die App (und alle 5 Min.) nachschauen, ob es ein Update gibt.
// Kommt man zurück → sofort neu laden. Ist man gerade drin → Hinweis zum Antippen.
async function neueVersion() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const { v } = await r.json();
    return v && typeof APP_VERSION !== 'undefined' && v !== APP_VERSION;
  } catch (e) { return false; }
}
function neuLaden() { location.reload(); }
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && await neueVersion() && !document.querySelector('#dialog')) neuLaden();
});
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !(await neueVersion()) || $('updateHinweis')) return;
  const h = element('button', 'updateHinweis', t('✨ Neue Version – tippen zum Aktualisieren'));
  h.id = 'updateHinweis';
  h.addEventListener('click', neuLaden);
  document.body.append(h);
}, 5 * 60 * 1000);
$('einstellungenFertig').addEventListener('click', einstellungenSchliessen);
$('sprache').value = localStorage.getItem('sprache') || 'auto';
$('sprache').addEventListener('change', async () => {
  if ($('sprache').value === 'auto') localStorage.removeItem('sprache'); else localStorage.setItem('sprache', $('sprache').value);
  await einstellungenSchliessen();
  location.reload();
});
$('land').addEventListener('change', async () => {
  profil.land = $('land').value;
  profil.dienste = [];                      // Dienste sind pro Land verschieden
  profilGeaendert = true;
  await dienstRasterZeichnen();
});

async function einstellungenOeffnen(hinweis) {
  $('einstellungen').classList.remove('versteckt');
  document.body.style.overflow = 'hidden';
  const { data } = await sb.auth.getUser();
  $('kontoEmail').textContent = (hinweis ? hinweis + ' · ' : '') + t('Angemeldet als {email}', { email: data.user ? data.user.email : '?' });
  $('land').value = profil.land;
  await dienstRasterZeichnen();
}

async function dienstRasterZeichnen() {
  const raster = $('dienstRaster');
  raster.innerHTML = '';
  raster.append(element('div', 'klein', t('⏳ Lade Anbieter …')));
  try {
    const land = profil.land;
    if (!anbieterCache[land]) anbieterCache[land] = (await server({ aktion: 'anbieter', land })).anbieter;
    if (land !== profil.land) return;
    raster.innerHTML = '';
    anbieterCache[land].forEach((a) => {
      const knopf = element('button', profil.dienste.includes(a.id) ? 'dienst an' : 'dienst');
      if (a.logo) { const logo = element('img', ''); logo.src = 'https://image.tmdb.org/t/p/w92' + a.logo; logo.alt = ''; knopf.append(logo); }
      knopf.append(element('span', '', a.name));
      knopf.addEventListener('click', () => {
        profil.dienste = profil.dienste.includes(a.id) ? profil.dienste.filter((x) => x !== a.id) : [...profil.dienste, a.id];
        knopf.classList.toggle('an');
        profilGeaendert = true;
      });
      raster.append(knopf);
    });
  } catch (fehler) {
    raster.innerHTML = '';
    raster.append(element('div', 'meldung fehler', '❌ ' + fehler.message));
  }
}

async function einstellungenSchliessen() {
  $('einstellungen').classList.add('versteckt');
  document.body.style.overflow = '';
  localStorage.setItem('dienstGefragt', '1');
  if (!profilGeaendert) return;
  profilGeaendert = false;
  localStorage.setItem('land', profil.land);
  try {
    await pruefen(sb.from('profil').upsert({ land: profil.land, dienste: profil.dienste, geaendert: new Date().toISOString() }));
    toast(profil.dienste.length ? t('✅ {n} Dienst(e) gespeichert', { n: profil.dienste.length }) : t('✅ Gespeichert'));
  } catch (fehler) { toast(t('❌ Nicht gespeichert:') + ' ' + fehler.message); }
  if (spracheVeraltet()) return location.reload();   // anderes Land → andere Sprache (bei "Automatisch")
  nachProfilAenderung();
}

// Alles neu laden, was von Land/Diensten abhängt
function nachProfilAenderung() {
  $('dienstSchalter').classList.toggle('versteckt', profil.dienste.length === 0);
  $('dienstFilterKnopf').classList.toggle('aktiv', nurMeine);
  stapel = []; seiten = {}; fertig = {}; letzteAktion = null;
  stapelZeichnen(); stapelAuffuellen();
  empfehlungen = null;
  verfuegbar = {};
  allesNeuZeichnen();
  verfuegbarkeitLaden();
}

$('dienstFilterKnopf').addEventListener('click', () => {
  nurMeine = !nurMeine;
  localStorage.setItem('nurMeine', nurMeine ? 'ja' : 'nein');
  $('dienstFilterKnopf').classList.toggle('aktiv', nurMeine);
  stapel = []; seiten = {}; fertig = {}; letzteAktion = null;
  stapelZeichnen(); stapelAuffuellen();
});

async function profilLaden() {
  const zeilen = await pruefen(sb.from('profil').select('land, dienste'));
  if (zeilen.length) profil = { land: zeilen[0].land, dienste: zeilen[0].dienste || [] };
  localStorage.setItem('land', profil.land);
  if (spracheVeraltet()) return location.reload();   // z.B. neues Gerät: Sprache passend zum gespeicherten Land
  $('land').value = profil.land;
  $('dienstSchalter').classList.toggle('versteckt', profil.dienste.length === 0);
  $('dienstFilterKnopf').classList.toggle('aktiv', nurMeine);
}

// Welche Titel der Merkliste laufen in meinen Abos?  { "film:123": [{id,name,logo}] }
let verfuegbar = {};
let laufzeiten = {};          // { "film:123": 148 } – für den Filter „Heute Abend“
let merkFilter = 'alle';      // Merkliste: alle | abend | kurz
async function verfuegbarkeitLaden() {
  if (!profil.dienste.length || !merkliste.length) return;
  const offen = merkliste.filter((f) => !(schluessel(f) in verfuegbar));
  if (!offen.length) return;
  try {
    const antwort = await server({ aktion: 'verfuegbarkeit', titel: offen.map((f) => ({ id: f.id, typ: f.typ })) });
    Object.assign(verfuegbar, antwort.verfuegbar);
    Object.assign(laufzeiten, antwort.laufzeiten || {});
    if (!$('bereichListen').classList.contains('versteckt')) merklisteAnzeigen();
  } catch (e) { /* nur ein Extra */ }
}

function dienstLogos(liste) {
  const box = element('div', 'dienstLogos');
  (liste || []).slice(0, 3).forEach((a) => {
    const logo = element('img', '');
    logo.src = 'https://image.tmdb.org/t/p/w92' + a.logo;
    logo.alt = a.name; logo.title = a.name;
    box.append(logo);
  });
  return box;
}

async function appStarten() {
  bildschirm('');
  $('app').classList.remove('versteckt');
  $('tabLeiste').classList.remove('versteckt');
  $('kontoKnopf').classList.remove('versteckt');
  $('glockeKnopf').classList.remove('versteckt');
  setTimeout(glockePruefen, 1500);
  setTimeout(pushAuffrischen, 4000);
  setTimeout(geteiltenTitelOeffnen, 600);
  setTimeout(aktivMelden, 2000);
  tabZeigen(localStorage.getItem('tab') || 'Entdecken');
  // ⚡ Sofort-Start: zuletzt gespeicherte Listen sofort zeigen, dann im Hintergrund aktualisieren
  const { data: { session } } = await sb.auth.getSession();
  meineUid = session ? session.user.id : null;
  try {
    const cache = JSON.parse(localStorage.getItem('cacheListen') || 'null');
    if (cache && cache.uid === meineUid) { listenUebernehmen(cache.daten, true); allesNeuZeichnen(); }
  } catch (e) { /* kaputter Cache – egal */ }
  try {
    const [, listenDaten] = await Promise.all([profilLaden(), server({ aktion: 'liste' })]);
    listenUebernehmen(listenDaten);
    allesNeuZeichnen();
    stapelAuffuellen();
    await alteDatenUebernehmen();
    verfuegbarkeitLaden();
    if (!profil.dienste.length && !localStorage.getItem('dienstGefragt')) einstellungenOeffnen(t('👋 Wähle deine Abos'));
    if (!gesehen.length && !localStorage.getItem('startFertig')) startZeigen();
  } catch (fehler) {
    toast('❌ ' + fehler.message);
  }
}

// Einmalig: Filme aus der alten Google-Tabelle in das neue Konto übertragen
async function alteDatenUebernehmen() {
  if (typeof ALTER_SERVER_URL === 'undefined' || localStorage.getItem('umgezogen')) return;
  let altesPasswort = localStorage.getItem('passwort');
  if (!altesPasswort && gesehen.length === 0 && merkliste.length === 0) {
    // Passwort nicht mehr auf dem Gerät → einmal nachfragen
    altesPasswort = prompt(t('Filme aus der alten Version übernehmen?') + '\n\n' + t('Gib dein ALTES App-Passwort ein (oder „Abbrechen“).'));
    if (!altesPasswort) { localStorage.setItem('umgezogen', 'nein'); return; }
  }
  if (!altesPasswort) return;
  toast(t('⏳ Übertrage deine Filme aus der alten Version …'));
  const antwort = await fetch(ALTER_SERVER_URL, { method: 'POST', body: JSON.stringify({ aktion: 'liste', passwort: altesPasswort }) });
  const alt = await antwort.json();
  if (alt.fehler) { localStorage.removeItem('passwort'); throw new Error(t('Alte Daten:') + ' ' + alt.fehler + ' – ' + t('App neu öffnen und nochmals versuchen')); }
  const zeile = (f) => ({ tmdb_id: Number(f.id), typ: f.typ === 'serie' ? 'serie' : 'film', titel: String(f.titel).slice(0, 300),
    jahr: String(f.jahr || '').slice(0, 10), poster: String(f.poster || '').slice(0, 200), datum: f.datum ? new Date(f.datum).toISOString() : new Date().toISOString() });
  const g = (alt.filme || []).filter((f) => f.id && f.titel).map((f) => ({ ...zeile(f), sterne: Math.min(5, Math.max(1, Number(f.sterne) || 3)) }));
  const m = (alt.merkliste || []).filter((f) => f.id && f.titel).map(zeile);
  if (g.length) { const { error } = await sb.from('gesehen').upsert(g, { ignoreDuplicates: true }); if (error) throw error; }
  if (m.length) { const { error } = await sb.from('merkliste').upsert(m, { ignoreDuplicates: true }); if (error) throw error; }
  localStorage.setItem('umgezogen', '1');
  localStorage.removeItem('passwort');
  listenUebernehmen(await server({ aktion: 'liste' }));
  allesNeuZeichnen();
  stapel = []; stapelZeichnen(); stapelAuffuellen();
  toast(t('✅ {g} gesehene Titel und {m} auf der Merkliste übernommen', { g: g.length, m: m.length }));
}

// ================= Server =================
// Filmdaten (Suche, Details, Entdecken, Empfehlungen) kommen von der Server-Funktion "tmdb".
// Deine Listen liegen in deiner eigenen Datenbank – jeder Nutzer sieht nur seine eigenen Daten.
const ausDb = (z) => ({ id: z.tmdb_id, typ: z.typ, titel: z.titel, jahr: z.jahr, poster: z.poster,
                        sterne: z.sterne == null ? null : Number(z.sterne), notiz: z.notiz, datum: z.datum, gesehenAm: z.gesehen_am,
                        spoiler: z.spoiler, laufzeit: z.laufzeit, genres: z.genres, nochmal: z.nochmal || [] });
const NETZFEHLER = /Failed to fetch|NetworkError|Load failed|Failed to send/i;
async function pruefen(auftrag) {
  const { data, error } = await auftrag;
  if (error) throw new Error(NETZFEHLER.test(error.message) ? t('📴 Keine Internetverbindung. Versuch es gleich nochmal.') : error.message);
  return data;
}

async function listen() {
  // Wichtig: nur MEINE Zeilen – Bewertungen von Freunden/öffentlichen Profilen sind auch lesbar
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error(t('Nicht angemeldet'));
  const meine = session.user.id;
  const [g, m, w] = await Promise.all([
    pruefen(sb.from('gesehen').select('*').eq('user_id', meine).order('datum', { ascending: false })),
    pruefen(sb.from('merkliste').select('*').eq('user_id', meine).order('datum', { ascending: false })),
    pruefen(sb.from('ausgeblendet').select('tmdb_id, typ').eq('user_id', meine)),
  ]);
  return { filme: g.map(ausDb), merkliste: m.map(ausDb), weg: w.map((z) => z.typ + ':' + z.tmdb_id) };
}

// Antworten, die sich kaum ändern, 10 Minuten merken (schneller beim Zurück-Navigieren)
const NUR_LESEN = ['details', 'person', 'suche', 'anbieter', 'start', 'soundtrack'];
const serverCache = new Map();

// 📴 Offline-Hinweis oben
function offlineAnzeigen() {
  let b = $('offlineBalken');
  if (navigator.onLine) { if (b) b.remove(); return; }
  if (!b) { b = element('div', '', t('📴 Offline – du siehst gespeicherte Daten')); b.id = 'offlineBalken'; document.body.append(b); }
}
window.addEventListener('online', () => { offlineAnzeigen(); toast(t('✅ Wieder online')); });
window.addEventListener('offline', offlineAnzeigen);
window.addEventListener('load', offlineAnzeigen);

async function server(daten) {
  const f = daten.film || {};
  const zeile = { tmdb_id: f.id, typ: f.typ, titel: f.titel, jahr: f.jahr || '', poster: f.poster || '' };
  switch (daten.aktion) {
    case 'liste': return listen();
    case 'bewerten':
      await pruefen(sb.from('gesehen').upsert({ ...zeile, sterne: daten.sterne, datum: new Date().toISOString() }));
      await pruefen(sb.from('merkliste').delete().match({ tmdb_id: f.id, typ: f.typ }));
      return listen();
    case 'entfernen':
      await pruefen(sb.from('gesehen').delete().match({ tmdb_id: daten.id, typ: daten.typ, user_id: (await sb.auth.getSession()).data.session.user.id }));
      return listen();
    case 'merken':
      await pruefen(sb.from('merkliste').upsert(zeile, { ignoreDuplicates: true }));
      return listen();
    case 'tagebuch':
      await pruefen(sb.from('gesehen').update({ notiz: daten.notiz || null, gesehen_am: daten.gesehenAm || null, spoiler: !!daten.spoiler })
        .match({ tmdb_id: daten.id, typ: daten.typ }));
      return listen();
    case 'ausblenden':
      await pruefen(sb.from('ausgeblendet').upsert({ tmdb_id: f.id, typ: f.typ }, { ignoreDuplicates: true }));
      return listen();
    case 'einblenden':
      await pruefen(sb.from('ausgeblendet').delete().match({ tmdb_id: daten.id, typ: daten.typ }));
      return listen();
    case 'vergessen':
      await pruefen(sb.from('merkliste').delete().match({ tmdb_id: daten.id, typ: daten.typ }));
      return listen();
    default: {
      const body = { land: profil.land, dienste: profil.dienste, sprache: TMDB_SPRACHE, ...daten };
      const merken = NUR_LESEN.includes(daten.aktion);
      const k = JSON.stringify(body);
      const alt = merken && serverCache.get(k);
      if (alt && Date.now() - alt.zeit < 10 * 60 * 1000) return alt.daten;
      if (!navigator.onLine) throw new Error(t('📴 Keine Internetverbindung. Versuch es gleich nochmal.'));
      const { data, error } = await sb.functions.invoke('tmdb', { body });
      if (error) {
        if (/FetchError|Failed to send|Failed to fetch|NetworkError|Load failed/i.test(error.name + ' ' + error.message)) {
          throw new Error(t('📴 Keine Internetverbindung. Versuch es gleich nochmal.'));
        }
        let text = error.message;
        try { text = (await error.context.json()).fehler || text; } catch (e) { /* egal */ }
        throw new Error(text);
      }
      if (data.fehler) throw new Error(data.fehler);
      if (merken) {
        serverCache.set(k, { zeit: Date.now(), daten: data });
        if (serverCache.size > 150) serverCache.delete(serverCache.keys().next().value);
      }
      return data;
    }
  }
}

// Änderungen werden der Reihe nach im Hintergrund gespeichert (Warteschlange).
// So musst du nie warten, und nichts kommt durcheinander.
let warteschlange = Promise.resolve();
function speichern(daten) {
  const auftrag = warteschlange.then(() => server(daten)).then((antwort) => {
    listenUebernehmen(antwort);
    allesNeuZeichnen();
  });
  warteschlange = auftrag.catch(() => {});
  auftrag.catch((fehler) => toast(t('❌ Nicht gespeichert:') + ' ' + fehler.message));
  return auftrag;
}

// Der Server schickt nach jeder Änderung beide Listen zurück
let meineUid = null;
function listenUebernehmen(daten, ausCache) {
  if (!ausCache && meineUid) {
    try { localStorage.setItem('cacheListen', JSON.stringify({ uid: meineUid, daten })); } catch (e) { /* Speicher voll */ }
  }
  gesehen = daten.filme;
  merkliste = daten.merkliste || [];
  if (daten.weg) ausgeblendet = new Set(daten.weg);
  tabBeschriftung();
  verfuegbarkeitLaden();
}

// ================= Tabs =================
document.querySelectorAll('.tab').forEach((t) => {
  t.addEventListener('click', () => tabZeigen(t.dataset.tab));
});

function tabZeigen(name) {
  if (!TABS.includes(name)) name = 'Entdecken';
  localStorage.setItem('tab', name);
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('aktiv', t.dataset.tab === name));
  TABS.forEach((n) => $('bereich' + n).classList.toggle('versteckt', n !== name));
  window.scrollTo(0, 0);
  if (name === 'Listen') listenTabAnzeigen();
  if (name === 'Profil') profilAnzeigen();
  if (name === 'Freunde') freundeAnzeigen();
  if (name === 'Suche' && suchErgebnisse.length === 0) setTimeout(() => $('suchfeld').focus(), 50);
}

function tabBeschriftung() {
  $('textListen').textContent = merkliste.length ? t('Listen') + ' · ' + merkliste.length : t('Listen');
}

// ================= Toast (kurze Meldung unten) =================
let toastTimer = null;
let toastAktion = null;
function toast(text, rueckgaengig) {
  $('toastText').textContent = text;
  toastAktion = rueckgaengig || null;
  $('toastKnopf').classList.toggle('versteckt', !rueckgaengig);
  $('toast').classList.remove('weg');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.add('weg'), 3500);
}
$('toastKnopf').addEventListener('click', () => {
  $('toast').classList.add('weg');
  if (toastAktion) toastAktion();
});
