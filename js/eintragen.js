/* Versuche an einer Route oder den Wert einer Übung eintragen. Gespeichert wird erst mit „Hinzufügen“. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, schriftAuf, knopf, feld, auswahl } = Boulder.bau, S = Boulder.sessions, R = Boulder.routen;
  const leer = () => ({ tab: 'route', farbe: '', grad: '', route: '', versuche: 1, ergebnis: '', uebung: '', wert: '', ziele: null, mehr: false, meldung: null });

  /* Läuft eine Session, ist sie gewählt, sonst die neueste. Solange ein vergessenes Stopp ungeklärt ist, keine. */
  function ziele(app) {
    const e = app.zustand.eintrag, da = S.waehlbare(app.daten).map(s => s.id);
    if (e.ziele) return e.ziele.filter(id => da.includes(id));
    return S.fragen(app.daten, app.zustand.nochBis)[0]?.art === 'lange' ? [] : da.slice(0, 1);
  }
  function uebungen(app) { const e = app.zustand.eintrag; return R.sortiert(app.daten.uebungen).filter(u => !u.ausgeblendet || u.id === e.uebung); }

  /* Geflasht heißt: beim allerersten Versuch geschafft. Das geht nur ohne frühere Versuche und nur in einer Session. */
  const kannFlash = (app, route, sessions) => sessions.length < 2 && !(route && R.stand(app.daten).get(route.id).sessions.size);
  /* Ohne eigene Wahl gilt der erste Versuch als Flash, denn genau das ist einer */
  const ergebnis = (e, flash) => ['offen', 'geschafft'].includes(e.ergebnis) ? e.ergebnis : flash && e.versuche === 1 ? 'flash' : 'geschafft';

  /* Alles, was gerade gewählt ist, und was noch fehlt */
  function auswertung(app) {
    const e = app.zustand.eintrag, s = ziele(app), passende = S.routenFuer(app.daten, { farbe: e.farbe, grad: e.grad, sessions: s });
    const alleUebungen = uebungen(app), route = passende.find(r => r.id === e.route), uebung = alleUebungen.find(u => u.id === e.uebung) || alleUebungen[0], wert = S.zahl(e.wert), flash = kannFlash(app, route, s), erg = ergebnis(e, flash);
    const fehlt = [...(e.tab === 'route' ? [!route && 'Route'] : [!uebung && 'Übung', uebung && !wert && uebung.einheit]), !s.length && 'Session'].filter(Boolean);
    const was = e.tab === 'route' ? route && [Boulder.wand.name(app.daten, route), ...(erg === 'flash' ? ['geflasht'] : [S.versuche(e.versuche), erg === 'offen' ? 'noch offen' : 'geschafft'])].join(', ') : uebung && wert && `${uebung.name} ${S.wert(uebung, wert)}`;
    return { sessions: s, passende, route, uebung, wert, fehlt, was, flash, erg };
  }

  const fuegeHinzu = app => app.einmal(async () => {
    const e = app.zustand.eintrag, a = auswertung(app); if (a.fehlt.length) return;
    const alt = e.tab === 'uebung' && S.rekord(app.daten, a.uebung.id);
    const r = e.tab === 'route' ? await S.trageEin(app.speicher, 'Begehungen', a.sessions, { route: a.route.id, versuche: e.versuche, geschafft: a.erg !== 'offen', flash: a.erg === 'flash' ? true : a.erg === 'geschafft' && e.versuche === 1 ? false : null })
      : await S.trageEin(app.speicher, 'Uebungseintraege', a.sessions, { uebung: a.uebung.id, wert: a.wert });
    Object.assign(e, { route: '', versuche: 1, ergebnis: '', wert: '' }); const w = document.getElementById('wert'); if (w) w.value = '';
    e.meldung = null; await app.neu(); document.querySelector('.match')?.scrollTo({ left: 0, behavior: 'instant' });
    e.meldung = { text: alt && a.wert > alt.wert ? `Neuer Rekord: ${a.was}` : a.was, zurueck: () => app.einmal(async () => { await r.zurueck(); e.meldung = null; await app.neu(); }) };
    app.maleBalken();
  });

  /* Steht immer am unteren Rand: was gespeichert wird und der Knopf dazu. Direkt nach dem Hinzufügen steht dort, was gespeichert wurde. */
  function leiste(app) {
    const a = auswertung(app), m = app.zustand.eintrag.meldung, wo = app.daten.sessions.filter(s => a.sessions.includes(s.id)).map(Boulder.sessionseite.name);
    return el('div', { className: 'balken dazu' }, m ? el('div', { className: 'reihe gespeichert' }, symbol('haken'), el('p', { role: 'status' }, el('span', { className: 'vh' }, 'Hinzugefügt: '), m.text), knopf('Rückgängig', m.zurueck, { className: 'link' })) : el('p', { className: 'sec' }, a.fehlt.length ? `Es fehlt noch: ${a.fehlt.join(' und ')}` : `${a.was}. ${wo.length > 1 ? wo.length + ' Sessions' : wo[0]}`),
      knopf('Hinzufügen', () => fuegeHinzu(app), { className: 'btn p voll', id: 'dazu', disabled: a.fehlt.length > 0 }));
  }

  /* Route mit Foto zum Antippen */
  function kachel(app, r, gewaehlt, onclick, vorsilbe = 'm-') {
    const { daten } = app, foto = Boulder.wand.fotosVon(daten, r.id)[0], f = el('div', { className: 'foto' + (foto ? '' : ' keins') }, foto ? el('img', { alt: '' }) : symbol('kamera'));
    if (foto) app.bilder.setze(f.firstChild, foto);
    return el('button', { type: 'button', id: vorsilbe + r.id, 'aria-pressed': String(gewaehlt), 'aria-label': `${Boulder.wand.name(daten, r)}, Schwierigkeit ${r.schwierigkeit}`, onclick },
      f, el('span', { className: 'reihe' }, griff(Boulder.wand.farbwerte(daten, r), 20), el('span', { className: 'grad' }, String(r.schwierigkeit))), el('span', { className: 'kurz mut' }, daten.orte.find(o => o.id === r.ort)?.name || 'Ohne Ort'));
  }

  function seite(app) {
    const { daten, zustand } = app, e = zustand.eintrag, a = auswertung(app), istRoute = e.tab === 'route', setze = neu => { Object.assign(e, neu, { meldung: null }); app.zeichne(); };
    const farbe = istRoute && a.route && Boulder.wand.farbwerte(daten, a.route)[0], vorn = farbe && schriftAuf(farbe);
    const zweier = (id, werte, wert, wahl) => el('div', { className: 'reiter' }, werte.map(([w, t]) => el('button', { type: 'button', id: id + w, 'aria-pressed': String(w === wert), onclick: () => wahl(w) }, t)));

    const kopf = el('div', { className: 'feldkopf flach', style: farbe ? `--h:${farbe};--o:${vorn};--ob:${vorn === '#ffffff' ? '#171717' : '#ffffff'}` : null }, el('h1', { className: 'vh' }, 'Eintragen'),
      el('div', { className: 'reihe' }, istRoute && a.route && el('span', { className: 'riese' }, String(a.route.schwierigkeit)), Boulder.sessionseite.lauf(app)));

    const filter = e.farbe || e.grad;
    const teilRoute = () => [
      el('div', { className: 'f2' }, auswahl('Farbe', [['', 'Alle'], ...R.sortiert(daten.farben).map(f => [f.id, f.name])], e.farbe, w => setze({ farbe: w }), { id: 'eintragfarbe', farbe: daten.farben.find(f => f.id === e.farbe)?.farbwert }),
        auswahl('Schwierigkeit', [['', 'Alle'], ...app.GRADE], e.grad, w => setze({ grad: w }), { id: 'eintraggrad' })),
      a.passende.length ? el('div', {}, el('span', { className: 'lab' }, 'Welche Route?'), el('div', { className: 'match' }, a.passende.map(r => kachel(app, r, a.route === r, () => setze({ route: a.route === r ? '' : r.id })))))
        : el('div', { className: 'leer' }, el('p', {}, filter ? 'Keine Route passt zu dieser Auswahl' : 'Noch keine Route. Neue Routen kommen aus der Verwaltung'), filter && knopf('Filter zurücksetzen', () => setze({ farbe: '', grad: '' }))),
      el('div', { className: 'zaehler' }, knopf('', () => setze({ versuche: e.versuche - 1 }), { id: 'weniger', 'aria-label': 'Ein Versuch weniger', disabled: e.versuche < 2 }, 'minus'), el('p', { className: 'grad', 'aria-live': 'polite' }, S.versuche(e.versuche)),
        knopf('', () => setze({ versuche: e.versuche + 1 }), { id: 'mehr', 'aria-label': 'Ein Versuch mehr', disabled: e.versuche > 98 }, 'plus')),
      el('div', {}, el('span', { className: 'lab' }, 'Ergebnis'), el('div', { className: 'reiter drei' }, [['flash', 'Geflasht'], ['geschafft', 'Geschafft'], ['offen', 'Noch offen']].map(([w, t]) => el('button', { type: 'button', id: 'ergebnis-' + w, 'aria-pressed': String(w === a.erg), disabled: w === 'flash' && !a.flash, onclick: () => setze({ ergebnis: w, ...(w === 'flash' && { versuche: 1 }) }) }, t))),
        !a.flash && el('p', { className: 'mut' }, a.sessions.length > 1 ? 'Geflasht geht nur in einer einzelnen Session' : 'Geflasht geht nur beim allerersten Versuch, hier hast du schon welche'))
    ];

    const teilUebung = () => {
      if (!a.uebung) return [el('div', { className: 'leer' }, el('p', {}, 'Noch keine Übung. Lege in der Verwaltung eine an, zum Beispiel Klimmzüge. Dann hältst du hier deine Werte fest'))];
      const best = S.rekord(daten, a.uebung.id), wert = el('input', { className: 'inp', id: 'wert', inputmode: 'decimal', autocomplete: 'off', value: e.wert, enterKeyHint: 'done', oninput: () => { e.wert = wert.value; e.meldung = null; app.maleBalken(); } });
      return [el('form', { className: 'f2', noValidate: true, onsubmit(ev) { ev.preventDefault(); fuegeHinzu(app); } },
        auswahl('Übung', uebungen(app).map(u => [u.id, u.name]), a.uebung.id, w => setze({ uebung: w }), { id: 'uebung' }), feld(a.uebung.einheit, wert)),
        el('p', { className: 'sec' }, best ? `Rekord: ${S.wert(a.uebung, best.wert)} am ${Boulder.zeit.kurz(daten.sessions.find(s => s.id === best.session).start)}` : 'Noch kein Wert eingetragen')];
    };

    const alle = S.waehlbare(daten), zeigen = alle.filter((s, i) => i < (e.mehr ? 12 : 3) || a.sessions.includes(s.id));
    const wohin = el('div', {}, el('span', { className: 'lab' }, 'Session'), alle.length ? el('div', { className: 'reihe umbruch' },
      zeigen.map(s => el('button', { type: 'button', id: 'ziel-' + s.id, className: 'chip', 'aria-pressed': String(a.sessions.includes(s.id)), onclick: () => setze({ ziele: a.sessions.includes(s.id) ? a.sessions.filter(x => x !== s.id) : [...a.sessions, s.id] }) }, Boulder.sessionseite.name(s))),
      !e.mehr && alle.length > zeigen.length && knopf('Ältere', () => setze({ mehr: true }), { className: 'link' }))
      : el('div', { className: 'leer' }, el('p', {}, 'Noch keine Session. Starte oben eine oder trage eine nach'), knopf('Session nachtragen', () => Boulder.sessionseite.fenster(app, 'nachtragen'))));

    return el('div', { className: 'formular' }, kopf, Boulder.sessionseite.fragebox(app), zweier('tab-', [['route', 'Route'], ['uebung', 'Übung']], e.tab, tab => setze({ tab })), istRoute ? teilRoute() : teilUebung(), wohin,
      el('div', { className: 'zumzettel' }, knopf('Notizen vom Zettel übertragen', () => app.geheZu({ seite: 'zettel' }), { className: 'link', id: 'zumzettel' }, 'stift'), app.statuszeile()));
  }

  /* Von einer Routenseite oder nach dem Nachtragen hierher */
  function oeffne(app, { route = '', ziele: z = null }) {
    Object.assign(app.zustand.eintrag, leer(), { route, ziele: z });
    app.geheTab('eintragen');
    document.getElementById('m-' + route)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' });
  }

  Boulder.eintragen = { seite, leiste, leer, oeffne, kachel };
})();
