// Words, light and black for the two films. window.__flm.set(t, state) draws the overlay for film time t; nothing runs
// on its own, so a frame is the same every time.
// state = { items, black, dim, cam: [x, y, zoom] }
(() => {
  const root = document.createElement('div');
  root.id = 'flm';
  root.innerHTML = '<div id="flm-iris" class="full"></div><div id="flm-dim" class="full"></div><div id="flm-black" class="full"></div><div id="flm-items" class="full"></div>';
  document.body.appendChild(root);
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const soft = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
  const keyed = (k, t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const [a, x] = k[i - 1], [b, y] = k[i]; return x + (y - x) * (t - a) / (b - a); } return k[k.length - 1][1]; };
  let U = 1;
  const place = (at) => { // a place on the map: [x, y] or { city }
    if (Array.isArray(at)) return at;
    const a = window.__civApp, c = a.findCity(at.city);
    return [c.x, c.y];
  };
  const toScreen = (at, cam) => { const [x, y] = place(at); return [innerWidth / 2 + (x - cam[0]) * cam[2], innerHeight / 2 - (y - cam[1]) * cam[2]]; };
  const hold = (it, t) => Math.min(it.in ? soft((t - it.t0 + 1 / 60) / it.in) : t >= it.t0 ? 1 : 0, it.out ? soft((it.t1 - t) / it.out) : t < it.t1 - 1e-6 ? 1 : 0);
  const num = (v, it) => { const s = it.step || 1; return (Math.floor(v / s + 1e-6) * s).toLocaleString('en-US'); };

  const TYPES = {
    // lines: [{ text, size, k (gold small caps), i (italic), at (own start), gap }]
    title: {
      build(el, it) {
        el.className = 'flm-t' + (it.align === 'left' ? ' left' : '');
        el.style.left = (it.x ?? .5) * 100 + '%'; el.style.top = (it.y ?? .5) * 100 + '%';
        el.innerHTML = it.lines.map((l) => `<div class="flm-l${l.k ? ' flm-k' : ''}${l.i ? ' flm-i' : ''}" style="font-size:${l.size * U}px;margin-top:${(l.gap || 0) * U}px">${l.text}</div>`).join('');
      },
      set(el, it, t) {
        el.style.opacity = hold(it, t);
        [...el.children].forEach((d, i) => { const a = it.lines[i].at; d.style.opacity = a == null ? 1 : it.in ? soft((t - a + 1 / 60) / it.in) : t >= a - 1e-6 ? 1 : 0; });
      },
    },
    // a running count: keys [[t, value]], line = the words under it, plus = a "+" once it rests (at time plus)
    count: {
      build(el, it) {
        el.className = 'flm-t'; el.style.left = (it.x ?? .5) * 100 + '%'; el.style.top = (it.y ?? .5) * 100 + '%';
        el.innerHTML = `${it.kick ? `<div class="flm-l flm-k" style="font-size:${it.small * U}px">${it.kick}</div>` : ''}<div class="flm-l" style="font-size:${it.size * U}px;font-variant-numeric:tabular-nums"></div><div class="flm-l flm-k" style="font-size:${it.small * U}px">${it.line}</div>`;
      },
      set(el, it, t) {
        el.style.opacity = hold(it, t);
        const s = num(keyed(it.keys, t), it) + ((it.plus || []).some(([a, b]) => t >= a - 1e-6 && t < b) ? '+' : '');
        const d = el.children[it.kick ? 1 : 0]; if (d.textContent !== s) d.textContent = s;
      },
    },
    names: {
      build(el, it) { el.innerHTML = it.list.map((n) => `<div class="flm-n" style="font-size:${(n.size || 34) * U}px">${n.name}</div>`).join(''); },
      set(el, it, t, cam) {
        it.list.forEach((n, i) => { const d = el.children[i], [x, y] = toScreen(n.at, cam); d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.opacity = soft((t - n.t + 1 / 60) / .16) * (it.out ? soft((it.t1 - t) / it.out) : 1); });
      },
    },
    // one small fire in the dark
    ember: {
      build(el, it) {
        el.innerHTML = '<div class="flm-e g"></div><div class="flm-e f"></div>';
        for (const d of el.children) { d.style.left = (it.x ?? .5) * 100 + '%'; d.style.top = (it.y ?? .5) * 100 + '%'; }
        const [g, f] = el.children;
        g.style.cssText += `width:${760 * U}px;height:${520 * U}px;background:radial-gradient(closest-side, rgba(255,150,50,.30), rgba(200,80,20,.12) 45%, transparent)`;
        f.style.cssText += `width:${17 * U}px;height:${22 * U}px;border-radius:50% 50% 46% 46%;background:radial-gradient(circle at 50% 64%, #fff3cf, #ffb648 45%, #d9541a 85%)`;
      },
      set(el, it, t) {
        const fl = .86 + .08 * Math.sin(t * 7.1) + .06 * Math.sin(t * 12.7 + 1);
        el.style.opacity = hold(it, t);
        el.children[0].style.opacity = fl;
        el.children[1].style.transform = `translate(-50%,-50%) scale(${.94 + .1 * fl},${.8 + .26 * fl})`;
      },
    },
  };
  // the lights go out from the edges in: an opening in the black around one place; keys [[t, radius px]] (steps are held)
  function iris(it, t, cam) {
    const el = $('flm-iris');
    if (!it) { el.style.background = 'none'; return; }
    const [x, y] = toScreen(it.at, cam), r = keyed(it.keys, t) * U;
    el.style.background = r > 6000 * U ? 'none' : r <= .5 ? '#000' : `radial-gradient(circle at ${x}px ${y}px, transparent 0, transparent ${r * .62}px, rgba(0,0,0,.72) ${r * .84}px, #000 ${r}px)`;
  }

  const live = new Map();
  const ready = Promise.all(['600 40px TrlCinzel', '700 40px TrlCinzel', 'italic 600 40px TrlCorm'].map((f) => document.fonts.load(f)));
  window.__flm = {
    async set(t, st, frameW) {
      await ready;
      U = innerWidth / frameW; root.style.setProperty('--u', U);
      $('flm-black').style.opacity = st.black || 0;
      $('flm-dim').style.opacity = st.dim || 0;
      iris(st.items.find((i) => i.type === 'iris'), t, st.cam);
      const on = st.items.filter((i) => i.type !== 'iris'), keys = new Set(on.map((i) => i.id));
      for (const [k, el] of live) if (!keys.has(k)) { el.remove(); live.delete(k); }
      for (const it of on) {
        let el = live.get(it.id);
        if (!el) { el = document.createElement('div'); TYPES[it.type].build(el, it); $('flm-items').appendChild(el); live.set(it.id, el); }
        TYPES[it.type].set(el, it, t, st.cam);
      }
    },
  };
})();
