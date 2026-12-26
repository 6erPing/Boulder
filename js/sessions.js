/* Regeln rund um Sessions, Versuche und Übungen. Zeichnet nichts, damit es sich einzeln testen lässt.
   status einer Session: geplant, laeuft, fertig, abgesagt */
window.Boulder = window.Boulder || {};
(() => {
  const Z = Boulder.zeit, neueId = () => Boulder.speicher.neueId();
  const EINHEITEN = ['Wiederholungen', 'Sekunden', 'Kilogramm'], ZU_LANG = 6 * Z.STUNDE;
  const neuesteZuerst = (a, b) => Z.ms(b.start) - Z.ms(a.start) || b.id.localeCompare(a.id);

  const laufende = daten => daten.sessions.filter(s => s.status === 'laeuft').sort(neuesteZuerst);
  const geplante = daten => daten.sessions.filter(s => s.status === 'geplant').sort((a, b) => neuesteZuerst(b, a));
  /* Sessions, in die sich etwas eintragen lässt: laufende zuerst, dann die neuesten */
  const waehlbare = daten => [...laufende(daten), ...daten.sessions.filter(s => s.status === 'fertig').sort(neuesteZuerst)];

  const eintraege = (daten, id) => ({ versuche: daten.begehungen.filter(g => g.session === id), uebungen: daten.uebungseintraege.filter(u => u.session === id) });
  const anzahl = (daten, id) => { const e = eintraege(daten, id); return e.versuche.length + e.uebungen.length; };
  /* Zeitpunkt des letzten Eintrags, steckt vorne in dessen ID. Guter Vorschlag für ein vergessenes Ende. */
  const letzterEintrag = (daten, id) => { const e = eintraege(daten, id); return Math.max(0, ...[...e.versuche, ...e.uebungen].map(x => Boulder.routen.angelegt(x.id))); };

  /* Was die App gerade wissen will, das Dringendste zuerst. nochBis: { id: bis wann „Läuft noch“ gilt } */
  function fragen(daten, nochBis = {}, jetzt = Date.now()) {
    const l = laufende(daten), g = geplante(daten), heute = Z.heute(new Date(jetzt));
    return [
      ...l.filter(s => jetzt - Z.ms(s.start) > ZU_LANG && !(nochBis[s.id] > jetzt)).map(s => ({ art: 'lange', sessions: [s] })),
      ...(l.length > 1 ? [{ art: 'zwei', sessions: l }] : []),
      ...(l.length ? [] : g.filter(s => Z.datum(s.start) === heute).map(s => ({ art: 'heute', sessions: [s] }))),
      ...g.filter(s => Z.datum(s.start) < heute).map(s => ({ art: 'vorbei', sessions: [s] }))
    ];
  }

  /* Startet eine Session, höchstens eine gleichzeitig. Ist für heute eine geplant, wird sie dazu. Ergibt, wie es sich zurücknehmen lässt. */
  async function starte(speicher, daten, geplant, jetzt = new Date()) {
    if (laufende(daten).length) return null;
    const s = geplant || geplante(daten).find(s => Z.datum(s.start) === Z.heute(jetzt)), id = s?.id || neueId();
    await speicher.speichere('Sessions', { id, status: 'laeuft', start: jetzt.toISOString(), ende: null });
    return { id, zurueck: () => s ? speicher.speichere('Sessions', { id, status: s.status, start: s.start, ende: s.ende }) : speicher.loesche('Sessions', id) };
  }
  const stoppe = (speicher, id, ende = new Date()) => speicher.speichere('Sessions', { id, status: 'fertig', ende: ende.toISOString() });

  /* Zwei laufende Sessions zusammenlegen: Die Einträge der anderen ziehen um */
  async function behalte(speicher, daten, bleibt) {
    for (const s of laufende(daten)) {
      if (s.id === bleibt) continue;
      const e = eintraege(daten, s.id);
      for (const g of e.versuche) await speicher.speichere('Begehungen', { id: g.id, session: bleibt });
      for (const u of e.uebungen) await speicher.speichere('Uebungseintraege', { id: u.id, session: bleibt });
      await speicher.loesche('Sessions', s.id);
    }
  }
  async function loesche(speicher, daten, id) {
    const e = eintraege(daten, id);
    for (const g of e.versuche) await speicher.loesche('Begehungen', g.id);
    for (const u of e.uebungen) await speicher.loesche('Uebungseintraege', u.id);
    await speicher.loesche('Sessions', id);
  }

  /* Eine Zeile je Session. Klappt es nicht bei allen, bleibt keine halbe Sache zurück. */
  async function trageEin(speicher, tabelle, sessions, felder) {
    const ids = [];
    try { for (const session of sessions) { const id = neueId(); await speicher.speichere(tabelle, { id, session, ...felder }); ids.push(id); } }
    catch (f) { for (const id of ids) await speicher.loesche(tabelle, id); throw f; }
    return { ids, zurueck: async () => { for (const id of ids) await speicher.loesche(tabelle, id); } };
  }
  /* Versuche an einer Route in einer Session können aus mehreren Zeilen bestehen. Danach ist es eine. */
  async function aendereVersuche(speicher, ids, felder) {
    await speicher.speichere('Begehungen', { id: ids[0], ...felder });
    for (const id of ids.slice(1)) await speicher.loesche('Begehungen', id);
  }

  /* Routen, an denen in allen gewählten Sessions Versuche möglich waren. Zuletzt angelegt oder eingetragen zuerst. */
  function routenFuer(daten, { farbe, grad, sessions }) {
    const letzter = Math.max(0, ...daten.sessions.filter(s => sessions.includes(s.id)).map(s => Z.ms(Z.datum(s.start)))), zuletzt = {}, A = Boulder.routen.angelegt;
    for (const g of daten.begehungen) zuletzt[g.route] = Math.max(zuletzt[g.route] || 0, A(g.id));
    const frisch = r => Math.max(A(r.id), zuletzt[r.id] || 0);
    return daten.routen.filter(r => (!r.abgeschraubt_am || (letzter && Z.ms(r.abgeschraubt_am) >= letzter)) && (!farbe || r.farben.includes(farbe)) && (!grad || r.schwierigkeit === +grad)).sort((a, b) => frisch(b) - frisch(a));
  }

  /* „7,5“ → 7.5, sonst null */
  const zahl = text => /^\d{1,5}([.,]\d{1,2})?$/.test(text.trim()) && +text.trim().replace(',', '.') || null;
  const wert = (u, w) => String(w).replace('.', ',') + ({ Sekunden: ' Sek.', Kilogramm: ' kg' }[u?.einheit] || '');
  /* Höher ist besser, bei Gleichstand zählt der frühere Tag */
  function rekord(daten, uebung) {
    const am = u => Z.ms(daten.sessions.find(s => s.id === u.session)?.start);
    return daten.uebungseintraege.filter(u => u.uebung === uebung && am(u)).sort((a, b) => b.wert - a.wert || am(a) - am(b))[0] || null;
  }
  const versuche = n => n === 1 ? '1 Versuch' : `${n} Versuche`;

  Boulder.sessions = { EINHEITEN, ZU_LANG, laufende, geplante, waehlbare, eintraege, anzahl, letzterEintrag, fragen, starte, stoppe, behalte, loesche, trageEin, aendereVersuche, routenFuer, zahl, wert, rekord, versuche };
})();
