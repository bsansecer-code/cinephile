// 🔍 Suche mit Filter: Alle · Filme · Serien · Personen
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a');
    await A.tap('[data-tab="Suche"]');
    pruefe((await A.getAttribute('#suchfeld', 'placeholder')).includes('Person'), 'Platzhalter nennt Personen');
    await A.type('#suchfeld', 'Brad Pitt', { delay: 30 });
    await A.waitForSelector('#listeSuche .personZeile', { timeout: 20000 });
    pruefe((await text(A, '#listeSuche .personZeile >> nth=0')).includes('Brad Pitt'), 'Alle: Person steht oben');
    pruefe((await text(A, '#listeSuche')).includes('Schauspiel'), 'Bereich wird angezeigt (Schauspiel)');

    await A.tap('#filterSuche [data-filter="person"]');
    pruefe(await A.locator('#listeSuche .personZeile').count() >= 1 && await A.locator('#listeSuche .karte').count() === 0, 'Filter Personen: nur Personen');
    await A.tap('#filterSuche [data-filter="film"]');
    pruefe(await A.locator('#listeSuche .personZeile').count() === 0, 'Filter Filme: keine Personen');

    // Person antippen → Personen-Seite
    await A.tap('#filterSuche [data-filter="person"]');
    await A.locator('#listeSuche .personZeile').first().tap();
    await A.waitForSelector('#ebene .personKopf', { timeout: 20000 });
    pruefe((await text(A, '#ebene .personKopf')).includes('Brad Pitt'), 'Personen-Seite öffnet sich');
    await A.tap('#ebeneZurueck'); await A.waitForTimeout(500);

    // Titelsuche bleibt wie gewohnt
    await A.tap('#filterSuche [data-filter="alle"]');
    await A.fill('#suchfeld', ''); await A.type('#suchfeld', 'Inception', { delay: 30 });
    await A.waitForFunction(() => (document.querySelector('#listeSuche .karte') || {}).textContent?.includes('Inception'), null, { timeout: 20000 });
    pruefe((await text(A, '#listeSuche .karte >> nth=0')).includes('Inception'), 'Titelsuche: Inception zuerst');
    pruefe(A.fehler.length === 0, 'Keine JS-Fehler', A.fehler);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
