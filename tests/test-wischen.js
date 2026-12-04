// 🃏 Entdecken: Gesehen + Sterne, Will ich sehen, Nicht für mich, Später, Rückgängig
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');
(async () => {
  const b = await chromium.launch();
  try {
    const p = await seite(b, 'a');
    await p.waitForSelector('.swipeKarte:not(.dahinter):not(.skelett) .kartenTitel', { timeout: 20000 });
    const titel = () => text(p, '.swipeKarte:not(.dahinter) .kartenTitel');

    // Kurzfassung: vorhanden, ganze Sätze oder sauber mit « …» gekürzt, höchstens ~160 Zeichen
    const kurz = await text(p, '.swipeKarte:not(.dahinter) .kartenText');
    pruefe(kurz.length > 20 && kurz.length <= 170 && (/[.!?…"“”»)]$/.test(kurz)), 'Kurzfassung auf der Karte', kurz);
    pruefe(await p.evaluate(() => { const e = document.querySelector('.swipeKarte:not(.dahinter) .kartenText'); return e.scrollHeight <= e.clientHeight + 2; }), 'Kurzfassung ist vollständig sichtbar');

    // → rechts wischen öffnet das Sterne-Blatt
    const t1 = await titel();
    const box = await p.locator('.swipeKarte:not(.dahinter)').boundingBox();
    await p.mouse.move(box.x + 150, box.y + 200); await p.mouse.down();
    await p.mouse.move(box.x + 330, box.y + 200, { steps: 10 }); await p.mouse.up();
    await p.waitForTimeout(400);
    pruefe(await p.isVisible('#bewertungBlatt.offen'), 'Rechts wischen öffnet „Wie fandest du …?“');
    // linke Hälfte des 4. Sterns = 3,5
    const st = await p.locator('#bewertungSterne .stern').nth(3).boundingBox();
    await p.mouse.move(st.x + st.width * 0.3, st.y + st.height / 2); await p.mouse.down(); await p.mouse.up();
    await p.waitForTimeout(1500);
    pruefe((await text(p, '#toastText')).includes('★★★½'), 'Halbe Sterne (3,5) werden vergeben', await text(p, '#toastText'));

    const t2 = await titel(); await p.tap('#knopfSchlecht'); await p.waitForTimeout(1200);
    pruefe((await text(p, '#toastText')).includes('Nicht für mich'), '✕ = Nicht für mich');
    const t3 = await titel(); await p.tap('#knopfMerken'); await p.waitForTimeout(1200);
    const t4 = await titel(); await p.tap('#knopfGut'); await p.waitForTimeout(400); await p.tap('#bewertungOhne'); await p.waitForTimeout(1200);
    const t5 = await titel(); await p.tap('#knopfGut'); await p.waitForTimeout(400); await p.tap('#bewertungAbbrechen'); await p.waitForTimeout(500);
    pruefe((await titel()) === t5, 'Abbrechen lässt die Karte liegen');
    await p.tap('#knopfSkip'); await p.waitForTimeout(800);
    // Rückgängig (Später)
    await p.tap('#knopfZurueck'); await p.waitForTimeout(800);
    pruefe((await titel()) === t5, 'Rückgängig holt die Karte zurück');
    await p.tap('#knopfSkip'); await p.waitForTimeout(2500);

    const db = await p.evaluate(async () => ({
      g: (await sb.from('gesehen').select('titel, sterne')).data,
      w: (await sb.from('ausgeblendet').select('tmdb_id')).data.length,
      m: (await sb.from('merkliste').select('titel')).data.map((x) => x.titel),
    }));
    pruefe(db.g.some((x) => x.titel === t1 && x.sterne === 3.5), 'Gesehen mit 3,5 ★ gespeichert', db.g);
    pruefe(db.g.some((x) => x.titel === t4 && x.sterne === null), 'Gesehen ohne Bewertung gespeichert', db.g);
    pruefe(db.m.includes(t3), 'Will ich sehen → Merkliste', db.m);
    pruefe(db.w === 1, 'Nicht für mich gespeichert', db.w);

    await p.reload();
    await p.waitForSelector('.swipeKarte:not(.dahinter):not(.skelett) .kartenTitel', { timeout: 20000 });
    await p.waitForTimeout(1500);
    const alle = await p.evaluate(() => stapel.map((s) => s.titel));
    pruefe(!alle.includes(t2), '„Nicht für mich“ kommt nicht wieder');
    pruefe(alle.includes(t5), '„Später“ kommt nach Neustart wieder');

    await p.tap('[data-tab="Profil"]'); await p.waitForTimeout(1200);
    pruefe(await p.$$eval('#listeGesehen .stern.halb', (e) => e.length) === 1, 'Halber Stern im Tagebuch sichtbar');
    pruefe(!p.fehler.length, 'Keine JS-Fehler', p.fehler);
  } catch (e) { pruefe(false, 'Test abgebrochen: ' + e.message.split('\n')[0]); } finally { await b.close(); fertig(); }
})();
