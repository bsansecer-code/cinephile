// 📤 Einladen & Teilen: Einladungslink folgt automatisch, Bewertung + Jahresrückblick als Bild
const { chromium, seite, pruefe, fertig, text, email } = require('./hilfe');

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    const idA = await A.evaluate(async () => {
      await sb.from('nutzer').upsert({ name: 'claudetesta', privat: true });
      await sb.from('gesehen').insert({ tmdb_id: 27205, typ: 'film', titel: 'Inception', jahr: '2010', poster: '/abc.jpg', sterne: 4.5,
        notiz: 'Ein Traum in einem Traum in einem Traum – und am Ende dreht sich der Kreisel immer noch.', genres: ['Science-Fiction'], laufzeit: 148 });
      return (await sb.auth.getUser()).data.user.id;
    });
    await B.evaluate(async () => { await sb.from('nutzer').upsert({ name: 'claudetestb', privat: true }); });

    // 📨 Einladungslink: abgemeldet öffnen → Hinweis → anmelden → folgt automatisch
    await B.evaluate(async () => { await sb.auth.signOut(); });
    await B.goto('http://t/?einladung=claudetesta');
    await B.waitForSelector('#anmelden:not(.versteckt)', { timeout: 15000 });
    pruefe((await text(B, '#anmelden')).includes('@claudetesta hat dich zu Sofaclub eingeladen'), 'Einladungs-Hinweis beim Anmelden');
    pruefe(!B.url().includes('einladung'), 'Link wird aus der Adresse entfernt');
    await B.fill('#emailFeld', email('b')); await B.fill('#passwortFeld', 'TestPasswort123'); await B.tap('#anmeldenKnopf');
    let folgt = false;
    for (let i = 0; i < 20 && !folgt; i++) {
      await B.waitForTimeout(1000);
      folgt = await B.evaluate(async (idA) => ((await sb.from('folgt').select('gefolgt').eq('gefolgt', idA)).data || []).length === 1, idA);
    }
    pruefe(folgt, 'Nach dem Anmelden folgt man der einladenden Person');
    pruefe(await B.evaluate(() => localStorage.getItem('einladung')) === null, 'Einladung wird nur einmal angenommen');
    // Eigener Link → kein Selbst-Folgen
    await A.goto('http://t/?einladung=claudetesta'); await A.waitForTimeout(4000);
    pruefe(await A.evaluate(async () => ((await sb.from('folgt').select('*').eq('gefolgt', ichId).eq('follower', ichId)).data || []).length) === 0, 'Eigener Link: man folgt sich nicht selbst');

    // Einladen-Knopf im Freunde-Tab (ohne Teilen-Menü und Zwischenablage → Link zum Kopieren anzeigen)
    let kopiert = '';
    A.on('dialog', (d) => { kopiert = d.defaultValue(); });
    await A.evaluate(() => { delete Navigator.prototype.share; });
    await A.tap('[data-tab="Freunde"]'); await A.waitForTimeout(1500);
    await A.locator('button', { hasText: 'Freunde zu Sofaclub einladen' }).tap(); await A.waitForTimeout(800);
    pruefe(kopiert.includes('?einladung=claudetesta'), 'Einladungslink wird angeboten', kopiert);

    // 🖼️ Bewertung als Bild
    await A.tap('[data-tab="Profil"]'); await A.tap('#profilSegmente [data-teil="Tagebuch"]'); await A.waitForTimeout(800);
    await A.locator('#listeGesehen .karte .titel', { hasText: 'Inception' }).tap();
    await A.waitForSelector('.tagebuchBox', { timeout: 15000 });
    await A.locator('.tagebuchBox button', { hasText: 'Als Bild teilen' }).tap();
    await A.waitForSelector('.teilenVorschau', { timeout: 15000 });
    const groesse = await A.evaluate(async () => { const i = [...document.querySelectorAll('.teilenVorschau')].pop(); await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
    pruefe(groesse[0] === 1080 && groesse[1] === 1920, 'Bewertungsbild im Story-Format 1080×1920', groesse);
    const [download] = await Promise.all([A.waitForEvent('download', { timeout: 10000 }), A.locator('button', { hasText: '📤 Teilen' }).last().tap()]);
    pruefe(/^sofaclub-Inception\.png$/.test(download.suggestedFilename()), 'Ohne Teilen-Menü wird das Bild gespeichert', download.suggestedFilename());
    for (let i = 0; i < 3 && await A.isVisible('#ebeneZurueck'); i++) { await A.tap('#ebeneZurueck'); await A.waitForTimeout(500); }
    if (await A.isVisible('#zurueckKnopf')) { await A.tap('#zurueckKnopf'); await A.waitForTimeout(500); }

    // 🎉 Jahresrückblick
    await A.tap('[data-tab="Profil"]'); await A.tap('#profilSegmente [data-teil="Statistik"]'); await A.waitForTimeout(800);
    pruefe((await text(A, '#bereichProfil')).includes('Dein Sofaclub-Jahr ' + new Date().getFullYear()), 'Jahresrückblick-Karte in der Statistik');
    await A.locator('button', { hasText: 'Jahresrückblick' }).tap();
    await A.waitForFunction(() => { const i = [...document.querySelectorAll('.teilenVorschau')].pop(); return i && i.naturalWidth === 1080; }, null, { timeout: 15000 });
    pruefe(true, 'Jahresrückblick-Bild wird erstellt');

    // Vorschau-Infos für WhatsApp & Co.
    pruefe(await A.evaluate(() => !!document.querySelector('meta[property="og:image"]')), 'Link-Vorschau (og:image) vorhanden');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
