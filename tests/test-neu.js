// ✨ Start-Assistent, Personen-Seiten, ähnliche Titel, Sofort-Start
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');
(async () => {
  const b = await chromium.launch();
  try {
    // Neues Konto → Start-Assistent nach den Abos
    const p = await seite(b, 'a', { startFertig: false });
    await p.waitForSelector('#ebene:not(.versteckt) .raster .rasterKachel:not(.skelett)', { timeout: 20000 });
    pruefe((await text(p, '#ebeneInhalt h2')).includes('Was hast du schon gesehen'), 'Start-Assistent erscheint');
    const kacheln = p.locator('#ebeneInhalt .raster .rasterKachel');
    pruefe(await kacheln.count() >= 30, 'Genug bekannte Titel zur Auswahl', await kacheln.count());
    for (let i = 0; i < 5; i++) {
      await kacheln.nth(i).tap(); await p.waitForSelector('#bewertungBlatt.offen');
      await p.locator('#bewertungSterne .stern').nth(4 - (i % 3)).tap(); await p.waitForTimeout(700);
    }
    pruefe((await text(p, '.startLeiste')).includes('5 von 5'), 'Zähler zeigt 5 von 5');
    await p.locator('.startLeiste button').tap(); await p.waitForTimeout(1500);
    pruefe(await p.isHidden('#ebene'), 'Assistent schliesst');
    pruefe((await text(p, '#kategorien .chip.aktiv')).includes('Für dich'), '„Für dich“ ist ausgewählt');
    await p.waitForSelector('.swipeKarte:not(.dahinter):not(.skelett) .kartenTitel', { timeout: 30000 });
    pruefe(await p.isVisible('.swipeKarte:not(.dahinter) .grund'), 'Empfehlung mit Begründung');
    await p.waitForTimeout(1500);
    pruefe(await p.evaluate(async () => (await sb.from('gesehen').select('tmdb_id')).data.length) === 5, '5 Bewertungen gespeichert');

    // Detailseite: Inception über die Suche
    await p.tap('[data-tab="Suche"]'); await p.type('#suchfeld', 'Inception', { delay: 30 });
    await p.waitForSelector('#listeSuche .titel', { timeout: 15000 });
    await p.locator('#listeSuche .karte .titel', { hasText: /^Inception$/ }).first().tap();
    await p.waitForSelector('.besetzung .person', { timeout: 15000 });
    pruefe((await text(p, '.besetzung .person.regie')).includes('Christopher Nolan'), 'Regie wird angezeigt');
    pruefe((await p.$$('.posterReihe .posterKachel')).length >= 5, 'Ähnliche Titel werden angezeigt');

    // Personen-Seite
    await p.locator('.besetzung .person', { hasText: 'Leonardo DiCaprio' }).tap();
    await p.waitForSelector('#ebeneInhalt .personFortschritt', { timeout: 15000 });
    const person = await text(p, '#ebeneInhalt');
    pruefe(person.includes('Leonardo DiCaprio') && /Du hast \d+ von \d+ Titeln gesehen/.test(person), 'Personen-Seite mit „Du hast X von Y gesehen“', person.slice(0, 150));
    pruefe((await p.$$('#ebeneInhalt .raster .personTitel')).length > 20, 'Filmografie wird angezeigt');
    await p.locator('#ebeneInhalt .chip', { hasText: 'Gesehen' }).first().tap(); await p.waitForTimeout(300);
    const nGesehen = (await p.$$('#ebeneInhalt .raster .personTitel')).length;
    pruefe(nGesehen === Number(person.match(/Du hast (\d+) von/)[1]) || (nGesehen === 0), 'Filter „Gesehen“ passt zur Zahl', nGesehen);
    // Titel aus Filmografie öffnen → Detailseite liegt obenauf
    await p.locator('#ebeneInhalt .chip', { hasText: 'Alle' }).tap();
    await p.locator('#ebeneInhalt .raster .rasterKachel').first().tap();
    await p.waitForSelector('#detail .detailInhalt h2', { timeout: 15000 });
    const z = await p.evaluate(() => [getComputedStyle($('detail')).zIndex, getComputedStyle($('ebene')).zIndex]);
    pruefe(Number(z[0]) > Number(z[1]), 'Detailseite liegt über der Personen-Seite', z);
    await p.tap('#zurueckKnopf'); await p.waitForTimeout(400);
    pruefe(await p.isVisible('#ebene .personKopf'), 'Zurück führt zur Personen-Seite');
    await p.tap('#ebeneZurueck'); await p.waitForTimeout(400);

    // Sofort-Start: Listen kommen aus dem Speicher, bevor die Datenbank antwortet
    await p.route('**/rest/v1/gesehen**', async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); r.continue(); });
    await p.reload(); await p.waitForTimeout(1500);
    pruefe(await p.evaluate(() => gesehen.length) === 5, 'Sofort-Start zeigt Daten ohne Warten');
    await p.unroute('**/rest/v1/gesehen**');
    pruefe(!p.fehler.length, 'Keine JS-Fehler', p.fehler);
  } catch (e) { pruefe(false, 'Test abgebrochen: ' + e.message.split('\n')[0]); } finally { await b.close(); fertig(); }
})();
