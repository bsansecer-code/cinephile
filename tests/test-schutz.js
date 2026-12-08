// 🛡️ Blockieren & Melden
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    const idA = await A.evaluate(async () => {
      await sb.from('nutzer').upsert({ name: 'claudetesta', privat: false });
      await sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '', sterne: 5, notiz: 'Top' });
      return (await sb.auth.getUser()).data.user.id;
    });
    const idB = await B.evaluate(async (idA) => {
      await sb.from('nutzer').upsert({ name: 'claudetestb', privat: false });
      await sb.from('folgt').insert({ gefolgt: idA });
      await sb.from('kommentare').insert({ ziel_user: idA, typ: 'film', tmdb_id: 27205, text: 'Blöder Kommentar' });
      return (await sb.auth.getUser()).data.user.id;
    }, idA);
    await A.reload(); await A.waitForTimeout(3000);

    // ⚑ Kommentar melden
    await A.tap('[data-tab="Profil"]'); await A.tap('#profilSegmente [data-teil="Tagebuch"]'); await A.waitForTimeout(600);
    await A.locator('#listeGesehen .karte .titel', { hasText: 'Inception' }).tap();
    await A.waitForSelector('.tagebuchBox .reaktion', { timeout: 15000 });
    await A.locator('.tagebuchBox .reaktion').nth(1).tap(); await A.waitForSelector('.tagebuchBox .kommentar', { timeout: 10000 });
    A.antworten = ['Spam']; await A.locator('.tagebuchBox .kommentarWeg', { hasText: '⚑' }).tap(); await A.waitForTimeout(1500);
    pruefe((await text(A, '#toastText')).includes('Danke'), 'Kommentar gemeldet', await text(A, '#toastText'));
    pruefe(await B.evaluate(async () => ((await sb.from('meldungen').select('*')).data || []).length) === 0, 'Meldungen sind für Nutzer nicht lesbar');
    pruefe(await B.evaluate(async (idB) => !!(await sb.from('meldungen').insert({ gemeldet: idB, grund: 'selbst' })).error, idB), 'Sich selbst melden geht nicht');
    await A.tap('#zurueckKnopf');

    // ⚑ Profil melden + 🚫 blockieren (über die Glocke → Follower → Profil)
    await A.tap('#glockeKnopf'); await A.waitForSelector('.benachrichtigung', { timeout: 15000 });
    await A.locator('.benachrichtigung', { hasText: 'folgt dir' }).tap(); await A.waitForSelector('.schutzReihe', { timeout: 15000 });
    A.antworten = ['Unpassender Name']; await A.locator('.schutzReihe button', { hasText: 'Melden' }).tap(); await A.waitForTimeout(1500);
    pruefe((await text(A, '#toastText')).includes('Danke'), 'Profil gemeldet');
    await A.locator('.schutzReihe button', { hasText: 'Blockieren' }).tap(); await A.waitForTimeout(2500);
    pruefe((await text(A, '#ebeneInhalt')).includes('blockiert'), 'Profil zeigt «blockiert»', (await text(A, '#ebeneInhalt')).slice(0, 120));

    const sicht = await B.evaluate(async (idA) => ({
      name: (await sb.from('nutzer').select('name').eq('user_id', idA)).data.length,
      gesehen: (await sb.from('gesehen').select('*').eq('user_id', idA)).data.length,
      folgt: (await sb.from('folgt').select('*').eq('follower', (await sb.auth.getUser()).data.user.id)).data.length,
      folgen: !!(await sb.from('folgt').insert({ gefolgt: idA })).error,
      kommentieren: !!(await sb.from('kommentare').insert({ ziel_user: idA, typ: 'film', tmdb_id: 27205, text: 'nochmal' })).error,
    }), idA);
    pruefe(sicht.name === 0, 'B findet A nicht mehr');
    pruefe(sicht.gesehen === 0, 'B sieht As Bewertungen nicht mehr (obwohl öffentlich)');
    pruefe(sicht.folgt === 0, 'Folgen wurde entfernt');
    pruefe(sicht.folgen && sicht.kommentieren, 'B kann A weder folgen noch kommentieren', sicht);
    pruefe(await A.evaluate(async () => (await sb.from('kommentare').select('*').eq('ziel_user', ichId)).data.length) === 0, 'Bs Kommentar unter As Bewertung ist weg');

    // Einstellungen: Liste + aufheben
    await A.tap('#ebeneZurueck'); await A.waitForTimeout(400);
    await A.tap('#kontoKnopf'); await A.waitForFunction(() => (document.querySelector('#einstellungenProfil') || {}).textContent?.includes('@claudetestb'), null, { timeout: 10000 }).catch(() => {});
    pruefe((await text(A, '#einstellungenProfil')).includes('@claudetestb'), 'Blockierte stehen in den Einstellungen');
    await A.locator('#einstellungenProfil button', { hasText: 'Aufheben' }).tap(); await A.waitForTimeout(1500);
    pruefe(await B.evaluate(async (idA) => (await sb.from('gesehen').select('*').eq('user_id', idA)).data.length, idA) === 1, 'Nach dem Aufheben ist A wieder sichtbar');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
