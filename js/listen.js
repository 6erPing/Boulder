/* Listen der Verwaltung: Farben, Orte und Übungen */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, knopf, feld, auswahl, frage, melde } = Boulder.bau, R = Boulder.routen;
  const ART = { Farben: ['farben', 'Farbe', 'Neue Farbe'], Orte: ['orte', 'Ort', 'Neuer Ort'], Uebungen: ['uebungen', 'Übung', 'Neue Übung'] };

  /* Fenster zum Anlegen oder Ändern. Ergibt die ID oder null. */
  async function bearbeite(app, tabelle, eintrag) {
    const [schluessel, , neuTitel] = ART[tabelle], liste = app.daten[schluessel], n = eintrag ? R.benutzt(app.daten, eintrag.id) : 0;
    const name = el('input', { className: 'inp', id: 'name', value: eintrag?.name || '', maxLength: 40, autocomplete: 'off' });
    const farbe = tabelle === 'Farben' && el('input', { className: 'inp farbwahl', id: 'farbwert', type: 'color', value: eintrag?.farbwert || '#2560c4' });
    let einheit = eintrag?.einheit || Boulder.sessions.EINHEITEN[0];
    const masse = tabelle === 'Uebungen' && !n && auswahl('Gemessen in', Boulder.sessions.EINHEITEN.map(x => [x, x]), einheit, w => { einheit = w; }, { id: 'einheit' });
    const antwort = await frage({
      titel: eintrag ? `${eintrag.name} ändern` : neuTitel, felder: [feld('Name', name), farbe && feld('Farbton', farbe), masse], ja: eintrag ? 'Speichern' : 'Hinzufügen', pruefe: () => R.nameFehler(liste, name.value, eintrag?.id),
      text: n && tabelle === 'Uebungen' ? `${n === 1 ? 'Ein Eintrag nutzt' : n + ' Einträge nutzen'} diese Übung. Ausblenden nimmt sie aus dem Dropdown, die Einträge bleiben` : n ? `${n === 1 ? 'Eine Route nutzt' : n + ' Routen nutzen'} diesen Eintrag. Ausblenden nimmt ihn aus den Dropdowns, die Routen bleiben` : '',
      mehr: !eintrag ? [] : [[eintrag.ausgeblendet ? 'zeigen' : 'ausblenden', eintrag.ausgeblendet ? 'Wieder anzeigen' : 'Ausblenden'], ...(n ? [] : [['loeschen', 'Löschen']])]
    });
    if (!antwort) return null;
    if (antwort === 'loeschen') {
      await app.speicher.loesche(tabelle, eintrag.id); await app.neu();
      melde(`${eintrag.name} gelöscht`, 'Rückgängig', async () => { await app.speicher.speichere(tabelle, { id: eintrag.id, geloescht: false }); app.neu(); });
      return null;
    }
    const felder = antwort === 'ja' ? { name: name.value.trim(), ...(farbe && { farbwert: farbe.value }), ...(masse && { einheit }) } : { ausgeblendet: antwort === 'ausblenden' };
    const neu = eintrag ? { id: eintrag.id } : { ausgeblendet: false, reihenfolge: Math.max(-1, ...liste.map(x => x.reihenfolge ?? -1)) + 1 };
    const z = await app.speicher.speichere(tabelle, { ...neu, ...felder });
    await app.neu();
    return z.id;
  }

  function liste(app, tabelle, titel, hinzu, leer) {
    const [schluessel] = ART[tabelle], alle = R.sortiert(app.daten[schluessel]);
    const schieb = (x, um, zeichen, wohin, aus) => el('button', { type: 'button', id: `${wohin}-${x.id}`, className: 'eck', disabled: aus, 'aria-label': `${x.name} nach ${wohin}`, async onclick() { await R.verschiebe(app.speicher, tabelle, app.daten[schluessel], x.id, um); app.neu(); } }, symbol(zeichen));
    return el('section', { className: 'box', id: 'abschnitt-' + schluessel }, el('h2', { className: 'h3' }, titel),
      alle.length > 0 && el('ul', { className: 'verwaltung' }, alle.map((x, i) => el('li', { className: x.ausgeblendet ? 'aus' : '' }, tabelle === 'Farben' && griff([x.farbwert]),
        el('span', { className: 'name' }, x.name, x.ausgeblendet && el('span', { className: 'mut' }, ' ausgeblendet'), x.einheit && el('span', { className: 'mut' }, ' ' + x.einheit)),
        schieb(x, -1, 'hoch', 'oben', i === 0), schieb(x, 1, 'runter', 'unten', i === alle.length - 1),
        el('button', { type: 'button', id: 'aendern-' + x.id, className: 'eck', 'aria-label': `${x.name} ändern`, onclick: () => bearbeite(app, tabelle, x) }, symbol('stift'))))),
      !alle.length && el('p', { className: 'sec' }, leer),
      el('div', { className: 'reihe umbruch' }, knopf(hinzu, () => bearbeite(app, tabelle), { className: alle.length ? 'btn' : 'btn p' }, 'plus'),
        tabelle === 'Farben' && !alle.length && knopf('Neun übliche Farben übernehmen', async () => { for (const f of R.FARBEN) await app.speicher.speichere('Farben', { ...f, geloescht: false }); app.neu(); })));
  }

  function seite(app) {
    return el('div', { className: 'einstellungen' }, el('div', { className: 'listenkopf' }, el('h1', { className: 'h' }, 'Listen'), app.statuszeile()),
      liste(app, 'Farben', 'Farben', 'Neue Farbe', 'Lege die Farben an, die es in deiner Halle gibt'),
      liste(app, 'Orte', 'Orte', 'Neuer Ort', 'Ein Ort ist ein Teil deiner Halle, zum Beispiel Pilz, Dach oder Platte'),
      liste(app, 'Uebungen', 'Übungen', 'Neue Übung', 'Für Werte nebenbei, zum Beispiel Klimmzüge oder Hängen in Sekunden'));
  }

  Boulder.listen = { seite, bearbeite };
})();
