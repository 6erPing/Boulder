/* Hält Gerät und Google auf demselben Stand.
   status().art: aus (nicht verbunden), laeuft, fertig, wartet (kein Netz), fehler */
window.Boulder = window.Boulder || {};
(() => {
  const PAKET = 100, SCRIPT_VERSION = 1, MIT_GRIFFEN = 2, MIT_WERTUNGEN = 3, MIT_FREUNDEN = 4; // ab diesen Fassungen kennt das Script Griffe, einzelne Wertungen, Freunde und Flash
  const { rufe, Fehler } = Boulder.verbindung;

  const alsText = blob => new Promise((ok, nein) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => nein(l.error); l.readAsDataURL(blob); });
  const alsBlob = text => { const t = atob(text), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new Blob([b], { type: 'image/jpeg' }); };

  /* art: verwaltung oder boulder, also welche der beiden Apps das ist */
  function starte(speicher, melde = () => {}, art = '') {
    let status = { art: 'aus', offen: 0 }, laeuft = null, nochmal = false, rolle = '';
    const setze = neu => { status = { ...status, text: '', ...neu }; melde(status); };
    const zaehle = async () => (await speicher.offene()).length + (await speicher.offeneFotos()).length;

    async function zeilen(zugang) {
      for (;;) {
        /* Was ein altes Script noch nicht kennt, wartet auf dem Gerät */
        const fassung = await speicher.einstellung('scriptFassung') || 1;
        const paket = (await speicher.offene()).filter(o => !o.grund && (fassung >= MIT_WERTUNGEN || o.tabelle !== 'Wertungen')).slice(0, PAKET), seit = await speicher.einstellung('stand') || 0;
        const a = await rufe(zugang, 'abgleich', { seit, gemeinsam: (await speicher.einstellung('gemeinsam'))?.marke || '', aenderungen: paket.map(({ tabelle, zeile }) => ({ tabelle, zeile })) });
        await speicher.uebernehme({ gesendet: paket, ...a }); rolle = a.rolle || ''; if (a.standard) { Boulder.darstellung?.setzeStandard(a.standard.farbe); if (a.standard.griffe) Boulder.griffbild?.setzeStandard(a.standard.griffe); }
        if (await neueFassung(a.version || 1)) continue;
        setze({ art: 'laeuft', offen: await zaehle() });
        if (paket.length < PAKET) return;
      }
    }

    /* Griffe, die ein altes Script verworfen hat (nur die Verwaltung darf Fotos ändern), und wartende Wertungen gehen nach seiner Erneuerung raus. Ergibt true, wenn es etwas nachzureichen gibt. */
    async function neueFassung(version) {
      const bisher = await speicher.einstellung('scriptFassung'); // leer: vor dem ersten Abgleich
      if (bisher === version) return false;
      const mit = art !== 'boulder' && version >= MIT_GRIFFEN && (bisher || 1) < MIT_GRIFFEN ? (await speicher.alle('Bilder')).filter(b => b.griffe?.length) : [];
      for (const b of mit) await speicher.speichere('Bilder', { id: b.id });
      const ohneFlash = version >= MIT_FREUNDEN && bisher && bisher < MIT_FREUNDEN ? (await speicher.alle('Begehungen')).filter(g => typeof g.flash === 'boolean') : [];
      for (const g of ohneFlash) await speicher.speichere('Begehungen', { id: g.id });
      await speicher.einstellung('scriptFassung', version);
      return mit.length > 0 || ohneFlash.length > 0 || (version >= MIT_WERTUNGEN && (await speicher.offene()).some(o => o.tabelle === 'Wertungen'));
    }
    /* Kennt das Script diese Fassung noch nicht? Dann bleibt zum Beispiel ein Griff vorerst nur auf diesem Gerät. */
    const nurHier = async noetig => !!await speicher.einstellung('zugang') && (await speicher.einstellung('scriptFassung') || noetig) < noetig;
    const griffeNurHier = () => nurHier(MIT_GRIFFEN), wertungenNurHier = () => nurHier(MIT_WERTUNGEN), freundeFehlen = () => nurHier(MIT_FREUNDEN);

    async function fotos(zugang) {
      /* Erst die Fotos lesen, dann die Einträge: Der Eintrag wird immer vor seinem Foto gespeichert,
         so gilt ein gerade hinzugefügtes Foto nie als verwaist. */
      const offen = await speicher.offeneFotos(), da = new Set((await speicher.alle('Bilder')).map(b => b.id));
      for (const f of offen) {
        if (!da.has(f.id)) { await speicher.loescheFoto(f.id); continue; }
        const beginn = Date.now();
        await rufe(zugang, 'foto_hoch', { id: f.id, art: f.art, daten: await alsText(f.blob) });
        await speicher.fotoFertig(f.id, f.art);
        setze({ art: 'laeuft', offen: await zaehle(), ...(f.art === 'gross' && { foto: { ms: Date.now() - beginn, groesse: f.blob.size } }) });
      }
    }

    /* Boulder braucht den Schlüssel der Verwaltung nicht. Ist alles gesendet, nimmt sie den eigenen, der Routen nur lesen darf. */
    async function tauscheSchluessel(zugang) {
      if (art !== 'boulder' || rolle !== 'verwaltung' || await zaehle()) return;
      const { schluessel } = await rufe(zugang, 'zugang'); await speicher.einstellung('zugang', { ...zugang, schluessel });
    }

    async function einLauf() {
      const zugang = await speicher.einstellung('zugang');
      if (!zugang) return setze({ art: 'aus', offen: await zaehle() });
      setze({ art: 'laeuft', offen: await zaehle() });
      try {
        if (art === 'boulder') await speicher.verwirfAbgelehnte('Bilder'); // bis zum 28.12.2026 schickten neue Geräte Fotos zurück, die sie nicht ändern dürfen
        await zeilen(zugang);
        await fotos(zugang);
        await tauscheSchluessel(zugang).catch(() => {});
        const zuletzt = Date.now(), abgelehnt = (await speicher.offene()).filter(o => o.grund);
        await speicher.einstellung('zuletzt', zuletzt);
        setze({ art: abgelehnt.length ? 'fehler' : 'fertig', offen: await zaehle(), zuletzt, text: !abgelehnt.length ? '' : abgelehnt.some(o => o.grund === 'rolle') ? 'Google hat Einträge nicht angenommen, weil sie sich nur in der Verwaltung ändern lassen' : 'Google hat Einträge nicht angenommen, zum Beispiel weil ein Text zu lang ist' });
      } catch (f) {
        setze({ art: f.art === 'netz' || f.art === 'beschaeftigt' ? 'wartet' : 'fehler', grund: f.art, offen: await zaehle(), text: f.message });
      }
    }

    /* Läuft schon einer, wird danach noch einmal abgeglichen statt gleichzeitig */
    function lauf() {
      if (laeuft) { nochmal = true; return laeuft; }
      laeuft = (async () => { do { nochmal = false; await einLauf(); } while (nochmal && status.art !== 'wartet' && status.art !== 'aus'); })().finally(() => { laeuft = null; });
      return laeuft;
    }

    async function verbinde(adresse, schluessel) {
      const zugang = { adresse, schluessel }, a = await rufe(zugang, 'ping');
      if (a.version < SCRIPT_VERSION) throw new Fehler('format');
      if (art === 'verwaltung' && a.rolle === 'boulder') throw new Fehler('eingabe', 'Das ist ein Code für Boulder. Nimm aus dem Blatt „Einrichtung“ den Code für die Verwaltung');
      await laeuft;
      const bisher = await speicher.einstellung('kennung'), vorher = await speicher.einstellung('ich') || (bisher ? Boulder.routen.ICH : '');
      /* Eine andere Person fängt auf diesem Gerät frisch an, sonst landen fremde Einträge bei ihr */
      if (a.person && vorher && vorher !== a.person) {
        if ((await speicher.offene()).some(o => !o.grund) || (await speicher.offeneFotos()).length) throw new Fehler('eingabe', 'Auf diesem Gerät warten noch Einträge einer anderen Person. Verbinde erst wieder mit deren Code');
        await speicher.leere();
      }
      if (bisher && bisher !== a.kennung) await speicher.allesOffen();
      await speicher.einstellung('kennung', a.kennung);
      await speicher.einstellung('zugang', zugang);
      /* Legt die Codes für beide Apps in die Tabelle. Klappt das nicht, geht Verbinden trotzdem. */
      if (a.rolle !== 'boulder') await rufe(zugang, 'verbindung', { adresse }).catch(() => {});
    }

    async function foto(id, art) {
      const da = await speicher.foto(id, art);
      if (da) return da;
      const zugang = await speicher.einstellung('zugang');
      if (!zugang) return null;
      const blob = alsBlob((await rufe(zugang, 'foto_laden', { id, art })).daten);
      await speicher.legeFoto(id, art, blob, false);
      return blob;
    }

    return { lauf, verbinde, foto, griffeNurHier, wertungenNurHier, freundeFehlen, status: () => status };
  }

  Boulder.abgleich = { starte };
})();
