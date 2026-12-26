/* Oberfläche von Schritt 1: verbinden, Testeintrag mit Fotos anlegen, Prüfpunkte ansehen. */
(async () => {
  const { speicher: speicherwerk, verbindung, fotos, abgleich: abgleichwerk } = Boulder;
  const $ = id => document.getElementById(id);
  const lokal = location.protocol === 'file:';

  function el(name, eigenschaften = {}, ...kinder) {
    const e = Object.assign(document.createElement(name), eigenschaften);
    e.append(...kinder.filter(Boolean));
    return e;
  }
  function symbol(pfad) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', pfad); s.append(p);
    return s;
  }
  const HAKEN = 'M5 12.5l4.5 4.5L19 7.5', KREIS = 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16', KREUZ = 'M6 6l12 12M18 6L6 18';
  const zeit = t => new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const zahl = (n, stellen = 0) => n.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

  let speicher;
  try { speicher = await speicherwerk.oeffnen(); }
  catch { $('statustext').textContent = 'Dieser Browser lässt die App nichts speichern. Öffne sie nicht im privaten Modus'; return; }
  navigator.storage?.persist?.().catch(() => {});

  const pruefung = await speicher.einstellung('pruefung') || {};
  async function geprueft(neu) { Object.assign(pruefung, neu); await speicher.einstellung('pruefung', pruefung); zeigePunkte(); }

  const abgleich = abgleichwerk.starte(speicher, zeigeStatus);

  /* ---------- Status ---------- */

  function zeigeStatus(s) {
    const wartend = s.offen === 1 ? '1 Teil wartet' : `${s.offen} Teile warten`;
    const text = {
      aus: s.offen ? `Nicht verbunden, ${wartend} auf diesem Gerät` : 'Nicht verbunden',
      laeuft: s.offen ? `Wird übertragen, noch ${s.offen}` : 'Wird abgeglichen',
      fertig: `Alles bei Google gespeichert, ${zeit(s.zuletzt)}`,
      wartet: navigator.onLine ? s.text : s.offen ? `Kein Netz, ${wartend} auf diesem Gerät` : 'Kein Netz',
      fehler: s.text
    }[s.art];
    $('status').dataset.art = s.art;
    if ($('statustext').textContent !== text) $('statustext').textContent = text;
    $('abgleichen').hidden = s.art === 'aus';
    $('abgleichen').disabled = s.art === 'laeuft';
    if (s.foto && s.foto !== pruefung.foto) geprueft({ foto: s.foto });
    if (s.art === 'fertig') { if (!pruefung.verbunden) geprueft({ verbunden: s.zuletzt }); zeigeListe(); }
  }

  function zeigePunkte() {
    const sw = !lokal && navigator.serviceWorker?.controller, f = pruefung.foto;
    const punkte = [
      [pruefung.verbunden, 'Google antwortet', pruefung.verbunden ? `Zuerst geklappt am ${zeit(pruefung.verbunden)}` : 'Verbinde die App mit deinem Script'],
      [f, 'Foto kommt an', f ? `${zahl(f.groesse / 1024)} KB in ${zahl(f.ms / 1000, 1)} Sekunden` : 'Lege einen Testeintrag mit Foto an'],
      lokal ? [true, 'Start ohne Netz', 'Am PC liegen die Dateien auf der Festplatte']
        : [pruefung.offline, 'Start ohne Netz', pruefung.offline ? `Geklappt am ${zeit(pruefung.offline)}` : sw ? 'Bereit zum Testen: Flugmodus an, App ganz schließen und wieder öffnen' : 'Die App wird noch auf dem Gerät abgelegt']
    ];
    $('punkte').replaceChildren(...punkte.map(([ok, titel, text]) => el('li', { className: ok ? 'ok' : '' },
      symbol(ok ? HAKEN : KREIS), el('span', {}, titel, el('span', { className: 'vh', textContent: ok ? ' erledigt' : ' offen' })), el('p', { textContent: text }))));
  }

  /* ---------- Verbinden ---------- */

  async function zeigeVerbinden(offen) {
    const verbunden = !!await speicher.einstellung('zugang');
    $('verbinden').hidden = verbunden && !offen;
    $('abbrechen').hidden = !verbunden;
    $('aendern').hidden = !verbunden || offen;
  }
  $('adresse').oninput = () => { $('schluesselfeld').hidden = $('adresse').value.trim().startsWith('BOULDER1'); };
  $('aendern').onclick = async () => { await zeigeVerbinden(true); $('adresse').focus(); };
  $('abbrechen').onclick = () => { $('verbindenfehler').textContent = ''; zeigeVerbinden(false); };
  $('verbinden').onsubmit = async e => {
    e.preventDefault();
    const knopf = e.submitter || $('verbinden').querySelector('.p');
    $('verbindenfehler').textContent = ''; knopf.disabled = true; knopf.textContent = 'Verbindet';
    try {
      const { adresse, schluessel } = verbindung.lese($('adresse').value, $('schluessel').value);
      await abgleich.verbinde(adresse, schluessel);
      $('verbinden').reset(); $('schluesselfeld').hidden = false;
      await zeigeVerbinden(false);
      abgleich.lauf();
    } catch (f) { $('verbindenfehler').textContent = f.message; }
    knopf.disabled = false; knopf.textContent = 'Verbinden';
  };

  /* ---------- Testeintrag ---------- */

  let gewaehlt = [], inArbeit = 0;
  const pruefeKnopf = () => { $('hinzu').disabled = inArbeit > 0 || !($('text').value.trim() || gewaehlt.length); $('hinzu').textContent = inArbeit ? 'Fotos werden verkleinert' : 'Hinzufügen'; };

  function zeigeAuswahl() {
    $('auswahl').querySelectorAll('.bild').forEach(b => b.remove());
    $('auswahl').prepend(...gewaehlt.map((f, i) => {
      const weg = el('button', { type: 'button', onclick() { URL.revokeObjectURL(f.url); gewaehlt.splice(i, 1); zeigeAuswahl(); } }, symbol(KREUZ));
      weg.setAttribute('aria-label', `Foto ${i + 1} entfernen`);
      return el('div', { className: 'bild' }, el('img', { src: f.url, alt: `Foto ${i + 1}` }), weg);
    }));
    pruefeKnopf();
  }
  $('text').oninput = pruefeKnopf;
  $('dateien').onchange = async () => {
    const dateien = [...$('dateien').files]; $('dateien').value = '';
    $('neufehler').textContent = ''; inArbeit++; pruefeKnopf();
    for (const d of dateien) {
      try { const f = await fotos.verkleinere(d); gewaehlt.push({ ...f, url: URL.createObjectURL(f.vorschau) }); }
      catch (f) { $('neufehler').textContent = `${d.name}: ${f.message}`; }
    }
    inArbeit--; zeigeAuswahl();
  };
  $('neu').onsubmit = async e => {
    e.preventDefault();
    if ($('hinzu').disabled) return;
    $('hinzu').disabled = true; $('neufehler').textContent = '';
    try {
      const eintrag = await speicher.speichere('Test', { text: $('text').value.trim() });
      for (const [i, f] of gewaehlt.entries()) {
        const id = speicherwerk.neueId();
        await speicher.speichere('Bilder', { id, route: eintrag.id, reihenfolge: i });
        await speicher.legeFoto(id, 'gross', f.gross, true);
        await speicher.legeFoto(id, 'vorschau', f.vorschau, true);
      }
      gewaehlt.forEach(f => URL.revokeObjectURL(f.url)); gewaehlt = []; $('text').value = '';
      zeigeAuswahl(); await zeigeListe(); abgleich.lauf();
    } catch (f) { $('neufehler').textContent = `Nicht gespeichert: ${f.message}`; pruefeKnopf(); }
  };

  /* ---------- Liste ---------- */

  const adressen = new Map();
  async function vorschau(bild, id) {
    try {
      if (!adressen.has(id)) { const b = await abgleich.foto(id, 'vorschau'); if (!b) return; adressen.set(id, URL.createObjectURL(b)); }
      bild.src = adressen.get(id);
    } catch { /* noch nicht hochgeladen oder kein Netz, kommt beim nächsten Abgleich */ }
  }

  let gezeigt = '';
  async function zeigeListe() {
    const eintraege = (await speicher.alle('Test')).sort((a, b) => b.geaendert_am.localeCompare(a.geaendert_am));
    const bilder = (await speicher.alle('Bilder')).sort((a, b) => a.reihenfolge - b.reihenfolge);
    const stand = JSON.stringify([eintraege, bilder]);
    if (stand === gezeigt) { $('liste').querySelectorAll('img:not([src])').forEach(b => vorschau(b, b.dataset.id)); return; }
    gezeigt = stand;
    $('liste').replaceChildren(...eintraege.map(z => {
      const dazu = bilder.filter(b => b.route === z.id);
      return el('li', {},
        el('p', { textContent: z.text || 'Ohne Text' }),
        el('small', { textContent: zeit(z.geaendert_am) }),
        el('button', { className: 'btn', textContent: 'Löschen', async onclick() {
          for (const b of dazu) await speicher.loesche('Bilder', b.id);
          await speicher.loesche('Test', z.id); await zeigeListe(); abgleich.lauf();
        } }),
        dazu.length > 0 && el('div', { className: 'fotos' }, ...dazu.map((b, i) => {
          const bild = el('img', { alt: `Foto ${i + 1}` }); bild.dataset.id = b.id; vorschau(bild, b.id);
          return el('div', {}, bild);
        })));
    }));
    if (!eintraege.length) $('liste').append(el('li', { className: 'leer', textContent: 'Noch keine Einträge' }));
  }

  /* ---------- Start ---------- */

  $('abgleichen').onclick = () => abgleich.lauf();
  addEventListener('online', () => abgleich.lauf());
  addEventListener('offline', () => zeigeStatus({ ...abgleich.status(), ...(abgleich.status().art !== 'aus' && { art: 'wartet' }) }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) abgleich.lauf(); });
  setInterval(() => { if (!document.hidden && abgleich.status().art === 'wartet') abgleich.lauf(); }, 30000);

  if (!lokal && 'serviceWorker' in navigator) {
    const hatte = navigator.serviceWorker.controller;
    if (hatte && !navigator.onLine) geprueft({ offline: Date.now() });
    navigator.serviceWorker.addEventListener('controllerchange', () => { zeigePunkte(); if (hatte) $('neueversion').hidden = false; });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    $('neueversion').onclick = () => location.reload();
  }

  zeigePunkte();
  await zeigeVerbinden(false);
  await zeigeListe();
  abgleich.lauf();
})();
