/* Einstellungen: Farben, Orte, Übungen und die Verbindung zu Google */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, knopf, feld, auswahl, frage, melde } = Boulder.bau, R = Boulder.routen;
  const ART = { Farben: ['farben', 'Farbe', 'Neue Farbe'], Orte: ['orte', 'Ort', 'Neuer Ort'], Uebungen: ['uebungen', 'Übung', 'Neue Übung'] };

  /* Fenster zum Anlegen oder Ändern. Ergibt die ID oder null. */
  async function bearbeite(app, tabelle, eintrag, vorschlag = '') {
    const [schluessel, , neuTitel] = ART[tabelle], liste = app.daten[schluessel], n = eintrag ? R.benutzt(app.daten, eintrag.id) : 0;
    const name = el('input', { className: 'inp', id: 'name', value: eintrag?.name || vorschlag, maxLength: 40, autocomplete: 'off' });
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

  function verwaltung(app, tabelle, titel, hinzu, leer) {
    const [schluessel] = ART[tabelle], liste = R.sortiert(app.daten[schluessel]);
    const schieb = (x, um, zeichen, wohin, aus) => el('button', { type: 'button', id: `${wohin}-${x.id}`, className: 'eck', disabled: aus, 'aria-label': `${x.name} nach ${wohin}`, async onclick() { await R.verschiebe(app.speicher, tabelle, app.daten[schluessel], x.id, um); app.neu(); } }, symbol(zeichen));
    return el('section', { className: 'box', id: 'abschnitt-' + schluessel }, el('h2', { className: 'h3' }, titel),
      liste.length > 0 && el('ul', { className: 'verwaltung' }, liste.map((x, i) => el('li', { className: x.ausgeblendet ? 'aus' : '' }, tabelle === 'Farben' && griff([x.farbwert]),
        el('span', { className: 'name' }, x.name, x.ausgeblendet && el('span', { className: 'mut' }, ' ausgeblendet'), x.einheit && el('span', { className: 'mut' }, ' ' + x.einheit)),
        schieb(x, -1, 'hoch', 'oben', i === 0), schieb(x, 1, 'runter', 'unten', i === liste.length - 1),
        el('button', { type: 'button', id: 'aendern-' + x.id, className: 'eck', 'aria-label': `${x.name} ändern`, onclick: () => bearbeite(app, tabelle, x) }, symbol('stift'))))),
      !liste.length && el('p', { className: 'sec' }, leer),
      el('div', { className: 'reihe umbruch' }, knopf(hinzu, () => bearbeite(app, tabelle), { className: liste.length ? 'btn' : 'btn p' }, 'plus'),
        tabelle === 'Farben' && !liste.length && knopf('Neun übliche Farben übernehmen', async () => { for (const f of R.FARBEN) await app.speicher.speichere('Farben', { ...f, geloescht: false }); app.neu(); })));
  }

  function verbindung(app) {
    const z = app.zustand, offen = !app.verbunden || z.verbindungAendern, box = el('section', { className: 'box', id: 'abschnitt-verbindung' }, el('h2', { className: 'h3' }, 'Verbindung zu Google'), app.statuszeile());
    if (!offen) {
      box.append(el('div', { className: 'reihe umbruch' }, knopf('Jetzt abgleichen', () => app.abgleich.lauf(), { id: 'abgleichen' }), knopf('Verbindung ändern', () => { z.verbindungAendern = true; app.zeichne(); }, { className: 'link' })));
      return box;
    }
    const adresse = el('input', { className: 'inp', id: 'adresse', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, oninput: () => { zweites.hidden = adresse.value.trim().startsWith('BOULDER1'); } });
    const schluessel = el('input', { className: 'inp', id: 'schluessel', type: 'password', autocomplete: 'off' }), zweites = feld('Schlüssel aus dem Blatt „Einrichtung“', schluessel);
    const fehler = el('p', { className: 'fehler', id: 'verbindenfehler', role: 'alert' }), los = el('button', { className: 'btn p' }, 'Verbinden');
    box.append(el('form', { className: 'stapel', id: 'verbinden', noValidate: true, async onsubmit(e) {
      e.preventDefault(); fehler.textContent = ''; los.disabled = true; los.textContent = 'Verbindet';
      try {
        const zugang = Boulder.verbindung.lese(adresse.value, schluessel.value);
        await app.abgleich.verbinde(zugang.adresse, zugang.schluessel);
        adresse.value = schluessel.value = ''; z.verbindungAendern = false; app.verbunden = true; app.zeichne(); app.abgleich.lauf();
      } catch (f) { fehler.textContent = f.message; }
      los.disabled = false; los.textContent = 'Verbinden';
    } }, feld('Web-App-Adresse oder Verbindungscode', adresse), zweites, fehler, el('div', { className: 'reihe' }, los, app.verbunden && knopf('Abbrechen', () => { z.verbindungAendern = false; app.zeichne(); }))));
    return box;
  }

  function einstellungen(app) {
    return el('div', { className: 'einstellungen' },
      el('div', { className: 'reihe oben' }, el('h1', { className: 'h' }, 'Einstellungen'), knopf('Zur Wand', () => app.zurueck(), { className: 'btn s nurhandy' })),
      !app.verbunden && verbindung(app),
      verwaltung(app, 'Farben', 'Farben', 'Neue Farbe', 'Lege die Farben an, die es in deiner Halle gibt'),
      verwaltung(app, 'Orte', 'Orte', 'Neuer Ort', 'Ein Ort ist ein Teil deiner Halle, zum Beispiel Pilz, Dach oder Platte'),
      verwaltung(app, 'Uebungen', 'Übungen', 'Neue Übung', 'Für Werte nebenbei, zum Beispiel Klimmzüge oder Hängen in Sekunden'),
      Boulder.griffbild.abschnitt(app), app.verbunden && verbindung(app), Boulder.nachricht.abschnitt(app), Boulder.sicherung.abschnitt(app));
  }

  Boulder.einstellungen = { einstellungen, bearbeite };
})();
