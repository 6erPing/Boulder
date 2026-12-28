/* Aussehen der App: hell oder dunkel, Farbe, Größe der Routen und der Schrift.
   Läuft als erstes Skript im Kopf der Seite und liest aus dem localStorage, damit nichts in der falschen Farbe aufblitzt.
   Boulder und Verwaltung teilen sich die Einstellung, wenn sie im selben Browser laufen. */
window.Boulder = window.Boulder || {};
(() => {
  const NAME = 'darstellung', wurzel = document.documentElement, dunkel = matchMedia('(prefers-color-scheme: dark)');
  /* Der erste Wert ist die Vorgabe */
  const WERTE = { thema: ['auto', 'hell', 'dunkel'], farbe: ['gelb', 'blau', 'gruen', 'koralle', 'neutral'], galerie: ['gross', 'klein', 'liste'], schrift: ['normal', 'gross'] };
  const GRUND = { hell: '#eeeef0', dunkel: '#0f0f11' };

  function lies() {
    let g; try { g = JSON.parse(localStorage.getItem(NAME)); } catch { /* dann gilt die Vorgabe */ }
    return Object.fromEntries(Object.entries(WERTE).map(([k, w]) => [k, w.includes(g?.[k]) ? g[k] : w[0]]));
  }
  let jetzt = lies();

  function wende() {
    const thema = jetzt.thema === 'auto' ? (dunkel.matches ? 'dunkel' : 'hell') : jetzt.thema;
    Object.assign(wurzel.dataset, { thema, farbe: jetzt.farbe, galerie: jetzt.galerie, schrift: jetzt.schrift });
    document.querySelector('meta[name="theme-color"]').content = GRUND[thema];
    document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = thema === 'hell' ? 'default' : 'black';
  }
  /* Ergibt false, wenn der Browser es sich nicht merken kann */
  function stelle(neu) {
    jetzt = { ...jetzt, ...neu }; wende();
    try { localStorage.setItem(NAME, JSON.stringify(jetzt)); return true; } catch { return false; }
  }
  dunkel.addEventListener('change', wende);
  addEventListener('storage', e => { if (e.key === NAME || e.key === null) { jetzt = lies(); wende(); } });
  wende();

  const FARBEN = [['gelb', 'Gelb'], ['blau', 'Blau'], ['gruen', 'Grün'], ['koralle', 'Koralle'], ['neutral', 'Schwarz-Weiß']];
  function abschnitt() {
    const { el, symbol } = Boulder.bau, hinweis = el('p', { className: 'mut', role: 'status' }, 'Gilt nur auf diesem Gerät');
    const gruppe = (k, titel, klasse, werte, inhalt) => {
      const knoepfe = werte.map(([w, t]) => el('button', { type: 'button', id: `${k}-${w}`, 'aria-pressed': String(jetzt[k] === w), ...inhalt(w, t), onclick() {
        if (!stelle({ [k]: w })) hinweis.textContent = 'Dieser Browser merkt sich das nur, bis du die App schließt';
        for (const b of knoepfe) b.setAttribute('aria-pressed', String(b === this));
      } }));
      return el('div', { role: 'group', 'aria-labelledby': `${k}-titel` }, el('span', { className: 'lab', id: `${k}-titel` }, titel), el('div', { className: klasse }, knoepfe));
    };
    const text = (w, t) => ({ textContent: t });
    const farben = gruppe('farbe', 'Farbe für das Wichtigste', 'tupfer', FARBEN, (w, t) => ({ 'aria-label': t, title: t, 'data-farbe': w }));
    farben.querySelectorAll('button').forEach(b => b.append(symbol('haken')));
    return el('section', { className: 'box darstellung', id: 'abschnitt-darstellung' }, el('h2', { className: 'h3' }, 'Darstellung'),
      gruppe('thema', 'Erscheinung', 'reiter drei', [['auto', 'Wie Gerät'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], text), farben,
      gruppe('galerie', 'Routen an der Wand', 'reiter drei', [['gross', 'Groß'], ['klein', 'Klein'], ['liste', 'Liste']], text),
      gruppe('schrift', 'Schrift', 'reiter', [['normal', 'Normal'], ['gross', 'Größer']], text), hinweis);
  }

  Boulder.darstellung = { abschnitt };
})();
