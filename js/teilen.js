// 📤 Sofaclub – Freunde einladen, Bewertungen als Bild teilen, Jahresrückblick

// ================= 📨 Einladung =================
const APP_ADRESSE = location.origin + location.pathname.replace(/index\.html$/, '');
const einladungsLink = (name) => APP_ADRESSE + '?einladung=' + encodeURIComponent(name);

async function teilenOderKopieren(daten) {
  if (navigator.share) {
    try { await navigator.share(daten); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText((daten.text ? daten.text + ' ' : '') + (daten.url || '')); toast(t('🔗 Link kopiert – füge ihn in WhatsApp & Co. ein')); }
  catch (e) { prompt(t('Kopiere diesen Link:'), daten.url); }
}

async function freundeEinladen() {
  if (!ich && !(await benutzernameWaehlen())) return;
  await teilenOderKopieren({
    title: 'Sofaclub',
    text: t('Komm zu Sofaclub und folge mir: @{name} 🍿🛋️', { name: ich.name }),
    url: einladungsLink(ich.name),
  });
}

// Link mit ?einladung=name: merken, bis man angemeldet ist
(function einladungMerken() {
  const name = (new URLSearchParams(location.search).get('einladung') || '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return;
  try { localStorage.setItem('einladung', name); } catch (e) { /* privat */ }
  history.replaceState(null, '', location.pathname);
  const box = $('anmelden');
  if (box) {
    const hinweis = element('div', 'grossKarte einladungHinweis', t('👋 @{name} hat dich zu Sofaclub eingeladen!', { name }));
    box.prepend(hinweis);
  }
})();

// Nach der Anmeldung: der einladenden Person automatisch folgen
async function einladungAnnehmen() {
  let name = null;
  try { name = localStorage.getItem('einladung'); localStorage.removeItem('einladung'); } catch (e) { return; }
  if (!name || !ichId || (ich && ich.name === name)) return;
  try {
    const [p] = await pruefen(sb.from('nutzer').select('user_id, name').eq('name', name));
    if (!p) return;
    const schon = await pruefen(sb.from('folgt').select('gefolgt').eq('follower', ichId).eq('gefolgt', p.user_id));
    if (!schon.length) await pruefen(sb.from('folgt').insert({ gefolgt: p.user_id }));
    toast(t('👋 Du folgst jetzt @{name}', { name: p.name }));
    if (!$('bereichFreunde').classList.contains('versteckt')) freundeAnzeigen();
  } catch (e) { /* egal */ }
}

// ================= 🖼️ Bilder zum Teilen (Instagram-Story-Format 1080×1920) =================
function bildLaden(src, fremd) {
  return new Promise((ok) => {
    const img = new Image();
    if (fremd) img.crossOrigin = 'anonymous';
    img.onload = () => ok(img); img.onerror = () => ok(null);
    img.src = src;
  });
}
// Eigene Adresse fürs Poster, damit kein alter Zwischenspeicher ohne Freigabe (CORS) benutzt wird
const posterFuerBild = (pfad, groesse) => bildLaden('https://image.tmdb.org/t/p/' + (groesse || 'w780') + pfad + '?teilen=1', true);

function zeilenUmbruch(ctx, text, breite, maxZeilen) {
  const woerter = String(text || '').split(/\s+/); const zeilen = []; let zeile = '';
  for (const w of woerter) {
    const neu = zeile ? zeile + ' ' + w : w;
    if (ctx.measureText(neu).width > breite && zeile) { zeilen.push(zeile); zeile = w; } else zeile = neu;
    if (zeilen.length === maxZeilen) break;
  }
  if (zeilen.length < maxZeilen && zeile) zeilen.push(zeile);
  if (zeilen.length === maxZeilen && zeilen.join(' ').length < String(text).trim().length) {
    let letzte = zeilen[maxZeilen - 1];
    while (ctx.measureText(letzte + ' …').width > breite && letzte.includes(' ')) letzte = letzte.slice(0, letzte.lastIndexOf(' '));
    zeilen[maxZeilen - 1] = letzte + ' …';
  }
  return zeilen;
}
function rundesRechteck(ctx, x, y, b, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + b, y, x + b, y + h, r); ctx.arcTo(x + b, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + b, y, r); ctx.closePath();
}
const SCHRIFT = '-apple-system, "Segoe UI", system-ui, sans-serif';

async function leinwand() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const ctx = c.getContext('2d');
  const v = ctx.createLinearGradient(0, 0, 1080, 1920);
  v.addColorStop(0, '#1A0B0E'); v.addColorStop(0.55, '#121216'); v.addColorStop(1, '#0B0B0F');
  ctx.fillStyle = v; ctx.fillRect(0, 0, 1080, 1920);
  return { c, ctx };
}
async function fusszeile(ctx) {
  const logo = await bildLaden('icon.png');
  ctx.textAlign = 'left';
  if (logo) { ctx.save(); rundesRechteck(ctx, 330, 1752, 84, 84, 20); ctx.clip(); ctx.drawImage(logo, 330, 1752, 84, 84); ctx.restore(); }
  ctx.fillStyle = '#FF3B3B'; ctx.font = '800 64px ' + SCHRIFT; ctx.fillText('Sofaclub', 436, 1816);
}
function sterneText(s) { return s ? '★'.repeat(Math.floor(s)) + (s % 1 ? '½' : '') : ''; }

async function bewertungsBild(film) {
  const { c, ctx } = await leinwand();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA'; ctx.font = '600 40px ' + SCHRIFT;
  ctx.fillText(ich ? '@' + ich.name : 'Sofaclub', 540, 150);
  const poster = film.poster ? await posterFuerBild(film.poster) : null;
  const pb = 560, ph = 840, px = 260, py = 210;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20;
  rundesRechteck(ctx, px, py, pb, ph, 28); ctx.fillStyle = '#26262E'; ctx.fill(); ctx.restore();
  if (poster) { ctx.save(); rundesRechteck(ctx, px, py, pb, ph, 28); ctx.clip(); ctx.drawImage(poster, px, py, pb, ph); ctx.restore(); }
  else { ctx.font = '200px ' + SCHRIFT; ctx.fillText(film.typ === 'serie' ? '📺' : '🎬', 540, py + ph / 2 + 70); }
  let y = py + ph + 110;
  ctx.fillStyle = '#FFFFFF'; ctx.font = '800 68px ' + SCHRIFT;
  zeilenUmbruch(ctx, film.titel, 940, 2).forEach((z) => { ctx.fillText(z, 540, y); y += 80; });
  ctx.fillStyle = '#A1A1AA'; ctx.font = '500 40px ' + SCHRIFT;
  ctx.fillText(film.jahr || '', 540, y); y += 110;
  if (film.sterne) { ctx.fillStyle = '#FFC83D'; ctx.font = '96px ' + SCHRIFT; ctx.fillText(sterneText(film.sterne), 540, y); y += 70; }
  else { ctx.fillStyle = '#4CD964'; ctx.font = '700 52px ' + SCHRIFT; ctx.fillText(t('✓ Gesehen'), 540, y); y += 70; }
  if (film.notiz && !film.spoiler) {
    ctx.fillStyle = '#E4E4E7'; ctx.font = 'italic 42px ' + SCHRIFT;
    y += 20;
    zeilenUmbruch(ctx, '„' + film.notiz.replace(/\s+/g, ' ') + '“', 900, 3).forEach((z) => { ctx.fillText(z, 540, y); y += 56; });
  }
  await fusszeile(ctx);
  return c;
}

async function jahresBild(jahr, liste) {
  const { c, ctx } = await leinwand();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF3B3B'; ctx.font = '800 56px ' + SCHRIFT; ctx.fillText(t('Mein Sofaclub-Jahr'), 540, 170);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '900 190px ' + SCHRIFT; ctx.fillText(String(jahr), 540, 360);
  if (ich) { ctx.fillStyle = '#A1A1AA'; ctx.font = '600 40px ' + SCHRIFT; ctx.fillText('@' + ich.name, 540, 430); }
  const filme = liste.filter((f) => f.typ === 'film').length;
  const serien = liste.length - filme;
  const stunden = Math.round(liste.reduce((s, f) => s + (f.laufzeit || 0), 0) / 60);
  const genres = {};
  liste.forEach((f) => (f.genres || []).forEach((g) => { genres[g] = (genres[g] || 0) + 1; }));
  const topGenre = Object.entries(genres).sort((a, b) => b[1] - a[1])[0];
  const zahlen = [[filme, t('Filme')], [serien, t('Serien')], [stunden ? stunden + ' h' : '–', t('geschaut')]];
  zahlen.forEach(([z, text], i) => {
    const x = 200 + i * 340;
    ctx.fillStyle = '#FFFFFF'; ctx.font = '800 96px ' + SCHRIFT; ctx.fillText(String(z), x, 590);
    ctx.fillStyle = '#A1A1AA'; ctx.font = '500 38px ' + SCHRIFT; ctx.fillText(text, x, 645);
  });
  if (topGenre) { ctx.fillStyle = '#E4E4E7'; ctx.font = '600 44px ' + SCHRIFT; ctx.fillText(t('Lieblingsgenre: {g}', { g: topGenre[0] }), 540, 750); }
  ctx.fillStyle = '#FFC83D'; ctx.font = '700 46px ' + SCHRIFT; ctx.fillText(t('⭐ Meine Highlights'), 540, 860);
  const beste = [...liste].filter((f) => f.poster).sort((a, b) => (b.sterne || 0) - (a.sterne || 0)).slice(0, 6);
  const poster = await Promise.all(beste.map((f) => posterFuerBild(f.poster, 'w342')));
  const b = 280, h = 420;
  beste.forEach((f, i) => {
    const x = 90 + (i % 3) * (b + 40), y = 910 + Math.floor(i / 3) * (h + 30);
    ctx.save(); rundesRechteck(ctx, x, y, b, h, 20); ctx.fillStyle = '#26262E'; ctx.fill(); ctx.clip();
    if (poster[i]) ctx.drawImage(poster[i], x, y, b, h);
    ctx.restore();
    if (f.sterne) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; rundesRechteck(ctx, x + 12, y + h - 62, b - 24, 50, 14); ctx.fill();
      ctx.fillStyle = '#FFC83D'; ctx.font = '34px ' + SCHRIFT; ctx.fillText(sterneText(f.sterne), x + b / 2, y + h - 25);
    }
  });
  await fusszeile(ctx);
  return c;
}

// Vorschau zeigen + Teilen-Knopf (Teilen braucht einen Tipp, darum erst die Vorschau)
async function bildTeilen(erzeugen, dateiname, text) {
  const inhalt = ebeneOeffnen();
  inhalt.append(element('div', 'meldung', t('⏳ Bild wird erstellt …')));
  let datei;
  try {
    const c = await erzeugen();
    const blob = await new Promise((ok, nein) => { try { c.toBlob((b) => (b ? ok(b) : nein(new Error('leer'))), 'image/png'); } catch (e) { nein(e); } });
    datei = new File([blob], dateiname, { type: 'image/png' });
    inhalt.innerHTML = '';
    const bild = element('img', 'teilenVorschau'); bild.src = URL.createObjectURL(blob); bild.alt = '';
    inhalt.append(bild);
  } catch (e) {
    inhalt.innerHTML = '';
    inhalt.append(element('div', 'meldung fehler', '❌ ' + t('Bild konnte nicht erstellt werden.')));
    return;
  }
  inhalt.append(knopf(t('📤 Teilen'), 'grosserKnopf', async () => {
    if (navigator.canShare && navigator.canShare({ files: [datei] })) {
      try { await navigator.share({ files: [datei], text }); } catch (e) { /* abgebrochen */ }
      return;
    }
    const link = element('a', ''); link.href = URL.createObjectURL(datei); link.download = dateiname;
    document.body.append(link); link.click(); link.remove();
    toast(t('⬇️ Bild gespeichert'));
  }));
  inhalt.append(element('div', 'klein', t('Tipp: In Instagram als Story posten oder in WhatsApp schicken.')));
}

function bewertungTeilen(film) {
  const name = (film.titel || 'film').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40);
  bildTeilen(() => bewertungsBild(film), 'sofaclub-' + name + '.png',
    t('Meine Bewertung auf Sofaclub 🍿') + ' ' + (ich ? einladungsLink(ich.name) : APP_ADRESSE));
}

function jahrTeilen() {
  const { jahr, diesesJahr: liste } = statistikDaten();
  bildTeilen(() => jahresBild(jahr, liste), 'sofaclub-' + jahr + '.png',
    t('Mein Sofaclub-Jahr {jahr} 🍿', { jahr }) + ' ' + (ich ? einladungsLink(ich.name) : APP_ADRESSE));
}
