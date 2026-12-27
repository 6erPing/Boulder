/* Verkleinert Fotos auf dem Gerät, damit der Upload schnell geht und Drive nicht vollläuft. */
window.Boulder = window.Boulder || {};
(() => {
  const ZIEL = 350 * 1024;

  async function lade(datei) {
    try { return await createImageBitmap(datei); } catch { /* manche Formate kann nur das img-Element */ }
    const url = URL.createObjectURL(datei), bild = new Image();
    try { bild.src = url; await bild.decode(); return bild; }
    catch { throw new Error('Dieses Bild kann dein Gerät nicht lesen. Speichere es als JPEG oder PNG'); }
    finally { URL.revokeObjectURL(url); }
  }

  function male(bild, seite) {
    const b = bild.naturalWidth || bild.width, h = bild.naturalHeight || bild.height, f = Math.min(1, seite / Math.max(b, h));
    const flaeche = document.createElement('canvas');
    flaeche.width = Math.max(1, Math.round(b * f)); flaeche.height = Math.max(1, Math.round(h * f));
    const x = flaeche.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff'; x.fillRect(0, 0, flaeche.width, flaeche.height);
    x.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
    return flaeche;
  }

  const alsJpeg = (flaeche, guete) => new Promise((ok, nein) => flaeche.toBlob(b => b ? ok(b) : nein(new Error('Das Bild konnte nicht verkleinert werden')), 'image/jpeg', guete));

  async function verkleinere(datei) {
    const bild = await lade(datei), flaeche = male(bild, 1600);
    let gross;
    for (const guete of [.82, .72, .62, .5]) { gross = await alsJpeg(flaeche, guete); if (gross.size <= ZIEL) break; }
    const vorschau = await alsJpeg(male(bild, 400), .78);
    bild.close?.();
    return { gross, vorschau };
  }

  Boulder.fotos = { verkleinere, lade, male };
})();
