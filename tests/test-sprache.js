// 🗣️ Sprachen: English/Türkçe per Auswahl oder automatisch nach Land
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');
(async () => {
  const b = await chromium.launch();
  try {
    const p = await seite(b, 'a');
    pruefe((await text(p, '[data-tab="Entdecken"]')) === 'Entdecken', 'Standard (Land CH) ist Deutsch');

    // English selbst wählen
    await p.tap('#kontoKnopf'); await p.waitForTimeout(500);
    await Promise.all([p.waitForNavigation(), p.selectOption('#sprache', 'en')]);
    await p.waitForSelector('#app:not(.versteckt), .tab', { timeout: 20000 }); await p.waitForTimeout(1500);
    pruefe((await text(p, '[data-tab="Entdecken"]')) === 'Discover', 'Tabs auf Englisch', await text(p, '[data-tab="Entdecken"]'));
    pruefe(await p.evaluate(() => document.documentElement.lang) === 'en', '<html lang="en">');
    await p.tap('[data-tab="Suche"]');
    pruefe((await p.getAttribute('#suchfeld', 'placeholder')).startsWith('Search'), 'Platzhalter übersetzt');
    await p.type('#suchfeld', 'Inception', { delay: 30 });
    await p.waitForSelector('#listeSuche .titel', { timeout: 15000 });
    await p.locator('#listeSuche .karte .titel', { hasText: /^Inception$/ }).first().tap();
    await p.waitForSelector('.besetzung .person', { timeout: 15000 });
    const detail = await text(p, '#detail');
    pruefe(detail.includes("What's it about?") && /dream/i.test(detail), 'Detailseite + TMDB-Beschreibung auf Englisch', detail.slice(0, 200));
    pruefe(detail.includes('Director'), 'Rolle „Director“');
    await p.tap('#zurueckKnopf'); await p.waitForTimeout(400);

    // Automatisch: Land Türkei → Türkçe
    await p.tap('#kontoKnopf'); await p.waitForTimeout(500);
    await Promise.all([p.waitForNavigation(), p.selectOption('#sprache', 'auto')]);
    await p.waitForTimeout(2500);
    pruefe((await text(p, '[data-tab="Entdecken"]')) === 'Entdecken', 'Automatisch + Land CH → Deutsch');
    await p.tap('#kontoKnopf'); await p.waitForTimeout(500);
    await p.selectOption('#land', 'TR');
    await p.waitForSelector('#dienstRaster .dienst', { timeout: 20000 });
    const tuerkischeDienste = await p.$$eval('#dienstRaster .dienst', (d) => d.length);
    pruefe(tuerkischeDienste > 3, 'Streaming-Dienste für die Türkei geladen', tuerkischeDienste);
    await Promise.all([p.waitForNavigation({ timeout: 20000 }), p.tap('#einstellungenFertig')]);
    await p.waitForTimeout(2500);
    pruefe((await text(p, '[data-tab="Entdecken"]')) === 'Keşfet', 'Land Türkei → Türkçe', await text(p, '[data-tab="Entdecken"]'));
    await p.tap('[data-tab="Entdecken"]');
    await p.waitForSelector('.swipeKarte:not(.dahinter):not(.skelett) .kartenTitel', { timeout: 30000 });
    pruefe((await text(p, '.swipeKarte:not(.dahinter) .kartenInfo')).length > 20, 'Entdecken-Karten laden in der Türkei');

    // Alle Sprachen: Seite lädt übersetzt, ohne Fehler
    const sprachen = await p.evaluate(() => Object.keys(SPRACHEN));
    const kaputt = [];
    for (const code of sprachen) {
      await p.evaluate((c) => localStorage.setItem('sprache', c), code);
      await p.reload(); await p.waitForSelector('[data-tab="Entdecken"]'); await p.waitForTimeout(300);
      const [lang, tab, erwartet] = await p.evaluate(() => [document.documentElement.lang,
        document.querySelector('[data-tab="Entdecken"]').textContent.trim(), t('Entdecken')]);
      if (lang !== code || tab !== erwartet || (code !== 'de' && tab === 'Entdecken')) kaputt.push(code + ':' + tab);
    }
    pruefe(kaputt.length === 0 && sprachen.length >= 31, 'Alle ' + sprachen.length + ' Sprachen laden übersetzt', kaputt);

    // Alle Länder: Streaming-Anbieter kommen vom Server
    const laender = await p.evaluate(() => Object.keys(LAENDER));
    const ohne = [];
    for (const land of laender) {
      const n = await p.evaluate(async (l) => { try { return (await server({ aktion: 'anbieter', land: l })).anbieter.length; } catch (e) { return -1; } }, land);
      if (n <= 0) ohne.push(land + ':' + n);
    }
    pruefe(ohne.length === 0, 'Streaming-Anbieter für alle ' + laender.length + ' Länder', ohne);
    pruefe(p.fehler.length === 0, 'Keine JS-Fehler', p.fehler);
  } catch (e) { pruefe(false, 'Test abgebrochen: ' + e.message.split('\n')[0]); if (process.env.BILD) await b.contexts()[0].pages()[0].screenshot({ path: process.env.BILD }); }
  await b.close();
  fertig();
})();
