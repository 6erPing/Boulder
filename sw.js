/* Legt alle Dateien der App als ein Paket auf dem Gerät ab, damit sie ohne Netz startet.
   VERSION und DATEIEN schreibt werkzeug/version.js. */
const VERSION = '67756e141be7';
const DATEIEN = ["./","bilder/symbol-180.png","bilder/symbol-192.png","bilder/symbol-512.png","bilder/symbol.svg","index.html","js/abgleich.js","js/app.js","js/bausteine.js","js/bilder.js","js/einstellungen.js","js/eintragen.js","js/formular.js","js/fotoleiste.js","js/fotos.js","js/nachricht.js","js/routen.js","js/routenseite.js","js/sessions.js","js/sessionseite.js","js/speicher.js","js/verbindung.js","js/wand.js","js/zeit.js","manifest.webmanifest","stil.css"];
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

/* Eigene Dateien kommen vom Gerät, die Schrift nach dem ersten Laden auch. Anfragen an das Google Script laufen unverändert durch. */
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(schrift(e.request)); return; }
  if (url.origin !== location.origin) return;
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

/* Anstoß vom Google Script über den Nachrichtendienst des Handys. Die Zeit merkt sich die App für die Anzeige in den Einstellungen. */
addEventListener('push', e => e.waitUntil(Promise.all([
  registration.showNotification('Boulder-App', { body: 'Die Testnachricht ist angekommen', icon: 'bilder/symbol-192.png', tag: 'boulder', renotify: true, lang: 'de' }),
  caches.open('nachricht-boulder').then(l => l.put('angekommen', new Response(String(Date.now()))))
])));
addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(offen => offen.length ? offen[0].focus() : clients.openWindow('./')));
});
