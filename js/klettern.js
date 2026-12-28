/* Die App Boulder: klettern, eintragen, Fortschritt sehen. Routen und Listen kommen aus der Verwaltung. */
window.Boulder = window.Boulder || {};
Boulder.gesicht = {
  art: 'boulder', speicher: 'boulder', name: 'Boulder',
  bereiche: [['wand', 'wand', 'Wand'], ['eintragen', 'plus', 'Eintragen'], ['sessions', 'buch', 'Sessions'], ['statistik', 'diagramm', 'Statistik'], ['freunde', 'leute', 'Freunde'], ['einstellungen', 'regler', 'Einstellungen', 'nurbreit']],
  unter: { zettel: 'eintragen', profil: 'freunde' }, mitRoute: ['wand', 'sessions', 'statistik', 'profil'], formulare: [],
  zustand: async speicher => ({
    eintrag: Boulder.eintragen.leer(), zettel: { ...Boulder.zettel.leer(), ...await speicher.einstellung('zettel') }, statistik: Boulder.statistikseite.leer(), freunde: { zeit: 'monat' },
    sessionzahl: 0, nochBis: await speicher.einstellung('nochBis') || {}
  }),
  /* Ohne Code und ohne Einträge gibt es nur den ersten Bildschirm */
  anfang: app => !app.verbunden && !app.daten.routen.length && !app.daten.sessions.length,
  seite: (app, s) => Boulder.gesicht.anfang(app) ? Boulder.anmelden.seite(app) : s.seite === 'profil' ? Boulder.freunde.profil(app, s) : ({ eintragen: Boulder.eintragen, zettel: Boulder.zettelseite, sessions: Boulder.sessionseite, statistik: Boulder.statistikseite, freunde: Boulder.freunde, einstellungen: Boulder.einstellungen }[s.seite] || Boulder.wand).seite(app),
  /* Leiste über der Navigation, je nach Ansicht */
  leiste(app, { seite: s }) {
    const d = app.daten;
    return s === 'eintragen' ? Boulder.eintragen.leiste(app) : s === 'zettel' ? Boulder.zettelseite.leiste(app) : s === 'sessions' || (s === 'wand' && (d.routen.length || d.sessions.length)) ? Boulder.sessionseite.leiste(app) : null;
  },
  einstellungen: app => [Boulder.griffbild.abschnitt(app), Boulder.nachricht.abschnitt(app)],
  wechsel(app) { app.zustand.eintrag.meldung = null; },
  /* Ändert sich das, etwa an einem neuen Tag, wird neu gezeichnet */
  fragen: app => Boulder.sessions.fragen(app.daten, app.zustand.nochBis).map(f => f.art + f.sessions.map(s => s.id)).join(),
  geaendert: app => Boulder.nachricht.plane(app)
};
