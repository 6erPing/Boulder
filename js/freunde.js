/* Freunde: Rangliste und Profile. Alles hier kommt fertig gerechnet vom Google Script (daten.gemeinsam), Verborgenes ist gar nicht erst dabei. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, griff, knopf, melde } = Boulder.bau, Z = Boulder.zeit, S = Boulder.sessions, R = Boulder.routen;
  /* Punkte je Stufe 1 bis 9, nur zum Anzeigen. Gerechnet wird mit denselben Zahlen in Code.gs. */
  const PUNKTE = [10, 16, 26, 41, 66, 105, 168, 268, 429], PUNKTE_FLASH = [13, 20, 32, 51, 82, 131, 210, 336, 536];
  const TEILE = [['statistik', 'Statistik'], ['sessions', 'Letzte Sessions'], ['geplant', 'Geplante Sessions'], ['routen', 'Gekletterte Routen'], ['rekorde', 'Rekorde bei Übungen']];
  const zahl = n => n.toLocaleString('de-DE'), viele = (n, eins, mehr) => `${n} ${n === 1 ? eins : mehr}`, punkte = n => `${zahl(n)} ${n === 1 ? 'Punkt' : 'Punkte'}`;
  const name = (daten, id) => daten.gemeinsam?.leute.find(p => p.id === id)?.name || 'Unbekannt';

  /* Wer gleich viele Punkte hat, teilt sich den Platz */
  function plaetze(rangliste, zeit) {
    const l = rangliste.map(x => ({ id: x.id, ...x[zeit] })).sort((a, b) => b.punkte - a.punkte || b.routen - a.routen);
    return l.map(x => ({ ...x, platz: l.findIndex(y => y.punkte === x.punkte) + 1 }));
  }

  /* Solange die Zusammenfassung fehlt */
  function fehlt(app) {
    const text = el('p', { className: 'mut' }, 'Wird geladen, sobald die App Verbindung zu Google hat');
    app.abgleich.freundeFehlen().then(alt => { if (alt) text.textContent = 'Rangliste und Profile brauchen die neue Fassung vom Google Script'; });
    return text;
  }

  function regeln() {
    return el('details', { className: 'box' }, el('summary', {}, 'So entstehen die Punkte'),
      el('p', { className: 'sec' }, 'Jede geschaffte Route zählt einmal, nach der offiziellen Stufe. Jede Stufe bringt 1,6-mal so viel wie die davor, geflasht gibt es 25 % mehr. Der Monat richtet sich danach, wann du die Route zuerst geschafft hast'),
      el('table', { className: 'regeln punkte' }, el('thead', {}, el('tr', {}, ['Stufe', 'Geschafft', 'Geflasht'].map(t => el('th', { scope: 'col' }, t)))), el('tbody', {}, PUNKTE.map((p, i) => el('tr', {}, el('th', { scope: 'row' }, String(i + 1)), el('td', {}, String(p)), el('td', {}, String(PUNKTE_FLASH[i])))))));
  }

  function seite(app) {
    const { daten } = app, g = daten.gemeinsam, ich = R.ich(daten), z = app.zustand.freunde, oeffne = id => app.geheZu({ seite: 'profil', person: id });
    const kopf = el('div', { className: 'wandkopf' }, el('div', {}, el('h1', { className: 'h' }, 'Rangliste'), app.statuszeile()), g && el('div', { className: 'aktionen' }, knopf('Mein Profil', () => oeffne(ich), { className: 'btn s' })));
    if (!g) return el('div', { className: 'freunde' }, kopf, fehlt(app));
    const l = plaetze(g.rangliste, z.zeit), ohne = g.profile.filter(p => !l.some(x => x.id === p.id));
    return el('div', { className: 'freunde' }, kopf,
      el('div', { className: 'reiter' }, [['monat', 'Dieser Monat'], ['gesamt', 'Gesamt']].map(([w, t]) => el('button', { type: 'button', id: 'rang-' + w, 'aria-pressed': String(z.zeit === w), onclick: () => { z.zeit = w; app.zeichne(); } }, t))),
      el('ol', { className: 'rangliste' }, l.map(x => el('li', {}, el('button', { type: 'button', id: 'rang-' + x.id, className: x.id === ich ? 'ich' : '', onclick: () => oeffne(x.id) },
        el('span', { className: 'platz' }, String(x.platz)), el('span', { className: 'kurz' }, name(daten, x.id), x.id === ich && el('span', { className: 'mut' }, ' du'), el('span', { className: 'mut unten' }, x.routen ? `${viele(x.routen, 'Route', 'Routen')}${x.flash ? `, ${x.flash} geflasht` : ''}` : 'Noch keine Route')),
        el('span', { className: 'grad' }, zahl(x.punkte)), symbol('rechts'), el('span', { className: 'anteil', 'aria-hidden': 'true' }, el('i', { style: `width:${x.punkte / Math.max(1, ...l.map(y => y.punkte)) * 100}%` })))))),
      g.profile.length === 1 && el('p', { className: 'mut absatz' }, 'Noch bist du allein. Freunde erscheinen hier, sobald sie ihren Code eingegeben haben'),
      ohne.length > 0 && el('section', { className: 'absatz' }, el('h2', { className: 'h3' }, 'Nicht in der Rangliste'), ohne.map(p => el('button', { type: 'button', id: 'ohne-' + p.id, className: 'versuch ohne', onclick: () => oeffne(p.id) }, el('span', { className: 'kurz' }, name(daten, p.id)), symbol('rechts')))),
      regeln());
  }

  /* ---------- Profil ---------- */

  const tag = t => el('span', { className: 'mut' }, Z.kurz(t));
  const INHALT = {
    statistik(app, p) {
      const s = p.statistik, summe = i => s.stufen.reduce((n, x) => n + x[i], 0), hoch = s.stufen.findLastIndex(x => x[0]) + 1, meiste = Math.max(1, ...s.stufen.map(x => x[0]));
      const wert = (t, w) => el('div', {}, el('div', { className: 'mut' }, t), el('b', {}, w)), teil = (n, art) => n > 0 && el('i', { className: art, style: `width:${n / meiste * 100}%` });
      return [el('div', { className: 'kennzahlen' }, wert('Geschafft', zahl(summe(0))), wert('Geflasht', zahl(summe(1))), wert('Schwerste', hoch ? String(hoch) : '–'), 'sessions' in s ? wert('Sessions', zahl(s.sessions)) : wert('Versuche', zahl(s.versuche))),
        hoch > 0 && el('div', {}, el('div', { className: 'legende mut' }, el('span', {}, el('i', { className: 'flash' }), 'Geflasht'), el('span', {}, el('i', { className: 'rest' }), 'Ohne Flash')),
          el('ul', {}, s.stufen.map(([alle, flash], i) => ({ alle, flash, stufe: i + 1 })).filter(x => x.stufe <= hoch).reverse().map(x => el('li', { className: 'stufe', 'aria-label': `Stufe ${x.stufe}: ${x.alle}, davon ${x.flash} geflasht` }, el('span', {}, String(x.stufe)), el('span', { className: 'balkenteil' }, teil(x.flash, 'flash'), teil(x.alle - x.flash, 'rest')), el('span', { className: x.alle ? '' : 'mut' }, String(x.alle))))))];
    },
    sessions: (app, p) => p.sessions.length ? p.sessions.map(s => el('div', { className: 'profilzeile' }, el('span', {}, Z.kurz(s.start), el('span', { className: 'mut' }, s.laeuft ? ' läuft gerade' : Z.uhr(s.ende) && Z.uhr(s.start) ? ' ' + Z.dauer(Z.minuten(Z.ms(s.start), Z.ms(s.ende))) : '')), el('span', { className: 'sec' }, `${viele(s.routen, 'Route', 'Routen')}, ${s.geschafft} geschafft`))) : 'Noch keine Session',
    geplant: (app, p) => p.geplant.length ? p.geplant.map(start => el('div', { className: 'profilzeile' }, el('span', {}, Z.kurz(start)), el('span', { className: 'sec' }, Z.uhr(start) && 'ab ' + Z.uhr(start)))) : 'Nichts geplant',
    routen(app, p) {
      const { daten } = app, da = p.routen.liste.map(x => ({ ...x, r: daten.routen.find(r => r.id === x.route) })).filter(x => x.r);
      return da.length ? [da.map(x => el('button', { type: 'button', className: 'versuch', id: 'pr-' + x.route, onclick: () => app.oeffneRoute(x.route) }, griff(Boulder.wand.farbwerte(daten, x.r)), el('span', { className: 'kurz' }, Boulder.wand.name(daten, x.r), el('span', { className: 'mut' }, ` ${x.r.schwierigkeit}`)), el('span', { className: 'sec' }, x.flash && 'geflasht'), x.am ? tag(x.am) : el('span'))),
        p.routen.anzahl > da.length && el('p', { className: 'mut' }, `${da.length} von ${p.routen.anzahl}`)] : 'Noch keine Route geschafft';
    },
    rekorde(app, p) {
      const da = R.sortiert(app.daten.uebungen).map(u => ({ u, x: p.rekorde.find(x => x.uebung === u.id) })).filter(x => x.x);
      return da.length ? da.map(({ u, x }) => el('div', { className: 'profilzeile' }, el('span', {}, u.name), el('span', {}, S.wert(u, x.wert), x.am && [' ', tag(x.am)]))) : 'Noch kein Rekord';
    }
  };

  /* Der Schalter wirkt erst, wenn Google es bestätigt hat. Sonst glaubte man etwas verborgen, das andere noch sehen. */
  async function stelle(app, bereich, an) {
    await app.einmal(async () => {
      const g = app.daten.gemeinsam, ich = R.ich(app.daten), p = g.profile.find(p => p.id === ich), sichtbar = p.sichtbar.filter(b => b !== bereich).concat(an ? bereich : []);
      try {
        await Boulder.verbindung.rufe(await app.speicher.einstellung('zugang'), 'sichtbar', { bereiche: sichtbar });
        await app.speicher.einstellung('gemeinsam', { ...g, profile: g.profile.map(x => x === p ? { ...p, sichtbar } : x) });
        await app.lade(); app.zeichne(); app.abgleich.lauf(); melde(an ? 'Jetzt für alle sichtbar' : 'Jetzt nur für dich sichtbar');
      } catch (f) { app.zeichne(); throw f; }
    });
  }
  const schalter = (app, p, bereich) => el('label', { className: 'zeile sichtbar' }, el('span', { className: 'sec' }, 'Für alle sichtbar'), el('input', { type: 'checkbox', className: 'schieber', role: 'switch', id: 'sicht-' + bereich, checked: p.sichtbar.includes(bereich), onchange: e => stelle(app, bereich, e.target.checked) }));

  function profil(app, { person }) {
    const { daten } = app, g = daten.gemeinsam, ich = R.ich(daten), p = g?.profile.find(p => p.id === person), eigen = person === ich;
    const zurueck = knopf('', () => app.zurueck(), { className: 'btn eck', 'aria-label': 'Zurück zur Rangliste', id: 'zurueck' }, 'links');
    if (!p) return el('div', { className: 'profil' }, el('div', { className: 'reihe oben' }, zurueck, el('h1', { className: 'h' }, 'Profil')), g ? el('p', { className: 'mut' }, 'Dieses Profil gibt es nicht mehr') : fehlt(app));
    const platz = zeit => plaetze(g.rangliste, zeit).find(x => x.id === person), gesamt = platz('gesamt'), monat = platz('monat');
    const teile = TEILE.filter(([k]) => p[k]).map(([k, titel]) => el('section', { className: 'box', id: 'teil-' + k }, el('h2', { className: 'h3' }, titel), (inhalt => typeof inhalt === 'string' ? el('p', { className: 'mut' }, inhalt) : el('div', {}, inhalt))(INHALT[k](app, p)), eigen && schalter(app, p, k)));
    return el('div', { className: 'profil' }, el('div', { className: 'reihe oben' }, zurueck, el('h1', { className: 'h' }, name(daten, person))),
      eigen && el('p', { className: 'sec' }, 'So sieht dein Profil aus. Bei jedem Teil bestimmst du, ob ihn alle sehen oder nur du'),
      gesamt && el('section', { className: 'box', id: 'teil-rangliste' }, el('h2', { className: 'h3' }, 'Rangliste'), el('div', { className: 'kennzahlen zweier' }, [['Dieser Monat', monat], ['Gesamt', gesamt]].map(([t, x]) => el('div', {}, el('div', { className: 'mut' }, t), el('b', {}, zahl(x.punkte)), el('div', { className: 'mut' }, `${x.punkte === 1 ? 'Punkt' : 'Punkte'}, Platz ${x.platz}`), x.korrektur && el('div', { className: 'mut' }, `${x.korrektur > 0 ? '+' : '−'}${zahl(Math.abs(x.korrektur))} vom Admin`)))), eigen && schalter(app, p, 'rangliste')),
      teile, !gesamt && !teile.length && el('p', { className: 'mut' }, `${name(daten, person)} zeigt gerade nichts`),
      eigen && el('p', { className: 'mut' }, 'Sind deine letzten Sessions verborgen, stehen Routen und Rekorde bei anderen ohne Datum da. Kommentare an Routen sehen immer alle. Wer die Verwaltung hat, kann alle Einträge lesen und berichtigen, auch verborgene'));
  }

  Boulder.freunde = { seite, profil, plaetze, name, punkte, PUNKTE, PUNKTE_FLASH };
})();
