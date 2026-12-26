/* Setzt Fotos in img-Elemente: erst die kleine Vorschau, dann bei Bedarf das große Bild.
   Ein Foto ist { id } oder, solange es nur ausgewählt ist, { id, gross, vorschau } mit den Bilddaten. */
window.Boulder = window.Boulder || {};
(() => {
  const GLEICHZEITIG = 4;

  function starte(lade) {
    const urls = new Map(), laufend = new Map(), schlange = [];
    let aktiv = 0;

    function weiter() {
      while (aktiv < GLEICHZEITIG && schlange.length) {
        const { k, id, art, ok } = schlange.shift(); aktiv++;
        lade(id, art).then(b => { if (b) urls.set(k, URL.createObjectURL(b)); }, () => { /* kein Netz oder noch nicht hochgeladen */ })
          .then(() => { aktiv--; laufend.delete(k); ok(urls.get(k) || null); weiter(); });
      }
    }
    function hole(id, art) {
      const k = id + art;
      if (!laufend.has(k)) laufend.set(k, new Promise(ok => { schlange[art === 'gross' ? 'unshift' : 'push']({ k, id, art, ok }); weiter(); }));
      return laufend.get(k);
    }

    async function setze(img, foto, art = 'vorschau') {
      img.foto = foto; img.art = art; delete img.dataset.fehlt;
      for (const a of art === 'gross' ? ['vorschau', 'gross'] : ['vorschau']) {
        const k = foto.id + a;
        if (foto[a] && !urls.has(k)) urls.set(k, URL.createObjectURL(foto[a]));
        if (a === 'vorschau' && urls.has(foto.id + 'gross') && art === 'gross') continue;
        const url = urls.get(k) || await hole(foto.id, a);
        if (url) img.src = url; else img.dataset.fehlt = a;
      }
    }

    return {
      setze,
      /* Nach einem Abgleich noch einmal versuchen, was vorher nicht da war */
      nachladen() { document.querySelectorAll('img[data-fehlt]').forEach(i => setze(i, i.foto, i.art)); }
    };
  }

  Boulder.bilder = { starte };
})();
