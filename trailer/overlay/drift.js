// Subcontinent Civ trailer: continental-drift opener ("India breaks from Africa and crashes into Asia").
// Plain browser script (no bundler). Exposes window.SCCDrift = { load(url), render(canvas, tSec, opts), duration,
// events, maAt(t), info() }.
//
// render() is a pure function of tSec (and the canvas size): no wall clock, no unseeded randomness. It paints a
// photoreal globe (NASA Blue Marble, public domain; credit "Blue Marble imagery: NASA Earth Observatory") per
// pixel: inverse orthographic projection, day-side lighting, relief shading, ocean glint and limb atmosphere.
// Three rigid blocks move (Indian plate, Antarctica, Australia); Africa and Eurasia stay fixed. PLATE MOTION IS
// SIMPLIFIED (see trailer/drift/make_drift.py for the keyframes and their basis). The last seconds push in and
// resolve into the app's hex map (its home view, Albers +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80) over the app's
// fog, so the trailer can crossfade into the real map without a jump.
(() => {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = 6371.0;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;
  const eInOut = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

  // ------------------------------------------------------------------------------------------------ timeline
  const DURATION = 13.5;
  const EVENTS = {
    gondwana: 0.0,      // 140 Ma: India between Africa/Madagascar and Antarctica
    rift: 1.6,          // the margins start to glow
    breakAway: 3.2,     // 88 Ma: India leaves Madagascar
    deccan: 5.0,        // 66 Ma: Deccan Traps over the Reunion hotspot
    impact: 7.5,        // 50 Ma: first contact with Asia (flash, shake)
    himalayaRise: 7.8,  // the Himalaya and Tibet rise over the next ~3 s
    present: 11.2,      // 0 Ma reached
    handoffStart: 11.0, // push-in towards the app's home view begins
    hexStart: 11.7,     // the photo starts resolving into the app's hexes
    handoff: 13.0,      // from here on the frame matches the app's home view (crossfade into the real map)
  };
  // seconds -> millions of years ago (monotone cubic): slow start, fast race, slowing into Asia
  const MA_KEYS = [[0, 140], [2.5, 120], [3.2, 88], [5.0, 66], [6.4, 55], [7.5, 50], [8.6, 38], [10.2, 10], [11.2, 0]];
  function monotone(keys) {
    const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
    const d = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return (x) => {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  }
  const maAt = monotone(MA_KEYS);

  // ------------------------------------------------------------------------------------------------ vectors
  const vec = (lat, lon) => { const a = lat * D2R, o = lon * D2R; return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function qmat(q) { // unit quaternion [w,x,y,z] -> row-major 3x3 (local -> world)
    const [w, x, y, z] = q;
    return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
      2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
      2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  }
  const mul = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  // Hermite (Catmull-Rom with non-uniform finite-difference tangents) on quaternion components, renormalised
  function quatAt(keys, ma) { // keys: [[ma, w,x,y,z], ...] with ma decreasing
    const n = keys.length;
    if (ma >= keys[0][0]) return keys[0].slice(1);
    if (ma <= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (ma < keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1], h = k0[0] - k1[0], u = (k0[0] - ma) / h;
    const tan = (j) => {
      const a = keys[Math.max(0, j - 1)], b = keys[Math.min(n - 1, j + 1)];
      const span = a[0] - b[0];
      return [1, 2, 3, 4].map((c) => (span > 0 ? (b[c] - a[c]) / span : 0));
    };
    const m0 = tan(i), m1 = tan(i + 1);
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const q = [1, 2, 3, 4].map((c, j) => h00 * k0[c] + h10 * h * m0[j] + h01 * k1[c] + h11 * h * m1[j]);
    const l = Math.hypot(q[0], q[1], q[2], q[3]);
    return q.map((v) => v / l);
  }

  // ------------------------------------------------------------------------------------------------ Albers (spherical)
  let ALB = null;
  function albInit(a) {
    const f1 = a.lat1 * D2R, f2 = a.lat2 * D2R, f0 = a.lat0 * D2R;
    const n = (Math.sin(f1) + Math.sin(f2)) / 2, C = Math.cos(f1) * Math.cos(f1) + 2 * n * Math.sin(f1);
    ALB = { n, C, rho0: Math.sqrt(C - 2 * n * Math.sin(f0)) / n, lon0: a.lon0 * D2R };
  }
  function albFwd(lat, lon) { // degrees -> km
    const { n, C, rho0, lon0 } = ALB;
    const rho = Math.sqrt(C - 2 * n * Math.sin(lat * D2R)) / n, th = n * (lon * D2R - lon0);
    return [RE * rho * Math.sin(th), RE * (rho0 - rho * Math.cos(th))];
  }
  function albInv(x, y) { // km -> degrees
    const { n, C, rho0, lon0 } = ALB;
    const X = x / RE, Yr = rho0 - y / RE, rho = Math.hypot(X, Yr), th = Math.atan2(X, Yr);
    return [Math.asin(clamp((C - rho * rho * n * n) / (2 * n), -1, 1)) * R2D, (lon0 + th / n) * R2D];
  }

  // ------------------------------------------------------------------------------------------------ data + textures
  let D = null; // loaded state
  async function loadImage(url) {
    const img = new Image();
    img.decoding = 'sync';
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    return { w: c.width, h: c.height, px: g.getImageData(0, 0, c.width, c.height).data };
  }
  function b64(s) { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  function hash01(a, b, c = 0) { // = app/src/map/geom.ts
    let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  async function load(url) {
    if (D && D.url === url) return;
    const base = url.replace(/[^/]*$/, '');
    const json = await (await fetch(url)).json();
    const [earth, blocks, mask, relief] = await Promise.all(['earth', 'blocks', 'mask', 'relief'].map((k) => loadImage(base + json.tex[k])));
    albInit(json.albers);
    const TW = json.tex.W, TH = json.tex.H;
    const m8 = new Uint8Array(TW * TH);
    for (let i = 0; i < m8.length; i++) m8[i] = mask.px[i * 4];
    // relief: elevation 0..1 and a hillshade term (light from the north-west in map space)
    const RW = relief.w, RH = relief.h, el = new Float32Array(RW * RH), hs = new Float32Array(RW * RH);
    for (let i = 0; i < el.length; i++) el[i] = relief.px[i * 4] / 255;
    for (let y = 0; y < RH; y++) {
      const ym = Math.max(0, y - 1), yp = Math.min(RH - 1, y + 1);
      const coslat = Math.max(0.15, Math.cos(((y + 0.5) / RH - 0.5) * Math.PI));
      for (let x = 0; x < RW; x++) {
        const xm = (x + RW - 1) % RW, xp = (x + 1) % RW;
        const dx = (el[y * RW + xp] - el[y * RW + xm]) / coslat, dy = el[yp * RW + x] - el[ym * RW + x];
        // dy > 0: higher to the south. light from NW: lit slopes face north-west (dx < 0, dy > 0)
        hs[y * RW + x] = Math.tanh((-dx * 0.7 + dy * 0.7) * 9);
      }
    }
    const eh = new Float32Array(RW * RH * 2);
    for (let i = 0; i < RW * RH; i++) { eh[i * 2] = el[i]; eh[i * 2 + 1] = hs[i]; }
    // blocks
    const order = ['india', 'australia', 'antarctica'];
    const B = order.map((name) => {
      const b = json.blocks[name];
      const cap = name === 'india' ? [[22, 78], 25] : name === 'australia' ? [[-26, 134], 24] : [[-90, 0], 34];
      return { name, id: b.id, atlas: b.atlas, outline: b.outline, keys: json.keys[name], c: vec(cap[0][0], cap[0][1]), cosCap: Math.cos(cap[1] * D2R) };
    });
    // the app's hex grid
    const G = json.grid;
    const gcol = b64(G.col), gfl = b64(G.flags);
    let qmin = 1e9, qmax = -1e9, rmin = 1e9, rmax = -1e9;
    for (const [r, q0, n] of G.runs) { rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); qmin = Math.min(qmin, q0); qmax = Math.max(qmax, q0 + n - 1); }
    const qspan = qmax - qmin + 1, rspan = rmax - rmin + 1, dense = new Int32Array(qspan * rspan).fill(-1);
    let k = 0;
    for (const [r, q0, n] of G.runs) for (let j = 0; j < n; j++) dense[(q0 + j - qmin) * rspan + (r - rmin)] = k++;
    // the app's home view as an orthographic camera: centre, radius (px per earth radius), roll
    const H = json.home;
    const [hlat, hlon] = albInv(H.x, H.y);
    const a = albFwd(hlat, hlon), b2 = albFwd(hlat + 0.05, hlon), c2 = albFwd(hlat, hlon + 0.05);
    const kMer = Math.hypot(b2[0] - a[0], b2[1] - a[1]) / (RE * 0.05 * D2R);
    const kPar = Math.hypot(c2[0] - a[0], c2[1] - a[1]) / (RE * 0.05 * D2R * Math.cos(hlat * D2R));
    const roll = Math.atan2(c2[1] - a[1], c2[0] - a[0]) * R2D; // grid-north vs true north at the centre
    const homeCam = { lat: hlat, lon: hlon, R: H.s * RE * Math.sqrt(kMer * kPar), roll };
    // front of the collision (plate-local outline points along the northern border) for dust
    const front = [];
    for (const poly of json.blocks.india.outline) for (const [lo, la] of poly) if (la > 26.5 && lo > 70.5 && lo < 96.5) front.push(vec(la, lo));
    // rift: the margins that faced Madagascar and Antarctica (everything but the northern land border)
    const rift = json.blocks.india.outline.slice(0, 2).map((poly) => poly.map(([lo, la]) => (la < 24.2 ? vec(la, lo) : null)));
    D = {
      url, json, TW, TH, eh, earth: earth.px, atlas: blocks.px, AW: blocks.w, AH: blocks.h, mask: m8, RW, RH, B,
      grid: { col: gcol, fl: gfl, dense, qmin, rmin, qspan, rspan }, home: H, homeCam, front, rift,
      deccanLocal: vec(...json.points.deccan_local), himLocal: vec(30.2, 80.5), reunion: vec(...json.points.reunion_66),
    };
    D.fogTex = fogTexture();
  }

  // ------------------------------------------------------------------------------------------------ camera
  // [t, lat, lon, R (px at 1920 wide), screen dx, dy (px), roll (deg)]
  function camKeys() {
    const h = D.homeCam;
    return [
      [0.0, -25, 49, 440, 0, 0, 0],
      [3.0, -22, 54, 475, 0, 0, 0],
      [5.0, -14, 62, 500, 0, 0, 0],
      [6.6, 2, 70, 530, 0, 0, 0],
      [7.5, 10, 74, 560, 0, 0, 0],
      [9.0, 14, 77, 600, 0, 0, 0],
      [10.8, 17, 78.5, 660, 0, 0, 0],
      [13.0, h.lat, h.lon, h.R, 0, 0, h.roll],
    ];
  }
  function camAt(t) {
    const K = D.camKeys || (D.camKeys = camKeys());
    if (t <= K[0][0]) return K[0].slice(1);
    if (t >= K[K.length - 1][0]) return K[K.length - 1].slice(1);
    let i = 0; while (t > K[i + 1][0]) i++;
    const P = (j) => K[clamp(j, 0, K.length - 1)];
    const k0 = P(i - 1), k1 = P(i), k2 = P(i + 1), k3 = P(i + 2);
    const u = (t - k1[0]) / (k2[0] - k1[0]);
    const last = i + 1 === K.length - 1;
    const out = [];
    for (let c = 1; c < 7; c++) {
      const f = c === 3 ? Math.log : (v) => v;
      const p0 = f(k0[c]), p1 = f(k1[c]), p2 = f(k2[c]), p3 = f(k3[c]);
      // Catmull-Rom with tangents scaled by the key spacing; the final key eases in (zero tangent)
      const m1 = (p2 - p0) / (k2[0] - k0[0] || 1) * (k2[0] - k1[0]);
      const m2 = last ? 0 : (p3 - p1) / (k3[0] - k1[0] || 1) * (k2[0] - k1[0]);
      const u2 = u * u, u3 = u2 * u;
      const v = (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
      out.push(c === 3 ? Math.exp(v) : v);
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------ frame state
  function stateAt(t) {
    const ma = maAt(t);
    const poses = D.B.map((b) => qmat(quatAt(b.keys, ma)));
    const [lat, lon, R, dx, dy, roll] = camAt(t);
    const E = EVENTS;
    // impact shake (deterministic)
    const ti = t - E.impact;
    let sx = 0, sy = 0, zoomKick = 1;
    if (ti > 0) {
      const A = 16 * Math.exp(-ti / 0.45) + 3 * Math.exp(-ti / 1.6) * (0.5 + 0.5 * Math.sin(ti * 3.1));
      sx = A * (Math.sin(ti * 71.3) + 0.6 * Math.sin(ti * 113.7 + 1.3)) / 1.6;
      sy = A * (Math.sin(ti * 83.1 + 2.1) + 0.6 * Math.sin(ti * 127.9 + 0.4)) / 1.6;
      zoomKick = 1 + 0.035 * Math.exp(-ti / 0.35) * Math.sin(clamp(ti / 0.12) * Math.PI / 2);
    }
    return {
      t, ma, poses, cam: { lat, lon, R: R * zoomKick, dx: dx + sx, dy: dy + sy, roll },
      rift: sstep(E.rift - 0.6, E.breakAway - 0.2, t) * (1 - sstep(E.breakAway + 0.2, E.breakAway + 1.8, t)),
      deccan: sstep(E.deccan - 0.9, E.deccan - 0.1, t) * (1 - sstep(E.deccan + 0.5, E.deccan + 1.7, t)),
      basalt: sstep(E.deccan, E.deccan + 1.4, t) * (1 - sstep(E.hexStart - 0.5, E.handoff - 0.6, t)),
      rise: sstep(E.himalayaRise, E.himalayaRise + 2.8, t),
      wake: sstep(E.breakAway - 0.2, E.breakAway + 0.8, t) * (1 - sstep(E.impact + 0.4, E.impact + 2.4, t)),
      hexA: sstep(E.hexStart, E.handoff - 0.15, t),
      fogA: sstep(E.hexStart + 0.1, E.handoff - 0.1, t),
      flat: sstep(E.hexStart, E.handoff - 0.2, t),
      projU: eInOut((t - (E.handoffStart + 0.6)) / (E.handoff - E.handoffStart - 0.6)),
    };
  }

  // ------------------------------------------------------------------------------------------------ fog (= app map.ts)
  function fogTexture() {
    const N = 256, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    const oct = [[3, 0.5], [6, 0.26], [12, 0.14], [24, 0.07], [48, 0.03]];
    const grids = oct.map(([f]) => { const a = new Float32Array(f * f); for (let k = 0; k < a.length; k++) a[k] = hash01(k, f, 131); return a; });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0;
      oct.forEach(([f, w], o) => {
        const gx = (x / N) * f, gy = (y / N) * f, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
        const G = grids[o], at = (a, b) => G[((b % f) * f) + (a % f)];
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        v += w * ((at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy);
      });
      const t = clamp((v - 0.36) / 0.4), cl = t * t * (3 - 2 * t), k = (y * N + x) * 4;
      if (cl > 0.5) { img.data[k] = 120; img.data[k + 1] = 128; img.data[k + 2] = 140; img.data[k + 3] = Math.round((cl - 0.5) * 2 * 70); } else { img.data[k] = 6; img.data[k + 1] = 8; img.data[k + 2] = 12; img.data[k + 3] = Math.round((0.5 - cl) * 2 * 120); }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function drawFog(ctx, Wd, Hd, dpr, alpha) { // app map.ts drawFog at the home camera
    if (alpha <= 0) return;
    const H = D.home, s = H.s;
    if (!D.fogPat || D.fogCtx !== ctx) { D.fogPat = ctx.createPattern(D.fogTex, 'repeat'); D.fogCtx = ctx; }
    const p = D.fogPat;
    const ox = Wd / 2 - H.x * s * dpr, oy = Hd / 2 + H.y * s * dpr, k = dpr * s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgb(27,31,38)'; ctx.fillRect(0, 0, Wd, Hd);
    p.setTransform(new DOMMatrix().translate(ox, oy).scale(k * 14));
    ctx.fillStyle = p; ctx.fillRect(0, 0, Wd, Hd);
    p.setTransform(new DOMMatrix().translate(ox + 0.37 * Wd, oy + 0.21 * Hd).scale(k * 5).rotate(31));
    ctx.globalAlpha = alpha * 0.45; ctx.fillRect(0, 0, Wd, Hd);
    ctx.globalAlpha = alpha;
    const gr = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,6,10,0.4)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, Wd, Hd);
    ctx.restore();
  }

  // ------------------------------------------------------------------------------------------------ space backdrop
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9E3779B9 >>> 0) / 4294967296); }
  function spaceCanvas(Wd, Hd) {
    const key = Wd + 'x' + Hd;
    if (D.space && D.space.key === key) return D.space.c;
    const c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
    const g = c.getContext('2d'), k = Wd / 1920, r = rng(20260101);
    g.fillStyle = '#010205'; g.fillRect(0, 0, Wd, Hd);
    // faint nebula
    for (const [x, y, rad, col] of [[0.12, 0.2, 0.55, 'rgba(40,60,120,0.16)'], [0.88, 0.78, 0.6, 'rgba(70,40,110,0.12)'], [0.75, 0.12, 0.35, 'rgba(30,80,120,0.10)']]) {
      const gr = g.createRadialGradient(x * Wd, y * Hd, 0, x * Wd, y * Hd, rad * Wd);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
    }
    for (let i = 0; i < 1500; i++) {
      const x = r() * Wd, y = r() * Hd, m = Math.pow(r(), 3.2), s = (0.35 + m * 1.5) * k;
      const tint = r(), a = 0.18 + 0.75 * m;
      g.fillStyle = tint < 0.2 ? `rgba(255,214,180,${a})` : tint < 0.45 ? `rgba(190,210,255,${a})` : `rgba(240,244,255,${a})`;
      g.beginPath(); g.arc(x, y, s, 0, 6.2832); g.fill();
      if (m > 0.55) { const gr = g.createRadialGradient(x, y, 0, x, y, s * 6); gr.addColorStop(0, `rgba(200,220,255,${a * 0.25})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s * 6, y - s * 6, s * 12, s * 12); }
    }
    D.space = { key, c };
    return c;
  }
  function sprite() {
    if (D.sprite) return D.sprite;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(226,204,168,1)'); gr.addColorStop(0.4, 'rgba(214,190,150,0.45)'); gr.addColorStop(1, 'rgba(200,175,135,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (D.sprite = c);
  }

  // ------------------------------------------------------------------------------------------------ globe raster
  function layer(Wd, Hd) {
    if (!D.layer || D.layer.w !== Wd || D.layer.h !== Hd) {
      const c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
      const g = c.getContext('2d'), img = g.createImageData(Wd, Hd);
      D.layer = { w: Wd, h: Hd, c, g, img, buf: new Uint32Array(img.data.buffer) };
    }
    return D.layer;
  }

  function rasterGlobe(S, Wd, Hd, k) {
    const L = layer(Wd, Hd), buf = L.buf;
    buf.fill(0);
    const cam = S.cam, R = cam.R * k, cx = Wd / 2 + cam.dx * k, cy = Hd / 2 + cam.dy * k;
    // camera basis: E (screen right), N (screen up), F (towards the viewer)
    const F = vec(cam.lat, cam.lon), lo = cam.lon * D2R, la = cam.lat * D2R;
    const E0 = [-Math.sin(lo), Math.cos(lo), 0], N0 = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
    const rr = cam.roll * D2R, cr = Math.cos(rr), sr = Math.sin(rr);
    const E = [E0[0] * cr + N0[0] * sr, E0[1] * cr + N0[1] * sr, E0[2] * cr + N0[2] * sr];
    const N = [N0[0] * cr - E0[0] * sr, N0[1] * cr - E0[1] * sr, N0[2] * cr - E0[2] * sr];
    const { TW, TH, earth, atlas, AW, mask, RW, RH, B } = D;
    // per block: world-space cap centre, and world->local matrix (transpose of the pose)
    const blk = B.map((b, i) => {
      const M = S.poses[i];
      return { id: b.id, M, cw: mul(M, b.c), cos: b.cosCap, ox: b.atlas.dst[0] - b.atlas.src[0], oy: b.atlas.dst[1] - b.atlas.src[1] };
    });
    const b0 = blk[0], b1 = blk[1], b2 = blk[2];
    const deccan = D.deccanLocal, dAmt = S.deccan, basalt = S.basalt, cosDec = Math.cos(6.5 * D2R);
    const rise = S.rise, flat = S.flat, hexA = S.hexA, fogA = S.fogA, projU = S.projU;
    // sun (camera space): upper left, in front
    const Lx = -0.58, Ly = 0.42, Lz = 0.70, Ll = Math.hypot(Lx, Ly, Lz), lx = Lx / Ll, ly = Ly / Ll, lz = Lz / Ll;
    const hx = lx, hy = ly, hz = lz + 1, hl = Math.hypot(hx, hy, hz), Hx = hx / hl, Hy = hy / hl, Hz = hz / hl;
    // hex grid / home camera
    const G = D.grid, H = D.home, sH = H.s * k, SQ3 = Math.sqrt(3), S20 = 20 / SQ3;
    const k1 = SQ3 / 3 / S20, k2 = 1 / 3 / S20, k3 = 2 / 3 / S20;
    const photoOff = hexA >= 1 && fogA >= 1; // the final frames: only the app's hexes
    const rx0 = Math.max(0, Math.floor(cx - R - 2)), rx1 = Math.min(Wd, Math.ceil(cx + R + 2));
    const ry0 = Math.max(0, Math.floor(cy - R - 2)), ry1 = Math.min(Hd, Math.ceil(cy + R + 2));
    const TWm = TW - 1, THm = TH - 1, invPi = 1 / Math.PI, i2pi = 0.5 / Math.PI;
    let cr_ = 0, cg_ = 0, cb_ = 0;
    // bilinear sample of an RGBA texture (x wraps), result in cr_, cg_, cb_
    function sample(px, w, h, fx, fy, offx, offy) {
      let x0 = Math.floor(fx), y0 = Math.floor(fy);
      const ax = fx - x0, ay = fy - y0;
      if (y0 < 0) y0 = 0; let y1 = y0 + 1; if (y1 > h - 1) y1 = h - 1; if (y0 > h - 1) y0 = h - 1;
      x0 = ((x0 % w) + w) % w; let x1 = x0 + 1; if (x1 >= w) x1 = 0;
      if (offx !== undefined) { x0 += offx; x1 += offx; y0 += offy; y1 += offy; if (x1 < 0) x1 = 0; }
      const i00 = (y0 * AWs + x0) * 4, i10 = (y0 * AWs + x1) * 4, i01 = (y1 * AWs + x0) * 4, i11 = (y1 * AWs + x1) * 4;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      cr_ = px[i00] * w00 + px[i10] * w10 + px[i01] * w01 + px[i11] * w11;
      cg_ = px[i00 + 1] * w00 + px[i10 + 1] * w10 + px[i01 + 1] * w01 + px[i11 + 1] * w11;
      cb_ = px[i00 + 2] * w00 + px[i10 + 2] * w10 + px[i01 + 2] * w01 + px[i11 + 2] * w11;
    }
    let AWs = TW;
    function atlasSample(bb, fx, fy) { // atlas: crops are padded, so no wrap; clamp inside
      const sx = fx - 0.5 + bb.ox, sy = fy - 0.5 + bb.oy;
      let x0 = Math.floor(sx), y0 = Math.floor(sy); const ax = sx - x0, ay = sy - y0;
      if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x0 > AW - 2) x0 = AW - 2; if (y0 > AH - 2) y0 = AH - 2;
      const i00 = (y0 * AW + x0) * 4, i10 = i00 + 4, i01 = i00 + AW * 4, i11 = i01 + 4;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      cr_ = atlas[i00] * w00 + atlas[i10] * w10 + atlas[i01] * w01 + atlas[i11] * w11;
      cg_ = atlas[i00 + 1] * w00 + atlas[i10 + 1] * w10 + atlas[i01 + 1] * w01 + atlas[i11 + 1] * w11;
      cb_ = atlas[i00 + 2] * w00 + atlas[i10 + 2] * w10 + atlas[i01 + 2] * w01 + atlas[i11 + 2] * w11;
    }
    const AH = D.AH, byId = [];
    for (const bb of blk) byId[bb.id] = bb;
    const identity = S.ma <= 1e-6;
    let re_ = 0, rh_ = 0;
    const EH = D.eh;
    function relief2(fx, fy) { // bilinear elevation + hillshade (interleaved array)
      fx = fx * RW / TW - 0.5; fy = fy * RH / TH - 0.5;
      let x0 = Math.floor(fx), y0 = Math.floor(fy);
      const ax = fx - x0, ay = fy - y0;
      if (y0 < 0) y0 = 0; if (y0 > RH - 2) y0 = RH - 2;
      x0 = ((x0 % RW) + RW) % RW; const x1 = x0 + 1 === RW ? 0 : x0 + 1;
      const i00 = (y0 * RW + x0) * 2, i10 = (y0 * RW + x1) * 2, i01 = i00 + RW * 2, i11 = i10 + RW * 2;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      re_ = EH[i00] * w00 + EH[i10] * w10 + EH[i01] * w01 + EH[i11] * w11;
      rh_ = EH[i00 + 1] * w00 + EH[i10 + 1] * w10 + EH[i01 + 1] * w01 + EH[i11 + 1] * w11;
    }
    // screen -> (app km, world point) for the hand-off; exact, and on a coarse grid (STEP px) for speed
    const MT = [0, 0, 0, 0, 0];
    function mapExact(sx, sy, wx, wy, wz) {
      const lx_ = (sx - Wd / 2) / sH + H.x, ly_ = -(sy - Hd / 2) / sH + H.y;
      let gx, gy;
      if (projU >= 1) { gx = lx_; gy = ly_; } else {
        const a = albFwd(Math.asin(wz) * R2D, Math.atan2(wy, wx) * R2D);
        gx = lerp(a[0], lx_, projU); gy = lerp(a[1], ly_, projU);
      }
      MT[0] = gx; MT[1] = gy; MT[2] = wx; MT[3] = wy; MT[4] = wz;
      if (projU > 0 && !photoOff) {
        const ll = albInv(gx, gy), cl = Math.cos(ll[0] * D2R);
        MT[2] = cl * Math.cos(ll[1] * D2R); MT[3] = cl * Math.sin(ll[1] * D2R); MT[4] = Math.sin(ll[0] * D2R);
      }
    }
    const needMap = projU > 0 || hexA > 0, STEP = 8;
    const GW = Math.ceil(Wd / STEP) + 2, GH = Math.ceil(Hd / STEP) + 2;
    let mOK = null, mGX = null, mGY = null, mWX = null, mWY = null, mWZ = null, mFX = null, mFY = null;
    if (needMap) {
      const n = GW * GH;
      if (!D.mapBuf || D.mapBuf.n !== n) D.mapBuf = { n, ok: new Uint8Array(n), gx: new Float64Array(n), gy: new Float64Array(n), wx: new Float64Array(n), wy: new Float64Array(n), wz: new Float64Array(n), fx: new Float64Array(n), fy: new Float64Array(n) };
      ({ ok: mOK, gx: mGX, gy: mGY, wx: mWX, wy: mWY, wz: mWZ, fx: mFX, fy: mFY } = D.mapBuf);
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
        const id = j * GW + i, sx = i * STEP + 0.5, sy = j * STEP + 0.5;
        const X = (sx - cx) / R, Y = -(sy - cy) / R, r2 = X * X + Y * Y;
        mOK[id] = 0;
        if (r2 > 0.9) continue; // near the limb the map is not smooth: exact per pixel there
        const Z = Math.sqrt(1 - r2);
        mapExact(sx, sy, X * E[0] + Y * N[0] + Z * F[0], X * E[1] + Y * N[1] + Z * F[1], X * E[2] + Y * N[2] + Z * F[2]);
        mGX[id] = MT[0]; mGY[id] = MT[1]; mWX[id] = MT[2]; mWY[id] = MT[3]; mWZ[id] = MT[4]; mOK[id] = 1;
        mFY[id] = (0.5 - Math.asin(clamp(MT[4], -1, 1)) / Math.PI) * D.TH; mFX[id] = (Math.atan2(MT[3], MT[2]) / (2 * Math.PI) + 0.5) * D.TW;
      }
    }
    for (let py = ry0; py < ry1; py++) {
      const Y0 = -(py + 0.5 - cy) / R;
      if (Y0 <= -1.002 || Y0 >= 1.002) continue;
      const half = Math.sqrt(Math.max(0, 1 - Y0 * Y0)) * R + 1.5;
      const xa = Math.max(rx0, Math.floor(cx - half)), xb = Math.min(rx1, Math.ceil(cx + half));
      const row = py * Wd;
      for (let px = xa; px < xb; px++) {
        let X = (px + 0.5 - cx) / R, Y = Y0;
        let r2 = X * X + Y * Y, cov = 1;
        if (r2 >= 1) { cov = 1 - (Math.sqrt(r2) - 1) * R; if (cov <= 0) continue; const s = 0.99999 / Math.sqrt(r2); X *= s; Y *= s; r2 = 0.99998; } else { const e = (1 - Math.sqrt(r2)) * R; if (e < 1) cov = 0.5 + e * 0.5; }
        const Z = Math.sqrt(1 - r2);
        let wx = X * E[0] + Y * N[0] + Z * F[0], wy = X * E[1] + Y * N[1] + Z * F[1], wz = X * E[2] + Y * N[2] + Z * F[2];
        // hand-off: blend the orthographic point towards the app's flat (Albers) view
        let gx = 0, gy = 0, haveG = false, haveFT = false, ftx = 0, fty = 0;
        if (needMap) {
          haveG = true;
          const ci = (px / STEP) | 0, cj = (py / STEP) | 0, n00 = cj * GW + ci;
          if (mOK[n00] && mOK[n00 + 1] && mOK[n00 + GW] && mOK[n00 + GW + 1]) { // smooth map: interpolate the coarse grid
            const fx = (px - ci * STEP) / STEP, fy = (py - cj * STEP) / STEP;
            const a00 = (1 - fx) * (1 - fy), a10 = fx * (1 - fy), a01 = (1 - fx) * fy, a11 = fx * fy;
            const n10 = n00 + 1, n01 = n00 + GW, n11 = n01 + 1;
            gx = mGX[n00] * a00 + mGX[n10] * a10 + mGX[n01] * a01 + mGX[n11] * a11;
            gy = mGY[n00] * a00 + mGY[n10] * a10 + mGY[n01] * a01 + mGY[n11] * a11;
            if (projU > 0) {
              wx = mWX[n00] * a00 + mWX[n10] * a10 + mWX[n01] * a01 + mWX[n11] * a11;
              wy = mWY[n00] * a00 + mWY[n10] * a10 + mWY[n01] * a01 + mWY[n11] * a11;
              wz = mWZ[n00] * a00 + mWZ[n10] * a10 + mWZ[n01] * a01 + mWZ[n11] * a11;
              const l = 1 / Math.sqrt(wx * wx + wy * wy + wz * wz); wx *= l; wy *= l; wz *= l;
            }
            const f0 = mFX[n00], f1 = mFX[n10], f2 = mFX[n01], f3 = mFX[n11];
            if (Math.abs(f0 - f1) + Math.abs(f0 - f2) + Math.abs(f0 - f3) < 100) { // no wrap across the cell
              ftx = f0 * a00 + f1 * a10 + f2 * a01 + f3 * a11; fty = mFY[n00] * a00 + mFY[n10] * a10 + mFY[n01] * a01 + mFY[n11] * a11; haveFT = projU > 0;
            }
          } else {
            mapExact(px + 0.5, py + 0.5, wx, wy, wz);
            gx = MT[0]; gy = MT[1];
            if (projU > 0) { wx = MT[2]; wy = MT[3]; wz = MT[4]; }
          }
        }
        // ---- the app's hexes (looked up first: the photo is skipped where it can no longer be seen)
        let hk = 0, hr = 0, hg = 0, hb = 0, inGrid = false;
        if (hexA > 0 && haveG) {
          const qf = k1 * gx - k2 * gy, rf = k3 * gy, sf = -qf - rf;
          let q = Math.round(qf), rr2 = Math.round(rf); const ss = Math.round(sf);
          const dq = Math.abs(q - qf), dr = Math.abs(rr2 - rf), ds = Math.abs(ss - sf);
          if (dq > dr && dq > ds) q = -rr2 - ss; else if (dr > ds) rr2 = -q - ss;
          const a_ = q - G.qmin, b_ = rr2 - G.rmin;
          let i = -1;
          if (a_ >= 0 && b_ >= 0 && a_ < G.qspan && b_ < G.rspan) i = G.dense[a_ * G.rspan + b_];
          if (i >= 0) {
            inGrid = true;
            const ga = G.col[i * 4 + 3] / 255;
            // hexes flip from photo to game colours in a wave from the south-west (where India came from) to the
            // north-east, slightly ragged, each with a brief edge glow
            const along = clamp(((gx - H.x) * 0.55 + (gy - H.y) * 0.84) / 3400 + 0.5);
            const th = 0.12 + 0.7 * along + 0.06 * hash01(q, rr2, 7);
            const kk = hexA >= 1 ? 1 : sstep(th - 0.05, th + 0.05, hexA);
            if (kk > 0) {
              hr = G.col[i * 4]; hg = G.col[i * 4 + 1]; hb = G.col[i * 4 + 2];
              const pulse = kk * (1 - kk) * 4;
              if (pulse > 0) {
                const ex = Math.max(Math.abs(qf - q), Math.abs(rf - rr2), Math.abs(sf + q + rr2));
                const edge = sstep(0.32, 0.5, ex) * pulse;
                hr = lerp(hr, 255, edge * 0.5); hg = lerp(hg, 236, edge * 0.5); hb = lerp(hb, 170, edge * 0.5);
              }
              hk = kk * ga;
            }
          }
        }
        const skipPhoto = photoOff || hk >= 0.998 || (!inGrid && fogA >= 0.998);
        let r = 0, g = 0, b = 0, alpha = skipPhoto ? 0 : 1;
        if (!skipPhoto) {
          // ---- which block?
          let found = 0, ux = 0, uy = 0, uz = 0, tx = 0, ty = 0, water = false;
          if (identity) { // every block is home (0 Ma): one lookup, texture coordinates from the coarse grid
            if (haveFT) { tx = ftx; ty = fty; } else {
              ty = (0.5 - Math.asin(wz > 1 ? 1 : wz < -1 ? -1 : wz) * invPi) * TH; tx = (Math.atan2(wy, wx) * i2pi + 0.5) * TW;
            }
            const id = mask[(ty < 0 ? 0 : ty > THm ? THm : ty | 0) * TW + (((tx | 0) % TW + TW) % TW)];
            water = (id & 16) !== 0;
            const bid = id & 15;
            if (bid) { found = bid; ux = wx; uy = wy; uz = wz; atlasSample(byId[bid], tx, ty); } else { AWs = TW; sample(earth, TW, TH, tx - 0.5, ty - 0.5); }
            r = cr_; g = cg_; b = cb_;
          } else {
            for (let bi = 0; bi < 3 && !found; bi++) {
              const bb = bi === 0 ? b0 : bi === 1 ? b1 : b2;
              if (wx * bb.cw[0] + wy * bb.cw[1] + wz * bb.cw[2] < bb.cos) continue;
              const M = bb.M;
              const qx = M[0] * wx + M[3] * wy + M[6] * wz, qy = M[1] * wx + M[4] * wy + M[7] * wz, qz = M[2] * wx + M[5] * wy + M[8] * wz;
              const fy = (0.5 - Math.asin(qz > 1 ? 1 : qz < -1 ? -1 : qz) * invPi) * TH, fx = (Math.atan2(qy, qx) * i2pi + 0.5) * TW;
              const id = mask[(fy < 0 ? 0 : fy > THm ? THm : fy | 0) * TW + ((fx | 0) % TW)];
              if ((id & 15) === bb.id) {
                found = bb.id; ux = qx; uy = qy; uz = qz; tx = fx; ty = fy; water = (id & 16) !== 0;
                atlasSample(bb, fx, fy); r = cr_; g = cg_; b = cb_;
              }
            }
            if (!found) {
              const fy = (0.5 - Math.asin(wz > 1 ? 1 : wz < -1 ? -1 : wz) * invPi) * TH, fx = (Math.atan2(wy, wx) * i2pi + 0.5) * TW;
              AWs = TW;
              sample(earth, TW, TH, fx - 0.5, fy - 0.5);
              r = cr_; g = cg_; b = cb_;
              const id = mask[(fy < 0 ? 0 : fy > THm ? THm : fy | 0) * TW + ((fx | 0) % TW)];
              water = (id & 16) !== 0 || (id & 15) !== 0;
              tx = fx; ty = fy;
            }
          }
          // ---- relief
          relief2(tx, ty);
          const e = re_, h = rh_;
          let reliefAmp = 0.42;
          if (found === 1) {
            // before the collision there are no Himalaya / no Tibetan plateau: flatten high ground and its snow
            const hi = sstep(0.12, 0.42, e);
            // rises west to east (the collision closed from the north-west)
            const lonL = tx / TW * 360 - 180, rl = clamp(rise * 1.25 - (lonL - 72) / 24 * 0.25);
            const m = hi * (1 - rl);
            if (m > 0) { // lowland tone, keeping some of the texture's light and dark
              const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 120, f = 0.8 + 0.25 * clamp(lum, 0, 1.6);
              r = lerp(r, 88 * f, m * 0.88); g = lerp(g, 94 * f, m * 0.88); b = lerp(b, 56 * f, m * 0.88);
            }
            reliefAmp *= (1 - 0.85 * m) * (1 + 1.1 * rl * hi);
            if (rl > 0) { const sn = sstep(0.8, 0.95, e) * rl * 0.3; r = lerp(r, 242, sn); g = lerp(g, 246, sn); b = lerp(b, 252, sn); }
          }
          if (found === 1 && (dAmt > 0 || basalt > 0)) {
            const dd = ux * deccan[0] + uy * deccan[1] + uz * deccan[2];
            if (dd > cosDec) {
              const w = sstep(cosDec, 1 - (1 - cosDec) * 0.25, dd);
              if (basalt > 0) { const bs = 1 - 0.22 * w * basalt; r *= bs; g *= bs; b *= bs * 1.02; }
              if (dAmt > 0) {
                const fl = 0.55 + 0.45 * Math.sin(S.t * 23 + hash01(tx * 0.25 | 0, ty * 0.25 | 0) * 6.28);
                const lv = w * dAmt * fl;
                r = lerp(r, 255, lv * 0.7); g = lerp(g, 80, lv * 0.55); b = lerp(b, 20, lv * 0.7);
              }
            }
          }
          if (!water) { const f = 1 + h * reliefAmp * (1 - flat); r *= f; g *= f; b *= f; }
          // ---- lighting (camera space normal = X, Y, Z)
          const nl = X * lx + Y * ly + Z * lz;
          const day = sstep(-0.18, 0.32, nl);
          let lit = 0.05 + day * (0.42 + 0.78 * Math.max(0, nl));
          lit = lerp(lit, 1.0, flat);
          const boost = lerp(1.18, 1, flat);
          r *= lit * boost; g *= lit * boost; b *= lit * boost;
          if (water) {
            const nh = X * Hx + Y * Hy + Z * Hz;
            if (nh > 0.9) { const sp = Math.pow(nh, 90) * 190 * (1 - flat) + Math.pow(nh, 12) * 22 * (1 - flat); r += sp * 0.85; g += sp * 0.92; b += sp; }
          }
          // limb atmosphere (scattering) on the lit side
          const rim = Math.pow(1 - Z, 2.6) * (1 - flat);
          if (rim > 0.002) {
            const a = clamp(rim * (0.25 + 0.95 * day));
            r = lerp(r, 88 * (0.3 + day), a); g = lerp(g, 150 * (0.3 + day), a); b = lerp(b, 255 * (0.3 + day), a);
          }
          alpha = (1 - fogA);
        }
        // ---- composite the app's hex (alpha hk) over the photo (alpha 1 - fogA)
        if (hk > 0) {
          if (skipPhoto) { r = hr; g = hg; b = hb; alpha = hk; } else {
            const ap = alpha * (1 - hk), ao = hk + ap;
            if (ao > 0) { r = (hr * hk + r * ap) / ao; g = (hg * hk + g * ap) / ao; b = (hb * hk + b * ap) / ao; }
            alpha = ao;
          }
        }
        alpha *= cov;
        if (alpha <= 0.002) continue;
        const A = alpha >= 1 ? 255 : (alpha * 255 + 0.5) | 0;
        buf[row + px] = (A << 24) | ((b > 255 ? 255 : b < 0 ? 0 : b) << 16) | ((g > 255 ? 255 : g < 0 ? 0 : g) << 8) | (r > 255 ? 255 : r < 0 ? 0 : r);
      }
    }
    L.g.putImageData(L.img, 0, 0);
    return { canvas: L.c, cx, cy, R, E, N, F };
  }

  // ------------------------------------------------------------------------------------------------ overlays
  function projector(P) { // world unit vector -> [sx, sy, z] in device px
    return (v) => {
      const X = v[0] * P.E[0] + v[1] * P.E[1] + v[2] * P.E[2], Y = v[0] * P.N[0] + v[1] * P.N[1] + v[2] * P.N[2];
      const Z = v[0] * P.F[0] + v[1] * P.F[1] + v[2] * P.F[2];
      return [P.cx + X * P.R, P.cy - Y * P.R, Z];
    };
  }
  function glowPath(ctx, pts, color, widths, k) {
    for (const [w, a] of widths) {
      ctx.strokeStyle = color(a); ctx.lineWidth = w * k;
      ctx.beginPath();
      let on = false;
      for (const p of pts) {
        if (!p || p[2] < 0.02) { on = false; continue; }
        if (!on) { ctx.moveTo(p[0], p[1]); on = true; } else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }
  }

  function render(canvas, tSec, opts = {}) {
    if (!D) throw new Error('SCCDrift.load() first');
    const t = clamp(+tSec || 0, 0, DURATION);
    const ctx = canvas.getContext('2d');
    const Wd = canvas.width, Hd = canvas.height, k = Wd / 1920;
    const S = stateAt(t), E = EVENTS;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
    // backdrop: space, then the app's fog
    if (S.fogA < 1) ctx.drawImage(spaceCanvas(Wd, Hd), 0, 0);
    drawFog(ctx, Wd, Hd, k, S.fogA);
    // atmosphere halo behind the limb
    const P = rasterGlobe(S, Wd, Hd, k);
    const proj = projector(P);
    const atmo = 1 - S.flat;
    if (atmo > 0) {
      ctx.globalCompositeOperation = 'lighter';
      // halo, a little brighter towards the sun (upper left)
      const hx = P.cx - 0.03 * P.R, hy = P.cy - 0.025 * P.R;
      const gr = ctx.createRadialGradient(hx, hy, P.R * 0.95, hx, hy, P.R * 1.17);
      gr.addColorStop(0, 'rgba(70,140,255,0)'); gr.addColorStop(0.2, `rgba(80,150,255,${0.40 * atmo})`);
      gr.addColorStop(0.42, `rgba(50,110,230,${0.13 * atmo})`); gr.addColorStop(0.7, `rgba(30,70,180,${0.04 * atmo})`); gr.addColorStop(1, 'rgba(20,40,120,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(hx, hy, P.R * 1.17, 0, 6.2832); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(P.canvas, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    const india = S.poses[0];
    // wake: luminous trail of the plate behind it (sampled from the plate path)
    if (S.wake > 0 && S.ma < 88) {
      const pts = [];
      const marks = [[8.1, 77.5], [6.0, 80.6], [12.9, 74.8], [24.8, 66.9], [16.0, 81.8]];
      for (const [la, lo] of marks) {
        const local = vec(la, lo), line = [];
        for (let m = 88; m >= S.ma - 0.01; m -= 0.75) line.push(proj(mul(qmat(quatAt(D.B[0].keys, Math.max(m, S.ma))), local)));
        line.push(proj(mul(india, local)));
        pts.push(line);
      }
      for (let j = 0; j < pts.length; j++) {
        const line = pts[j], n = line.length, main = j < 2;
        for (let i = 1; i < n; i++) {
          const a = line[i - 1], b = line[i];
          if (a[2] < 0.03 || b[2] < 0.03) continue;
          const age = 1 - i / n, fade = Math.pow(1 - age, 1.4) * S.wake * sstep(0, 0.25, age + 0.02);
          ctx.strokeStyle = `rgba(90,200,255,${(main ? 0.08 : 0.045) * fade})`; ctx.lineWidth = (main ? 60 : 26) * k * (0.5 + 0.5 * (1 - age));
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          ctx.strokeStyle = `rgba(170,235,255,${(main ? 0.2 : 0.1) * fade})`; ctx.lineWidth = (main ? 3.5 : 2) * k;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
      }
    }
    // rift glow along India's margins (before and just after the break)
    if (S.rift > 0) {
      const fl = 0.85 + 0.15 * Math.sin(t * 17.0);
      for (const poly of D.rift) {
        const pts = poly.map((v) => (v ? proj(mul(india, v)) : null));
        glowPath(ctx, pts, (a) => `rgba(255,120,30,${a * S.rift * fl})`, [[16, 0.10], [7, 0.25], [2.4, 0.85]], k);
      }
    }
    // Deccan: glow over the eruption
    if (S.deccan > 0) {
      const p = proj(mul(india, D.deccanLocal));
      if (p[2] > 0) {
        const fl = 0.8 + 0.2 * Math.sin(t * 29.0) * Math.sin(t * 11.0);
        const rad = 110 * k * (0.6 + 0.4 * S.deccan);
        const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rad);
        gr.addColorStop(0, `rgba(255,140,50,${0.30 * S.deccan * fl})`); gr.addColorStop(0.4, `rgba(230,70,15,${0.14 * S.deccan * fl})`); gr.addColorStop(1, 'rgba(120,20,0,0)');
        ctx.fillStyle = gr; ctx.fillRect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
      }
    }
    // impact: flash, shockwave rings on the sphere, dust
    const ti = t - E.impact;
    if (ti > -0.05 && ti < 4.5) {
      const contact = norm(mul(qmat(quatAt(D.B[0].keys, 50)), D.himLocal));
      const pc = proj(contact);
      if (ti > 0 && ti < 1.4) {
        const a = Math.exp(-ti / 0.22);
        const rad = (220 + 600 * ti) * k;
        const gr = ctx.createRadialGradient(pc[0], pc[1], 0, pc[0], pc[1], rad);
        gr.addColorStop(0, `rgba(255,250,235,${0.95 * a})`); gr.addColorStop(0.25, `rgba(255,200,130,${0.5 * a})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, Wd, Hd);
        ctx.fillStyle = `rgba(255,240,220,${0.18 * Math.exp(-ti / 0.09)})`; ctx.fillRect(0, 0, Wd, Hd);
      }
      if (ti > 0) {
        const u0 = Math.abs(contact[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const ua = norm(cross(contact, u0)), ub = cross(contact, ua);
        for (const [delay, spd, wid] of [[0, 1, 1], [0.18, 0.8, 0.6]]) {
          const tt = ti - delay; if (tt <= 0) continue;
          const rho = (2 + 26 * (1 - Math.exp(-tt / 0.7)) * spd) * D2R, al = Math.exp(-tt / 0.6) * wid;
          if (al < 0.01) continue;
          const pts = [];
          for (let i = 0; i <= 96; i++) {
            const a = i / 96 * 6.2832, c = Math.cos(rho), s = Math.sin(rho);
            pts.push(proj([c * contact[0] + s * (Math.cos(a) * ua[0] + Math.sin(a) * ub[0]), c * contact[1] + s * (Math.cos(a) * ua[1] + Math.sin(a) * ub[1]), c * contact[2] + s * (Math.cos(a) * ua[2] + Math.sin(a) * ub[2])]));
          }
          glowPath(ctx, pts, (a) => `rgba(255,225,170,${a * al})`, [[26, 0.08], [10, 0.22], [3, 0.8]], k);
        }
      }
      // dust (seeded), lifted along the collision front
      if (ti > 0 && ti < 3.6) {
        ctx.globalCompositeOperation = 'source-over';
        const spr = sprite(), r = rng(5150), F = D.front, M = S.poses[0];
        const nP = 240;
        for (let i = 0; i < nP; i++) {
          const fi = r(), delay = r() * 0.7, life = 1.2 + r() * 1.6, ang = (r() - 0.5) * 2.6, sp = 60 + r() * 220, sz = 18 + r() * 60, tone = r();
          const tt = ti - delay; if (tt <= 0 || tt > life) continue;
          const v = F[Math.min(F.length - 1, Math.floor(fi * F.length))];
          const p = proj(mul(M, v)); if (p[2] < 0.05) continue;
          const d = (1 - Math.exp(-tt / 0.9)) * sp * k;
          const x = p[0] + Math.sin(ang) * d, y = p[1] - Math.cos(ang) * d * 0.8 - tt * 12 * k;
          const a = Math.sin(Math.PI * clamp(tt / life)) * 0.22 * (1 - S.flat);
          if (a <= 0.005) continue;
          const s = sz * k * (0.6 + tt * 0.5);
          ctx.globalAlpha = a;
          ctx.filter = 'none';
          ctx.drawImage(spr, x - s / 2, y - s / 2, s, s);
          if (tone < 0.5) { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = a * 0.6; ctx.drawImage(spr, x - s / 2, y - s / 2, s, s); ctx.globalCompositeOperation = 'source-over'; }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // cinematic vignette (fades out as the app's fog takes over; the fog has its own)
    if (opts.vignette !== false && S.fogA < 1) {
      const gr = ctx.createRadialGradient(Wd / 2, Hd / 2, Hd * 0.42, Wd / 2, Hd / 2, Wd * 0.62);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.55 * (1 - S.fogA)})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, Wd, Hd);
    }
    if (opts.fadeIn !== false) {
      const a = 1 - sstep(0, 1.3, t);
      if (a > 0) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, Wd, Hd); }
    }
    ctx.restore();
    return S;
  }

  window.SCCDrift = {
    load, render, duration: DURATION, events: EVENTS, maAt,
    info: () => (D ? { home: D.home, homeCam: D.homeCam, credit: D.json.credit } : null),
  };
})();
