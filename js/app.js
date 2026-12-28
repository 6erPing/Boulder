/* Startet die App und entscheidet, welche Ansicht zu sehen ist.
   Wo man gerade ist, steht in history.state: { seite, route, ziel, fuer, tiefe }. So funktioniert die Zurück-Taste am Handy. */
(async () => {
  const { el, symbol, knopf, melde } = Boulder.bau, $ = id => document.getElementById(id);
  const haupt = $('haupt'), seite = $('seite'), balken = $('balken'), breit = matchMedia('(min-width: 900px)');
  const lokal = location.protocol === 'file:';
  const TABELLEN = { routen: 'Routen', bilder: 'Bilder', kommentare: 'Kommentare', farben: 'Farben', orte: 'Orte', begehungen: 'Begehungen', sessions: 'Sessions', uebungen: 'Uebungen', uebungseintraege: 'Uebungseintraege' };
  const FORMULARE = ['neu', 'bearbeiten'], MIT_ROUTE = ['wand', 'sessions', 'statistik'];

  let speicher;
  try { speicher = await Boulder.speicher.oeffnen(); }
  catch { haupt.append(el('p', { className: 'fehler' }, 'Dieser Browser lässt die App nichts speichern. Öffne sie nicht im privaten Modus')); return; }
  navigator.storage?.persist?.().catch(() => {});
  await Boulder.griffbild.starte(speicher);

  const app = {
    speicher, daten: null, tabellen: Object.values(TABELLEN), verbunden: !!await speicher.einstellung('zugang'), GRADE: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => [String(g), g]),
    zustand: { weg: false, ort: '', farbe: '', grad: '', status: '', wahl: null, wahlDatum: '', foto: {}, verbindungAendern: false, eintrag: Boulder.eintragen.leer(), zettel: { ...Boulder.zettel.leer(), ...await speicher.einstellung('zettel') }, vorlage: null, statistik: Boulder.statistikseite.leer(), sessionzahl: 0, nochBis: await speicher.einstellung('nochBis') || {} },
    zeichne, neu, einmal, maleBalken, geheZu, geheTab, zurueck, oeffneRoute, schliesseRoute, statuszeile, formularWeg, formularFertig, neueRouteMit,
    legeAn: (tabelle, name) => Boulder.einstellungen.bearbeite(app, tabelle, null, name),
    offen: () => { const s = history.state; return !MIT_ROUTE.includes(s.seite) ? null : s.route && route(s.route) ? s.route : null; },
    breit: () => breit.matches
  };
  const route = id => app.daten.routen.find(r => r.id === id);

  /* ---------- Daten ---------- */

  let stand = '', ladung = 0;
  /* Liest alles vom Gerät. Ergibt true, wenn sich etwas geändert hat. */
  async function lade() {
    const nr = ++ladung, daten = {};
    for (const [k, t] of Object.entries(TABELLEN)) daten[k] = await speicher.alle(t);
    const neuerStand = JSON.stringify(daten);
    if (nr !== ladung || neuerStand === stand) return false;
    stand = neuerStand; app.daten = daten;
    return true;
  }
  /* Nach jeder eigenen Änderung */
  async function neu() { await lade(); zeichne(); app.abgleich.lauf(); Boulder.nachricht.plane(app); }
  /* Ein doppelter Tipp soll nichts doppelt speichern */
  let beschaeftigt = false;
  async function einmal(arbeit) {
    if (beschaeftigt) return;
    beschaeftigt = true;
    try { await arbeit(); } catch (f) { melde(`Nicht gespeichert: ${f.message}`); } finally { beschaeftigt = false; }
  }

  /* ---------- Status ---------- */

  function statustext(s) {
    const wartend = s.offen === 1 ? '1 Teil wartet' : `${s.offen} Teile warten`;
    return {
      aus: s.offen ? `Nicht verbunden, ${wartend} auf diesem Gerät` : 'Nicht verbunden',
      laeuft: s.offen ? `Wird übertragen, noch ${s.offen}` : 'Wird abgeglichen',
      fertig: 'Bei Google gespeichert, ' + new Date(s.zuletzt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      wartet: navigator.onLine && s.grund === 'beschaeftigt' ? s.text : (navigator.onLine ? 'Keine Verbindung zu Google' : 'Kein Netz') + (s.offen ? `, ${wartend} auf diesem Gerät` : ''),
      fehler: s.text
    }[s.art];
  }
  function maleStatus(e, s = app.abgleich.status()) { e.dataset.art = s.art; const t = statustext(s); if (e.lastChild.textContent !== t) e.lastChild.textContent = t; return e; }
  function statuszeile() { return maleStatus(el('p', { className: 'status' }, el('span', { className: 'punkt', 'aria-hidden': 'true' }), el('span', {}))); }

  async function beiStatus(s) {
    document.querySelectorAll('.status').forEach(e => maleStatus(e, s));
    if (s.art === 'laeuft' || s.art === 'aus' || !app.daten) return;
    if (await lade()) zeichne();
    app.bilder.nachladen();
    if (s.art === 'fertig') Boulder.nachricht.plane(app);
  }

  /* ---------- Wege durch die App ---------- */

  function geheZu(ziel) { $('meldung').replaceChildren(); history.pushState({ ...ziel, tiefe: history.state.tiefe + 1 }, ''); zeichne(); }
  function ersetze(ziel) { history.replaceState({ ...ziel, tiefe: history.state.tiefe }, ''); zeichne(); }
  function zurueck() { if (history.state.tiefe > 0) history.back(); else ersetze({ seite: 'wand' }); }
  function oeffneRoute(id) { app.zustand.foto = {}; ausloeser = document.activeElement?.id; (history.state.route ? ersetze : geheZu)({ seite: history.state.seite, route: id }); }
  function schliesseRoute() { zurueck(); }
  /* Am PC ist die Route ein Pop-up: Esc oder ein Klick daneben schließt es, außer ein Kommentar ist angefangen. Das Kreuz schließt immer. */
  const popup = () => document.body.classList.contains('ueber') && !document.querySelector('dialog[open]'), daneben = e => !seite.contains(e.target) && !e.target.closest?.('.hinweise'), angefangen = () => !!seite.querySelector('textarea')?.value.trim();
  let druck = false;
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && popup() && !angefangen()) schliesseRoute(); });
  addEventListener('pointerdown', e => { druck = popup() && daneben(e); }, true);
  addEventListener('click', e => { if (druck && breit.matches && popup() && daneben(e) && !angefangen()) schliesseRoute(); druck = false; }, true);
  /* Zwischen den Bereichen: Die Zurück-Taste führt von überall zur Wand, nicht durch alle besuchten Bereiche */
  function geheTab(ziel) {
    const s = history.state; app.zustand.eintrag.meldung = null;
    if (s.seite === ziel && !s.route) return;
    if (ziel === 'wand' && !breit.matches && s.tiefe > 0) history.go(-s.tiefe);
    else if (s.seite === 'wand' && !s.route && ziel !== 'wand') geheZu({ seite: ziel });
    else { $('meldung').replaceChildren(); ersetze({ seite: ziel }); }
  }
  addEventListener('popstate', () => { if (!history.state) history.replaceState({ seite: 'wand', tiefe: 0 }, ''); zeichne(); });
  breit.addEventListener('change', () => zeichne());

  /* Der Entwurf überlebt das Verlassen, damit ein Tipp auf Zurück nichts kostet */
  let entwurf = null, vomZettel = null, ausloeser = '';
  function holeFormular(s) {
    /* Vom Zettel aus: eigener Entwurf je Zeile, damit eine angefangene Route daneben erhalten bleibt */
    if (s.fuer === 'zettel') { if (vomZettel?.marke !== s.marke) vomZettel = { marke: s.marke, form: Boulder.formular(app, null, app.zustand.vorlage) }; return vomZettel.form; }
    const id = s.seite === 'neu' ? null : s.route;
    if (!entwurf || entwurf.id !== id) entwurf = { id, form: Boulder.formular(app, id && route(id)) };
    return entwurf.form;
  }
  function formularWeg() { if (history.state.fuer === 'zettel') vomZettel = null; else entwurf = null; zurueck(); }
  /* Nach dem Scannen an der Wand. Eine angefangene Route bleibt erhalten und bekommt das Bild dazu. */
  function neueRouteMit(foto, ton) { const angefangen = entwurf?.id === null; geheZu({ seite: 'neu' }); haupt.firstChild.nimm(foto, ton); if (angefangen) melde('Bild zur angefangenen Route hinzugefügt'); }
  async function formularFertig(id, neue) {
    app.zustand.foto = {};
    if (history.state.fuer === 'zettel') { vomZettel = null; const z = app.zustand.zettel; z.wahl[history.state.marke] = { route: id, neu: true }; await speicher.einstellung('zettel', { text: z.text, wahl: z.wahl }); await lade(); zurueck(); app.abgleich.lauf(); melde('Route hinzugefügt'); return; }
    entwurf = null;
    if (neue && history.state.fuer === 'eintragen') { Object.assign(app.zustand.eintrag, { farbe: '', grad: '', route: id }); await lade(); zurueck(); app.abgleich.lauf(); }
    else if (neue) { Object.assign(app.zustand, { weg: false, ort: '', farbe: '', grad: '', status: '' }); await lade(); ersetze({ seite: 'wand', route: breit.matches ? undefined : id }); if (breit.matches) $('r-' + id)?.focus(); app.abgleich.lauf(); }
    else { await lade(); zurueck(); app.abgleich.lauf(); }
    melde(neue ? 'Route hinzugefügt' : 'Änderungen gespeichert');
  }

  /* ---------- Zeichnen ---------- */

  let zuvor = {}, gefragt = '';
  /* Leiste über der Navigation, je nach Ansicht */
  function maleBalken() {
    const s = history.state.seite, d = app.daten;
    const b = app.zustand.wahl ? Boulder.wand.wahlleiste(app) : s === 'eintragen' ? Boulder.eintragen.leiste(app) : s === 'zettel' ? Boulder.zettelseite.leiste(app) : s === 'sessions' || (s === 'wand' && (d.routen.length || d.sessions.length)) ? Boulder.sessionseite.leiste(app) : null;
    balken.replaceChildren(...(b ? [b] : []));
  }
  const offeneFragen = () => Boulder.sessions.fragen(app.daten, app.zustand.nochBis).map(f => f.art + f.sessions.map(s => s.id)).join();
  function zeichne() {
    if (!app.daten) return;
    let s = history.state;
    if (s.seite === 'bearbeiten' && !route(s.route)) { ersetze({ seite: 'wand' }); return; }
    if (s.seite !== 'bearbeiten' && entwurf?.id) entwurf = null;
    if (!s.wahl) app.zustand.wahl = null;
    const offen = app.offen(), r = offen && route(offen), ueber = !!r;
    const jetzt = { seite: s.seite, route: offen }, gleich = zuvor.seite === jetzt.seite, dieselbe = zuvor.route === offen;

    /* Was gerade eingetippt wird, wo man steht und was den Fokus hat, bleibt beim Neuzeichnen erhalten */
    const eingaben = [...document.querySelectorAll('#haupt input[id], #haupt textarea[id], #seite input[id], #seite textarea[id]')].filter(e => e.type !== 'file').map(e => [e.id, e.value]);
    const fokus = document.activeElement?.id, oben = haupt.scrollTop, obenSeite = seite.scrollTop, quer = ['.chips', '.match'].map(k => [k, haupt.querySelector(k)?.scrollLeft]);

    if (FORMULARE.includes(s.seite)) { const f = holeFormular(s); if (haupt.firstChild !== f) haupt.replaceChildren(f); }
    else haupt.replaceChildren(s.seite === 'einstellungen' ? Boulder.einstellungen.einstellungen(app) : s.seite === 'eintragen' ? Boulder.eintragen.seite(app) : s.seite === 'zettel' ? Boulder.zettelseite.seite(app) : s.seite === 'sessions' ? Boulder.sessionseite.seite(app) : s.seite === 'statistik' ? Boulder.statistikseite.seite(app) : Boulder.wand.wand(app));
    seite.replaceChildren(...(r ? [Boulder.routenseite(app, r)] : []));
    maleBalken(); gefragt = offeneFragen();
    document.body.className = [ueber ? 'ueber' : '', app.zustand.wahl || FORMULARE.includes(s.seite) ? '' : 'mitnav'].join(' ');
    haupt.inert = balken.inert = $('nav').inert = ueber;
    document.querySelectorAll('.nav button').forEach(b => (b.dataset.seite === (s.seite === 'zettel' || s.fuer === 'zettel' ? 'eintragen' : FORMULARE.includes(s.seite) ? 'wand' : s.seite) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));

    if (gleich && !FORMULARE.includes(s.seite)) for (const [id, wert] of eingaben) { const e = $(id); if (e && e.value !== wert && e.isConnected && id !== 'wahldatum') { e.value = wert; e.dispatchEvent(new Event('input')); } }
    if (gleich) { haupt.scrollTop = oben; for (const [k, x] of quer) { const c = haupt.querySelector(k); if (c && x) c.scrollLeft = x; } }
    else { if (zuvor.seite in stelle) stelle[zuvor.seite] = oben; haupt.scrollTop = s.seite === 'wand' || (s.seite === 'zettel' && zuvor.seite === 'neu') ? stelle[s.seite] : 0; }
    seite.scrollTop = dieselbe ? obenSeite : 0;

    if (ueber && !dieselbe) seite.querySelector('.titel').focus({ preventScroll: true });
    else if (!ueber && zuvor.ueber) ($(ausloeser) || $('r-' + zuvor.route))?.focus({ preventScroll: true });
    else if (fokus && document.activeElement?.id !== fokus) $(fokus)?.focus({ preventScroll: true });
    if (s.ziel && !gleich) $('abschnitt-' + s.ziel)?.scrollIntoView({ block: 'start' });
    zuvor = { ...jetzt, ueber };
  }
  const stelle = { wand: 0, zettel: 0 }; // wie weit gescrollt war

  /* ---------- Start ---------- */

  app.abgleich = Boulder.abgleich.starte(speicher, beiStatus);
  app.bilder = Boulder.bilder.starte(app.abgleich.foto);
  $('nav').append(el('div', { className: 'marke' }, 'Boulder-App'),
    ...[['wand', 'wand', 'Wand'], ['eintragen', 'plus', 'Eintragen'], ['sessions', 'buch', 'Sessions'], ['statistik', 'diagramm', 'Statistik'], ['einstellungen', 'regler', 'Einstellungen']].map(([ziel, zeichen, text]) => el('button', { type: 'button', 'data-seite': ziel, className: ziel === 'einstellungen' ? 'nurbreit' : '', onclick: () => geheTab(ziel) }, symbol(zeichen), text)));

  addEventListener('online', () => app.abgleich.lauf());
  addEventListener('offline', () => document.querySelectorAll('.status').forEach(e => { const s = app.abgleich.status(); if (s.art !== 'aus') maleStatus(e, { ...s, art: 'wartet' }); }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; tick(); app.abgleich.lauf(); });
  /* Dauer der laufenden Session weiterzählen. Neu gezeichnet wird nur, wenn sich eine Frage ergibt, etwa an einem neuen Tag. */
  function tick() {
    document.querySelectorAll('[data-seit]').forEach(e => { e.textContent = Boulder.zeit.dauer(Boulder.zeit.minuten(+e.dataset.seit, Date.now())); });
    if (app.daten && offeneFragen() !== gefragt) zeichne();
  }
  setInterval(tick, 15000);
  setInterval(() => { if (!document.hidden && app.abgleich.status().art === 'wartet') app.abgleich.lauf(); }, 30000);

  if (!lokal && 'serviceWorker' in navigator) {
    const hatte = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte) $('neueversion').replaceChildren(knopf('Neue Fassung der App laden', () => location.reload())); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }

  history.replaceState({ seite: 'wand', tiefe: 0 }, '');
  await lade();
  zeichne();
  app.abgleich.lauf();
})();
