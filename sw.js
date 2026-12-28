/* Legt alle Dateien der App als ein Paket auf dem Gerät ab, damit sie ohne Netz startet.
   VERSION und DATEIEN schreibt werkzeug/version.js. */
const VERSION = 'f6ae9776d12d';
const DATEIEN = ["./","bilder/symbol-180.png","bilder/symbol-192.png","bilder/symbol-512.png","bilder/symbol.svg","index.html","js/abgleich.js","js/app.js","js/bausteine.js","js/bilder.js","js/einstellungen.js","js/eintragen.js","js/formular.js","js/fotoleiste.js","js/fotos.js","js/griffbild.js","js/griffe.js","js/nachricht.js","js/routen.js","js/routenseite.js","js/scan.js","js/schwenk.js","js/sessions.js","js/sessionseite.js","js/sicherung.js","js/speicher.js","js/statistik.js","js/statistikseite.js","js/verbindung.js","js/wand.js","js/zeit.js","js/zettel.js","js/zettelseite.js","manifest.webmanifest","stil.css"];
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

/* Anstoß vom Google Script über den Nachrichtendienst des Handys. Er sagt nicht, worum es geht, das steht auf dem Gerät. */
addEventListener('push', e => e.waitUntil((async () => {
  const text = await erinnerung().catch(() => ['Boulder-App', 'Schau kurz in die App']);
  const [titel, body] = text || ['Boulder-App', 'Die Testnachricht ist angekommen'];
  await registration.showNotification(titel, { body, icon: 'bilder/symbol-192.png', tag: 'boulder', renotify: true, lang: 'de' });
  if (!text) await (await caches.open('nachricht-boulder')).put('angekommen', new Response(String(Date.now())));
})()));

/* Ist eine Erinnerung fällig und noch nicht gezeigt, ergibt das ihren Text, sonst null */
async function erinnerung() {
  const fertig = a => new Promise((ok, nein) => { a.onsuccess = () => ok(a.result); a.onerror = () => nein(a.error); });
  const anfrage = indexedDB.open('boulder');
  anfrage.onupgradeneeded = () => anfrage.transaction.abort(); // gibt es noch nicht, dann auch nicht anlegen
  const db = await fertig(anfrage);
  try {
    const t = db.transaction(['zeilen', 'einstellungen'], 'readwrite'), lager = t.objectStore('einstellungen'), zeilen = t.objectStore('zeilen');
    const g = await fertig(lager.get('erinnerungGeplant'));
    if (!g || Date.now() < g.faellig - 60000 || await fertig(lager.get('erinnerungGezeigt')) === g.marke) return null;
    lager.put(g.marke, 'erinnerungGezeigt');
    const s = (await fertig(zeilen.get(['Sessions', g.session])))?.zeile;
    if (!s || s.geloescht || s.status !== 'laeuft') return ['Session schon beendet', 'Die Erinnerung war bereits unterwegs'];
    /* Google ist nicht auf die Minute pünktlich. Bis zehn Minuten später bleibt es bei der runden Zahl. */
    const seit = Math.floor((Date.now() - Date.parse(s.start)) / 60000), m = seit - g.minuten < 10 ? g.minuten : seit, h = Math.floor(m / 60);
    return [`Session läuft seit ${h} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`, 'Tippe hier, um sie zu beenden. Kletterst du noch, musst du nichts tun'];
  } finally { db.close(); }
}

addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(offen => offen.length ? offen[0].focus() : clients.openWindow('./')));
});
