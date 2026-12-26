/* Kleine Teile, aus denen die Ansichten bestehen */
window.Boulder = window.Boulder || {};
(() => {
  const SVG = 'http://www.w3.org/2000/svg';
  const SYMBOLE = {
    wand: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z', plus: 'M12 5v14M5 12h14', links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7', hoch: 'M5 15l7-7 7 7', runter: 'M5 9l7 7 7-7',
    haken: 'M5 12l5 5L19 7', kreis: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16', kreuz: 'M6 6l12 12M18 6L6 18', kamera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', stift: 'M4 20h4L19 9l-4-4L4 16z', regler: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4'
  };

  /* Texte landen immer als Text im Dokument, nie als HTML */
  function el(name, eigenschaften = {}, ...kinder) {
    const e = document.createElement(name);
    for (const [k, v] of Object.entries(eigenschaften)) {
      if (v == null || v === false) continue;
      if (/^(aria-|data-|for$|role$|style$|inputmode$)/.test(k)) e.setAttribute(k, v); else e[k] = v;
    }
    e.append(...kinder.flat(3).filter(k => k != null && k !== false && k !== '' && k !== 0));
    return e;
  }
  function svg(name, werte, ...kinder) {
    const e = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(werte)) e.setAttribute(k, v);
    e.append(...kinder); return e;
  }
  const symbol = name => svg('svg', { viewBox: '0 0 24 24', class: 'ic', 'aria-hidden': 'true' }, svg('path', { d: SYMBOLE[name] }));

  /* Der Griff in der Routenfarbe. Mehrere Farben stehen nebeneinander. */
  const GRIFF = 'M4 15C2 8 9 3 16 4s13 1 12 9-8 10-14 9S5 21 4 15Z';
  let nr = 0;
  function griff(werte, breite = 24) {
    const w = werte.length ? werte : ['#80808040'], id = 'griff' + ++nr;
    const stufen = w.flatMap((c, i) => [i, i + 1].map(j => svg('stop', { offset: j / w.length, 'stop-color': c })));
    return svg('svg', { viewBox: '0 0 32 26', width: breite, height: breite * .8, class: 'griff', 'aria-hidden': 'true' },
      svg('defs', {}, svg('linearGradient', { id }, ...stufen)),
      svg('path', { d: GRIFF, fill: w.length > 1 ? `url(#${id})` : w[0], stroke: '#80808099' }), svg('circle', { cx: 15, cy: 13, r: 2.6, fill: '#0009' }));
  }
  const grossGriff = () => svg('svg', { viewBox: '0 0 32 26', 'aria-hidden': 'true' }, svg('path', { d: GRIFF, fill: 'currentColor', opacity: '.22' }), svg('circle', { cx: 15, cy: 13, r: 2.2, fill: 'currentColor' }));

  /* Dunkle oder helle Schrift, je nachdem, was sich auf der Farbe besser lesen lässt */
  function schriftAuf(farbe) {
    const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(farbe.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
    const hell = .2126 * r + .7152 * g + .0722 * b;
    return 1.05 / (hell + .05) >= (hell + .05) / .0585 ? '#ffffff' : '#171717';
  }

  const knopf = (text, onclick, mehr = {}, zeichen) => el('button', { type: 'button', className: 'btn', onclick, ...mehr }, zeichen && symbol(zeichen), text);
  const feld = (text, eingabe, mehr) => { eingabe.id ||= 'feld' + ++nr; return el('div', { className: 'feld' }, el('label', { className: 'lab', for: eingabe.id }, text), mehr || eingabe); };
  /* werte: [[wert, text], ...], farbe: zeigt den Griff im Feld */
  function auswahl(text, werte, wert, onchange, { id, farbe } = {}) {
    const s = el('select', { className: 'inp', id }, werte.map(([v, t]) => el('option', { value: v }, String(t))));
    s.value = wert ?? ''; s.onchange = () => onchange(s.value);
    return feld(text, s, el('div', { className: 'sel' + (farbe ? ' mit' : '') }, farbe && griff([farbe], 22), s));
  }

  const zwei = n => String(n).padStart(2, '0');
  const heute = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  /* 2026-12-21 → 21.12.2026. Zeitpunkte zählen nach der Uhr des Geräts. */
  const tag = t => { if (!t) return ''; const [j, m, d] = (t.length > 10 ? heute(new Date(t)) : t).split('-'); return `${+d}.${+m}.${j}`; };

  /* Fenster mit Frage. Ergibt den Wert des gedrückten Knopfs oder '' bei Abbruch. */
  function frage({ titel, text, felder = [], ja, mehr = [], pruefe = () => '' }) {
    return new Promise(ok => {
      const id = 'frage' + ++nr, fehler = el('p', { className: 'fehler', role: 'alert' });
      const formular = el('form', { className: 'frage', noValidate: true }, el('h2', { id }, titel), text && el('p', { className: 'sec' }, text), felder, fehler,
        el('div', { className: 'reihe enden' }, knopf('Abbrechen', () => d.close('')), el('button', { className: 'btn p' }, ja)),
        mehr.length > 0 && el('div', { className: 'reihe mehr' }, mehr.map(([wert, t]) => knopf(t, () => d.close(wert), { className: 'link' }))));
      const d = el('dialog', { className: 'fenster', 'aria-labelledby': id }, formular);
      formular.onsubmit = e => { e.preventDefault(); fehler.textContent = pruefe(); if (!fehler.textContent) d.close('ja'); };
      d.onclose = () => { d.remove(); ok(d.returnValue); };
      document.body.append(d); d.showModal();
    });
  }

  /* Kurze Meldung unten, auf Wunsch mit Knopf */
  let uhr;
  function melde(text, knopfText, aktion) {
    const m = document.getElementById('meldung'), weg = () => m.replaceChildren();
    clearTimeout(uhr); uhr = setTimeout(weg, knopfText ? 10000 : 5000);
    m.replaceChildren(el('div', {}, el('span', {}, text), knopfText && el('button', { type: 'button', onclick() { weg(); aktion(); } }, knopfText)));
  }

  Boulder.bau = { el, symbol, griff, grossGriff, schriftAuf, knopf, feld, auswahl, heute, tag, frage, melde };
})();
