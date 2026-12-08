// 🧪 Hilfsfunktionen für die Sofaclub-Tests (Playwright, iPhone-Ansicht, echte Datenbank)
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..') + '/';
const TYPEN = { js: 'text/javascript', css: 'text/css', json: 'application/json', html: 'text/html', png: 'image/png' };
const PASSWORT = 'TestPasswort123';
const email = (wer) => `claude-test-${wer}@example.com`;

function supabaseJs() {
  const kandidaten = [REPO, process.cwd(), __dirname];
  for (const k of kandidaten) {
    try { return fs.readFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js', { paths: [k] }), 'utf8'); } catch (e) { /* weiter */ }
  }
  throw new Error('@supabase/supabase-js nicht gefunden – zuerst "npm install" ausführen');
}

let fehler = 0;
function pruefe(ok, text, info) {
  console.log((ok ? '  ✅ ' : '  ❌ ') + text + (ok || info === undefined ? '' : '  →  ' + JSON.stringify(info)));
  if (!ok) fehler++;
}
function fertig() {
  console.log(fehler ? `\n❌ ${fehler} Prüfung(en) fehlgeschlagen` : '\n✅ Alles ok');
  process.exitCode = fehler ? 1 : 0;
}

// Öffnet die App lokal (Dateien aus dem Repo) mit der echten Datenbank und meldet "wer" an.
async function seite(browser, wer, { startFertig = true, dienste = true } = {}) {
  const c = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const p = await c.newPage();
  p.antworten = [];          // Antworten für prompt()/confirm()
  p.fehler = [];
  p.on('pageerror', (e) => { if (!/localStorage.*Access is denied/.test(e.message)) { p.fehler.push(e.message); console.log('  ⚠️ ' + wer + ' JS-Fehler: ' + e.message); } });
  p.on('dialog', (d) => d.accept(p.antworten.shift()));
  // Eigener Eingabe-Dialog der App (#dialog): mit derselben Antwort-Liste ausfüllen
  let beschaeftigt = false;
  const wache = setInterval(async () => {
    if (beschaeftigt || p.isClosed()) return;
    beschaeftigt = true;
    try {
      if (await p.locator('#dialog').count() && p.antworten.length && !(await p.locator('#dialog button[type=submit]:disabled').count())) {
        const a = p.antworten.shift();
        if (a === undefined) await p.click('#dialog .nebenKnopf');
        else { await p.fill('#dialog input, #dialog textarea', String(a)); await p.click('#dialog button[type=submit]'); }
        await p.waitForTimeout(400);
      }
    } catch (e) { /* Seite wechselt gerade */ }
    beschaeftigt = false;
  }, 250);
  p.on('close', () => clearInterval(wache));
  const sbJs = supabaseJs();
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: sbJs }));
  await p.route(/youtube|ytimg|spotify/, (r) => r.abort());
  await p.route('https://image.tmdb.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="138"><rect width="92" height="138" fill="#' + ((Math.random() * 0xffffff) | 0).toString(16).padStart(6, '0') + '"/></svg>' }));
  await p.route('http://t/**', (r) => {
    const f = new URL(r.request().url()).pathname.slice(1) || 'index.html';
    if (!fs.existsSync(REPO + f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ contentType: TYPEN[f.split('.').pop()], body: fs.readFileSync(REPO + f) });
  });
  await p.addInitScript((sf) => { localStorage.setItem('umgezogen', '1'); if (sf) localStorage.setItem('startFertig', '1'); }, startFertig);
  await p.goto('http://t/');
  await p.fill('#emailFeld', email(wer));
  await p.fill('#passwortFeld', PASSWORT);
  await p.tap('#anmeldenKnopf');
  if (dienste) {
    await p.waitForSelector('#einstellungen:not(.versteckt) .dienst', { timeout: 20000 });
    await p.tap('#einstellungenFertig');
    await p.waitForTimeout(800);
  }
  return p;
}

const text = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ').trim();

module.exports = { chromium, seite, pruefe, fertig, text, email };
