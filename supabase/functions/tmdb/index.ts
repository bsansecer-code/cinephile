// 🎬 Sofaclub – Server-Funktion "tmdb" (Supabase Edge Function)
// Holt Filmdaten von TMDB. Der TMDB-Schlüssel liegt geheim in den Supabase-Secrets (TMDB_TOKEN).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { AsyncLocalStorage } from 'node:async_hooks';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Sprache pro Anfrage (z.B. de-DE, fr-FR, tr-TR), sicher auch bei parallelen Anfragen
const spracheSpeicher = new AsyncLocalStorage<string>();
const sprache = () => spracheSpeicher.getStore() || 'de-DE';
const kurzSprache = () => sprache().slice(0, 2);

async function tmdb(pfad: string) {
  pfad = pfad.replace('language=de-DE', 'language=' + sprache()).replace('include_video_language=de,', 'include_video_language=' + kurzSprache() + ',');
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
    return await spracheSpeicher.run(/^[a-z]{2}-[A-Z]{2}$/.test(p.sprache || '') ? p.sprache : 'de-DE', () => aktionAusfuehren(p, db));
  } catch (err) {
    return json({ fehler: String(err) }, 500);
  }
});

async function aktionAusfuehren(p: any, db: any) {
  try {
    const land = /^[A-Z]{2}$/.test(p.land || '') ? p.land : 'CH';
    const dienste: number[] = Array.isArray(p.dienste)
      ? p.dienste.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 50) : [];
    if (p.aktion === 'suche') return json(await suche(String(p.text || '')));
    if (p.aktion === 'details') return json(await details(Number(p.id), p.typ, land));
    if (p.aktion === 'rundenstapel') return json({ titel: await rundenStapel(p.typ === 'serie' ? 'serie' : 'film', p.stimmung, Number(p.seite) || 1, land, dienste) });
    if (p.aktion === 'entdecken') return json({ titel: await entdecken(p.kategorie, Number(p.seite) || 1, land, dienste) });
    if (p.aktion === 'empfehlungen') return json({ empfehlungen: await empfehlungen(db, land, dienste) });
    if (p.aktion === 'metadaten') return json({ metadaten: await metadaten(p.titel) });
    if (p.aktion === 'serienstand') return json({ stand: await serienstand(p.ids) });
    if (p.aktion === 'soundtrack') return json(await soundtrack(String(p.titel || ''), String(p.originaltitel || '')));
    if (p.aktion === 'person') return json(await person(Number(p.id)));
    if (p.aktion === 'start') return json({ titel: await startTitel() });
    if (p.aktion === 'anbieter') return json({ anbieter: await anbieterListe(land) });
    if (p.aktion === 'abgleich') return json({ treffer: await abgleich(p.liste) });
    if (p.aktion === 'verfuegbarkeit') return json(await verfuegbarkeit(p.titel, land, dienste));
    return json({ fehler: 'Unbekannte Aktion' }, 400);
  } catch (err) {
    return json({ fehler: String(err) }, 500);
  }
}

// ---------- Suche (Filme UND Serien) ----------
async function suche(text: string) {
  if (text.length < 2 || text.length > 100) return { titel: [], personen: [] };
  const q = encodeURIComponent(text);
  const [d, p] = await Promise.all([
    tmdb('/search/multi?language=de-DE&include_adult=false&query=' + q),
    tmdb('/search/person?language=de-DE&include_adult=false&query=' + q),
  ]);
  return {
    personen: (p.results || [])
      .filter((r: any) => r.popularity > 0.5 || r.profile_path)
      .sort((a: any, b: any) => b.popularity - a.popularity)
      .slice(0, 20)
      .map((r: any) => ({
        id: r.id, name: r.name, bild: r.profile_path || '', bereich: r.known_for_department || '',
        bekannt: (r.known_for || []).filter((k: any) => k.media_type === 'movie' || k.media_type === 'tv')
          .slice(0, 3).map((k: any) => k.title || k.name),
        beliebt: r.popularity || 0,
      })),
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
    '&append_to_response=videos,watch/providers,credits,recommendations,similar');
  if (d.success === false) throw new Error('Nicht gefunden');
  if (!d.overview && kurzSprache() !== 'en') d.overview = (await tmdb('/' + art + '/' + id + '?language=en-US').catch(() => ({}))).overview || '';

  const videos = ((d.videos && d.videos.results) || []).filter((v: any) => v.site === 'YouTube');
  const trailer = videos.find((v: any) => v.type === 'Trailer' && v.iso_639_1 === kurzSprache()) ||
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
    videos: videos.slice(0, 12).map((v: any) => ({ key: v.key, name: v.name, art: v.type })),
    staffelListe: (d.seasons || []).filter((x: any) => x.season_number > 0).map((x: any) => ({
      nr: x.season_number, name: x.name, folgen: x.episode_count, datum: x.air_date || '',
    })),
    status: d.status || '',
    naechsteFolge: d.next_episode_to_air ? d.next_episode_to_air.air_date : '',
    streaming: { land, link: s.link || '', abo: anbieter([...(s.flatrate || []), ...(s.free || []), ...(s.ads || [])]),
                 leihen: anbieter(s.rent), kaufen: anbieter(s.buy) },
    schauspieler: ((d.credits && d.credits.cast) || []).slice(0, 15).map((c: any) => ({
      id: c.id, name: c.name, rolle: c.character || '', bild: c.profile_path || '',
    })),
    regie: (typ === 'serie'
      ? (d.created_by || []).map((c: any) => ({ id: c.id, name: c.name, bild: c.profile_path || '', rolle: 'Idee' }))
      : ((d.credits && d.credits.crew) || []).filter((c: any) => c.job === 'Director')
          .map((c: any) => ({ id: c.id, name: c.name, bild: c.profile_path || '', rolle: 'Regie' }))).slice(0, 4),
    aehnlich: [...((d.recommendations && d.recommendations.results) || []), ...((d.similar && d.similar.results) || [])]
      .filter((r: any, i: number, alle: any[]) => r.poster_path && alle.findIndex((x: any) => x.id === r.id) === i)
      .slice(0, 15).map((r: any) => kurzTitel(r, typ === 'serie' ? 'serie' : 'film')),
  };
}

function kurzTitel(r: any, standardTyp: string) {
  const typ = r.media_type ? (r.media_type === 'tv' ? 'serie' : 'film') : standardTyp;
  return { id: r.id, typ, titel: r.title || r.name, jahr: jahrVon(r), poster: r.poster_path || '', tmdb: r.vote_average || 0 };
}

// ---------- Personen-Seite (Schauspieler, Regie) ----------
async function person(id: number) {
  if (!id) throw new Error('Keine id');
  const d = await tmdb('/person/' + id + '?language=de-DE&append_to_response=combined_credits');
  if (d.success === false) throw new Error('Nicht gefunden');
  let bio = d.biography || '';
  if (!bio) bio = (await tmdb('/person/' + id + '?language=en-US')).biography || '';
  const c = d.combined_credits || {};
  const titel: Record<string, any> = {};
  const hinzu = (r: any, rolle: string) => {
    if (r.media_type !== 'movie' && r.media_type !== 'tv') return;
    if (r.media_type === 'tv' && (r.genre_ids || []).some((g: number) => g === 10767 || g === 10763)) return; // Talkshows/News
    const k = kurzTitel(r, 'film');
    const key = k.typ + ':' + k.id;
    if (!titel[key]) titel[key] = { ...k, rolle: '', beliebt: r.popularity || 0, stimmen: r.vote_count || 0 };
    if (rolle && !titel[key].rolle.includes(rolle)) titel[key].rolle = titel[key].rolle ? titel[key].rolle + ', ' + rolle : rolle;
  };
  (c.cast || []).forEach((r: any) => hinzu(r, r.character || ''));
  (c.crew || []).filter((r: any) => ['Director', 'Screenplay', 'Writer', 'Creator'].includes(r.job))
    .forEach((r: any) => hinzu(r, r.job === 'Director' ? 'Regie' : r.job === 'Creator' ? 'Idee' : 'Drehbuch'));
  const liste = Object.values(titel).filter((t: any) => t.stimmen >= 5);
  const bekannt = [...liste].sort((a: any, b: any) => b.stimmen - a.stimmen).slice(0, 12);
  const alle = liste.sort((a: any, b: any) => (b.jahr === '–' ? '9999' : b.jahr).localeCompare(a.jahr === '–' ? '9999' : a.jahr));
  return {
    id, name: d.name, bild: d.profile_path || '', bio: bio.slice(0, 3000),
    geboren: d.birthday || '', gestorben: d.deathday || '', ort: d.place_of_birth || '',
    bereich: d.known_for_department === 'Directing' ? 'Regie' : d.known_for_department === 'Writing' ? 'Drehbuch' : 'Schauspiel',
    bekannt: bekannt.map(({ beliebt, stimmen, ...t }: any) => t),
    alle: alle.slice(0, 150).map(({ beliebt, stimmen, ...t }: any) => t),
  };
}

// ---------- Start: bekannte Titel, die viele schon gesehen haben ----------
async function startTitel() {
  const [f1, f2, f3, s1] = await Promise.all([1, 2, 3].map((seite) =>
    tmdb('/discover/movie?language=de-DE&sort_by=vote_count.desc&page=' + seite))
    .concat([tmdb('/discover/tv?language=de-DE&sort_by=vote_count.desc&page=1')]));
  const filme = [...(f1.results || []), ...(f2.results || []), ...(f3.results || [])].map((r: any) => kurzTitel(r, 'film'));
  const serien = (s1.results || []).map((r: any) => kurzTitel(r, 'serie'));
  // mischen: 3 Filme, 1 Serie
  const aus: any[] = [];
  while (filme.length || serien.length) {
    aus.push(...filme.splice(0, 3));
    if (serien.length) aus.push(serien.shift());
  }
  return aus.filter((t) => t.poster).slice(0, 48);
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
  await beschreibungErgaenzen(titel);
  return dienste.length ? await mitMeinenDiensten(titel, land, dienste) : titel;
}

// ---------- 🎉 Gemeinsam wischen: Titel nach Stimmung ----------
const STIMMUNGEN: Record<string, { film: string; serie: string }> = {
  lustig: { film: '35', serie: '35' },
  spannend: { film: '53|28|80', serie: '10759|80|9648' },
  romantisch: { film: '10749', serie: '18' },
  mindblow: { film: '878|9648', serie: '10765|9648' },
  gruselig: { film: '27', serie: '9648|10765' },
  familie: { film: '10751|16', serie: '10751|16|10762' },
  drama: { film: '18', serie: '18' },
};
async function rundenStapel(typ: string, stimmung: unknown, seite: number, land: string, dienste: number[]) {
  const art = typ === 'serie' ? 'tv' : 'movie';
  const genres = (Array.isArray(stimmung) ? stimmung : []).slice(0, 2)
    .map((s) => STIMMUNGEN[String(s)]?.[typ as 'film' | 'serie']).filter(Boolean).join('|');
  seite = Math.min(Math.max(seite, 1), 10);
  let pfad = '/discover/' + art + '?sort_by=popularity.desc&include_adult=false&language=de-DE&page=' + seite +
    '&vote_count.gte=' + (dienste.length ? 100 : 250);
  if (genres) pfad += '&with_genres=' + genres;
  if (dienste.length) pfad += '&watch_region=' + land + '&with_watch_providers=' + dienste.join('|') + '&with_watch_monetization_types=flatrate|free|ads';
  const d = await tmdb(pfad);
  const titel = (d.results || []).map((r: any) => ({
    id: r.id, typ, titel: r.title || r.name, jahr: jahrVon(r),
    poster: r.poster_path || '', tmdb: r.vote_average || 0, beschreibung: r.overview || '',
  }));
  await beschreibungErgaenzen(titel);
  return titel;
}

// Fehlt die Beschreibung in meiner Sprache, die englische nehmen (für die Kurzfassung auf der Karte)
async function beschreibungErgaenzen(liste: any[]) {
  if (sprache().startsWith('en')) return;
  const fehlend = liste.filter((t) => !t.beschreibung).slice(0, 20);
  await Promise.all(fehlend.map(async (t) => {
    try {
      const d = await tmdb('/' + (t.typ === 'serie' ? 'tv' : 'movie') + '/' + t.id + '?language=en-US');
      t.beschreibung = d.overview || '';
    } catch (_) { /* egal */ }
  }));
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
  if (!Array.isArray(titel) || !dienste.length) return { verfuegbar: {}, laufzeiten: {} };
  const liste = titel.slice(0, 60).map((t: any) => ({ id: Number(t.id), typ: t.typ === 'serie' ? 'serie' : 'film' }))
    .filter((t: any) => Number.isInteger(t.id) && t.id > 0);
  const verfuegbar: Record<string, any[]> = {}, laufzeiten: Record<string, number> = {};
  // Ein Aufruf pro Titel: Anbieter + Laufzeit (für den Filter „Heute Abend“)
  await Promise.all(liste.map(async (t: any) => {
    const k = t.typ + ':' + t.id;
    try {
      const d = await tmdb('/' + (t.typ === 'serie' ? 'tv' : 'movie') + '/' + t.id + '?append_to_response=watch/providers');
      const s = ((d['watch/providers'] && d['watch/providers'].results) || {})[land] || {};
      const schon = new Set<number>();
      verfuegbar[k] = [...(s.flatrate || []), ...(s.free || []), ...(s.ads || [])]
        .filter((a: any) => dienste.includes(a.provider_id) && !schon.has(a.provider_id) && schon.add(a.provider_id))
        .map((a: any) => ({ id: a.provider_id, name: a.provider_name, logo: a.logo_path }));
      const min = t.typ === 'serie' ? ((d.episode_run_time || [])[0] || (d.last_episode_to_air || {}).runtime || 0) : (d.runtime || 0);
      if (min) laufzeiten[k] = min;
    } catch (_e) { verfuegbar[k] = []; }
  }));
  return { verfuegbar, laufzeiten };
}

// ---------- Empfehlungen ("Für dich") – ohne KI ----------
// Deine neusten 20 Bewertungen → ähnliche Titel von TMDB → Punkte: 5★ +2, 4★ +1, 2★ -1, 1★ -2
async function empfehlungen(db: any, land: string, dienste: number[]) {
  const [{ data: roh, error }, { data: weg }] = await Promise.all([
    db.from('gesehen').select('tmdb_id, typ, titel, sterne, datum'),
    db.from('ausgeblendet').select('tmdb_id, typ'),
  ]);
  if (error) throw error;
  const gesehen = roh.map((f: any) => ({ ...f, sterne: f.sterne == null ? null : Number(f.sterne) }));
  const schon = new Set([...gesehen, ...(weg || [])].map((f: any) => f.typ + ':' + f.tmdb_id));
  // 5★ +2, 4★ +1, 3★ 0, 2★ -1, 1★ -2 (halbe Sterne dazwischen)
  const punkteProStern = (s: number) => s - 3;
  const quellen = gesehen
    .filter((f: any) => f.sterne && f.sterne !== 3)
    .sort((a: any, b: any) => +new Date(b.datum) - +new Date(a.datum))
    .slice(0, 20);
  if (!quellen.some((f: any) => f.sterne >= 4)) return [];

  const antworten = await Promise.all(quellen.map((f: any) =>
    tmdb('/' + (f.typ === 'serie' ? 'tv' : 'movie') + '/' + f.tmdb_id + '/recommendations?language=de-DE').catch(() => ({}))));

  const kandidaten: Record<string, any> = {};
  antworten.forEach((daten: any, i: number) => {
    const quelle = quellen[i];
    const punkte = punkteProStern(quelle.sterne);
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
      const sterne = '★'.repeat(Math.floor(k.beste.sterne)) + (k.beste.sterne % 1 ? '½' : '');
      k.grundTitel = k.beste.titel; k.grundSterne = sterne;   // Text baut die App in ihrer Sprache
      k.grund = 'Weil du „' + k.beste.titel + '“ ' + sterne + ' gegeben hast';
      delete k.beste;
      return k;
    })
    .sort((a: any, b: any) => b.wertung - a.wertung)
    .slice(0, 30);
  await beschreibungErgaenzen(liste);
  if (!dienste.length) return liste;
  // Was in deinen Abos läuft, kommt zuerst
  const mit = await mitMeinenDiensten(liste, land, dienste);
  return [...mit.filter((t) => t.meineDienste.length), ...mit.filter((t) => !t.meineDienste.length)];
}

// ---------- Metadaten für Statistik (Laufzeit in Minuten + Genres) ----------
async function metadaten(titel: any) {
  if (!Array.isArray(titel)) return {};
  const liste = titel.slice(0, 40).map((t: any) => ({ id: Number(t.id), typ: t.typ === 'serie' ? 'serie' : 'film' }))
    .filter((t: any) => Number.isInteger(t.id) && t.id > 0);
  const ergebnis: Record<string, any> = {};
  await Promise.all(liste.map(async (t: any) => {
    try {
      const d = await tmdb('/' + (t.typ === 'serie' ? 'tv' : 'movie') + '/' + t.id + '?language=de-DE');
      if (d.success === false) return;
      const proFolge = (d.episode_run_time && d.episode_run_time[0]) || (d.last_episode_to_air && d.last_episode_to_air.runtime) || 45;
      ergebnis[t.typ + ':' + t.id] = {
        laufzeit: t.typ === 'serie' ? (d.number_of_episodes || 0) * proFolge : (d.runtime || 0),
        genres: (d.genres || []).map((g: any) => g.name).slice(0, 20),
      };
    } catch (_e) { /* einzelne Fehler ignorieren */ }
  }));
  return ergebnis;
}

// ---------- Serien-Stand: wie viele Staffeln sind schon erschienen? ----------
async function serienstand(ids: any) {
  if (!Array.isArray(ids)) return {};
  const heute = new Date().toISOString().slice(0, 10);
  const ergebnis: Record<string, any> = {};
  await Promise.all(ids.slice(0, 60).map(Number).filter((n) => Number.isInteger(n) && n > 0).map(async (id) => {
    try {
      const d = await tmdb('/tv/' + id + '?language=de-DE');
      if (d.success === false) return;
      const erschienen = (d.seasons || []).filter((x: any) => x.season_number > 0 && x.air_date && x.air_date <= heute);
      ergebnis[id] = {
        staffeln: erschienen.length,
        naechsteFolge: d.next_episode_to_air ? d.next_episode_to_air.air_date : '',
        status: d.status || '',
      };
    } catch (_e) { /* egal */ }
  }));
  return ergebnis;
}

// ---------- Soundtrack über Spotify (nur wenn SPOTIFY_CLIENT_ID/SECRET hinterlegt sind) ----------
let spotifyToken = { wert: '', bis: 0 };
async function soundtrack(titel: string, originaltitel: string) {
  const id = Deno.env.get('SPOTIFY_CLIENT_ID'), geheim = Deno.env.get('SPOTIFY_CLIENT_SECRET');
  if (!id || !geheim || !(originaltitel || titel)) return { album: null };
  if (Date.now() > spotifyToken.bis) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(id + ':' + geheim), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    const t = await r.json();
    if (!t.access_token) return { album: null };
    spotifyToken = { wert: t.access_token, bis: Date.now() + (t.expires_in - 60) * 1000 };
  }
  const name = (originaltitel || titel).slice(0, 100);
  const r = await fetch('https://api.spotify.com/v1/search?type=album&limit=10&q=' + encodeURIComponent(name + ' soundtrack'),
    { headers: { Authorization: 'Bearer ' + spotifyToken.wert } });
  const d = await r.json();
  const alben = (d.albums && d.albums.items) || [];
  const klein = name.toLowerCase();
  const passt = (a: any) => a.name.toLowerCase().includes(klein) && /soundtrack|score|music from|original/i.test(a.name);
  const album = alben.find(passt) || alben.find((a: any) => a.name.toLowerCase().includes(klein)) || null;
  return { album: album ? { id: album.id, name: album.name } : null };
}

// 📥 Import (z.B. Letterboxd): Titel + Jahr → TMDB-Film. Höchstens 40 pro Anfrage.
async function abgleich(liste: any) {
  if (!Array.isArray(liste)) return [];
  const eintraege = liste.slice(0, 40).map((x: any) => ({
    name: String(x && x.name || '').slice(0, 200).trim(),
    jahr: /^\d{4}$/.test(String(x && x.jahr || '')) ? String(x.jahr) : '',
  }));
  return await Promise.all(eintraege.map(async (e: any) => {
    if (!e.name) return null;
    try {
      const q = '/search/movie?language=de-DE&include_adult=false&query=' + encodeURIComponent(e.name);
      let d = e.jahr ? await tmdb(q + '&primary_release_year=' + e.jahr) : { results: [] };
      if (!(d.results || []).length && e.jahr) d = await tmdb(q + '&year=' + e.jahr);
      if (!(d.results || []).length) d = await tmdb(q);
      // Bester Treffer: genau gleicher Name zuerst, sonst der bekannteste (nicht «Making of …»)
      const norm = (x: string) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const punkte = (x: any) => (norm(x.title) === norm(e.name) || norm(x.original_title) === norm(e.name) ? 1e7 : 0) + (x.vote_count || 0);
      let r = (d.results || []).slice(0, 10).sort((a: any, b: any) => punkte(b) - punkte(a))[0];
      // Ohne Treffer als Film: vielleicht eine Serie (Letterboxd kennt Miniserien)
      if (!r) {
        const s = await tmdb('/search/tv?language=de-DE&query=' + encodeURIComponent(e.name) + (e.jahr ? '&first_air_date_year=' + e.jahr : ''));
        const sr = (s.results || [])[0];
        return sr ? { id: sr.id, typ: 'serie', titel: sr.name, jahr: jahrVon(sr), poster: sr.poster_path || '' } : null;
      }
      return { id: r.id, typ: 'film', titel: r.title, jahr: jahrVon(r), poster: r.poster_path || '' };
    } catch (_) { return null; }
  }));
}
