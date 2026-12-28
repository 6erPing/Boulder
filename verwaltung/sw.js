/* Service Worker der Verwaltung: Start ohne Netz und die Mitteilung, wenn jemand einen Code anfragt. VERSION und DATEIEN schreibt werkzeug/version.js. */
const NAME = 'verwaltung';
const VERSION = '5a7db377d3ce';
const DATEIEN = ["./","../bilder/verwaltung-180.png","../bilder/verwaltung-192.png","../bilder/verwaltung-512.png","../bilder/verwaltung.svg","../js/abgleich.js","../js/admin.js","../js/anschluss.js","../js/app.js","../js/bausteine.js","../js/bilder.js","../js/darstellung.js","../js/einstellungen.js","../js/formular.js","../js/fotoleiste.js","../js/fotos.js","../js/freunde.js","../js/griffbild.js","../js/griffe.js","../js/listen.js","../js/melder.js","../js/nachricht.js","../js/personen.js","../js/routen.js","../js/routenseite.js","../js/scan.js","../js/schwenk.js","../js/sessions.js","../js/sessionseite.js","../js/sicherung.js","../js/speicher.js","../js/verbindung.js","../js/verwaltung.js","../js/wand.js","../js/zeit.js","../stil.css","index.html","manifest.webmanifest"];
const fremd = () => false;
importScripts('../js/paket.js');

/* Der Anstoß sagt nicht, worum es geht. Den Namen holt sich das Handy selbst, ohne Netz bleibt es beim allgemeinen Text. */
addEventListener('push', e => e.waitUntil((async () => {
  const m = await meldung().catch(() => null) || { titel: 'Jemand möchte einen Code', body: 'Tippe hier, um ihn weiterzugeben', tag: 'anfrage' };
  await registration.showNotification(m.titel, { body: m.body, icon: '../bilder/verwaltung-192.png', tag: m.tag, renotify: true, lang: 'de' });
})()));

async function meldung() {
  const fertig = a => new Promise((ok, nein) => { a.onsuccess = () => ok(a.result); a.onerror = () => nein(a.error); });
  const anfrage = indexedDB.open('verwaltung');
  anfrage.onupgradeneeded = () => anfrage.transaction.abort(); // gibt es noch nicht, dann auch nicht anlegen
  const db = await fertig(anfrage); let zugang;
  try {
    const lager = db.transaction('einstellungen', 'readwrite').objectStore('einstellungen'), probe = await fertig(lager.get('anfrageProbe'));
    if (probe) lager.put(null, 'anfrageProbe');
    if (probe && Date.now() - probe < 10 * 60000) return { titel: 'Benachrichtigung ist an', body: 'So meldet sich die Verwaltung, wenn jemand einen Code anfragt', tag: 'probe' };
    zugang = await fertig(lager.get('zugang'));
  } finally { db.close(); }
  const a = await (await fetch(zugang.adresse, { method: 'POST', body: JSON.stringify({ schluessel: zugang.schluessel, aktion: 'personen' }), credentials: 'omit', signal: AbortSignal.timeout(10000) })).json();
  const offen = a.personen.filter(p => !p.ich && p.code && !p.dabei_seit).sort((x, y) => x.angefragt_am < y.angefragt_am ? 1 : -1), p = offen[0];
  if (!p || Date.now() - Date.parse(p.angefragt_am) > 86400000) return null;
  return { titel: `${p.name} möchte einen Code`, body: offen.length > 1 ? `Insgesamt warten ${offen.length} Codes aufs Weitergeben` : 'Tippe hier, um ihn weiterzugeben', tag: 'anfrage-' + p.id };
}

addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(alle => {
    const da = alle.find(c => c.url.startsWith(registration.scope)); if (!da) return clients.openWindow('./#freunde');
    da.postMessage('freunde'); return da.focus();
  }));
});
