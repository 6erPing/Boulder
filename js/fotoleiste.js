/* Fotos zum Blättern: Pfeile, Wischen, Pfeiltasten. Tippen öffnet dieselbe Leiste im Vollbild. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol } = Boulder.bau;

  function zeige(leiste, i, wie) {
    const bahn = leiste.firstElementChild, n = bahn.children.length;
    i = Math.max(0, Math.min(n - 1, i)); leiste.dataset.i = i;
    if (wie) bahn.scrollTo({ left: i * bahn.clientWidth, behavior: wie === 'sanft' && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant' });
    if (n > 1) {
      leiste.querySelector('.zahl').textContent = `${i + 1} von ${n}`;
      leiste.querySelector('.vor').disabled = i === 0; leiste.querySelector('.nach').disabled = i === n - 1;
    }
    leiste.wechsel?.(i);
  }

  /* bilder: aus Boulder.bilder.starte, fotos: Liste, wechsel(i): meldet das gezeigte Foto */
  function leiste(bilder, fotos, { start = 0, wechsel, antippen } = {}) {
    const bahn = el('div', { className: 'bahn', tabIndex: 0, role: 'group', 'aria-label': 'Fotos' }, fotos.map((f, i) => {
      const img = el('img', { alt: `Foto ${i + 1}`, draggable: false }), rahmen = el('div', { className: 'foto', onclick: antippen && (() => antippen(i)) }, img);
      /* Hohe Scans ganz zeigen statt nur ihre Mitte. Steht vor der Griffschicht, die sich danach richtet. */
      img.addEventListener('load', () => rahmen.classList.toggle('lang', img.naturalHeight > img.naturalWidth * 1.8)); bilder.setze(img, f, 'gross');
      rahmen.append(...[ Boulder.griffbild.ueber(img, f, antippen ? 'slice' : 'meet')].filter(Boolean));
      return rahmen;
    }));
    const l = el('div', { className: 'leiste' }, bahn, fotos.length > 1 && [
      el('button', { type: 'button', className: 'pfeil vor', 'aria-label': 'Vorheriges Foto', onclick: () => zeige(l, +l.dataset.i - 1, 'sanft') }, symbol('links')),
      el('button', { type: 'button', className: 'pfeil nach', 'aria-label': 'Nächstes Foto', onclick: () => zeige(l, +l.dataset.i + 1, 'sanft') }, symbol('rechts')),
      el('span', { className: 'zahl', 'aria-live': 'polite' })]);
    l.dataset.i = start; l.wechsel = wechsel;

    let ruhe, zug = null;
    bahn.addEventListener('scroll', () => {
      clearTimeout(ruhe);
      /* Ohne Breite ist die Leiste gerade ausgeblendet, dann sagt die Position nichts aus */
      ruhe = setTimeout(() => { if (!zug && bahn.clientWidth) zeige(l, Math.round(bahn.scrollLeft / bahn.clientWidth)); }, 120);
    });
    bahn.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); zeige(l, +l.dataset.i + (e.key === 'ArrowLeft' ? -1 : 1), 'sanft'); }
      else if (e.key === 'Enter' && antippen) antippen(+l.dataset.i);
    });
    /* Mit der Maus ziehen, nur im Vollbild. Am Handy übernimmt das der Browser. */
    if (!antippen) {
      bahn.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { zug = { x: e.clientX, links: bahn.scrollLeft, i: +l.dataset.i }; bahn.setPointerCapture(e.pointerId); } });
      bahn.addEventListener('pointermove', e => { if (zug) { bahn.classList.add('zieht'); bahn.scrollLeft = zug.links + zug.x - e.clientX; } });
      for (const art of ['pointerup', 'pointercancel']) bahn.addEventListener(art, e => {
        if (!zug) return;
        const weg = zug.x - e.clientX, i = zug.i; zug = null; bahn.classList.remove('zieht');
        zeige(l, i + (Math.abs(weg) > 50 ? Math.sign(weg) : 0), 'sanft');
      });
    }
    new ResizeObserver(() => { if (bahn.clientWidth && !zug) zeige(l, +l.dataset.i, 'sofort'); }).observe(bahn);
    return l;
  }

  /* mehr: [Text, Aktion] für einen Knopf, der das Vollbild schließt und mit dem gezeigten Foto weitermacht */
  function vollbild(bilder, fotos, start, danach = () => {}, mehr) {
    const l = leiste(bilder, fotos, { start });
    const d = el('dialog', { className: 'vollbild', 'aria-label': 'Foto groß' }, l, el('button', { type: 'button', className: 'zu', 'aria-label': 'Schließen', onclick: () => d.close() }, symbol('kreuz')), el('div', { className: 'auffoto' }, mehr && el('button', { type: 'button', onclick: () => { const i = +l.dataset.i; d.close(); mehr[1](i); } }, mehr[0]), fotos.some(f => f.griffe?.length) && Boulder.griffbild.schalter('')));
    d.onclose = () => { const i = +l.dataset.i; d.remove(); danach(i); };
    document.body.append(d); d.showModal(); l.firstElementChild.focus({ preventScroll: true });
  }

  Boulder.fotoleiste = { leiste, vollbild, zeige };
})();
