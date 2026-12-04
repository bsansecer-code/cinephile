// 📲 Sofaclub – Server-Funktion "push": schickt Push-Nachrichten aufs Handy
// Wird von der Datenbank aufgerufen (neuer Like, Kommentar oder Follower), nie direkt von der App.
// Geheime Werte (VAPID_PRIVAT, PUSH_GEHEIMNIS) liegen nur in den Supabase-Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { 'Content-Type': 'application/json' } });

// Zeitkonstanter Vergleich, damit das Geheimnis nicht erraten werden kann
function gleich(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

// Geheimer Server-Schlüssel: neues System (SUPABASE_SECRET_KEYS) oder alter service_role-Schlüssel
function geheimerSchluessel(): string {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    const wert = k.default || Object.values(k)[0];
    if (typeof wert === 'string' && wert) return wert;
  } catch (_) { /* weiter */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const STANDARD = {
  like: '{name} mag deine Bewertung von {titel}',
  kommentar: '{name} hat {titel} kommentiert: {text}',
  folgt: '{name} folgt dir jetzt',
  dienst: '🍿 {titel} läuft jetzt auf {dienst}',
};
const fuellen = (vorlage: string, werte: Record<string, string>) =>
  vorlage.replace(/\{(\w+)\}/g, (ganz, n) => (n in werte ? werte[n] : ganz));

Deno.serve(async (req) => {
  if (req.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405);
  if (!gleich(req.headers.get('x-push-geheimnis') || '', Deno.env.get('PUSH_GEHEIMNIS') || '')) return antwort({ fehler: 'Nicht erlaubt' }, 401);

  const { tabelle, zeile } = await req.json();
  let art: 'like' | 'kommentar' | 'folgt' | 'dienst', von: string, an: string;
  if (tabelle === 'likes') { art = 'like'; von = zeile.user_id; an = zeile.ziel_user; }
  else if (tabelle === 'kommentare') { art = 'kommentar'; von = zeile.user_id; an = zeile.ziel_user; }
  else if (tabelle === 'folgt') { art = 'folgt'; von = zeile.follower; an = zeile.gefolgt; }
  else if (tabelle === 'dienst_alarm') { art = 'dienst'; von = 'sofaclub'; an = zeile.user_id; }
  else return antwort({ fehler: 'Unbekannt' }, 400);
  if (!von || !an || von === an) return antwort({ gesendet: 0 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, geheimerSchluessel(), { auth: { persistSession: false } });
  const [{ data: abos, error: abosFehler }, { data: wer }] = await Promise.all([
    db.from('push_abos').select('*').eq('user_id', an),
    art === 'dienst' ? Promise.resolve({ data: null }) : db.from('nutzer').select('name').eq('user_id', von),
  ]);
  if (abosFehler) return antwort({ fehler: 'Abos nicht lesbar: ' + abosFehler.message }, 500);
  if (!abos || !abos.length) return antwort({ gesendet: 0, abos: 0 });
  let titel = '';
  if (art === 'dienst') {
    const { data: m } = await db.from('merkliste').select('titel').match({ user_id: an, typ: zeile.typ, tmdb_id: zeile.tmdb_id });
    titel = m && m[0] ? m[0].titel : '';
  } else if (art !== 'folgt') {
    const { data: g } = await db.from('gesehen').select('titel').match({ user_id: an, typ: zeile.typ, tmdb_id: zeile.tmdb_id });
    titel = g && g[0] ? g[0].titel : '';
  }
  const werte = {
    name: '@' + (wer && wer[0] ? wer[0].name : '?'),
    titel,
    dienst: String(zeile.anbieter_name || ''),
    text: art === 'kommentar' ? '„' + String(zeile.text || '').slice(0, 120) + '“' : '',
  };

  webpush.setVapidDetails('https://bsansecer-code.github.io/cinephile/', Deno.env.get('VAPID_OEFFENTLICH')!, Deno.env.get('VAPID_PRIVAT')!);
  let gesendet = 0, fehler = 0;
  await Promise.all(abos.map(async (a: any) => {
    const vorlage = typeof a.vorlagen?.[art] === 'string' ? a.vorlagen[art] : STANDARD[art];
    const nachricht = JSON.stringify({ titel: 'Sofaclub', text: fuellen(vorlage, werte).slice(0, 300), ziel: 'glocke' });
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, nachricht, { TTL: 86400, urgency: 'normal' });
      gesendet++;
    } catch (e: any) {
      fehler++;
      // Abo existiert nicht mehr (App gelöscht, Erlaubnis entzogen) → aufräumen
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await db.from('push_abos').delete().eq('endpoint', a.endpoint);
    }
  }));
  return antwort({ gesendet, fehler, abos: abos.length });
});
