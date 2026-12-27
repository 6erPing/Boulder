/* Statistik: Zeitraum wählen, vier Kennzahlen, Diagramme zum Antippen, offene Projekte und Rekorde */
window.Boulder = window.Boulder || {};
(() => {
  const { el, griff, knopf } = Boulder.bau, T = Boulder.statistik, S = Boulder.sessions, Z = Boulder.zeit;
  const LETZTE = 20, PROJEKTE = 5, leer = () => ({ art: 'monat', anker: '', gewaehlt: {}, mehr: false });
  const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`, monat = m => Z.monat(m + '-01'), kurzMonat = m => monat(m).slice(0, 3);

  /* Der Wert des gewählten Balkens steht rechts über dem Diagramm. Am PC reicht es, mit der Maus darüberzugehen. */
  function diagramm(z, id, titel, hinweis, werte, baue) {
    const text = el('span', { className: 'sec', id: id + '-wert' }), knoepfe = [], da = werte.findLastIndex(w => w.wert), i = Math.min(z.gewaehlt[id] ?? Math.max(da, 0), werte.length - 1);
    const zeige = n => { text.textContent = werte[n].text; knoepfe.forEach((k, m) => k.setAttribute('aria-pressed', String(m === n))); };
    werte.forEach((w, n) => knoepfe.push(baue(w, { type: 'button', id: `${id}-${n}`, 'aria-label': w.text, onclick: () => { z.gewaehlt[id] = n; zeige(n); }, onpointerenter: e => { if (e.pointerType === 'mouse') zeige(n); }, onpointerleave: e => { if (e.pointerType === 'mouse') zeige(z.gewaehlt[id] ?? i); } })));
    zeige(i);
    return [el('header', { className: 'reihe' }, el('h2', { className: 'h3 dehnt' }, titel), text), hinweis && el('p', { className: 'mut' }, hinweis), knoepfe];
  }

  /* Höchstens vier Linien mit runden Zahlen */
  function skala(hoechster, schritte) { const s = schritte.find(s => hoechster <= s * 4) || Math.ceil(hoechster / 4), oben = Math.max(1, Math.ceil(hoechster / s)); return { oben: oben * s, linien: Array.from({ length: oben }, (_, i) => (i + 1) * s) }; }
  function saeulen(z, id, titel, hinweis, werte, { schritte, name, hoechstens }) {
    const { oben, linien } = skala(Math.max(...werte.map(w => w.wert)), schritte), jede = Math.ceil(werte.length / hoechstens);
    const [kopf, zusatz, knoepfe] = diagramm(z, id, titel, hinweis, werte, (w, e) => el('button', e, el('i', { style: `height:${w.wert / oben * 100}%` })));
    knoepfe.forEach((k, i) => { const n = (werte.length - 1 - i) / jede; if (Number.isInteger(n)) k.append(el('span', { 'aria-hidden': 'true', className: n % 2 && werte.length / jede > 8 ? 'knapp' : '' }, werte[i].achse)); });
    return el('section', { id }, kopf, zusatz, el('div', { className: 'saeulen' }, linien.map(l => el('div', { className: 'linie', 'aria-hidden': 'true', style: `bottom:${l / oben * 100}%` }, el('span', {}, name(l)))), knoepfe));
  }

  function stufen(z, s) {
    const hoechste = Math.max(1, ...s.stufen.map(x => x.alle)), werte = [...s.stufen].reverse().map(x => ({ ...x, wert: x.alle, text: x.alle ? `Stufe ${x.stufe}: ${x.alle}${x.flash ? `, davon ${x.flash} im ersten Versuch` : ''}` : `Stufe ${x.stufe}: keine` }));
    const da = werte.findIndex(w => w.wert); z.gewaehlt.stufen ??= Math.max(da, 0);
    const teil = (n, art) => n > 0 && el('i', { className: art, style: `width:${n / hoechste * 100}%` });
    const [kopf, , knoepfe] = diagramm(z, 'stufen', 'Geschafft nach Schwierigkeit', '', werte, (w, e) => el('button', { ...e, className: 'stufe' }, el('span', {}, String(w.stufe)), el('span', { className: 'balkenteil' }, teil(w.flash, 'flash'), teil(w.alle - w.flash, 'rest')), el('span', { className: w.alle ? '' : 'mut' }, String(w.alle))));
    return el('section', { id: 'stufen' }, kopf, el('div', { className: 'legende mut' }, el('span', {}, el('i', { className: 'flash' }), 'Im ersten Versuch'), el('span', {}, el('i', { className: 'rest' }), 'Mit mehr Versuchen')), el('div', {}, knoepfe));
  }

  const kennzahl = (name, wert, zusatz) => el('div', {}, el('div', { className: 'mut' }, name), el('b', {}, wert ?? '–'), zusatz && el('div', { className: 'mut' }, zusatz));
  const mitVorzeichen = x => { const r = Math.round(x * 10) / 10; return r ? `${r > 0 ? '+' : '−'}${Math.abs(r).toLocaleString('de-DE', { minimumFractionDigits: 1 })}` : '±0'; };

  function seite(app) {
    const { daten } = app, z = app.zustand.statistik, g = T.grenzen(daten), kopf = el('div', { className: 'wandkopf' }, el('div', {}, el('h1', { className: 'h' }, 'Statistik'), app.statuszeile()));
    if (!g) return el('div', { className: 'statistik' }, kopf, el('p', { className: 'mut' }, 'Nach deiner ersten Session siehst du hier deinen Fortschritt'));
    /* Ohne eigene Wahl der Monat der letzten Session, sonst der gewählte, solange es dort Daten geben kann */
    const w0 = z.anker || g.letzte, anker = w0 > g.bis ? g.bis : w0 < g.von ? g.von : w0;
    const setze = neu => { Object.assign(z, neu, { gewaehlt: {} }); app.zeichne(); }, s = T.berechne(daten, { art: z.art, anker }), zeit = z.art === 'monat' ? monat(anker) : anker.slice(0, 4);
    const pfeil = (um, zeichen, text) => knopf('', () => setze({ anker: T.schiebe(z.art, anker, um) }), { className: 'btn eck', id: um < 0 ? 'frueher' : 'spaeter', 'aria-label': text, disabled: !T.kann(g, z.art, anker, um) }, zeichen);
    const wahl = el('div', { className: 'zeitraum' }, el('div', { className: 'reiter drei' }, [['monat', 'Monat'], ['jahr', 'Jahr'], ['alles', 'Alles']].map(([a, t]) => el('button', { type: 'button', id: 'zeit-' + a, 'aria-pressed': String(z.art === a), onclick: () => setze({ art: a }) }, t))),
      z.art === 'alles' ? el('p', { className: 'h3' }, `Seit ${monat(g.von)}`) : el('div', { className: 'reihe' }, pfeil(-1, 'links', z.art === 'monat' ? 'Monat davor' : 'Jahr davor'), el('p', { className: 'h3', id: 'zeitname', 'aria-live': 'polite' }, zeit), pfeil(1, 'rechts', z.art === 'monat' ? 'Monat danach' : 'Jahr danach')));

    const davor = T.schiebe(z.art, anker, -1), schwer = s.schwerste, w = s.wertung;
    const zahlen = el('div', { className: 'kennzahlen' },
      kennzahl('Sessions', String(s.sessions.length), s.vorher !== null && `${z.art === 'monat' ? monat(davor).replace(/ \d+$/, '') : davor.slice(0, 4)}: ${s.vorher}`),
      kennzahl('Dauer im Schnitt', s.dauerSchnitt !== null ? `${s.dauerSchnitt} Min.` : null, s.dauerSchnitt !== null && `Zusammen ${Z.dauer(s.dauerSumme)}`),
      kennzahl('Schwerste geschaffte', schwer && String(schwer.stufe), schwer && (schwer.routen.length === 1 ? Boulder.wand.name(daten, schwer.routen[0]) : `${schwer.routen.length} Routen`)),
      kennzahl('Deine Wertung zu offiziell', w && mitVorzeichen(w.schnitt), w && [[w.schwerer, 'schwerer'], [w.gleich, 'gleich'], [w.leichter, 'leichter']].filter(x => x[0]).map(x => x.join(' ')).join(', ')));

    const letzte = s.dauern.slice(-LETZTE), v = s.verteilung;
    const dauer = letzte.length > 0 && saeulen(z, 'dauer', 'Dauer je Session', s.dauern.length > LETZTE && `Die letzten ${LETZTE} von ${s.dauern.length}`, letzte.map(d => ({ wert: d.minuten, text: `${Z.kurz(d.session.start)}, ${Z.dauer(d.minuten)}`, achse: String(+Z.datum(d.session.start).slice(8)) + (z.art === 'monat' ? '.' : '.' + +Z.datum(d.session.start).slice(5, 7) + '.') })), { schritte: [30, 60, 120, 180], name: m => m % 60 ? `${m} Min.` : `${m / 60} Std.`, hoechstens: z.art === 'monat' ? 12 : 5 });
    const verteilt = v && s.sessions.length > 0 && saeulen(z, 'verteilung', `Sessions pro ${v.je}`, '', v.faecher.map(f => ({ wert: f.anzahl, text: `${v.je === 'Monat' ? monat(f.fach) : f.fach}: ${f.anzahl}`, achse: v.je === 'Monat' ? kurzMonat(f.fach) : f.fach })), { schritte: [1, 2, 5, 10, 20, 50], name: String, hoechstens: 12 });

    const p = T.projekte(daten), rek = T.rekorde(daten);
    return el('div', { className: 'statistik' }, kopf, wahl, zahlen,
      s.sessions.length ? el('div', { className: 'diagramme' }, verteilt, dauer, s.geschafft.length ? stufen(z, s) : el('p', { className: 'mut' }, 'In diesem Zeitraum hast du noch keine Route geschafft')) : el('p', { className: 'mut' }, z.art === 'monat' ? `Keine Session im ${zeit}` : `Keine Session in ${zeit}`),
      (p.length > 0 || rek.length > 0) && el('div', { className: 'diagramme insgesamt' },
        p.length > 0 && el('section', { id: 'projekte' }, el('h2', { className: 'h3' }, 'Offene Projekte'), el('p', { className: 'mut' }, 'Versucht, noch nicht geschafft und noch an der Wand'),
          (z.mehr ? p : p.slice(0, PROJEKTE)).map(x => el('button', { type: 'button', className: 'versuch projekt', id: 'p-' + x.route.id, onclick: () => app.oeffneRoute(x.route.id) }, griff(Boulder.wand.farbwerte(daten, x.route)), el('span', { className: 'kurz' }, Boulder.wand.name(daten, x.route), el('span', { className: 'mut' }, ` ${x.route.schwierigkeit}`)), el('span', { className: 'sec' }, `${S.versuche(x.versuche)}${x.sessions > 1 ? `, ${zahl(x.sessions, 'Session', 'Sessions')}` : ''}`))),
          !z.mehr && p.length > PROJEKTE && knopf(`Alle ${p.length} zeigen`, () => { z.mehr = true; app.zeichne(); }, { className: 'link' })),
        rek.length > 0 && el('section', { id: 'rekorde' }, el('h2', { className: 'h3' }, 'Rekorde'), el('p', { className: 'mut' }, 'Dein bester Wert je Übung, über die ganze Zeit'),
          rek.map(r => el('div', { className: 'rekord' }, el('span', { className: 'name' }, r.uebung.name, r.zuletzt !== r.wert && el('span', { className: 'mut' }, ` zuletzt ${S.wert(r.uebung, r.zuletzt)}`)), el('span', { className: 'h3' }, S.wert(r.uebung, r.wert)), el('span', { className: 'mut' }, Z.tag(r.am)))))));
  }

  Boulder.statistikseite = { seite, leer };
})();
