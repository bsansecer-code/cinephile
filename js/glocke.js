// 🔔 Sofaclub – Benachrichtigungen: neue Follower, Likes und Kommentare
// Keine eigene Tabelle: alles wird aus «folgt», «likes» und «kommentare» zusammengestellt.

let gelesenBis = null;          // Zeitpunkt, bis zu dem ich alles gesehen habe

async function meineId() {
  const { data: { session } } = await sb.auth.getSession();
  return session ? session.user.id : null;
}

async function benachrichtigungenLaden() {
  const id = await meineId();
  if (!id) return [];
  const [likes, kommentare, follower, p, dienste] = await Promise.all([
    pruefen(sb.from('likes').select('user_id, typ, tmdb_id, erstellt').eq('ziel_user', id).neq('user_id', id).order('erstellt', { ascending: false }).limit(50)),
    pruefen(sb.from('kommentare').select('user_id, typ, tmdb_id, text, erstellt').eq('ziel_user', id).neq('user_id', id).order('erstellt', { ascending: false }).limit(50)),
    pruefen(sb.from('folgt').select('follower, seit').eq('gefolgt', id).order('seit', { ascending: false }).limit(50)),
    pruefen(sb.from('profil').select('gelesen_bis').eq('user_id', id)),
    pruefen(sb.from('dienst_alarm').select('typ, tmdb_id, anbieter_name, seit').eq('user_id', id).eq('still', false).order('seit', { ascending: false }).limit(30)),
  ]);
  gelesenBis = p[0] ? new Date(p[0].gelesen_bis) : new Date(0);
  return [
    ...likes.map((l) => ({ art: 'like', wer: l.user_id, typ: l.typ, tmdb_id: l.tmdb_id, zeit: l.erstellt })),
    ...kommentare.map((k) => ({ art: 'kommentar', wer: k.user_id, typ: k.typ, tmdb_id: k.tmdb_id, text: k.text, zeit: k.erstellt })),
    ...follower.map((f) => ({ art: 'folgt', wer: f.follower, zeit: f.seit })),
    ...dienste.map((d) => ({ art: 'dienst', typ: d.typ, tmdb_id: d.tmdb_id, dienst: d.anbieter_name, zeit: d.seit })),
  ].sort((a, b) => new Date(b.zeit) - new Date(a.zeit)).slice(0, 60);
}

// Roter Punkt mit Anzahl ungelesener Benachrichtigungen
async function glockePruefen() {
  try {
    const liste = await benachrichtigungenLaden();
    const neu = liste.filter((b) => new Date(b.zeit) > gelesenBis).length;
    const zahl = $('glockeZahl');
    zahl.textContent = neu > 9 ? '9+' : String(neu);
    zahl.classList.toggle('versteckt', !neu);
    $('glockeKnopf').setAttribute('aria-label', t('Benachrichtigungen') + (neu ? ' (' + neu + ')' : ''));
  } catch (e) { /* offline – egal */ }
}

function zeitText(zeit) {
  const s = (Date.now() - new Date(zeit)) / 1000;
  if (s < 60) return t('gerade eben');
  if (s < 3600) return t('vor {n} Min.', { n: Math.floor(s / 60) });
  if (s < 86400) return t('vor {n} Std.', { n: Math.floor(s / 3600) });
  return new Date(zeit).toLocaleDateString(LOCALE);
}

async function glockeOeffnen() {
  const inhalt = ebeneOeffnen();
  const nr = ebeneNr;
  inhalt.append(element('h2', '', t('🔔 Benachrichtigungen')));
  // Push noch nicht an? Kleiner Hinweis oben
  pushAbo().then((abo) => {
    if (abo && Notification.permission === 'granted') return;
    const karte = element('div', 'grossKarte');
    karte.append(element('div', 'klein', t('Bei neuen Followern, Likes und Kommentaren – auch wenn die App zu ist.')));
    karte.append(knopf(t('📲 Push-Nachrichten einschalten'), 'grosserKnopf', async () => { if (await pushEinschalten()) karte.remove(); }));
    inhalt.insertBefore(karte, inhalt.children[1] || null);
  }).catch(() => {});
  inhalt.append(element('div', 'meldung', t('⏳ Lade …')));
  try {
    const liste = await benachrichtigungenLaden();
    const namen = await namenLaden([...new Set(liste.map((b) => b.wer).filter(Boolean))]);
    if (nr !== ebeneNr) return;
    const alt = gelesenBis;
    inhalt.lastChild.remove();
    if (!liste.length) inhalt.append(element('div', 'meldung', t('Noch nichts Neues. Wenn dir jemand folgt oder deine Bewertungen liked und kommentiert, siehst du es hier.')));
    if (!liste.length && profil.dienste.length) inhalt.append(element('div', 'klein', t('🍿 Läuft ein Titel deiner Merkliste neu bei deinen Abos, erfährst du es hier.')));
    liste.forEach((b) => {
      const zeile = element('button', 'benachrichtigung' + (new Date(b.zeit) > alt ? ' neu' : ''));
      const name = '@' + (namen[b.wer] || '?');
      const film = (b.art === 'dienst' ? merkliste : gesehen).find((f) => f.id === b.tmdb_id && f.typ === b.typ);
      const titel = film ? film.titel : '…';
      const symbol = { like: '❤️', kommentar: '💬', folgt: '👤', dienst: '🍿' }[b.art];
      const text = element('div', 'was');
      if (b.art === 'like') text.append(element('b', '', name), document.createTextNode(' ' + t('mag deine Bewertung von {titel}', { titel })));
      if (b.art === 'kommentar') {
        text.append(element('b', '', name), document.createTextNode(' ' + t('hat {titel} kommentiert:', { titel })));
        text.append(element('div', 'kommentarText', '„' + b.text + '“'));
      }
      if (b.art === 'dienst') text.append(document.createTextNode(t('{titel} läuft jetzt auf {dienst}', { titel, dienst: b.dienst })));
      if (b.art === 'folgt') text.append(element('b', '', name), document.createTextNode(' ' + t('folgt dir jetzt')));
      text.append(element('div', 'klein', zeitText(b.zeit)));
      zeile.append(element('div', 'symbol', symbol), text);
      zeile.addEventListener('click', () => {
        if (b.art === 'folgt') personOeffnen(b.wer);
        else if (film) detailsVonEbene(film);
      });
      inhalt.append(zeile);
    });
    // Alles als gelesen markieren
    const jetzt = new Date().toISOString();
    gelesenBis = new Date(jetzt);
    sb.from('profil').upsert({ gelesen_bis: jetzt }).then(() => {});
    $('glockeZahl').classList.add('versteckt');
  } catch (f) {
    inhalt.lastChild.remove();
    inhalt.append(element('div', 'meldung fehler', '❌ ' + f.message));
  }
}

$('glockeKnopf').addEventListener('click', glockeOeffnen);
// Beim Zurückkehren in die App und alle 2 Minuten nachsehen
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') glockePruefen(); });
setInterval(() => { if (document.visibilityState === 'visible' && !$('glockeKnopf').classList.contains('versteckt')) glockePruefen(); }, 120000);
