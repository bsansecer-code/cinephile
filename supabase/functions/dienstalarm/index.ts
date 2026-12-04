// 🍿 Sofaclub – Server-Funktion "dienstalarm": läuft einmal täglich (pg_cron)
// Prüft für alle Merkliste-Titel, ob sie neu bei einem Abo-Dienst der Person laufen.
// Neue Treffer landen in «dienst_alarm» → Glocke + Push. Nie direkt von der App aufgerufen.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { 'Content-Type': 'application/json' } });

function gleich(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
function geheimerSchluessel(): string {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    const wert = k.default || Object.values(k)[0];
    if (typeof wert === 'string' && wert) return wert;
  } catch (_) { /* weiter */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

// Alle Zeilen einer Abfrage (Supabase liefert höchstens 1000 auf einmal)
async function alle(abfrage: () => any) {
  const zeilen: any[] = [];
  for (let von = 0; ; von += 1000) {
    const { data, error } = await abfrage().range(von, von + 999);
    if (error) throw new Error(error.message);
    zeilen.push(...data);
    if (data.length < 1000) return zeilen;
  }
}

// Anbieter eines Titels – TMDB liefert alle Länder auf einmal
async function anbieterVon(typ: string, id: number) {
  const res = await fetch(`https://api.themoviedb.org/3/${typ === 'serie' ? 'tv' : 'movie'}/${id}/watch/providers`,
    { headers: { Authorization: 'Bearer ' + Deno.env.get('TMDB_TOKEN') } });
  if (!res.ok) return null;
  return (await res.json()).results || {};
}

async function lauf() {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, geheimerSchluessel(), { auth: { persistSession: false } });
  const profile = (await alle(() => db.from('profil').select('user_id, land, dienste, alarm_dienste, alarm_land')))
    .filter((p) => (p.dienste || []).length);
  if (!profile.length) return { personen: 0 };
  const ids = profile.map((p) => p.user_id);
  const merk: any[] = [], alt: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const teil = ids.slice(i, i + 200);
    merk.push(...await alle(() => db.from('merkliste').select('user_id, typ, tmdb_id, alarm_geprueft').in('user_id', teil).order('user_id').order('tmdb_id')));
    alt.push(...await alle(() => db.from('dienst_alarm').select('user_id, typ, tmdb_id, anbieter_id').in('user_id', teil).order('user_id').order('tmdb_id')));
  }

  // Jeden Titel nur einmal bei TMDB abfragen (10 gleichzeitig)
  const titel = [...new Set(merk.map((m) => m.typ + ':' + m.tmdb_id))].slice(0, 5000);
  const anbieter: Record<string, any> = {};
  for (let i = 0; i < titel.length; i += 10) {
    await Promise.all(titel.slice(i, i + 10).map(async (k) => {
      const [typ, id] = k.split(':');
      try { anbieter[k] = await anbieterVon(typ, Number(id)); } catch (_) { anbieter[k] = null; }
    }));
  }

  const vorhanden = new Set(alt.map((a) => `${a.user_id}|${a.typ}|${a.tmdb_id}|${a.anbieter_id}`));
  const neuStill: any[] = [], neuLaut: any[] = [], weg: any[] = [];
  const profilVon = Object.fromEntries(profile.map((p) => [p.user_id, p]));
  for (const m of merk) {
    const p = profilVon[m.user_id];
    const roh = anbieter[m.typ + ':' + m.tmdb_id];
    if (roh === null || roh === undefined) continue;     // TMDB-Fehler → nichts ändern
    const s = roh[p.land] || {};
    const treffer = new Map<number, any>();
    [...(s.flatrate || []), ...(s.free || []), ...(s.ads || [])]
      .filter((a: any) => p.dienste.includes(a.provider_id))
      .forEach((a: any) => treffer.set(a.provider_id, a));
    // Neu verfügbar
    for (const a of treffer.values()) {
      if (vorhanden.has(`${m.user_id}|${m.typ}|${m.tmdb_id}|${a.provider_id}`)) continue;
      // Still, wenn der Titel zum ersten Mal geprüft wird oder Land/Dienst neu gewählt wurde
      const still = !m.alarm_geprueft || p.alarm_land !== p.land || !(p.alarm_dienste || []).includes(a.provider_id);
      (still ? neuStill : neuLaut).push({ user_id: m.user_id, typ: m.typ, tmdb_id: m.tmdb_id, anbieter_id: a.provider_id,
        anbieter_name: String(a.provider_name).slice(0, 100), logo: a.logo_path || null, still });
    }
    // Nicht mehr verfügbar → vergessen (kommt er zurück, gibt es wieder eine Nachricht)
    alt.filter((x) => x.user_id === m.user_id && x.typ === m.typ && x.tmdb_id === m.tmdb_id && !treffer.has(x.anbieter_id))
      .forEach((x) => weg.push(x));
  }

  for (const x of weg) await db.from('dienst_alarm').delete().match(x);
  for (let i = 0; i < neuStill.length; i += 500) {
    const { error } = await db.from('dienst_alarm').upsert(neuStill.slice(i, i + 500), { ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < neuLaut.length; i += 500) {
    const { error } = await db.from('dienst_alarm').upsert(neuLaut.slice(i, i + 500), { ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  const jetzt = new Date().toISOString();
  for (const p of profile) {
    await db.from('merkliste').update({ alarm_geprueft: jetzt }).eq('user_id', p.user_id).is('alarm_geprueft', null);
    await db.from('profil').update({ alarm_dienste: p.dienste, alarm_land: p.land }).eq('user_id', p.user_id);
  }
  return { personen: profile.length, titel: titel.length, neu: neuLaut.length, still: neuStill.length, weg: weg.length };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405);
  if (!gleich(req.headers.get('x-push-geheimnis') || '', Deno.env.get('PUSH_GEHEIMNIS') || '')) return antwort({ fehler: 'Nicht erlaubt' }, 401);
  const p = await req.json().catch(() => ({}));
  if (p.warten) {
    try { return antwort(await lauf()); } catch (e) { return antwort({ fehler: String(e) }, 500); }
  }
  // Normalfall (täglich): sofort antworten, im Hintergrund weiterarbeiten
  // @ts-ignore EdgeRuntime gibt es nur bei Supabase
  EdgeRuntime.waitUntil(lauf().then((r) => console.log('dienstalarm', JSON.stringify(r))).catch((e) => console.error('dienstalarm', String(e))));
  return antwort({ gestartet: true }, 202);
});
