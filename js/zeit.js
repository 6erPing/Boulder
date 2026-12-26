/* Datum, Uhrzeit und Dauer. Ein Zeitpunkt ist ein ISO-Text oder nur ein Datum (2026-12-24), wenn die Uhrzeit fehlt.
   Angezeigt wird immer nach der Uhr des Geräts. */
window.Boulder = window.Boulder || {};
(() => {
  const MINUTE = 60000, STUNDE = 60 * MINUTE, WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const MONAT = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const zwei = n => String(n).padStart(2, '0'), mitUhr = t => t.length > 10;

  const heute = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  const ms = t => !t ? 0 : new Date(mitUhr(t) ? t : t + 'T00:00').getTime();
  const datum = t => !t ? '' : mitUhr(t) ? heute(new Date(t)) : t;
  /* 2026-12-21 → 21.12.2026 */
  const tag = t => { if (!t) return ''; const [j, m, d] = datum(t).split('-'); return `${+d}.${+m}.${j}`; };
  const wochentag = t => WOCHENTAG[new Date(ms(t)).getDay()];
  const monat = t => { const [j, m] = datum(t).split('-'); return `${MONAT[m - 1]} ${j}`; };
  /* Do 24.12., in anderen Jahren mit Jahreszahl */
  const kurz = (t, jahr = new Date().getFullYear()) => { const [j, m, d] = datum(t).split('-'); return `${wochentag(t)} ${+d}.${+m}.${+j === jahr ? '' : j}`; };
  const uhr = t => { if (!t || !mitUhr(t)) return ''; const d = new Date(t); return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`; };
  const spanne = s => uhr(s.ende) ? `${uhr(s.start)} bis ${uhr(s.ende)}` : uhr(s.start) && 'ab ' + uhr(s.start);

  const minuten = (von, bis) => Math.max(0, Math.floor((bis - von) / MINUTE));
  const dauer = m => m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`;

  /* Aus den Feldern Datum, Von und Bis. „Bis“ vor „Von“ liegt am nächsten Tag. */
  function baue(tag, von, bis) {
    if (!/^\d{4}-\d\d-\d\d$/.test(tag)) return { fehler: 'Gib ein Datum ein' };
    if (!von) return bis ? { fehler: 'Gib auch „Von“ ein' } : { start: tag, ende: null };
    const a = new Date(`${tag}T${von}`), e = bis ? new Date(`${tag}T${bis}`) : null;
    if (e && e < a) e.setDate(e.getDate() + 1);
    if (e && e - a > 12 * STUNDE) return { fehler: `Das wären ${dauer(minuten(a, e))} Prüfe „Von“ und „Bis“` };
    return { start: a.toISOString(), ende: e && e.toISOString() };
  }

  Boulder.zeit = { STUNDE, heute, ms, datum, tag, wochentag, monat, kurz, uhr, spanne, minuten, dauer, baue };
})();
