// 👥 Profil, Statistik, Tagebuch, Listen, Freunde, Privatsphäre, Gemeinsam wischen, Export, Konto löschen
const fs = require('fs');
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');
const TITEL = [[27205, 'Inception', 5], [155, 'The Dark Knight', 4], [603, 'Matrix', 4.5], [680, 'Pulp Fiction', 3]];

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    for (const [p, minus] of [[A, 0], [B, 1]]) await p.evaluate(async ([T, minus]) => {
      for (const [id, titel, s] of T) await sb.from('gesehen').insert({ tmdb_id: id, typ: 'film', titel, jahr: '2000', poster: '', sterne: Math.max(1, s - minus) });
    }, [TITEL, minus]);
    await A.reload(); await B.reload(); await A.waitForTimeout(3000);

    // Profil & Statistik
    await A.tap('[data-tab="Profil"]'); await A.waitForTimeout(1200);
    pruefe((await A.$$('#listeGesehen .karte')).length === 4, 'Tagebuch zeigt 4 Titel');
    await A.tap('#profilSegmente [data-teil="Raster"]'); await A.waitForTimeout(400);
    pruefe((await A.$$('#teilRaster .rasterKachel')).length === 4, 'Raster zeigt 4 Poster');
    await A.tap('#profilSegmente [data-teil="Statistik"]'); await A.waitForSelector('#teilStatistik .balkenZeile', { timeout: 20000 }); await A.waitForTimeout(6000);
    const stat = await text(A, '#teilStatistik');
    pruefe(/4 ?Titel gesehen/.test(stat) && stat.includes('Lieblingsgenres'), 'Statistik mit Genres', stat.slice(0, 120));
    pruefe(stat.includes('4.1 ★'), 'Durchschnitt mit halben Sternen (4.1)', stat.slice(0, 160));

    // Benutzernamen
    A.antworten = ['claudetesta']; await A.tap('#profilKopf button'); await A.waitForTimeout(2500);
    pruefe((await text(A, '#profilKopf .profilName')) === '@claudetesta', 'Benutzername gewählt');
    B.antworten = ['claudetestb']; await B.tap('[data-tab="Profil"]'); await B.waitForTimeout(800); await B.tap('#profilKopf button'); await B.waitForTimeout(2500);

    // Tagebuch auf der Detailseite
    await A.tap('#profilSegmente [data-teil="Tagebuch"]'); await A.waitForTimeout(400);
    await A.locator('#listeGesehen .karte .titel', { hasText: 'Inception' }).tap();
    await A.waitForSelector('.tagebuchBox', { timeout: 15000 });
    await A.fill('.tagebuchBox textarea', 'Grossartig, der Kreisel am Ende!'); await A.check('.tagebuchBox input[type=checkbox]');
    await A.tap('.tagebuchBox .grosserKnopf'); await A.waitForTimeout(1800);
    pruefe((await text(A, '#toastText')).includes('Tagebuch gespeichert'), 'Review gespeichert');

    // Eigene Liste
    A.antworten = ['Beste Filme']; await A.locator('button', { hasText: '📚 Zu Liste' }).tap(); await A.waitForSelector('#ebene:not(.versteckt)');
    await A.locator('.auswahlListe button', { hasText: 'Neue Liste' }).tap(); await A.waitForTimeout(2500);
    await A.locator('.auswahlListe button', { hasText: 'Beste Filme' }).tap(); await A.waitForTimeout(2500);
    pruefe((await text(A, '.auswahlListe')).includes('Beste Filme✅'), 'Titel zur Liste hinzugefügt');
    await A.tap('#ebeneZurueck'); await A.tap('#zurueckKnopf');
    await A.tap('[data-tab="Listen"]'); await A.tap('#listenSegmente [data-teil="EigeneListen"]'); await A.waitForTimeout(2500);
    pruefe((await text(A, '#teilEigeneListen')).includes('1 Titel'), 'Liste im Listen-Tab');

    // Freunde: B sucht und folgt A
    await B.tap('[data-tab="Freunde"]'); await B.waitForTimeout(1200);
    await B.type('#bereichFreunde input', 'claudetest', { delay: 30 }); await B.waitForTimeout(2500);
    pruefe((await B.$$eval('#bereichFreunde .person2 b', (e) => e.map((x) => x.textContent))).includes('@claudetesta'), 'B findet A');
    await B.locator('.person2', { hasText: 'claudetesta' }).first().tap(); await B.waitForTimeout(3000);
    const profilA = await text(B, '#ebeneInhalt');
    pruefe(profilA.includes('privat'), 'Neues Profil ist standardmässig privat', profilA.slice(0, 200));
    pruefe(await B.evaluate(async () => (await sb.from('gesehen').select('titel').neq('user_id', ichId)).data.length) === 0, 'Privat: B sieht As Bewertungen nicht');
    await B.locator('#ebeneInhalt button', { hasText: 'Folgen' }).tap(); await B.waitForTimeout(1500);
    // A folgt B zurück → B darf As Bewertungen sehen
    await A.evaluate(async () => { const { data } = await sb.from('nutzer').select('user_id').eq('name', 'claudetestb'); await sb.from('folgt').insert({ gefolgt: data[0].user_id }); });
    pruefe(await B.evaluate(async () => (await sb.from('gesehen').select('titel').neq('user_id', ichId)).data.length) === 4, 'Privat: Wer zurückgefolgt wird, sieht die Bewertungen');
    pruefe(await B.evaluate(async () => (await listen()).filme.length) === 4, 'Eigenes Tagebuch enthält keine fremden Bewertungen');
    await B.tap('#ebeneZurueck'); await B.locator('.person2', { hasText: 'claudetesta' }).first().tap(); await B.waitForTimeout(3000);
    const profilA2 = await text(B, '#ebeneInhalt');
    pruefe(/\d+ % Match/.test(profilA2), 'Geschmacks-Match wird berechnet', profilA2.slice(0, 200));
    await B.tap('#ebeneZurueck'); await B.tap('[data-tab="Entdecken"]'); await B.tap('[data-tab="Freunde"]'); await B.waitForTimeout(3500);
    pruefe((await B.$$('.feedEintrag')).length === 4, 'Feed zeigt As 4 Bewertungen');
    pruefe((await B.$$('.review.spoiler')).length === 1, 'Spoiler-Review ist verschwommen');

    // ❤️ Like & 💬 Kommentar von B zu As Inception-Review
    const eintragB = B.locator('.feedEintrag', { hasText: 'Inception' }).first();
    await eintragB.locator('.reaktion').first().tap(); await B.waitForTimeout(1200);
    pruefe((await eintragB.locator('.reaktion').first().textContent()).includes('❤️ 1'), 'Like wird gezählt');
    pruefe(!(await B.isVisible('#detail:not(.versteckt)')), 'Like-Tipp öffnet nicht die Detailseite');
    await eintragB.locator('.reaktion').nth(1).tap(); await B.waitForSelector('.kommentarNeu input', { timeout: 10000 });
    await eintragB.locator('.kommentarNeu input').fill('Ja, der Kreisel! 🌀');
    await eintragB.locator('.kommentarNeu button').tap(); await B.waitForTimeout(2000);
    const kom = ((await eintragB.locator('.kommentare').textContent()) || ''); pruefe(kom.includes('@claudetestb') && kom.includes('Kreisel! 🌀'), 'Kommentar erscheint mit Namen');
    pruefe((await eintragB.locator('.reaktion').nth(1).textContent()).includes('💬 1'), 'Kommentar wird gezählt');
    // 🔔 A bekommt 3 Benachrichtigungen: Follower, Like, Kommentar
    await A.evaluate(() => glockePruefen()); await A.waitForTimeout(500);
    pruefe((await text(A, '#glockeZahl')) === '3' && await A.isVisible('#glockeZahl'), 'Glocke zeigt 3 neue', await text(A, '#glockeZahl'));
    await A.tap('#glockeKnopf'); await A.waitForSelector('.benachrichtigung', { timeout: 15000 });
    const glocke = await text(A, '#ebeneInhalt');
    pruefe(glocke.includes('@claudetestb folgt dir jetzt'), 'Benachrichtigung: neuer Follower', glocke.slice(0, 300));
    pruefe(glocke.includes('mag deine Bewertung von Inception'), 'Benachrichtigung: Like mit Filmtitel');
    pruefe(glocke.includes('Kreisel! 🌀'), 'Benachrichtigung: Kommentar mit Text');
    pruefe((await A.$$('.benachrichtigung.neu')).length === 3, 'Neue sind hervorgehoben');
    pruefe(!(await A.isVisible('#glockeZahl')), 'Zahl verschwindet nach dem Öffnen');
    await A.tap('#ebeneZurueck'); await A.waitForTimeout(1500);
    await A.evaluate(() => glockePruefen()); await A.waitForTimeout(500);
    pruefe(!(await A.isVisible('#glockeZahl')), 'Gelesen bleibt gespeichert');
    // A sieht es auf der eigenen Detailseite und kann den Kommentar entfernen
    await A.tap('[data-tab="Profil"]'); await A.tap('#profilSegmente [data-teil="Tagebuch"]'); await A.waitForTimeout(600);
    await A.locator('#listeGesehen .karte .titel', { hasText: 'Inception' }).tap();
    await A.waitForSelector('.tagebuchBox .reaktion', { timeout: 15000 });
    const leisteA = await text(A, '.tagebuchBox .reaktionsLeiste');
    pruefe(/1/.test(leisteA), 'A sieht das Like auf der eigenen Seite', leisteA);
    await A.locator('.tagebuchBox .reaktion').nth(1).tap(); await A.waitForSelector('.tagebuchBox .kommentarWeg', { timeout: 10000 });
    await A.tap('.tagebuchBox .kommentarWeg'); await A.waitForTimeout(2000);
    pruefe((await text(A, '.tagebuchBox .kommentare')).includes('Noch keine Kommentare'), 'A entfernt Kommentar unter eigener Bewertung');
    await A.tap('#zurueckKnopf');

    // A entfolgt B → B sieht nichts mehr; öffentlich → B sieht wieder alles
    await A.evaluate(() => sb.from('folgt').delete().eq('follower', ichId));
    pruefe(await B.evaluate(async () => (await sb.from('gesehen').select('titel').neq('user_id', ichId)).data.length) === 0, 'Privates Profil ist unsichtbar');
    pruefe(await B.evaluate(async () => (await sb.from('likes').select('*').neq('ziel_user', ichId)).data.length) === 0, 'Likes bei privatem Profil unsichtbar');
    pruefe(await B.evaluate(async () => { const { data } = await sb.from('nutzer').select('user_id').eq('name', 'claudetesta');
      return !!(await sb.from('kommentare').insert({ ziel_user: data[0].user_id, typ: 'film', tmdb_id: 155, text: 'heimlich' })).error; }), 'Kommentieren bei privatem Profil gesperrt');
    await A.evaluate(() => sb.from('nutzer').update({ privat: false }).eq('user_id', ichId));
    pruefe(await B.evaluate(async () => (await sb.from('gesehen').select('titel').neq('user_id', ichId)).data.length) === 4, 'Öffentliches Profil ist sichtbar');

    // Gemeinsam wischen
    await A.tap('[data-tab="Freunde"]'); await A.waitForTimeout(800);
    await A.locator('button', { hasText: 'Runde starten' }).tap(); await A.waitForSelector('#ebeneInhalt .code', { timeout: 15000 });
    const code = await text(A, '#ebeneInhalt .code');
    B.antworten = [code]; await B.locator('button', { hasText: 'Mit Code beitreten' }).first().tap(); await B.waitForSelector('#rundenBereich .meldung', { timeout: 20000 });
    await A.locator('#rundenBereich button', { hasText: 'Los geht' }).tap();
    await A.waitForSelector('#rundenStapel .swipeKarte', { timeout: 30000 }); await B.waitForSelector('#rundenStapel .swipeKarte', { timeout: 20000 });
    await A.locator('#ebeneInhalt .swipeKnoepfe button').last().tap(); await B.locator('#ebeneInhalt .swipeKnoepfe button').last().tap();
    await A.waitForTimeout(6000);
    pruefe((await text(A, '#rundenMitglieder')).includes('2 dabei'), 'Beide sind in der Runde');
    pruefe((await text(A, '#rundenMatches')).includes('MATCH'), 'Match wenn beide 👍');

    // Trailer gedrückt halten
    await A.tap('#ebeneZurueck'); await A.tap('[data-tab="Entdecken"]');
    await A.waitForSelector('.swipeKarte:not(.dahinter):not(.skelett)', { timeout: 20000 });
    const box = await A.locator('.swipeKarte:not(.dahinter)').first().boundingBox();
    await A.mouse.move(box.x + 100, box.y + 100); await A.mouse.down(); await A.waitForTimeout(800); await A.mouse.up(); await A.waitForTimeout(3000);
    pruefe(await A.isVisible('#trailerEbene') && (await A.$$('#trailerInhalt iframe')).length === 1, 'Gedrückt halten zeigt Trailer');

    // Export
    await A.tap('#trailerEbene', { position: { x: 5, y: 5 } }); await A.tap('#kontoKnopf'); await A.waitForTimeout(800);
    const [dl] = await Promise.all([A.waitForEvent('download'), A.tap('#exportKnopf')]);
    const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    pruefe(j.gesehen.length === 4 && j.listen.length === 1, 'Export enthält alle Daten');

    // Konto löschen (B)
    B.antworten = [undefined, 'LÖSCHEN', undefined];
    await B.tap('#ebeneZurueck'); await B.tap('#kontoKnopf'); await B.waitForTimeout(800); await B.tap('#loeschenKnopf'); await B.waitForTimeout(4000);
    pruefe(await B.isVisible('#emailFeld'), 'Konto löschen meldet ab');
    pruefe(!A.fehler.length && !B.fehler.length, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Test abgebrochen: ' + e.message.split('\n')[0]); } finally { await b.close(); fertig(); }
})();
