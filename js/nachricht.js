/* Testnachricht ans Handy. Die App bittet das Google Script, in einer Minute den Nachrichtendienst des Handys
   (Google oder Apple) anzustoßen. sw.js zeigt sie dann an, auch bei geschlossener App.
   In der Nachricht selbst steht nichts, sie ist nur ein Anstoß. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, knopf } = Boulder.bau, { rufe } = Boulder.verbindung, uhr = ms => Boulder.zeit.uhr(new Date(ms).toISOString());
  const MINUTEN = 1, HALBER_TAG = 12 * 3600, NACHSEHEN = 10000, AUFGEBEN = 30 * 60000, LAGER = 'nachricht-boulder';
  const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const alsText = o => base64(new TextEncoder().encode(JSON.stringify(o)));

  /* Weist die App beim Nachrichtendienst aus (RFC 8292). Der geheime Schlüssel verlässt das Gerät nie. */
  async function anmeldung(schluessel, endpunkt, absender, jetzt = Date.now()) {
    const inhalt = `${alsText({ typ: 'JWT', alg: 'ES256' })}.${alsText({ aud: new URL(endpunkt).origin, exp: Math.floor(jetzt / 1000) + HALBER_TAG, sub: absender })}`;
    const unterschrift = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, schluessel.geheim, new TextEncoder().encode(inhalt));
    return `vapid t=${inhalt}.${base64(unterschrift)}, k=${base64(schluessel.offen)}`;
  }
  async function holeSchluessel(speicher) {
    const da = await speicher.einstellung('push'); if (da) return da;
    const paar = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const neu = { geheim: paar.privateKey, offen: new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey)) };
    await speicher.einstellung('push', neu);
    return neu;
  }

  async function sende(speicher) {
    /* Muss als Erstes kommen, sonst fragt das iPhone nicht */
    if (await Notification.requestPermission() !== 'granted') throw new Error('Benachrichtigungen sind nicht erlaubt. Erlaube sie in den Einstellungen des Handys für diese App und tippe dann noch einmal');
    const zugang = await speicher.einstellung('zugang'), schluessel = await holeSchluessel(speicher);
    const dienst = await Promise.race([navigator.serviceWorker.ready, new Promise((_, nein) => setTimeout(() => nein(new Error('Die App ist noch nicht fertig geladen. Schließe sie ganz und öffne sie noch einmal')), 10000))]);
    let abo;
    try {
      const alt = await dienst.pushManager.getSubscription(), k = alt?.options.applicationServerKey;
      if (alt && (!k || base64(k) !== base64(schluessel.offen))) await alt.unsubscribe();
      abo = await dienst.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluessel.offen });
    } catch (f) { throw new Error(`Das Handy konnte sich nicht für Nachrichten anmelden (${f.name}: ${f.message})`); }
    await caches.delete(LAGER);
    await rufe(zugang, 'nachricht_planen', { minuten: MINUTEN, endpunkt: abo.endpoint, anmeldung: await anmeldung(schluessel, abo.endpoint, location.origin) });
    const geplant = Date.now() + MINUTEN * 60000;
    await speicher.einstellung('testnachricht', geplant);
    return geplant;
  }

  /* Was aus der letzten Testnachricht geworden ist */
  async function stand(speicher) {
    const geplant = await speicher.einstellung('testnachricht'); if (!geplant) return null;
    const da = await (await caches.open(LAGER)).match('angekommen');
    if (da) return { text: `Angekommen um ${uhr(+await da.text())}. Hast du sie nicht gesehen, prüfe am Handy die Mitteilungen für diese App und „Nicht stören“`, fertig: true };
    const n = (await rufe(await speicher.einstellung('zugang'), 'nachricht_stand')).nachricht;
    if (n?.gesendet && !(n.code >= 200 && n.code < 300)) return { text: `Nicht verschickt (${n.code || 'Fehler'}): ${n.text || 'ohne Begründung'}. Schick mir diese Meldung`, fertig: true, fehler: true };
    const alt = Date.now() - geplant > AUFGEBEN;
    if (n?.gesendet) return { text: `Um ${uhr(n.gesendet)} verschickt, auf diesem Gerät aber noch nicht angekommen`, fertig: alt };
    return { text: alt ? 'Google hat die Nachricht nicht verschickt. Versuche es noch einmal' : `Unterwegs seit ${uhr(geplant - MINUTEN * 60000)}. Manchmal braucht Google ein paar Minuten länger. Du kannst die App jetzt schließen`, fertig: alt, fehler: alt };
  }

  function abschnitt(app) {
    if (location.protocol === 'file:' || !app.verbunden) return null; // am PC geht es nicht, ohne Google auch nicht
    const rahmen = (...teile) => el('section', { className: 'box', id: 'abschnitt-nachricht' }, el('h2', { className: 'h3' }, 'Benachrichtigungen'), teile);
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return rahmen(el('p', { className: 'sec' }, 'Hier gehen keine Benachrichtigungen. Auf dem iPhone brauchst du iOS 16.4 oder neuer und öffnest die App über das Symbol auf dem Home-Bildschirm'));

    const z = app.zustand.nachricht ||= { text: '', fehler: false, laeuft: false }, zeile = el('p', { id: 'nachrichtstand', role: 'status' }), los = knopf('Testnachricht senden', tippe, { id: 'testnachricht' });
    function male() { zeile.textContent = z.text; zeile.className = z.fehler ? 'fehler' : 'sec'; zeile.hidden = !z.text; los.disabled = z.laeuft; los.textContent = z.laeuft ? 'Wird vorbereitet' : 'Testnachricht senden'; }
    async function pruefe() {
      if (z.laeuft || !box.isConnected) return;
      let s; try { s = await stand(app.speicher); } catch (f) { s = { text: f.message, fehler: f.art !== 'netz' }; }
      if (!s || z.laeuft || !box.isConnected) return;
      Object.assign(z, { text: s.text, fehler: !!s.fehler }); male();
      if (!s.fertig && !document.hidden) setTimeout(pruefe, NACHSEHEN);
    }
    async function tippe() {
      if (z.laeuft) return;
      Object.assign(z, { laeuft: true, text: '', fehler: false }); male();
      try { await sende(app.speicher); } catch (f) { Object.assign(z, { text: f.message, fehler: true }); }
      z.laeuft = false; if (!box.isConnected) return app.zeichne();
      male(); if (!z.fehler) pruefe();
    }
    const box = rahmen(el('p', { className: 'sec' }, 'Die Testnachricht kommt nach etwa einer Minute. Warte, bis hier „Unterwegs“ steht, schließe dann die App und sperre das Handy'), zeile, el('div', { className: 'reihe' }, los));
    male(); setTimeout(() => { if (!z.fehler) pruefe(); });
    return box;
  }

  Boulder.nachricht = { abschnitt, anmeldung };
})();
