/* Gerüst beider Apps: startet, hält die Daten aktuell und entscheidet, welche Ansicht zu sehen ist.
   Was es in Boulder und was es in der Verwaltung gibt, steht in klettern.js und verwaltung.js.
   Wo man gerade ist, steht in history.state: { seite, route, ziel, wahl, tiefe }. So funktioniert die Zurück-Taste am Handy. */
(async () => {
  const G = Boulder.gesicht;
  const { el, symbol, knopf, melde } = Boulder.bau, $ = id => document.getElementById(id);
  const haupt = $('haupt'), seite = $('seite'), balken = $('balken'), breit = matchMedia('(min-width: 900px)');
  const lokal = location.protocol === 'file:';
  const TABELLEN = { routen: 'Routen', bilder: 'Bilder', wertungen: 'Wertungen', kommentare: 'Kommentare', farben: 'Farben', orte: 'Orte', begehungen: 'Begehungen', sessions: 'Sessions', uebungen: 'Uebungen', uebungseintraege: 'Uebungseintraege' };

  let speicher;
  try { speicher = await Boulder.speicher.oeffnen(G.speicher); }
  catch { haupt.append(el('p', { className: 'fehler' }, 'Dieser Browser lässt die App nichts speichern. Öffne sie nicht im privaten Modus')); return; }
  navigator.storage?.persist?.().catch(() => {});
  await Boulder.griffbild.starte(speicher); await Boulder.fotoleiste.starte(speicher);

  const app = {
    art: G.art, speicher, daten: null, tabellen: Object.values(TABELLEN), verbunden: !!await speicher.einstellung('zugang'), GRADE: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => [String(g), g]),
    zustand: { weg: false, ort: '', farbe: '', grad: '', status: '', foto: {}, verbindungAendern: false, ...await G.zustand(speicher) },
    zeichne, lade, neu, einmal, maleBalken, geheZu, ersetze, geheTab, zurueck, oeffneRoute, schliesseRoute, statuszeile,
    offen: () => { const s = history.state; return !G.mitRoute.includes(s.seite) ? null : s.route && route(s.route) ? s.route : null; },
    breit: () => breit.matches
  };
  Object.assign(app, G.mehr?.(app));
  const route = id => app.daten.routen.find(r => r.id === id);

  /* ---------- Daten ---------- */

  let stand = '', ladung = 0;
  /* Liest alles vom Gerät. Ergibt true, wenn sich etwas geändert hat. */
  async function lade() {
    const nr = ++ladung, daten = {};
    for (const [k, t] of Object.entries(TABELLEN)) daten[k] = await speicher.alle(t);
    daten.ich = await speicher.einstellung('ich') || ''; daten.gemeinsam = await speicher.einstellung('gemeinsam') || null;
    const neuerStand = JSON.stringify(daten);
    if (nr !== ladung || neuerStand === stand) return false;
    stand = neuerStand; app.daten = daten;
    return true;
  }
  /* Nach jeder eigenen Änderung */
  async function neu() { await lade(); zeichne(); app.abgleich.lauf(); G.geaendert?.(app); }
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
      fertig: s.offen ? `${wartend} auf die neue Fassung vom Google Script` : 'Bei Google gespeichert, ' + new Date(s.zuletzt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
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
    if (s.art === 'fertig') G.geaendert?.(app);
  }

  /* ---------- Wege durch die App ---------- */

  function geheZu(ziel) { $('meldung').replaceChildren(); history.pushState({ ...ziel, tiefe: history.state.tiefe + 1 }, ''); zeichne(); }
  function ersetze(ziel) { history.replaceState({ ...ziel, tiefe: history.state.tiefe }, ''); zeichne(); }
  function zurueck() { if (history.state.tiefe > 0) history.back(); else ersetze({ seite: 'wand' }); }
  function oeffneRoute(id) { app.zustand.foto = {}; ausloeser = document.activeElement?.id; (history.state.route ? ersetze : geheZu)({ seite: history.state.seite, person: history.state.person, route: id }); }
  function schliesseRoute() { zurueck(); }
  /* Am PC ist die Route ein Pop-up: Esc oder ein Klick daneben schließt es, außer ein Kommentar ist angefangen. Das Kreuz schließt immer. */
  const popup = () => document.body.classList.contains('ueber') && !document.querySelector('dialog[open]'), daneben = e => !seite.contains(e.target) && !e.target.closest?.('.hinweise'), angefangen = () => !!seite.querySelector('textarea')?.value.trim();
  let druck = false;
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && popup() && !angefangen()) schliesseRoute(); });
  addEventListener('pointerdown', e => { druck = popup() && daneben(e); }, true);
  addEventListener('click', e => { if (druck && breit.matches && popup() && daneben(e) && !angefangen()) schliesseRoute(); druck = false; }, true);
  /* Zwischen den Bereichen: Die Zurück-Taste führt von überall zur Wand, nicht durch alle besuchten Bereiche */
  function geheTab(ziel) {
    const s = history.state; G.wechsel?.(app);
    if (s.seite === ziel && !s.route) return;
    if (ziel === 'wand' && !breit.matches && s.tiefe > 0) history.go(-s.tiefe);
    else if (s.seite === 'wand' && !s.route && ziel !== 'wand') geheZu({ seite: ziel });
    else { $('meldung').replaceChildren(); ersetze({ seite: ziel }); }
  }
  addEventListener('popstate', () => { if (!history.state) history.replaceState({ seite: 'wand', tiefe: 0 }, ''); zeichne(); });
  breit.addEventListener('change', () => zeichne());

  /* ---------- Zeichnen ---------- */

  let zuvor = {}, gefragt = '', ausloeser = '';
  function maleBalken() { const b = G.leiste(app, history.state); balken.replaceChildren(...(b ? [b] : [])); }
  const offeneFragen = () => G.fragen?.(app) || '';
  function zeichne() {
    if (!app.daten) return;
    const s = history.state, formular = G.formulare.includes(s.seite);
    if (G.vorher?.(app, s)) { ersetze({ seite: 'wand' }); return; }
    const offen = app.offen(), r = offen && route(offen), ueber = !!r;
    const jetzt = { seite: s.seite, route: offen }, gleich = zuvor.seite === jetzt.seite, dieselbe = zuvor.route === offen;

    /* Was gerade eingetippt wird, wo man steht und was den Fokus hat, bleibt beim Neuzeichnen erhalten */
    const eingaben = [...document.querySelectorAll('#haupt input[id], #haupt textarea[id], #seite input[id], #seite textarea[id]')].filter(e => !['file', 'range', 'checkbox'].includes(e.type)).map(e => [e.id, e.value]);
    const fokus = document.activeElement?.id, oben = haupt.scrollTop, obenSeite = seite.scrollTop, quer = ['.chips', '.match'].map(k => [k, haupt.querySelector(k)?.scrollLeft]);

    /* Ein Formular bleibt als Ganzes stehen, alles andere entsteht neu */
    const inhalt = G.seite(app, s); if (haupt.firstChild !== inhalt) haupt.replaceChildren(inhalt);
    seite.replaceChildren(...(r ? [Boulder.routenseite(app, r)] : []));
    maleBalken(); gefragt = offeneFragen();
    document.body.className = [ueber ? 'ueber' : '', app.zustand.wahl || formular ? '' : 'mitnav', G.anfang?.(app) ? 'anfang' : '', gleich ? '' : 'wechselt', ueber && !dieselbe ? 'oeffnet' : ''].join(' ');
    haupt.inert = balken.inert = $('nav').inert = ueber;
    document.querySelectorAll('.nav button').forEach(b => (b.dataset.seite === (G.unter[s.seite] || s.seite) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    for (const b of document.querySelectorAll('.nav button')) { const n = G.anzahl?.(app, b.dataset.seite) || 0; n ? b.setAttribute('data-zahl', n) : b.removeAttribute('data-zahl'); n ? b.setAttribute('aria-label', `${b.textContent}, ${n} neu`) : b.removeAttribute('aria-label'); }

    if (gleich && !formular) for (const [id, wert] of eingaben) { const e = $(id); if (e && e.value !== wert && e.isConnected && id !== 'wahldatum') { e.value = wert; e.dispatchEvent(new Event('input')); } }
    if (gleich) { haupt.scrollTop = oben; for (const [k, x] of quer) { const c = haupt.querySelector(k); if (c && x) c.scrollLeft = x; } }
    else { if (zuvor.seite === 'wand') stelle = oben; haupt.scrollTop = s.seite === 'wand' ? stelle : 0; }
    seite.scrollTop = dieselbe ? obenSeite : 0;

    if (ueber && !dieselbe) seite.querySelector('.titel').focus({ preventScroll: true });
    else if (!ueber && zuvor.ueber) ($(ausloeser) || $('r-' + zuvor.route))?.focus({ preventScroll: true });
    else if (fokus && document.activeElement?.id !== fokus) $(fokus)?.focus({ preventScroll: true });
    if (s.ziel && !gleich) $('abschnitt-' + s.ziel)?.scrollIntoView({ block: 'start' });
    zuvor = { ...jetzt, ueber };
  }
  let stelle = 0; // wie weit die Wand gescrollt war

  /* ---------- Start ---------- */

  app.abgleich = Boulder.abgleich.starte(speicher, beiStatus, G.art);
  app.bilder = Boulder.bilder.starte(app.abgleich.foto);
  $('nav').append(el('div', { className: 'marke' }, G.name),
    ...G.bereiche.map(([ziel, zeichen, text, klasse = '']) => el('button', { type: 'button', 'data-seite': ziel, className: klasse, onclick: () => geheTab(ziel) }, symbol(zeichen), text)));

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
    const hatte = navigator.serviceWorker.controller?.scriptURL === new URL('sw.js', location.href).href; // beim ersten Öffnen der Verwaltung ist es noch der von Boulder
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte) $('neueversion').replaceChildren(knopf('Neue Fassung der App laden', () => location.reload())); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }

  /* Ein Tipp auf eine Mitteilung führt gleich in den richtigen Bereich: #freunde beim Öffnen, sonst eine Nachricht von sw.js */
  const bereich = z => G.bereiche.some(([b]) => b === z);
  history.replaceState({ seite: bereich(location.hash.slice(1)) ? location.hash.slice(1) : 'wand', tiefe: 0 }, '', location.hash ? location.pathname + location.search : undefined);
  navigator.serviceWorker?.addEventListener('message', e => { if (bereich(e.data) && !document.querySelector('dialog[open]')) geheTab(e.data); });
  await lade();
  zeichne();
  app.abgleich.lauf();
})();
