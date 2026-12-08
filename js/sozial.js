// 👥 Sofaclub – Detailseite sozial: Freunde zu diesem Titel, Sofaclub-Schnitt, Titel per Link teilen

// ================= Freunde zu diesem Titel =================
async function freundeZumTitel(ziel, d) {
  try {
    const id = await meineId();
    if (!id) return;
    const folge = await pruefen(sb.from('folgt').select('gefolgt').eq('follower', id));
    if (!folge.length) return;
    const zeilen = await pruefen(sb.from('gesehen').select('*').eq('typ', d.typ).eq('tmdb_id', d.id)
      .in('user_id', folge.map((f) => f.gefolgt)).order('datum', { ascending: false }).limit(50));
    if (!zeilen.length || offenerFilm === null) return;
    const [namen, info] = await Promise.all([namenLaden(zeilen.map((z) => z.user_id)), reaktionenLaden(zeilen).catch(() => ({}))]);
    const mitSternen = zeilen.filter((z) => z.sterne);
    const kopf = element('div', 'abschnitt', t('👥 Deine Freunde ({n})', { n: zeilen.length }));
    ziel.append(kopf);
    if (mitSternen.length) {
      const schnitt = mitSternen.reduce((s, z) => s + Number(z.sterne), 0) / mitSternen.length;
      ziel.append(element('div', 'klein', t('⌀ {s} ★ bei deinen Freunden', { s: schnitt.toFixed(1) })));
    }
    zeilen.forEach((z) => {
      const zeile = element('div', 'freundBewertung');
      const oben = element('div', 'oben');
      const name = element('button', 'link', '@' + (namen[z.user_id] || '?'));
      name.addEventListener('click', () => personOeffnen(z.user_id));
      oben.append(name, element('span', 'sterne', z.sterne ? sterneAnzeige(Number(z.sterne), true) : t('✓ Gesehen')));
      if (z.nochmal && z.nochmal.length) oben.append(element('span', 'klein', '🔁 ' + (z.nochmal.length + 1) + '×'));
      zeile.append(oben);
      if (z.notiz) {
        const r = element('div', z.spoiler ? 'review spoiler' : 'review', z.notiz);
        if (z.spoiler) r.addEventListener('click', () => r.classList.remove('spoiler'));
        zeile.append(r);
      }
      zeile.append(reaktionsLeiste(z, info[reaktionsSchluessel(z.user_id, z.typ, z.tmdb_id)]));
      ziel.append(zeile);
    });
  } catch (e) { /* offline – egal */ }
}

// ================= ⭐ Sofaclub-Schnitt (anonym, ab 3 Bewertungen) =================
async function sofaclubSchnitt(ziel, d) {
  try {
    const { data } = await sb.rpc('titel_schnitt', { p_typ: d.typ, p_id: d.id });
    if (!data || !data.length) return;
    ziel.append(element('div', 'badge sofaclubSchnitt', t('Sofaclub ⌀ {s} ★ ({n})', { s: Number(data[0].schnitt).toFixed(1), n: data[0].anzahl })));
  } catch (e) { /* egal */ }
}

// ================= 🔗 Titel per Link teilen =================
const titelLink = (film) => APP_ADRESSE + '?titel=' + film.typ + '-' + film.id + (ich ? '&einladung=' + encodeURIComponent(ich.name) : '');
function titelTeilen(film) {
  teilenOderKopieren({ title: film.titel, text: t('🎬 {titel} – schau es dir auf Sofaclub an:', { titel: film.titel }), url: titelLink(film) });
}

// Link ?titel=film-27205 merken und nach dem Start öffnen
(function titelLinkMerken() {
  const roh = new URLSearchParams(location.search).get('titel') || '';
  const m = roh.match(/^(film|serie)-(\d{1,9})$/);
  if (!m) return;
  try { localStorage.setItem('titelLink', roh); } catch (e) { /* privat */ }
  const rest = new URLSearchParams(location.search);
  rest.delete('titel');
  history.replaceState(null, '', location.pathname + (rest.toString() ? '?' + rest : ''));
})();
function geteiltenTitelOeffnen() {
  let roh = null;
  try { roh = localStorage.getItem('titelLink'); localStorage.removeItem('titelLink'); } catch (e) { return; }
  const m = (roh || '').match(/^(film|serie)-(\d{1,9})$/);
  if (m) detailsOeffnen({ id: Number(m[2]), typ: m[1], titel: '', jahr: '', poster: '' });
}

// Auf der Detailseite: Teilen + Zu Club, Freunde, Schnitt
function detailsSozial(inhalt, d, kurz, reihe) {
  reihe.append(knopf(t('🎬 Zu Club'), 'merken', () => zuClubHinzufuegen(kurz)),
    knopf(t('🔗 Teilen'), 'merken', () => titelTeilen(kurz)));
  const badges = inhalt.querySelector('.bewertungen');
  if (badges) sofaclubSchnitt(badges, d);
  const freunde = element('div', 'freundeZumTitel');
  inhalt.append(freunde);
  freundeZumTitel(freunde, d);
}
