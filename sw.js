// 📴 Cinephile – Service Worker: schneller Start & offline nutzbar
// App-Dateien: zuerst Internet (immer neuste Version), ohne Internet aus dem Speicher.
// Bilder & Bibliotheken: zuerst aus dem Speicher (ändern sich nie).
const APP = 'cinephile-app-v1';
const BILDER = 'cinephile-bilder-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (![APP, BILDER].includes(name)) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) return e.respondWith(zuerstInternet(req));
  if (url.hostname === 'image.tmdb.org' || url.hostname === 'cdn.jsdelivr.net') return e.respondWith(zuerstSpeicher(req));
  // alles andere (Datenbank, Server, YouTube …) normal übers Internet
});

async function zuerstInternet(req) {
  const speicher = await caches.open(APP);
  try {
    const antwort = await fetch(req);
    if (antwort.ok) speicher.put(req, antwort.clone());
    return antwort;
  } catch (fehler) {
    const alt = await speicher.match(req, { ignoreSearch: true });
    if (alt) return alt;
    if (req.mode === 'navigate') { const start = await speicher.match('./'); if (start) return start; }
    throw fehler;
  }
}

let bilderGespeichert = 0;
async function zuerstSpeicher(req) {
  const speicher = await caches.open(BILDER);
  const alt = await speicher.match(req);
  if (alt) return alt;
  const antwort = await fetch(req);
  if (antwort.ok || antwort.type === 'opaque') {
    speicher.put(req, antwort.clone());
    // ab und zu aufräumen: höchstens ~600 Bilder behalten
    if (++bilderGespeichert % 50 === 0) {
      const schluessel = await speicher.keys();
      for (const k of schluessel.slice(0, Math.max(0, schluessel.length - 600))) await speicher.delete(k);
    }
  }
  return antwort;
}
