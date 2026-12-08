/* Shipyard website. Vanilla ports of React Bits effects (Split Text, Rotating Text, Count Up, Scroll Reveal,
   Spotlight Card, Tilted Card, Logo Loop, Flowing Menu, Magnet, Decrypted Text, Silk) plus a motionsites-inspired
   crane lift and card tunnel. Animations use transform/opacity only; loops pause offscreen. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const page = document.body.dataset.page;
  const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- scroll loop: one rAF per frame for every scroll-driven effect ---------- */
  const onScroll = [];
  let ticking = false;
  const run = () => { ticking = false; onScroll.forEach((f) => f()); };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req, { passive: true });

  /* ---------- header ---------- */
  const nav = $('#nav');
  onScroll.push(() => nav.classList.toggle('scrolled', scrollY > 24));
  const mb = $('#menu-btn');
  const setMenu = (o) => { document.body.classList.toggle('menu-open', o); mb.setAttribute('aria-expanded', o); mb.setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); document.documentElement.style.overflow = o ? 'hidden' : ''; };
  mb.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $$('#mnav a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* ---------- reveal (Animated Content / Split Text) ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv, .split').forEach((el) => (RM ? el.classList.add('in') : io.observe(el)));

  /* ---------- background videos: load near view, play only while visible ---------- */
  const vio = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { if (!v.src && v.dataset.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
  }), { rootMargin: '200px 0px' });
  if (!RM) $$('video[data-src]').forEach((v) => vio.observe(v));

  /* ---------- Rotating Text ---------- */
  const rot = $('#rot');
  if (rot && !RM) {
    const items = $$('span', rot); let i = 0;
    const fit = () => { rot.style.width = items[i].offsetWidth + 28 + 'px'; };
    rot.style.transition = 'width .5s cubic-bezier(.2,.8,.2,1)'; fit();
    setInterval(() => {
      if (document.hidden || rot.getBoundingClientRect().bottom < 0) return;
      const cur = items[i]; cur.classList.remove('on'); cur.classList.add('out');
      setTimeout(() => cur.classList.remove('out'), 600);
      i = (i + 1) % items.length; items[i].classList.add('on'); fit();
    }, 2400);
  }

  /* ---------- Count Up ---------- */
  const cio = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, to = +el.dataset.count, t0 = performance.now(), d = 1400;
    const step = (t) => { const k = clamp((t - t0) / d); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  }), { threshold: .6 });
  if (!RM) $$('[data-count]').forEach((el) => cio.observe(el));

  const prog = (el, start = 1, end = 0) => { // 0 when el top hits start*vh, 1 when el bottom hits end*vh
    const r = el.getBoundingClientRect(), vh = innerHeight;
    return clamp((start * vh - r.top) / (r.height + (start - end) * vh));
  };

  /* ---------- Scroll Reveal (word brightening) ---------- */
  const say = $('#say');
  if (say) {
    const ws = $$('.sw', say);
    if (RM) ws.forEach((w) => w.classList.add('lit'));
    else onScroll.push(() => { const r = say.getBoundingClientRect(); const p = clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .3)); const n = Math.round(p * ws.length * 1.15); ws.forEach((w, k) => w.classList.toggle('lit', k < n)); });
  }

  /* ---------- Crane lift (motionsites "Crane Lift", redrawn in SVG) ---------- */
  const crane = $('#crane');
  if (crane) {
    const load = $('#load'), hook = $('#hook'), cable = $('#cable'), pct = $('#crane-pct');
    const set = (p) => {
      const a = clamp(p / .35), b = clamp((p - .35) / .55);
      const dx = (1 - a) * 150, dy = 20 + b * 226;
      load.setAttribute('transform', `translate(${dx.toFixed(1)} 0)`);
      hook.setAttribute('transform', `translate(0 ${dy.toFixed(1)})`);
      cable.setAttribute('y2', (114 + dy).toFixed(1));
      pct.textContent = b >= 1 ? 'Docked' : Math.round(p * 100) + '%';
    };
    if (RM) set(1); else onScroll.push(() => set(prog(crane, .95, .35)));
  }

  /* ---------- Spotlight Card ---------- */
  if (FINE) $$('.spot').forEach((c) => c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px'); }));

  /* ---------- Feature selector (motionsites colourway selector) ---------- */
  const feat = $('#feat');
  if (feat) {
    const data = JSON.parse($('#feat-data').textContent);
    const tabs = $$('.fl button', feat), imgs = $$('#fphone img'), word = $('#fword'), fd = $('#fd'), ph = $('#fphone');
    const DUR = 6500; let cur = 0, timer = 0, manual = false, visible = false;
    const html = (d, i) => `<span class="n">${String(i + 1).padStart(2, '0')} / ${String(data.length).padStart(2, '0')} &middot; ${d.name}</span><h3>${d.h}</h3><p>${d.p}</p><div class="tags">${d.tags.map((t) => `<span>${t}</span>`).join('')}</div><p class="out"><small>What changes</small>${d.out}</p>`;
    fd.innerHTML = html(data[0], 0);
    const bar = (i) => { tabs.forEach((t) => { const g = $('.pg', t); g.style.transition = 'none'; g.style.transform = 'scaleX(0)'; }); if (manual || RM || !visible) return; const g = $('.pg', tabs[i]); g.offsetWidth; g.style.transition = `transform ${DUR}ms linear`; g.style.transform = 'scaleX(1)'; };
    const show = (i) => {
      if (i === cur) return;
      tabs[cur].classList.remove('on'); tabs[cur].setAttribute('aria-selected', 'false');
      tabs[i].classList.add('on'); tabs[i].setAttribute('aria-selected', 'true');
      imgs[cur].classList.remove('on'); imgs[i].classList.add('on');
      word.classList.add('swap'); fd.classList.add('swap'); ph.classList.add('bump');
      setTimeout(() => { word.textContent = data[i].word; fd.innerHTML = html(data[i], i); word.classList.remove('swap'); fd.classList.remove('swap'); ph.classList.remove('bump'); }, 260);
      cur = i;
    };
    const loop = () => { clearTimeout(timer); bar(cur); if (manual || RM || !visible) return; timer = setTimeout(() => { show((cur + 1) % data.length); loop(); }, DUR); };
    tabs.forEach((t, i) => t.addEventListener('click', () => { manual = true; clearTimeout(timer); show(i); bar(i); }));
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; loop(); }, { threshold: .35 }).observe(feat);
  }

  /* ---------- Card tunnel (motionsites "Card Tunnel" / "Weft Photo Corridor") ---------- */
  const tun = $('#tun');
  if (tun && RM) $$('img[data-src]', tun).forEach((im) => { im.loading = 'lazy'; im.src = im.dataset.src; });
  if (tun && !RM) {
    const sec = $('#screens'), cards = $$('.tun-card', tun), title = $('#tun-title'), barEl = $('#tun-bar');
    const GAP = 560, N = cards.length, D = (N + 0.7) * GAP + 420;
    const lio = new IntersectionObserver(([e]) => { if (e.isIntersecting) { $$('img[data-src]', tun).forEach((im) => { im.src = im.dataset.src; im.removeAttribute('data-src'); }); lio.disconnect(); } }, { rootMargin: '150% 0px' });
    lio.observe(sec);
    const seed = [0.15, 0.7, 0.35, 0.9, 0.05, 0.55, 0.8, 0.25, 0.6, 0.4, 0.95, 0.1];
    let pos = [];
    const layout = () => {
      const W = innerWidth, H = innerHeight, mob = W < 720;
      pos = cards.map((c, i) => {
        const side = i % 2 ? 1 : -1;
        const x = side * (mob ? W * (.22 + seed[i] * .06) : W * (.13 + seed[i] * .13));
        const y = (seed[(i + 5) % N] - .5) * H * (mob ? .35 : .42);
        return { x, y, z: -(i + 1.7) * GAP };
      });
    };
    layout(); addEventListener('resize', layout);
    const draw = () => {
      const r = sec.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = clamp(-r.top / (r.height - innerHeight));
      const cam = p * D;
      cards.forEach((c, i) => {
        const q = pos[i], z = q.z + cam;
        const far = clamp((z + 4200) / 1400), near = clamp(1 - (z - 250) / 450);
        const o = far * near;
        c.style.opacity = o.toFixed(3);
        c.style.visibility = o < .01 ? 'hidden' : 'visible';
        c.style.transform = `translate3d(calc(-50% + ${q.x.toFixed(1)}px), calc(-50% + ${q.y.toFixed(1)}px), ${z.toFixed(1)}px)`;
      });
      const to = clamp(1 - p / .07);
      title.style.opacity = to.toFixed(3); title.style.transform = `translateY(${(-(1 - to) * 40).toFixed(1)}px)`;
      barEl.style.transform = `scaleX(${p.toFixed(4)})`;
    };
    onScroll.push(draw); draw();
  }

  /* ---------- Daily loop steps ---------- */
  const steps = $('#steps');
  if (steps) {
    const lis = $$('li', steps), dots = $$('#ring .dot'), labs = $$('#ring .lab'), arc = $('#ring-arc'), mid = $('#ring-mid'), n = $('#loop-n');
    const names = lis.map((l) => $('h3', l).textContent);
    let cur = -1;
    const set = (i) => {
      if (i === cur) return; cur = i;
      lis.forEach((l, k) => l.classList.toggle('on', k === i));
      labs.forEach((l, k) => l.classList.toggle('on', k === i));
      dots.forEach((d, k) => { d.setAttribute('fill', k <= i ? '#fff' : '#120e1c'); d.setAttribute('r', k === i ? 6 : 5); });
      arc.setAttribute('stroke-dashoffset', (565.5 * (1 - (i + 1) / 4)).toFixed(1));
      mid.textContent = names[i]; n.textContent = `0${i + 1} / 04`;
    };
    set(0);
    onScroll.push(() => { const c = innerHeight * .5; let best = 0; lis.forEach((l, k) => { if (l.getBoundingClientRect().top < c) best = k; }); set(best); });
  }

  /* ---------- Film ---------- */
  const fb = $('#filmbox');
  if (fb) {
    const v = $('video', fb);
    $('#playfilm').addEventListener('click', () => { v.controls = true; fb.classList.add('playing'); v.play().catch(() => {}); });
    new IntersectionObserver(([e]) => { if (!e.isIntersecting && !v.paused) v.pause(); }).observe(fb);
  }

  /* ---------- Logo Loop rail: pause offscreen; Tilted Card ---------- */
  const rail = $('#rail');
  if (rail) new IntersectionObserver(([e]) => rail.classList.toggle('off', !e.isIntersecting)).observe(rail);
  if (FINE && !RM) $$('.tilt').forEach((f) => {
    const inner = $('.tilt-in', f);
    f.addEventListener('pointermove', (e) => { const r = f.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; inner.style.transform = `rotateX(${(-y * 14).toFixed(2)}deg) rotateY(${(x * 14).toFixed(2)}deg) scale(1.04)`; });
    f.addEventListener('pointerleave', () => { inner.style.transform = ''; });
  });

  /* ---------- Flowing Menu: band enters from the nearest edge ---------- */
  if (FINE) $$('.flow a').forEach((a) => {
    const band = $('.band', a);
    const edge = (e) => { const r = a.getBoundingClientRect(); return e.clientY - r.top < r.height / 2; };
    a.addEventListener('mouseenter', (e) => { band.style.transition = 'none'; band.classList.toggle('top', edge(e)); band.offsetWidth; band.style.transition = ''; });
    a.addEventListener('mouseleave', (e) => band.classList.toggle('top', edge(e)));
  });

  /* ---------- Magnet ---------- */
  if (FINE && !RM) $$('.mag').forEach((m) => {
    const pad = 60;
    addEventListener('pointermove', (e) => {
      const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inside = Math.abs(e.clientX - cx) < r.width / 2 + pad && Math.abs(e.clientY - cy) < r.height / 2 + pad;
      m.style.transform = inside ? `translate(${((e.clientX - cx) * .18).toFixed(1)}px, ${((e.clientY - cy) * .25).toFixed(1)}px)` : '';
    }, { passive: true });
  });

  /* ---------- Silk background (React Bits "Silk", WebGL1, half resolution) ---------- */
  const cv = $('#silk');
  if (cv) {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (gl) {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision mediump float;uniform vec2 r;uniform float t;
        float nz(vec2 p){vec2 q=2.71828*sin(2.71828*p);return fract(q.x*q.y*(1.+p.x));}
        void main(){vec2 uv=gl_FragCoord.xy/r.y;float a=-.35;mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
        vec2 x=m*uv*1.5;float tt=t*.32;x.y+=.03*sin(8.*x.x-tt);
        float p=.6+.4*sin(5.*(x.x+x.y+cos(3.*x.x+5.*x.y)+.02*tt)+.6*sin(14.*(x.x+x.y-.1*tt)));
        vec3 c=vec3(.34,.24,.82)*p*p;c-=nz(gl_FragCoord.xy)/22.;
        float v=gl_FragCoord.y/r.y;c*=.22+.5*v;gl_FragColor=vec4(c,1.);}`));
      gl.linkProgram(pr); gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const ur = gl.getUniformLocation(pr, 'r'), ut = gl.getUniformLocation(pr, 't');
      const size = () => { const s = .5; cv.width = Math.max(2, cv.clientWidth * s | 0); cv.height = Math.max(2, cv.clientHeight * s | 0); gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(ur, cv.width, cv.height); };
      size(); addEventListener('resize', size);
      let on = false, last = 0, raf = 0; const t0 = performance.now();
      const frame = (t) => { raf = 0; if (!on) return; if (t - last > 33) { last = t; gl.uniform1f(ut, (t - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); } raf = requestAnimationFrame(frame); };
      gl.uniform1f(ut, 4); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!RM) new IntersectionObserver(([e]) => { on = e.isIntersecting && !document.hidden; if (on && !raf) raf = requestAnimationFrame(frame); }).observe(cv);
    }
  }

  /* ---------- Download page ---------- */
  if (page === 'download') {
    // gallery
    const slides = $$('.gal-slide'), th = $$('.gal-thumbs button'); let gi = 0;
    const go = (i) => { i = (i + slides.length) % slides.length; const v = $('video', slides[gi]); if (v) v.pause(); slides[gi].classList.remove('on'); th[gi].classList.remove('on'); gi = i; slides[gi].classList.add('on'); th[gi].classList.add('on'); th[gi].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: RM ? 'auto' : 'smooth' }); };
    th.forEach((b, i) => b.addEventListener('click', () => go(i)));
    $('.gal-arrow.p').addEventListener('click', () => go(gi - 1));
    $('.gal-arrow.n').addEventListener('click', () => go(gi + 1));
    // copy checksum
    $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy'; } setTimeout(() => (b.textContent = 'Copy'), 1800); }));
    // Decrypted Text on checksums
    const CH = '0123456789abcdef';
    const dio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; dio.unobserve(e.target);
      const el = e.target, txt = el.dataset.text; if (!/^[0-9a-f]{64}$/.test(txt)) return;
      let k = 0; const iv = setInterval(() => { k += 2; el.textContent = txt.split('').map((c, j) => (j < k ? c : CH[(Math.random() * 16) | 0])).join(''); if (k >= txt.length) clearInterval(iv); }, 22);
    }), { threshold: .8 });
    if (!RM) $$('code.dec').forEach((c) => dio.observe(c));
    // pick build for this phone
    const pick = (bits) => {
      if (!bits) return;
      const b = $(`[data-badge="${bits}"]`); if (b) { b.textContent = 'Best for this phone'; b.className = 'badge me'; }
      if (bits === '32') {
        const main = $('#dl-main'), alt = $('#dl-alt');
        const m = main.getAttribute('href'); main.setAttribute('href', alt.getAttribute('href')); alt.setAttribute('href', m);
        alt.textContent = '64-bit build'; $('#dl-meta').textContent = $('#dl-meta').textContent.replace('64-bit', '32-bit');
      }
      $('#arch-note').insertAdjacentHTML('afterbegin', `<b style="color:#fff">This phone looks ${bits}-bit.</b> `);
    };
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) {
      if (navigator.userAgentData?.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['bitness']).then((v) => pick(v.bitness === '64' ? '64' : v.bitness === '32' ? '32' : null)).catch(() => {});
      else if (/aarch64|arm64/i.test(ua)) pick('64'); else if (/armv7|armv8l/i.test(ua)) pick('32');
    }
    // tabs follow scroll
    const tabs = $$('#tabs a'), secs = tabs.map((a) => $(a.getAttribute('href')));
    onScroll.push(() => { let k = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < 200) k = i; }); tabs.forEach((a, i) => a.classList.toggle('on', i === k)); });
  }

  /* ---------- Help page ---------- */
  if (page === 'help') {
    const q = $('#q'), cats = $$('.cats button'), groups = $$('.faq-group'), items = $$('.qa'), empty = $('#empty');
    let cat = 'all';
    const apply = () => {
      const s = q.value.trim().toLowerCase(), words = s.split(/\s+/).filter(Boolean); let any = 0;
      groups.forEach((g) => {
        let vis = 0;
        $$('.qa', g).forEach((d) => {
          const okCat = cat === 'all' || d.dataset.cat === cat;
          const txt = d.textContent.toLowerCase();
          const okQ = !words.length || words.every((w) => txt.includes(w));
          const show = okCat && okQ; d.hidden = !show; if (show) vis++;
          d.classList.toggle('hit', show && words.length > 0);
          if (words.length && show && s.length > 2) d.open = true;
        });
        g.hidden = !vis; any += vis;
      });
      empty.hidden = any > 0;
    };
    q.addEventListener('input', apply);
    const setCat = (c) => { cat = c; cats.forEach((b) => b.classList.toggle('on', b.dataset.cat === c)); apply(); };
    cats.forEach((b) => b.addEventListener('click', () => setCat(b.dataset.cat)));
    const openHash = () => {
      const id = location.hash.slice(1); const g = id && document.getElementById(id);
      if (g && g.classList.contains('faq-group')) { setCat('all'); q.value = ''; apply(); const first = $('.qa', g); if (first) first.open = true; requestAnimationFrame(() => g.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' })); }
    };
    addEventListener('hashchange', openHash); openHash();
    items.forEach((d) => d.addEventListener('toggle', () => { if (d.open && d.id) history.replaceState(null, '', '#' + d.id); }));
    const toc = $$('#toc a');
    onScroll.push(() => { let k = 0; groups.forEach((g, i) => { if (!g.hidden && g.getBoundingClientRect().top < 180) k = i; }); toc.forEach((a, i) => a.classList.toggle('on', i === k)); });
  }

  req();
})();
