// Trailer overlay runtime. Injected into the app page by capture.cjs.
// window.__trl.set(t, state) renders the overlay for absolute video time t (seconds).
// state = { items: [...], fog: 0..1, black: 0..1, vig: 0..1, flash: 0..1, xf: {opacity} }
(() => {
  const root = document.createElement('div');
  root.id = 'trl';
  root.innerHTML = '<img id="trl-xf" alt=""><div id="trl-vig"></div><canvas id="trl-fog" width="960" height="540"></canvas><div id="trl-dim"></div>' +
    '<div id="trl-bars"><div class="bt"></div><div class="bb"></div></div><div id="trl-items"></div><div id="trl-flash"></div><div id="trl-black"></div><div id="trl-top"></div>';
  document.body.appendChild(root);
  const $ = (id) => document.getElementById(id);
  const flash = $('trl-flash');
  flash.style.cssText = 'background:radial-gradient(ellipse at 50% 48%, rgba(255,244,210,1), rgba(255,220,150,.5) 45%, rgba(255,200,120,0) 80%);opacity:0';

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const eOut = (u) => 1 - Math.pow(1 - clamp(u), 3);
  const eInOut = (u) => { u = clamp(u); return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const esc = (s) => String(s ?? '');

  // ---------------------------------------------------------------- fog (seeded blobs)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blobs = [];
  for (let i = 0; i < 260; i++) {
    const big = i < 70;
    const x = rnd() * 1160 - 100, y = rnd() * 740 - 100;
    const dx = x - 480, dy = y - 300, d = Math.hypot(dx, dy) + 1;
    blobs.push({ x, y, r: big ? 140 + rnd() * 200 : 30 + rnd() * 90, a: big ? .10 + rnd() * .16 : .10 + rnd() * .22,
      ux: dx / d, uy: dy / d, sp: .5 + rnd() * .9, dr: 4 + rnd() * 10, dy: (rnd() - .5) * 3, tone: rnd() });
  }
  const fogC = $('trl-fog'), fx = fogC.getContext('2d');
  function drawFog(amt, t) {
    fx.clearRect(0, 0, 960, 540);
    if (amt <= 0.001) { fogC.style.opacity = 0; return; }
    fogC.style.opacity = 1;
    const k = 1 - amt;
    // base: deep teal haze that thins faster than the cloud wisps
    fx.fillStyle = `rgba(7,22,28,${Math.pow(clamp(amt), 0.7) * .9})`;
    fx.fillRect(0, 0, 960, 540);
    fx.globalCompositeOperation = 'source-over';
    for (const b of blobs) {
      const push = Math.pow(k, 1.4) * 820 * b.sp;
      const x = b.x + b.ux * push + b.dr * t, y = b.y + b.uy * push * .85 + b.dy * t;
      const r = b.r * (1 + k * .6);
      const a = b.a * clamp(amt * 1.4);
      const g = fx.createRadialGradient(x, y, 0, x, y, r);
      const c = b.tone < .35 ? '214,222,220' : b.tone < .75 ? '160,178,182' : '96,120,128';
      g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(.5, `rgba(${c},${a * .5})`); g.addColorStop(1, `rgba(${c},0)`);
      fx.fillStyle = g; fx.beginPath(); fx.arc(x, y, r, 0, 6.2832); fx.fill();
    }
  }

  // ---------------------------------------------------------------- items
  const items = $('trl-items');
  const live = new Map();
  const orn = (cls) => `<div class="trl-orn ${cls}"><span class="ln"></span><span class="dm"></span><span class="ln r"></span></div>`;
  const EMBLEM = `<svg viewBox="-50 -50 100 100" width="92" height="92"><defs><linearGradient id="trlg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff2c4"/><stop offset=".5" stop-color="#e2b45a"/><stop offset="1" stop-color="#8f6020"/></linearGradient></defs>
    <polygon points="0,-46 40,-23 40,23 0,46 -40,23 -40,-23" fill="#0b2a33" stroke="url(#trlg)" stroke-width="4"/>
    <polygon points="0,-30 26,-15 26,15 0,30 -26,15 -26,-15" fill="none" stroke="url(#trlg)" stroke-width="2.5" opacity=".9"/>
    <polygon points="0,-14 12,-7 12,7 0,14 -12,7 -12,-7" fill="url(#trlg)"/></svg>`;

  // ---------------------------------------------------------------- challenge cut (quiz) item types
  // quiz: question card that flips in, then shrinks to a header at it.ts · timer: countdown ring · cand: a candidate
  // ans: the answer reveal (3D title + odometer count + line) · rewind: giant year counter + ruler name
  // fact: rapid-fire fact (3D slam, optional odometer) · burst: gold hex shards exploding in 3D
  // Everything is driven by the overlay time t (no CSS animations), so frames are deterministic under the fake clock.
  const lineHtml = (ls, gold, cls) => ls.map((l, i) => `<div class="${cls}${(Array.isArray(gold) ? gold.includes(i) : i === gold) ? ' trl-gold gold' : ''}">${esc(l)}</div>`).join('');
  const shine = (u, d = 1.2) => `${130 - 160 * clamp(u / d)}% 0, 0 0`;
  const stepAt = (steps, t) => { let cur = steps[0]; for (const s of steps) if (t >= s[0]) cur = s; return cur; };
  const eBack = (u, k = 1.7) => { u = clamp(u); const c3 = k + 1; return 1 + c3 * Math.pow(u - 1, 3) + k * Math.pow(u - 1, 2); };
  const HEXCLIP = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
  // odometer: one 3D drum (ten faces round the X axis) per digit; v is the current value
  function odoBuild(host, target, dec) {
    const s = target.toLocaleString('en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
    let k = s.replace(/[^0-9]/g, '').length - 1 - (dec || 0);
    host.innerHTML = [...s].map((ch) => {
      if (!/[0-9]/.test(ch)) return `<span class="qz-osep">${esc(ch)}</span>`;
      const faces = Array.from({ length: 10 }, (_, d) => `<span class="qz-of" style="transform:rotateX(${-36 * d}deg) translateZ(var(--R))">${d}</span>`).join('');
      return `<span class="qz-oc" data-k="${k--}"><span class="qz-od">${faces}</span></span>`;
    }).join('');
  }
  function odoSet(host, v, vPrev) {
    const kMin = Math.min(...[...host.querySelectorAll('.qz-oc')].map((x) => +x.dataset.k));
    host.querySelectorAll('.qz-oc').forEach((c) => {
      const k = +c.dataset.k, P = Math.pow(10, k), U = Math.pow(10, kMin), pk = v / P, base = Math.floor(pk + 1e-9);
      // a column rolls only while every lower digit is 9 and the lowest (continuous) column passes 9 -> 0
      const pos = k === kMin ? pk : base + clamp((v - base * P - (P - U)) / U);
      c.firstChild.style.transform = `translateZ(calc(-1 * var(--R))) rotateX(${pos * 36}deg)`;
      const speed = Math.abs(v - vPrev) * 30 / Math.pow(10, k);           // digits per second
      c.style.filter = speed > 12 ? `blur(${Math.min(3, speed / 25)}px)` : '';
      c.style.opacity = v + 1e-9 >= Math.pow(10, k) || k === 0 ? 1 : 0.32;  // leading zeros dimmed
    });
  }
  const stepLerp = (pts, t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a); } return pts[pts.length - 1][1]; };
  const countVal = (c, t, t1) => c.from + (c.to - c.from) * eOut(clamp((t - t1) / (c.tc || 1.2)));
  const QZ = {
    quiz: {
      build(el, it) {
        el.className = 'trl-quiz';
        el.innerHTML = `<div class="bd"></div><div class="qz-hb"></div><div class="qz-qb">${it.kick ? `<div class="qz-qk">${esc(it.kick)}</div>` : ''}${lineHtml(it.lines, it.goldLine, 'qz-ql')}</div>`;
        if (it.size) el.querySelectorAll('.qz-ql').forEach((q) => (q.style.fontSize = it.size + 'px'));
        if (it.sizes) el.querySelectorAll('.qz-ql').forEach((q, i) => { if (it.sizes[i]) q.style.fontSize = it.sizes[i] + 'px'; });
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t;
        el.style.opacity = it.cutOut ? (r > 0 ? clamp(u / .05) : 0) : Math.min(clamp(u / .05), eInOut(r / .25));
        const qb = el.querySelector('.qz-qb');
        const sh = it.ts != null ? eInOut((t - it.ts) / .4) : 0;
        const h = qb.offsetHeight || 300, s = 1 - (1 - (it.small || .58)) * sh;
        const ty = (36 + h * s / 2 - innerHeight / 2) * sh;
        qb.style.transform = `translateY(${ty}px) scale(${s})`;
        el.querySelector('.bd').style.opacity = 1 - sh;
        el.querySelector('.qz-hb').style.opacity = sh;
        el.querySelectorAll('.qz-ql').forEach((q, i) => {
          const w = (u - .08 - i * .16) / .5, v = eBack(w, 1.4), o = clamp(w * 3);
          q.style.opacity = o;
          q.style.transform = `perspective(1100px) rotateX(${(1 - v) * -100}deg) translateZ(${(1 - clamp(w)) * 120}px)`;
          if (q.classList.contains('gold')) q.style.backgroundPosition = shine(u - .45, 1.0);
        });
        const k = el.querySelector('.qz-qk'); if (k) { const v = eOut(u / .35); k.style.opacity = v; k.style.letterSpacing = (.6 - .2 * v) + 'em'; }
      },
    },
    timer: {
      build(el, it) {
        el.className = 'trl-timer';
        el.innerHTML = `<svg viewBox="0 0 200 200" width="200" height="200"><circle cx="100" cy="100" r="86" class="qz-tr0"/><circle cx="100" cy="100" r="86" class="qz-tr1"/></svg><div class="qz-tn"></div>`;
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t;
        el.style.opacity = it.cutOut ? (r > 0 ? clamp(u / .08) : 0) : Math.min(clamp(u / .08), eInOut(r / .2));
        const cur = stepAt(it.steps, t);
        const tn = el.querySelector('.qz-tn');
        if (tn.dataset.cur !== cur[1]) { tn.textContent = cur[1]; tn.dataset.cur = cur[1]; }
        const pv = eBack((t - cur[0]) / .3, 2);
        tn.style.transform = `perspective(600px) rotateY(${(1 - pv) * 120}deg) scale(${1.25 - .25 * clamp(pv)})`;
        const C = 2 * Math.PI * 86, p = clamp((t - it.t0) / (it.t1 - it.t0));
        const ring = el.querySelector('.qz-tr1');
        ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C * p;
        el.style.transform = `scale(${1 + .08 * (1 - eOut((t - cur[0]) / .2))})`;
      },
    },
    cand: {
      build(el, it) {
        el.className = 'trl-cand';
        el.innerHTML = `<div class="bd"></div><div class="qz-ct trl-gold">${esc(it.text)}</div>${it.sub ? `<div class="qz-cs">${esc(it.sub)}</div>` : ''}`;
        if (it.size) el.querySelector('.qz-ct').style.fontSize = it.size + 'px';
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t, v = eBack(u / .32, 1.6);
        el.style.opacity = r > 0 ? clamp(u / .04) : 0;
        const ct = el.querySelector('.qz-ct');
        ct.style.transform = `perspective(900px) rotateX(${(1 - v) * 75}deg) scale(${1.45 - .45 * v})`;
        ct.style.filter = `blur(${(1 - clamp(u / .2)) * 6}px) drop-shadow(0 4px 14px rgba(0,0,0,.9))`;
        ct.style.backgroundPosition = shine(u - .05, .55);
        const cs = el.querySelector('.qz-cs'); if (cs) cs.style.opacity = eOut((u - .08) / .2);
      },
    },
    ans: {
      build(el, it) {
        el.className = 'trl-ans ' + (it.pos || 'l');
        el.innerHTML = `<div class="bd"></div><div class="qz-ab"><div class="qz-ak">${esc(it.kick || 'ANSWER')}</div><div class="qz-at trl-gold">${esc(it.title)}</div>` +
          `${it.l1 != null || it.count ? `<div class="qz-a1${it.count && it.count.odo ? ' odo' : ''}"></div>` : ''}${it.l2 ? `<div class="qz-a2">${it.l2}</div>` : ''}</div>`;
        if (it.size) el.querySelector('.qz-at').style.fontSize = it.size + 'px';
        if (it.kickSize) { const k = el.querySelector('.qz-ak'); k.style.fontSize = it.kickSize + 'px'; k.style.color = '#cfe9e2'; }
        const c = it.count, a1 = el.querySelector('.qz-a1');
        if (c && c.odo) { a1.innerHTML = `${c.prefix ? `<span>${esc(c.prefix)}</span>` : ''}<span class="qz-odo"></span>${c.big ? `<span class="qz-big">${esc(c.big.trim())}</span>` : ''}<span class="qz-unit">${esc(c.suffix || '')}</span>`; odoBuild(a1.querySelector('.qz-odo'), c.to, c.dec); }
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t;
        el.style.opacity = it.cutOut ? (r > 0 ? clamp(u / .05) : 0) : Math.min(clamp(u / .05), eInOut(r / .3));
        const at = el.querySelector('.qz-at'), s = eBack(u / .5, 1.5);
        at.style.transform = `perspective(1300px) rotateY(${(1 - s) * -85}deg) scale(${1.3 - .3 * clamp(u / .35)})`;
        at.style.filter = `blur(${(1 - clamp(u / .25)) * 8}px) drop-shadow(0 6px 22px rgba(0,0,0,.9))`;
        at.style.opacity = clamp(u / .08);
        at.style.backgroundPosition = shine(u - .3, 1.0);
        const k = el.querySelector('.qz-ak'); const kv = eOut(u / .3); k.style.opacity = kv; k.style.letterSpacing = (it.kickSize ? .3 - .18 * kv : .7 - .25 * kv) + 'em';
        const a1 = el.querySelector('.qz-a1');
        if (a1) {
          const t1 = it.t1a ?? it.t0 + .45, v = eBack((t - t1) / .4, 1.3);
          a1.style.opacity = clamp((t - t1) / .1);
          a1.style.transform = `perspective(900px) rotateX(${(1 - v) * -70}deg)`;
          const c = it.count;
          if (c && c.odo) odoSet(a1.querySelector('.qz-odo'), countVal(c, t, t1), countVal(c, t - 1 / 30, t1));
          else if (c) a1.textContent = (c.prefix || '') + countVal(c, t, t1).toLocaleString('en-US', { minimumFractionDigits: c.dec || 0, maximumFractionDigits: c.dec || 0 }) + (c.suffix || '');
          else if (a1.dataset.done !== '1') { a1.innerHTML = it.l1; a1.dataset.done = '1'; }
        }
        const a2 = el.querySelector('.qz-a2');
        if (a2) { const v = eOut((t - (it.t2 ?? it.t0 + 1.6)) / .4); a2.style.opacity = v; a2.style.transform = `translateY(${(1 - v) * 14}px)`; }
      },
    },
    rewind: {
      build(el, it) {
        el.className = 'trl-rewind' + (it.pos ? ' ' + it.pos : '');
        el.innerHTML = `<div class="bd"></div>${it.kick ? `<div class="qz-rk">${esc(it.kick)}</div>` : ''}<div class="qz-ry trl-gold"></div><div class="qz-rn"></div>`;
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t;
        el.style.opacity = Math.min(clamp(u / .1), it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .3));
        const cur = stepAt(it.steps, t);
        const ry = el.querySelector('.qz-ry'), rn = el.querySelector('.qz-rn');
        if (ry.dataset.cur !== cur[1]) { ry.textContent = cur[1]; ry.dataset.cur = cur[1]; rn.textContent = cur[2] || ''; const kk = el.querySelector('.qz-rk'); if (kk && cur.length > 3) kk.textContent = cur[3]; }
        const pv = eOut((t - cur[0]) / .1);
        const before = it.steps[it.steps.indexOf(cur) - 1], quick = before && cur[0] - before[0] < .35;      // numbers that run do not turn over: no flicker
        ry.style.transform = quick ? `scale(${1.04 - .04 * pv})` : `perspective(1000px) rotateX(${(1 - pv) * 70}deg) scale(${1.12 - .12 * pv})`;
        const was = it.steps[it.steps.indexOf(cur) - 1];
        rn.style.opacity = was && was[2] === cur[2] ? 1 : eOut((t - cur[0]) / .08);      // words that stay do not blink with the number
        const k = el.querySelector('.qz-rk'); if (k) k.style.opacity = eOut(u / .3);
      },
    },
    fact: {
      build(el, it) {
        el.className = 'trl-fact ' + (it.pos || 'bc');
        el.innerHTML = `<div class="bd"></div>${it.kick ? `<div class="qz-fk">${esc(it.kick)}</div>` : ''}<div class="qz-fw">${it.count ? '<span class="qz-odo qz-fodo"></span>' : esc(it.text).split('<br>').map((l, i, a) => `<div class="qz-ft trl-gold"${a[1] ? ' style="display:table;margin:0 auto"' : ''}>${l}</div>`).join('')}</div>${it.sub ? `<div class="qz-fs">${esc(it.sub)}</div>` : ''}`;
        if (it.size) el.querySelector('.qz-fw').style.fontSize = it.size + 'px';
        if (it.count) odoBuild(el.querySelector('.qz-odo'), it.count.to, it.count.dec);
      },
      update(el, it, t) {
        const u = t - it.t0, r = it.t1 - t, v = eBack(u / .38, 1.6);
        el.style.opacity = r > 0 ? clamp(u / .04) : 0;
        const fw = el.querySelector('.qz-fw');
        fw.style.transform = `perspective(1000px) rotateX(${(1 - v) * -90}deg) scale(${1.3 - .3 * clamp(u / .3)})`;
        fw.style.opacity = clamp(u / .1);
        for (const ft of el.querySelectorAll('.qz-ft')) { ft.style.backgroundPosition = shine(u - .1, .7); ft.style.filter = `blur(${(1 - clamp(u / .2)) * 6}px) drop-shadow(0 4px 14px rgba(0,0,0,.9))`; }
        if (it.count) { const c = it.count, t1 = it.t0 + (c.delay || .15); odoSet(el.querySelector('.qz-odo'), countVal(c, t, t1), countVal(c, t - 1 / 30, t1)); }
        const fs = el.querySelector('.qz-fs'); if (fs) { const w = eOut((u - .14) / .25); fs.style.opacity = w; fs.style.transform = `translateY(${(1 - w) * 12}px)`; }
        const fk = el.querySelector('.qz-fk'); if (fk) fk.style.opacity = eOut(u / .2);
      },
    },
    drift: {
      build(el, it) {
        el.className = 'trl-drift';
        el.innerHTML = '<canvas width="1920" height="1080"></canvas>';
      },
      update(el, it, t) {
        const fade = it.fade ? stepLerp(it.fade, t) : 1;
        el.style.opacity = fade;
        const D = window.SCCDrift;
        if (!D || fade <= 0) return;
        const td = it.from + (t - it.t0) * (it.rate || 1);        // drift-time = video-time mapped through the shot's rate
        return D.render(el.firstChild, Math.max(0, td), it.opts || {});
      },
    },
    burst: {
      build(el, it) {
        el.className = 'trl-burst';
        el.style.left = it.x + 'px'; el.style.top = it.y + 'px';
        let sd = it.seed || 11; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        el._p = Array.from({ length: it.n || 34 }, () => ({ a: rr() * Math.PI * 2, d: (0.45 + rr() * 0.75) * (it.power || 620), z: (rr() - .3) * 700,
          s: 18 + rr() * 46, ax: rr() - .5, ay: rr() - .5, az: rr() - .5, spin: (rr() > .5 ? 1 : -1) * (300 + rr() * 520), l: 0.55 + rr() * 0.5, tone: rr() }));
        el.innerHTML = '<div class="qz-ring"></div>' + el._p.map((p) => `<div class="qz-shard${p.tone < .3 ? ' dk' : ''}" style="width:${p.s}px;height:${p.s * 1.1547}px;margin:${-p.s * .577}px 0 0 ${-p.s / 2}px"></div>`).join('');
      },
      update(el, it, t) {
        const u = t - it.t0;
        el.style.opacity = u >= 0 ? 1 : 0;
        el.querySelectorAll('.qz-shard').forEach((sh, i) => {
          const p = el._p[i], w = clamp(u / p.l), e = eOut(w);
          const x = Math.cos(p.a) * p.d * e, y = Math.sin(p.a) * p.d * e * .75 + 160 * w * w;
          sh.style.transform = `translate3d(${x}px, ${y}px, ${p.z * e}px) rotate3d(${p.ax}, ${p.ay}, ${p.az}, ${p.spin * e}deg) scale(${1 - .35 * w})`;
          sh.style.opacity = w >= 1 ? 0 : Math.min(1, (1 - w) * 1.6);
        });
        const ring = el.querySelector('.qz-ring'), rw = clamp(u / .55);
        ring.style.transform = `translate(-50%, -50%) scale(${.15 + eOut(rw) * 2.2})`; ring.style.opacity = rw >= 1 ? 0 : (1 - rw) * .9;
      },
    },
  };

  // rewind cut: 'roll' = words that build up one by one and stay (a kicker, rows of words, then an optional final line);
  // 'pins' = gold markers with names, placed on the map at map coordinates (projected with the frame's camera, st.cam)
  let CAM = null;
  QZ.roll = {
    build(el, it) {
      el.className = 'trl-roll ' + (it.pos || 'c');
      const per = it.perRow || it.words.length, rows = [];
      for (let i = 0; i < it.words.length; i += per) rows.push(it.words.slice(i, i + per).map((w, j) => [w, i + j]));
      el.innerHTML = `<div class="bd"></div>${it.kick ? `<div class="rl-k">${esc(it.kick)}</div>` : ''}` +
        rows.map((r) => `<div class="rl-row">${r.map(([w, i]) => `${r[0][1] !== i ? `<span class="rl-sep" data-i="${i}">◆</span>` : ''}<span class="rl-w" data-i="${i}">${esc(w)}</span>`).join('')}</div>`).join('') +
        (it.final ? `<div class="rl-f trl-gold">${esc(it.final)}</div>` : '');
      if (it.size) el.querySelectorAll('.rl-row').forEach((r) => (r.style.fontSize = it.size + 'px'));
      if (it.finalSize) el.querySelector('.rl-f').style.fontSize = it.finalSize + 'px';
    },
    update(el, it, t) {
      const u = t - it.t0, r = it.t1 - t;
      el.style.opacity = Math.min(clamp(u / .08), it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .3));
      const k = el.querySelector('.rl-k'); if (k) { const v = eOut(u / .4); k.style.opacity = v; k.style.letterSpacing = (.6 - .2 * v) + 'em'; }
      el.querySelectorAll('.rl-w').forEach((w) => {
        const tw = it.tw[+w.dataset.i], v = eBack((t - tw) / .3, 1.6), o = clamp((t - tw) / .06);
        w.style.opacity = o; w.style.transform = `perspective(800px) rotateX(${(1 - v) * -80}deg) scale(${1.25 - .25 * clamp((t - tw) / .25)})`;
        w.style.filter = `blur(${(1 - clamp((t - tw) / .18)) * 5}px)`;
        w.style.color = t - tw < .35 ? '#fff6d8' : '';
      });
      el.querySelectorAll('.rl-sep').forEach((sp) => (sp.style.opacity = clamp((t - it.tw[+sp.dataset.i]) / .1)));
      const f = el.querySelector('.rl-f');
      if (f) {
        const v = eBack((t - it.tf) / .45, 1.5);
        f.style.opacity = clamp((t - it.tf) / .08);
        f.style.transform = `perspective(1100px) rotateX(${(1 - v) * -90}deg) scale(${1.3 - .3 * clamp((t - it.tf) / .35)})`;
        f.style.backgroundPosition = shine(t - it.tf - .1, .9);
      }
    },
  };
  QZ.pins = {
    build(el, it) {
      el.className = 'trl-pins';
      el.innerHTML = `${it.kick ? `<div class="pn-k">${esc(it.kick)}</div>` : ''}` + it.pins.map((p, i) =>
        `<div class="pn ${p.side || 'r'}" data-i="${i}">${it.back ? '<span class="pn-b"></span>' : ''}<span class="pn-ring"></span><span class="pn-hex"></span><span class="pn-l trl-gold" style="${p.lx ? `margin-left:${p.lx}px;` : ''}${it.size ? `font-size:${it.size}px` : ''}">${esc(p.label)}</span></div>`).join('');
    },
    update(el, it, t) {
      const u = t - it.t0, r = it.t1 - t;
      el.style.opacity = Math.min(clamp(u / .08), it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .25));
      const k = el.querySelector('.pn-k'); if (k) k.style.opacity = eOut(u / .3);
      const cam = CAM || [0, 0, 1];
      el.querySelectorAll('.pn').forEach((pe) => {
        const p = it.pins[+pe.dataset.i], w = t - p.t;
        const x = innerWidth / 2 + (p.x - cam[0]) * cam[2], y = innerHeight / 2 - (p.y - cam[1]) * cam[2];
        pe.style.left = x + 'px'; pe.style.top = y + 'px';
        pe.style.opacity = clamp(w / .05);
        const v = eBack(w / .35, 2.2);
        pe.querySelector('.pn-hex').style.transform = `translate(-50%, -50%) scale(${w < 0 ? 0 : v})`;
        const ring = pe.querySelector('.pn-ring'), rw = clamp(w / .6);
        ring.style.transform = `translate(-50%, -50%) scale(${.3 + eOut(rw) * 2.4})`; ring.style.opacity = w < 0 || rw >= 1 ? 0 : (1 - rw) * .9;
        const l = pe.querySelector('.pn-l'), lv = eOut((w - .04) / .3);
        l.style.opacity = clamp((w - .04) / .12);
        l.style.transform = pe.classList.contains('u') || pe.classList.contains('d') ? `translate(-50%, ${-50 + (1 - lv) * 40}%) scale(${1.2 - .2 * lv})`
          : `translate(${(pe.classList.contains('l') ? 1 : -1) * (1 - lv) * 30}px, -50%) scale(${1.2 - .2 * lv})`;
        l.style.backgroundPosition = shine(w - .05, .8);
      });
    },
  };

  // challenge cut: hex-tile flip transition (st.xf.mode === 'hex') and the map's 3D tabletop tilt (st.tilt)
  let hexEl = null, mapTilted = false;
  function hexTiles(xf) {
    if (!hexEl) {
      hexEl = document.createElement('div'); hexEl.id = 'trl-hexx';
      const w = 160, h = w * 1.1547, tiles = [];
      for (let r = -1; r * h * .75 < 1080 + h; r++) for (let c = -1; c * w < 1920 + w; c++) {
        const x = c * w + (r & 1 ? w / 2 : 0), y = r * h * .75;
        const d = Math.hypot(x + w / 2 - 960, (y + h / 2 - 540) * 1.25) / 1150;
        tiles.push(`<div class="qz-hex" data-d="${d.toFixed(3)}" style="left:${x}px;top:${y}px;width:${w + 2}px;height:${h + 2}px;background-position:${-x}px ${-y}px"></div>`);
      }
      hexEl.innerHTML = tiles.join('');
      $('trl').insertBefore(hexEl, $('trl-items'));
    }
    hexEl.style.display = 'block';
    hexEl.style.setProperty('--xf', `url("${xf.src}")`);
    const u = clamp(xf.u);
    hexEl.querySelectorAll('.qz-hex').forEach((tl) => {
      const a = clamp((u - (+tl.dataset.d) * .5) / .42), e = eInOut(a);
      tl.style.transform = `perspective(900px) rotateY(${e * 180}deg) scale(${1 - .18 * Math.sin(Math.PI * a)})`;
      tl.style.filter = a > 0 && a < 1 ? `brightness(${1 + .9 * Math.sin(Math.PI * a)})` : '';
      tl.style.visibility = a >= 1 ? 'hidden' : 'visible';
    });
  }
  function mapTilt(st) {
    const m = document.getElementById('map'); if (!m) return;
    if (st.tilt || st.tiltZ) {
      const a = st.tilt || 0, z = st.tiltZ || 0;
      m.style.transformOrigin = '50% 62%';
      m.style.transform = `perspective(1600px) rotateX(${a}deg) rotateZ(${z}deg) scale(${1 + a / 70})`;
      mapTilted = true;
    } else if (mapTilted) { m.style.transform = ''; m.style.transformOrigin = ''; mapTilted = false; }
  }

  function build(it) {
    const el = document.createElement('div');
    if (it.type === 'card') {
      el.className = 'trl-card';
      el.innerHTML = `<div class="bd"></div>${it.kick ? `<div class="kick">${esc(it.kick)}</div>` : ''}${orn('orn-top')}
        <div class="title trl-gold ${it.small ? 'small' : ''}">${esc(it.title)}</div>${orn('orn-bot')}
        ${it.sub ? `<div class="sub">${esc(it.sub)}</div>` : ''}`;
    } else if (it.type === 'cap') {
      el.className = 'trl-cap' + (it.ui ? ' ui' : '') + (it.big ? ' big' : '');
      if (it.bottom != null) el.style.bottom = it.bottom + 'px';
      el.innerHTML = `<div class="rule"></div><div class="rule b"></div><div class="bar"></div>
        ${it.k ? `<div class="k">${esc(it.k)}</div>` : ''}<div class="t trl-gold">${esc(it.t)}</div>${(it.s || it.subs) ? `<div class="s">${it.s || ''}</div>` : ''}`;
    } else if (it.type === 'hook') {
      el.className = 'trl-hook';
      el.innerHTML = '<div class="bd"></div>' + it.lines.map((ln) => `<div class="ln ${ln.cls || ''}">${ln.words.map((w) => `<span class="w">${esc(w)}</span>`).join(' ')}</div>`).join('');
    } else if (it.type === 'line') {
      el.className = 'trl-line';
      el.innerHTML = `<div class="bd"></div>${it.lines.map((l, i) => `<div class="tl ${i === it.goldLine ? 'trl-gold gold' : ''}"${it.size && i !== it.goldLine ? ` style="font-size:${it.size}px"` : it.goldSize && i === it.goldLine ? ` style="font-size:${it.goldSize}px"` : ''}>${esc(l)}</div>`).join('')}`;
    } else if (it.type === 'ticker') {
      el.className = 'trl-ticker';
      el.innerHTML = `<div class="tk trl-gold"></div>${it.label ? `<div class="tkl">${esc(it.label)}</div>` : ''}`;
    } else if (it.type === 'word') {
      el.className = 'trl-word ' + (it.pos || 'bc');
      el.innerHTML = `<div class="wt trl-gold">${esc(it.text)}</div>${it.sub ? `<div class="ws">${esc(it.sub)}</div>` : ''}`;
    } else if (it.type === 'count') {
      el.className = 'trl-count ' + (it.pos || 'c');
      el.innerHTML = `<div class="bd"></div>${it.kick ? `<div class="ck">${esc(it.kick)}</div>` : ''}<div class="cn trl-gold"></div>${it.label ? `<div class="cl">${it.label}</div>` : ''}${it.src ? `<div class="cs">${esc(it.src)}</div>` : ''}`;
    } else if (it.type === 'end') {
      el.className = 'trl-end';
      const words = it.tag.map((w, i) => `${i ? '<span class="sep">◆</span>' : ''}<span class="w">${esc(w)}</span>`).join('');
      el.innerHTML = `<div class="bd"></div><div class="emb">${EMBLEM}</div>
        <div class="title trl-gold">${esc(it.title)}</div>${orn('orn-mid')}<div class="tag">${words}</div>
        ${it.cta ? `<div class="cta">${it.cta}</div>` : ''}
        <div class="credits">${(it.credits || []).map((c) => `<div class="cl">${c}</div>`).join('')}</div>`;
      if (it.noEmblem) el.querySelector('.emb').style.display = 'none';
      if (it.noBd) el.querySelector('.bd').style.display = 'none';
      if (it.creditsPx) el.querySelector('.credits').style.fontSize = it.creditsPx + 'px';
      if (it.tagPx) el.querySelector('.tag').style.fontSize = it.tagPx + 'px';
      if (it.titlePx) el.querySelector('.title').style.fontSize = it.titlePx + 'px';
      if (it.bdLight) el.querySelector('.bd').style.background = 'radial-gradient(ellipse 46% 22% at 50% 50%, rgba(3,14,19,.72) 0%, rgba(3,14,19,.35) 60%, rgba(3,14,19,0) 100%)';
    } else if (QZ[it.type]) QZ[it.type].build(el, it);
    if (it.dx || it.dy) el.style.translate = `${it.dx || 0}px ${it.dy || 0}px`;
    if (it.noBd) { const b = el.querySelector('.bd'); if (b) b.style.display = 'none'; }
    if (it.bdH) { const b = el.querySelector('.bd'); if (b) b.style.height = it.bdH + 'px'; }
    if (it.scrim) { const b = el.querySelector('.bd'); if (b) b.style.background = it.scrim; }
    (it.overBlack ? $('trl-top') : items).appendChild(el);   // rewind cut: text that stays visible on a black screen
    return el;
  }

  function update(it, el, t) {
    const u = t - it.t0, r = it.t1 - t;
    if (it.type === 'card') {
      const fin = eOut(u / 1.1), fout = eInOut(r / .7);
      el.style.opacity = Math.min(fin, fout);
      const title = el.querySelector('.title');
      title.style.letterSpacing = (0.34 - 0.2 * fin) + 'em';
      title.style.paddingLeft = (0.34 - 0.2 * fin) + 'em';
      title.style.transform = `scale(${1.05 - .05 * fin}) translateY(${(1 - fout) * -14}px)`;
      title.style.filter = `blur(${(1 - fin) * 9 + (1 - fout) * 6}px) drop-shadow(0 4px 14px rgba(0,0,0,.85))`;
      title.style.backgroundPosition = `${130 - 160 * clamp((u - .3) / 1.8)}% 0, 0 0`;
      const w = eOut((u - .25) / 1.2) * 300;
      el.querySelectorAll('.trl-orn .ln').forEach((l) => (l.style.width = w + 'px'));
      el.querySelectorAll('.trl-orn .dm').forEach((d) => (d.style.opacity = eOut((u - .2) / .6)));
      const sub = el.querySelector('.sub'); if (sub) { const s = eOut((u - .45) / .9); sub.style.opacity = s; sub.style.transform = `translateY(${(1 - s) * 14}px)`; }
      const k = el.querySelector('.kick'); if (k) { const s = eOut((u - .1) / .9); k.style.opacity = s; k.style.letterSpacing = (0.8 - .25 * s) + 'em'; }
    } else if (it.type === 'cap') {
      const fin = eOut(u / (it.quick ? .28 : .45)), fout = it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .35);
      el.style.opacity = Math.min(clamp(u / .12), fout);
      el.style.clipPath = `inset(-20px ${(1 - fin) * 100}% -20px -20px)`;
      el.style.transform = `translateX(${(1 - fin) * -30}px)`;
      const tt = el.querySelector('.t');
      if (it.titles) {
        let cur = it.titles[0]; for (const tb of it.titles) if (t >= tb[0]) cur = tb;
        if (tt.dataset.cur !== cur[1]) { tt.innerHTML = cur[1]; tt.dataset.cur = cur[1]; }
        const pv = eOut((t - cur[0]) / .16);
        tt.style.transform = `scale(${1.12 - .12 * pv})`; tt.style.transformOrigin = 'left center';
      }
      tt.style.backgroundPosition = `${130 - 160 * clamp((u - .15) / 1.4)}% 0, 0 0`;
      const s = el.querySelector('.s');
      if (s && it.subs) {
        let cur = it.subs[0]; for (const sb of it.subs) if (t >= sb[0]) cur = sb;
        if (s.dataset.cur !== cur[1]) { s.innerHTML = cur[1]; s.dataset.cur = cur[1]; }
        const v = eOut((t - Math.max(cur[0], it.t0 + .2)) / .3);
        s.style.opacity = v; s.style.transform = `translateY(${(1 - v) * 10}px)`;
      } else if (s) s.style.opacity = eOut((u - (it.quick ? .08 : .2)) / (it.quick ? .3 : .5));
    } else if (it.type === 'hook') {
      el.style.opacity = it.cutOut ? 1 : eInOut(r / .3);
      const ws = el.querySelectorAll('.w'); let i = 0;
      it.lines.forEach((ln) => ln.t.forEach((tw) => {
        const v = eOut((t - tw) / (ln.cls === 'big' ? .22 : .18)); const w = ws[i++];
        w.style.opacity = clamp((t - tw) / .06);
        w.style.transform = ln.cls === 'big' ? `scale(${1.6 - .6 * v})` : `translateY(${(1 - v) * 26}px)`;
        w.style.filter = `blur(${(1 - v) * (ln.cls === 'big' ? 10 : 4)}px)`;
      }));
      const big = el.querySelector('.big'); if (big) big.style.backgroundPosition = `${130 - 160 * clamp((t - it.lines[it.lines.length - 1].t[0] - .1) / 1.0)}% 0, 0 0`;
    } else if (it.type === 'line') {
      // slow suspense line: long fade-in, letter-spacing settles, hold, fade-out
      const fi = it.fin || 1.0, fo = it.fout || .7;
      const vin = eOut(u / fi), vout = it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / fo);
      el.style.opacity = Math.min(vin, vout);
      el.querySelectorAll('.tl').forEach((tl, i) => {
        const d = (it.stagger || 0) * i, v = eOut((u - d) / fi);
        tl.style.opacity = clamp((u - d) / (fi * .7));
        tl.style.letterSpacing = (0.32 - 0.2 * v) + 'em'; tl.style.paddingLeft = (0.32 - 0.2 * v) + 'em';
        tl.style.filter = `blur(${(1 - v) * 8}px)` + (tl.classList.contains('gold') ? ' drop-shadow(0 6px 22px rgba(0,0,0,.9))' : '');
        if (tl.classList.contains('gold')) tl.style.backgroundPosition = `${130 - 160 * clamp((u - d - .3) / 1.6)}% 0, 0 0`;
      });
    } else if (it.type === 'ticker') {
      let cur = it.steps[0]; for (const st of it.steps) if (t >= st[0]) cur = st;
      const tk = el.querySelector('.tk');
      if (tk.dataset.cur !== cur[1]) { tk.textContent = cur[1]; tk.dataset.cur = cur[1]; }
      const pv = eOut((t - cur[0]) / .09);
      tk.style.transform = `scale(${1.14 - .14 * pv})`;
      el.style.opacity = Math.min(clamp(u / .1), it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .3));
      const l = el.querySelector('.tkl'); if (l) l.style.opacity = eOut((u - .2) / .5);
    } else if (it.type === 'word') {
      const v = eOut(u / .16);
      el.style.opacity = it.cutOut ? (r > 0 ? clamp(u / .04) : 0) : Math.min(clamp(u / .04), eInOut(r / .15));
      const wt = el.querySelector('.wt');
      wt.style.transform = `scale(${1.35 - .35 * v})`; wt.style.letterSpacing = (0.3 - .18 * v) + 'em'; wt.style.paddingLeft = (0.3 - .18 * v) + 'em';
      wt.style.filter = `blur(${(1 - v) * 6}px) drop-shadow(0 4px 14px rgba(0,0,0,.9))`;
      wt.style.backgroundPosition = `${130 - 160 * clamp(u / .7)}% 0, 0 0`;
      const ws = el.querySelector('.ws'); if (ws) ws.style.opacity = eOut((u - .08) / .2);
    } else if (it.type === 'count') {
      const fin = eOut(u / .3), fout = it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / .4);
      el.style.opacity = Math.min(fin, fout);
      const cn = el.querySelector('.cn');
      const tc = it.tc || 1.4, p = eOut(clamp((u - (it.delay || 0)) / tc));
      const val = it.from + (it.to - it.from) * p;
      const txt = (it.prefix || '') + val.toLocaleString('en-US', { minimumFractionDigits: it.dec || 0, maximumFractionDigits: it.dec || 0 }) + (it.suffix || '');
      cn.textContent = txt;
      const pop = p >= 1 ? eOut((u - (it.delay || 0) - tc) / .25) : 0;
      cn.style.transform = `scale(${(.9 + .1 * fin) * (1 + .06 * Math.sin(Math.PI * clamp(pop)))})`;
      cn.style.backgroundPosition = `${130 - 160 * clamp((u - tc) / 1.2)}% 0, 0 0`;
      const k = el.querySelector('.ck'); if (k) { k.style.opacity = eOut(u / .3); k.style.letterSpacing = (.7 - .2 * eOut(u / .5)) + 'em'; }
      const cl = el.querySelector('.cl'); if (cl) { const v = eOut((u - .35) / .45); cl.style.opacity = v; cl.style.transform = `translateY(${(1 - v) * 14}px)`; }
      const cs = el.querySelector('.cs'); if (cs) cs.style.opacity = eOut((u - .8) / .5) * .85;
    } else if (it.type === 'end') {
      // it.t0 = first hit; it.tw = [times of tagline words]; it.tc = credits time
      el.style.opacity = Math.min(clamp(u / .08), it.cutOut ? (r > 0 ? 1 : 0) : eInOut(r / 1.0));
      const title = el.querySelector('.title');
      const s = eOut(u / .55);
      title.style.transform = `scale(${1.22 - .22 * s})`;
      title.style.letterSpacing = (0.2 - .12 * s) + 'em';
      title.style.paddingLeft = (0.2 - .12 * s) + 'em';
      title.style.filter = `blur(${(1 - s) * 6}px) drop-shadow(0 6px 20px rgba(0,0,0,.9))`;
      title.style.backgroundPosition = `${130 - 160 * clamp((u - .2) / 2.2)}% 0, 0 0`;
      if (it.glint && t >= it.glint) {   // optional second sheen across the title (and a slow settle) from a later hit
        const g = (t - it.glint) / 1.8;
        title.style.backgroundPosition = `${130 - 160 * clamp(g)}% 0, 0 0`;
        title.style.transform = `scale(${1 + .025 * eOut(clamp((t - it.glint) / 4))})`;
      }
      const emb = el.querySelector('.emb'); const es = eOut((u - .15) / .8);
      emb.style.opacity = es; emb.style.transform = `translateY(${(1 - es) * 18}px) rotate(${(1 - es) * -30}deg)`;
      const w = eOut((u - .4) / 1.4) * 330;
      el.querySelectorAll('.trl-orn .ln').forEach((l) => (l.style.width = w + 'px'));
      el.querySelectorAll('.trl-orn .dm').forEach((d) => (d.style.opacity = eOut((u - .4) / .6)));
      const ws = el.querySelectorAll('.tag .w'), seps = el.querySelectorAll('.tag .sep');
      ws.forEach((wEl, i) => {
        const v = eOut((t - it.tw[i]) / .5);
        wEl.style.opacity = v; wEl.style.transform = `translateY(${(1 - v) * 16}px) scale(${1.15 - .15 * v})`;
        wEl.style.filter = `blur(${(1 - v) * 5}px)`;
        if (i > 0) seps[i - 1].style.opacity = v;
      });
      const cta = el.querySelector('.cta'); if (cta) { const v = eOut((t - it.tcta) / .45); cta.style.opacity = v; cta.style.transform = `translateY(${(1 - v) * 16}px) scale(${1.08 - .08 * v})`; }
      const cr = el.querySelector('.credits'); const c = eOut((t - it.tc) / 1.0);
      cr.style.opacity = c; cr.style.transform = `translateY(${(1 - c) * 12}px)`;
    } else if (QZ[it.type]) return QZ[it.type].update(el, it, t);
  }

  async function set(t, st) {
    st = st || {};
    CAM = st.cam || null;
    const want = new Set();
    for (const it of st.items || []) {
      if (t < it.t0 || t > it.t1) continue;
      want.add(it.id);
      let el = live.get(it.id);
      if (!el) { el = build(it); live.set(it.id, el); }
      const pr = update(it, el, t);
      if (pr && pr.then) await pr;
    }
    for (const [id, el] of live) if (!want.has(id)) { el.remove(); live.delete(id); }
    drawFog(st.fog || 0, t);
    $('trl-black').style.opacity = st.black || 0;
    $('trl-dim').style.opacity = st.dim || 0;
    const bars = $('trl-bars'), bh = clamp(st.bars || 0) * innerHeight / 8;   // rewind cut: 2.39:1 letterbox (135 px bars at full)
    bars.style.display = bh > 0.5 ? 'block' : 'none';
    if (bh > 0.5) { bars.firstChild.style.height = bh + 'px'; bars.lastChild.style.height = bh + 'px'; }
    $('trl-vig').style.opacity = st.vig ?? 1;
    flash.style.opacity = st.flash || 0;
    const xf = $('trl-xf');
    if (st.tilt || st.tiltZ || mapTilted) mapTilt(st);
    if (hexEl && !(st.xf && st.xf.mode === 'hex')) hexEl.style.display = 'none';
    if (st.xf && st.xf.src && st.xf.mode === 'hex') {
      if (xf.getAttribute('src') !== st.xf.src) { xf.src = st.xf.src; try { await xf.decode(); } catch (e) {} }
      xf.style.opacity = 0; hexTiles(st.xf);
    } else if (st.xf && st.xf.src) {
      if (xf.getAttribute('src') !== st.xf.src) { xf.src = st.xf.src; try { await xf.decode(); } catch (e) {} }
      xf.style.opacity = st.xf.opacity;
    } else { xf.style.opacity = 0; }
    if (document.fonts && document.fonts.status !== 'loaded') await document.fonts.ready;
  }
  window.__trl = { set };
})();
