/* Regeln rund um Routen, Farben und Orte. Zeichnet nichts, damit es sich einzeln testen lässt. */
window.Boulder = window.Boulder || {};
(() => {
  /* Feste IDs: Auf zwei Geräten übernommen, bleiben es trotzdem nur neun Farben. */
  const FARBEN = [['Gelb', '#f2c318'], ['Grün', '#2f9e55'], ['Blau', '#2560c4'], ['Rot', '#cf342c'], ['Schwarz', '#262628'], ['Weiß', '#efefec'], ['Pink', '#e25d9f'], ['Orange', '#ee7d24'], ['Lila', '#7748b3']]
    .map(([name, farbwert], i) => ({ id: `00000000-0000-7000-8000-00000000000${i + 1}`, name, farbwert, reihenfolge: i, ausgeblendet: false }));

  /* Der Zeitpunkt des Anlegens steckt vorne in der ID */
  const angelegt = id => parseInt(id.replace('-', '').slice(0, 12), 16) || 0;
  const sortiert = liste => [...liste].sort((a, b) => (a.reihenfolge ?? 1e9) - (b.reihenfolge ?? 1e9) || a.name?.localeCompare(b.name, 'de') || 0);

  /* Versuche je Route und Session, zusammengezählt. Einträge ohne bekannte Route oder Session zählen nicht. */
  const gemerkt = new WeakMap();
  function stand(daten) {
    if (gemerkt.has(daten)) return gemerkt.get(daten);
    const m = new Map(daten.routen.map(r => [r.id, { versuche: 0, geschafft: false, sessions: new Map() }])), sessions = new Set(daten.sessions.map(s => s.id));
    for (const g of daten.begehungen) {
      const r = m.get(g.route); if (!r || !sessions.has(g.session)) continue;
      if (!r.sessions.has(g.session)) r.sessions.set(g.session, { route: g.route, session: g.session, versuche: 0, geschafft: false, flash: null, ids: [] });
      const s = r.sessions.get(g.session);
      for (const x of [r, s]) { x.versuche += g.versuche || 0; x.geschafft ||= !!g.geschafft; }
      if (g.flash === false) s.flash = false;
      s.ids.push(g.id);
    }
    gemerkt.set(daten, m);
    return m;
  }
  const STATUS = { neu: 'Neu', offen: 'Offen', geschafft: 'Geschafft' };
  const status = (daten, id) => { const s = stand(daten).get(id); return !s?.sessions.size ? 'neu' : s.geschafft ? 'geschafft' : 'offen'; };

  /* Einträge ohne Person stammen von diesem Gerät oder aus der Zeit vor den Freunden */
  const ich = daten => daten.ich || ICH, vonMir = (daten, x) => !x.person || x.person === ich(daten);

  /* Wertungen: Die ID folgt aus Route und Person, so überschreibt jede ihre eigene Wertung, auch von zwei Geräten aus. */
  const ICH = '00000000-0000-4000-8000-000000000001';
  const wertungsId = (route, person = ICH) => [...route].map((z, i) => z === '-' ? z : (parseInt(z, 16) ^ parseInt(person[i], 16)).toString(16)).join('');
  /* Früher stand die Wertung an der Route. Sie zählt mit, bis es eine neue gibt, auch eine zurückgenommene.
     In Boulder kommen die Wertungen der anderen gezählt und ohne Namen vom Google Script. */
  function wertungen(daten, r) {
    const l = (daten.wertungen || []).filter(w => w.route === r.id).map(w => ({ person: w.person || ich(daten), wert: w.wert })), andere = daten.gemeinsam?.wertungen;
    if (r.meine_wertung && !l.some(w => w.person === ICH)) l.push({ person: ICH, wert: r.meine_wertung });
    if (!andere) return l.filter(w => w.wert);
    return [...l.filter(w => w.wert && w.person === ich(daten)), ...Object.entries(andere[r.id] || {}).flatMap(([wert, n]) => Array.from({ length: n }, () => ({ person: '', wert: +wert })))];
  }
  const meineWertung = (daten, r) => wertungen(daten, r).find(w => w.person === ich(daten))?.wert || null;
  const bewerte = (speicher, route, wert, person = ICH) => speicher.speichere('Wertungen', { id: wertungsId(route, person), route, person, wert: +wert || null });
  /* Wie oft welche Stufe vergeben wurde, leichteste zuerst */
  function verteilung(daten, r) {
    const w = wertungen(daten, r).map(x => x.wert);
    return { anzahl: w.length, schnitt: w.length ? w.reduce((a, b) => a + b, 0) / w.length : null, stufen: [...new Set(w)].sort((a, b) => a - b).map(stufe => ({ stufe, anzahl: w.filter(x => x === stufe).length })) };
  }

  function gruppen(daten, { weg, ort, farbe, grad, status: st }) {
    const passen = daten.routen.filter(r => (!st || status(daten, r.id) === st) && !!r.abgeschraubt_am === !!weg && (!ort || r.ort === ort) && (!farbe || r.farben.includes(farbe)) && (!grad || r.schwierigkeit === +grad))
      .sort((a, b) => (weg ? b.abgeschraubt_am.localeCompare(a.abgeschraubt_am) : 0) || angelegt(b.id) - angelegt(a.id));
    const orte = sortiert(daten.orte), bekannt = new Set(orte.map(o => o.id));
    return [...orte.map(o => ({ id: o.id, name: o.name, routen: passen.filter(r => r.ort === o.id) })),
      { id: '', name: 'Ohne Ort', routen: passen.filter(r => !bekannt.has(r.ort)) }].filter(g => g.routen.length);
  }

  const fehlt = e => [!e.farben.some(Boolean) && 'Farbe', !e.schwierigkeit && 'Schwierigkeit', !e.ort && 'Ort'].filter(Boolean);

  /* Ergänzt https:// und lässt nur echte Internetadressen durch, sonst null */
  function link(text) {
    let t = text.trim();
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
    try { const u = new URL(t); return /^https?:$/.test(u.protocol) && /^[^\s]+\.[^\s.]{2,}$/.test(u.hostname) ? u.href : null; } catch { return null; }
  }

  function nameFehler(liste, name, id) {
    const n = name.trim().toLocaleLowerCase('de');
    if (!n) return 'Gib einen Namen ein';
    const da = liste.find(x => x.id !== id && x.name.trim().toLocaleLowerCase('de') === n);
    return !da ? '' : da.ausgeblendet ? `„${da.name}“ gibt es schon, ist aber ausgeblendet` : `„${da.name}“ gibt es schon`;
  }

  const benutzt = (daten, id) => daten.routen.filter(r => r.ort === id || r.farben.includes(id)).length + daten.uebungseintraege.filter(u => u.uebung === id).length;

  /* Alle IDs stehen schon im Entwurf. Bricht das Speichern ab, macht ein zweiter Versuch einfach weiter. */
  async function sichere(speicher, e) {
    await speicher.speichere('Routen', {
      id: e.id, farben: e.farben.filter(Boolean), schwierigkeit: +e.schwierigkeit, ort: e.ort,
      ende: e.ende, geschraubt_am: e.geschraubt_am || null, links: e.links, ...(e.neu && { abgeschraubt_am: null })
    });
    for (const [i, f] of e.fotos.entries()) {
      if (f.reihenfolge === i && !f.griffeNeu) continue;
      await speicher.speichere('Bilder', { id: f.id, route: e.id, reihenfolge: i, ...(f.griffeNeu && { griffe: f.griffe }) });
      if (f.gross) { await speicher.legeFoto(f.id, 'gross', f.gross, true); await speicher.legeFoto(f.id, 'vorschau', f.vorschau, true); }
      f.reihenfolge = i; f.griffeNeu = false;
    }
    for (const id of e.weg) { await speicher.loesche('Bilder', id); await speicher.loescheFoto(id); }
  }

  const kommentiere = (speicher, route, text) =>
    speicher.speichere('Kommentare', { id: Boulder.speicher.neueId(), route, text: text.trim(), erstellt_am: new Date().toISOString() });

  async function loesche(speicher, daten, id) {
    for (const b of daten.bilder.filter(b => b.route === id)) { await speicher.loesche('Bilder', b.id); await speicher.loescheFoto(b.id); }
    for (const k of daten.kommentare.filter(k => k.route === id)) await speicher.loesche('Kommentare', k.id);
    for (const w of daten.wertungen.filter(w => w.route === id)) await speicher.loesche('Wertungen', w.id);
    for (const g of daten.begehungen.filter(g => g.route === id)) await speicher.loesche('Begehungen', g.id);
    await speicher.loesche('Routen', id);
  }

  /* datum null heißt: hängt doch noch */
  async function schraubeAb(speicher, ids, datum) { for (const id of ids) await speicher.speichere('Routen', { id, abgeschraubt_am: datum }); }

  async function verschiebe(speicher, tabelle, liste, id, um) {
    const l = sortiert(liste), i = l.findIndex(x => x.id === id), j = i + um;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    for (const [n, x] of l.entries()) if (x.reihenfolge !== n) await speicher.speichere(tabelle, { id: x.id, reihenfolge: n });
  }

  Boulder.routen = { ICH, ich, vonMir, FARBEN, STATUS, stand, status, angelegt, sortiert, gruppen, fehlt, link, wertungsId, meineWertung, bewerte, verteilung, nameFehler, benutzt, sichere, kommentiere, loesche, schraubeAb, verschiebe };
})();
