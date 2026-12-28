/* Verwaltung am Handy: eine Mitteilung, sobald jemand einen Code anfragt. Verschickt wird sie vom Google Script, angezeigt von verwaltung/sw.js.
   Ob dieses Gerät gemeint ist, weiß das Script: Es nennt den offenen Schlüssel des Geräts, das zuletzt eingeschaltet hat. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, melde } = Boulder.bau, N = Boulder.nachricht, AUFFUELLEN = 60 * 86400000;
  const rufe = async (app, daten) => (await Boulder.verbindung.rufe(await app.speicher.einstellung('zugang'), 'anfrage_melden', daten)).melden;
  const fehlertext = l => l && !(l.code >= 200 && l.code < 300) ? `Die letzte Mitteilung kam nicht durch (${l.code || 'Fehler'}): ${l.text || 'ohne Begründung'}. Schalte sie aus und wieder ein. Hilft das nicht, schick mir diese Meldung` : '';

  async function sende(app, mehr) {
    const { bis, ...v } = await N.vorrat(app.speicher), stand = await rufe(app, { ...v, ...mehr });
    await app.speicher.einstellung('anfrageMelden', stand.k === v.k ? { bis, endpunkt: v.endpunkt } : null);
    return stand;
  }
  async function schalte(app, an) {
    if (!an) { const stand = await rufe(app, { aus: true }); await app.speicher.einstellung('anfrageMelden', null); return stand; }
    await N.frageErlaubnis(); // muss nach dem Tipp als Erstes kommen
    await app.speicher.einstellung('anfrageProbe', Date.now());
    return sende(app, { probe: true });
  }

  /* Einmal je Öffnen: Vorrat auffüllen, bevor er knapp wird oder wenn sich das Handy neu angemeldet hat. Geht es schief, versucht es das nächste Öffnen. */
  let geprueft = false;
  async function pflege(app) {
    if (geprueft || !N.erlaubt()) return; geprueft = true;
    try {
      const da = await app.speicher.einstellung('anfrageMelden'); if (!da) return;
      const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (abo?.endpoint !== da.endpunkt || da.bis - Date.now() < AUFFUELLEN) await sende(app, { auffuellen: true });
    } catch (f) { if (f.art === 'netz' || f.art === 'beschaeftigt') geprueft = false; }
  }

  function abschnitt(app) {
    const z = app.zustand.personen; if (location.protocol === 'file:' || !z.liste) return null; // am PC geht es nicht
    const box = (...teile) => el('section', { className: 'box', id: 'abschnitt-melder' }, el('h2', { className: 'h3' }, 'Benachrichtigung'), teile);
    if (!N.moeglich) return box(el('p', { className: 'sec' }, 'Hier gehen keine Benachrichtigungen. Auf dem iPhone brauchst du iOS 16.4 oder neuer und öffnest die Verwaltung über das Symbol auf dem Home-Bildschirm'));
    if (!z.melden) return box(el('p', { className: 'sec' }, 'Dafür braucht es die neue Fassung vom Google Script'));
    const schalter = el('input', { type: 'checkbox', className: 'schieber', role: 'switch', id: 'melder', disabled: true }), stand = el('p', { id: 'melderstand', role: 'status', hidden: true });
    const zeige = (text, fehler) => { stand.textContent = text; stand.className = fehler ? 'fehler' : 'sec'; stand.hidden = !text; };
    N.offen(app.speicher).then(k => {
      const an = N.erlaubt() && !!k && z.melden.k === k; schalter.checked = an; schalter.disabled = !!z.schaltet;
      if (z.melderfehler) zeige(z.melderfehler, true); else if (an) zeige(fehlertext(z.melden.letzte), true); else if (z.melden.k) zeige('Gerade ist ein anderes Gerät eingeschaltet. Es bekommt dann keine Mitteilung mehr');
    });
    schalter.onchange = async () => {
      const an = schalter.checked; Object.assign(z, { schaltet: true, melderfehler: '' }); schalter.disabled = true; zeige('Einen Moment');
      try { z.melden = await schalte(app, an); melde(an ? 'Eingeschaltet, gleich kommt eine Probe' : 'Ausgeschaltet'); }
      catch (f) { z.melderfehler = f.art === 'format' ? 'Dafür braucht es die neue Fassung vom Google Script' : f.message; }
      z.schaltet = false; app.zeichne();
    };
    return box(el('label', { className: 'zeile' }, el('span', {}, 'Melden, wenn jemand einen Code anfragt'), schalter), stand);
  }

  Boulder.melder = { abschnitt, pflege };
})();
