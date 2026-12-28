/* Verwaltung: Admin. Einträge aller Personen berichtigen, die Rangliste steuern und die Standard-Farbe für alle setzen.
   Einträge laufen über den normalen Abgleich: Die Verwaltung bekommt alles und darf alles ändern, jeder Eintrag bleibt bei seiner Person. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, knopf, feld, auswahl, frage, melde } = Boulder.bau, S = Boulder.sessions, R = Boulder.routen, Z = Boulder.zeit, W = Boulder.wand;
  const MIT_ADMIN = 6, MIT_GRIFFWERTEN = 7, SCHRITT = 20; // ab diesen Fassungen kennt das Script Punkte, Rangliste und Standard-Farbe, dann auch die Standard-Werte für Griffe
  const fassung = app => parseInt(app.daten.gemeinsam?.marke) || 0; // steht vorne in der Marke der Zusammenfassung
  const leer = () => ({ zeit: 'monat', art: '', zahl: SCHRITT, sessions: 5, griffe: null });
  const wer = x => x.person || R.ICH, name = (app, id) => Boulder.freunde.name(app.daten, id), zahl = n => n.toLocaleString('de-DE');
  const routeText = (daten, id) => { const r = daten.routen.find(r => r.id === id); return `${W.name(daten, r)} ${r.schwierigkeit}`; };

  /* ---------- Die App mit den Augen einer Person ---------- */

  /* Dieselben Daten, aber nur ihre eigenen Einträge. So passen die Fenster aus Boulder auch hier. */
  const gemerkt = new WeakMap();
  function datenVon(daten, person) {
    if (!gemerkt.has(daten)) gemerkt.set(daten, new Map());
    const m = gemerkt.get(daten), nur = l => l.filter(x => wer(x) === person);
    if (!m.has(person)) m.set(person, { ...daten, ich: person, ...Object.fromEntries(['sessions', 'begehungen', 'uebungseintraege', 'wertungen', 'kommentare'].map(k => [k, nur(daten[k])])) });
    return m.get(person);
  }
  function als(app, person) {
    const a = Object.create(app, { daten: { get: () => datenVon(app.daten, person) } });
    a.zustand = { eintrag: {}, nochBis: {} };
    a.speicher = { ...app.speicher, speichere: (tabelle, felder) => app.speicher.speichere(tabelle, { ...felder, person }) };
    return a;
  }

  /* ---------- Fenster ---------- */

  const rueckgaengig = (app, tabelle, ids) => async () => { for (const id of ids) await app.speicher.speichere(tabelle, { id, geloescht: false }); app.neu(); };
  async function weg(app, tabelle, ids, text) { for (const id of ids) await app.speicher.loesche(tabelle, id); await app.neu(); melde(text, 'Rückgängig', rueckgaengig(app, tabelle, ids)); }

  /* Hatte die Person schon in einer früheren Session Versuche an dieser Route? Dann ist kein Flash mehr möglich. */
  function frueher(daten, route, session) {
    const start = id => Z.ms(daten.sessions.find(s => s.id === id)?.start);
    return [...(R.stand(daten).get(route)?.sessions.keys() || [])].some(id => id !== session && start(id) < start(session));
  }
  const geflasht = (daten, v) => v.geschafft && v.versuche === 1 && v.flash !== false && !frueher(daten, v.route, v.session);

  /* v kommt aus Boulder.routen.stand oder ist nur { session } für neue Versuche */
  async function versuchFenster(app, person, v) {
    const a = als(app, person), { daten } = a, neu = !v.ids, s = daten.sessions.find(x => x.id === v.session);
    let route = v.route || '', ok = neu ? 'ja' : geflasht(daten, v) ? 'flash' : v.geschafft ? 'ja' : '';
    const n = el('input', { className: 'inp', id: 'anzahl', type: 'number', min: 1, max: 99, inputmode: 'numeric', value: v.versuche || 1 });
    const routen = [...daten.routen].sort((x, y) => !!x.abgeschraubt_am - !!y.abgeschraubt_am || R.angelegt(y.id) - R.angelegt(x.id)).map(r => [r.id, routeText(daten, r.id) + (r.abgeschraubt_am ? ', abgeschraubt' : '')]);
    const antwort = await frage({
      titel: neu ? 'Versuche hinzufügen' : 'Versuche ändern', text: `${name(app, person)}, ${Boulder.sessionseite.name(s)}`, ja: neu ? 'Hinzufügen' : 'Speichern', mehr: neu ? [] : [['weg', 'Löschen']],
      felder: [auswahl('Route', [...(neu ? [['', 'Bitte wählen']] : []), ...routen], route, w => { route = w; }, { id: 'versuchroute' }),
        el('div', { className: 'f2' }, feld('Versuche', n), auswahl('Ergebnis', [['flash', 'Geflasht'], ['ja', 'Geschafft'], ['', 'Noch offen']], ok, w => { ok = w; if (w === 'flash') n.value = 1; }, { id: 'ergebnis' }))],
      pruefe: () => !route ? 'Wähle eine Route' : !/^[1-9]\d?$/.test(n.value) ? 'Gib eine Zahl von 1 bis 99 ein' : ok !== 'flash' ? '' : +n.value > 1 ? 'Geflasht heißt beim ersten Versuch. Wähle sonst „Geschafft“'
        : frueher(daten, route, v.session) ? 'Geflasht geht nur beim allerersten Versuch. An dieser Route gibt es schon frühere' : ''
    });
    if (!antwort) return;
    await app.einmal(async () => {
      if (antwort === 'weg') return weg(a, 'Begehungen', v.ids, 'Versuche gelöscht');
      const felder = { route, versuche: +n.value, geschafft: !!ok, flash: ok === 'flash' ? true : ok && +n.value === 1 ? false : null };
      if (neu) await S.trageEin(a.speicher, 'Begehungen', [v.session], felder); else await S.aendereVersuche(a.speicher, v.ids, felder);
      await app.neu(); melde(neu ? 'Versuche hinzugefügt' : 'Versuche geändert');
    });
  }

  async function uebungFenster(app, person, session, u) {
    const a = als(app, person), { daten } = a, da = R.sortiert(daten.uebungen).filter(x => !x.ausgeblendet || x.id === u?.uebung);
    let uebung = u?.uebung || da[0].id;
    const w = el('input', { className: 'inp', id: 'uebungswert', inputmode: 'decimal', autocomplete: 'off', value: u ? String(u.wert).replace('.', ',') : '' });
    const antwort = await frage({
      titel: u ? 'Übung ändern' : 'Übung hinzufügen', text: `${name(app, person)}, ${Boulder.sessionseite.name(daten.sessions.find(s => s.id === session))}`, ja: u ? 'Speichern' : 'Hinzufügen', mehr: u ? [['weg', 'Löschen']] : [],
      felder: [el('div', { className: 'f2' }, auswahl('Übung', da.map(x => [x.id, `${x.name} (${x.einheit})`]), uebung, x => { uebung = x; }, { id: 'uebungswahl' }), feld('Wert', w))], pruefe: () => S.zahl(w.value) ? '' : 'Gib eine Zahl über 0 ein'
    });
    if (!antwort) return;
    await app.einmal(async () => {
      if (antwort === 'weg') return weg(a, 'Uebungseintraege', [u.id], 'Übung gelöscht');
      const felder = { uebung, wert: S.zahl(w.value) };
      if (u) await a.speicher.speichere('Uebungseintraege', { id: u.id, ...felder }); else await S.trageEin(a.speicher, 'Uebungseintraege', [session], felder);
      await app.neu(); melde(u ? 'Übung geändert' : 'Übung hinzugefügt');
    });
  }

  async function wertungFenster(app, person, route, bisher) {
    const a = als(app, person); let wert = bisher;
    const antwort = await frage({ titel: 'Bewertung ändern', text: `${name(app, person)}, ${routeText(app.daten, route)}`, felder: [auswahl('Wertung', app.GRADE, wert, w => { wert = +w; }, { id: 'wertungswahl' })], ja: 'Speichern', mehr: [['weg', 'Löschen']] });
    if (!antwort) return;
    const setze = async w => { await R.bewerte(a.speicher, route, w, person); await app.neu(); };
    await app.einmal(async () => {
      if (antwort === 'weg') { await setze(null); melde('Bewertung gelöscht', 'Rückgängig', () => setze(bisher)); } else { await setze(wert); melde('Bewertung geändert'); }
    });
  }

  async function kommentarFenster(app, k) {
    const a = als(app, wer(k)), text = el('textarea', { className: 'inp', id: 'kommentartext', maxLength: 5000, value: k.text || '' });
    const antwort = await frage({ titel: 'Kommentar ändern', text: `${name(app, wer(k))}, ${routeText(app.daten, k.route)}`, felder: [feld('Kommentar', text)], ja: 'Speichern', mehr: [['weg', 'Löschen']], pruefe: () => text.value.trim() ? '' : 'Schreib etwas oder nimm Löschen' });
    if (!antwort) return;
    await app.einmal(async () => {
      if (antwort === 'weg') return weg(a, 'Kommentare', [k.id], 'Kommentar gelöscht');
      await a.speicher.speichere('Kommentare', { id: k.id, text: text.value.trim() }); await app.neu(); melde('Kommentar geändert');
    });
  }

  /* ---------- Alle Einträge in einer Liste ---------- */

  const ARTEN = [['', 'Alle'], ['versuch', 'Versuche'], ['wertung', 'Bewertungen'], ['kommentar', 'Kommentare'], ['uebung', 'Übungen']];
  const listen = new WeakMap();
  /* Neueste zuerst. Einträge zu gelöschten Routen, Sessions oder Übungen zählen nirgends und fehlen deshalb auch hier. */
  function eintraege(app) {
    const { daten } = app; if (listen.has(daten)) return listen.get(daten);
    const route = new Set(daten.routen.map(r => r.id)), session = new Map(daten.sessions.map(s => [s.id, s])), l = [];
    for (const { sessions } of R.stand(daten).values()) for (const v of sessions.values()) {
      const person = wer(session.get(v.session)), d = datenVon(daten, person);
      l.push({ art: 'versuch', id: v.ids[0], person, route: v.route, am: Math.max(...v.ids.map(R.angelegt)), titel: routeText(daten, v.route), text: `${S.versuche(v.versuche)}, ${geflasht(d, v) ? 'geflasht' : v.geschafft ? 'geschafft' : 'noch offen'}`, oeffne: () => versuchFenster(app, person, v) });
    }
    const wertung = (r, person, wert, am) => l.push({ art: 'wertung', id: R.wertungsId(r, person), person, route: r, am, titel: routeText(daten, r), text: `Mit ${wert} bewertet`, oeffne: () => wertungFenster(app, person, r, wert) });
    for (const w of daten.wertungen) if (w.wert && route.has(w.route)) wertung(w.route, wer(w), w.wert, Z.ms(w.geaendert_am));
    /* Früher stand die eigene Wertung an der Route */
    for (const r of daten.routen) if (r.meine_wertung && !daten.wertungen.some(w => w.route === r.id && wer(w) === R.ICH)) wertung(r.id, R.ICH, r.meine_wertung, 0);
    for (const k of daten.kommentare) if (route.has(k.route)) l.push({ art: 'kommentar', id: k.id, person: wer(k), route: k.route, am: Z.ms(k.erstellt_am), titel: routeText(daten, k.route), text: k.text || '', oeffne: () => kommentarFenster(app, k) });
    for (const u of daten.uebungseintraege) {
      const x = daten.uebungen.find(x => x.id === u.uebung), s = session.get(u.session); if (!x || !s) continue;
      l.push({ art: 'uebung', id: u.id, person: wer(s), am: R.angelegt(u.id), titel: x.name, text: S.wert(x, u.wert), oeffne: () => uebungFenster(app, wer(s), u.session, u) });
    }
    l.sort((a, b) => b.am - a.am || a.id.localeCompare(b.id)); listen.set(daten, l);
    return l;
  }
  /* mitName: wer es war, mitTitel: um welche Route oder Übung es geht */
  const zeile = (app, e, mitName, mitTitel) => el('button', { type: 'button', className: 'eintrag', id: 'e-' + e.id, onclick: e.oeffne },
    el('span', {}, el('span', { className: 'wer' }, [mitName && name(app, e.person), mitTitel && e.titel].filter(Boolean).join(', ')), el('span', { className: 'was sec' }, e.text)), el('span', { className: 'mut' }, e.am > 0 && Z.kurz(new Date(e.am).toISOString())), symbol('stift'), el('span', { className: 'vh' }, 'ändern'));

  /* Auf der Seite einer Route: alles, was dort eingetragen ist */
  function zuRoute(app, r) {
    const l = eintraege(app).filter(e => e.route === r.id);
    return l.length > 0 && el('section', { id: 'eintraege' }, el('h3', { className: 'h3' }, 'Einträge aller Personen'), l.map(e => zeile(app, e, true)));
  }

  /* ---------- Direkt zu Google ---------- */

  async function rufe(app, aktion, daten) { await Boulder.verbindung.rufe(await app.speicher.einstellung('zugang'), aktion, daten); }
  const rang = (app, id, felder, text) => app.einmal(async () => { try { await rufe(app, 'person_rang', { id, ...felder }); await app.abgleich.lauf(); melde(text); } finally { app.zeichne(); } });
  function hinweis(app) {
    const f = fassung(app), was = f < MIT_ADMIN ? 'Rangliste und Standard-Werte' : 'Die Standard-Werte für Griffe';
    return f > 0 && f < MIT_GRIFFWERTEN && el('p', { className: 'mut', id: 'altesscript' }, `${was} brauchen die neue Fassung vom Google Script. Einträge ändern geht schon`);
  }

  async function punkteFenster(app, x) {
    const jetzt = Z.heute().slice(0, 7), summe = l => l.reduce((n, k) => n + k[1], 0), eingabe = (id, l) => el('input', { className: 'inp', id, type: 'number', step: 1, value: summe(l) });
    const monat = eingabe('punktemonat', x.korrektur.filter(k => k[0] === jetzt)), davor = eingabe('punktedavor', x.korrektur.filter(k => k[0] !== jetzt)), gut = e => /^-?\d{1,5}$/.test(e.value);
    const antwort = await frage({ titel: 'Punkte anpassen', text: `Kommt bei ${name(app, x.id)} zu den erkletterten Punkten dazu. Mit Minus ziehst du welche ab, 0 heißt keine Anpassung`, felder: [el('div', { className: 'f2' }, feld('Dieser Monat', monat), feld('Frühere Monate', davor))], ja: 'Speichern', pruefe: () => gut(monat) && gut(davor) ? '' : 'Gib ganze Zahlen mit höchstens fünf Ziffern ein' });
    if (antwort === 'ja') await rang(app, x.id, { korrektur: [[jetzt, +monat.value], ['', +davor.value]] }, 'Punkte angepasst');
  }

  /* ---------- Übersicht ---------- */

  function personen(app) {
    const { daten } = app, z = app.zustand.admin, g = daten.gemeinsam, oeffne = id => app.geheZu({ seite: 'person', person: id });
    if (!g) return el('p', { className: 'mut' }, app.verbunden ? 'Wird geladen, sobald die App Verbindung zu Google hat' : 'Verbinde die App zuerst unter Einstellungen mit Google');
    const mitPunkten = new Map((g.rangliste || []).map(x => [x.id, x])), zeigt = x => x && !x.ohne && !x.verborgen;
    const plaetze = new Map(Boulder.freunde.plaetze((g.rangliste || []).filter(zeigt), z.zeit).map(x => [x.id, x])), wert = p => mitPunkten.get(p.id)?.[z.zeit].punkte ?? -1;
    const l = [...g.leute].sort((a, b) => plaetze.has(b.id) - plaetze.has(a.id) || wert(b) - wert(a) || a.name.localeCompare(b.name, 'de'));
    return [g.rangliste && el('div', { className: 'reiter' }, [['monat', 'Dieser Monat'], ['gesamt', 'Gesamt']].map(([w, t]) => el('button', { type: 'button', id: 'admin-' + w, 'aria-pressed': String(z.zeit === w), onclick: () => { z.zeit = w; app.zeichne(); } }, t))),
      el('ol', { className: 'rangliste' }, l.map(p => {
        const x = mitPunkten.get(p.id), y = x?.[z.zeit], neben = !g.rangliste ? '' : !x ? 'Kein Zugang' : [x.ohne ? 'Aus der Rangliste genommen' : x.verborgen ? 'Selbst verborgen' : y.routen === 1 ? '1 Route' : `${y.routen} Routen`, y.korrektur && `${plus(y.korrektur)} angepasst`].filter(Boolean).join(', ');
        return el('li', {}, el('button', { type: 'button', id: 'person-' + p.id, onclick: () => oeffne(p.id) }, el('span', { className: 'platz' }, plaetze.has(p.id) ? String(plaetze.get(p.id).platz) : '–'), el('span', { className: 'kurz' }, p.name, el('span', { className: 'mut unten' }, neben)), el('span', { className: 'grad' }, y && zahl(y.punkte)), symbol('rechts')));
      }))];
  }
  const plus = n => (n > 0 ? '+' : '−') + zahl(Math.abs(n));

  /* Beim Schieben kommen schnell mehrere Änderungen. Gesendet wird eine nach der anderen, am Ende gilt die letzte. */
  let sendet = false;
  async function sendeGriffe(app) {
    const z = app.zustand.admin; if (sendet) return;
    sendet = true;
    try {
      for (let g; g !== z.griffe;) { g = z.griffe; await rufe(app, 'standard', { griffe: g }); Boulder.griffbild.setzeStandard(g); }
      melde('Neue Standard-Werte für alle');
    } catch (f) { melde(`Nicht gespeichert: ${f.message}`); }
    sendet = false; z.griffe = null; app.zeichne();
  }

  function standard(app) {
    const D = Boulder.darstellung, B = Boulder.griffbild, z = app.zustand.admin, sperre = (teil, ab) => { if (fassung(app) < ab) teil.querySelectorAll('button, input').forEach(b => { b.disabled = true; }); return teil; };
    const farbe = D.farben('standard', 'Akzent-Farbe', D.standard(), f => app.einmal(async () => {
      try { await rufe(app, 'standard', { farbe: f }); D.setzeStandard(f); melde('Neue Standard-Farbe für alle'); } finally { app.zeichne(); }
    }));
    /* z.griffe: was gerade eingestellt, aber noch nicht bei Google ist */
    const werte = () => z.griffe || B.standard(), leer = el('p', { className: 'mut', role: 'status' }), zeige = () => { r.zeige(werte()); leer.textContent = B.unsichtbar(werte()) ? B.UNSICHTBAR : ''; };
    const r = B.regler(app, 'standard-', { fest: true, aendere: neu => { z.griffe = { ...werte(), ...neu }; zeige(); }, sichere: () => { if (z.griffe) sendeGriffe(app); } }); zeige();
    return el('section', { className: 'box', id: 'abschnitt-standard' }, el('h2', { className: 'h3' }, 'Standard für alle'), sperre(farbe, MIT_ADMIN),
      sperre(el('div', { className: 'stapel', id: 'standard-griffe', role: 'group', 'aria-label': 'Griffe hervorheben' }, el('span', { className: 'lab' }, 'Griffe hervorheben'), r.teile, leer), MIT_GRIFFWERTEN),
      el('p', { className: 'mut' }, 'Gilt in beiden Apps für alle, die selbst nichts anderes eingestellt haben, sobald ihre App das nächste Mal Empfang hat'));
  }

  function seite(app) {
    const z = app.zustand.admin, alle = eintraege(app).filter(e => !z.art || e.art === z.art);
    return el('div', { className: 'einstellungen admin' }, el('div', { className: 'listenkopf' }, el('h1', { className: 'h' }, 'Admin'), app.statuszeile()), hinweis(app),
      el('section', { id: 'abschnitt-personen' }, el('h2', { className: 'h3' }, 'Personen und Rangliste'), personen(app)),
      el('section', { id: 'abschnitt-eintraege' }, el('h2', { className: 'h3' }, 'Zuletzt eingetragen'),
        el('div', { className: 'chips' }, ARTEN.map(([w, t]) => el('button', { type: 'button', className: 'chip', id: 'art-' + (w || 'alle'), 'aria-pressed': String(z.art === w), onclick: () => { Object.assign(z, { art: w, zahl: SCHRITT }); app.zeichne(); } }, t))),
        alle.length ? el('div', { className: 'box liste' }, alle.slice(0, z.zahl).map(e => zeile(app, e, true, true))) : el('p', { className: 'mut' }, 'Noch nichts eingetragen'),
        alle.length > z.zahl && knopf('Ältere zeigen', () => { z.zahl += SCHRITT; app.zeichne(); })),
      standard(app));
  }

  /* ---------- Eine Person ---------- */

  function person(app, { person: id }) {
    const g = app.daten.gemeinsam, z = app.zustand.admin, da = g?.leute.some(p => p.id === id), x = g?.rangliste?.find(x => x.id === id);
    const kopf = titel => el('div', { className: 'reihe oben' }, knopf('', () => app.zurueck(), { className: 'btn eck', 'aria-label': 'Zurück zu Admin', id: 'zurueck' }, 'links'), el('div', {}, el('h1', { className: 'h' }, titel), app.statuszeile()));
    if (!da) return el('div', { className: 'einstellungen' }, kopf('Person'), el('p', { className: 'mut' }, g ? 'Diese Person gibt es nicht mehr' : 'Wird geladen'));
    const a = als(app, id), { daten } = a, geplant = S.geplante(daten), alle = S.waehlbare(daten), wahl = eintraege(app).filter(e => e.person === id), vorn = name(app, id);
    const tag = s => Boulder.sessionseite.zeile(a, s, {
      versuch: v => versuchFenster(app, id, v), uebung: u => uebungFenster(app, id, s.id, u),
      dazu: s.status !== 'geplant' && [app.daten.routen.length > 0 && knopf('Versuche', () => versuchFenster(app, id, { session: s.id }), { className: 'btn s', id: 'vneu-' + s.id, 'aria-label': 'Versuche hinzufügen' }, 'plus'), R.sortiert(app.daten.uebungen).some(u => !u.ausgeblendet) && knopf('Übung', () => uebungFenster(app, id, s.id), { className: 'btn s', id: 'uneu-' + s.id, 'aria-label': 'Übung hinzufügen' }, 'plus'),
        s.status === 'laeuft' && knopf('Beenden', () => Boulder.sessionseite.fenster(a, 'ende', s), { className: 'btn s', id: 'ende-' + s.id })]
    });
    const teil = (art, titel, keins) => { const l = wahl.filter(e => e.art === art); return el('section', { className: 'box liste', id: 'teil-' + art }, el('h2', { className: 'h3' }, titel), l.length ? l.map(e => zeile(app, e, false, true)) : el('p', { className: 'mut' }, keins)); };
    const punkte = (t, y) => el('div', {}, el('div', { className: 'mut' }, t), el('b', {}, zahl(y.punkte)), el('div', { className: 'mut' }, y.korrektur ? `${plus(y.korrektur)} angepasst` : y.punkte === 1 ? 'Punkt' : 'Punkte'));
    return el('div', { className: 'einstellungen admin profil' }, kopf(vorn),
      x && el('section', { className: 'box', id: 'teil-rang' }, el('h2', { className: 'h3' }, 'Rangliste'), el('div', { className: 'kennzahlen zweier' }, punkte('Dieser Monat', x.monat), punkte('Gesamt', x.gesamt)),
        el('label', { className: 'zeile' }, el('span', { className: 'sec' }, 'In der Rangliste zeigen'), el('input', { type: 'checkbox', className: 'schieber', role: 'switch', id: 'inrangliste', checked: !x.ohne, onchange: e => rang(app, id, { ohne: !e.target.checked }, e.target.checked ? `${vorn} steht wieder in der Rangliste` : `${vorn} steht nicht mehr in der Rangliste`) })),
        x.verborgen && !x.ohne && el('p', { className: 'mut' }, 'Im eigenen Profil verborgen, deshalb sehen andere die Punkte trotzdem nicht'),
        el('div', { className: 'reihe' }, knopf('Punkte anpassen', () => punkteFenster(app, x), { id: 'punkte' }))),
      !x && hinweis(app),
      el('section', { className: 'sessions', id: 'teil-sessions' }, el('div', { className: 'wandkopf' }, el('h2', { className: 'h3' }, 'Sessions'), knopf('Nachtragen', () => Boulder.sessionseite.fenster(a, 'nachtragen'), { className: 'btn s', id: 'nachtragen' }, 'plus')),
        geplant.map(tag), alle.slice(0, z.sessions).map(tag), !geplant.length && !alle.length && el('p', { className: 'mut' }, 'Noch keine Session'), alle.length > z.sessions && knopf('Ältere zeigen', () => { z.sessions += SCHRITT; app.zeichne(); })),
      teil('wertung', 'Bewertungen', 'Noch keine Bewertung'), teil('kommentar', 'Kommentare', 'Noch kein Kommentar'));
  }

  Boulder.admin = { seite, person, zuRoute, leer };
})();
