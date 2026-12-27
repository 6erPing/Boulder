/* Hält Gerät und Google auf demselben Stand.
   status().art: aus (nicht verbunden), laeuft, fertig, wartet (kein Netz), fehler */
window.Boulder = window.Boulder || {};
(() => {
  const PAKET = 100, SCRIPT_VERSION = 1, MIT_GRIFFEN = 2; // ab dieser Fassung speichert das Script auch Griffe
  const { rufe, Fehler } = Boulder.verbindung;

  const alsText = blob => new Promise((ok, nein) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => nein(l.error); l.readAsDataURL(blob); });
  const alsBlob = text => { const t = atob(text), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new Blob([b], { type: 'image/jpeg' }); };

  function starte(speicher, melde = () => {}) {
    let status = { art: 'aus', offen: 0 }, laeuft = null, nochmal = false;
    const setze = neu => { status = { ...status, text: '', ...neu }; melde(status); };
    const zaehle = async () => (await speicher.offene()).length + (await speicher.offeneFotos()).length;

    async function zeilen(zugang) {
      for (;;) {
        const paket = (await speicher.offene()).filter(o => !o.grund).slice(0, PAKET), seit = await speicher.einstellung('stand') || 0;
        const a = await rufe(zugang, 'abgleich', { seit, aenderungen: paket.map(({ tabelle, zeile }) => ({ tabelle, zeile })) });
        await speicher.uebernehme({ gesendet: paket, ...a });
        if (await griffeNachreichen(a.version || 1)) continue;
        setze({ art: 'laeuft', offen: await zaehle() });
        if (paket.length < PAKET) return;
      }
    }

    /* Griffe, die ein altes Script verworfen hat, gehen nach seiner Erneuerung noch einmal raus */
    async function griffeNachreichen(version) {
      const bisher = await speicher.einstellung('scriptFassung'); // leer: vor dem ersten Abgleich
      if (bisher === version) return false;
      const mit = version >= MIT_GRIFFEN && (bisher || 1) < MIT_GRIFFEN ? (await speicher.alle('Bilder')).filter(b => b.griffe?.length) : [];
      for (const b of mit) await speicher.speichere('Bilder', { id: b.id });
      await speicher.einstellung('scriptFassung', version);
      return mit.length > 0;
    }
    /* Bleiben Griffe vorerst nur auf diesem Gerät? */
    const griffeNurHier = async () => !!await speicher.einstellung('zugang') && (await speicher.einstellung('scriptFassung') || MIT_GRIFFEN) < MIT_GRIFFEN;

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

    async function einLauf() {
      const zugang = await speicher.einstellung('zugang');
      if (!zugang) return setze({ art: 'aus', offen: await zaehle() });
      setze({ art: 'laeuft', offen: await zaehle() });
      try {
        await zeilen(zugang);
        await fotos(zugang);
        const zuletzt = Date.now(), abgelehnt = (await speicher.offene()).filter(o => o.grund).length;
        await speicher.einstellung('zuletzt', zuletzt);
        setze({ art: abgelehnt ? 'fehler' : 'fertig', offen: await zaehle(), zuletzt, text: abgelehnt ? 'Google hat Einträge nicht angenommen, zum Beispiel weil ein Text zu lang ist' : '' });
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
      await laeuft;
      const bisher = await speicher.einstellung('kennung');
      if (bisher && bisher !== a.kennung) await speicher.allesOffen();
      await speicher.einstellung('kennung', a.kennung);
      await speicher.einstellung('zugang', zugang);
      /* Legt den Code fürs Handy in die Tabelle. Klappt das nicht, geht Verbinden trotzdem. */
      await rufe(zugang, 'verbindung', { adresse }).catch(() => {});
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

    return { lauf, verbinde, foto, griffeNurHier, status: () => status };
  }

  Boulder.abgleich = { starte };
})();
