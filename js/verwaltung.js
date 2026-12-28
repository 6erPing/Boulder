/* Die App Verwaltung: Routen, Fotos und Listen pflegen, Freunde einladen und als Admin alle Einträge berichtigen */
window.Boulder = window.Boulder || {};
(() => {
  const { melde } = Boulder.bau, route = (app, id) => app.daten.routen.find(r => r.id === id);

  /* Der Entwurf überlebt das Verlassen, damit ein Tipp auf Zurück nichts kostet */
  let entwurf = null;
  function formular(app, s) {
    const id = s.seite === 'neu' ? null : s.route;
    if (!entwurf || entwurf.id !== id) entwurf = { id, form: Boulder.formular(app, id && route(app, id)) };
    return entwurf.form;
  }

  Boulder.gesicht = {
    art: 'verwaltung', speicher: 'verwaltung', name: 'Verwaltung',
    bereiche: [['wand', 'wand', 'Routen'], ['freunde', 'leute', 'Freunde'], ['admin', 'schild', 'Admin'], ['listen', 'buch', 'Listen'], ['einstellungen', 'regler', 'Einstellungen', 'weit']],
    unter: { neu: 'wand', bearbeiten: 'wand', person: 'admin' }, mitRoute: ['wand'], formulare: ['neu', 'bearbeiten'],
    zustand: async () => ({ wahl: null, wahlDatum: '', personen: Boulder.personen.leer(), admin: Boulder.admin.leer() }),
    /* Zahl am Bereich: Codes, die noch niemand benutzt hat */
    anzahl: (app, seite) => seite === 'freunde' && app.daten.gemeinsam?.anfragen || 0,
    /* Ergibt true, wenn es diese Ansicht nicht mehr gibt */
    vorher(app, s) {
      if (s.seite === 'bearbeiten' && !route(app, s.route)) return true;
      if (s.seite !== 'bearbeiten' && entwurf?.id) entwurf = null;
      if (!s.wahl) app.zustand.wahl = null;
    },
    geaendert: app => Boulder.melder.pflege(app),
    seite: (app, s) => s.seite === 'neu' || s.seite === 'bearbeiten' ? formular(app, s) : s.seite === 'freunde' ? Boulder.personen.seite(app) : s.seite === 'admin' ? Boulder.admin.seite(app) : s.seite === 'person' ? Boulder.admin.person(app, s) : s.seite === 'listen' ? Boulder.listen.seite(app) : s.seite === 'einstellungen' ? Boulder.einstellungen.seite(app) : Boulder.wand.seite(app),
    leiste: app => app.zustand.wahl && Boulder.wand.wahlleiste(app),
    einstellungen: app => [Boulder.griffbild.abschnitt(app), Boulder.sicherung.abschnitt(app)],
    mehr: app => ({
      legeAn: tabelle => Boulder.listen.bearbeite(app, tabelle),
      formularWeg() { entwurf = null; app.zurueck(); },
      async formularFertig(id, neue) {
        app.zustand.foto = {}; entwurf = null; await app.lade();
        if (!neue) app.zurueck();
        else { Object.assign(app.zustand, { weg: false, ort: '', farbe: '', grad: '' }); app.ersetze({ seite: 'wand', route: app.breit() ? undefined : id }); if (app.breit()) document.getElementById('r-' + id)?.focus(); }
        app.abgleich.lauf(); melde(neue ? 'Route hinzugefügt' : 'Änderungen gespeichert');
      },
      /* Nach dem Scannen von der Übersicht aus. Eine angefangene Route bleibt erhalten und bekommt das Bild dazu. */
      neueRouteMit(foto, ton) { const angefangen = entwurf?.id === null; app.geheZu({ seite: 'neu' }); entwurf.form.nimm(foto, ton); if (angefangen) melde('Bild zur angefangenen Route hinzugefügt'); }
    })
  };
})();
