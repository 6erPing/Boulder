/* Galerie der Routen nach Ort, mit Filtern. In der Verwaltung kommen Anlegen, Scannen und Abschrauben dazu, in Boulder der eigene Stand. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, streifen, knopf, auswahl, tag, heute } = Boulder.bau, R = Boulder.routen;

  const farbwerte = (daten, r) => r.farben.map(id => daten.farben.find(f => f.id === id)?.farbwert || '#808080');
  const farbnamen = (daten, r) => r.farben.map(id => daten.farben.find(f => f.id === id)?.name).filter(Boolean).join('/') || 'Unbekannte Farbe';
  function name(daten, r) {
    return `${farbnamen(daten, r)}, ${daten.orte.find(o => o.id === r.ort)?.name || 'ohne Ort'}`;
  }
  const fotosVon = (daten, id) => daten.bilder.filter(b => b.route === id).sort((a, b) => a.reihenfolge - b.reihenfolge);

  function kachel(app, r) {
    const { daten, zustand: z } = app, foto = fotosVon(daten, r.id)[0], werte = farbwerte(daten, r), waehlen = !!z.wahl, st = app.art === 'boulder' && R.status(daten, r.id);
    const flaeche = foto ? el('div', { className: 'foto' }, el('img', { alt: '' })) : el('div', { className: 'foto keins' }, symbol('kamera'), 'Noch kein Foto');
    if (foto) app.bilder.setze(flaeche.firstChild, foto);
    return el('button', {
      type: 'button', id: 'r-' + r.id, className: 'kachel' + (r.abgeschraubt_am ? ' weg' : ''), 'aria-label': `${name(daten, r)}, Schwierigkeit ${r.schwierigkeit}${st ? ', ' + st : ''}`,
      'aria-pressed': waehlen ? String(z.wahl.has(r.id)) : null, 'aria-current': !waehlen && app.offen() === r.id && 'true',
      /* Am PC öffnet erst der Doppelklick, ein Klick markiert nur. Finger und Tastatur öffnen gleich. */
      title: !waehlen && app.breit() && 'Doppelklick öffnet die Route', ondblclick() { if (!waehlen && app.breit()) app.oeffneRoute(r.id); },
      onclick(e) { if (!waehlen) return e.detail && e.pointerType === 'mouse' && app.breit() ? undefined : app.oeffneRoute(r.id); z.wahl.has(r.id) ? z.wahl.delete(r.id) : z.wahl.add(r.id); app.zeichne(); }
    }, flaeche, el('span', { className: 'unter' }, el('span', { className: 'streifen', style: `background:${streifen(werte, 'to bottom')}` }), griff(werte), el('span', { className: 'grad' }, String(r.schwierigkeit)), el('span', { className: 'farbname kurz' }, farbnamen(daten, r)),
      r.abgeschraubt_am ? el('span', { className: 'mut' }, `bis ${tag(r.abgeschraubt_am).replace(/\d{4}$/, '')}`) : st === 'geschafft' ? symbol('haken') : st && el('span', { className: 'mut' }, st)));
  }

  /* Solange etwas fehlt, führt die Wand Schritt für Schritt dorthin */
  function anfang(app) {
    const { daten } = app, schritte = [[app.verbunden, 'Mit Google verbinden', 'einstellungen', 'verbindung'], ...(app.art === 'verwaltung' ? [[daten.farben.length, 'Farben anlegen', 'listen', 'farben'], [daten.orte.length, 'Orte anlegen', 'listen', 'orte']] : [])];
    return el('div', { className: 'box' }, el('h2', { className: 'h3' }, 'Bevor es losgeht'),
      el('ul', { className: 'schritte' }, schritte.map(([ok, text, seite, ziel]) => el('li', { className: ok ? 'ok' : '' }, symbol(ok ? 'haken' : 'kreis'), el('span', {}, text, ok && el('span', { className: 'vh' }, ' erledigt')),
        !ok && knopf(ziel === 'verbindung' ? 'Verbinden' : 'Anlegen', () => app.geheZu({ seite, ziel }), { className: 'btn s' })))));
  }

  function seite(app) {
    const { daten, zustand: z } = app, pflegt = app.art === 'verwaltung', bereit = daten.farben.length && daten.orte.length, waehlen = !!z.wahl;
    const haengt = daten.routen.filter(r => !r.abgeschraubt_am).length, weg = daten.routen.length - haengt;
    const imReiter = R.gruppen(daten, { weg: z.weg }), g = R.gruppen(daten, z), setze = neu => { Object.assign(z, neu); app.zeichne(); };
    const kopf = el('div', { className: 'wandkopf' }, el('div', {}, el('h1', { className: 'h' }, waehlen ? 'Abschrauben' : pflegt ? 'Routen' : 'Wand'), app.statuszeile()),
      !pflegt && knopf('', () => app.geheZu({ seite: 'einstellungen' }), { className: 'btn nurhandy eck', 'aria-label': 'Einstellungen' }, 'regler'),
      pflegt && !waehlen && (haengt > 0 || bereit > 0) && el('div', { className: 'aktionen' }, haengt > 0 && knopf('Abschrauben', () => { Object.assign(z, { wahl: new Set(), wahlDatum: heute(), weg: false }); app.geheZu({ seite: 'wand', wahl: true }); }, { className: 'btn s' }),
        bereit > 0 && knopf('Scannen', () => Boulder.scan.oeffne(app, app.neueRouteMit), { className: 'btn s' }),
        bereit > 0 && knopf('Neue Route', () => app.geheZu({ seite: 'neu' }), { className: 'btn p s' }, 'plus')));
    if (!daten.routen.length) return el('div', {}, kopf, (pflegt ? bereit : app.verbunden) ? el('p', { className: 'mut' }, pflegt ? 'Noch keine Route. Lege deine erste mit „Neue Route“ an' : 'Noch keine Route. Sobald eine in der Verwaltung angelegt ist, erscheint sie hier') : anfang(app));

    const gesetzt = [z.farbe, z.grad, z.status].filter(Boolean).length, filter = z.ort || gesetzt, alle = (wert, kurz, lang) => ['', wert ? lang : kurz];
    const chip = (id, text) => el('button', { type: 'button', id: 'ort-' + id, className: 'chip', 'aria-pressed': String((z.ort || '') === id), onclick: () => setze({ ort: id }) }, text);
    const reiter = (w, text, n) => el('button', { type: 'button', id: 'reiter-' + (w ? 'weg' : 'da'), 'aria-pressed': String(!!z.weg === w), onclick: () => setze({ weg: w, ort: '' }) }, `${text} (${n})`);
    return el('div', {}, kopf, !pflegt && Boulder.sessionseite.fragebox(app),
      waehlen ? el('p', { className: 'sec absatz' }, 'Tippe alle Routen an, die nicht mehr hängen') : el('div', { className: 'reiter schlicht' }, reiter(false, 'Hängt', haengt), reiter(true, 'Abgeschraubt', weg)),
      el('div', { className: 'chips' },
        knopf(gesetzt ? `Filter (${gesetzt})` : 'Filter', () => setze({ filterAuf: !z.filterAuf }), { id: 'filterknopf', className: 'chip filterknopf' + (gesetzt ? ' an' : ''), 'aria-expanded': String(!!z.filterAuf), 'aria-controls': 'filter' }, 'filter'), chip('', 'Alle Orte'), imReiter.filter(x => x.id).map(x => chip(x.id, x.name))),
      el('div', { className: (pflegt ? 'f2' : 'f3') + ' filter', id: 'filter', hidden: !z.filterAuf },
        auswahl('Farbe', [alle(z.farbe, 'Farbe', 'Alle Farben'), ...R.sortiert(daten.farben).map(f => [f.id, f.name])], z.farbe, farbe => setze({ farbe }), { id: 'filterfarbe', farbe: daten.farben.find(f => f.id === z.farbe)?.farbwert }),
        auswahl('Schwierigkeit', [alle(z.grad, 'Stufe', 'Alle Stufen'), ...app.GRADE], z.grad, grad => setze({ grad }), { id: 'filtergrad' }),
        !pflegt && auswahl('Status', [alle(z.status, 'Status', 'Jeder Status'), ...Object.entries(R.STATUS)], z.status, status => setze({ status }), { id: 'filterstatus' })),
      g.map(x => el('section', { className: 'sektor' }, el('header', {}, el('h2', { className: 'h3' }, x.name), el('span', { className: 'mut' }, x.routen.length === 1 ? '1 Route' : `${x.routen.length} Routen`)),
        el('div', { className: 'gitter' }, x.routen.map(r => kachel(app, r))))),
      !g.length && el('div', { className: 'leer' }, el('p', {}, filter ? 'Keine Route passt zu dieser Auswahl' : z.weg ? 'Noch nichts abgeschraubt' : 'Gerade hängt keine Route'), filter && knopf('Filter zurücksetzen', () => setze({ ort: '', farbe: '', grad: '', status: '' }))));
  }

  /* Leiste unten, solange mehrere Routen zum Abschrauben gewählt werden */
  function wahlleiste(app) {
    const z = app.zustand;
    return el('div', { className: 'balken wahl' }, el('div', { className: 'h3' }, `${z.wahl.size} ausgewählt`),
      knopf('Abbrechen', () => app.zurueck()),
      el('input', { className: 'inp', type: 'date', id: 'wahldatum', value: z.wahlDatum, max: heute(), 'aria-label': 'Abgeschraubt am', onchange: e => { z.wahlDatum = e.target.value || heute(); } }),
      knopf('Abschrauben', async () => {
        const ids = [...z.wahl];
        await R.schraubeAb(app.speicher, ids, z.wahlDatum); Object.assign(z, { wahl: null, weg: true, ort: '' }); app.zurueck(); await app.neu();
        Boulder.bau.melde(ids.length === 1 ? '1 Route abgeschraubt' : `${ids.length} Routen abgeschraubt`, 'Rückgängig', async () => { await R.schraubeAb(app.speicher, ids, null); z.weg = false; app.neu(); });
      }, { className: 'btn p', disabled: !z.wahl.size }));
  }

  Boulder.wand = { seite, wahlleiste, farbwerte, name, fotosVon };
})();
