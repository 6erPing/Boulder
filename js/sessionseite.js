/* Sessions: Liste, Leiste mit Start und Stopp, Fragen der App und alle Fenster zum Nachtragen, Planen und Ändern */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, knopf, feld, auswahl, heute, frage, melde } = Boulder.bau, S = Boulder.sessions, Z = Boulder.zeit, R = Boulder.routen;
  const SCHRITT = 20;

  const name = s => s.status === 'laeuft' ? 'Laufende Session' : Z.kurz(s.start);
  const wann = s => [Z.kurz(s.start), Z.spanne(s)].filter(Boolean).join(', ');
  const eintraegeText = n => n === 1 ? '1 Eintrag' : `${n} Einträge`;

  /* ---------- Starten und stoppen ---------- */

  const starte = (app, geplant) => app.einmal(async () => {
    const r = await S.starte(app.speicher, { ...app.daten, sessions: await app.speicher.alle('Sessions') }, geplant);
    app.zustand.eintrag.ziele = null; await app.neu();
    if (r) melde('Session gestartet', 'Rückgängig', async () => { await r.zurueck(); app.neu(); });
  });
  /* Nach mehr als sechs Stunden war „Stopp“ wohl vergessen, dann fragt die App nach dem echten Ende */
  const stoppe = (app, s) => Date.now() - Z.ms(s.start) > S.ZU_LANG ? fenster(app, 'ende', s) : app.einmal(async () => {
    const f = await S.stoppe(app.speicher, s.id);
    app.zustand.eintrag.ziele = null; await app.neu();
    melde(`Session beendet nach ${Z.dauer(Z.minuten(Z.ms(f.start), Z.ms(f.ende)))}`, 'Rückgängig', async () => { await app.speicher.speichere('Sessions', { id: s.id, status: 'laeuft', ende: null }); app.neu(); });
  });

  /* Zahl der Minuten läuft über app.js weiter */
  const uhrzeile = s => el('span', { 'data-seit': Z.ms(s.start) }, Z.dauer(Z.minuten(Z.ms(s.start), Date.now())));
  function lauf(app) {
    const s = S.laufende(app.daten)[0], zuletzt = S.waehlbare(app.daten)[0];
    return [
      el('div', { className: s ? 'lauftext an' : 'lauftext' }, el('p', { className: 'h3' }, s ? 'Session läuft' : 'Keine Session aktiv'),
        s ? el('p', {}, `seit ${Z.datum(s.start) === heute() ? Z.uhr(s.start) : wann(s).replace('ab ', '')}, `, uhrzeile(s)) : zuletzt && el('p', {}, `Zuletzt ${Z.kurz(zuletzt.start)}`)),
      s ? knopf('Stopp', () => stoppe(app, s), { className: 'btn', id: 'laufknopf' }, 'stopp') : knopf('Start', () => starte(app), { className: 'btn p', id: 'laufknopf' }, 'start')
    ];
  }
  const leiste = app => el('div', { className: 'balken lauf' }, lauf(app));

  /* ---------- Was die App wissen will ---------- */

  function fragebox(app) {
    const f = S.fragen(app.daten, app.zustand.nochBis)[0]; if (!f) return null;
    const s = f.sessions[0], box = (titel, text, ...rest) => el('section', { className: 'box frage-' + f.art }, el('div', {}, el('h2', { className: 'h3' }, titel), el('p', { className: 'sec' }, text)), rest);
    const absagen = () => app.einmal(async () => { await app.speicher.speichere('Sessions', { id: s.id, status: 'abgesagt' }); await app.neu(); melde('Session abgesagt', 'Rückgängig', async () => { await app.speicher.speichere('Sessions', { id: s.id, status: 'geplant' }); app.neu(); }); });
    if (f.art === 'lange') return box('Läuft diese Session noch?', `Gestartet ${wann(s).replace('ab ', '')}`, el('div', { className: 'zwei' },
      knopf('Läuft noch', async () => { app.zustand.nochBis = { [s.id]: Date.now() + S.ZU_LANG }; await app.speicher.einstellung('nochBis', app.zustand.nochBis); app.zeichne(); }), knopf('Ende eintragen', () => fenster(app, 'ende', s), { className: 'btn p' })));
    if (f.art === 'zwei') return box('Es laufen zwei Sessions. Welche bleibt?', 'Die Einträge der anderen ziehen mit um', el('ul', { className: 'verwaltung' }, f.sessions.map(x => el('li', {},
      el('span', { className: 'name' }, `Seit ${Z.datum(x.start) === heute() ? Z.uhr(x.start) : wann(x).replace('ab ', '')}, ${eintraegeText(S.anzahl(app.daten, x.id))}`),
      knopf('Behalten', () => app.einmal(async () => { await S.behalte(app.speicher, app.daten, x.id); app.zustand.eintrag.ziele = null; await app.neu(); melde('Sessions zusammengelegt'); }), { className: 'btn s' })))));
    if (f.art === 'heute') return box('Heute geplant', wann(s), el('div', { className: 'zwei' }, knopf('Absagen', absagen), knopf('Bestätigen und starten', () => starte(app, s), { className: 'btn p' })));
    return box('Warst du bouldern?', `Geplant war ${wann(s)}`, el('div', { className: 'zwei' }, knopf('Nein', absagen), knopf('Ja, eintragen', () => fenster(app, 'war', s), { className: 'btn p' })));
  }

  /* ---------- Fenster ---------- */

  /* art: nachtragen, planen, aendern, ende (vergessenes Stopp), war (geplanter Tag ist vorbei) */
  async function fenster(app, art, s) {
    const { daten, speicher } = app, laeuft = art === 'aendern' && s.status === 'laeuft', planen = art === 'planen' || (art === 'aendern' && s.status === 'geplant');
    const letzter = art === 'ende' && S.letzterEintrag(daten, s.id), ende = letzter > Z.ms(s?.start) ? new Date(letzter).toISOString() : s?.ende;
    const zeit = (id, text, wert) => feld(text, el('input', { className: 'inp', type: 'time', id, value: wert }));
    const tag = el('input', { className: 'inp', type: 'date', id: 'sessiontag', value: s ? Z.datum(s.start) : heute() }), wert = id => document.getElementById(id)?.value || '';
    const optional = art === 'ende' ? '' : ', optional';
    let z = null;
    function pruefe() {
      z = Z.baue(tag.value, wert('von'), wert('bis'));
      if (z.fehler) return z.fehler;
      if ((art === 'ende' && !z.ende) || (laeuft && !Z.uhr(z.start))) return laeuft ? 'Gib ein, seit wann sie läuft' : 'Gib ein, wann Schluss war';
      if (planen) return Z.datum(z.start) < heute() ? 'Dieser Tag ist schon vorbei. Nimm dafür Nachtragen' : '';
      if (Z.ms(z.start) > Date.now()) return art === 'nachtragen' ? 'Das liegt in der Zukunft. Nimm dafür Planen' : 'Das liegt in der Zukunft';
      return Z.ms(z.ende) > Date.now() ? 'Das Ende liegt in der Zukunft' : '';
    }
    const n = s ? S.anzahl(daten, s.id) : 0;
    const antwort = await frage({
      titel: { nachtragen: 'Session nachtragen', planen: 'Session planen', ende: 'Wann war Schluss?', war: 'Wann warst du da?' }[art] || `${name(s)} ändern`,
      felder: [feld('Datum', tag), el('div', { className: 'f2' }, zeit('von', 'Von' + (laeuft ? '' : optional), Z.uhr(s?.start)), !laeuft && zeit('bis', 'Bis' + optional, Z.uhr(ende)))],
      ja: { nachtragen: 'Hinzufügen', planen: 'Planen' }[art] || 'Speichern', pruefe, mehr: art !== 'aendern' ? [] : planen ? [['absagen', 'Absagen']] : [['loeschen', 'Löschen']]
    });
    if (!antwort) return;
    if (antwort === 'loeschen' && await frage({ titel: 'Session löschen?', text: `${name(s)} verschwindet${n ? ` mit ${eintraegeText(n).replace('Einträge', 'Einträgen')}` : ''}. Die Routen bleiben`, ja: 'Endgültig löschen' }) !== 'ja') return;
    await app.einmal(async () => {
      if (antwort === 'loeschen') await S.loesche(speicher, daten, s.id);
      else if (antwort === 'absagen') await speicher.speichere('Sessions', { id: s.id, status: 'abgesagt' });
      else await speicher.speichere('Sessions', { id: s?.id || Boulder.speicher.neueId(), status: art === 'aendern' ? s.status : planen ? 'geplant' : 'fertig', start: z.start, ende: z.ende }).then(neu => { s = neu; });
      app.zustand.eintrag.ziele = null; await app.neu();
      if (art === 'nachtragen' || art === 'war') melde(`${Z.kurz(s.start)} hinzugefügt`, ...(app.art === 'boulder' ? ['Versuche eintragen', () => Boulder.eintragen.oeffne(app, { ziele: [s.id] })] : []));
      else melde(antwort === 'loeschen' ? 'Session gelöscht' : antwort === 'absagen' ? 'Session abgesagt' : art === 'planen' ? `Geplant für ${wann(s)}` : 'Session geändert');
    });
  }

  /* Versuche an einer Route in einer Session berichtigen. v kommt aus Boulder.routen.stand */
  async function versucheFenster(app, v) {
    const s = app.daten.sessions.find(x => x.id === v.session), r = app.daten.routen.find(x => x.id === v.route); const start = new Map(app.daten.sessions.map(x => [x.id, Z.ms(x.start)])), erste = ![...R.stand(app.daten).get(v.route).sessions.values()].some(x => x !== v && start.get(x.session) < start.get(v.session));
    let ok = !v.geschafft ? '' : erste && v.versuche === 1 && v.flash !== false ? 'flash' : 'ja';
    const n = el('input', { className: 'inp', id: 'anzahl', type: 'number', min: 1, max: 99, inputmode: 'numeric', value: v.versuche });
    const antwort = await frage({
      titel: 'Versuche ändern', text: `${Boulder.wand.name(app.daten, r)}, ${name(s)}`, ja: 'Speichern', mehr: [['loeschen', 'Löschen']],
      felder: [el('div', { className: 'f2' }, feld('Versuche', n), auswahl('Ergebnis', [...(erste ? [['flash', 'Geflasht']] : []), ['ja', 'Geschafft'], ['', 'Noch offen']], ok, w => { ok = w; if (w === 'flash') n.value = 1; }, { id: 'ergebnis' }))],
      pruefe: () => !/^[1-9]\d?$/.test(n.value) ? 'Gib eine Zahl von 1 bis 99 ein' : ok === 'flash' && +n.value > 1 ? 'Geflasht heißt beim ersten Versuch. Wähle sonst „Geschafft“' : ''
    });
    if (!antwort) return;
    await app.einmal(async () => {
      if (antwort === 'ja') await S.aendereVersuche(app.speicher, v.ids, { versuche: +n.value, geschafft: !!ok, flash: ok === 'flash' ? true : ok && +n.value === 1 ? false : null });
      else for (const id of v.ids) await app.speicher.loesche('Begehungen', id);
      await app.neu();
      if (antwort === 'ja') melde('Versuche geändert');
      else melde('Versuche gelöscht', 'Rückgängig', async () => { for (const id of v.ids) await app.speicher.speichere('Begehungen', { id, geloescht: false }); app.neu(); });
    });
  }

  async function uebungFenster(app, u) {
    const ueb = app.daten.uebungen.find(x => x.id === u.uebung), w = el('input', { className: 'inp', id: 'uebungswert', inputmode: 'decimal', autocomplete: 'off', value: String(u.wert).replace('.', ',') });
    const antwort = await frage({ titel: `${ueb?.name || 'Übung'} ändern`, felder: [feld(ueb?.einheit || 'Wert', w)], ja: 'Speichern', mehr: [['loeschen', 'Löschen']], pruefe: () => S.zahl(w.value) ? '' : 'Gib eine Zahl über 0 ein' });
    if (!antwort) return;
    await app.einmal(async () => {
      if (antwort === 'ja') await app.speicher.speichere('Uebungseintraege', { id: u.id, wert: S.zahl(w.value) }); else await app.speicher.loesche('Uebungseintraege', u.id);
      await app.neu();
      if (antwort === 'ja') melde('Eintrag geändert'); else melde('Eintrag gelöscht', 'Rückgängig', async () => { await app.speicher.speichere('Uebungseintraege', { id: u.id, geloescht: false }); app.neu(); });
    });
  }

  /* ---------- Liste ---------- */

  /* mehr: { versuch(v), uebung(u), dazu } ersetzt in der Verwaltung, was ein Tipp öffnet, und bringt Knöpfe zum Hinzufügen mit */
  function zeile(app, s, mehr = {}) {
    const { daten } = app, laeuft = s.status === 'laeuft', stand = R.stand(daten), uebungen = S.eintraege(daten, s.id).uebungen;
    const routen = daten.routen.map(r => [r, stand.get(r.id).sessions.get(s.id)]).filter(x => x[1]).sort((a, b) => a[1].ids[0].localeCompare(b[1].ids[0]));
    const rechts = laeuft ? el('span', {}, 'läuft, ', uhrzeile(s)) : s.status === 'geplant' ? 'geplant' : uhr2(s);
    return el('section', { className: 'tagzeile', id: 's-' + s.id }, el('div', {}, el('div', { className: 'gross' }, String(+Z.datum(s.start).slice(8))), el('div', { className: 'mut' }, Z.wochentag(s.start))),
      el('div', {}, el('div', { className: 'reihe sec' }, el('span', { className: 'dehnt' }, laeuft ? 'seit ' + Z.uhr(s.start) : Z.spanne(s) || 'Ohne Uhrzeit'), el('span', {}, rechts),
        el('button', { type: 'button', className: 'eck', id: 'stift-' + s.id, 'aria-label': `${name(s)} ändern`, onclick: () => fenster(app, 'aendern', s) }, symbol('stift'))),
        routen.map(([r, v]) => el('button', { type: 'button', className: 'versuch', id: `v-${s.id}-${r.id}`, onclick: () => mehr.versuch ? mehr.versuch(v) : app.oeffneRoute(r.id) }, griff(Boulder.wand.farbwerte(daten, r)),
          el('span', { className: 'kurz' }, Boulder.wand.name(daten, r), el('span', { className: 'mut' }, ` ${r.schwierigkeit}`)), el('span', { className: 'sec' }, S.versuche(v.versuche)), el('span', { className: 'ergebnis' }, v.geschafft && symbol('haken'), el('span', { className: 'vh' }, v.geschafft ? 'geschafft' : 'offen')))),
        uebungen.length > 0 && el('div', { className: 'uebungen' }, uebungen.map(u => { const x = daten.uebungen.find(y => y.id === u.uebung); return knopf(`${x?.name || 'Übung'} ${S.wert(x, u.wert)}`, () => (mehr.uebung || (x => uebungFenster(app, x)))(u), { className: 'link', id: 'u-' + u.id }); })),
        s.status !== 'geplant' && !routen.length && !uebungen.length && el('p', { className: 'mut' }, 'Noch nichts eingetragen'),
        mehr.dazu && el('div', { className: 'reihe umbruch zusatz' }, mehr.dazu)));
  }
  const uhr2 = s => Z.uhr(s.ende) ? Z.dauer(Z.minuten(Z.ms(s.start), Z.ms(s.ende))) : '';

  function seite(app) {
    const { daten, zustand: z } = app, f = S.fragen(daten, z.nochBis)[0], gefragt = ['heute', 'vorbei'].includes(f?.art) ? f.sessions[0].id : '';
    const geplant = S.geplante(daten).filter(s => s.id !== gefragt), alle = S.waehlbare(daten), zeigen = alle.slice(0, z.sessionzahl ||= SCHRITT);
    const monate = []; for (const s of zeigen) { const m = Z.monat(s.start); if (monate.at(-1)?.m !== m) monate.push({ m, l: [] }); monate.at(-1).l.push(s); }
    return el('div', { className: 'sessions' },
      el('div', { className: 'wandkopf' }, el('div', {}, el('h1', { className: 'h' }, 'Sessions'), app.statuszeile()),
        el('div', { className: 'aktionen' }, knopf('Planen', () => fenster(app, 'planen'), { className: 'btn s' }), knopf('Nachtragen', () => fenster(app, 'nachtragen'), { className: 'btn s' }, 'plus'))),
      fragebox(app),
      geplant.length > 0 && el('div', { className: 'monat' }, el('h2', { className: 'h3' }, 'Geplant'), geplant.map(s => zeile(app, s))),
      monate.map(({ m, l }) => el('div', { className: 'monat' }, el('h2', { className: 'h3' }, m), l.map(s => zeile(app, s)))),
      !alle.length && el('p', { className: 'mut' }, 'Noch keine Session. Tippe unten auf „Start“ oder trage eine nach'),
      alle.length > zeigen.length && knopf('Ältere zeigen', () => { z.sessionzahl += SCHRITT; app.zeichne(); }));
  }

  Boulder.sessionseite = { seite, zeile, leiste, lauf, fragebox, fenster, versucheFenster, name };
})();
