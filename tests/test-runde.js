// 🎉 Gemeinsam wischen: Wartezimmer, Merklisten zuerst, Gesehenes fehlt, gleicher Stapel, Match, Top 3, Heute Abend
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    // A und B haben Matrix auf der Merkliste, B hat Inception schon gesehen
    await A.evaluate(async () => { await sb.from('merkliste').insert({ tmdb_id: 603, typ: 'film', titel: 'Matrix', jahr: '1999', poster: '' }); await listen(); });
    await B.evaluate(async () => {
      await sb.from('merkliste').insert({ tmdb_id: 603, typ: 'film', titel: 'Matrix', jahr: '1999', poster: '' });
      await sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '', sterne: 4 });
      await listen();
    });

    // A startet, B tritt bei und wartet
    await A.tap('[data-tab="Freunde"]'); await A.waitForTimeout(800);
    await A.locator('button', { hasText: 'Runde starten' }).tap();
    await A.waitForSelector('#rundenBereich .chip', { timeout: 15000 });
    const code = await text(A, '#ebeneInhalt .code');
    B.antworten = [code];
    await B.tap('[data-tab="Freunde"]'); await B.waitForTimeout(800);
    await B.locator('button', { hasText: 'Mit Code beitreten' }).first().tap();
    await B.waitForSelector('#rundenBereich .meldung', { timeout: 15000 });
    pruefe((await text(B, '#rundenBereich')).includes('Gleich geht'), 'Wartezimmer für Gäste');
    pruefe(await A.locator('#rundenBereich .chip', { hasText: 'Serie' }).count() === 1, 'Wahl Film/Serie + Stimmung im Wartezimmer');

    // Stimmung: Spannend + Mindblow, dann Lustig → nur 2 bleiben
    for (const s of ['Spannend', 'Mindblow', 'Lustig']) await A.locator('#rundenBereich .chip', { hasText: s }).tap();
    pruefe(await A.locator('#rundenBereich .chip.aktiv', { hasText: /Spannend|Mindblow|Lustig/ }).count() === 2, 'Höchstens 2 Stimmungen');
    await A.locator('#rundenBereich button', { hasText: 'Los geht' }).tap();
    await A.waitForSelector('#rundenStapel .swipeKarte:not(.dahinter)', { timeout: 40000 });
    await B.waitForSelector('#rundenStapel .swipeKarte:not(.dahinter)', { timeout: 20000 });

    const stapel = await A.evaluate(() => runde.stapel);
    const stapelB = await B.evaluate(() => runde.stapel);
    pruefe(stapel.length > 5 && stapel.length <= 30, 'Stapel mit höchstens 30 Karten', stapel.length);
    pruefe(JSON.stringify(stapel) === JSON.stringify(stapelB), 'Alle haben denselben Stapel');
    pruefe(stapel[0].id === 603 && stapel[0].merk === 2, 'Gemeinsame Merkliste kommt zuerst', stapel[0]);
    pruefe(!stapel.some((f) => f.id === 27205 && f.typ === 'film'), 'Schon Gesehenes kommt nicht');
    pruefe(stapel.every((f) => f.typ === 'film'), 'Nur Filme');
    pruefe((await text(A, '#rundenStapel .swipeKarte:not(.dahinter)')).includes('2 von euch'), 'Karte zeigt „Steht bei 2 von euch auf der Merkliste“');
    pruefe((await text(A, '#rundenFortschritt')).includes('1'), 'Fortschritt sichtbar');

    // Beide 👍 auf Matrix → Match
    await A.locator('#rundenBereich .swipeKnoepfe button').last().tap(); await B.locator('#rundenBereich .swipeKnoepfe button').last().tap();
    await A.waitForSelector('#rundenMatches .matchBanner', { timeout: 15000 });
    pruefe((await text(A, '#rundenMatches')).includes('MATCH') && (await text(A, '#rundenMatches')).includes('Matrix'), 'Match wenn alle 👍');

    // A wischt den Rest durch (2. Karte 👍, sonst 👎) → Top 3
    await A.evaluate(async () => {
      let i = 0;
      while (rundenRest().length) { await rundeAbstimmen(i++ === 0); await new Promise((r) => setTimeout(r, 350)); }
    });
    await A.waitForSelector('#rundenBereich .clubTitel', { timeout: 15000 });
    const top = await text(A, '#rundenBereich');
    pruefe(top.includes('Top 3') && top.includes('Matrix') && top.includes('2 von 2'), 'Top 3 nach der letzten Karte', top.slice(0, 200));

    // B wählt im Match-Banner → beide sehen „Heute Abend“
    await B.locator('#rundenMatches button', { hasText: 'Das schauen wir' }).tap();
    await B.waitForSelector('#rundenBereich .heuteAbend', { timeout: 15000 });
    await A.waitForSelector('#rundenBereich .heuteAbend', { timeout: 15000 });
    pruefe((await text(A, '#rundenBereich .heuteAbend')).includes('Matrix'), 'Alle sehen „Heute Abend: Matrix“');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
