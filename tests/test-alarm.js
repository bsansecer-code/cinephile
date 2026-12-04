// 🍿 Dienst-Alarm: Merkliste-Titel läuft neu bei meinem Abo → Glocke (+ Push)
const crypto = require('crypto');
const { execSync } = require('child_process');
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

function sql(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN || 'dummy';
  const aus = execSync(`curl -s -X POST https://api.supabase.com/v1/projects/duhljpuvpaocqpwwtwyf/database/query -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d @-`,
    { input: JSON.stringify({ query }) }).toString();
  return JSON.parse(aus);
}
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function laufen() {
  const id = sql('select privat.dienstalarm_starten(true) as id')[0].id;
  for (let i = 0; i < 60; i++) {
    await warte(2000);
    const r = sql(`select status_code, content::text as content from net._http_response where id = ${id}`);
    if (r.length && r[0].content) return JSON.parse(r[0].content);
  }
  return null;
}

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    // Ein Titel, der sicher bei einem Abo-Dienst in der Schweiz läuft (Stranger Things, Netflix)
    const { idA, dienst } = await A.evaluate(async () => {
      const d = await server({ aktion: 'details', id: 66732, typ: 'serie', land: 'CH' });
      const dienst = d.streaming.abo[0];
      await sb.from('profil').upsert({ land: 'CH', dienste: [dienst.id] });
      await sb.from('merkliste').insert({ tmdb_id: 66732, typ: 'serie', titel: 'Stranger Things', jahr: '2016', poster: '' });
      return { idA: (await sb.auth.getUser()).data.user.id, dienst };
    });
    pruefe(!!dienst, 'Testtitel läuft bei einem Dienst', dienst);

    // 1. Lauf: Titel ist schon verfügbar, als er dazukommt → still (keine Nachricht)
    let r = await laufen();
    pruefe(r && r.personen >= 1 && !r.fehler, 'Täglicher Lauf funktioniert', r);
    let zeilen = sql(`select still from public.dienst_alarm where user_id = '${idA}'`);
    pruefe(zeilen.length === 1 && zeilen[0].still === true, 'Schon verfügbare Titel lösen keinen Alarm aus', zeilen);
    pruefe(sql(`select count(*)::int as n from public.merkliste where user_id = '${idA}' and alarm_geprueft is not null`)[0].n === 1, 'Titel als geprüft markiert');

    // 2. Lauf: Titel war weg und ist neu da → Alarm
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    await A.evaluate(async (k) => { await sb.from('push_abos').upsert(k); }, { endpoint: 'https://fcm.googleapis.com/fcm/send/sofaclub-test-' + crypto.randomBytes(8).toString('hex'),
      p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url'), vorlagen: { dienst: 'TEST {titel} / {dienst}' } });
    sql(`delete from public.dienst_alarm where user_id = '${idA}'`);
    const seit = sql('select now() as t')[0].t;
    r = await laufen();
    zeilen = sql(`select still, anbieter_name from public.dienst_alarm where user_id = '${idA}'`);
    pruefe(zeilen.length === 1 && zeilen[0].still === false, 'Neu verfügbarer Titel löst Alarm aus', zeilen);
    pruefe(r && r.neu >= 1, 'Lauf zählt den neuen Treffer', r);
    let push = null;
    for (let i = 0; i < 15 && !push; i++) {
      const z = sql(`select content::text as c from net._http_response where created > '${seit}' and content::text like '%gesendet%' order by created desc limit 1`);
      if (z.length) push = JSON.parse(z[0].c); else await warte(1500);
    }
    pruefe(push && push.abos === 1 && push.gesendet + push.fehler === 1, 'Push-Nachricht wird verschickt', push);

    // Glocke zeigt es
    await A.reload();
    pruefe(await A.waitForSelector('#glockeZahl:not(.versteckt)', { timeout: 20000 }).then(() => true, () => false), 'Roter Punkt an der Glocke');
    await A.tap('#glockeKnopf'); await A.waitForTimeout(2500);
    const g = await text(A, '#ebene');
    pruefe(g.includes('Stranger Things läuft jetzt auf ' + dienst.name), 'Glocke: „… läuft jetzt auf …“', g.slice(0, 200));

    // Merkliste zeigt den Hinweis
    await A.tap('#ebeneZurueck'); await A.waitForTimeout(500);
    await A.tap('[data-tab="Listen"]'); await A.waitForTimeout(1000);
    pruefe((await text(A, '#listeMerkliste')).includes('sagen wir dir Bescheid'), 'Hinweis in der Merkliste');

    // Datenschutz: fremde Alarme unsichtbar, selbst eintragen geht nicht
    pruefe(await B.evaluate(async () => ((await sb.from('dienst_alarm').select('*')).data || []).length) === 0, 'Fremde Alarme sind unsichtbar');
    pruefe(await A.evaluate(async () => !!(await sb.from('dienst_alarm').insert({ user_id: ichId || (await sb.auth.getUser()).data.user.id, typ: 'serie', tmdb_id: 66732, anbieter_id: 1, anbieter_name: 'x' })).error), 'Alarme kann nur der Server eintragen');

    // Titel aus der Merkliste entfernt → Alarm verschwindet mit
    await A.evaluate(async () => { await sb.from('merkliste').delete().match({ tmdb_id: 66732, typ: 'serie' }); });
    pruefe(sql(`select count(*)::int as n from public.dienst_alarm where user_id = '${idA}'`)[0].n === 0, 'Entfernen räumt den Alarm auf');

    // Fremder Aufruf wird abgelehnt
    const fremd = execSync('curl -s -X POST https://duhljpuvpaocqpwwtwyf.supabase.co/functions/v1/dienstalarm -H "Content-Type: application/json" -H "x-push-geheimnis: falsch" -d "{}"').toString();
    pruefe(fremd.includes('Nicht erlaubt'), 'Dienst-Alarm lehnt fremde Aufrufe ab');
    pruefe(sql("select count(*)::int as n from cron.job where jobname = 'dienstalarm'")[0].n === 1, 'Läuft täglich automatisch');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
