/* Alles, was die App weiß, liegt zuerst hier auf dem Gerät (IndexedDB).
   zeilen: Einträge aller Tabellen | offen: was noch zu Google muss | fotos | einstellungen */
window.Boulder = window.Boulder || {};
(() => {
  const fertig = anfrage => new Promise((ok, nein) => { anfrage.onsuccess = () => ok(anfrage.result); anfrage.onerror = () => nein(anfrage.error); });

  /* UUID Version 7: vorne der Zeitpunkt, dahinter Zufall. So lässt sich nach dem Anlegen sortieren. */
  function neueId() {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 15 | 112; b[8] = b[8] & 63 | 128;
    const h = Date.now().toString(16).padStart(12, '0') + [...b].slice(6).map(x => x.toString(16).padStart(2, '0')).join('');
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  }

  async function oeffnen(name = 'boulder') { // die Verwaltung hat ihren eigenen Speicher
    const anfrage = indexedDB.open(name, 1);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      db.createObjectStore('zeilen', { keyPath: ['tabelle', 'id'] }).createIndex('tabelle', 'tabelle');
      db.createObjectStore('offen', { keyPath: ['tabelle', 'id'] });
      db.createObjectStore('fotos', { keyPath: ['id', 'art'] });
      db.createObjectStore('einstellungen');
    };
    const db = await fertig(anfrage);
    db.onversionchange = () => db.close();

    /* Führt arbeit in einer Transaktion aus: entweder klappt alles oder nichts. */
    function in_(lager, modus, arbeit) {
      return new Promise((ok, nein) => {
        const t = db.transaction(lager, modus), l = Object.fromEntries(lager.map(n => [n, t.objectStore(n)]));
        let ergebnis;
        t.oncomplete = () => ok(ergebnis);
        t.onabort = () => nein(t.error || new Error('Speichern auf dem Gerät hat nicht geklappt'));
        Promise.resolve(arbeit(l)).then(e => ergebnis = e, f => { try { t.abort(); } catch { /* schon beendet */ } nein(f); });
      });
    }

    /* Neue Zeitangabe, die sicher nach der bisherigen liegt, auch wenn Uhren verschieden gehen */
    const jetzt = alt => new Date(Math.max(Date.now(), alt ? Date.parse(alt.geaendert_am) + 1 : 0)).toISOString();

    return {
      speichere: (tabelle, felder) => in_(['zeilen', 'offen'], 'readwrite', async l => {
        const id = felder.id || neueId(), alt = (await fertig(l.zeilen.get([tabelle, id])))?.zeile;
        const zeile = { geloescht: false, ...alt, ...felder, id, geaendert_am: jetzt(alt) };
        l.zeilen.put({ tabelle, id, zeile });
        l.offen.put({ tabelle, id });
        return zeile;
      }),
      loesche(tabelle, id) { return this.speichere(tabelle, { id, geloescht: true }); },
      alle: tabelle => in_(['zeilen'], 'readonly', async l => (await fertig(l.zeilen.index('tabelle').getAll(tabelle))).map(x => x.zeile).filter(z => !z.geloescht)),

      /* Wartende Einträge mit ihrem aktuellen Inhalt */
      offene: () => in_(['offen', 'zeilen'], 'readonly', async l => {
        const marken = await fertig(l.offen.getAll());
        return Promise.all(marken.map(async m => ({ ...m, zeile: (await fertig(l.zeilen.get([m.tabelle, m.id]))).zeile })));
      }),

      /* Antwort von Google einarbeiten. Was seit dem Senden erneut geändert wurde, bleibt offen. */
      uebernehme: ({ gesendet, zeilen, abgelehnt, stand, person, gemeinsam }) => in_(['zeilen', 'offen', 'einstellungen'], 'readwrite', async l => {
        const nein = new Map(abgelehnt.map(a => [a.tabelle + '|' + a.id, a.grund]));
        for (const g of gesendet) {
          const da = await fertig(l.zeilen.get([g.tabelle, g.id])), grund = nein.get(g.tabelle + '|' + g.id);
          if (da.zeile.geaendert_am !== g.zeile.geaendert_am) continue;
          if (grund) l.offen.put({ tabelle: g.tabelle, id: g.id, grund }); else l.offen.delete([g.tabelle, g.id]);
        }
        for (const { tabelle, zeile } of zeilen) {
          const da = await fertig(l.zeilen.get([tabelle, zeile.id]));
          if (da && da.zeile.geaendert_am > zeile.geaendert_am) continue;
          /* Felder, die ein älteres Google Script noch nicht kennt, bleiben auf dem Gerät erhalten */
          l.zeilen.put({ tabelle, id: zeile.id, zeile: { ...da?.zeile, ...zeile } });
          l.offen.delete([tabelle, zeile.id]);
        }
        l.einstellungen.put(stand, 'stand');
        if (person) l.einstellungen.put(person, 'ich');
        if (gemeinsam) l.einstellungen.put(gemeinsam, 'gemeinsam');
      }),

      /* Nimmt abgelehnte Änderungen dieser Tabelle zurück: Beim nächsten Abgleich kommt alles neu von Google und gewinnt */
      verwirfAbgelehnte: tabelle => in_(['zeilen', 'offen', 'einstellungen'], 'readwrite', async l => {
        const weg = (await fertig(l.offen.getAll())).filter(o => o.tabelle === tabelle && o.grund === 'rolle'); if (!weg.length) return;
        for (const { id } of weg) {
          const da = await fertig(l.zeilen.get([tabelle, id]));
          l.zeilen.put({ ...da, zeile: { ...da.zeile, geaendert_am: new Date(0).toISOString() } }); l.offen.delete([tabelle, id]);
        }
        l.einstellungen.put(0, 'stand');
      }),

      /* Für eine andere Google-Tabelle: alles noch einmal schicken */
      allesOffen: () => in_(['zeilen', 'offen', 'fotos', 'einstellungen'], 'readwrite', async l => {
        for (const z of await fertig(l.zeilen.getAll())) l.offen.put({ tabelle: z.tabelle, id: z.id });
        for (const f of await fertig(l.fotos.getAll())) l.fotos.put({ ...f, offen: true });
        l.einstellungen.put(0, 'stand');
      }),

      /* Für eine andere Person auf demselben Gerät */
      leere: () => in_(['zeilen', 'offen', 'fotos', 'einstellungen'], 'readwrite', l => { for (const n of ['zeilen', 'offen', 'fotos']) l[n].clear(); for (const k of ['stand', 'gemeinsam', 'ich', 'zettel', 'nochBis', 'erinnerungGeplant']) l.einstellungen.delete(k); }),

      legeFoto: (id, art, blob, offen) => in_(['fotos'], 'readwrite', l => { l.fotos.put({ id, art, blob, offen }); }),
      foto: (id, art) => in_(['fotos'], 'readonly', async l => (await fertig(l.fotos.get([id, art])))?.blob),
      offeneFotos: () => in_(['fotos'], 'readonly', async l => (await fertig(l.fotos.getAll())).filter(f => f.offen).sort((a, b) => (a.art < b.art) - (a.art > b.art))),
      fotoFertig: (id, art) => in_(['fotos'], 'readwrite', async l => { const f = await fertig(l.fotos.get([id, art])); if (f) l.fotos.put({ ...f, offen: false }); }),
      loescheFoto: id => in_(['fotos'], 'readwrite', l => { l.fotos.delete([id, 'gross']); l.fotos.delete([id, 'vorschau']); }),

      einstellung: (k, ...wert) => in_(['einstellungen'], wert.length ? 'readwrite' : 'readonly', async l => { if (wert.length) l.einstellungen.put(wert[0], k); else return fertig(l.einstellungen.get(k)); }),
      schliesse: () => db.close()
    };
  }

  Boulder.speicher = { oeffnen, neueId };
})();
