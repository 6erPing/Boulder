/* Service Worker von Boulder: Start ohne Netz und die Erinnerung. VERSION und DATEIEN schreibt werkzeug/version.js. */
const NAME = 'boulder';
const VERSION = '9b8a9c271ae5';
const DATEIEN = ["./","bilder/symbol-180.png","bilder/symbol-192.png","bilder/symbol-512.png","bilder/symbol.svg","index.html","js/abgleich.js","js/anmelden.js","js/anschluss.js","js/app.js","js/bausteine.js","js/bilder.js","js/darstellung.js","js/einstellungen.js","js/eintragen.js","js/fotoleiste.js","js/fotos.js","js/freunde.js","js/griffbild.js","js/griffe.js","js/klettern.js","js/nachricht.js","js/routen.js","js/routenseite.js","js/sessions.js","js/sessionseite.js","js/speicher.js","js/statistik.js","js/statistikseite.js","js/verbindung.js","js/wand.js","js/zeit.js","js/zettel.js","js/zettelseite.js","manifest.webmanifest","stil.css"];
/* Die Verwaltung liegt im Unterordner und hat ihren eigenen Service Worker */
const fremd = url => url.pathname.startsWith(new URL('verwaltung/', registration.scope).pathname);
importScripts('js/paket.js');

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
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(alle => alle.find(c => !fremd(new URL(c.url)))?.focus() ?? clients.openWindow('./')));
});
