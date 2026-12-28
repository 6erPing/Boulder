/* Liest Notizen in Kurzschrift, eine Zeile pro Eintrag. Zeichnet nichts, damit es sich einzeln testen lässt.
     25.12. 18-20:30                    neue Session
     blau 6/7 pilz 3x offen: Text       Farbe, Schwierigkeit / eigene Wertung, Ort, Versuche, Ergebnis, Kommentar
     klimmzüge 11                       Übung und Zahl
   Was die App nicht sicher versteht, bekommt ein „problem“ und wird erst gespeichert, wenn es geklärt ist. */
window.Boulder = window.Boulder || {};
(() => {
  const Z = Boulder.zeit, S = Boulder.sessions, R = Boulder.routen;
  const leer = () => ({ text: '', wahl: {}, auf: {} });

  /* ---------- Wörter erkennen ---------- */

  const ENDE = '(?![\\p{L}\\p{N}])', ZAHL = '(\\d{1,5}(?:[.,]\\d{1,2})?)', EINHEIT = '(?:\\s*(?:kg|kilo(?:gramm)?|sek(?:unden)?|s|x|×|mal|wdh|wiederholungen)\\.?)?';
  /* Ein Name aus den Einstellungen. Auch „gruen“ und „weiss“ passen. */
  const alsMuster = name => name.trim().normalize('NFC').replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/ä/gi, '(?:ä|ae)').replace(/ö/gi, '(?:ö|oe)').replace(/ü/gi, '(?:ü|ue)').replace(/ß|ss/gi, '(?:ß|ss)').replace(/\s+/g, '\\s+');
  const nachLaenge = liste => liste.filter(x => x.name?.trim()).sort((a, b) => b.name.length - a.name.length);
  const muster = (text, art = 'iuy') => new RegExp(text, art);

  const WORTE = [
    ['versuche', muster('(\\d{1,3})\\s*(?:x|×|mal|versuche?)' + ENDE)], ['versuche', muster('[x×]\\s?(\\d{1,3})' + ENDE)],
    ['grad', muster('([1-9])(?:\\s*/\\s*([1-9]))?(?![\\p{L}\\p{N}]|[.,/]\\d)')],
    ['topout', muster('top[\\s-]?out' + ENDE)], ['offen', muster('offen' + ENDE)], ['geschafft', muster('geschafft' + ENDE)], ['flash', muster('(?:ge)?flash(?:t|ed)?' + ENDE)]
  ];

  /* ---------- Einzelne Zeilen ---------- */

  function datumszeile(t, jetzt) {
    const m = t.match(/^(?:(?:mo|di|mi|do|fr|sa|so)\p{L}*\.?,?\s+)?(\d{1,2})\.\s?(\d{1,2})(?:\.(\d{4}|\d{2})?|(?=\s|$))(?!\d)(.*)$/iu); if (!m) return null;
    const [, d, mo, j, rest] = m, zwei = n => String(n).padStart(2, '0'), heute = Z.heute(jetzt), gibt = tag => Z.heute(new Date(tag + 'T12:00')) === tag;
    /* Ohne Jahr gilt das letzte passende Datum. Acht Jahre reichen auch für den 29.2. */
    const tage = (j ? [j.length === 2 ? '20' + j : j] : Array.from({ length: 9 }, (_, i) => jetzt.getFullYear() - i)).map(x => `${x}-${zwei(mo)}-${zwei(d)}`).filter(gibt);
    if (!tage.length) return { problem: 'Dieses Datum gibt es nicht' };
    const tag = tage.find(x => x <= heute); if (!tag) return { problem: 'Das Datum liegt in der Zukunft' };
    const u = rest.trim().replace(/^,\s*/, ''), z = u && u.match(/^(\d{1,2})(?:[:.](\d\d))?(?:\s*uhr)?(?:\s*(?:-|–|—|bis)\s*(\d{1,2})(?:[:.](\d\d))?(?:\s*uhr)?)?$/i);
    if (u && !z) return { problem: `Nach dem Datum erwartet die App nur Uhrzeiten, dort steht „${u}“. Einträge kommen in eine eigene Zeile` };
    const uhr = (h, min) => h && `${zwei(h)}:${min || '00'}`, von = z && uhr(z[1], z[2]), bis = z && uhr(z[3], z[4]);
    if ([von, bis].some(x => x && !/^([01]\d|2[0-3]):[0-5]\d$/.test(x))) return { problem: 'Diese Uhrzeit gibt es nicht' };
    const s = Z.baue(tag, von || '', bis || '');
    if (s.fehler) return { problem: s.fehler };
    return Math.max(von ? Z.ms(s.start) : 0, Z.ms(s.ende)) > jetzt.getTime() ? { problem: 'Diese Uhrzeit liegt in der Zukunft' } : s;
  }

  function uebungszeile(t, daten) {
    for (const u of nachLaenge(daten.uebungen)) {
      const n = alsMuster(u.name), m = t.match(muster(`^${n}\\s*:?\\s*\\+?${ZAHL}${EINHEIT}\\s*(?::\\s*(.*))?$`, 'iu')), v = !m && t.match(muster(`^${ZAHL}\\s*[x×]?\\s*${n}\\s*(?::\\s*(.*))?$`, 'iu')), da = m || v;
      if (da) { const wert = S.zahl(da[1]); return { art: 'uebung', uebung: u.id, wert, problem: wert ? '' : 'Die Zahl muss über 0 liegen', hinweis: da[2] ? 'Kommentare gibt es nur bei Routen, dieser geht verloren' : '' }; }
      if (muster(`^${n}\\s*:?$`, 'iu').test(t)) return { art: 'uebung', uebung: u.id, problem: 'Es fehlt die Zahl' };
    }
    return null;
  }

  function routenzeile(t, daten) {
    const i = t.indexOf(':'), text = (i < 0 ? t : t.slice(0, i)).trim(), z = { art: 'route', farben: [], ort: '', ende: '', kommentar: i < 0 ? '' : t.slice(i + 1).trim(), problem: '', unbekannt: false };
    const namen = [...nachLaenge(daten.farben).map(x => ['farbe', muster(alsMuster(x.name) + ENDE), x.id]), ...nachLaenge(daten.orte).map(x => ['ort', muster(alsMuster(x.name) + ENDE), x.id])];
    const fremd = [], doppelt = []; let p = 0, zuletztFremd = false;
    const einmal = (feld, wert, name) => { if (z[feld] && z[feld] !== wert) doppelt.push(name); else z[feld] = wert; };
    while (p < text.length) {
      const trenner = muster('(?:[\\s,;+&/]|und' + ENDE + ')+'); trenner.lastIndex = p; if (trenner.test(text)) { p = trenner.lastIndex; continue; }
      const treffer = [...namen, ...WORTE].map(([art, m, id]) => { m.lastIndex = p; return [art, m.exec(text), id]; }).find(x => x[1]);
      if (!treffer) {
        const wort = /[^\s,;+&/]+/y; wort.lastIndex = p; const w = wort.exec(text)[0]; p = wort.lastIndex;
        if (zuletztFremd) fremd[fremd.length - 1] += ' ' + w; else fremd.push(w);
        zuletztFremd = true; continue;
      }
      const [art, m, id] = treffer; p += m[0].length; zuletztFremd = false;
      if (art === 'farbe') { if (!z.farben.includes(id)) z.farben.push(id); }
      else if (art === 'ort') einmal('ort', id, 'Orte');
      else if (art === 'versuche') einmal('versuche', +m[1] || -1, 'Angaben zu Versuchen');
      else if (art === 'grad') { einmal('grad', +m[1], 'Schwierigkeiten'); if (m[2]) z.wertung = +m[2]; }
      else if (art === 'topout') z.ende = 'topout';
      else einmal('ergebnis', art, 'Ergebnisse');
    }
    z.geschafft = z.ergebnis !== 'offen'; z.flash = z.ergebnis === 'flash' || null;

    if (fremd.length) {
      const uebung = text.match(muster(`^([\\p{L}][\\p{L}\\p{M}\\s.-]*?)\\s+\\+?${ZAHL}${EINHEIT}$`, 'iu'));
      z.problem = `„${fremd.join('“ und „')}“ kennt die App nicht`;
      /* Könnte ein neuer Ort, eine neue Farbe oder Übung sein */
      z.unbekannt = !!uebung || ((z.farben.length > 0 || !!z.grad) && /^[\p{L}][\p{L}\p{M}\s.-]*$/u.test(fremd[0]));
    } else if (doppelt.length) z.problem = `Hier stehen zwei ${doppelt[0]}`;
    else if (!z.farben.length || !z.grad) z.problem = `Es fehlt ${!z.farben.length ? 'die Farbe' : 'die Schwierigkeit'}`;
    else if (z.farben.length > 3) z.problem = 'Mehr als drei Farben gehen nicht';
    else if (z.versuche && !(z.versuche >= 1 && z.versuche <= 99)) z.problem = 'Versuche gehen von 1 bis 99';
    else if (z.flash && z.versuche > 1) z.problem = 'Geflasht heißt beim ersten Versuch, hier stehen mehr';
    z.versuche ||= 1;
    z.lesbar = !z.problem;
    return z;
  }

  /* ---------- Der ganze Zettel ---------- */

  /* Nur Routen, die an diesem Tag noch hingen. Genau passende zuerst, dann ähnliche. */
  function suche(daten, z, tag) {
    const haengt = daten.routen.filter(r => !r.abgeschraubt_am || !tag || r.abgeschraubt_am >= tag), gleich = r => r.farben.length === z.farben.length && z.farben.every(f => r.farben.includes(f));
    const passende = haengt.filter(r => gleich(r) && r.schwierigkeit === z.grad && (!z.ort || r.ort === z.ort) && (!z.ende || r.ende === z.ende)).sort((a, b) => R.angelegt(b.id) - R.angelegt(a.id));
    const abstand = r => Math.abs(r.schwierigkeit - z.grad) + (gleich(r) ? 0 : .5);
    return { passende, aehnliche: haengt.filter(r => !passende.includes(r) && abstand(r) < 2 && r.farben.some(f => z.farben.includes(f))).sort((a, b) => abstand(a) - abstand(b)).slice(0, 8) };
  }

  /* Wohin die Einträge eines Tages können. Schon vorhandene Sessions gehen vor, außer die Uhrzeiten widersprechen sich. */
  function zielFuer(daten, g, gewaehlt) {
    if (g.tag) g.sessions = [...S.waehlbare(daten), ...S.geplante(daten)].filter(s => Z.datum(s.start) === g.tag);
    const erlaubt = id => (id === 'neu' && g.tag) || g.sessions.some(s => s.id === id), mitUhr = t => t?.length > 10;
    if (erlaubt(gewaehlt)) return gewaehlt;
    if (!g.tag) return g.vorgabe || '';
    const getrennt = s => s.status !== 'geplant' && [s.start, s.ende, g.start, g.ende].every(mitUhr) && (Z.ms(s.ende) <= Z.ms(g.start) || Z.ms(g.ende) <= Z.ms(s.start));
    return g.sessions.find(s => !getrennt(s))?.id || 'neu';
  }

  /* zettel: { text, wahl }. wahl merkt sich je Zeile, was du geklärt hast: { route, weg } oder { ziel } bei einer Session.
     Der Schlüssel ist der Text der Zeile, damit die Wahl beim Weiterschreiben an ihrer Zeile bleibt. */
  function lies({ text, wahl }, daten, { nochBis, jetzt = new Date() } = {}) {
    const gruppen = [], gezaehlt = {}; let g = null;
    for (const zeile of text.normalize('NFC').split(/\r?\n/)) {
      const roh = zeile.replace(/^[\s•·*☐☑✓✔–—-]+/u, '').trim(); if (!roh) continue;
      const n = gezaehlt[roh] = (gezaehlt[roh] || 0) + 1, key = roh + '#' + n, d = datumszeile(roh, jetzt);
      if (d) { gruppen.push(g = { key, roh, problem: '', ...d, tag: d.problem ? '' : Z.datum(d.start), sessions: [], zeilen: [] }); continue; }
      if (!g) {
        const da = S.waehlbare(daten);
        gruppen.push(g = { key: '#', roh: '', problem: '', tag: '', sessions: da.slice(0, 12), vorgabe: S.fragen(daten, nochBis, jetzt.getTime())[0]?.art === 'lange' ? '' : da[0]?.id, zeilen: [] });
      }
      g.zeilen.push({ key, roh, ...(uebungszeile(roh, daten) || routenzeile(roh, daten)) });
    }
    for (const g of gruppen) {
      g.ziel = g.problem ? '' : zielFuer(daten, g, wahl[g.key]?.ziel); const s = g.sessions.find(s => s.id === g.ziel);
      if (!g.problem && !g.ziel) g.problem = g.sessions.length ? 'Wähle die Session' : 'Schreib darüber eine Zeile mit dem Datum, zum Beispiel 25.12. 18-20:30';
      for (const z of g.zeilen) {
        const w = wahl[z.key] || {}; z.weg = !!w.weg;
        if (z.art === 'uebung') { if (s && !z.problem && daten.uebungseintraege.some(u => u.session === s.id && u.uebung === z.uebung && u.wert === z.wert)) z.hinweis = 'Dieser Wert steht schon in der Session'; continue; }
        if (!z.lesbar) continue;
        Object.assign(z, suche(daten, z, s ? Z.datum(s.start) : g.tag));
        const gewaehlt = daten.routen.find(r => r.id === w.route); 
        z.route = (gewaehlt || (z.passende.length === 1 ? z.passende[0] : null))?.id || '';
        if (!z.route) z.problem = z.passende.length ? `${z.passende.length} Routen passen. Welche war es?` : 'Diese Route gibt es noch nicht';
        z.unbekannt = !z.route && !z.passende.length;
        const schon = z.route && s && R.stand(daten).get(z.route)?.sessions.get(s.id); if (schon) z.hinweis = `In dieser Session stehen schon ${S.versuche(schon.versuche)}, diese kommen dazu`;
      }
    }
    const alle = gruppen.flatMap(g => g.zeilen.filter(z => !z.weg)), offen = alle.filter(z => z.problem).length + gruppen.filter(g => g.problem).length;
    /* Eine Session ohne Einträge zählt nur, wenn sie dadurch neu entsteht */
    const neue = gruppen.filter(g => g.ziel === 'neu').length;
    return { gruppen, offen, neue, routen: alle.filter(z => z.art === 'route').length, uebungen: alle.filter(z => z.art === 'uebung').length, bereit: !offen && (alle.length > 0 || neue > 0) };
  }

  /* Speichert alles oder nichts. Ergibt, wie es sich zurücknehmen lässt. */
  async function uebernehme(speicher, daten, gelesen) {
    const weg = [], zurueck = async () => { while (weg.length) await weg.pop()(); };
    const lege = async (tabelle, felder) => { const id = Boulder.speicher.neueId(); await speicher.speichere(tabelle, { id, ...felder }); weg.push(() => speicher.loesche(tabelle, id)); return id; };
    const aendere = async (tabelle, alt, felder) => { await speicher.speichere(tabelle, { id: alt.id, ...felder }); weg.push(() => speicher.speichere(tabelle, { id: alt.id, ...Object.fromEntries(Object.keys(felder).map(k => [k, alt[k] ?? null])) })); };
    try {
      for (const g of gelesen.gruppen) {
        const da = daten.sessions.find(s => s.id === g.ziel), session = da ? da.id : await lege('Sessions', { status: 'fertig', start: g.start, ende: g.ende });
        if (da?.status === 'geplant') await aendere('Sessions', da, { status: 'fertig', ...(g.start.length > 10 ? { start: g.start, ende: g.ende } : {}) });
        for (const z of g.zeilen.filter(z => !z.weg)) {
          if (z.art === 'uebung') { await lege('Uebungseintraege', { uebung: z.uebung, session, wert: z.wert }); continue; }
          await lege('Begehungen', { route: z.route, session, versuche: z.versuche, geschafft: z.geschafft, flash: z.flash });
          const r = daten.routen.find(r => r.id === z.route), bisher = R.meineWertung(daten, r);
          if (z.wertung && bisher !== z.wertung) { await R.bewerte(speicher, r.id, z.wertung, R.ich(daten)); weg.push(() => R.bewerte(speicher, r.id, bisher, R.ich(daten))); }
          if (z.kommentar && !daten.kommentare?.some(k => R.vonMir(daten, k) && k.route === r.id && k.text === z.kommentar)) await lege('Kommentare', { route: z.route, text: z.kommentar, erstellt_am: new Date().toISOString() });
        }
      }
    } catch (f) { await zurueck(); throw f; }
    return { zurueck };
  }

  Boulder.zettel = { leer, lies, uebernehme };
})();
