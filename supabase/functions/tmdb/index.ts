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
    if (p.aktion === 'suche') return json(await suche(String(p.text || '')));
    if (p.aktion === 'details') return json(await details(Number(p.id), p.typ, p.land));
    if (p.aktion === 'entdecken') return json({ titel: await entdecken(p.kategorie, Number(p.seite) || 1) });
    if (p.aktion === 'empfehlungen') return json({ empfehlungen: await empfehlungen(db) });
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
  const anbieter = (l: any[]) => (l || []).map((a) => ({ name: a.provider_name, logo: a.logo_path }));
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
    streaming: { land, link: s.link || '', abo: anbieter(s.flatrate), leihen: anbieter(s.rent), kaufen: anbieter(s.buy) },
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
async function entdecken(kategorie: string, seite: number) {
  const k = KATEGORIEN[kategorie] || KATEGORIEN.beliebt;
  seite = Math.min(Math.max(seite, 1), 50);
  let pfad = k.pfad + 'language=de-DE&page=' + seite;
  if (k.pfad.startsWith('/discover/')) pfad += '&sort_by=popularity.desc&vote_count.gte=300';
  const d = await tmdb(pfad);
  return (d.results || []).map((r: any) => ({
    id: r.id, typ: k.art === 'tv' ? 'serie' : 'film', titel: r.title || r.name, jahr: jahrVon(r),
    poster: r.poster_path || '', tmdb: r.vote_average || 0, beschreibung: r.overview || '',
  }));
}

// ---------- Empfehlungen ("Für dich") – ohne KI ----------
// Deine neusten 20 Bewertungen → ähnliche Titel von TMDB → Punkte: 5★ +2, 4★ +1, 2★ -1, 1★ -2
async function empfehlungen(db: any) {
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
  return Object.values(kandidaten)
    .filter((k: any) => k.punkte > 0 && k.beste)
    .map((k: any) => {
      k.wertung = k.punkte * (1 + k.tmdb / 10);
      k.grund = 'Weil du „' + k.beste.titel + '“ ' + '★'.repeat(k.beste.sterne) + ' gegeben hast';
      delete k.beste;
      return k;
    })
    .sort((a: any, b: any) => b.wertung - a.wertung)
    .slice(0, 30);
}
