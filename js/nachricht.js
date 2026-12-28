/* Benachrichtigungen aufs Handy: Testnachricht und Erinnerung an eine lange laufende Session.
   Die App bittet das Google Script, zu einer bestimmten Zeit den Nachrichtendienst des Handys (Google oder Apple) anzustoßen.
   sw.js zeigt sie dann an, auch bei geschlossener App. In der Nachricht selbst steht nichts, sie ist nur ein Anstoß. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, knopf, auswahl } = Boulder.bau, { rufe } = Boulder.verbindung, uhr = ms => Boulder.zeit.uhr(new Date(ms).toISOString());
  const MINUTEN = 1, HALBER_TAG = 12 * 3600, NACHSEHEN = 10000, AUFGEBEN = 30 * 60000, VERGESSEN = 60 * 60000, LAGER = 'nachricht-boulder';
  const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const alsText = o => base64(new TextEncoder().encode(JSON.stringify(o)));

  /* Weist die App beim Nachrichtendienst aus (RFC 8292). Der geheime Schlüssel verlässt das Gerät nie. */
  const inhalt = (endpunkt, absender, exp) => `${alsText({ typ: 'JWT', alg: 'ES256' })}.${alsText({ aud: new URL(endpunkt).origin, exp, sub: absender })}`;
  const unterschreibe = async (schluessel, text) => base64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, schluessel.geheim, new TextEncoder().encode(text)));
  async function anmeldung(schluessel, endpunkt, absender, jetzt = Date.now()) {
    const text = inhalt(endpunkt, absender, Math.floor(jetzt / 1000) + HALBER_TAG);
    return `vapid t=${text}.${await unterschreibe(schluessel, text)}, k=${base64(schluessel.offen)}`;
  }
  /* Anmeldungen für die nächsten gut 90 Tage, denn wann jemand einen Code anfragt, weiß niemand. Code.gs setzt sie mit denselben Zahlen wieder zusammen. */
  const ABSTAND = 22 * 3600, VORRAT = 100;
  async function vorrat(speicher, jetzt = Date.now()) {
    const { schluessel, endpunkt } = await abo(speicher), absender = location.origin, ab = Math.floor(jetzt / 1000) + ABSTAND;
    const alle = await Promise.all(Array.from({ length: VORRAT }, (_, i) => unterschreibe(schluessel, inhalt(endpunkt, absender, ab + i * ABSTAND))));
    return { endpunkt, absender, k: base64(schluessel.offen), ab, vorrat: alle.join(''), bis: (ab + (VORRAT - 1) * ABSTAND) * 1000 };
  }
  async function holeSchluessel(speicher) {
    const da = await speicher.einstellung('push'); if (da) return da;
    const paar = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const neu = { geheim: paar.privateKey, offen: new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey)) };
    await speicher.einstellung('push', neu);
    return neu;
  }

  const moeglich = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const erlaubt = () => location.protocol !== 'file:' && moeglich && Notification.permission === 'granted';
  /* Muss nach einem Tipp als Erstes kommen, sonst fragt das iPhone nicht */
  async function frageErlaubnis() {
    if (await Notification.requestPermission() !== 'granted') throw new Error('Benachrichtigungen sind nicht erlaubt. Erlaube sie in den Einstellungen des Handys für diese App und tippe dann noch einmal');
  }
  /* Meldet dieses Gerät beim Nachrichtendienst an */
  async function abo(speicher) {
    const schluessel = await holeSchluessel(speicher);
    const dienst = await Promise.race([navigator.serviceWorker.ready, new Promise((_, nein) => setTimeout(() => nein(new Error('Die App ist noch nicht fertig geladen. Schließe sie ganz und öffne sie noch einmal')), 10000))]);
    if (dienst.scope !== new URL('./', location.href).href) throw new Error('Die App ist noch nicht fertig geladen. Schließe sie ganz und öffne sie noch einmal'); // sonst wäre es die andere App
    let da;
    try {
      da = await dienst.pushManager.getSubscription(); const k = da?.options.applicationServerKey;
      if (k && base64(k) !== base64(schluessel.offen)) { await da.unsubscribe(); da = null; }
      da ||= await dienst.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluessel.offen });
    } catch (f) { throw new Error(`Das Handy konnte sich nicht für Nachrichten anmelden (${f.name}: ${f.message})`); }
    return { schluessel, endpunkt: da.endpoint };
  }
  /* Wohin das Script den Anstoß schickt und womit es sich dort ausweist */
  async function adresse(speicher) {
    const { schluessel, endpunkt } = await abo(speicher);
    return { endpunkt, anmeldung: await anmeldung(schluessel, endpunkt, location.origin) };
  }

  async function sende(speicher) {
    await frageErlaubnis();
    const zugang = await speicher.einstellung('zugang'), ziel = await adresse(speicher);
    await caches.delete(LAGER);
    await rufe(zugang, 'nachricht_planen', { minuten: MINUTEN, ...ziel });
    const geplant = Date.now() + MINUTEN * 60000;
    await speicher.einstellung('testnachricht', geplant);
    return geplant;
  }

  /* ---------- Erinnerung ---------- */

  const VORGABE = 120, WAHL = [[0, 'Nicht erinnern'], [60, 'Nach 1 Stunde'], [90, 'Nach 1,5 Stunden'], [120, 'Nach 2 Stunden'], [150, 'Nach 2,5 Stunden'], [180, 'Nach 3 Stunden'], [240, 'Nach 4 Stunden']];
  let plant = null, nochmal = false, erneut = 0, gemeldet = '';

  /* Bestellt die Erinnerung für die laufende Session oder sagt sie ab. Darf jederzeit aufgerufen werden und fragt Google nur, wenn sich etwas geändert hat.
     erinnerungGeplant: { marke, session, faellig, minuten } liest auch sw.js */
  async function einPlan(app) {
    const { speicher } = app, zugang = await speicher.einstellung('zugang'); if (!zugang || !erlaubt()) return;
    const minuten = await speicher.einstellung('erinnerung') ?? VORGABE, s = minuten && Boulder.sessions.laufende({ sessions: await speicher.alle('Sessions') })[0];
    const da = await speicher.einstellung('erinnerungGeplant'), marke = s ? [s.id, s.start, minuten].join('|') : '', faellig = s ? Boulder.zeit.ms(s.start) + minuten * 60000 : 0, rest = faellig - Date.now();
    if (marke === (da?.marke || '')) return;
    if (marke && rest > 0) {
      const { letzte } = await rufe(zugang, 'erinnerung_planen', { session: s.id, minuten: Math.max(1, rest / 60000), ...await adresse(speicher) });
      await speicher.einstellung('erinnerungGeplant', { marke, session: s.id, faellig, minuten });
      await speicher.einstellung('erinnerungFehler', letzte?.gesendet && !(letzte.code >= 200 && letzte.code < 300) ? `Die letzte Erinnerung kam nicht durch (${letzte.code || 'Fehler'}): ${letzte.text || 'ohne Begründung'}. Schick mir diese Meldung` : '');
    } else if (da) {
      await rufe(zugang, 'erinnerung_absagen');
      await speicher.einstellung('erinnerungGeplant', null);
    }
  }
  function plane(app) {
    if (plant) { nochmal = true; return plant; }
    clearTimeout(erneut);
    plant = (async () => {
      do {
        nochmal = false;
        try { await einPlan(app); }
        catch (f) {
          /* Ohne Netz versucht es die App wieder, spätestens nach dem nächsten Abgleich */
          if (f.art === 'netz' || f.art === 'beschaeftigt') { if (navigator.onLine) erneut = setTimeout(() => plane(app), 20000); }
          else { await app.speicher.einstellung('erinnerungFehler', f.message); if (gemeldet !== f.message) { gemeldet = f.message; Boulder.bau.melde('Erinnerung nicht geplant: ' + f.message); } }
        }
      } while (nochmal);
      zeigeStand(app);
    })().finally(() => { plant = null; });
    return plant;
  }
  async function zeigeStand(app) {
    const da = await app.speicher.einstellung('erinnerungGeplant'), fehler = await app.speicher.einstellung('erinnerungFehler'), e = document.getElementById('erinnerungstand'); if (!e) return;
    e.textContent = fehler || (da && da.faellig > Date.now() ? `Die nächste kommt um ${uhr(da.faellig)}` : ''); e.className = fehler ? 'fehler' : 'sec'; e.hidden = !e.textContent;
  }

  /* ---------- Testnachricht ---------- */

  /* Was aus der letzten Testnachricht geworden ist */
  async function stand(speicher) {
    const geplant = await speicher.einstellung('testnachricht'); if (!geplant || Date.now() - geplant > VERGESSEN) return null;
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
    if (!moeglich) return rahmen(el('p', { className: 'sec' }, 'Hier gehen keine Benachrichtigungen. Auf dem iPhone brauchst du iOS 16.4 oder neuer und öffnest die App über das Symbol auf dem Home-Bildschirm'));

    if (!erlaubt()) {
      const fehler = el('p', { className: 'fehler', role: 'alert' });
      return rahmen(el('p', { className: 'sec' }, 'Die App kann dich erinnern, wenn eine Session schon lange läuft'), fehler, el('div', { className: 'reihe' }, knopf('Erinnerung einschalten', async () => {
        try { await frageErlaubnis(); } catch (f) { fehler.textContent = f.message; return; }
        app.zeichne(); plane(app);
      }, { id: 'einschalten' })));
    }

    const platz = el('div'), hinweis = el('p', { id: 'erinnerungstand', hidden: true });
    app.speicher.einstellung('erinnerung').then(m => { platz.replaceWith(auswahl('An eine laufende Session erinnern', WAHL, m ?? VORGABE, async w => { await app.speicher.einstellung('erinnerung', +w); plane(app); }, { id: 'erinnerung' })); zeigeStand(app); });
    const z = app.zustand.nachricht ||= { text: '', fehler: false, laeuft: false }, zeile = el('p', { id: 'nachrichtstand', role: 'status' }), los = knopf('Testnachricht senden', tippe, { id: 'testnachricht', className: 'link' });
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
    const box = rahmen(platz, hinweis, zeile, el('div', { className: 'reihe' }, los));
    male(); setTimeout(() => { if (!z.fehler) pruefe(); });
    return box;
  }

  Boulder.nachricht = { abschnitt, anmeldung, plane, vorrat, frageErlaubnis, erlaubt, moeglich, offen: async speicher => { const s = await speicher.einstellung('push'); return s ? base64(s.offen) : ''; } };
})();
