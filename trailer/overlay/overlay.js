// Trailer overlay runtime. Injected into the app page by capture.cjs.
// window.__trl.set(t, state) renders the overlay for absolute video time t (seconds).
// state = { items: [...], fog: 0..1, black: 0..1, vig: 0..1, flash: 0..1, xf: {opacity} }
(() => {
  const root = document.createElement('div');
  root.id = 'trl';
  root.innerHTML = '<img id="trl-xf" alt=""><div id="trl-vig"></div><canvas id="trl-fog" width="960" height="540"></canvas><div id="trl-dim"></div>' +
    '<div id="trl-items"></div><div id="trl-flash"></div><div id="trl-black"></div>';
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
      el.innerHTML = `<div class="bd"></div>${it.lines.map((l, i) => `<div class="tl ${i === it.goldLine ? 'trl-gold gold' : ''}"${it.size && i !== it.goldLine ? ` style="font-size:${it.size}px"` : ''}>${esc(l)}</div>`).join('')}`;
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
      if (it.bdLight) el.querySelector('.bd').style.background = 'radial-gradient(ellipse 46% 22% at 50% 50%, rgba(3,14,19,.72) 0%, rgba(3,14,19,.35) 60%, rgba(3,14,19,0) 100%)';
    }
    items.appendChild(el);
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
    }
  }

  async function set(t, st) {
    st = st || {};
    const want = new Set();
    for (const it of st.items || []) {
      if (t < it.t0 || t > it.t1) continue;
      want.add(it.id);
      let el = live.get(it.id);
      if (!el) { el = build(it); live.set(it.id, el); }
      update(it, el, t);
    }
    for (const [id, el] of live) if (!want.has(id)) { el.remove(); live.delete(id); }
    drawFog(st.fog || 0, t);
    $('trl-black').style.opacity = st.black || 0;
    $('trl-dim').style.opacity = st.dim || 0;
    $('trl-vig').style.opacity = st.vig ?? 1;
    flash.style.opacity = st.flash || 0;
    const xf = $('trl-xf');
    if (st.xf && st.xf.src) {
      if (xf.getAttribute('src') !== st.xf.src) { xf.src = st.xf.src; try { await xf.decode(); } catch (e) {} }
      xf.style.opacity = st.xf.opacity;
    } else { xf.style.opacity = 0; }
    if (document.fonts && document.fonts.status !== 'loaded') await document.fonts.ready;
  }
  window.__trl = { set };
})();
