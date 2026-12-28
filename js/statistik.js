/* Rechnet den Fortschritt aus. Zeichnet nichts, damit es sich einzeln testen lässt.
   Ein Zeitraum ist { art: monat | jahr | alles, anker: '2026-12' }. Es zählt der Tag, an dem eine Session begann. */
window.Boulder = window.Boulder || {};
(() => {
  const Z = Boulder.zeit, R = Boulder.routen, S = Boulder.sessions;
  const monatVon = t => Z.datum(t).slice(0, 7), zwei = n => String(n).padStart(2, '0');
  const anfang = (art, anker) => art === 'monat' ? anker : art === 'jahr' ? anker.slice(0, 4) : '';
  const waren = daten => S.waehlbare(daten).reverse(); // beendete und laufende, älteste zuerst
  const plusMonate = (m, n) => { const x = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + n; return `${Math.floor(x / 12)}-${zwei(x % 12 + 1)}`; };
  const schiebe = (art, anker, um) => plusMonate(anker, art === 'jahr' ? um * 12 : um);

  /* Von der ersten Session bis heute lässt sich blättern */
  function grenzen(daten, jetzt = new Date()) {
    const heute = monatVon(Z.heute(jetzt)), l = waren(daten); if (!l.length) return null;
    const letzte = monatVon(l.at(-1).start); return { von: monatVon(l[0].start), letzte, bis: letzte > heute ? letzte : heute };
  }
  const kann = (g, art, anker, um) => { const a = anfang(art, schiebe(art, anker, um)); return a >= anfang(art, g.von) && a <= anfang(art, g.bis); };

  /* Dauer in Minuten, wenn Start und Ende eine Uhrzeit haben */
  const dauer = s => s.status === 'fertig' && Z.uhr(s.start) && Z.uhr(s.ende) ? Z.minuten(Z.ms(s.start), Z.ms(s.ende)) : null;

  /* Geflasht: die allererste Session der Route, geschafft mit genau einem Versuch, und nicht ausdrücklich nur „Geschafft“. Ergibt die ID dieser Session. */
  function flash(verlauf, start) {
    const erste = [...verlauf.values()].sort((a, b) => start.get(a.session) - start.get(b.session) || a.ids[0].localeCompare(b.ids[0]))[0];
    return erste?.geschafft && erste.versuche === 1 && erste.flash !== false ? erste.session : null;
  }

  function berechne(daten, { art, anker }, jetzt = new Date()) {
    const alle = waren(daten), g = grenzen(daten, jetzt), drin = (s, a = anfang(art, anker)) => Z.datum(s.start).startsWith(a), sessions = alle.filter(s => drin(s)), ids = new Set(sessions.map(s => s.id));
    const dauern = sessions.map(s => ({ session: s, minuten: dauer(s) })).filter(x => x.minuten !== null), summe = dauern.reduce((n, x) => n + x.minuten, 0), start = new Map(daten.sessions.map(s => [s.id, Z.ms(s.start)]));

    const geklettert = [], geschafft = [], stufen = Array.from({ length: 9 }, (_, i) => ({ stufe: i + 1, alle: 0, flash: 0 }));
    for (const r of daten.routen) {
      const v = R.stand(daten).get(r.id).sessions, hier = [...v.values()].filter(x => ids.has(x.session)); if (!hier.length) continue;
      geklettert.push(r); if (!hier.some(x => x.geschafft)) continue;
      geschafft.push(r); const st = stufen[r.schwierigkeit - 1]; if (!st) continue;
      st.alle++; if (ids.has(flash(v, start))) st.flash++;
    }
    const hoch = Math.max(0, ...geschafft.map(r => r.schwierigkeit)), abweichung = geklettert.map(r => [r, R.meineWertung(daten, r)]).filter(x => x[1]).map(([r, w]) => w - r.schwierigkeit);
    const vor = art !== 'alles' && g && kann(g, art, anker, -1) ? alle.filter(s => drin(s, anfang(art, schiebe(art, anker, -1)))).length : null;
    return {
      sessions, vorher: vor, dauern, dauerSchnitt: dauern.length ? Math.round(summe / dauern.length) : null, dauerSumme: summe, geschafft, stufen, flash: stufen.reduce((n, s) => n + s.flash, 0),
      schwerste: hoch ? { stufe: hoch, routen: geschafft.filter(r => r.schwierigkeit === hoch) } : null,
      wertung: abweichung.length ? { schnitt: abweichung.reduce((a, b) => a + b, 0) / abweichung.length, schwerer: abweichung.filter(x => x > 0).length, gleich: abweichung.filter(x => !x).length, leichter: abweichung.filter(x => x < 0).length } : null,
      verteilung: g && verteilung(alle, art, anker, g)
    };
  }

  /* Sessions je Monat, über mehr als zwölf Monate je Jahr */
  function verteilung(alle, art, anker, g) {
    if (art === 'monat') return null;
    let faecher = [];
    if (art === 'jahr') faecher = Array.from({ length: 12 }, (_, i) => `${anker.slice(0, 4)}-${zwei(i + 1)}`);
    else { for (let m = g.von; m <= g.bis; m = plusMonate(m, 1)) faecher.push(m); if (faecher.length > 12) faecher = [...new Set(faecher.map(m => m.slice(0, 4)))]; }
    return { je: faecher[0].length > 4 ? 'Monat' : 'Jahr', faecher: faecher.map(f => ({ fach: f, anzahl: alle.filter(s => Z.datum(s.start).startsWith(f)).length })) };
  }

  /* Versucht, nie geschafft und noch an der Wand. Zuletzt versuchte zuerst. */
  function projekte(daten) {
    const start = new Map(daten.sessions.map(s => [s.id, Z.ms(s.start)]));
    return daten.routen.filter(r => !r.abgeschraubt_am && R.status(daten, r.id) === 'offen').map(r => { const s = R.stand(daten).get(r.id); return { route: r, versuche: s.versuche, sessions: s.sessions.size, zuletzt: Math.max(...[...s.sessions.keys()].map(id => start.get(id))) }; })
      .sort((a, b) => b.zuletzt - a.zuletzt || b.versuche - a.versuche);
  }

  function rekorde(daten) {
    const am = u => daten.sessions.find(s => s.id === u.session)?.start;
    return R.sortiert(daten.uebungen).map(u => {
      const best = S.rekord(daten, u.id); if (!best) return null;
      const letzter = daten.uebungseintraege.filter(x => x.uebung === u.id && am(x)).sort((a, b) => Z.ms(am(b)) - Z.ms(am(a)) || b.id.localeCompare(a.id))[0];
      return { uebung: u, wert: best.wert, am: am(best), zuletzt: letzter.wert };
    }).filter(Boolean);
  }

  Boulder.statistik = { flash, anfang, schiebe, grenzen, kann, berechne, projekte, rekorde };
})();
