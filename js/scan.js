/* Route scannen: Kamera oder fertiges Video, daraus ein langes Bild. Das Rechnen steckt in schwenk.js.
   Das Video selbst wird nie gespeichert, nur einzelne Bilder daraus, bis das lange Bild fertig ist. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, symbol, knopf } = Boulder.bau, S = Boulder.schwenk;
  const EINZELBILD = 1280, SEITE = 2400, GROESSE = 700 * 1024, HOECHSTENS = 60, TAKT = 90, FLOTT = .7; // Takt: höchstens etwa elf Bilder je Sekunde, flott: ab so vielen Bildhöhen je Sekunde verwischt es
  const warte = ms => new Promise(ok => setTimeout(ok, ms));
  const flaeche = (width, height, mehr) => { const c = el('canvas', { width, height }); return { c, x: c.getContext('2d', mehr) }; };

  /* Nimmt Bild für Bild an und behält nur die, die für das Ergebnis nötig sind, als JPEG. So reicht der Speicher auch am Handy. */
  function sammler() {
    let s, klein, jetzt, vorher, B, H, b, h, bilder = [];
    const behalte = async f => {
      const mini = flaeche(Math.round(klein.c.width / 4), Math.round(klein.c.height / 4)); mini.x.drawImage(f.c, 0, 0, mini.c.width, mini.c.height);
      const blob = await new Promise(ok => f.c.toBlob(ok, 'image/jpeg', .92)); if (!blob) throw new Error('Der Speicher reicht nicht. Schließe andere Apps und versuche es noch einmal');
      bilder.push({ blob, mini: mini.c });
    };
    return {
      /* Dreht man das Handy mittendrin, passen die Bilder nicht mehr zusammen */
      passt: v => !s || (v.videoWidth === B && v.videoHeight === H),
      voll: () => bilder.length >= HOECHSTENS,
      async nimm(v) {
        if (!s) {
          B = v.videoWidth; H = v.videoHeight; const f = Math.min(1, EINZELBILD / Math.max(B, H)); b = Math.round(B * f); h = Math.round(H * f);
          const [kb, kh] = S.masse(b, h); s = S.starte(kb, kh); klein = flaeche(kb, kh, { willReadFrequently: true }); jetzt = flaeche(b, h); vorher = flaeche(b, h);
          for (const f of [klein, jetzt, vorher]) f.x.imageSmoothingQuality = 'high';
        }
        jetzt.x.drawImage(v, 0, 0, b, h); klein.x.drawImage(jetzt.c, 0, 0, klein.c.width, klein.c.height);
        const e = s.dazu(S.grau(klein.x.getImageData(0, 0, klein.c.width, klein.c.height).data));
        if (e.vonVorn) bilder = [];
        for (const m of e.merke) await behalte(m === 'dieses' ? jetzt : vorher);
        if (e.gut) [jetzt, vorher] = [vorher, jetzt];
        return e;
      },
      /* Das letzte passende Bild, damit man nach einem Abriss die Stelle wiederfindet */
      geist(c) { c.width = klein.c.width; c.height = klein.c.height; c.getContext('2d').drawImage(vorher.c, 0, 0, c.width, c.height); },
      /* Kleine Übersicht: was schon erfasst ist und wo die Kamera gerade hinzeigt */
      karte(c, lage) {
        const x = c.getContext('2d'), hb = klein.c.width / 2 / S.MASS, hh = klein.c.height / 2 / S.MASS, alle = [...s.lagen.map(l => l.starr), ...(lage ? [lage] : [])];
        const p = alle.flatMap(l => [[-hb, -hh], [hb, -hh], [hb, hh], [-hb, hh]].map(([u, v]) => S.wende(l, u, v))), xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), br = Math.max(...xs) - x0, ho = Math.max(...ys) - y0;
        const k = Math.min(192 / br, 320 / ho); c.width = Math.ceil(br * k); c.height = Math.ceil(ho * k);
        const stelle = l => x.setTransform(k * l[0], k * l[3], k * l[1], k * l[4], k * (l[2] - x0), k * (l[5] - y0));
        bilder.forEach((d, i) => { stelle(s.lagen[i].starr); x.drawImage(d.mini, -hb, -hh, 2 * hb, 2 * hh); });
        if (lage) { stelle(lage); x.strokeStyle = '#fff'; x.lineWidth = 3 / k; x.strokeRect(-hb, -hh, 2 * hb, 2 * hh); }
      },
      async baue(fortschritt) {
        for (const _ of s.ende()) await behalte(vorher);
        const plan = S.plane(s, b, SEITE), o = new ImageData(plan.breite, plan.hoehe), d = o.data;
        for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = 12; d[i + 2] = 13; d[i + 3] = 255; }
        for (const [i, { blob }] of bilder.entries()) {
          fortschritt(i / bilder.length); await warte(0);
          const bild = await Boulder.fotos.lade(blob); jetzt.x.drawImage(bild, 0, 0, b, h); bild.close?.();
          S.male(plan, i, d, jetzt.x.getImageData(0, 0, b, h).data, b, h);
        }
        const f = flaeche(plan.breite, plan.hoehe); f.x.putImageData(o, 0, 0);
        const foto = await Boulder.fotos.packe(f.c, SEITE, GROESSE, Math.min(1000, Math.max(400, 300 * Math.max(f.c.width, f.c.height) / Math.min(f.c.width, f.c.height))));
        f.c.width = 0; return foto;
      },
      /* iPhones geben den Speicher von Zeichenflächen sonst erst spät frei */
      leere() { bilder = []; for (const f of [klein, jetzt, vorher]) if (f) f.c.width = 0; }
    };
  }

  /* Wartet auf das nächste Kamerabild, aber nie ewig: Steht die Kamera, soll „Fertig“ trotzdem gehen */
  const naechstes = v => Promise.race([new Promise(ok => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(ok) : requestAnimationFrame(ok)), warte(400)]);

  async function lade(video, datei) {
    const kaputt = new Error('Dieses Video kann dein Gerät nicht lesen. Wähle es am iPhone aus oder stelle dort unter Einstellungen, Kamera, Formate auf „Maximale Kompatibilität“');
    const da = new Promise((ok, nein) => { video.onloadeddata = ok; video.onerror = () => nein(kaputt); setTimeout(nein, 20000, kaputt); });
    video.srcObject = null; video.src = URL.createObjectURL(datei); video.load();
    video.play().then(() => video.pause(), () => { /* geht nur manchmal, hilft dem iPhone beim Laden */ });
    await da; video.pause(); if (!video.videoWidth) throw kaputt;
    if (!isFinite(video.duration)) { await springe(video, 1e7); await warte(50); } // manche Videos nennen ihre Länge erst am Ende
    return isFinite(video.duration) ? video.duration : video.currentTime;
  }
  const springe = (video, t) => new Promise(ok => { const los = () => { clearTimeout(uhr); video.onseeked = null; ok(); }, uhr = setTimeout(los, 4000); video.onseeked = los; video.currentTime = t; });

  /* fertig(foto, ton): foto ist { id, gross, vorschau, griffe }, ton die gemessene Griffarbe oder null */
  function oeffne(app, fertig) {
    let art = 'start', strom = null, sam = null, seit = 0, wort = '';
    const video = el('video', { muted: true, playsInline: true, disablePictureInPicture: true }), karte = el('canvas', { className: 'karte', width: 1, height: 1, hidden: true, 'aria-hidden': 'true' }), geist = el('canvas', { className: 'geist', width: 1, height: 1, hidden: true, 'aria-hidden': 'true' });
    const text = el('p', { role: 'status' }), haupt = knopf('Aufnahme', () => { if (art === 'bereit') filme(); else if (art === 'laeuft') art = 'halt'; }, { className: 'btn p' });
    const datei = el('input', { className: 'vh', type: 'file', accept: 'video/*', id: 'scanvideo', onchange: () => { const d = datei.files[0]; datei.value = ''; if (d) lies(d); } }), wahl = el('label', { className: 'btn' }, 'Video wählen', datei);
    const d = el('dialog', { className: 'vollbild scan', 'aria-label': 'Route scannen' }, el('div', { className: 'sucher' }, video, geist, karte), el('button', { type: 'button', className: 'zu', 'aria-label': 'Schließen', onclick: () => d.close() }, symbol('kreuz')), el('div', { className: 'werkzeug' }, text, el('div', { className: 'reihe' }, wahl, haupt)));

    /* Hinweise während der Aufnahme bleiben kurz stehen, sonst flackern sie */
    function sage(t, gleich = true) { if (t === wort || (!gleich && performance.now() - seit < 900)) return; wort = t; seit = performance.now(); text.textContent = t; }
    function setze(neu, t) {
      art = neu; if (t) sage(t);
      haupt.hidden = !['bereit', 'laeuft'].includes(neu); haupt.textContent = neu === 'laeuft' ? 'Fertig' : 'Aufnahme';
      wahl.hidden = !['start', 'bereit', 'ohne'].includes(neu); wahl.classList.toggle('p', neu === 'ohne');
      if (neu !== 'laeuft' && neu !== 'liest') karte.hidden = true;
      if (neu !== 'laeuft') geist.hidden = true;
    }
    const offen = () => d.open, aus = () => { strom?.getTracks().forEach(t => t.stop()); strom = null; };

    async function kamera() {
      /* Am PC zeigt die Kamera auf dich statt auf die Wand */
      if (!matchMedia('(pointer: coarse)').matches) return setze('ohne', 'Wähle ein Video, in dem du die Route langsam abgefahren hast');
      setze('start', 'Erlaube der App die Kamera');
      try {
        /* resizeMode none: Sonst schneidet Chrome ein hochkantes Bild auf das gewünschte Format zu */
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, resizeMode: { ideal: 'none' } } });
        if (!offen() || art !== 'start') return s.getTracks().forEach(t => t.stop());
        strom = s; video.srcObject = s; await video.play(); setze('bereit', 'Richte das Handy auf den Start und tippe auf Aufnahme');
      } catch (f) { if (offen() && art === 'start') { aus(); setze('ohne', `${f.name === 'NotAllowedError' ? 'Die App darf die Kamera nicht benutzen.' : 'Die Kamera ist nicht erreichbar.'} Filme die Route mit der Kamera-App und wähle das Video hier aus`); } }
    }

    async function filme() {
      sam = sammler(); setze('laeuft', 'Fahre langsam die Route entlang'); let daneben = 0, zuvor = 0;
      try {
        while (art === 'laeuft' && offen()) {
          await naechstes(video); if (!video.videoWidth) continue;
          const t = performance.now(); if (!sam.passt(video) || sam.voll()) break;
          const e = await sam.nimm(video); if (!offen()) return;
          const jeSekunde = e.tempo / Math.max(.03, (t - zuvor) / 1000); zuvor = t;
          daneben = e.gut ? 0 : daneben + 1; if (daneben === 2) sam.geist(geist); geist.hidden = daneben < 2; karte.hidden = false; sam.karte(karte, e.lage);
          sage(daneben > 1 ? 'Abgerissen. Schwenke zurück, bis das blasse Bild auf die Wand passt' : jeSekunde > FLOTT ? 'Etwas langsamer, sonst wird das Bild unscharf' : 'Fahre langsam die Route entlang', daneben > 1);
          await warte(TAKT - (performance.now() - t));
        }
        if (offen()) await baue(daneben > 1 ? 'Der letzte Teil fehlt, dort ging es zu schnell. ' : sam.voll() ? 'Mehr passt nicht auf ein Bild. ' : '');
      } catch (f) { scheitere(f); }
    }

    /* Ein Video wird in Sprüngen gelesen. Passt ein Bild nicht mehr an, geht es in kleineren Schritten weiter. */
    async function lies(quelle) {
      aus(); setze('liest', 'Video wird geladen');
      try {
        const lang = await lade(video, quelle), WEIT = .25, ENG = .05; let t = 0, gut = 0, schritt = WEIT, risse = 0; sam = sammler();
        while (offen() && !sam.voll()) {
          await springe(video, Math.min(t, Math.max(0, lang - .02)));
          const e = await sam.nimm(video); if (!offen()) return;
          karte.hidden = false; sam.karte(karte, e.lage); sage(`Video wird gelesen, ${Math.min(100, Math.round(t / lang * 100))} %`);
          if (t >= lang) { if (!e.gut) risse++; break; }
          if (e.gut) { gut = t; schritt = Math.min(WEIT, schritt * 1.5); t = Math.min(lang, t + schritt); }
          else if (schritt > ENG && t > gut) { schritt /= 2; t = gut + schritt; }
          else { risse++; t = Math.min(lang, t + WEIT); }
        }
        if (offen()) await baue(risse > 2 ? 'Ein Teil fehlt, dort ging der Schwenk zu schnell. ' : sam.voll() ? 'Mehr passt nicht auf ein Bild. ' : '');
      } catch (f) { scheitere(f); }
    }

    async function baue(vorweg) {
      setze('baut', 'Bild wird zusammengesetzt'); video.pause(); aus();
      const foto = await sam.baue(teil => sage(`Bild wird zusammengesetzt, ${Math.round(teil * 100)} %`)); if (!offen()) return;
      foto.id = Boulder.speicher.neueId(); d.close();
      Boulder.griffbild.oeffne(app, foto, { ja: 'Weiter', hinweis: vorweg + 'Tippe einen Griff deiner Route an, die App sucht alle in dieser Farbe', verwerfen: 'Scan verwerfen?', uebernimm: (griffe, ton) => fertig({ ...foto, griffe, griffeNeu: griffe.length > 0 }, ton) });
    }
    function scheitere(f) { if (!offen()) return; aus(); sam?.leere(); setze('ohne', f.message || 'Das hat nicht geklappt. Versuche es noch einmal'); }

    d.onclose = () => { aus(); sam?.leere(); if (video.src) { URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); } video.srcObject = null; d.remove(); };
    document.body.append(d); d.showModal(); kamera();
  }

  Boulder.scan = { oeffne };
})();
