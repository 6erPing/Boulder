/* Einstellungen: die Verbindung zu Google und was die jeweilige App dazu mitbringt */
window.Boulder = window.Boulder || {};
(() => {
  const { el, knopf, feld } = Boulder.bau;
  function verbindung(app) {
    const z = app.zustand, offen = !app.verbunden || z.verbindungAendern, box = el('section', { className: 'box', id: 'abschnitt-verbindung' }, el('h2', { className: 'h3' }, 'Verbindung zu Google'), app.statuszeile());
    if (!offen) {
      box.append(el('div', { className: 'reihe umbruch' }, knopf('Jetzt abgleichen', () => app.abgleich.lauf(), { id: 'abgleichen' }), knopf(app.art === 'boulder' ? 'Anderer Code' : 'Verbindung ändern', () => { z.verbindungAendern = true; app.zeichne(); }, { className: 'link' })));
      return box;
    }
    if (app.art === 'boulder') {
      box.append(Boulder.anmelden.codefeld(app, () => { z.verbindungAendern = false; }, app.verbunden && knopf('Abbrechen', () => { z.verbindungAendern = false; app.zeichne(); })));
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

  function seite(app) {
    return el('div', { className: 'einstellungen' },
      el('div', { className: 'reihe oben' }, el('h1', { className: 'h' }, 'Einstellungen'), app.art === 'boulder' && knopf('Zur Wand', () => app.zurueck(), { className: 'btn s nurhandy' })),
      !app.verbunden && verbindung(app), Boulder.darstellung.abschnitt(), Boulder.gesicht.einstellungen(app), app.verbunden && verbindung(app));
  }

  Boulder.einstellungen = { seite };
})();
