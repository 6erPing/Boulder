/* Verwaltung: Freunde mit ihren Codes. Alles geht direkt zu Google, damit ein gelöschter Code sofort nicht mehr gilt. Codes bleiben nicht auf dem Gerät. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, knopf, feld, frage, melde } = Boulder.bau, V = Boulder.verbindung, FRISCH = 10000;
  const leer = () => ({ liste: null, am: 0, fehler: '', laedt: false });

  async function rufe(app, aktion, daten) {
    const z = app.zustand.personen, a = await V.rufe(await app.speicher.einstellung('zugang'), aktion, daten);
    Object.assign(z, { liste: a.personen, melden: a.melden, am: Date.now(), fehler: '' }); app.zeichne(); return a.personen;
  }
  /* Bei jedem Besuch und sobald der Abgleich eine Änderung meldet, etwa wenn jemand seinen Code benutzt hat */
  function hole(app) {
    const z = app.zustand.personen, marke = app.daten.gemeinsam?.marke; if (z.laedt || !app.verbunden || (Date.now() - z.am < FRISCH && z.marke === marke)) return;
    z.laedt = true; z.marke = marke;
    rufe(app, 'personen').catch(async f => { z.am = Date.now(); z.fehler = f.art === 'format' || await app.abgleich.freundeFehlen() ? 'Freunde brauchen die neue Fassung vom Google Script' : f.message; app.zeichne(); }).finally(() => { z.laedt = false; });
  }
  const mache = (app, arbeit) => app.einmal(arbeit);

  const nachricht = p => `Hallo ${p.name}, dein Code für die Boulder-App: ${V.zeige(p.code)}\n\n1. Öffne ${Boulder.anschluss.app}\n2. Am Handy: „Teilen“, dann „Zum Home-Bildschirm“, und die App dort öffnen\n3. Tippe auf „Hier Code eingeben“`;
  async function kopiere(text, meldung) {
    try { await navigator.clipboard.writeText(text); melde(meldung); } catch { melde('Kopieren ging nicht. Halte den Code gedrückt und kopiere ihn von Hand'); }
  }
  async function teile(p) {
    if (!navigator.share) return kopiere(nachricht(p), 'Nachricht mit Code kopiert');
    try { await navigator.share({ text: nachricht(p) }); } catch (f) { if (f.name !== 'AbortError') kopiere(nachricht(p), 'Nachricht mit Code kopiert'); }
  }

  const nameFeld = wert => el('input', { className: 'inp', id: 'name', maxLength: 30, autocomplete: 'off', value: wert });
  function nameFehler(app, text, id) {
    const n = text.trim().toLocaleLowerCase('de'); if (!n) return 'Gib einen Namen ein';
    return app.zustand.personen.liste.some(p => p.id !== id && p.name.toLocaleLowerCase('de') === n) ? 'Diesen Namen gibt es schon' : '';
  }
  async function lege(app) {
    const e = nameFeld(''); if (await frage({ titel: 'Freund anlegen', text: 'Danach gibst du den Code weiter. Eine Anfrage in der App ist dann nicht nötig', felder: [feld('Name', e)], ja: 'Anlegen', pruefe: () => nameFehler(app, e.value) }) !== 'ja') return;
    await mache(app, async () => { await rufe(app, 'person_neu', { name: e.value.trim() }); melde('Angelegt, der Code ist fertig'); });
  }
  async function aendere(app, p) {
    const e = nameFeld(p.name), antwort = await frage({ titel: p.name || 'Dein Name', felder: [feld('Name', e)], ja: 'Speichern', pruefe: () => nameFehler(app, e.value, p.id),
      mehr: p.ich ? [] : [p.dabei_seit && p.code && ['neu', 'Neuer Code'], p.dabei_seit && p.code && ['aus', 'Code löschen'], ['weg', p.dabei_seit ? 'Endgültig löschen' : 'Löschen']].filter(Boolean) });
    if (antwort === 'ja') await mache(app, async () => { if (e.value.trim() !== p.name) await rufe(app, 'person_name', { id: p.id, name: e.value.trim() }); app.abgleich.lauf(); });
    if (antwort === 'neu') await neuerCode(app, p);
    if (antwort === 'aus' && await frage({ titel: `Code von ${p.name} löschen?`, text: `${p.name} kommt sofort nicht mehr in die App und verschwindet aus der Rangliste. Die Einträge bleiben, mit einem neuen Code geht es weiter`, ja: 'Code löschen' }) === 'ja') await mache(app, async () => { await rufe(app, 'person_code', { id: p.id, an: false }); melde('Code gelöscht'); });
    if (antwort === 'weg') await loesche(app, p);
  }
  async function neuerCode(app, p) {
    if (p.code && await frage({ titel: `Neuer Code für ${p.name}?`, text: 'Der bisherige gilt dann sofort nicht mehr', ja: 'Neuer Code' }) !== 'ja') return;
    await mache(app, async () => { await rufe(app, 'person_code', { id: p.id, an: true }); melde('Neuer Code erstellt'); });
  }
  async function loesche(app, p) {
    if (await frage({ titel: `${p.name} löschen?`, text: p.dabei_seit ? 'Alle Sessions, Versuche, Bewertungen und Kommentare dieser Person werden gelöscht. Das lässt sich nicht rückgängig machen' : 'Der Code gilt dann nicht mehr', ja: p.dabei_seit ? 'Endgültig löschen' : 'Löschen' }) !== 'ja') return;
    await mache(app, async () => { await rufe(app, 'person_loeschen', { id: p.id }); app.abgleich.lauf(); melde(`${p.name} gelöscht`); });
  }

  function zeile(app, p) {
    const seit = p.ich ? 'Du' : !p.code ? 'Kein Zugang' : p.dabei_seit ? `Dabei seit ${Boulder.zeit.tag(p.dabei_seit)}` : `Seit ${Boulder.zeit.tag(p.angefragt_am)}, Code noch nicht benutzt`;
    return el('li', { id: 'p-' + p.id, className: 'person' }, el('div', { className: 'reihe' }, el('div', { className: 'dehnt' }, el('div', { className: 'name' }, p.name || 'Noch ohne Namen'), el('div', { className: 'mut' }, seit)), el('button', { type: 'button', className: 'eck', id: 'aendern-' + p.id, 'aria-label': `${p.name || 'Deinen Namen'} ändern`, onclick: () => aendere(app, p) }, symbol('stift'))),
      p.code && el('div', { className: 'reihe codezeile' }, el('code', {}, V.zeige(p.code)), knopf('Kopieren', () => kopiere(V.zeige(p.code), 'Code kopiert'), { className: 'btn s', 'aria-label': `Code von ${p.name} kopieren` }), knopf('Teilen', () => teile(p), { className: 'btn s' + (p.dabei_seit ? '' : ' p'), 'aria-label': `Code an ${p.name} weitergeben` })),
      !p.code && !p.ich && el('div', { className: 'reihe' }, knopf('Neuer Code', () => neuerCode(app, p), { className: 'btn s' })));
  }

  function seite(app) {
    hole(app);
    const z = app.zustand.personen, l = z.liste || [], gruppe = (id, titel, wer) => wer.length > 0 && el('section', { className: 'box', id: 'gruppe-' + id }, el('h2', { className: 'h3' }, titel), el('ul', { className: 'personen' }, wer.map(p => zeile(app, p)))), ich = l.find(p => p.ich);
    return el('div', { className: 'einstellungen' }, el('div', { className: 'wandkopf' }, el('div', {}, el('h1', { className: 'h' }, 'Freunde'), app.statuszeile()), z.liste && el('div', { className: 'aktionen' }, knopf('Freund anlegen', () => lege(app), { className: 'btn p s' }, 'plus'))),
      !app.verbunden && el('p', { className: 'mut' }, 'Verbinde die App zuerst unter Einstellungen mit Google'),
      z.fehler && el('div', { className: 'leer' }, el('p', { className: 'fehler' }, z.fehler), knopf('Noch einmal versuchen', () => { z.am = 0; z.fehler = ''; app.zeichne(); })),
      app.verbunden && !z.liste && !z.fehler && el('p', { className: 'mut' }, 'Lädt'),
      ich && !ich.name && el('div', { className: 'leer', id: 'meinname' }, el('p', {}, 'Wie heißt du? Ohne Namen stehst du bei deinen Freunden als „Admin“ in der Rangliste'), knopf('Namen eingeben', () => aendere(app, ich))),
      gruppe('neu', 'Code weitergeben', l.filter(p => !p.ich && p.code && !p.dabei_seit).reverse()), gruppe('dabei', 'Dabei', l.filter(p => p.ich || (p.code && p.dabei_seit))), gruppe('ohne', 'Ohne Code', l.filter(p => !p.ich && !p.code)),
      Boulder.melder.abschnitt(app),
      z.liste && l.length < 2 && el('p', { className: 'mut' }, 'Noch keine Freunde. Wer die App öffnet, kann einen Code anfragen und erscheint dann hier. Fünf Anfragen am Tag sind möglich'));
  }

  Boulder.personen = { seite, leer };
})();
