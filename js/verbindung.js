/* Spricht mit dem Google Script. */
window.Boulder = window.Boulder || {};
(() => {
  const TEXTE = {
    netz: 'Keine Antwort von Google. Prüfe dein Internet und ob beim Bereitstellen der Zugriff auf „Jeder“ steht',
    antwort: 'Google hat etwas Unerwartetes geantwortet. Meist hilft es, das Script noch einmal bereitzustellen',
    schluessel: 'Der Schlüssel passt nicht zum Script',
    beschaeftigt: 'Google ist gerade beschäftigt, die App versucht es gleich noch einmal',
    format: 'Das Script versteht die App nicht. Wahrscheinlich ist im Script eine alte Fassung',
    berechtigung: 'Dem Google Script fehlt eine Erlaubnis. Führe dort im Editor einmal „einrichten“ aus und bestätige alle Berechtigungen',
    rolle: 'Mit diesem Code darf die App das nicht',
    foto_fehlt: 'Das Foto ist noch nicht bei Google angekommen',
    intern: 'Im Google Script ist etwas schiefgegangen'
  };

  class Fehler extends Error {
    constructor(art, zusatz) { super((TEXTE[art] || zusatz) + (TEXTE[art] && zusatz ? ': ' + zusatz : '')); this.art = art; }
  }

  /* Versteht den Verbindungscode aus dem Blatt „Einrichtung“ oder Adresse und Schlüssel einzeln */
  function lese(text, schluessel = '') {
    let adresse = text.trim(); schluessel = schluessel.trim();
    if (adresse.startsWith('BOULDER1')) {
      [, adresse, schluessel] = adresse.split('|');
      if (!adresse || !schluessel) throw new Fehler('eingabe', 'Der Verbindungscode ist unvollständig. Kopiere die ganze Zelle');
    }
    if (/\/dev$/.test(adresse)) throw new Fehler('eingabe', 'Diese Adresse endet auf /dev und geht nur im Browser. Nimm die Web-App-Adresse, die auf /exec endet');
    if (!/^(https:\/\/script\.google\.com|http:\/\/127\.0\.0\.1:\d+)\/[\w\-/.]+\/exec$/.test(adresse)) throw new Fehler('eingabe', 'Das ist keine Web-App-Adresse. Sie beginnt mit https://script.google.com und endet auf /exec');
    if (!schluessel) throw new Fehler('eingabe', 'Es fehlt noch der Schlüssel aus dem Blatt „Einrichtung“');
    return { adresse, schluessel };
  }

  async function rufe({ adresse, schluessel }, aktion, daten = {}) {
    let text;
    try {
      /* Reiner Text als Inhalt: Bei JSON würde der Browser vorher anfragen, und das kann Google Script nicht.
         Ohne Anmeldedaten, damit mehrere Google-Konten im Browser nicht stören. */
      const a = await fetch(adresse, { method: 'POST', body: JSON.stringify({ ...daten, schluessel, aktion }), credentials: 'omit', signal: AbortSignal.timeout(90000) });
      text = await a.text();
    } catch { throw new Fehler('netz'); }
    let antwort;
    try { antwort = JSON.parse(text); } catch { throw new Fehler('antwort'); }
    if (!antwort.ok) throw new Fehler(TEXTE[antwort.fehler] ? antwort.fehler : 'antwort', antwort.text);
    return antwort;
  }

  Boulder.verbindung = { lese, rufe, Fehler };
})();
