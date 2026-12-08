// 🛡️ Sofaclub – Blockieren & Melden
// Blockieren wirkt in der Datenbank: Ihr seht euch gegenseitig nicht mehr, Folgen und Kommentare sind gesperrt.

async function istBlockiert(userId) {
  const zeilen = await pruefen(sb.from('blockiert').select('blockiert').eq('blocker', ichId).eq('blockiert', userId));
  return zeilen.length > 0;
}

async function blockieren(userId, name) {
  if (!confirm(t('@{name} blockieren?\n\nIhr seht eure Bewertungen, Listen und Kommentare gegenseitig nicht mehr, und ihr folgt euch nicht mehr. @{name} wird nicht benachrichtigt.', { name }))) return false;
  try {
    await pruefen(sb.rpc('blockieren', { p_user: userId }));
    toast(t('🚫 @{name} ist blockiert', { name }));
    return true;
  } catch (f) { toast('❌ ' + f.message); return false; }
}

async function entsperren(userId, name) {
  try {
    await pruefen(sb.from('blockiert').delete().match({ blocker: ichId, blockiert: userId }));
    toast(t('✅ Blockierung von @{name} aufgehoben', { name }));
    return true;
  } catch (f) { toast('❌ ' + f.message); return false; }
}

// kommentar: { id, text } – optional, sonst wird das Profil gemeldet
async function melden(userId, name, kommentar) {
  const grund = (await eingabe({
    titel: t('⚑ Melden'),
    text: kommentar ? t('Warum meldest du diesen Kommentar? (z. B. Beleidigung, Spam, Spoiler)')
      : t('Warum meldest du @{name}? (z. B. Beleidigung, Spam, unpassender Name)', { name }),
    ok: t('⚑ Melden'), max: 500, mehrzeilig: true,
  })) || '';
  if (!grund) return;
  try {
    await pruefen(sb.from('meldungen').insert({
      gemeldet: userId, grund: grund.slice(0, 500),
      kommentar_id: kommentar ? kommentar.id : null, kommentar_text: kommentar ? kommentar.text : null,
    }));
    toast(t('⚑ Danke! Wir schauen uns das an.'));
  } catch (f) { toast('❌ ' + (/row-level security/i.test(f.message) ? t('Zu viele Meldungen heute. Versuch es morgen wieder.') : f.message)); }
}

// Kleine Knopf-Reihe auf fremden Profilen
function schutzKnoepfe(userId, name, nachBlockieren) {
  const reihe = element('div', 'schutzReihe');
  const block = element('button', 'link', t('🚫 Blockieren'));
  block.addEventListener('click', async () => { if (await blockieren(userId, name)) nachBlockieren(); });
  const meld = element('button', 'link', t('⚑ Melden'));
  meld.addEventListener('click', () => melden(userId, name));
  reihe.append(block, meld);
  return reihe;
}

// Profil einer Person, die ich blockiert habe
function blockiertAnzeigen(inhalt, userId, name) {
  inhalt.append(element('div', 'meldung', t('🚫 Du hast diese Person blockiert.')));
  inhalt.append(knopf(t('Blockierung aufheben'), 'nebenKnopf', async () => {
    if (await entsperren(userId, name)) personOeffnen(userId);
  }));
}

// In den Einstellungen: Liste der Blockierten
async function blockiertListeZeichnen(ziel) {
  const box = element('div', '');
  ziel.append(box);
  try {
    const zeilen = await pruefen(sb.from('blockiert').select('blockiert, seit').eq('blocker', ichId).order('seit', { ascending: false }));
    if (!zeilen.length) return;
    const namen = await namenLaden(zeilen.map((z) => z.blockiert));
    box.append(element('div', 'klein', t('🚫 Blockiert ({n})', { n: zeilen.length })));
    zeilen.forEach((z) => {
      const name = namen[z.blockiert] || '?';
      const zeile = element('div', 'zeileMitte');
      zeile.append(element('span', 'klein', '@' + name + ' · ' + new Date(z.seit).toLocaleDateString(LOCALE)));
      zeile.append(knopf(t('Aufheben'), 'nebenKnopf', async () => { if (await entsperren(z.blockiert, name)) { box.remove(); blockiertListeZeichnen(ziel); } }));
      box.append(zeile);
    });
  } catch (e) { /* egal */ }
}
