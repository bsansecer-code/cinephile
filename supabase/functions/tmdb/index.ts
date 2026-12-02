// 🎬 Cinephile – Server-Funktion "tmdb" (Supabase Edge Function)
// Holt Filmdaten von TMDB. Der TMDB-Schlüssel liegt geheim in den Supabase-Secrets (TMDB_TOKEN).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function tmdb(pfad: string) {
  const res = await fetch('https://api.themoviedb.org/3' + pfad, {
    headers: { Authorization: 'Bearer ' + Deno.env.get('TMDB_TOKEN') },
  });
  return await res.json();
}
const jahrVon = (r: any) => { const d = r.release_date || r.first_air_date || ''; return d ? d.slice(0, 4) : '–'; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    // Nur angemeldete Nutzer dürfen den Server benutzen
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await db.auth.getUser();
    if (!user) return json({ fehler: 'Nicht angemeldet' }, 401);
    if (!Deno.env.get('TMDB_TOKEN')) return json({ fehler: 'TMDB_TOKEN fehlt in den Supabase-Secrets' }, 500);

    const p = await req.json();
    const land = /^[A-Z]{2}$/.test(p.land || '') ? p.land : 'CH';
    const dienste: number[] = Array.isArray(p.dienste)
      ? p.dienste.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 50) : [];
    if (p.aktion === 'suche') return json(await suche(String(p.text || '')));
    if (p.aktion === 'details') return json(await details(Number(p.id), p.typ, land));
    if (p.aktion === 'entdecken') return json({ titel: await entdecken(p.kategorie, Number(p.seite) || 1, land, dienste) });
    if (p.aktion === 'empfehlungen') return json({ empfehlungen: await empfehlungen(db, land, dienste) });
    if (p.aktion === 'anbieter') return json({ anbieter: await anbieterListe(land) });
    if (p.aktion === 'verfuegbarkeit') return json({ verfuegbar: await verfuegbarkeit(p.titel, land, dienste) });
    return json({ fehler: 'Unbekannte Aktion' }, 400);
  } catch (err) {
    return json({ fehler: String(err) }, 500);
  }
});

// ---------- Suche (Filme UND Serien) ----------
async function suche(text: string) {
  if (text.length < 2 || text.length > 100) return { titel: [] };
  const d = await tmdb('/search/multi?language=de-DE&include_adult=false&query=' + encodeURIComponent(text));
  return {
    titel: (d.results || [])
      .filter((r: any) => r.media_type === 'movie' || r.media_type === 'tv')
      .sort((a: any, b: any) => b.popularity - a.popularity)
      .map((r: any) => ({
        id: r.id, typ: r.media_type === 'tv' ? 'serie' : 'film', titel: r.title || r.name,
        jahr: jahrVon(r), poster: r.poster_path || '', tmdb: r.vote_average || 0,
      })),
  };
}

// ---------- Detailseite ----------
async function details(id: number, typ: string, land: string) {
  if (!id) throw new Error('Keine id');
  land = /^[A-Z]{2}$/.test(land || '') ? land : 'CH';
  const art = typ === 'serie' ? 'tv' : 'movie';
  const d = await tmdb('/' + art + '/' + id + '?language=de-DE&include_video_language=de,en,null' +
    '&append_to_response=videos,watch/providers,credits');
  if (d.success === false) throw new Error('Nicht gefunden');

  const videos = ((d.videos && d.videos.results) || []).filter((v: any) => v.site === 'YouTube');
  const trailer = videos.find((v: any) => v.type === 'Trailer' && v.iso_639_1 === 'de') ||
    videos.find((v: any) => v.type === 'Trailer') || videos.find((v: any) => v.type === 'Teaser') || null;

  const s = ((d['watch/providers'] && d['watch/providers'].results) || {})[land] || {};
  const anbieter = (l: any[]) => (l || []).map((a) => ({ id: a.provider_id, name: a.provider_name, logo: a.logo_path }));
  return {
    id, typ: typ === 'serie' ? 'serie' : 'film',
    titel: d.title || d.name,
    originaltitel: d.original_title || d.original_name || '',
    jahr: jahrVon(d),
    poster: d.poster_path || '', hintergrund: d.backdrop_path || '',
    beschreibung: d.overview || '',
    genres: (d.genres || []).map((g: any) => g.name),
    laufzeit: d.runtime || (d.episode_run_time && d.episode_run_time[0]) || 0,
    staffeln: d.number_of_seasons || 0, folgen: d.number_of_episodes || 0,
    tmdb: d.vote_average || 0,
    trailer: trailer ? trailer.key : '',
    streaming: { land, link: s.link || '', abo: anbieter([...(s.flatrate || []), ...(s.free || []), ...(s.ads || [])]),
                 leihen: anbieter(s.rent), kaufen: anbieter(s.buy) },
    schauspieler: ((d.credits && d.credits.cast) || []).slice(0, 10).map((c: any) => ({
      name: c.name, rolle: c.character || '', bild: c.profile_path || '',
    })),
  };
}

// ---------- Entdecken (Wisch-Modus) ----------
const KATEGORIEN: Record<string, { art: string; pfad: string }> = {
  beliebt: { art: 'movie', pfad: '/movie/popular?' },
  klassiker: { art: 'movie', pfad: '/movie/top_rated?' },
  serien: { art: 'tv', pfad: '/tv/popular?' },
  topserien: { art: 'tv', pfad: '/tv/top_rated?' },
  action: { art: 'movie', pfad: '/discover/movie?with_genres=28&' },
  komoedie: { art: 'movie', pfad: '/discover/movie?with_genres=35&' },
  drama: { art: 'movie', pfad: '/discover/movie?with_genres=18&' },
  scifi: { art: 'movie', pfad: '/discover/movie?with_genres=878&' },
  horror: { art: 'movie', pfad: '/discover/movie?with_genres=27&' },
  thriller: { art: 'movie', pfad: '/discover/movie?with_genres=53&' },
  krimi: { art: 'movie', pfad: '/discover/movie?with_genres=80&' },
  animation: { art: 'movie', pfad: '/discover/movie?with_genres=16&' },
  romantik: { art: 'movie', pfad: '/discover/movie?with_genres=10749&' },
  doku: { art: 'movie', pfad: '/discover/movie?with_genres=99&' },
};
// Mit "Meine Dienste": alles über /discover, damit TMDB nach Streaming-Anbietern filtern kann
const MIT_DIENSTEN: Record<string, string> = {
  beliebt: '/discover/movie?sort_by=popularity.desc&',
  klassiker: '/discover/movie?sort_by=vote_average.desc&vote_count.gte=2000&',
  serien: '/discover/tv?sort_by=popularity.desc&',
  topserien: '/discover/tv?sort_by=vote_average.desc&vote_count.gte=800&',
};
async function entdecken(kategorie: string, seite: number, land: string, dienste: number[]) {
  const k = KATEGORIEN[kategorie] || KATEGORIEN.beliebt;
  seite = Math.min(Math.max(seite, 1), 50);
  let pfad: string;
  if (dienste.length) {
    pfad = (MIT_DIENSTEN[kategorie] || k.pfad + 'sort_by=popularity.desc&vote_count.gte=200&') +
      'language=de-DE&page=' + seite + '&watch_region=' + land +
      '&with_watch_providers=' + dienste.join('|') + '&with_watch_monetization_types=flatrate|free|ads';
  } else {
    pfad = k.pfad + 'language=de-DE&page=' + seite;
    if (k.pfad.startsWith('/discover/')) pfad += '&sort_by=popularity.desc&vote_count.gte=300';
  }
  const d = await tmdb(pfad);
  const titel = (d.results || []).map((r: any) => ({
    id: r.id, typ: k.art === 'tv' ? 'serie' : 'film', titel: r.title || r.name, jahr: jahrVon(r),
    poster: r.poster_path || '', tmdb: r.vote_average || 0, beschreibung: r.overview || '',
  }));
  return dienste.length ? await mitMeinenDiensten(titel, land, dienste) : titel;
}

// ---------- Meine Dienste ----------
// Alle Streaming-Anbieter eines Landes (Filme + Serien), die wichtigsten zuerst
async function anbieterListe(land: string) {
  const [f, t] = await Promise.all([
    tmdb('/watch/providers/movie?language=de-DE&watch_region=' + land),
    tmdb('/watch/providers/tv?language=de-DE&watch_region=' + land),
  ]);
  const alle: Record<number, any> = {};
  // Reine Kauf-/Leih-Shops weglassen – hier geht es um Abos und Gratis-Dienste
  const nurShop = /store|google play|microsoft|amazon video|youtube$|chili|rakuten|itunes|vudu|fandango/i;
  [...(f.results || []), ...(t.results || [])].forEach((a: any) => {
    if (nurShop.test(a.provider_name)) return;
    const prio = (a.display_priorities && a.display_priorities[land]) ?? a.display_priority ?? 999;
    if (!alle[a.provider_id] || prio < alle[a.provider_id].prio) {
      alle[a.provider_id] = { id: a.provider_id, name: a.provider_name, logo: a.logo_path, prio };
    }
  });
  return Object.values(alle).sort((a: any, b: any) => a.prio - b.prio).slice(0, 60)
    .map(({ id, name, logo }: any) => ({ id, name, logo }));
}

// Auf welchen MEINER Dienste läuft ein Titel (im Abo, gratis oder mit Werbung)?
async function meineAnbieter(typ: string, id: number, land: string, dienste: number[]) {
  try {
    const d = await tmdb('/' + (typ === 'serie' ? 'tv' : 'movie') + '/' + id + '/watch/providers');
    const s = (d.results || {})[land] || {};
    const gesehen = new Set<number>();
    return [...(s.flatrate || []), ...(s.free || []), ...(s.ads || [])]
      .filter((a: any) => dienste.includes(a.provider_id) && !gesehen.has(a.provider_id) && gesehen.add(a.provider_id))
      .map((a: any) => ({ id: a.provider_id, name: a.provider_name, logo: a.logo_path }));
  } catch (_e) { return []; }
}
async function mitMeinenDiensten(titel: any[], land: string, dienste: number[]) {
  const listen = await Promise.all(titel.map((t) => meineAnbieter(t.typ, t.id, land, dienste)));
  return titel.map((t, i) => ({ ...t, meineDienste: listen[i] }));
}
async function verfuegbarkeit(titel: any, land: string, dienste: number[]) {
  if (!Array.isArray(titel) || !dienste.length) return {};
  const liste = titel.slice(0, 60).map((t: any) => ({ id: Number(t.id), typ: t.typ === 'serie' ? 'serie' : 'film' }))
    .filter((t: any) => Number.isInteger(t.id) && t.id > 0);
  const ergebnis: Record<string, any[]> = {};
  (await mitMeinenDiensten(liste, land, dienste)).forEach((t) => { ergebnis[t.typ + ':' + t.id] = t.meineDienste; });
  return ergebnis;
}

// ---------- Empfehlungen ("Für dich") – ohne KI ----------
// Deine neusten 20 Bewertungen → ähnliche Titel von TMDB → Punkte: 5★ +2, 4★ +1, 2★ -1, 1★ -2
async function empfehlungen(db: any, land: string, dienste: number[]) {
  const { data: gesehen, error } = await db.from('gesehen').select('tmdb_id, typ, titel, sterne, datum');
  if (error) throw error;
  const schon = new Set(gesehen.map((f: any) => f.typ + ':' + f.tmdb_id));
  const punkteProStern: Record<number, number> = { 1: -2, 2: -1, 3: 0, 4: 1, 5: 2 };
  const quellen = gesehen
    .filter((f: any) => f.sterne && punkteProStern[f.sterne] !== 0)
    .sort((a: any, b: any) => +new Date(b.datum) - +new Date(a.datum))
    .slice(0, 20);
  if (!quellen.some((f: any) => f.sterne >= 4)) return [];

  const antworten = await Promise.all(quellen.map((f: any) =>
    tmdb('/' + (f.typ === 'serie' ? 'tv' : 'movie') + '/' + f.tmdb_id + '/recommendations?language=de-DE').catch(() => ({}))));

  const kandidaten: Record<string, any> = {};
  antworten.forEach((daten: any, i: number) => {
    const quelle = quellen[i];
    const punkte = punkteProStern[quelle.sterne];
    (daten.results || []).forEach((r: any) => {
      const typ = (r.media_type || (quelle.typ === 'serie' ? 'tv' : 'movie')) === 'tv' ? 'serie' : 'film';
      const key = typ + ':' + r.id;
      if (schon.has(key) || (r.vote_count || 0) < 30) return;
      const k = kandidaten[key] ||= {
        id: r.id, typ, titel: r.title || r.name, jahr: jahrVon(r), poster: r.poster_path || '',
        tmdb: r.vote_average || 0, beschreibung: r.overview || '', punkte: 0, beste: null,
      };
      k.punkte += punkte;
      if (punkte > 0 && (!k.beste || quelle.sterne > k.beste.sterne)) k.beste = quelle;
    });
  });
  const liste = Object.values(kandidaten)
    .filter((k: any) => k.punkte > 0 && k.beste)
    .map((k: any) => {
      k.wertung = k.punkte * (1 + k.tmdb / 10);
      k.grund = 'Weil du „' + k.beste.titel + '“ ' + '★'.repeat(k.beste.sterne) + ' gegeben hast';
      delete k.beste;
      return k;
    })
    .sort((a: any, b: any) => b.wertung - a.wertung)
    .slice(0, 30);
  if (!dienste.length) return liste;
  // Was in deinen Abos läuft, kommt zuerst
  const mit = await mitMeinenDiensten(liste, land, dienste);
  return [...mit.filter((t) => t.meineDienste.length), ...mit.filter((t) => !t.meineDienste.length)];
}
