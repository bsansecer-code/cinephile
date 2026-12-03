// 📥 Letterboxd-Import (ZIP) + 📴 Offline-Hinweis
const path = require('path');
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a');
    // Schon vorhanden: Inception mit 2 ★ – darf nicht überschrieben werden
    await A.evaluate(() => sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '', sterne: 2 }));

    await A.tap('#kontoKnopf'); await A.waitForTimeout(500);
    const [wahl] = await Promise.all([A.waitForEvent('filechooser'), A.tap('#importKnopf')]);
    await wahl.setFiles(path.join(__dirname, 'daten', 'letterboxd-test.zip'));
    await A.waitForSelector('#ebeneInhalt h2:has-text("Import fertig")', { timeout: 60000 });
    const bericht = await text(A, '#ebeneInhalt');
    pruefe(bericht.includes('2 gesehene Titel und 1 auf der Merkliste'), 'Import-Bericht stimmt', bericht.slice(0, 200));
    pruefe(bericht.includes('Xqzzv'), 'Nicht gefundene Titel werden genannt');

    const { g, m } = await A.evaluate(async () => ({
      g: (await sb.from('gesehen').select('*').eq('user_id', ichId)).data,
      m: (await sb.from('merkliste').select('*').eq('user_id', ichId)).data,
    }));
    const titel = (id) => g.find((z) => z.tmdb_id === id) || {};
    pruefe(Number(titel(27205).sterne) === 2, 'Vorhandene Bewertung bleibt (Inception 2 ★)');
    pruefe(Number(titel(146).sterne) === 4, 'Komma im Titel: Tiger & Dragon mit 4 ★', titel(146));
    pruefe(Number(titel(496243).sterne) === 5 && titel(496243).gesehen_am === '2024-02-28', 'Parasite: 5 ★ + Datum aus Review', titel(496243));
    pruefe((titel(496243).notiz || '').includes('"Zitat"') && (titel(496243).notiz || '').includes('\n'), 'Review mit Zeilenumbruch + Anführungszeichen');
    pruefe(g.length === 3, 'Gelöschte Letterboxd-Einträge werden ignoriert', g.map((z) => z.titel));
    pruefe(m.length === 1 && m[0].tmdb_id === 693134, 'Merkliste: Dune Part Two (Inception nicht, schon gesehen)', m.map((z) => z.titel));

    // Offline
    await A.tap('#ebeneZurueck'); await A.tap('[data-tab="Suche"]'); await A.waitForTimeout(500);
    await A.context().setOffline(true); await A.waitForTimeout(500);
    pruefe(await A.isVisible('#offlineBalken'), 'Offline-Balken erscheint');
    const fehler = await A.evaluate(async () => { try { await server({ aktion: 'details', id: 1, typ: 'film' }); return ''; } catch (e) { return e.message; } });
    pruefe(fehler.includes('Keine Internetverbindung'), 'Verständliche Offline-Meldung', fehler);
    await A.context().setOffline(false); await A.waitForTimeout(500);
    pruefe(!(await A.isVisible('#offlineBalken')), 'Balken verschwindet wieder');

    pruefe(A.fehler.length === 0, 'Keine JS-Fehler', A.fehler);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
