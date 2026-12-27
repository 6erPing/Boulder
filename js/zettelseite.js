/* Zettel übertragen: Notiz einfügen, sehen, wie die App sie versteht, Unklares klären, auf einmal speichern. Dazu die Druckseite. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, knopf, feld, auswahl, melde } = Boulder.bau, S = Boulder.sessions, Z = Boulder.zeit, R = Boulder.routen, K = Boulder.zettel;
  const REGELN = [['25.12. 18-20:30', 'Neue Session. Die Uhrzeit darf fehlen'], ['blau 6', 'Farbe und Schwierigkeit, mehr muss nicht sein'], ['blau 6/7', 'Offiziell 6, du gibst ihr 7'], ['gelb+schwarz 5', 'Zweifarbige Route'],
    ['3x', 'Drei Versuche. Ohne Angabe zählt es als einer'], ['offen', 'Nicht geschafft. Ohne Angabe gilt sie als geschafft'], ['pilz, topout', 'Ort und Ende, falls mehrere Routen passen'], [': Text', 'Kommentar zur Route'], ['klimmzüge 11', 'Übung und Zahl']];
  const ART = { Farben: 'Neue Farbe', Orte: 'Neuer Ort', Uebungen: 'Neue Übung' };
  const tabelle = () => el('table', { className: 'regeln' }, el('tbody', {}, REGELN.map(([k, t]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, t)))));

  const gelesen = app => K.lies(app.zustand.zettel, app.daten, { nochBis: app.zustand.nochBis });
  /* Bleibt auf dem Gerät, auch wenn das Handy die App beim Wechsel zur Notiz schließt */
  const merke = app => { const { text, wahl } = app.zustand.zettel; app.speicher.einstellung('zettel', { text, wahl }).catch(() => {}); };
  function waehle(app, key, wert) { const z = app.zustand.zettel; z.wahl[key] = wert; delete z.auf[key]; merke(app); male(app); }

  /* Das Textfeld bleibt beim Neuzeichnen dasselbe, sonst spränge die Schreibmarke */
  let eingabe, vorschau, regeln;
  function baue(app) {
    eingabe = el('textarea', { className: 'inp notizfeld', id: 'notiz', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', placeholder: '25.12. 18-20:30\nblau 6 3x\nrot 7 offen\nklimmzüge 11', oninput: () => {
      if (eingabe.value === app.zustand.zettel.text) return;
      app.zustand.zettel.text = eingabe.value; merke(app); male(app);
    } });
    vorschau = el('div', { className: 'stapel vorschau' });
    regeln = el('details', { className: 'box', open: !app.zustand.zettel.text }, el('summary', {}, 'So schreibst du es auf'), tabelle(), el('div', { className: 'reihe' }, knopf('Zettel drucken', () => drucke(app))));
  }

  /* ---------- Vorschau ---------- */

  function bildchen(app, r) {
    const foto = Boulder.wand.fotosVon(app.daten, r.id)[0], f = el('div', { className: 'foto' + (foto ? '' : ' keins') }, foto ? el('img', { alt: '' }) : griff(Boulder.wand.farbwerte(app.daten, r)));
    if (foto) app.bilder.setze(f.firstChild, foto);
    return f;
  }
  const neueRoute = (app, z) => { app.zustand.vorlage = { farben: z.farben, schwierigkeit: String(z.grad), meine_wertung: z.wertung ? String(z.wertung) : '', ort: z.ort, ende: z.ende || 'top', kommentar: z.kommentar }; app.geheZu({ seite: 'neu', fuer: 'zettel', marke: z.key }); };
  const ueberspringe = (app, z) => knopf('Überspringen', () => waehle(app, z.key, { weg: true }), { className: 'link' });

  function zeile(app, z, i) {
    const { daten, zustand } = app, k = zustand.zettel, r = z.route && daten.routen.find(r => r.id === z.route), u = z.art === 'uebung' && daten.uebungen.find(x => x.id === z.uebung), id = 'z' + i;
    if (z.weg) return el('li', { className: 'notiz weg' }, el('span'), el('p', { className: 'mut' }, `Übersprungen: ${z.roh}`), knopf('Doch nicht', () => waehle(app, z.key, {}), { className: 'link', id: id + 'zurueck' }));
    const auf = z.lesbar && (!r || k.auf[z.key]), hinweis = z.hinweis && el('p', { className: 'warnung' }, z.hinweis);
    const text = u && !z.problem ? [el('p', {}, `${u.name} ${S.wert(u, z.wert)}`), hinweis]
      : z.lesbar ? [el('p', {}, r ? Boulder.wand.name(daten, r) : z.roh, r && el('span', { className: 'grad' }, ` ${r.schwierigkeit}`)),
        !r && el('p', { className: 'warnung' }, z.problem),
        el('p', { className: 'sec' }, [S.versuche(z.versuche), z.geschafft ? 'geschafft' : 'noch offen', z.wertung && `deine Wertung ${z.wertung}${r?.meine_wertung && r.meine_wertung !== z.wertung ? ` statt ${r.meine_wertung}` : ''}`].filter(Boolean).join(', ')),
        z.kommentar && el('p', { className: 'sec' }, `Kommentar: ${z.kommentar}`), hinweis]
        : [el('p', {}, z.roh), el('p', { className: 'warnung' }, z.problem)];
    const zeichen = r ? bildchen(app, r) : el('div', { className: 'foto keins' }, z.lesbar ? griff(z.farben.map(f => daten.farben.find(x => x.id === f)?.farbwert).filter(Boolean)) : symbol(z.problem ? 'frage' : 'haken'));

    const kacheln = [...new Set([...(z.passende || []), ...(z.passende?.length > 1 && !k.auf[z.key] ? [] : z.aehnliche || []), ...(r ? [r] : [])])];
    const klaeren = auf ? el('div', { className: 'klaeren' }, kacheln.length > 0 && !z.passende.length && !r && el('p', { className: 'sec' }, 'War es eine davon?'),
      kacheln.length > 0 && el('div', { className: 'match' }, kacheln.map(x => Boulder.eintragen.kachel(app, x, x === r, () => waehle(app, z.key, { route: x.id }), id + 'm-'))),
      el('div', { className: 'reihe umbruch' }, knopf('Neue Route', () => neueRoute(app, z), { className: z.passende.length ? 'link' : 'btn', id: id + 'neu' }, 'plus'), ueberspringe(app, z)))
      : z.problem && el('div', { className: 'reihe umbruch klaeren' }, (z.vorschlaege || []).map(([tab, name]) => knopf(ART[tab], () => app.legeAn(tab, name), { id: id + tab, 'aria-label': `${ART[tab]} ${name}` }, 'plus')), ueberspringe(app, z));
    return el('li', { className: 'notiz' + (z.problem ? ' offen' : '') }, zeichen, el('div', {}, text), r && !k.auf[z.key] && knopf('Ändern', () => { k.auf[z.key] = true; male(app); }, { className: 'link', id: id + 'aendern', 'aria-label': `Zuordnung ändern: ${z.roh}` }), klaeren);
  }

  function gruppe(app, g, i) {
    const name = s => s.status === 'geplant' ? 'Geplante Session bestätigen' : Boulder.sessionseite.name(s) + (Z.spanne(s) && s.status !== 'laeuft' ? `, ${Z.spanne(s)}` : '');
    const werte = [...(g.ziel ? [] : [['', 'Wählen']]), ...g.sessions.map(s => [s.id, name(s)]), ...(g.tag ? [['neu', 'Neue Session anlegen']] : [])];
    return el('section', { className: 'box' }, el('h2', { className: 'h3' }, g.tag ? [Z.kurz(g.start), Z.spanne(g)].filter(Boolean).join(', ') : g.roh || 'Ohne Datum'),
      g.problem && el('p', { className: 'warnung' }, g.problem),
      g.sessions.length > 0 && auswahl('Eintragen in', werte, g.ziel, w => waehle(app, g.key, { ziel: w }), { id: 'ziel' + i }), g.ziel === 'neu' && !g.sessions.length && el('p', { className: 'sec' }, 'Wird als neue Session angelegt'),
      g.zeilen.length > 0 && el('ul', { className: 'notizen' }, g.zeilen.map((z, n) => zeile(app, z, `${i}-${n}`))));
  }
  function fuelle(app) {
    const a = gelesen(app);
    vorschau.replaceChildren(...(a.gruppen.length ? [el('h2', { className: 'h3' }, 'So versteht es die App'), ...a.gruppen.map((g, i) => gruppe(app, g, i))] : []));
  }
  function male(app) {
    const fokus = document.activeElement?.id, imText = document.activeElement === eingabe;
    fuelle(app);
    if (!imText && fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
    app.maleBalken();
  }

  /* ---------- Speichern ---------- */

  const zahl = (n, eins, viele) => n && `${n} ${n === 1 ? eins : viele}`;
  const uebersicht = a => [zahl(a.neue, 'neue Session', 'neue Sessions'), zahl(a.routen, 'Route', 'Routen'), zahl(a.uebungen, 'Übung', 'Übungen')].filter(Boolean).join(', ');
  function leiste(app) {
    const a = gelesen(app);
    return el('div', { className: 'balken dazu' }, el('p', { className: 'sec', role: 'status' }, a.offen ? `Noch zu klären: ${zahl(a.offen, 'Stelle', 'Stellen')}` : a.bereit ? uebersicht(a) : 'Füge oben deine Notizen ein'), knopf('Hinzufügen', () => fuegeHinzu(app), { className: 'btn p voll', id: 'dazu', disabled: !a.bereit }));
  }
  const fuegeHinzu = app => app.einmal(async () => {
    const a = gelesen(app); if (!a.bereit) return;
    const vorher = app.zustand.zettel, r = await K.uebernehme(app.speicher, app.daten, a), setze = z => { app.zustand.zettel = z; eingabe = null; merke(app); };
    setze(K.leer()); app.zustand.eintrag.ziele = null;
    await app.neu(); app.geheTab('sessions');
    melde(`Hinzugefügt: ${uebersicht(a)}`, 'Rückgängig', () => app.einmal(async () => { await r.zurueck(); setze(vorher); await app.neu(); }));
  });

  /* ---------- Druckseite ---------- */

  function drucke(app) {
    const namen = l => R.sortiert(l).filter(x => !x.ausgeblendet).map(x => x.name).join(', '), teil = (t, l) => namen(l) && el('p', {}, el('b', {}, t + ' '), namen(l));
    document.getElementById('druck')?.remove();
    const blatt = el('div', { id: 'druck' }, el('h1', {}, 'Boulder-Zettel'), el('div', { className: 'spalten' }, tabelle(), el('div', {}, teil('Farben', app.daten.farben), teil('Orte', app.daten.orte), teil('Übungen', app.daten.uebungen), el('p', {}, 'Eine Zeile pro Route oder Übung. Zuerst das Datum'))), el('div', { className: 'linien' }, Array.from({ length: 40 }, () => el('div'))));
    document.body.append(blatt); addEventListener('afterprint', () => blatt.remove(), { once: true });
    window.print();
  }

  function seite(app) {
    if (!eingabe) baue(app);
    if (eingabe.value !== app.zustand.zettel.text) eingabe.value = app.zustand.zettel.text;
    fuelle(app);
    return el('div', { className: 'formular zettel' }, el('div', { className: 'reihe' }, el('h1', { className: 'h' }, 'Zettel übertragen'), knopf('Zurück', () => app.zurueck(), { className: 'btn s' })), feld('Deine Notizen', eingabe), regeln, vorschau, app.statuszeile());
  }

  Boulder.zettelseite = { seite, leiste };
})();
