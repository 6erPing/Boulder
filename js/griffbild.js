/* Griffe auf einem Foto hervorheben und in einer eigenen Ansicht antippen */
window.Boulder = window.Boulder || {};
(() => {
  const { el, svg, symbol, knopf, frage, melde } = Boulder.bau, G = Boulder.griffe;
  const anzahl = n => n === 1 ? '1 Griff' : `${n} Griffe`;
  let nr = 0;

  /* ---------- Hervorheben ---------- */

  /* Alles außer den Griffen wird dunkler, die Griffe behalten ihre Farbe und bekommen eine helle Linie */
  function male(s, griffe, b, h) {
    const f = G.MASS / Math.max(b, h), id = 'maske' + ++nr, flaeche = { x: 0, y: 0, width: b * f, height: h * f };
    s.setAttribute('viewBox', `0 0 ${flaeche.width} ${flaeche.height}`);
    const alle = klasse => griffe.map(points => svg('polygon', { points, class: klasse }));
    s.replaceChildren(...(griffe.length ? [svg('mask', { id, maskUnits: 'userSpaceOnUse', ...flaeche }, svg('rect', { ...flaeche, fill: '#fff' }), ...griffe.map(points => svg('polygon', { points, fill: '#000' }))),
      svg('rect', { ...flaeche, class: 'dunkel', mask: `url(#${id})` }), ...alle('halo'), ...alle('linie')] : []));
  }
  const schicht = art => svg('svg', { class: 'griffbild', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid ' + art });

  /* Schicht über einem Bild. art: slice, wenn das Bild die Fläche füllt, meet, wenn es ganz zu sehen ist */
  function ueber(img, foto, art) {
    if (!foto.griffe?.length) return null;
    const s = schicht(art), los = () => { if (img.closest('.lang')) s.setAttribute('preserveAspectRatio', 'xMidYMid meet'); if (img.naturalWidth) male(s, foto.griffe, img.naturalWidth, img.naturalHeight); };
    img.addEventListener('load', los); los();
    return s;
  }

  /* Ein und aus gilt für alle Fotos und bleibt auf dem Gerät gemerkt */
  const wurzel = document.documentElement, aus = () => wurzel.dataset.griffe === 'aus', wort = () => aus() ? 'Griffe hervorheben' : 'Griffe ausblenden';
  let merke = () => {};
  function stelle(weg) { wurzel.dataset.griffe = weg ? 'aus' : 'an'; document.querySelectorAll('.griffschalter').forEach(b => { b.textContent = wort(); }); merke(weg); }
  async function starte(s) {
    if (await s.einstellung('griffeAus')) stelle(true);
    merke = weg => s.einstellung('griffeAus', weg); speicher = s;
    /* Bis zum 28.12.2026 wurden immer beide Werte gemerkt. Was der Vorgabe entspricht, hat niemand selbst gewählt. */
    const alt = await s.einstellung('griffbild') || {};
    eigen = await s.einstellung('griffbildEigen') || Object.fromEntries(Object.keys(VORGABE).filter(k => k in alt && alt[k] !== VORGABE[k]).map(k => [k, alt[k]]));
    standard = { ...VORGABE, ...await s.einstellung('griffbildStandard') }; wende();
  }

  /* Umrandung und Abdunklung in Prozent. Es gilt der Standard aus der Verwaltung, außer jemand hat in den Einstellungen selbst etwas gewählt.
     Beim Antippen gilt beides nicht, dort muss man die Griffe immer erkennen. */
  const VORGABE = { linie: true, dunkel: 75 };
  let speicher, eigen = {}, standard = VORGABE, zeigeEigenes = () => {}; // zeigeEigenes: hält den Abschnitt in den Einstellungen aktuell
  const aussehen = () => ({ ...standard, ...eigen });
  function wende() { const a = aussehen(); wurzel.dataset.umrandung = a.linie ? 'an' : 'aus'; wurzel.style.setProperty('--dunkel', a.dunkel / 100); zeigeEigenes(); }
  /* Kommt bei jedem Abgleich mit */
  function setzeStandard(neu) {
    if (!speicher || (neu.linie === standard.linie && neu.dunkel === standard.dunkel)) return;
    standard = { linie: neu.linie, dunkel: neu.dunkel }; speicher.einstellung('griffbildStandard', standard); wende();
  }

  /* Gemalte Wand für die Vorschau, solange auf keinem eigenen Foto Griffe markiert sind */
  const PROBE = ['300,560 390,520 470,560 450,640 350,660', '760,300 880,270 930,350 850,420 750,390', '1150,620 1260,600 1300,690 1210,760 1120,710', '1560,280 1680,300 1700,390 1590,430 1520,360'];
  const probewand = () => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="450" viewBox="0 0 2000 900"><path fill="#a39d92" d="M0 0h2000v900H0z"/><path fill="#8d877d" d="M0 900 700 0H0z"/>${PROBE.map(p => `<polygon fill="#2560c4" points="${p}"/>`).join('')}<g fill="#cf342c"><circle cx="560" cy="250" r="60"/><circle cx="980" cy="640" r="70"/><circle cx="1780" cy="680" r="60"/></g></svg>`);

  /* Vorschau mit beiden Reglern. aendere(werte) bei jeder Bewegung, sichere() beim Loslassen. fest: Die Vorschau zeigt genau diese Werte statt der eigenen */
  function regler(app, vorsilbe, { aendere, sichere, fest }) {
    const eigenes = app.daten.bilder.find(b => b.griffe?.length && !b.geloescht), foto = eigenes || { griffe: PROBE }, img = el('img', { alt: 'Vorschau der Hervorhebung' });
    if (eigenes) app.bilder.setze(img, eigenes, 'gross'); else img.src = probewand();
    const probe = el('div', { className: 'foto griffprobe' }, img, ueber(img, foto, 'slice')), wert = el('output', { for: vorsilbe + 'dunkel' });
    const linie = el('input', { type: 'checkbox', role: 'switch', className: 'schieber', id: vorsilbe + 'umrandung', onchange: () => { aendere({ linie: linie.checked }); sichere(); } });
    const dunkel = el('input', { type: 'range', id: vorsilbe + 'dunkel', min: 0, max: 100, step: 5, oninput: () => aendere({ dunkel: +dunkel.value }), onchange: sichere });
    const zeige = a => {
      linie.checked = a.linie; dunkel.value = a.dunkel; wert.textContent = a.dunkel + ' %';
      if (fest) { probe.dataset.umrandung = a.linie ? 'an' : 'aus'; probe.style.setProperty('--dunkel', a.dunkel / 100); }
    };
    return { zeige, teile: [probe, el('label', { className: 'zeile', for: linie.id }, 'Umrandung', linie), el('div', {}, el('div', { className: 'zeile' }, el('label', { for: dunkel.id }, 'Rest abdunkeln'), wert), dunkel)] };
  }
  const UNSICHTBAR = 'So sind die Griffe auf dem Foto nicht hervorgehoben', unsichtbar = a => !a.linie && !a.dunkel;

  function abschnitt(app) {
    const hinweis = el('p', { className: 'mut', role: 'status' }), sichere = () => speicher.einstellung('griffbildEigen', eigen);
    const r = regler(app, '', { sichere, aendere: neu => { eigen = { ...eigen, ...neu }; wende(); } });
    const zurueck = knopf('Wieder die Standard-Werte nehmen', () => { eigen = {}; wende(); sichere(); document.getElementById('umrandung')?.focus(); }, { className: 'link', id: 'griffe-standard' });
    zeigeEigenes = () => { const a = aussehen(); r.zeige(a); zurueck.hidden = !Object.keys(eigen).length; hinweis.textContent = unsichtbar(a) ? UNSICHTBAR : 'Gilt für alle Fotos auf diesem Gerät'; }; zeigeEigenes();
    return el('section', { className: 'box', id: 'abschnitt-griffe' }, el('h2', { className: 'h3' }, 'Griffe hervorheben'), r.teile, el('div', {}, zurueck), hinweis);
  }
  const schalter = klasse => knopf(wort(), () => stelle(!aus()), { className: 'griffschalter ' + klasse });

  /* ---------- Antippen ---------- */

  const ARTEN = [['farbe', 'Ganze Farbe', 'Tippe einen Griff deiner Route an, die App sucht alle in dieser Farbe'], ['einzeln', 'Ein Griff', 'Tippe einen Griff an, dann kommt nur dieser dazu'], ['kreis', 'Umkreisen', 'Fahre mit dem Finger einmal um den Griff herum']];

  /* foto: gespeichertes Foto oder eins aus dem Formular mit { gross }.
     uebernimm(griffe, ton): bekommt das Ergebnis, statt dass es gespeichert wird. ja, hinweis, verwerfen: Texte dafür */
  async function oeffne(app, foto, { uebernimm, ja = 'Speichern', hinweis: anfangs, verwerfen } = {}) {
    let bild; try { const blob = foto.gross || await app.abgleich.foto(foto.id, 'gross'); bild = blob && { blob, b: await Boulder.fotos.lade(blob) }; } catch { /* unten gemeldet */ }
    if (!bild) return melde('Das große Foto ist noch nicht auf diesem Gerät. Öffne es zuerst einmal mit Netz');
    const klein = Boulder.fotos.male(bild.b, G.SEITE), B = bild.b.naturalWidth || bild.b.width, H = bild.b.naturalHeight || bild.b.height, je = G.MASS / Math.max(B, H); bild.b.close?.();
    const punkte = G.lies(klein.getContext('2d').getImageData(0, 0, klein.width, klein.height).data, klein.width, klein.height);
    const url = URL.createObjectURL(bild.blob), anfang = JSON.stringify(foto.griffe || []);
    let griffe = [...foto.griffe || []], art = griffe.length ? 'einzeln' : 'farbe', verlauf = [], rechnet = false;

    const oben = schicht('none'), spur = svg('polyline', { class: 'spur' }), zeichnung = svg('svg', { class: 'griffbild', 'aria-hidden': 'true', viewBox: `0 0 ${B * je} ${H * je}`, preserveAspectRatio: 'none' }, spur);
    const blatt = el('div', { className: 'blatt' }, el('img', { src: url, alt: 'Foto der Route', draggable: false }), oben, zeichnung), buehne = el('div', { className: 'buehne' }, blatt);
    const text = el('p', { role: 'status' }), wahl = el('div', { className: 'reiter drei' }, ARTEN.map(([a, name]) => el('button', { type: 'button', 'data-art': a, onclick: () => { art = a; zeige(ARTEN.find(x => x[0] === a)[2]); } }, name)));
    const zurueck = knopf('Rückgängig', () => { griffe = verlauf.pop(); zeige(); }, { className: 'btn s' }), leeren = knopf('Alle entfernen', () => setze([]), { className: 'btn s' }), fertig = knopf(ja, sichere, { className: 'btn p s' });
    const lupe = (name, zeichen, f) => el('button', { type: 'button', 'aria-label': name, onclick: () => { const r = buehne.getBoundingClientRect(); zoome(f, r.left + r.width / 2, r.top + r.height / 2); } }, symbol(zeichen));
    const d = el('dialog', { className: 'vollbild griffwahl', 'aria-label': 'Griffe antippen' }, buehne, el('div', { className: 'lupe' }, lupe('Vergrößern', 'plus', 1.6), lupe('Verkleinern', 'minus', 1 / 1.6)),
      el('button', { type: 'button', className: 'zu', 'aria-label': 'Schließen', onclick: zu }, symbol('kreuz')), el('div', { className: 'werkzeug' }, text, wahl, el('div', { className: 'reihe' }, zurueck, leeren, fertig)));

    const geaendert = () => JSON.stringify(griffe) !== anfang;
    function zeige(hinweis) {
      male(oben, griffe, B, H);
      text.textContent = hinweis || (griffe.length ? `${anzahl(griffe.length)} markiert` : ARTEN.find(x => x[0] === art)[2]);
      wahl.childNodes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.art === art)));
      zurueck.disabled = !verlauf.length; leeren.disabled = !griffe.length; fertig.disabled = !verwerfen && !geaendert();
    }
    function setze(neu, hinweis) {
      if (neu.length > griffe.length && G.zuViel(neu)) return zeige('Mehr Griffe passen nicht auf ein Foto');
      verlauf.push(griffe); griffe = neu; zeige(hinweis);
    }

    async function tippe(x, y, weite) {
      if (rechnet) return;
      let i = G.treffer(griffe, x, y); if (i < 0) i = G.treffer(griffe, x, y, 6 * weite);
      if (i >= 0) return setze(griffe.filter((_, n) => n !== i));
      if (art === 'kreis') return zeige(ARTEN[2][2]);
      rechnet = true; text.textContent = 'Suche Griffe'; await new Promise(ok => setTimeout(ok, 30)); // erst den Text zeigen, dann rechnen
      try {
        const e = art === 'farbe' ? G.farbe(punkte, x, y) : G.einzeln(punkte, x, y), neu = G.dazu(griffe, e.neu), n = neu.length - griffe.length;
        if (e.grund === 'wand') zeige('Hier hebt sich die Farbe kaum von der Wand ab. Tippe mitten auf einen Griff oder nimm „Umkreisen“');
        else if (!n) zeige('Hier war kein Griff zu erkennen. Mit „Umkreisen“ markierst du ihn von Hand');
        else if (art === 'einzeln') setze(neu);
        else {
          art = 'einzeln'; // Ab jetzt wird meist verbessert
          setze(neu, e.art === 'dunkel' ? `${anzahl(n)} gefunden. Bei Schwarz ist oft Falsches dabei, tippe es weg oder markiere einzeln` : `${anzahl(n)} gefunden. Falsche antippen, dann sind sie weg. Fehlende antippen, dann kommen sie dazu`);
        }
      } finally { rechnet = false; }
    }

    async function sichere() {
      fertig.disabled = true;
      if (uebernimm) { const ton = G.ton(punkte, griffe); if (griffe.length && aus()) stelle(false); d.close(); return uebernimm(griffe, ton); }
      try { await app.speicher.speichere('Bilder', { id: foto.id, griffe }); } catch (f) { zeige(`Nicht gespeichert: ${f.message}`); return; }
      const hier = await app.abgleich.griffeNurHier(); if (aus()) stelle(false);
      d.close(); await app.neu();
      melde(hier ? 'Gespeichert, aber nur auf diesem Gerät. Für die anderen braucht das Google Script die neue Fassung' : griffe.length ? `${anzahl(griffe.length)} gespeichert` : 'Markierung entfernt');
    }
    async function zu() { if (verwerfen ? await frage({ titel: verwerfen, text: 'Das Bild ist noch nicht gespeichert', ja: 'Verwerfen' }) === 'ja' : !geaendert() || await frage({ titel: 'Änderungen verwerfen?', text: 'Die Griffe auf diesem Foto bleiben dann, wie sie vorher waren', ja: 'Verwerfen' }) === 'ja') d.close(); }

    /* ---------- Verschieben und Vergrößern ---------- */

    let blick = { z: 1, x: 0, y: 0 }; // Vergrößerung und linke obere Ecke des Bildes
    function richte(neu = blick) {
      const b = buehne.clientWidth, h = buehne.clientHeight; if (!b || !h) return;
      const z = Math.min(8, Math.max(1, neu.z)), f = Math.min(b / B, h / H) * z, w = B * f, k = H * f, halte = (p, platz, gross, rand = 0) => gross <= platz ? (platz - gross) / 2 : Math.min(rand, Math.max(platz - gross, p));
      blick = { z, x: halte(neu.x, b, w), y: halte(neu.y, h, k, z > 1 ? 68 : 0) }; // 68: So lassen sich auch Griffe unter den Knöpfen oben hervorziehen
      Object.assign(blatt.style, { left: blick.x + 'px', top: blick.y + 'px', width: w + 'px', height: k + 'px' });
    }
    /* Der Punkt unter (cx, cy) bleibt beim Vergrößern stehen */
    function zoome(faktor, cx, cy, von = blick) {
      const r = buehne.getBoundingClientRect(), z = Math.min(8, Math.max(1, von.z * faktor)), f = z / von.z;
      richte({ z, x: cx - r.left - (cx - r.left - von.x) * f, y: cy - r.top - (cy - r.top - von.y) * f });
    }
    const ort = e => { const r = blatt.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * B * je, (e.clientY - r.top) / r.height * H * je]; };
    const finger = new Map(); let zug = null, zwei = null;
    const lage = () => { const [a, b] = [...finger.values()]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
    const ohneSpur = () => spur.setAttribute('points', '');
    buehne.addEventListener('pointerdown', e => {
      if (e.button) return;
      buehne.setPointerCapture(e.pointerId); finger.set(e.pointerId, e);
      if (finger.size === 1) zug = { x: e.clientX, y: e.clientY, blick, weg: false, spur: [ort(e)] };
      else { zug = null; ohneSpur(); zwei = finger.size === 2 ? { ...lage(), blick } : null; }
    });
    buehne.addEventListener('pointermove', e => {
      if (!finger.has(e.pointerId)) return; finger.set(e.pointerId, e);
      if (zwei && finger.size === 2) { const l = lage(); zoome(l.d / zwei.d, zwei.x, zwei.y, zwei.blick); richte({ ...blick, x: blick.x + l.x - zwei.x, y: blick.y + l.y - zwei.y }); return; }
      if (!zug) return;
      const dx = e.clientX - zug.x, dy = e.clientY - zug.y; if (Math.hypot(dx, dy) > 8) zug.weg = true;
      if (art === 'kreis') { zug.spur.push(ort(e)); if (zug.weg) spur.setAttribute('points', zug.spur.map(p => p.map(Math.round).join()).join(' ')); }
      else if (zug.weg) richte({ ...zug.blick, x: zug.blick.x + dx, y: zug.blick.y + dy });
    });
    const los = e => {
      if (!finger.delete(e.pointerId)) return;
      const z = zug; zug = null; zwei = null; ohneSpur(); if (!z || e.type === 'pointercancel') return;
      const [x, y] = ort(e);
      if (!z.weg) { if (x >= 0 && y >= 0 && x <= B * je && y <= H * je) tippe(x, y, B * je / blatt.clientWidth); }
      else if (art === 'kreis') { const k = G.kreis(z.spur.map(([a, b]) => [Math.min(B * je, Math.max(0, a)), Math.min(H * je, Math.max(0, b))])); if (k) setze([...griffe, k]); else zeige(ARTEN[2][2]); }
    };
    buehne.addEventListener('pointerup', los); buehne.addEventListener('pointercancel', los);
    buehne.addEventListener('wheel', e => { e.preventDefault(); zoome(Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });
    const waechter = new ResizeObserver(() => richte()); waechter.observe(buehne);

    d.oncancel = e => { e.preventDefault(); zu(); };
    d.onclose = () => { waechter.disconnect(); URL.revokeObjectURL(url); d.remove(); };
    document.body.append(d); d.showModal(); zeige(anfangs); richte();
  }

  Boulder.griffbild = { ueber, schalter, starte, abschnitt, regler, unsichtbar, UNSICHTBAR, standard: () => standard, setzeStandard, oeffne };
})();
