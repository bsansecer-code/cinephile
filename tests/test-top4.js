// ⭐ Top 4, 🔁 Nochmal geschaut, 🌙 Heute Abend
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    const { idA, dienst } = await A.evaluate(async () => {
      await sb.from('nutzer').upsert({ name: 'claudetesta', privat: false });
      const titel = [[27205, 'Inception', 5], [155, 'The Dark Knight', 4.5], [157336, 'Interstellar', 5], [603, 'Matrix', 4], [680, 'Pulp Fiction', 3.5]];
      await sb.from('gesehen').insert(titel.map(([id, t, s]) => ({ tmdb_id: id, typ: 'film', titel: t, jahr: '2000', poster: '/x' + id + '.jpg', sterne: s })));
      const d = await server({ aktion: 'details', id: 66732, typ: 'serie', land: 'CH' });
      const dienst = d.streaming.abo[0];
      await sb.from('profil').upsert({ land: 'CH', dienste: [dienst.id] });
      await sb.from('merkliste').insert([{ tmdb_id: 66732, typ: 'serie', titel: 'Stranger Things', jahr: '2016', poster: '' },
        { tmdb_id: 11, typ: 'film', titel: 'Star Wars', jahr: '1977', poster: '' }]);
      return { idA: (await sb.auth.getUser()).data.user.id, dienst };
    });
    await A.reload(); await A.waitForTimeout(3000);

    // ⭐ Top 4 auswählen
    await A.tap('[data-tab="Profil"]');
    await A.waitForSelector('#profilKopf .top4', { timeout: 15000 });
    pruefe(await A.locator('#profilKopf .top4Leer').count() === 4, 'Profil: 4 leere Plätze');
    await A.locator('#profilKopf .top4Leer').first().tap();
    await A.waitForSelector('#ebene .raster .rasterKachel', { timeout: 10000 });
    for (let i = 0; i < 4; i++) { await A.locator('#ebene .raster .rasterKachel').first().tap(); await A.waitForTimeout(1200); }
    pruefe(await A.locator('#ebene .top4Platz img').count() === 4, '4 Titel ausgewählt');
    await A.locator('#ebene .raster .rasterKachel').first().tap(); await A.waitForTimeout(800);
    pruefe((await text(A, '#toastText')).includes('voll'), 'Fünfter Titel: alle Plätze voll');
    await A.locator('#ebene .top4Weg').nth(3).tap(); await A.waitForTimeout(1200);
    pruefe(await A.locator('#ebene .top4Platz img').count() === 3, 'Entfernen funktioniert');
    await A.tap('#ebeneZurueck'); await A.waitForTimeout(1500);
    pruefe(await A.locator('#profilKopf .top4 .rasterKachel').count() === 3, 'Profil zeigt die Top 4');

    // Andere sehen sie im Profil
    await B.evaluate(async (id) => { await sb.from('nutzer').upsert({ name: 'claudetestb', privat: false }); personOeffnen(id); }, idA);
    await B.waitForSelector('#ebene .top4', { timeout: 15000 });
    pruefe(await B.locator('#ebene .top4 .rasterKachel').count() === 3, 'Fremdes Profil zeigt Top 4');
    await A.evaluate(async () => { await sb.from('nutzer').update({ privat: true }).eq('user_id', ichId); });
    pruefe(await B.evaluate(async (id) => ((await sb.from('favoriten').select('*').eq('user_id', id)).data || []).length, idA) === 0, 'Privates Profil: Top 4 unsichtbar');

    // 🔁 Nochmal geschaut
    await A.tap('#profilSegmente [data-teil="Tagebuch"]'); await A.waitForTimeout(600);
    await A.locator('#listeGesehen .karte .titel', { hasText: 'Inception' }).tap();
    await A.waitForSelector('.tagebuchBox .nochmal button', { timeout: 15000 });
    await A.locator('.tagebuchBox .nochmal button', { hasText: 'Nochmal geschaut' }).tap(); await A.waitForTimeout(1500);
    pruefe((await text(A, '.tagebuchBox .nochmal')).includes('2× gesehen'), 'Anzeige „2× gesehen“');
    const n = await A.evaluate(async () => (await sb.from('gesehen').select('nochmal').eq('tmdb_id', 27205)).data[0].nochmal.length);
    pruefe(n === 1, 'Gespeichert', n);
    await A.locator('.tagebuchBox .nochmal button', { hasText: 'Rückgängig' }).tap(); await A.waitForTimeout(1500);
    pruefe(await A.evaluate(async () => (await sb.from('gesehen').select('nochmal').eq('tmdb_id', 27205)).data[0].nochmal.length) === 0, 'Rückgängig funktioniert');
    await A.locator('.tagebuchBox .nochmal button', { hasText: 'Nochmal geschaut' }).tap(); await A.waitForTimeout(1200);
    await A.tap('#zurueckKnopf'); await A.waitForTimeout(500);

    // 🌙 Heute Abend
    await A.tap('[data-tab="Listen"]'); await A.waitForTimeout(3000);
    await A.tap('#filterMerkliste [data-filter="abend"]'); await A.waitForTimeout(800);
    const abend = await text(A, '#listeMerkliste');
    pruefe(abend.includes('Stranger Things') && !abend.includes('Star Wars'), 'Heute Abend: nur Titel im Abo', abend.slice(0, 150));
    pruefe(abend.includes('Min./Folge'), 'Laufzeit wird angezeigt');
    await A.tap('#filterMerkliste [data-filter="alle"]'); await A.waitForTimeout(500);
    pruefe((await text(A, '#listeMerkliste')).includes('Star Wars'), 'Alle: wieder alles');

    // Feed zeigt 🔁
    await A.evaluate(async () => { await sb.from('nutzer').update({ privat: false }).eq('user_id', ichId); });
    await B.evaluate(async (id) => { await sb.from('folgt').insert({ gefolgt: id }); await ichLaden(); }, idA);
    await B.tap('#ebeneZurueck'); await B.tap('[data-tab="Freunde"]');
    await B.waitForSelector('.feedEintrag', { timeout: 15000 });
    pruefe((await text(B, '#bereichFreunde')).includes('2× gesehen'), 'Feed zeigt „2× gesehen“');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
