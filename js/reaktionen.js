// ❤️ 💬 Sofaclub – Likes & Kommentare zu Bewertungen und Reviews
// Ein "Eintrag" ist eine Zeile aus «gesehen»: { user_id, typ, tmdb_id }

const reaktionsSchluessel = (u, typ, id) => u + ':' + typ + ':' + id;

// Likes + Kommentar-Anzahl für viele Einträge auf einmal laden
async function reaktionenLaden(eintraege) {
  const info = {};
  eintraege.forEach((z) => { info[reaktionsSchluessel(z.user_id, z.typ, z.tmdb_id)] = { likes: 0, ichLike: false, kommentare: 0 }; });
  if (!eintraege.length) return info;
  const leute = [...new Set(eintraege.map((z) => z.user_id))];
  const ids = [...new Set(eintraege.map((z) => z.tmdb_id))];
  const [likes, kommentare] = await Promise.all([
    pruefen(sb.from('likes').select('user_id, ziel_user, typ, tmdb_id').in('ziel_user', leute).in('tmdb_id', ids)),
    pruefen(sb.from('kommentare').select('ziel_user, typ, tmdb_id').in('ziel_user', leute).in('tmdb_id', ids)),
  ]);
  likes.forEach((l) => {
    const i = info[reaktionsSchluessel(l.ziel_user, l.typ, l.tmdb_id)];
    if (i) { i.likes++; if (l.user_id === ichId) i.ichLike = true; }
  });
  kommentare.forEach((k) => { const i = info[reaktionsSchluessel(k.ziel_user, k.typ, k.tmdb_id)]; if (i) i.kommentare++; });
  return info;
}

function brauchtNamen() {
  if (ich) return false;
  toast(t('Wähle zuerst einen Benutzernamen (⚙️ Einstellungen).'));
  return true;
}

// ♡ 3   💬 2  – unter einem Eintrag; Kommentare klappen darunter auf
function reaktionsLeiste(z, info) {
  info = info || { likes: 0, ichLike: false, kommentare: 0 };
  const box = element('div', 'reaktionen');
  const leiste = element('div', 'reaktionsLeiste');
  const herz = element('button', 'reaktion' + (info.ichLike ? ' aktiv' : ''));
  const sprechblase = element('button', 'reaktion');
  const zeichnen = () => {
    herz.textContent = (info.ichLike ? '❤️ ' : '♡ ') + (info.likes || '');
    herz.setAttribute('aria-label', t('Gefällt mir'));
    herz.classList.toggle('aktiv', info.ichLike);
    sprechblase.textContent = '💬 ' + (info.kommentare || '');
    sprechblase.setAttribute('aria-label', t('Kommentare'));
  };
  zeichnen();
  const eigener = z.user_id === ichId;
  herz.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (eigener) return toast(t('{n} Personen gefällt das', { n: info.likes }));
    if (brauchtNamen()) return;
    const vorher = info.ichLike;
    info.ichLike = !vorher; info.likes += vorher ? -1 : 1; zeichnen();
    try {
      if (vorher) await pruefen(sb.from('likes').delete().match({ user_id: ichId, ziel_user: z.user_id, typ: z.typ, tmdb_id: z.tmdb_id }));
      else await pruefen(sb.from('likes').insert({ ziel_user: z.user_id, typ: z.typ, tmdb_id: z.tmdb_id }));
    } catch (f) {
      info.ichLike = vorher; info.likes += vorher ? 1 : -1; zeichnen();
      toast('❌ ' + f.message);
    }
  });
  const bereich = element('div', 'kommentare versteckt');
  sprechblase.addEventListener('click', (e) => {
    e.stopPropagation();
    bereich.classList.toggle('versteckt');
    if (!bereich.classList.contains('versteckt')) kommentareZeichnen(bereich, z, (n) => { info.kommentare = n; zeichnen(); });
  });
  bereich.addEventListener('click', (e) => e.stopPropagation());
  leiste.append(herz, sprechblase);
  box.append(leiste, bereich);
  return box;
}

async function kommentareZeichnen(bereich, z, anzahlNeu) {
  bereich.innerHTML = '';
  bereich.append(element('div', 'klein', t('⏳ Lade …')));
  try {
    const liste = await pruefen(sb.from('kommentare').select('*').match({ ziel_user: z.user_id, typ: z.typ, tmdb_id: z.tmdb_id })
      .order('erstellt', { ascending: true }).limit(200));
    const namen = await namenLaden([...new Set(liste.map((k) => k.user_id))]);
    bereich.innerHTML = '';
    anzahlNeu(liste.length);
    if (!liste.length) bereich.append(element('div', 'klein', t('Noch keine Kommentare.')));
    liste.forEach((k) => {
      const zeile = element('div', 'kommentar');
      const kopf = element('div', 'klein');
      kopf.append(element('b', '', '@' + (namen[k.user_id] || '?')), document.createTextNode(' · ' + new Date(k.erstellt).toLocaleDateString(LOCALE)));
      if (k.user_id === ichId || z.user_id === ichId) {
        const weg = element('button', 'kommentarWeg', '✕');
        weg.setAttribute('aria-label', t('Kommentar löschen'));
        weg.addEventListener('click', async () => {
          if (!confirm(t('Kommentar löschen?'))) return;
          try { await pruefen(sb.from('kommentare').delete().eq('id', k.id)); kommentareZeichnen(bereich, z, anzahlNeu); }
          catch (f) { toast('❌ ' + f.message); }
        });
        kopf.append(weg);
      }
      if (k.user_id !== ichId) {
        const flagge = element('button', 'kommentarWeg', '⚑');
        flagge.setAttribute('aria-label', t('Kommentar melden'));
        flagge.addEventListener('click', () => melden(k.user_id, namen[k.user_id] || '?', { id: k.id, text: k.text }));
        kopf.append(flagge);
      }
      zeile.append(kopf, element('div', 'kommentarText', k.text));
      bereich.append(zeile);
    });
    const form = element('div', 'kommentarNeu');
    const feld = element('input', '');
    feld.placeholder = t('Kommentar schreiben …');
    feld.maxLength = 1000;
    const senden = element('button', 'grosserKnopf', t('Senden'));
    const schicken = async () => {
      const text = feld.value.trim();
      if (!text || brauchtNamen()) return;
      senden.disabled = true;
      try {
        await pruefen(sb.from('kommentare').insert({ ziel_user: z.user_id, typ: z.typ, tmdb_id: z.tmdb_id, text }));
        kommentareZeichnen(bereich, z, anzahlNeu);
      } catch (f) { toast('❌ ' + f.message); senden.disabled = false; }
    };
    senden.addEventListener('click', schicken);
    feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') schicken(); });
    form.append(feld, senden);
    bereich.append(form);
  } catch (f) { bereich.innerHTML = ''; bereich.append(element('div', 'meldung fehler', '❌ ' + f.message)); }
}

// Eigene Bewertung auf der Detailseite: wer hat geliked / kommentiert?
function eigeneReaktionen(eintrag) {
  const z = { user_id: ichId, typ: eintrag.typ, tmdb_id: eintrag.id };
  const box = element('div', '');
  if (!ichId) return box;
  reaktionenLaden([z]).then((info) => {
    const i = info[reaktionsSchluessel(z.user_id, z.typ, z.tmdb_id)];
    if (i.likes || i.kommentare) box.append(reaktionsLeiste(z, i));
  }).catch(() => {});
  return box;
}
