/* Legt alle Dateien der App als ein Paket auf dem Gerät ab, damit sie ohne Netz startet.
   VERSION und DATEIEN schreibt werkzeug/version.js. */
const VERSION = 'd68473f07881';
const DATEIEN = ["./","bilder/symbol-180.png","bilder/symbol-192.png","bilder/symbol-512.png","bilder/symbol.svg","index.html","js/abgleich.js","js/app.js","js/fotos.js","js/speicher.js","js/verbindung.js","manifest.webmanifest","stil.css"];
const PAKET = 'boulder-' + VERSION;

addEventListener('install', e => e.waitUntil((async () => {
  const paket = await caches.open(PAKET);
  await paket.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })));
  await skipWaiting();
})()));

addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('boulder-') && name !== PAKET) await caches.delete(name);
  await clients.claim();
})()));

/* Nur eigene Dateien. Anfragen an Google laufen unverändert durch. */
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const ziel = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(PAKET).then(p => p.match(ziel, { ignoreSearch: true })).then(treffer => treffer || fetch(e.request)));
});
