/* Setzt aus einem Kameraschwenk ein langes Bild zusammen. Rechnet nur mit Zahlen, die Einzelbilder verwaltet scan.js.
   Jedes neue Bild wird mit dem letzten gemerkten verglichen. Erst wenn es sich deutlich verschoben hat, wird es selbst gemerkt.
   Lagen sind 3x3-Matrizen (Zeile für Zeile), Maß ist 1/200 der kleinen Graubilder ab ihrer Mitte. */
window.Boulder = window.Boulder || {};
(() => {
  const SCHMAL = 270, MASS = 200, GROB = 8, R = 6;

  /* ---------- Rechnen mit Lagen ---------- */

  const mal = (a, b) => { const o = Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]; return o.map(v => v / o[8]); };
  const wende = (h, x, y) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  function kehre([a, b, c, d, e, f, g, h, i]) { const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / D); }
  const EINS = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  function loese(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-9) return null;
      for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
    }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k]; b[i] /= A[i][i]; }
    return b;
  }
  /* Beste Lage zu Punktpaaren [u, v, x, y]: (x, y) im neuen Bild liegt im alten bei (u, v). frei: mit Perspektive, sonst nur Drehen, Größe, Schieben */
  function passe(l, frei) {
    const n = frei ? 8 : 4, A = Array.from({ length: n }, () => Array(n).fill(0)), b = Array(n).fill(0);
    const zu = (z, r) => { for (let i = 0; i < n; i++) if (z[i]) { b[i] += z[i] * r; for (let j = 0; j < n; j++) A[i][j] += z[i] * z[j]; } };
    for (const [u, v, x, y] of l) if (frei) { zu([x, y, 1, 0, 0, 0, -u * x, -u * y], u); zu([0, 0, 0, x, y, 1, -v * x, -v * y], v); } else { zu([x, -y, 1, 0], u); zu([y, x, 0, 1], v); }
    const s = loese(A, b); return s && (frei ? [...s, 1] : [s[0], -s[1], s[2], s[1], s[0], s[3], 0, 0, 1]);
  }

  /* ---------- Graubilder ---------- */

  /* Größe der Graubilder: kurze Seite 270 */
  const masse = (b, h) => { const f = SCHMAL / Math.min(b, h); return [Math.round(b * f), Math.round(h * f)]; };
  function grau(rgba) { const g = new Float32Array(rgba.length / 4); for (let i = 0; i < g.length; i++) g[i] = (rgba[i * 4] + 2 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 4; return g; }

  function starte(W, H) {
    const kw = W / GROB | 0, kh = H / GROB | 0, norm = (x, y) => [(x - W / 2) / MASS, (y - H / 2) / MASS], pixel = (x, y) => [x * MASS + W / 2, y * MASS + H / 2];
    let samen = 5; const zufall = n => (samen = samen * 16807 % 2147483647) / 2147483647 * n | 0;

    const klein = b => b.klein ||= (() => { const k = new Float32Array(kw * kh); for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) { let s = 0; for (let v = 0; v < GROB; v += 2) for (let u = 0; u < GROB; u += 2) s += b.g[(y * GROB + v) * W + x * GROB + u]; k[y * kw + x] = s; } return k; })();
    /* Auffällige Stellen, gleichmäßig verteilt */
    const ecken = b => b.ecken ||= (() => {
      const l = [], Z = 15, g = b.g;
      for (let gy = 8; gy < H - 8 - Z; gy += Z) for (let gx = 8; gx < W - 8 - Z; gx += Z) {
        let best = 150, p = null;
        for (let y = gy; y < gy + Z; y++) for (let x = gx; x < gx + Z; x++) {
          let a = 0, c = 0, d = 0; for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) { const i = (y + v) * W + x + u, X = g[i + 1] - g[i - 1], Y = g[i + W] - g[i - W]; a += X * X; c += Y * Y; d += X * Y; }
          const m = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + d * d); if (m > best) { best = m; p = [x, y]; }
        }
        if (p) l.push(p);
      }
      return l;
    })();

    function gleich(a, ax, ay, b, bx, by) {
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
      for (let v = -R; v <= R; v += 2) for (let u = -R; u <= R; u += 2) { const p = a[(ay + v) * W + ax + u], q = b[(by + v) * W + bx + u]; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q; n++; }
      return (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-3);
    }
    /* Sucht jede Ecke von a in b, rund um die erwartete Stelle */
    function paare(a, b, liste, wo, weit) {
      const l = [], drin = (x, y) => x >= R && y >= R && x < W - R && y < H - R;
      for (const [x, y] of liste) {
        const [ex, ey] = wo(x, y).map(Math.round); let best = .8, p = null; if (!drin(ex, ey)) continue;
        for (let dy = -weit; dy <= weit; dy++) for (let dx = -weit; dx <= weit; dx++) { if ((dx + dy) & 1 || !drin(ex + dx, ey + dy)) continue; const s = gleich(a.g, x, y, b.g, ex + dx, ey + dy); if (s > best) { best = s; p = [ex + dx, ey + dy]; } }
        if (!p) continue;
        const [px, py] = p; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (drin(px + dx, py + dy)) { const s = gleich(a.g, x, y, b.g, px + dx, py + dy); if (s > best) { best = s; p = [px + dx, py + dy]; } }
        l.push([...norm(x, y), ...norm(...p)]);
      }
      return l;
    }
    /* Findet die Lage, der die meisten Paare zustimmen */
    function einig(l, frei, tol, runden) {
      const k = frei ? 4 : 2, passt = h => l.filter(([u, v, x, y]) => { const [a, b] = wende(h, x, y); return Math.hypot(a - u, b - v) * MASS < tol; }); let best = []; if (l.length < k + 2) return null;
      for (let r = 0; r < runden; r++) { const s = new Set(); while (s.size < k) s.add(zufall(l.length)); const h = passe([...s].map(i => l[i]), frei); if (!h) continue; const e = passt(h); if (e.length > best.length) best = e; }
      return best.length < k + 2 ? null : { l: best, h: passe(best, frei) };
    }
    /* Grobe Verschiebung über das ganze Bild, auch nach einem Sprung */
    function sprung(a, b) {
      const p = klein(a), q = klein(b), mx = kw * .6 | 0, my = kh * .6 | 0; let best = -1, wo = [0, 0];
      for (let dy = -my; dy <= my; dy++) for (let dx = -mx; dx <= mx; dx++) {
        let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
        for (let y = Math.max(0, -dy); y < Math.min(kh, kh - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(kw, kw - dx); x++) { const u = p[y * kw + x], v = q[(y + dy) * kw + x + dx]; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; n++; }
        const s = (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-3) * Math.min(1, .8 + n / (kw * kh) * .4); if (s > best) { best = s; wo = [dx * GROB, dy * GROB]; }
      }
      return wo;
    }

    /* Lage von b zu a oder null. Erst mit wenigen Ecken ungefähr, dann mit allen genau. */
    function vergleiche(a, b, erwartet) {
      const alle = ecken(a); if (alle.length < 20) return null; // glatte Fläche oder verwackelt
      const wenige = alle.filter((_, i) => i % Math.ceil(alle.length / 90) === 0);
      for (const v of [() => erwartet, () => sprung(a, b)]) {
        const [vx, vy] = v(), l = paare(a, b, wenige, (x, y) => [x + vx, y + vy], 14), grob = einig(l, false, 5, 120);
        if (!grob?.h || grob.l.length < 8 || grob.l.length < l.length * .3) continue;
        const hin = kehre(grob.h), fein = paare(a, b, alle, (x, y) => pixel(...wende(hin, ...norm(x, y))), 4), e = einig(fein, true, 2, 200);
        if (!e?.h || e.l.length < 14 || e.l.length < fein.length * .3) continue;
        let ha = 0, hb = 0; for (const [u, v, x, y] of e.l) { const [p, q] = pixel(u, v), [r, s] = pixel(x, y); ha += a.g[Math.round(q) * W + Math.round(p)]; hb += b.g[Math.round(s) * W + Math.round(r)]; }
        const m = wende(kehre(e.h), 0, 0); // wohin die Mitte des alten Bildes gewandert ist
        return { frei: e.h, starr: passe(e.l, false), hell: ha / hb, weg: [m[0] * MASS, m[1] * MASS] };
      }
      return null;
    }

    /* Wie viele feine Kanten ein Bild hat. Verwackelte haben deutlich weniger. */
    const schaerfe = b => b.schaerfe ||= (() => { let s = 0; for (let y = 4; y < H - 4; y += 3) for (let x = 4; x < W - 4; x += 3) { const i = y * W + x; s += Math.abs(b.g[i + 1] - b.g[i - 1]) + Math.abs(b.g[i + W] - b.g[i - W]); } return s; })();
    /* Ragt das Bild an einer Seite deutlich über alles Gemerkte hinaus? */
    function neuland(b) {
      const kasten = l => { const p = ecken4(W, H).map(q => wende(l.starr, ...q)), x = p.map(q => q[0]), y = p.map(q => q[1]); return [-Math.min(...x), Math.max(...x), -Math.min(...y), Math.max(...y)]; };
      const bisher = lagen.map(kasten), rand = Math.min(W, H) / MASS * .05; return kasten(b.lage).some((v, i) => bisher.every(k => v > k[i] + rand));
    }

    const lagen = []; let bezug = null, letztes = null, weg = [0, 0];
    const lege = b => { lagen.push(b.lage); b.fest = true; bezug = b; weg = [0, 0]; };
    /* Nimmt ein Graubild an. gut: Es schließt an. merke: 'letztes' oder 'dieses' Bild gehört ab jetzt zum Ergebnis, in dieser Reihenfolge.
       tempo: Verschiebung zum vorigen guten Bild als Anteil des Bildes, lage: wo das Bild liegt, vonVorn: Alles bisher Gemerkte gilt nicht mehr */
    function dazu(g) {
      const b = { g }, merke = [], fange = vonVorn => { lagen.length = 0; b.lage = { frei: EINS, starr: EINS, hell: 1 }; lege(b); letztes = b; return { gut: true, merke: ['dieses'], tempo: 0, lage: EINS, vonVorn }; };
      if (!bezug) return fange(false);
      const alt = weg; let v = vergleiche(bezug, b, weg);
      if (!v && !letztes.fest) { const neu = vergleiche(letztes, b, [0, 0]); if (neu) { lege(letztes); merke.push('letztes'); v = neu; } }
      /* War schon das erste Bild verwackelt, wird neu angefangen */
      if (!v && lagen.length === 1 && letztes === bezug) return fange(true);
      if (!v) return { gut: false, merke, tempo: 1, lage: null };
      const o = bezug.lage; b.lage = { frei: mal(o.frei, v.frei), starr: mal(o.starr, v.starr), hell: o.hell * v.hell }; weg = v.weg; 
      const tempo = merke.length ? 0 : Math.max(Math.abs(weg[0] - alt[0]) / W, Math.abs(weg[1] - alt[1]) / H);
      const weit = w => Math.max(Math.abs(w[0]) / W, Math.abs(w[1]) / H), vor = letztes; letztes = b;
      /* Ist das vorige Bild deutlich schärfer, gehört es statt diesem dazu. Dreht die Kamera um, kommt noch das äußerste Bild mit. */
      if (!vor.fest && ((weit(weg) > .13 && weit(alt) > .06 && schaerfe(b) < schaerfe(vor) * .8) || (weit(alt) > .05 && weit(weg) < weit(alt) - .01 && neuland(vor)))) { const w = [weg[0] - alt[0], weg[1] - alt[1]]; lege(vor); merke.push('letztes'); weg = w; }
      if (weit(weg) > .13) { lege(b); merke.push('dieses'); }
      return { gut: true, merke, tempo, lage: b.lage.starr };
    }
    /* Zum Schluss gehört auch das letzte gute Bild dazu */
    function ende() { if (letztes && !letztes.fest) { lege(letztes); return ['letztes']; } return []; }

    return { W, H, lagen, dazu, ende };
  }

  /* ---------- Zusammensetzen ---------- */

  const ecken4 = (W, H) => [[-W, -H], [W, -H], [W, H], [-W, H]].map(([x, y]) => [x / 2 / MASS, y / 2 / MASS]);
  const flaeche = p => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0) / 2);

  /* Bezug ist das Bild in der Mitte des Weges, damit sich die Verzerrung auf beide Enden verteilt */
  function richteAus(lagen, art) { const m = kehre(lagen[lagen.length >> 1][art]); return lagen.map(l => mal(m, l[art])); }
  /* Mit Perspektive, solange kein Bild dabei übermäßig wächst, schrumpft oder umklappt */
  function waehle(lagen, W, H) {
    const p = richteAus(lagen, 'frei'), e = ecken4(W, H), eins = flaeche(e);
    const heil = p.every(h => e.every(([x, y]) => h[6] * x + h[7] * y + h[8] > .2) && (f => f > .2 && f < 5)(flaeche(e.map(q => wende(h, ...q))) / eins));
    return heil ? p : richteAus(lagen, 'starr');
  }

  /* Größe des Ergebnisses und welches Einzelbild wo zu sehen ist: das, dessen Mitte am nächsten liegt.
     quelle: Breite der gemerkten Bilder, seite: längste erlaubte Seite. bilder[i]: { h: Ergebnis -> Bild, hell } */
  function plane({ W, H, lagen }, quelle, seite) {
    const p = waehle(lagen, W, H), e = ecken4(W, H); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const h of p) for (const q of e) { const [x, y] = wende(h, ...q); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const f = Math.min(quelle / W * MASS, seite / Math.max(x1 - x0, y1 - y0)), kb = Math.ceil((x1 - x0) * f / 2), kh = Math.ceil((y1 - y0) * f / 2), wer = new Uint8Array(kb * kh).fill(255), inv = p.map(kehre);
    const hw = W / 2 / MASS, hh = H / 2 / MASS;
    for (let y = 0; y < kh; y++) for (let x = 0; x < kb; x++) {
      const X = (x * 2 + 1) / f + x0, Y = (y * 2 + 1) / f + y0; let best = .995;
      for (let i = 0; i < inv.length; i++) { const h = inv[i], w = h[6] * X + h[7] * Y + h[8]; if (w <= 0) continue; const u = Math.abs((h[0] * X + h[1] * Y + h[2]) / w) / hw, v = Math.abs((h[3] * X + h[4] * Y + h[5]) / w) / hh, d = u > v ? u : v; if (d < best) { best = d; wer[y * kb + x] = i; } }
    }
    /* Ränder abschneiden, an denen fast nichts zu sehen ist */
    const voll = (n, m, da) => { const a = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j < m; j++) if (da(i, j)) s++; return s > m * .25; }); return [Math.max(0, a.indexOf(true)), Math.max(1, a.lastIndexOf(true) + 1)]; };
    const [l, r] = voll(kb, kh, (i, j) => wer[j * kb + i] < 255), [o, u] = voll(kh, kb, (i, j) => wer[i * kb + j] < 255), B = r - l, T = u - o, raus = new Uint8Array(B * T);
    for (let y = 0; y < T; y++) raus.set(wer.subarray((y + o) * kb + l, (y + o) * kb + r), y * B);
    const kasten = inv.map(() => [B, 0, T, 0]); // von x bis x, von y bis y
    for (let y = 0; y < T; y++) for (let x = 0; x < B; x++) { const k = kasten[raus[y * B + x]]; if (k) { if (x < k[0]) k[0] = x; if (x >= k[1]) k[1] = x + 1; if (y < k[2]) k[2] = y; k[3] = y + 1; } }
    const mitte = lagen[lagen.length >> 1].hell;
    return { breite: B * 2, hoehe: T * 2, wer: raus, f, x0: x0 + l * 2 / f, y0: y0 + o * 2 / f, W, H, bilder: inv.map((h, i) => ({ h, kasten: kasten[i].map(v => v * 2), hell: Math.min(1.35, Math.max(.74, lagen[i].hell / mitte)) })) };
  }

  /* Malt die Stellen von Einzelbild i in das Ergebnis (RGBA). quelle: RGBA mit qb x qh Punkten */
  function male(plan, i, ziel, quelle, qb, qh) {
    const { breite: B, wer, f, x0, y0, W, H } = plan, { h, hell, kasten: [xa, xb, ya, yb] } = plan.bilder[i], kb = B / 2, su = MASS / W * qb, sv = MASS / H * qh;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      if (wer[(y >> 1) * kb + (x >> 1)] !== i) continue;
      const X = (x + .5) / f + x0, Y = (y + .5) / f + y0, w = h[6] * X + h[7] * Y + h[8];
      const u = Math.min(qb - 1.001, Math.max(0, (h[0] * X + h[1] * Y + h[2]) / w * su + qb / 2 - .5)), v = Math.min(qh - 1.001, Math.max(0, (h[3] * X + h[4] * Y + h[5]) / w * sv + qh / 2 - .5));
      const a = u | 0, b = v | 0, fx = u - a, fy = v - b, q = (b * qb + a) * 4, r = q + qb * 4, z = (y * B + x) * 4;
      for (let c = 0; c < 3; c++) ziel[z + c] = Math.min(255, ((quelle[q + c] * (1 - fx) + quelle[q + 4 + c] * fx) * (1 - fy) + (quelle[r + c] * (1 - fx) + quelle[r + 4 + c] * fx) * fy) * hell);
    }
  }

  Boulder.schwenk = { masse, grau, starte, plane, male, MASS, wende, innen: { kehre, mal } };
})();
