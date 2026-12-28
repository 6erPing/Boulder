/* Neue Route anlegen oder eine bestehende bearbeiten. Ohne Versuche und Session.
   Das Formular bleibt als Ganzes stehen, der Abgleich zeichnet es nie neu. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, grossGriff, schriftAuf, knopf, feld, auswahl, heute } = Boulder.bau, R = Boulder.routen;
  const NEU = '+';

  function formular(app, route, vorlage) {
    const neueId = Boulder.speicher.neueId, neu = !route;
    const e = neu
      ? { id: neueId(), neu, farben: [app.zustand.farbe || ''], schwierigkeit: app.zustand.grad || '', meine_wertung: '', ort: app.zustand.ort || '', ende: 'top', geschraubt_am: '', links: [], fotos: [], weg: [], kommentar: '', kommentarId: neueId(), ...vorlage, ...(vorlage && { farben: [...vorlage.farben] }) }
      : { ...route, neu, farben: [...route.farben], links: [...route.links], fotos: Boulder.wand.fotosVon(app.daten, route.id).map(b => ({ id: b.id, reihenfolge: b.reihenfolge, griffe: b.griffe })), weg: [], kommentar: '', kommentarId: neueId() };
    let farbeGewaehlt = !neu || !!vorlage?.farben[0]; // sonst darf ein Scan die Farbe vorschlagen
    let linkfelder = e.links.length ? [...e.links] : [''], inArbeit = 0, speichert = false;

    /* Teile, die sich nach einer Eingabe ändern */
    const kopf = el('div', { className: 'feldkopf' }), farben = el('div', { className: 'stapel' }), ort = el('div'), fotos = el('div', { className: 'fotos' }), fototext = el('p', { className: 'mut' }, 'Tippe ein Foto an, um die Griffe der Route zu markieren'), links = el('div', { className: 'stapel' });
    const fehler = el('p', { className: 'fehler', role: 'alert' }), hinweis = el('p', { className: 'mut' }), fertig = el('button', { className: 'btn p voll' });

    const sichtbar = (liste, ...auch) => R.sortiert(liste).filter(x => !x.ausgeblendet || auch.includes(x.id)).map(x => [x.id, x.name]);

    function maleKopf() {
      const farbe = app.daten.farben.find(f => f.id === e.farben[0])?.farbwert, vorn = farbe && schriftAuf(farbe);
      kopf.setAttribute('style', farbe ? `--h:${farbe};--o:${vorn};--ob:${vorn === '#ffffff' ? '#171717' : '#ffffff'}` : '');
      kopf.replaceChildren(el('div', { className: 'reihe' }, el('h1', { className: 'h' }, neu ? 'Neue Route' : 'Route bearbeiten'), knopf('Abbrechen', () => app.formularWeg())),
        el('div', { className: 'riese' }, el('span', {}, String(e.schwierigkeit || '')), grossGriff()));
    }
    function maleFarben() {
      farben.replaceChildren(...e.farben.map((id, i) => {
        const werte = sichtbar(app.daten.farben, id).filter(([x]) => x === id || !e.farben.includes(x));
        return auswahl(i ? 'Weitere Farbe' : 'Farbe', [['', i ? 'Entfernen' : 'Wählen'], ...werte, [NEU, 'Neue Farbe anlegen']], id, async wert => {
          if (wert === NEU) wert = await app.legeAn('Farben') || id;
          farbeGewaehlt = true; if (!wert && i) e.farben.splice(i, 1); else e.farben[i] = wert;
          maleFarben(); maleKopf(); pruefe();
        }, { id: 'farbe' + i, farbe: app.daten.farben.find(f => f.id === id)?.farbwert });
      }), e.farben.length < 3 && e.farben.every(Boolean) && sichtbar(app.daten.farben).some(([x]) => !e.farben.includes(x))
        ? knopf('Weitere Farbe', () => { e.farben.push(sichtbar(app.daten.farben).find(([x]) => !e.farben.includes(x))[0]); maleFarben(); }, { className: 'link' }, 'plus') : '');
    }
    function maleOrt() {
      ort.replaceChildren(auswahl('Ort', [['', 'Wählen'], ...sichtbar(app.daten.orte, e.ort), [NEU, 'Neuen Ort anlegen']], e.ort, async wert => {
        e.ort = wert === NEU ? await app.legeAn('Orte') || e.ort : wert; maleOrt(); pruefe();
      }, { id: 'ort' }));
    }
    function maleFotos() {
      fotos.replaceChildren(...e.fotos.map((f, i) => {
        const img = el('img', { alt: `Foto ${i + 1}` }); app.bilder.setze(img, f);
        return el('div', {}, el('button', { type: 'button', className: 'ansehen', 'aria-label': `Foto ${i + 1} groß ansehen`, onclick: () => Boulder.fotoleiste.vollbild(app.bilder, e.fotos, i, undefined, ['Griffe antippen', markiere]) }, img, Boulder.griffbild.ueber(img, f, 'slice')),
          el('button', { type: 'button', className: 'raus', 'aria-label': `Foto ${i + 1} entfernen`, onclick() { e.fotos.splice(i, 1); if (!f.gross) e.weg.push(f.id); maleFotos(); } }, symbol('kreuz')));
      }), el('label', { className: 'plus' }, symbol('kamera'), e.fotos.length ? 'Weitere' : 'Fotos wählen', el('input', { className: 'vh', id: 'dateien', type: 'file', accept: 'image/*', multiple: true, onchange: waehle })),
        el('button', { type: 'button', className: 'plus', onclick: () => Boulder.scan.oeffne(app, nimm) }, symbol('scan'), 'Scannen'));
      fototext.hidden = !e.fotos.length;
    }
    const markiere = i => { const f = e.fotos[i]; Boulder.griffbild.oeffne(app, f, { ja: 'Übernehmen', uebernimm: (griffe, ton) => { Object.assign(f, { griffe, griffeNeu: true }); schlageVor(ton); maleFotos(); } }); };
    function schlageVor(ton) {
      const f = !farbeGewaehlt && ton && Boulder.griffe.naechste(ton, app.daten.farben.filter(x => !x.ausgeblendet));
      if (f) { e.farben = [f.id]; maleFarben(); maleKopf(); pruefe(); }
    }
    /* Nimmt ein gescanntes Bild auf */
    function nimm(foto, ton) { e.fotos.push(foto); schlageVor(ton); maleFotos(); }
    async function waehle(ev) {
      const dateien = [...ev.target.files]; fehler.textContent = ''; inArbeit++; pruefe();
      for (const d of dateien) {
        try { e.fotos.push({ id: neueId(), ...await Boulder.fotos.verkleinere(d) }); maleFotos(); }
        catch (f) { fehler.textContent = `${d.name}: ${f.message}`; }
      }
      inArbeit--; maleFotos(); pruefe();
    }
    function maleLinks() {
      links.replaceChildren(...linkfelder.map((t, i) => feld(i ? 'Weiterer Video-Link' : 'Video-Link, optional', el('input', { className: 'inp', id: 'link' + i, value: t, inputmode: 'url', autocapitalize: 'off', placeholder: 'YouTube oder Instagram', oninput: ev => { linkfelder[i] = ev.target.value; } }))),
        knopf('Weiterer Link', () => { linkfelder.push(''); maleLinks(); }, { className: 'link' }, 'plus'));
    }
    function pruefe() {
      const f = R.fehlt(e);
      fertig.disabled = speichert || inArbeit > 0 || f.length > 0;
      fertig.textContent = inArbeit ? 'Fotos werden verkleinert' : speichert ? 'Wird gespeichert' : neu ? 'Hinzufügen' : 'Speichern';
      hinweis.textContent = f.length ? 'Es fehlt noch: ' + f.join(', ').replace(/, ([^,]+)$/, ' und $1') : '';
    }

    const zahlen = app.GRADE, datum = el('input', { className: 'inp', type: 'date', id: 'geschraubt', value: e.geschraubt_am || '', max: heute(), onchange: ev => { e.geschraubt_am = ev.target.value; } });
    const form = el('form', { className: 'formular', noValidate: true, async onsubmit(ev) {
      ev.preventDefault(); if (fertig.disabled) return;
      const eingegeben = linkfelder.filter(t => t.trim()), sauber = eingegeben.map(R.link), i = sauber.indexOf(null);
      if (i >= 0) { fehler.textContent = `„${eingegeben[i].trim()}“ ist keine Internetadresse`; return; }
      e.links = sauber; fehler.textContent = ''; speichert = true; pruefe();
      try { await R.sichere(app.speicher, e); await app.formularFertig(e.id, neu); }
      catch (f) { fehler.textContent = `Nicht vollständig gespeichert: ${f.message}. Tippe noch einmal auf ${neu ? 'Hinzufügen' : 'Speichern'}`; }
      speichert = false; pruefe();
    } }, kopf,
      el('div', { className: 'f2' }, farben, auswahl('Schwierigkeit', [['', 'Wählen'], ...zahlen], e.schwierigkeit, w => { e.schwierigkeit = w; maleKopf(); pruefe(); }, { id: 'schwierigkeit' }),
        ort, auswahl('Deine Wertung', [['', 'Noch keine'], ...zahlen], e.meine_wertung, w => { e.meine_wertung = w; }, { id: 'wertung' }),
        auswahl('Ende', [['top', 'Top-Griff'], ['topout', 'Top-Out']], e.ende, w => { e.ende = w; }, { id: 'ende' }), feld('Geschraubt am, optional', datum)),
      el('div', {}, el('span', { className: 'lab' }, 'Fotos'), fotos, fototext),
      neu && feld('Kommentar, optional', el('textarea', { className: 'inp', id: 'kommentar', value: e.kommentar, maxLength: 5000, oninput: ev => { e.kommentar = ev.target.value; } })),
      links, el('div', { className: 'stapel' }, fehler, fertig, hinweis));
    maleKopf(); maleFarben(); maleOrt(); maleFotos(); maleLinks(); pruefe();
    form.nimm = nimm;
    return form;
  }

  Boulder.formular = formular;
})();
