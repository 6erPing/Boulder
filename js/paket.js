/* Gemeinsames beider Service Worker: legt alle Dateien der App als ein Paket auf dem Gerät ab, damit sie ohne Netz startet.
   NAME, VERSION, DATEIEN und fremd(url) kommen aus sw.js der jeweiligen App. */
const PAKET = NAME + '-' + VERSION;

addEventListener('install', e => e.waitUntil((async () => {
  const paket = await caches.open(PAKET);
  await paket.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })));
  await skipWaiting();
})()));

addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(NAME + '-') && name !== PAKET) await caches.delete(name);
  await clients.claim();
})()));

/* Eigene Dateien kommen vom Gerät, die Schrift nach dem ersten Laden auch. Anfragen an das Google Script laufen unverändert durch. */
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(schrift(e.request)); return; }
  if (url.origin !== location.origin || fremd(url)) return;
  const ziel = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(PAKET).then(p => p.match(ziel, { ignoreSearch: true })).then(treffer => treffer || fetch(e.request)));
});

async function schrift(anfrage) {
  const lager = await caches.open('schrift-boulder'), da = await lager.match(anfrage);
  if (da) return da;
  const neu = await fetch(anfrage);
  if (neu.ok) await lager.put(anfrage, neu.clone());
  return neu;
}
