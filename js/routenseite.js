/* Eine Route mit Fotos, Angaben und Bewertungen. In Boulder dazu die eigene Wertung, Sessions und Kommentare, in der Verwaltung alles zum Ändern. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, streifen, schriftAuf, knopf, feld, auswahl, tag, heute, frage, melde } = Boulder.bau, R = Boulder.routen, W = Boulder.wand, S = Boulder.sessions;

  const linkname = url => { const h = new URL(url).hostname.replace(/^(www|m)\./, ''); return { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'instagram.com': 'Instagram' }[h] || h; };

  /* Wie oft welche Stufe vergeben wurde. Hilft einzuschätzen, wie schwer die Route wirklich ist. */
  function bewertungen(app, r) {
    const v = R.verteilung(app.daten, r), meiste = Math.max(...v.stufen.map(s => s.anzahl)), pflegt = app.art === 'verwaltung';
    const hinweis = el('p', { className: 'mut', hidden: true }, 'Bleibt auf diesem Gerät, bis das Google Script die neue Fassung hat');
    if (!pflegt && R.meineWertung(app.daten, r)) app.abgleich.wertungenNurHier().then(hier => { hinweis.hidden = !hier; });
    return el('section', { className: 'stapel bewertungen' }, el('h3', { className: 'h3' }, 'Bewertungen'),
      !pflegt && auswahl('Deine Wertung', [['', 'Noch keine'], ...app.GRADE], R.meineWertung(app.daten, r), wert => app.einmal(async () => { await R.bewerte(app.speicher, r.id, wert, R.ich(app.daten)); await app.neu(); }), { id: 'wertung' }), hinweis,
      v.anzahl ? el('ul', {}, v.stufen.map(s => el('li', {}, el('span', {}, `${s.anzahl}× mit ${s.stufe} bewertet`), el('span', { className: 'balkenbahn', 'aria-hidden': 'true' }, el('span', { style: `width:${s.anzahl / meiste * 100}%` }))))) : el('p', { className: 'sec' }, 'Noch keine Bewertung'),
      v.anzahl > 1 && el('p', { className: 'sec' }, `Im Schnitt ${v.schnitt.toLocaleString('de-DE', { maximumFractionDigits: 1 })}, offiziell ${r.schwierigkeit}`));
  }

  function routenseite(app, r) {
    const { daten, speicher } = app, werte = r.farben.length ? W.farbwerte(daten, r) : ['#808080'], pflegt = app.art === 'verwaltung', fotos = W.fotosVon(daten, r.id), merk = app.zustand.foto;
    const kommentare = daten.kommentare.filter(k => k.route === r.id).sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am));
    const verlauf = [...R.stand(daten).get(r.id).sessions.values()].map(v => ({ v, s: daten.sessions.find(s => s.id === v.session) })).sort((a, b) => Boulder.zeit.ms(b.s.start) - Boulder.zeit.ms(a.s.start));
    const links = r.links.filter(l => R.link(l));
    let leiste = null;
    /* Gehört zum gerade gezeigten Foto */
    const griffe = el('div', { className: 'f2' }), maleGriffe = i => { const mit = fotos[i].griffe?.length; griffe.replaceChildren(...(pflegt ? [knopf(mit ? 'Griffe ändern' : 'Griffe antippen', () => Boulder.griffbild.oeffne(app, fotos[i]))] : []), ...(mit ? [Boulder.griffbild.schalter('btn')] : [])); };
    if (fotos.length) leiste = Boulder.fotoleiste.leiste(app.bilder, fotos, {
      start: merk.route === r.id ? Math.min(merk.i, fotos.length - 1) : 0, wechsel: i => { if (app.zustand.foto.route === r.id && app.zustand.foto.i === i && griffe.firstChild) return; app.zustand.foto = { route: r.id, i }; maleGriffe(i); },
      antippen: i => Boulder.fotoleiste.vollbild(app.bilder, fotos, i, j => { if (leiste.isConnected) { Boulder.fotoleiste.zeige(leiste, j, 'sofort'); leiste.firstElementChild.focus({ preventScroll: true }); } else { app.zustand.foto = { route: r.id, i: j }; app.zeichne(); } })
    });

    if (fotos.length) maleGriffe(merk.route === r.id ? Math.min(merk.i, fotos.length - 1) : 0);

    const eingabe = el('textarea', { className: 'inp', id: 'kommentar-' + r.id, maxLength: 5000, oninput: () => { dazu.disabled = !eingabe.value.trim(); } });
    const dazu = knopf('Kommentar hinzufügen', async () => { const t = eingabe.value; eingabe.value = ''; await R.kommentiere(speicher, r.id, t); app.neu(); }, { disabled: true });
    const abdatum = el('input', { className: 'inp', type: 'date', id: 'ab-' + r.id, value: heute(), max: heute() });

    const angabe = (name, wert) => el('div', {}, el('div', { className: 'mut' }, name), el('div', {}, wert));
    return el('article', { className: 'route' },
      el('button', { type: 'button', className: 'zurueck', 'aria-label': 'Route schließen', onclick: () => app.schliesseRoute() }, symbol('kreuz')),
      leiste || el('div', { className: 'leiste' }, el('div', { className: 'foto keins' }, symbol('kamera'), 'Noch kein Foto')),
      el('div', { className: 'innen' },
        el('h2', { className: 'titel', tabIndex: -1 }, el('span', { className: 'gradmarke', style: `--f:${werte[0]};--s:${werte.length > 1 ? streifen(werte.slice(1), 'to right') : 'none'};color:${schriftAuf(werte[0])}` }, el('span', { className: 'vh' }, 'Schwierigkeit '), String(r.schwierigkeit)), W.name(daten, r)),
        !pflegt && !r.abgeschraubt_am && knopf('Versuche eintragen', () => Boulder.eintragen.oeffne(app, { route: r.id }), { className: 'btn p voll' }),
        fotos.length > 0 && griffe,
        el('div', { className: 'angaben' }, angabe('Ende', r.ende === 'topout' ? 'Top-Out' : 'Top-Griff'), angabe('Geschraubt', tag(r.geschraubt_am) || 'unbekannt'), !pflegt && r.abgeschraubt_am && angabe('Abgeschraubt', tag(r.abgeschraubt_am))),
        bewertungen(app, r), pflegt && Boulder.admin.zuRoute(app, r),
        links.length > 0 && el('ul', { className: 'links' }, links.map(l => el('li', {}, el('a', { href: l, target: '_blank', rel: 'noopener noreferrer' }, symbol('link'), linkname(l))))),
        !pflegt && el('section', {}, el('h3', { className: 'h3 absatz' }, !verlauf.length ? 'Noch in keiner Session geklettert' : verlauf.length === 1 ? 'In 1 Session geklettert' : `In ${verlauf.length} Sessions geklettert`),
          verlauf.map(({ v, s }) => el('button', { type: 'button', className: 'verlauf', id: 'verlauf-' + s.id, 'aria-label': `${Boulder.sessionseite.name(s)}, ${S.versuche(v.versuche)}, ${v.geschafft ? 'geschafft' : 'offen'}, ändern`, onclick: () => Boulder.sessionseite.versucheFenster(app, v) },
            el('span', {}, Boulder.sessionseite.name(s)), el('span', { className: 'sec' }, S.versuche(v.versuche)), el('span', { className: v.geschafft ? '' : 'mut' }, v.geschafft ? 'geschafft' : 'offen'), symbol('stift')))),
        !pflegt && el('section', { className: 'stapel' }, el('h3', { className: 'h3' }, 'Kommentare'),
          kommentare.map(k => el('div', { className: 'kommentar' }, el('p', {}, k.text), el('div', { className: 'reihe mut' }, el('span', {}, `${R.vonMir(daten, k) ? 'Du' : Boulder.freunde.name(daten, k.person)}, ${tag(k.erstellt_am)}`),
            R.vonMir(daten, k) && knopf('Löschen', async () => { await speicher.loesche('Kommentare', k.id); await app.neu(); melde('Kommentar gelöscht', 'Rückgängig', async () => { await speicher.speichere('Kommentare', { id: k.id, geloescht: false }); app.neu(); }); }, { className: 'link', 'aria-label': `Kommentar vom ${tag(k.erstellt_am)} löschen` })))),
          feld('Neuer Kommentar', eingabe), dazu),
        pflegt && el('div', { className: 'box' }, r.abgeschraubt_am
          ? [el('h3', { className: 'h3' }, `Abgeschraubt am ${tag(r.abgeschraubt_am)}`), knopf('Hängt doch noch', async () => { await R.schraubeAb(speicher, [r.id], null); await app.neu(); melde('Hängt wieder an der Wand'); })]
          : [el('h3', { className: 'h3' }, 'Hängt gerade'), el('div', { className: 'f2 unten' }, feld('Abgeschraubt am', abdatum), knopf('Abschrauben', async () => {
            const am = abdatum.value || heute(); await R.schraubeAb(speicher, [r.id], am); await app.neu();
            melde(`Abgeschraubt am ${tag(am)}`, 'Rückgängig', async () => { await R.schraubeAb(speicher, [r.id], null); app.neu(); });
          }, { className: 'btn hoch' }))]),
        pflegt && el('div', { className: 'f2' }, knopf('Bearbeiten', () => app.geheZu({ seite: 'bearbeiten', route: r.id }), {}, 'stift'), knopf('Löschen', async () => {
          const n = verlauf.length;
          if (await frage({ titel: 'Route löschen?', text: `${W.name(daten, r)} verschwindet mit allen Fotos, Bewertungen und Kommentaren${n ? ` und Versuchen aus ${n === 1 ? 'einer Session' : n + ' Sessions'}` : ''}. Hängt sie nur nicht mehr, nimm Abschrauben`, ja: 'Endgültig löschen' }) !== 'ja') return;
          await R.loesche(speicher, app.daten, r.id); app.schliesseRoute(); await app.neu(); melde('Route gelöscht');
        }))));
  }

  Boulder.routenseite = routenseite;
})();
