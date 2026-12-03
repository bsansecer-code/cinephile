// 📲 Push-Nachrichten: Auslöser in der Datenbank → Server-Funktion «push» → Push-Dienst
// Das Handy selbst kann ein Test nicht simulieren. Geprüft wird darum: Abo speichern, Auslöser feuert,
// Funktion findet das Abo und schickt an den Push-Dienst, ungültige Abos werden aufgeräumt.
const crypto = require('crypto');
const { execSync } = require('child_process');
const { chromium, seite, pruefe, fertig, text } = require('./hilfe');

// SQL über die Supabase-Management-API (Token setzt die Umgebung, nie im Code)
function sql(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN || 'dummy';
  const aus = execSync(`curl -s -X POST https://api.supabase.com/v1/projects/duhljpuvpaocqpwwtwyf/database/query -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d @-`,
    { input: JSON.stringify({ query }) }).toString();
  return JSON.parse(aus);
}
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function letzteAntwort(seit) {
  for (let i = 0; i < 20; i++) {
    const r = sql(`select status_code, content::text as content from net._http_response where created > '${seit}' order by created desc limit 1`);
    if (r.length && r[0].content) return r[0];
    await warte(1500);
  }
  return null;
}

(async () => {
  const b = await chromium.launch();
  try {
    const A = await seite(b, 'a'); const B = await seite(b, 'b');
    // Gültiger Geräteschlüssel (wie ihn ein Handy erzeugt), aber erfundene Adresse beim Push-Dienst
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const p256dh = ecdh.getPublicKey().toString('base64url');
    const auth = crypto.randomBytes(16).toString('base64url');
    const endpoint = 'https://fcm.googleapis.com/fcm/send/sofaclub-test-' + crypto.randomBytes(8).toString('hex');
    const idA = await A.evaluate(async ([endpoint, p256dh, auth]) => {
      await sb.from('nutzer').upsert({ name: 'claudetesta', privat: false });
      const r = await sb.from('push_abos').upsert({ endpoint, p256dh, auth, vorlagen: { folgt: '{name} TESTVORLAGE' } });
      if (r.error) throw new Error(r.error.message);
      return (await sb.auth.getUser()).data.user.id;
    }, [endpoint, p256dh, auth]);
    pruefe(await B.evaluate(async () => ((await sb.from('push_abos').select('*')).data || []).length) === 0, 'Fremde Push-Abos sind unsichtbar');

    const seit = sql('select now() as t')[0].t;
    await B.evaluate(async (idA) => { await sb.from('nutzer').upsert({ name: 'claudetestb', privat: false }); await sb.from('folgt').insert({ gefolgt: idA }); }, idA);
    const r = await letzteAntwort(seit);
    pruefe(r && r.status_code === 200, 'Neuer Follower löst die Push-Funktion aus', r);
    const inhalt = r ? JSON.parse(r.content) : {};
    pruefe(inhalt.abos === 1 && inhalt.gesendet + inhalt.fehler === 1, 'Funktion findet das Abo und schickt an den Push-Dienst', inhalt);
    await warte(1500);
    const uebrig = sql(`select count(*)::int as n from public.push_abos where endpoint = '${endpoint}'`)[0].n;
    pruefe(uebrig === 0 || inhalt.gesendet === 1, 'Ungültiges Abo wird aufgeräumt', { uebrig, inhalt });

    // Falsches Geheimnis → abgelehnt
    const fremd = execSync('curl -s -X POST https://duhljpuvpaocqpwwtwyf.supabase.co/functions/v1/push -H "Content-Type: application/json" -H "x-push-geheimnis: falsch" -d "{}"').toString();
    pruefe(fremd.includes('Nicht erlaubt'), 'Push-Funktion lehnt fremde Aufrufe ab');

    // Einstellungen zeigen den Schalter
    await A.tap('#kontoKnopf'); await A.waitForTimeout(1200);
    pruefe((await text(A, '#pushBereich')).includes('Push-Nachrichten'), 'Schalter in den Einstellungen');
    pruefe(A.fehler.length === 0 && B.fehler.length === 0, 'Keine JS-Fehler', [...A.fehler, ...B.fehler]);
  } catch (e) { pruefe(false, 'Unerwarteter Fehler', e.message); }
  await b.close();
  fertig();
})();
