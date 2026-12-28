/* Findet Griffe auf einem Foto: vom angetippten Griff aus alle dieser Farbe oder nur diesen einen.
   Rechnet nur mit Bildpunkten und zeichnet nichts, damit es sich einzeln testen lässt.
   Ein Umriss ist ein Text wie "120,340 130,338 …", so wie ihn SVG für polygon braucht. Die längere Bildseite zählt dabei immer 2000. */
window.Boulder = window.Boulder || {};
(() => {
  const SEITE = 1067, MASS = 2000, HOECHSTENS = 45000; // Arbeitsgröße, Maß der Umrisse, Zeichen je Foto (in eine Tabellenzelle passen 50000)

  /* ---------- Farben ---------- */

  const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; });
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + .13793;
  /* Lab trennt Helligkeit und Farbe, Abstände entsprechen ungefähr dem, was man sieht */
  function lies(rgba, W, H) {
    const L = new Float32Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const r = lin[rgba[i * 4]], g = lin[rgba[i * 4 + 1]], b = lin[rgba[i * 4 + 2]], y = f(.2126 * r + .7152 * g + .0722 * b);
      L[i * 3] = 116 * y - 16; L[i * 3 + 1] = 500 * (f((.4124 * r + .3576 * g + .1805 * b) / .9505) - y); L[i * 3 + 2] = 200 * (y - f((.0193 * r + .1192 * g + .9505 * b) / 1.089));
    }
    return { W, H, L };
  }

  const mitte = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };

  /* Wandfarbe in der Umgebung jedes Punkts: Median über ein großes Fenster, dazwischen weich.
     griff: Punkte, die nach Griff aussehen und nicht mitzählen. Sonst gälte bei großen Kugeln ihre eigene Farbe als Wand. */
  function wand({ W, H, L }, griff) {
    const K = 40, R = 70, nx = Math.ceil(W / K), ny = Math.ceil(H / K), t = new Float32Array(nx * ny * 3), g = new Float32Array(W * H * 3);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const alle = [[], [], []], ohne = [[], [], []], cx = i * K + K / 2, cy = j * K + K / 2;
      for (let y = Math.max(0, cy - R); y < Math.min(H, cy + R); y += 4) for (let x = Math.max(0, cx - R); x < Math.min(W, cx + R); x += 4) {
        const p = y * W + x;
        for (let c = 0; c < 3; c++) { alle[c].push(L[p * 3 + c]); if (griff && !griff[p]) ohne[c].push(L[p * 3 + c]); }
      }
      const nimm = ohne[0].length > alle[0].length * .3 ? ohne : alle;
      for (let c = 0; c < 3; c++) t[(j * nx + i) * 3 + c] = mitte(nimm[c]);
    }
    for (let y = 0; y < H; y++) {
      const v = Math.min(ny - 1, Math.max(0, y / K - .5)), b = v | 0, q = Math.min(ny - 1, b + 1), fy = v - b;
      for (let x = 0; x < W; x++) {
        const u = Math.min(nx - 1, Math.max(0, x / K - .5)), a = u | 0, p = Math.min(nx - 1, a + 1), fx = u - a;
        for (let c = 0; c < 3; c++) g[(y * W + x) * 3 + c] = (t[(b * nx + a) * 3 + c] * (1 - fx) + t[(b * nx + p) * 3 + c] * fx) * (1 - fy) + (t[(q * nx + a) * 3 + c] * (1 - fx) + t[(q * nx + p) * 3 + c] * fx) * fy;
      }
    }
    return g;
  }

  /* Farbe unter dem Finger. Magnesia zählt nicht mit: bei bunten Griffen gelten die satteren Punkte, bei schwarzen die dunkleren. */
  function bezug({ W, H, L }, tx, ty, wandhell) {
    const p = [], satt = v => Math.hypot(v[1], v[2]);
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) {
      const X = tx + x, Y = ty + y;
      if (X >= 0 && Y >= 0 && X < W && Y < H && x * x + y * y <= 81) p.push([...L.subarray((Y * W + X) * 3, (Y * W + X) * 3 + 3)]);
    }
    const bunte = [...p].sort((a, b) => satt(b) - satt(a)).slice(0, p.length * .4 | 0);
    const nimm = mitte(bunte.map(satt)) > 16 ? bunte : mitte(p.map(v => v[0])) < wandhell - 8 ? [...p].sort((a, b) => a[0] - b[0]).slice(0, p.length >> 1) : p;
    return [0, 1, 2].map(c => mitte(nimm.map(v => v[c])));
  }

  /* ---------- Flächen ---------- */

  /* Schrumpfen (an = 0) oder Wachsen (an = 1) um r Punkte */
  function form(m, W, H, r, an) {
    const h = new Uint8Array(W * H), o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 1 - an; for (let k = -r; k <= r; k++) if (m[y * W + Math.min(W - 1, Math.max(0, x + k))] === an) { t = an; break; } h[y * W + x] = t; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 1 - an; for (let k = -r; k <= r; k++) if (h[Math.min(H - 1, Math.max(0, y + k)) * W + x] === an) { t = an; break; } o[y * W + x] = t; }
    return o;
  }

  /* Zusammenhängende Flächen mit ihren Punkten und Grenzen */
  function flaechen(m, W, H) {
    const da = new Uint8Array(W * H), l = [], st = [];
    for (let s = 0; s < W * H; s++) {
      if (!m[s] || da[s]) continue;
      const k = { x0: W, x1: 0, y0: H, y1: 0, px: [] };
      da[s] = 1; st.push(s);
      while (st.length) {
        const i = st.pop(), x = i % W, y = i / W | 0; k.px.push(i);
        if (x < k.x0) k.x0 = x; if (x > k.x1) k.x1 = x; if (y < k.y0) k.y0 = y; if (y > k.y1) k.y1 = y;
        if (x > 0 && m[i - 1] && !da[i - 1]) { da[i - 1] = 1; st.push(i - 1); } if (x < W - 1 && m[i + 1] && !da[i + 1]) { da[i + 1] = 1; st.push(i + 1); }
        if (y > 0 && m[i - W] && !da[i - W]) { da[i - W] = 1; st.push(i - W); } if (y < H - 1 && m[i + W] && !da[i + W]) { da[i + W] = 1; st.push(i + W); }
      }
      l.push(k);
    }
    return l;
  }

  /* Wie deutlich hebt sich der Rand von dem ab, was gleich daneben liegt? Magnesia-Wischer haben weiche Ränder. */
  function kante({ W, H, L }, k, weit) {
    const drin = new Set(k.px), innen = [0, 0, 0], aussen = [0, 0, 0]; let ni = 0, na = 0;
    for (const i of k.px) {
      const x = i % W, y = i / W | 0; let rand = false;
      for (const [dx, dy] of [[weit, 0], [-weit, 0], [0, weit], [0, -weit]]) {
        const X = x + dx, Y = y + dy, j = Y * W + X;
        if (X < 0 || Y < 0 || X >= W || Y >= H || drin.has(j)) continue;
        rand = true; na++; for (let c = 0; c < 3; c++) aussen[c] += L[j * 3 + c];
      }
      if (rand) { ni++; for (let c = 0; c < 3; c++) innen[c] += L[i * 3 + c]; }
    }
    return na ? Math.hypot(...[0, 1, 2].map(c => innen[c] / ni - aussen[c] / na)) : 0;
  }

  /* Anteil der Punkte rund um die Fläche, die eine kräftige Farbe haben */
  function buntUmgeben({ W, H, L }, k, ab) {
    const drin = new Set(k.px); let n = 0, ja = 0;
    for (const i of k.px) for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) {
      const X = i % W + dx, Y = (i / W | 0) + dy, j = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || drin.has(j)) continue;
      n++; if (Math.hypot(L[j * 3 + 1], L[j * 3 + 2]) > ab) ja++;
    }
    return n ? ja / n : 0;
  }
  /* Kleine Flächen, die kein eigener Griff sind: Schatten unter bunten Griffen, der helle Teil eines orangen Griffs, Fugen an der Wandkante */
  function teil(b, k, art, cr) {
    const laenge = Math.max(k.x1 - k.x0 + 1, k.y1 - k.y0 + 1) / Math.min(k.x1 - k.x0 + 1, k.y1 - k.y0 + 1);
    if (art === 'bunt') return k.px.length < 400 && buntUmgeben(b, k, Math.max(16, cr)) > .25;
    return art === 'dunkel' && k.px.length < 300 && (buntUmgeben(b, k, 12) > .2 || (k.px.length < 200 && laenge > 2.6));
  }
  /* Der leere Rand eines Scans hat genau eine Farbe, #0c0c0d. So gleichmäßig ist kein echter Griff. */
  function leer({ L }, k) { let n = 0; for (const i of k.px) if (Math.abs(L[i * 3] - 3.4) < 1 && Math.hypot(L[i * 3 + 1], L[i * 3 + 2]) < 1.5) n++; return n > k.px.length * .6; }

  /* ---------- Suchen ---------- */

  const normal = b => b.wand ||= wand(b);

  /* Alle Flächen in der Farbe des Griffs unter (tx, ty). Ergibt { l, art, nah }, nah: Die Farbe ist kaum von der Wand zu unterscheiden. */
  function gleiche(b, tx, ty) {
    const { W, H, L } = b, t = (ty * W + tx) * 3; let g = normal(b);
    const r = bezug(b, tx, ty, g[t]), cr = Math.hypot(r[1], r[2]), ton = Math.atan2(r[2], r[1]), satt = cr / (r[0] + 12);
    const art = cr >= 17 ? 'bunt' : r[0] < 45 ? 'dunkel' : 'hell', m = new Uint8Array(W * H);
    if (art === 'bunt') {
      for (let i = 0; i < W * H; i++) {
        const l = L[i * 3], a = L[i * 3 + 1], y = L[i * 3 + 2], c = Math.hypot(a, y); if (l <= 8 || c <= Math.max(11, cr * .45)) continue;
        let h = Math.abs(Math.atan2(y, a) - ton); h = Math.min(h, 2 * Math.PI - h) * 57.3; const s = c / (l + 12);
        m[i] = h < 11 && s > satt * .35 && s < satt * 2.6 ? 1 : 0;
      }
      g = wand(b, m);
    }
    for (let i = 0; i < W * H; i++) {
      const l = L[i * 3], a = L[i * 3 + 1], y = L[i * 3 + 2], gl = g[i * 3];
      if (art === 'bunt') { if (m[i] && Math.hypot(l - gl, a - g[i * 3 + 1], y - g[i * 3 + 2]) <= 9) m[i] = 0; }
      else if (art === 'dunkel') m[i] = l < Math.max(r[0] + 9, gl * .45) && l < gl - 9 && Math.hypot(a, y) < 13 ? 1 : 0;
      else m[i] = Math.abs(l - r[0]) < 14 && Math.hypot(a - r[1], y - r[2]) < 9 && l > gl + 9 ? 1 : 0;
    }
    const k = form(form(form(form(m, W, H, 1, 0), W, H, 1, 1), W, H, 3, 1), W, H, 3, 0);
    const l = flaechen(k, W, H).filter(k => {
      const br = k.x1 - k.x0 + 1, ho = k.y1 - k.y0 + 1;
      if (k.px.length < 45 || k.px.length > W * H * .06 || k.y1 >= H - 2 || Math.max(br, ho) / Math.min(br, ho) > 5 || k.px.length / (br * ho) < .25) return false;
      return kante(b, k, 4) > { bunt: 9, dunkel: 16, hell: 20 }[art] && !(art === 'dunkel' && (schild(b, k) || leer(b, k))) && !teil(b, k, art, cr);
    });
    return { l, art, nah: Math.hypot(...[0, 1, 2].map(c => r[c] - g[t + c])) < 8 };
  }
  /* Die schwarzen Schildchen mit der Schwierigkeit: klein, rund, mit heller Schrift */
  function schild({ W, L }, k) {
    const br = k.x1 - k.x0 + 1, ho = k.y1 - k.y0 + 1; if (br > 26 || ho > 26 || Math.max(br, ho) / Math.min(br, ho) > 1.5) return false;
    for (let y = k.y0 + 3; y <= k.y1 - 3; y++) for (let x = k.x0 + 3; x <= k.x1 - 3; x++) if (L[(y * W + x) * 3] > 38) return true;
    return false;
  }

  /* Nur der Griff unter dem Finger: von dort aus wachsen und die Grenze nehmen, an der der Rand am schärfsten ist */
  function einer(b, tx, ty) {
    const { W, H, L } = b, R = 140, r = bezug(b, tx, ty, normal(b)[(ty * W + tx) * 3]); let bester = null;
    const X0 = Math.max(0, tx - R), Y0 = Math.max(0, ty - R), w = Math.min(W, tx + R) - X0, h = Math.min(H, ty + R) - Y0, A = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) A.set(L.subarray(((Y0 + y) * W + X0) * 3, ((Y0 + y) * W + X0 + w) * 3), y * w * 3);
    const fx = tx - X0, fy = ty - Y0;
    for (let grenze = 8; grenze <= 34; grenze += 2) {
      const m = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) m[i] = Math.hypot((A[i * 3] - r[0]) * .6, (A[i * 3 + 1] - r[1]) * 1.3, (A[i * 3 + 2] - r[2]) * 1.3) < grenze ? 1 : 0;
      let k = null, ab = 101;
      for (const q of flaechen(form(form(m, w, h, 1, 0), w, h, 2, 1), w, h)) for (const i of q.px) { const d = (i % w - fx) ** 2 + ((i / w | 0) - fy) ** 2; if (d < ab) { ab = d; k = q; } }
      if (!k || k.px.length < 40) continue;
      if ((k.x0 <= 1 && X0 > 0) || (k.y0 <= 1 && Y0 > 0) || (k.x1 >= w - 3 && X0 + w < W) || (k.y1 >= h - 3 && Y0 + h < H)) break; // ausgelaufen
      const drin = new Set(k.px); let s = 0, n = 0, u = 0;
      for (const i of k.px) for (const d of [1, -1, w, -w]) if (!drin.has(i + d)) u++;
      for (const i of k.px) for (const d of [3, -3, 3 * w, -3 * w]) { const j = i + d; if (j < 0 || j >= w * h || drin.has(j)) continue; s += Math.hypot(A[i * 3] - A[j * 3], A[i * 3 + 1] - A[j * 3 + 1], A[i * 3 + 2] - A[j * 3 + 2]); n++; }
      /* Ausgefranste Flächen sind meist in Magnesia ausgelaufen */
      const guete = n ? s / n * k.px.length ** .12 * Math.min(1, 107 * k.px.length / u ** 2) ** .5 : 0;
      if (!bester || guete > bester.guete) bester = { ...k, guete };
    }
    return bester && { ...bester, px: bester.px.map(i => ((i / w | 0) + Y0) * W + i % w + X0), x0: bester.x0 + X0, x1: bester.x1 + X0, y0: bester.y0 + Y0, y1: bester.y1 + Y0 };
  }

  /* ---------- Umrisse ---------- */

  /* Läuft außen an der Fläche entlang, die Fläche immer rechts. Löcher darin fallen so von selbst weg. */
  function rand(k, W) {
    const drin = new Set(k.px), da = (x, y) => x >= 0 && x < W && drin.has(y * W + x), S = [[1, 0], [0, 1], [-1, 0], [0, -1]], RE = [[0, 0], [-1, 0], [-1, -1], [0, -1]], LI = [[0, -1], [0, 0], [-1, 0], [-1, -1]];
    const start = k.px.reduce((a, b) => Math.min(a, b)), sx = start % W, sy = start / W | 0, p = [];
    let x = sx, y = sy, r = 0;
    do {
      p.push([x, y]); x += S[r][0]; y += S[r][1];
      if (!da(x + RE[r][0], y + RE[r][1])) r = (r + 1) % 4; else if (da(x + LI[r][0], y + LI[r][1])) r = (r + 3) % 4;
    } while (x !== sx || y !== sy);
    return p;
  }

  /* Lässt Punkte weg, die weniger als e von der Linie abweichen (Douglas und Peucker) */
  function duenne(p, e) {
    if (p.length < 4) return p;
    const teil = (a, b) => {
      const [ax, ay] = p[a], [bx, by] = p[b % p.length], l = Math.hypot(bx - ax, by - ay); let weit = e, wo = -1;
      for (let i = a + 1; i < b; i++) { const [x, y] = p[i], d = l ? Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l : Math.hypot(x - ax, y - ay); if (d > weit) { weit = d; wo = i; } }
      return wo < 0 ? [p[a]] : [...teil(a, wo), ...teil(wo, b)];
    };
    let fern = 0, m = 0; p.forEach(([x, y], i) => { const d = Math.hypot(x - p[0][0], y - p[0][1]); if (d > m) { m = d; fern = i; } });
    return [...teil(0, fern), ...teil(fern, p.length)];
  }

  const alsText = (p, faktor) => p.map(([x, y]) => Math.round(x * faktor) + ',' + Math.round(y * faktor)).join(' ');
  const punkte = text => text.split(' ').map(t => t.split(',').map(Number));
  const umriss = ({ W, H }, k) => alsText(duenne(rand(k, W), 1.1), MASS / Math.max(W, H));

  function inhalt(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); }
  function drin(p, x, y) {
    let ja = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ja = !ja;
    return ja;
  }
  function abstand(p, x, y) {
    let m = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, ay] = p[j], dx = p[i][0] - ax, dy = p[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy)); }
    return m;
  }

  /* Welcher Griff liegt an der Stelle? Der kleinste gewinnt. nah: So weit daneben gilt noch als getroffen. -1: keiner */
  function treffer(griffe, x, y, nah = 0) {
    const l = griffe.map((g, i) => { const p = punkte(g); return { i, a: inhalt(p), d: drin(p, x, y) ? 0 : abstand(p, x, y) }; }).filter(g => g.d <= nah);
    return l.sort((a, b) => a.d - b.d || a.a - b.a)[0]?.i ?? -1;
  }

  const schwerpunkt = p => [0, 1].map(c => p.reduce((s, q) => s + q[c], 0) / p.length);
  /* Neue Griffe dazu, aber keinen doppelt */
  function dazu(griffe, neue) {
    const l = [...griffe];
    for (const n of neue) { const p = punkte(n), [x, y] = schwerpunkt(p); if (!l.some(g => { const q = punkte(g), [u, v] = schwerpunkt(q); return drin(q, x, y) || drin(p, u, v); })) l.push(n); }
    return l;
  }

  /* x und y in Umriss-Maß. Ergibt { neu: [Umrisse], grund: '' | 'wand' | 'nichts', art: 'bunt' | 'dunkel' | 'hell' } */
  const punkt = (b, x, y) => { const s = Math.max(b.W, b.H) / MASS; return [Math.min(b.W - 1, Math.max(0, Math.round(x * s))), Math.min(b.H - 1, Math.max(0, Math.round(y * s)))]; };
  function farbe(b, x, y) {
    const [tx, ty] = punkt(b, x, y), { l, nah, art } = gleiche(b, tx, ty); let neu = l.map(k => umriss(b, k));
    if (nah) return { neu: [], grund: 'wand', art };
    /* Der angetippte Griff selbst soll immer dabei sein */
    if (treffer(neu, x, y, 20) < 0) { const k = einer(b, tx, ty); if (k) neu = dazu(neu, [umriss(b, k)]); }
    return { neu, grund: neu.length ? '' : 'nichts', art };
  }
  function einzeln(b, x, y) { const k = einer(b, ...punkt(b, x, y)); return { neu: k ? [umriss(b, k)] : [], grund: k ? '' : 'nichts' }; }
  /* Von Hand umkreist: p ist die Spur des Fingers. null, wenn sie zu klein ist */
  function kreis(p) { const q = duenne(p, 4); return q.length > 2 && inhalt(q) > 300 ? alsText(q, 1) : null; }

  /* Farbe der markierten Griffe insgesamt. Magnesia zählt wenig: bei bunten Griffen gelten die satteren Punkte. */
  function ton({ W, H, L }, griffe) {
    const s = Math.max(W, H) / MASS, p = [];
    for (const g of griffe) {
      const q = punkte(g), xs = q.map(v => v[0]), ys = q.map(v => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      for (let j = 1; j < 12; j++) for (let i = 1; i < 12; i++) { const x = x0 + (x1 - x0) * i / 12, y = y0 + (y1 - y0) * j / 12, X = x * s | 0, Y = y * s | 0; if (X < W && Y < H && drin(q, x, y)) p.push([...L.subarray((Y * W + X) * 3, (Y * W + X) * 3 + 3)]); }
    }
    if (!p.length) return null;
    const satt = v => Math.hypot(v[1], v[2]), bunte = [...p].sort((a, b) => satt(b) - satt(a)).slice(0, Math.ceil(p.length * .5)), nimm = mitte(bunte.map(satt)) > 20 ? bunte : p;
    return [0, 1, 2].map(c => mitte(nimm.map(v => v[c])));
  }
  /* Die ähnlichste Farbe aus einer Liste mit { farbwert: '#rrggbb' }, sonst null. Bei bunten Griffen zählt vor allem der Farbton, denn das Licht in der Halle ändert Helligkeit und Sättigung. */
  function naechste(t, farben) {
    const maß = f => {
      const w = [...lies([1, 3, 5].map(i => parseInt(f.farbwert.slice(i, i + 2), 16)).concat(255), 1, 1).L], [c, d] = [t, w].map(v => Math.hypot(v[1], v[2]));
      if (c < 20 && t[0] > 80 && d < 14 && w[0] > 80) return 0; // cremeweiß
      if (c < 14 && d < 14) return Math.abs(t[0] - w[0]) * .6;
      if (c < 14 || d < 14) return 30 + Math.abs(t[0] - w[0]) * .3;
      /* Blasses Orange ist Braun oder Beige. Fehlt das in der Liste, lieber nichts vorschlagen. */
      const h = Math.atan2(t[2], t[1]) * 180 / Math.PI; if (h > 40 && h < 78 && c < d * .68) return 99;
      const winkel = Math.abs(Math.atan2(t[1] * w[2] - t[2] * w[1], t[1] * w[1] + t[2] * w[2])) * 180 / Math.PI;
      return Math.hypot(winkel, (t[0] - w[0]) * .3, (c - d) * .15);
    };
    const [best] = t ? farben.map(f => ({ f, d: maß(f) })).sort((a, b) => a.d - b.d) : [];
    return best && best.d < 26 ? best.f : null;
  }

  /* Passt alles in eine Zelle der Tabelle? */
  const zuViel = griffe => JSON.stringify(griffe).length > HOECHSTENS;

  Boulder.griffe = { SEITE, MASS, lies, farbe, einzeln, kreis, treffer, dazu, ton, naechste, zuViel, punkte, innen: { gleiche, einer, rand, duenne, umriss } };
})();
