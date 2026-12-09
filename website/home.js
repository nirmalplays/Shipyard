// Shipyard home page interactions (ES module). Each block is one mechanic from the prompt pack, adapted to Shipyard.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => innerWidth < 900;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const inView = (el, m = 0) => { const r = el.getBoundingClientRect(); return r.bottom > -m && r.top < innerHeight + m; };

// ---------------------------------------------------------------- loader (MONS / Glaze): stickers pop, then a wipe
{
  const ld = $('#loader');
  if (ld) {
    if (reduce || sessionStorage.getItem('sy-seen')) ld.classList.add('skip');
    else {
      sessionStorage.setItem('sy-seen', '1');
      const done = () => { ld.classList.add('done'); setTimeout(() => ld.remove(), 800); };
      const t = setTimeout(done, 1300);
      addEventListener('load', () => { clearTimeout(t); setTimeout(done, 450); }, { once: true });
    }
  }
}

// ---------------------------------------------------------------- keychain (Glaze): charms on verlet chains, pushed by the cursor
{
  const cv = $('#keys'), hero = $('.hero');
  if (cv && !reduce) {
    const ctx = cv.getContext('2d');
    const CH = ['debug_duck', 'strawberry_milk', 'astro_helmet', 'oni_mask'];
    let W, H, dpr, chains = [], imgs = [];
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, down: false, grab: null };
    const build = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = hero.clientWidth; H = hero.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      const m = small();
      const spec = m
        ? [[0.08, 60, 64], [0.92, 80, 70]]
        : [[0.045, 300, 116], [0.12, 170, 96], [0.89, 180, 100], [0.955, 320, 120]];
      chains = spec.map(([fx, len, size], k) => {
        const n = 9, ax = fx * W, pts = [];
        for (let i = 0; i <= n; i++) pts.push({ x: ax, y: (len * i) / n, px: ax + (k % 2 ? 1 : -1) * i * 0.25, py: (len * i) / n });
        return { pts, seg: len / n, size, img: imgs[k % imgs.length], k };
      });
    };
    Promise.all(CH.map((c) => loadImg(`stk/${c}.webp`))).then((r) => { imgs = r; build(); requestAnimationFrame(tick); });
    addEventListener('resize', () => imgs.length && build());
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    hero.addEventListener('pointermove', (e) => { const p = pos(e); mouse.vx = p.x - mouse.x; mouse.vy = p.y - mouse.y; mouse.x = p.x; mouse.y = p.y; });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; mouse.grab = null; });
    cv.addEventListener('pointerdown', (e) => {
      const p = pos(e);
      for (const c of chains) { const end = c.pts[c.pts.length - 1]; if (Math.hypot(end.x - p.x, end.y + c.size * 0.35 - p.y) < c.size * 0.55) { mouse.grab = c; cv.setPointerCapture(e.pointerId); return; } }
    });
    addEventListener('pointerup', () => { mouse.grab = null; });
    // only hit charms take the pointer: elsewhere the hero stays clickable
    cv.style.pointerEvents = 'none';
    hero.addEventListener('pointermove', (e) => {
      const p = pos(e);
      const over = chains.some((c) => { const end = c.pts[c.pts.length - 1]; return Math.hypot(end.x - p.x, end.y + c.size * 0.35 - p.y) < c.size * 0.55; });
      cv.style.pointerEvents = over || mouse.grab ? 'auto' : 'none';
      cv.style.cursor = mouse.grab ? 'grabbing' : over ? 'grab' : '';
    });
    let t0 = performance.now();
    function tick(now) {
      requestAnimationFrame(tick);
      if (!inView(hero)) return;
      const dt = Math.min(32, now - t0) / 16.67; t0 = now;
      for (const c of chains) {
        const P = c.pts;
        for (let i = 1; i < P.length; i++) {
          const p = P[i], vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + 0.45 * dt;
          // wind
          p.x += Math.sin(now / 1300 + c.k * 1.7 + i * 0.2) * 0.03 * i;
          // cursor push field
          const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy), R = 110;
          if (d < R && !mouse.grab) { const f = (1 - d / R) * 0.9; p.x += (dx / (d || 1)) * f * 3 + mouse.vx * f * 0.35; p.y += (dy / (d || 1)) * f * 2 + mouse.vy * f * 0.2; }
        }
        if (mouse.grab === c) { const e = P[P.length - 1]; e.x = mouse.x; e.y = mouse.y - c.size * 0.35; }
        for (let it = 0; it < 6; it++) {
          P[0].x = P[0].px = c.pts[0].x; P[0].y = 0;
          for (let i = 0; i < P.length - 1; i++) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - c.seg) / d;
            if (i === 0) { b.x -= dx * diff; b.y -= dy * diff; }
            else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
          }
        }
      }
      mouse.vx *= 0.8; mouse.vy *= 0.8;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const c of chains) {
        const P = c.pts;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1B1433'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); for (const p of P) ctx.lineTo(p.x, p.y); ctx.stroke();
        for (let i = 1; i < P.length; i += 1) { ctx.beginPath(); ctx.fillStyle = i % 2 ? '#FFCB3D' : '#fff'; ctx.arc(P[i].x, P[i].y, 4.2, 0, 7); ctx.fill(); ctx.lineWidth = 2; ctx.stroke(); }
        const e = P[P.length - 1], q = P[P.length - 3], ang = Math.atan2(e.y - q.y, e.x - q.x) - Math.PI / 2;
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(ang);
        ctx.beginPath(); ctx.fillStyle = '#fff'; ctx.arc(0, 0, 8, 0, 7); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        if (c.img) ctx.drawImage(c.img, -c.size / 2, -c.size * 0.12, c.size, c.size);
        ctx.restore();
      }
    }
  }
}

// ---------------------------------------------------------------- ticker (Glaze / PHOSPHOR): drifts, flips with scroll direction
{
  const tracks = $$('.ticker .track');
  if (tracks.length && !reduce) {
    let dir = 1, lastY = scrollY, x = [0, 0];
    addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - lastY) > 2) dir = y > lastY ? 1 : -1; lastY = y; }, { passive: true });
    const loop = () => {
      requestAnimationFrame(loop);
      tracks.forEach((t, i) => {
        const w = t.scrollWidth / 3;
        x[i] -= (i ? -1 : 1) * dir * 1.1;
        if (x[i] < -w) x[i] += w; if (x[i] > 0) x[i] -= w;
        t.style.transform = `translateX(${x[i]}px)`;
      });
    };
    loop();
  }
}

// ---------------------------------------------------------------- statement (Glaze): words light up, stickers fly into the sentence
{
  const say = $('#say'), text = $('.say-text');
  if (say && text) {
    // wrap words, keep slots
    const nodes = [...text.childNodes]; text.textContent = '';
    nodes.forEach((n) => {
      if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach((w) => { if (!w) return; if (/^\s+$/.test(w)) text.append(w); else { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; text.append(s); } });
      else text.append(n);
    });
    const parts = [...text.children];
    const slots = $$('.slot', text), flies = $$('.ph .fly', say), row = $('.phones', say);
    // each box also holds its own copy of the sticker: on narrow screens it pops in place (the phone row scrolls
    // sideways and would clip a sticker flying out of it); on wide screens the phone's sticker flies over
    slots.forEach((sl, k) => { if (flies[k]) { const im = document.createElement('img'); im.src = flies[k].currentSrc || flies[k].src; im.alt = ''; im.className = 'pop'; sl.append(im); } });
    const popMode = () => innerWidth < 1100 || (row && row.scrollWidth > row.clientWidth + 2);
    const placed = new Array(slots.length).fill(false);
    const place = (k, on) => {
      const f = flies[k], s = slots[k];
      if (!f) return;
      s.classList.toggle('popin', on && popMode());
      if (popMode()) { f.style.transform = 'none'; f.classList.toggle('gone', on); s.classList.toggle('full', on); return; }
      f.classList.remove('gone');
      if (on) {
        f.style.transform = 'none';
        const a = f.getBoundingClientRect(), b = s.getBoundingClientRect();
        const sc = (b.width * 1.5) / a.width;
        f.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${sc}) rotate(${k % 2 ? 8 : -8}deg)`;
      } else f.style.transform = 'none';
      s.classList.toggle('full', on);
    };
    const upd = () => {
      const r = say.getBoundingClientRect();
      const p = reduce ? 1 : clamp((innerHeight * 0.85 - r.top) / (r.height * 0.75), 0, 1);
      const n = parts.length, lit = Math.round(p * n * 1.05);
      parts.forEach((el, i) => {
        if (el.classList.contains('w')) el.classList.toggle('on', i < lit);
        else { const k = +el.dataset.k, on = i < lit; if (on !== placed[k]) { placed[k] = on; place(k, on); } }
      });
    };
    addEventListener('scroll', upd, { passive: true });
    addEventListener('resize', () => { placed.forEach((on, k) => on && place(k, true)); upd(); });
    upd();
  }
}

// ---------------------------------------------------------------- fan (Tidewell): scattered -> pile -> fan wheel that turns as you scroll
{
  const fan = $('#how'), cards = $$('.fcard');
  if (fan && cards.length) {
    const n = cards.length;
    const scatter = cards.map((_, i) => ({ x: [-0.36, 0, 0.36, -0.3, 0.05, 0.34][i], y: [0.0, -0.06, 0.02, 0.26, 0.3, 0.24][i], r: [-14, 8, 16, 10, -10, -18][i] }));
    const cur = cards.map(() => ({ x: 0, y: 0, r: 0, s: 1 }));
    const target = (i, p) => {
      const W = innerWidth, H = innerHeight;
      const sc = { x: scatter[i].x * W, y: scatter[i].y * H, r: scatter[i].r, s: 0.92 };
      const pile = { x: (i - (n - 1) / 2) * 4, y: (i % 2 ? -1 : 1) * 4, r: (i - (n - 1) / 2) * 3, s: 0.96 };
      const R = Math.max(900, W * 0.75), step = clamp(W / 90, 9, 15);
      const spin = lerp(26, -26, clamp((p - 0.5) / 0.5, 0, 1));
      const a = ((i - (n - 1) / 2) * step + spin) * (Math.PI / 180);
      const wheel = { x: Math.sin(a) * R, y: R - Math.cos(a) * R - H * 0.05, r: (a * 180) / Math.PI, s: 1 };
      if (p < 0.2) return sc;
      if (p < 0.38) { const t = ease((p - 0.2) / 0.18); return mix(sc, pile, t); }
      if (p < 0.52) { const t = ease((p - 0.38) / 0.14); return mix(pile, wheel, t); }
      return wheel;
    };
    const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), r: lerp(a.r, b.r, t), s: lerp(a.s, b.s, t) });
    const loop = () => {
      requestAnimationFrame(loop);
      if (small() || !inView(fan, 200)) return;
      const r = fan.getBoundingClientRect();
      const p = clamp(-r.top / (r.height - innerHeight), 0, 1);
      cards.forEach((c, i) => {
        const t = target(i, reduce ? 0.6 : p), o = cur[i], k = reduce ? 1 : 0.14;
        o.x += (t.x - o.x) * k; o.y += (t.y - o.y) * k; o.r += (t.r - o.r) * k; o.s += (t.s - o.s) * k;
        c.style.transform = `translate(${o.x}px, ${o.y}px) rotate(${o.r}deg) scale(${o.s})`;
        c.style.zIndex = String(10 + (p > 0.45 ? n - Math.abs(Math.round(i - (n - 1) / 2 + lerp(-1.5, 1.5, clamp((p - 0.5) / 0.5, 0, 1)))) : i));
      });
    };
    loop();
  }
}

// ---------------------------------------------------------------- shelf (Leon Vasari): a curved shelf of 49 topics, the active one turned to face you
{
  const stage = $('#shelf');
  if (stage) {
    const topics = JSON.parse(stage.dataset.topics);
    const COLS = ['c-sky', 'c-pink', 'c-lime', 'c-sun', 'c-orange', 'c-mint', 'c-violet'];
    const LEVEL = ['From the basics', 'to interview-level'];
    const books = $('#books'), live = $('#shelf-live'), rbtns = $$('#ruler button'), dot = $('#ruler-dot');
    const els = topics.map(([t, cat, ci], i) => {
      const b = document.createElement('div');
      b.className = `book ${COLS[ci]}`;
      b.innerHTML = `<span class="sp">${t}</span><div class="cv"><small>${cat}</small><b>${t}</b><i>${String(i + 1).padStart(2, '0')} / 49 · ${LEVEL[0]} ${LEVEL[1]}</i></div>`;
      b.addEventListener('click', () => { user(); go(i); });
      books.append(b);
      return b;
    });
    let a = 9, auto = !reduce, timer;
    const go = (i) => {
      a = (i + topics.length) % topics.length;
      const m = small(), gap = m ? 36 : 50, first = m ? 118 : 150;
      els.forEach((b, j) => {
        let d = j - a;
        const ad = Math.abs(d), s = Math.sign(d);
        const x = d === 0 ? 0 : s * (first + (ad - 1) * gap * Math.pow(0.965, ad));
        const z = -Math.pow(ad, 1.5) * 9, y = ad * 2.2, ry = -s * Math.min(70, 10 + ad * 4.5);
        b.classList.toggle('on', d === 0);
        b.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${d === 0 ? 0 : ry}deg)`;
        b.style.zIndex = String(100 - ad);
        b.style.opacity = ad > (m ? 6 : 12) ? '0' : String(1 - ad * 0.035);
        b.style.pointerEvents = ad > 12 ? 'none' : '';
      });
      const ci = topics[a][2];
      rbtns.forEach((r, k) => r.classList.toggle('on', k === ci));
      const rr = $('#ruler').getBoundingClientRect();
      dot.style.left = `${8 + (a / (topics.length - 1)) * (rr.width - 24)}px`;
      live.textContent = `${topics[a][0]} · ${topics[a][1]} · topic ${a + 1} of 49`;
    };
    const user = () => { auto = false; clearInterval(timer); };
    $('#sh-prev').addEventListener('click', () => { user(); go(a - 1); });
    $('#sh-next').addEventListener('click', () => { user(); go(a + 1); });
    stage.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { user(); go(a - 1); } if (e.key === 'ArrowRight') { user(); go(a + 1); } });
    rbtns.forEach((r) => r.addEventListener('click', () => { user(); go(topics.findIndex((t) => t[2] === +r.dataset.ci)); }));
    let sx = null, sa = 0;
    stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; sx = e.clientX; sa = a; });
    addEventListener('pointermove', (e) => { if (sx === null) return; const k = Math.round((sx - e.clientX) / 40); if (sa + k !== a) { user(); go(sa + k); } });
    addEventListener('pointerup', () => { sx = null; });
    go(a);
    addEventListener('resize', () => go(a));
    timer = setInterval(() => { if (auto && inView(stage)) go(a + 1); }, 2600);
  }
}

// ---------------------------------------------------------------- unmask (MONS): a round lens shows the scam check marked on the same listing
{
  const st = $('#um'), x = $('#um-x'), lens = $('#um-l'), all = $('#um-all');
  if (st && x && lens) {
    let tx = -999, ty = -999, cx = -999, cy = -999, last = 0, demo = 0, full = false, hover = false;
    const at = (e) => { const r = st.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; last = performance.now(); hover = true; };
    st.addEventListener('pointermove', at);
    st.addEventListener('pointerdown', at);
    st.addEventListener('pointerleave', () => { hover = false; last = performance.now(); });
    if (all) all.addEventListener('click', () => { full = !full; all.setAttribute('aria-pressed', String(full)); st.classList.toggle('all', full); all.textContent = full ? 'Hide the warning signs' : 'Show every warning sign'; });
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (!inView(st)) return;
      const r = st.getBoundingClientRect(), R = Math.max(80, r.width * 0.2);
      if (full) { x.style.webkitMaskImage = x.style.maskImage = 'none'; return; }
      if (!hover && now - last > 1800) { // idle: the lens wanders over each warning sign so everyone sees the trick
        demo += reduce ? 0 : 0.012;
        tx = r.width * (0.5 + 0.3 * Math.sin(demo * 1.3)); ty = r.height * (0.52 + 0.3 * Math.sin(demo * 0.7));
      }
      if (cx < -900) { cx = tx; cy = ty; }
      cx += (tx - cx) * 0.2; cy += (ty - cy) * 0.2;
      const m = `radial-gradient(circle ${R}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px, #000 ${R - 1.5}px, transparent ${R}px)`;
      x.style.webkitMaskImage = m; x.style.maskImage = m;
      lens.style.width = lens.style.height = `${R * 2}px`;
      lens.style.transform = `translate(${cx - R}px, ${cy - R}px)`;
      lens.style.opacity = '1';
    };
    requestAnimationFrame(loop);
  }
}

// ---------------------------------------------------------------- closet (Aero Drift): every item re-themes the whole section
{
  const sec = $('#look');
  if (sec) {
    const items = $$('#cl-row button'), img = $('#cl-img'), av = $('#cl-av'), name = $('#cl-name'), title = $('#cl-title'), prog = $('#cl-prog');
    items.forEach((b) => loadImg(`stk/${b.dataset.k}.webp`));
    let i = 0, auto = !reduce, timer;
    const go = (k) => {
      i = (k + items.length) % items.length;
      const b = items[i], d = b.dataset;
      sec.style.setProperty('--b1', d.b1); sec.style.setProperty('--b2', d.b2); sec.style.setProperty('--fg', d.fg);
      img.src = `stk/${d.k}.webp`; img.alt = `${d.n} avatar decoration`;
      av.classList.remove('swap'); void av.offsetWidth; av.classList.add('swap');
      name.textContent = d.n; title.textContent = d.n;
      prog.style.width = `${((i + 1) / items.length) * 100}%`;
      items.forEach((x, j) => x.setAttribute('aria-selected', String(j === i)));
    };
    const user = () => { auto = false; clearInterval(timer); };
    $('#cl-prev').addEventListener('click', () => { user(); go(i - 1); });
    $('#cl-next').addEventListener('click', () => { user(); go(i + 1); });
    items.forEach((b, j) => b.addEventListener('click', () => { user(); go(j); }));
    addEventListener('keydown', (e) => { if (!inView(sec, -200) || /input|textarea/i.test(document.activeElement.tagName)) return; if (e.key === 'ArrowLeft') { user(); go(i - 1); } if (e.key === 'ArrowRight') { user(); go(i + 1); } });
    let sx = null;
    av.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    av.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 30) { user(); go(i + (e.clientX < sx ? 1 : -1)); } sx = null; });
    go(0);
    timer = setInterval(() => { if (auto && inView(sec, -150)) go(i + 1); }, 2400);
  }
}

// ---------------------------------------------------------------- finale (Meadowbell + Lilac Arbor): painted meadow, drifting petals, a burst on hover
{
  const sec = $('#get'), cv = $('#burst'), v = $('#fin-v'), btn = $('#fin-dl');
  if (sec && cv) {
    if (v && !reduce) new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); }), { threshold: 0.15 }).observe(sec);
    const ctx = cv.getContext('2d');
    const COL = ['#FF5EA8', '#C6F35A', '#FFCB3D', '#6C47FF', '#5CC8FF', '#FF7B47', '#FFFFFF'];
    let W, H, dpr, parts = [];
    const mouse = { x: -999, y: -999 };
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = sec.clientWidth; H = sec.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
    size(); addEventListener('resize', size);
    const petal = (y) => ({ x: Math.random() * W, y: y ?? Math.random() * H, vx: 0, vy: 0.4 + Math.random() * 0.8, r: 4 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.08, c: COL[(Math.random() * COL.length) | 0], sh: Math.random() < 0.5, life: Infinity });
    const N = small() ? 40 : 90;
    for (let i = 0; i < N; i++) parts.push(petal());
    sec.addEventListener('pointermove', (e) => { const r = sec.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    sec.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
    const burst = (n) => {
      const r = sec.getBoundingClientRect(), b = btn.getBoundingClientRect(), cx = b.left + b.width / 2 - r.left, cy = b.top + b.height / 2 - r.top;
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9; parts.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, r: 4 + Math.random() * 7, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: COL[(Math.random() * COL.length) | 0], sh: Math.random() < 0.5, life: 120 + Math.random() * 60, g: true }); }
    };
    if (btn && !reduce) { btn.addEventListener('pointerenter', () => burst(small() ? 40 : 90)); btn.addEventListener('click', () => burst(160)); }
    const loop = () => {
      requestAnimationFrame(loop);
      if (!inView(sec) || reduce) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      parts = parts.filter((p) => p.life > 0);
      for (const p of parts) {
        if (p.g) { p.vy += 0.25; p.vx *= 0.985; p.life--; }
        else { p.x += Math.sin(p.a * 0.7 + p.y * 0.01) * 0.6; const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy); if (d < 120) { p.vx += (dx / d) * 0.6; p.vy += (dy / d) * 0.3; } p.vx *= 0.94; p.vy = p.vy * 0.96 + 0.05; if (p.y > H + 20) Object.assign(p, petal(-20)); }
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.strokeStyle = '#1B1433'; ctx.lineWidth = 1.6;
        ctx.globalAlpha = p.g ? Math.min(1, p.life / 40) : 1;
        ctx.beginPath(); if (p.sh) ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 7); else ctx.rect(-p.r * 0.6, -p.r * 0.4, p.r * 1.2, p.r * 0.8);
        ctx.fill(); ctx.stroke(); ctx.restore();
      }
    };
    loop();
  }
}

// ---------------------------------------------------------------- 3D tugboat (Melli): a toy boat that sails between spots down the page
if (!small() && !reduce) {
  const cv = $('#boat3d');
  const anchors = $$('[data-boat]');
  if (cv && anchors.length) {
    import('three').then((THREE) => {
      const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      const scene = new THREE.Scene();
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
      const size = () => { r.setSize(innerWidth, innerHeight, false); cam.left = -innerWidth / 2; cam.right = innerWidth / 2; cam.top = innerHeight / 2; cam.bottom = -innerHeight / 2; cam.updateProjectionMatrix(); };
      size(); addEventListener('resize', size);
      scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9b0, 1.6));
      const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-300, 500, 600); scene.add(sun);
      const grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
      grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
      const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad });
      const INK = new THREE.MeshBasicMaterial({ color: 0x1b1433, side: THREE.BackSide });
      const boat = new THREE.Group();
      const part = (geo, color, x = 0, y = 0, z = 0, outline = 1.06) => {
        const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); boat.add(m);
        if (outline) { const o = new THREE.Mesh(geo, INK); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.setScalar(outline); boat.add(o); o.userData.of = m; }
        return m;
      };
      // hull: pointed bow, extruded upward
      const hullShape = (s) => { const sh = new THREE.Shape(); sh.moveTo(-1 * s, -0.62 * s); sh.lineTo(0.55 * s, -0.62 * s); sh.quadraticCurveTo(1.35 * s, -0.4 * s, 1.5 * s, 0); sh.quadraticCurveTo(1.35 * s, 0.4 * s, 0.55 * s, 0.62 * s); sh.lineTo(-1 * s, 0.62 * s); sh.quadraticCurveTo(-1.25 * s, 0, -1 * s, -0.62 * s); return sh; };
      const ext = (s, depth) => { const g = new THREE.ExtrudeGeometry(hullShape(s), { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); return g; };
      part(ext(0.86, 0.32), 0xff5ea8, 0, -0.32, 0, 1.05);
      part(ext(1, 0.42), 0x6c47ff, 0, 0, 0, 1.04);
      part(ext(1.02, 0.06), 0xffffff, 0, 0.44, 0, 1.03);
      // cabin + roof
      const cab = new THREE.BoxGeometry(1, 0.62, 0.86, 1, 1, 1); part(cab, 0xfff4e4, -0.25, 0.86, 0);
      const roof = new THREE.BoxGeometry(1.22, 0.14, 1.04); part(roof, 0xffcb3d, -0.25, 1.24, 0);
      for (const z of [0.44, -0.44]) for (const xx of [-0.48, -0.02]) { const w = part(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20), 0x5cc8ff, xx, 0.9, z, 1.25); w.rotation.x = Math.PI / 2; boat.children[boat.children.length - 1].rotation.x = Math.PI / 2; }
      // portholes on the hull
      for (const z of [0.63, -0.63]) for (const xx of [0.45, 0.85]) { const p = part(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), 0xffffff, xx, 0.2, z * (xx > 0.7 ? 0.86 : 1), 1.35); p.rotation.x = Math.PI / 2; boat.children[boat.children.length - 1].rotation.x = Math.PI / 2; }
      // chimney with a stripe
      part(new THREE.CylinderGeometry(0.17, 0.2, 0.6, 24), 0xff5ea8, -0.45, 1.55, 0);
      part(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 24), 0xffffff, -0.45, 1.6, 0, 1.0);
      part(new THREE.CylinderGeometry(0.19, 0.17, 0.08, 24), 0x1b1433, -0.45, 1.88, 0, 0);
      // lifebuoy + flag
      const buoy = part(new THREE.TorusGeometry(0.16, 0.06, 10, 24), 0xff7b47, 0.3, 0.86, 0.44, 1.15); buoy.rotation.set(0, 0, 0);
      part(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), 0x1b1433, -1.05, 0.9, 0, 0);
      const flag = part(new THREE.BoxGeometry(0.42, 0.26, 0.02), 0xc6f35a, -1.27, 1.22, 0, 1.12);
      // smoke puffs
      const puffs = [...Array(5)].map((_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), toon(0xffffff)); const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(1.1); m.add(o); m.userData.t = i / 5; boat.add(m); return m; });
      scene.add(boat);

      const pos = { x: innerWidth * 0.3, y: innerHeight * 0.3 }, vel = { x: 0, y: 0 };
      let head = 0, last = performance.now(), sizeNow = 70, shown = 0;
      const sectionOf = () => {
        // the boat follows the anchor of whichever section holds the middle of the screen; between them it sails off to the side
        const mid = innerHeight * 0.5;
        for (const a of anchors) { const s = a.closest('section'); const rr = s.getBoundingClientRect(); if (rr.top <= mid && rr.bottom >= mid) return a; }
        return null;
      };
      const loop = (now) => {
        requestAnimationFrame(loop);
        const dt = Math.min(50, now - last) / 1000; last = now;
        const a = sectionOf();
        let tx, ty, want;
        if (a) { const rr = a.getBoundingClientRect(); tx = rr.left; ty = rr.top; want = 1; }
        else { tx = innerWidth + 260; ty = innerHeight * 0.45; want = 0.8; }
        shown += ((a ? 1 : 0) - shown) * 0.06;
        // spring toward target
        const k = 9, d = 5.2;
        vel.x += ((tx - pos.x) * k - vel.x * d) * dt; vel.y += ((ty - pos.y) * k - vel.y * d) * dt;
        pos.x += vel.x * dt; pos.y += vel.y * dt;
        const speed = Math.hypot(vel.x, vel.y);
        const hop = clamp(speed / 900, 0, 1);
        sizeNow += ((innerWidth > 1300 ? 60 : 50) * want - sizeNow) * 0.08;
        boat.scale.setScalar(sizeNow);
        const want0 = vel.x < -30 ? Math.PI : vel.x > 30 ? 0 : head;
        head += (want0 - head) * 0.06;
        const t = now / 1000;
        boat.position.set(pos.x - innerWidth / 2, innerHeight / 2 - pos.y + Math.sin(t * 2.2) * 6 + hop * 30, 0);
        boat.rotation.set(0.42 + Math.sin(t * 1.7) * 0.05, -0.55 + head * 0.9 + Math.sin(t * 0.8) * 0.12, Math.sin(t * 2.2 + 1) * 0.06 - clamp(vel.y / 2000, -0.4, 0.4));
        flag.rotation.y = Math.sin(t * 9) * 0.3;
        puffs.forEach((p) => { const u = (p.userData.t + t * 0.45) % 1; p.position.set(-0.45 - u * 0.5, 1.95 + u * 1.1, 0); p.scale.setScalar(0.5 + u * 1.1); p.visible = u < 0.92; });
        r.render(scene, cam);
      };
      requestAnimationFrame(loop);
    }).catch(() => {});
  }
}
