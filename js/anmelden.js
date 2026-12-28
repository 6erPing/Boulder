/* Der erste Bildschirm von Boulder: Code anfragen oder eingeben */
window.Boulder = window.Boulder || {};
(() => {
  const { el, griff, knopf, feld } = Boulder.bau, V = Boulder.verbindung;

  /* Ergibt die Person, die auf diesem Gerät schon gefragt hat */
  async function frageAn(app, name) {
    const adresse = Boulder.anschluss.script; if (!adresse) throw new V.Fehler('anfrage_aus');
    await V.rufe({ adresse }, 'anfrage', { name });
    await app.speicher.einstellung('anfrage', { name: name.trim(), am: new Date().toISOString() });
  }

  /* Formular für den Code. Steht hier und in den Einstellungen. */
  function codefeld(app, danach, mehr) {
    const code = el('input', { className: 'inp', id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false }), fehler = el('p', { className: 'fehler', id: 'codefehler', role: 'alert' }), los = el('button', { className: 'btn p' }, 'Verbinden');
    return el('form', { className: 'stapel', id: 'codeform', noValidate: true, async onsubmit(e) {
      e.preventDefault(); fehler.textContent = ''; los.disabled = true; los.textContent = 'Verbindet';
      try { const z = V.lese(code.value); await app.abgleich.verbinde(z.adresse, z.schluessel); code.value = ''; app.verbunden = true; danach?.(); await app.lade(); app.zeichne(); app.abgleich.lauf(); }
      catch (f) { fehler.textContent = f.message; }
      los.disabled = false; los.textContent = 'Verbinden';
    } }, feld('Code', code), fehler, el('div', { className: 'reihe' }, los, mehr));
  }

  function seite(app) {
    const z = app.zustand.anmelden ||= { offen: false, geladen: false, anfrage: null };
    if (!z.geladen) { z.geladen = true; app.speicher.einstellung('anfrage').then(a => { if (a) { z.anfrage = a; z.offen = true; app.zeichne(); } }); }
    const name = el('input', { className: 'inp', id: 'name', maxLength: 30, autocomplete: 'given-name' }), fehler = el('p', { className: 'fehler', id: 'anfragefehler', role: 'alert' }), los = el('button', { className: 'btn p voll' }, 'Code anfragen');
    const fragen = el('form', { className: 'stapel', id: 'anfrageform', noValidate: true, async onsubmit(e) {
      e.preventDefault(); fehler.textContent = ''; if (!name.value.trim()) { fehler.textContent = 'Gib deinen Namen ein'; name.focus(); return; }
      los.disabled = true; los.textContent = 'Fragt an';
      try { await frageAn(app, name.value); Object.assign(z, { anfrage: await app.speicher.einstellung('anfrage'), offen: true }); app.zeichne(); } catch (f) { fehler.textContent = f.message; }
      los.disabled = false; los.textContent = 'Code anfragen';
    } }, feld('Dein Name', name), fehler, los);
    const gefragt = z.anfrage && el('div', { className: 'stapel', id: 'gefragt' }, el('p', { role: 'status' }, `Angefragt als „${z.anfrage.name}“ am ${Boulder.zeit.tag(z.anfrage.am)}`), el('p', { className: 'sec' }, 'Den Code bekommst du von der Person, die dir die App gezeigt hat'),
      knopf('Noch einmal anfragen', () => { z.anfrage = null; app.zeichne(); }, { className: 'link' }));
    return el('div', { className: 'anmelden' }, el('div', { className: 'anmeldekopf' }, griff(['#f2c318'], 72), el('h1', { className: 'h' }, 'Boulder'), el('p', { className: 'sec' }, 'Routen, Sessions und Rangliste für unsere Halle')),
      gefragt || fragen,
      z.offen ? codefeld(app) : knopf('Hier Code eingeben', () => { z.offen = true; app.zeichne(); document.getElementById('code')?.focus(); }, { className: 'btn voll' }),
      navigator.standalone === false && el('p', { className: 'mut' }, 'Am iPhone zuerst über „Teilen“ zum Home-Bildschirm hinzufügen und dort öffnen. Sonst musst du den Code noch einmal eingeben'));
  }

  Boulder.anmelden = { seite, codefeld };
})();
