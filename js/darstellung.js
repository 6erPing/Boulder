/* Aussehen der App: hell oder dunkel, Akzent-Farbe, Größe der Routen und der Schrift.
   Läuft als erstes Skript im Kopf der Seite und liest aus dem localStorage, damit nichts in der falschen Farbe aufblitzt.
   Boulder und Verwaltung teilen sich die Einstellung, wenn sie im selben Browser laufen. */
window.Boulder = window.Boulder || {};
(() => {
  const NAME = 'darstellung', wurzel = document.documentElement, dunkel = matchMedia('(prefers-color-scheme: dark)');
  /* Der erste Wert ist die Vorgabe */
  const FARBEN = [['gelb', 'Gelb'], ['blau', 'Blau'], ['gruen', 'Grün'], ['koralle', 'Koralle'], ['neutral', 'Schwarz-Weiß']], NAMEN = FARBEN.map(f => f[0]);
  /* farbe ist leer, solange niemand selbst eine gewählt hat. Dann gilt standard, die Farbe aus der Verwaltung. */
  const WERTE = { thema: ['auto', 'hell', 'dunkel'], farbe: ['', ...NAMEN], standard: NAMEN, galerie: ['gross', 'klein', 'liste'], schrift: ['normal', 'gross'] };
  const FASSUNG = 2; // davor stand Gelb auch dann da, wenn niemand eine Farbe gewählt hatte
  const GRUND = { hell: '#eeeef0', dunkel: '#0f0f11' };

  function lies() {
    let g; try { g = JSON.parse(localStorage.getItem(NAME)); } catch { /* dann gilt die Vorgabe */ }
    if (g && g.fassung !== FASSUNG && g.farbe === 'gelb') g.farbe = '';
    return Object.fromEntries(Object.entries(WERTE).map(([k, w]) => [k, w.includes(g?.[k]) ? g[k] : w[0]]));
  }
  let jetzt = lies(), zeige = () => {}; // zeige: hält den Abschnitt in den Einstellungen aktuell
  const farbe = () => jetzt.farbe || jetzt.standard;

  function wende() {
    const thema = jetzt.thema === 'auto' ? (dunkel.matches ? 'dunkel' : 'hell') : jetzt.thema;
    Object.assign(wurzel.dataset, { thema, farbe: farbe(), galerie: jetzt.galerie, schrift: jetzt.schrift });
    document.querySelector('meta[name="theme-color"]').content = GRUND[thema];
    document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = thema === 'hell' ? 'default' : 'black';
    zeige();
  }
  /* Ergibt false, wenn der Browser es sich nicht merken kann */
  function stelle(neu) {
    jetzt = { ...jetzt, ...neu }; wende();
    try { localStorage.setItem(NAME, JSON.stringify({ ...jetzt, fassung: FASSUNG })); return true; } catch { return false; }
  }
  dunkel.addEventListener('change', wende);
  addEventListener('storage', e => { if (e.key === NAME || e.key === null) { jetzt = lies(); wende(); } });
  wende();

  /* Kommt bei jedem Abgleich mit */
  function setzeStandard(f) { if (NAMEN.includes(f) && f !== jetzt.standard) stelle({ standard: f }); }

  /* Reihe zum Antippen, auch für die Standard-Farbe unter Admin */
  function farben(id, titel, wert, wahl) {
    const { el, symbol } = Boulder.bau;
    return el('div', { role: 'group', 'aria-labelledby': `${id}-titel` }, el('span', { className: 'lab', id: `${id}-titel` }, titel),
      el('div', { className: 'tupfer' }, FARBEN.map(([w, t]) => el('button', { type: 'button', id: `${id}-${w}`, 'aria-pressed': String(wert === w), 'aria-label': t, title: t, 'data-farbe': w, onclick: () => wahl(w) }, symbol('haken')))));
  }

  function abschnitt() {
    const { el, knopf } = Boulder.bau, merke = neu => { if (!stelle(neu)) hinweis.textContent = 'Dieser Browser merkt sich das nur, bis du die App schließt'; }, hinweis = el('p', { className: 'mut', role: 'status' }, 'Gilt nur auf diesem Gerät');
    const gruppe = (k, titel, klasse, werte, inhalt) => {
      const knoepfe = werte.map(([w, t]) => el('button', { type: 'button', id: `${k}-${w}`, 'aria-pressed': String(jetzt[k] === w), ...inhalt(w, t), onclick() {
        merke({ [k]: w });
        for (const b of knoepfe) b.setAttribute('aria-pressed', String(b === this));
      } }));
      return el('div', { role: 'group', 'aria-labelledby': `${k}-titel` }, el('span', { className: 'lab', id: `${k}-titel` }, titel), el('div', { className: klasse }, knoepfe));
    };
    const text = (w, t) => ({ textContent: t });
    const reihe = farben('farbe', 'Akzent-Farbe', farbe(), w => merke({ farbe: w })), zurueck = knopf('Wieder die Standard-Farbe nehmen', () => { merke({ farbe: '' }); reihe.querySelector('[aria-pressed=true]').focus(); }, { className: 'link', id: 'farbe-standard' });
    reihe.append(zurueck);
    zeige = () => { zurueck.hidden = !jetzt.farbe; reihe.querySelectorAll('.tupfer button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.farbe === farbe()))); }; zeige();
    return el('section', { className: 'box darstellung', id: 'abschnitt-darstellung' }, el('h2', { className: 'h3' }, 'Darstellung'),
      gruppe('thema', 'Erscheinung', 'reiter drei', [['auto', 'Wie Gerät'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], text), reihe,
      gruppe('galerie', 'Routen an der Wand', 'reiter drei', [['gross', 'Groß'], ['klein', 'Klein'], ['liste', 'Liste']], text),
      gruppe('schrift', 'Schrift', 'reiter', [['normal', 'Normal'], ['gross', 'Größer']], text), hinweis);
  }

  Boulder.darstellung = { abschnitt, farben, standard: () => jetzt.standard, setzeStandard };
})();
