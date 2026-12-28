/* Sicherung: alle Einträge dieses Geräts als eine Datei. Der Schlüssel zu Google und die Fotos sind nicht darin, die Fotos liegen in Drive. */
window.Boulder = window.Boulder || {};
(() => {
  const { el, knopf, melde, heute } = Boulder.bau, Z = Boulder.zeit;

  async function erstelle(speicher, tabellen, jetzt = new Date()) {
    const inhalt = {}; for (const t of tabellen) inhalt[t] = await speicher.alle(t);
    inhalt.Personen = (await speicher.einstellung('gemeinsam'))?.leute || []; // nur Namen, die Codes bleiben bei Google
    return { name: `boulder-sicherung-${heute(jetzt)}.json`, text: JSON.stringify({ app: 'Boulder-App', format: 1, erstellt: jetzt.toISOString(), tabellen: inhalt }, null, 1), routen: inhalt.Routen.length, sessions: inhalt.Sessions.length };
  }

  /* Als Symbol auf dem iPhone geöffnet kann die App nichts herunterladen, dort geht es über „Teilen“ und „In Dateien sichern“. Ergibt false bei Abbruch. */
  async function gibAus({ name, text }) {
    const datei = new File([text], name, { type: 'application/json' });
    if (navigator.standalone && navigator.canShare?.({ files: [datei] })) {
      try { await navigator.share({ files: [datei] }); return true; } catch (f) { if (f.name === 'AbortError') return false; throw f; }
    }
    const url = URL.createObjectURL(datei), a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  function abschnitt(app) {
    const zuletzt = el('p', { className: 'mut', id: 'gesichert', hidden: true }), zeige = t => { zuletzt.hidden = !t; if (t) zuletzt.textContent = `Zuletzt am ${Z.tag(t)} um ${Z.uhr(t)}`; };
    app.speicher.einstellung('gesichert').then(zeige);
    return el('section', { className: 'box', id: 'abschnitt-sicherung' }, el('h2', { className: 'h3' }, 'Sicherung'), el('p', { className: 'sec' }, 'Alle Einträge als eine Datei, ohne Fotos. Die Fotos liegen in Google Drive im Ordner „Boulder-App Fotos“'), zuletzt,
      el('div', { className: 'reihe' }, knopf('Sicherung herunterladen', async () => {
        try {
          const s = await erstelle(app.speicher, app.tabellen); if (!await gibAus(s)) return;
          const jetzt = new Date().toISOString(); await app.speicher.einstellung('gesichert', jetzt); zeige(jetzt);
          melde(`Gesichert: ${s.routen === 1 ? '1 Route' : s.routen + ' Routen'}, ${s.sessions === 1 ? '1 Session' : s.sessions + ' Sessions'}`);
        } catch (f) { melde(`Sicherung hat nicht geklappt: ${f.message}`); }
      }, { id: 'sichern' })));
  }

  Boulder.sicherung = { erstelle, abschnitt };
})();
