// 🎬 Clubs, 👥 Freunde auf der Detailseite, 🔗 Titel-Links, 💬 Dialog, 💛 Feedback & Pro-Interesse
const { execSync } = require('child_process');
const { chromium, seite, pruefe, fertig, text, email } = require('./hilfe');

function sql(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN || 'dummy';
  return JSON.parse(execSync(`curl -s -X POST https://api.supabase.com/v1/projects/duhljpuvpaocqpwwtwyf/database/query -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d @-`,
    { input: JSON.stringify({ query }) }).toString());
}

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    // 💬 Benutzername über den eigenen Dialog (mit Fehlermeldung bei ungültigem Namen)
    await A.tap('[data-tab="Profil"]'); await A.waitForTimeout(500);
    A.antworten = ['x', 'claudetesta'];
    await A.tap('#profilKopf button'); await A.waitForTimeout(3000);
    pruefe((await text(A, '#profilKopf')).includes('@claudetesta'), 'Benutzername über eigenen Dialog');
    const idA = await A.evaluate(async () => {
      await sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '', sterne: 5, notiz: 'Meisterwerk' });
      await sb.from('merkliste').insert({ tmdb_id: 603, typ: 'film', titel: 'Matrix', jahr: '1999', poster: '' });
      await listen(); merkliste = (await server({ aktion: 'liste' })).merkliste || merkliste;
      return ichId;
    });
    const idB = await B.evaluate(async (idA) => {
      await sb.from('nutzer').upsert({ name: 'claudetestb', privat: true });
      await sb.from('folgt').insert({ gefolgt: idA });
      await sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '', sterne: 4 });
      await ichLaden();
      return ichId;
    }, idA);

    // 👥 B sieht auf der Detailseite, was A (dem B folgt) bewertet hat – A ist privat, folgt B aber nicht → unsichtbar
    await A.evaluate(async () => { await sb.from('nutzer').update({ privat: false }).eq('user_id', ichId); });
    await B.evaluate(() => detailsOeffnen({ id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '' }));
    await B.waitForSelector('.freundeZumTitel .freundBewertung', { timeout: 20000 });
    const fr = await text(B, '.freundeZumTitel');
    pruefe(fr.includes('@claudetesta') && fr.includes('Meisterwerk'), 'Detailseite: Bewertung von Freunden', fr.slice(0, 120));
    pruefe(await B.evaluate(async () => (await sb.rpc('titel_schnitt', { p_typ: 'film', p_id: 999999999 })).data.length) === 0, 'Sofaclub-Schnitt erst ab 3 Bewertungen');
    await B.tap('#zurueckKnopf');

    // 🔗 Titel-Link öffnet die Detailseite
    await B.goto('http://t/?titel=film-603');
    await B.waitForSelector('#detail:not(.versteckt) h2', { timeout: 20000 });
    pruefe((await text(B, '#detail h2')).includes('Matrix'), 'Titel-Link öffnet die Detailseite');
    await B.tap('#zurueckKnopf');

    // 🎬 A gründet einen Club
    A.antworten = ['Filmabend-Gang'];
    await A.evaluate(() => clubGruenden());
    await A.waitForSelector('#ebene .clubKopf', { timeout: 15000 });
    pruefe((await text(A, '#ebene .clubKopf')).includes('Filmabend-Gang'), 'Club gegründet');
    const code = await A.evaluate(async () => (await sb.from('clubs').select('code')).data[0].code);
    pruefe(await B.evaluate(async () => ((await sb.from('clubs').select('*')).data || []).length) === 0, 'Fremde Clubs sind unsichtbar');

    // Vorschlag aus der Merkliste
    await A.locator('#ebene button', { hasText: 'Aus meiner Merkliste' }).tap();
    await A.waitForSelector('#ebene .raster .rasterKachel', { timeout: 10000 });
    await A.locator('#ebene .raster .rasterKachel').first().tap(); await A.waitForTimeout(1200);
    await A.tap('#ebeneZurueck');
    await A.waitForFunction(() => { const e = document.querySelector('#ebene .clubKopf'); return e && document.querySelector('#ebene').textContent.includes('Matrix'); }, null, { timeout: 15000 }).catch(() => {});
    pruefe((await text(A, '#ebene')).includes('Matrix'), 'Titel aus der Merkliste vorgeschlagen');
    // Inception über „Zu Club“ auf der Detailseite
    await A.evaluate(async () => { const [c] = (await sb.from('clubs').select('*')).data; await titelInClub(c, { id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '' }); });

    // B tritt per Link bei
    await B.goto('http://t/?club=' + code);
    await B.waitForSelector('#ebene .clubKopf', { timeout: 20000 });
    pruefe((await text(B, '#ebene .clubKopf')).includes('2 Mitglieder'), 'Beitritt per Club-Link');
    // 🗳️ Abstimmen
    await B.locator('#ebene .clubTitel', { hasText: 'Matrix' }).locator('.stimme').tap(); await B.waitForTimeout(2000);
    pruefe((await text(B, '#ebene .clubTitel.fuehrt')).includes('Matrix'), 'Abstimmung: Matrix führt');
    // ✅ Inception als geschaut markieren → Club-Bewertung (A 5, B 4) und Feed, obwohl B privat ist
    await B.locator('#ebene .clubTitel', { hasText: 'Inception' }).locator('button', { hasText: 'Geschaut' }).tap(); await B.waitForTimeout(2500);
    const seiteB = await text(B, '#ebene');
    pruefe(seiteB.includes('⌀ 4.5 ★ (2)'), 'Club-Bewertung: Durchschnitt der Mitglieder', seiteB.slice(0, 300));
    await A.evaluate(async () => { const [c] = (await sb.from('clubs').select('id')).data; clubOeffnen(c.id); });
    await A.waitForSelector('#ebene .clubKopf', { timeout: 15000 }); await A.waitForTimeout(500);
    pruefe((await text(A, '#ebene')).includes('@claudetestb hat Inception bewertet'), 'Club-Feed zeigt Bewertung des privaten Mitglieds');
    await B.evaluate(async (idA) => { await sb.from('folgt').delete().match({ follower: ichId, gefolgt: idA }); }, idA);
    pruefe(await A.evaluate(async (idB) => ((await sb.from('gesehen').select('*').eq('user_id', idB)).data || []).length, idB) === 0, 'Ausserhalb des Clubs bleibt B privat');

    // Club im Freunde-Tab
    await B.tap('#ebeneZurueck'); await B.tap('[data-tab="Freunde"]');
    await B.waitForSelector('.clubsBereich .clubZeile', { timeout: 15000 });
    pruefe((await text(B, '.clubsBereich')).includes('Filmabend-Gang'), 'Club erscheint im Freunde-Tab');
    // Verlassen
    await B.locator('.clubsBereich .clubZeile').first().tap(); await B.waitForSelector('#ebene .clubKopf');
    await B.locator('#ebene button', { hasText: 'Club verlassen' }).tap(); await B.waitForTimeout(2000);
    pruefe(await B.evaluate(async () => ((await sb.from('clubs').select('*')).data || []).length) === 0, 'Club verlassen');

    // 💛 Feedback, Pro-Interesse, aktive Nutzer
    A.antworten = ['Bitte mehr Statistiken!'];
    await A.evaluate(() => feedbackSenden()); await A.waitForTimeout(2000);
    pruefe(sql(`select count(*)::int as n from public.feedback where user_id = '${idA}'`)[0].n === 1, 'Feedback kommt an');
    await A.evaluate(() => proOeffnen()); await A.waitForSelector('#ebene .proWahl .chip');
    await A.locator('#ebene .proWahl .chip').nth(1).tap(); await A.waitForTimeout(1500);
    pruefe(sql(`select preis from public.pro_interesse where user_id = '${idA}'`)[0].preis === '3', 'Pro-Interesse gespeichert');
    pruefe(sql(`select count(*)::int as n from public.aktivitaet where user_id = '${idA}'`)[0].n === 1, 'Aktiver Tag gezählt');
    pruefe(await A.evaluate(async () => ((await sb.from('feedback').select('*')).data || []).length) === 0, 'Feedback ist für Nutzer nicht lesbar');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
