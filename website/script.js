// Shipyard public site behaviours. No libraries; scroll work is rAF-throttled and loops pause when off screen.
(function () {
  var d = document, de = d.documentElement;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  // ---- Backdrop videos: load after first paint, crossfade A -> B as the page scrolls, pause when tab hidden.
  var A = $('#bgA'), B = $('#bgB');
  var saver = navigator.connection && navigator.connection.saveData;
  var start = function (v) {
    if (!v || calm || saver) return;
    if (!v.getAttribute('src')) v.src = v.getAttribute('data-src');
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  };
  var boot = function () { start(A); };
  if (d.readyState === 'complete') boot(); else window.addEventListener('load', boot);
  d.addEventListener('visibilitychange', function () {
    [A, B].forEach(function (v) { if (!v) return; if (d.hidden) v.pause(); else if (v.classList.contains('on')) start(v); });
  });

  var shade = $('.shade'), which = 'a', ticking = false;
  var onScroll = function () {
    ticking = false;
    var y = window.scrollY, vh = window.innerHeight, max = Math.max(1, d.body.scrollHeight - vh);
    var p = y / max;
    var nv = $('#nav'); if (nv) nv.classList.toggle('scrolled', y > 10);
    shade.style.opacity = (0.3 + Math.min(.45, (y / vh) * .12)).toFixed(3);
    var want = p > .38 ? 'b' : 'a';
    if (want !== which && A && B) {
      which = want;
      var on = want === 'a' ? A : B, off = want === 'a' ? B : A;
      start(on); on.classList.add('on'); off.classList.remove('on');
      setTimeout(function () { if (!off.classList.contains('on')) off.pause(); }, 1500);
    }
    wordUpdate();
  };
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  // ---- Reveal on scroll
  var rv = $$('.reveal');
  if (!('IntersectionObserver' in window)) rv.forEach(function (e) { e.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    rv.forEach(function (e) { io.observe(e); });
  }

  // ---- Word-by-word statement
  var sr = $('#sr'), ws = sr ? $$('span', sr) : [], lit = -1;
  function wordUpdate() {
    if (!sr) return;
    var r = sr.getBoundingClientRect(), vh = window.innerHeight;
    var p = Math.max(0, Math.min(1, (vh * .85 - r.top) / (r.height + vh * .3)));
    var n = Math.round(p * ws.length);
    if (n === lit) return;
    for (var i = 0; i < ws.length; i++) ws[i].classList.toggle('on', i < n);
    lit = n;
  }

  // ---- Mobile menu
  var mn = $('#mnav'), mb = $('#menu-btn');
  var setMenu = function (open) { if (!mn) return; mn.classList.toggle('open', open); mb.setAttribute('aria-expanded', open); de.style.overflow = open ? 'hidden' : ''; };
  if (mb) { mb.addEventListener('click', function () { setMenu(true); }); $('#menu-x').addEventListener('click', function () { setMenu(false); }); $$('a', mn).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); }); }

  // ---- Preloader (first visit per session)
  var pre = $('#pre'), done = false;
  var endPre = function () {
    if (done) return; done = true;
    try { sessionStorage.setItem('sy_pre', '1'); } catch (e) {}
    if (pre) { pre.classList.add('out'); setTimeout(function () { pre.style.display = 'none'; }, 800); }
    de.classList.remove('pre');
  };
  if (de.classList.contains('pre') && pre) {
    var pn = $('#pre-n'), t0 = performance.now();
    $('#pre-skip').addEventListener('click', endPre);
    (function tick(t) { var p = Math.min(1, (t - t0) / 1400); pn.textContent = String(Math.round(p * 100)).padStart(3, '0'); if (p < 1 && !done) requestAnimationFrame(tick); else endPre(); })(t0);
  }

  // ---- Typewriter
  var ty = $('#typed');
  if (ty) {
    var opts = ['students', 'developers', 'career switchers', 'the still-looking'], oi = 0, ci = opts[0].length, del = true;
    if (!calm) setTimeout(function step() {
      var s = opts[oi];
      if (del) { ci--; if (ci <= 0) { del = false; oi = (oi + 1) % opts.length; ci = 0; } }
      else { ci++; if (ci >= opts[oi].length) { del = true; ty.textContent = opts[oi]; return setTimeout(step, 1800); } }
      ty.textContent = (del ? s : opts[oi]).slice(0, ci) || '​';
      setTimeout(step, del ? 40 : 75);
    }, 1800);
  }

  // ---- Stepper
  var st = $('#stepper');
  if (st) {
    var its = $$('.st-it', st), bars = $$('.st-bar button', st), cnt = $('#st-count'), cur = 0, tm = 0, N = its.length;
    var show = function (i, auto) {
      cur = (i + N) % N;
      its.forEach(function (e, k) { e.classList.toggle('on', k === cur); });
      bars.forEach(function (b, k) { b.classList.remove('on'); b.classList.toggle('done', k < cur); });
      void st.offsetWidth; bars[cur].classList.add('on');
      cnt.textContent = '0' + (cur + 1) + ' / 0' + N;
      clearTimeout(tm); if (!calm && !st.paused) tm = setTimeout(function () { show(cur + 1, true); }, 5000);
    };
    $('#st-next').addEventListener('click', function () { show(cur + 1); });
    $('#st-prev').addEventListener('click', function () { show(cur - 1); });
    bars.forEach(function (b, k) { b.addEventListener('click', function () { show(k); }); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { st.paused = !es[0].isIntersecting; if (st.paused) clearTimeout(tm); else show(cur); }).observe(st);
    else show(0);
  }

  // ---- Pause marquees/rails off screen
  if ('IntersectionObserver' in window) {
    var po = new IntersectionObserver(function (es) { es.forEach(function (e) { var t = e.target.querySelector('.track, .art'); if (t) t.style.animationPlayState = e.isIntersecting ? '' : 'paused'; }); });
    $$('.flow, .rail').forEach(function (e) { po.observe(e); });
  }

  var ft = $('#ftabs');
  if (ft) {
    var tabs = $('.ftab', ft), scr = $('#fdev .scr');
    tabs.forEach(function (t) { t.addEventListener('click', function () { var i = +t.getAttribute('data-i'); tabs.forEach(function (x, k) { x.classList.toggle('on', k === i); }); scr.forEach(function (x, k) { x.classList.toggle('on', k === i); }); }); });
  }

  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  // ---- Download page: highlight the build that suits this phone
  var b64 = $('#b64'), b32 = $('#b32'), main = $('#dl-main'), meta = $('#dl-meta');
  if (b64 && b32) {
    var use = function (bits) {
      (bits === '32' ? b32 : b64).classList.add('rec'); (bits === '32' ? b64 : b32).classList.remove('rec');
      if (main && bits === '32') { main.href = main.href.replace('64bit', '32bit'); if (meta) meta.textContent = meta.textContent.replace('64-bit', '32-bit'); }
    };
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['bitness']).then(function (v) { if (v.bitness === '32') use('32'); }).catch(function () {});
  }

  // ---- Help centre: search + topic filter, deep links open the topic
  var q = $('#q');
  if (q) {
    var items = $$('.qa'), cats = $$('.cat'), groups = $$('.faq-group'), empty = $('#empty'), cat = 'all';
    var run = function () {
      var term = q.value.trim().toLowerCase(), shown = 0;
      items.forEach(function (e) {
        var ok = (cat === 'all' || e.getAttribute('data-cat') === cat) && (!term || e.textContent.toLowerCase().indexOf(term) > -1);
        e.hidden = !ok; if (ok) shown++;
        if (term && ok && shown <= 3) e.open = true;
      });
      groups.forEach(function (g) { g.hidden = !$$('.qa', g).some(function (e) { return !e.hidden; }); });
      empty.hidden = shown > 0;
    };
    var pick = function (c) { cat = c; cats.forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cat') === c); }); run(); };
    q.addEventListener('input', run);
    cats.forEach(function (b) { b.addEventListener('click', function () { pick(b.getAttribute('data-cat')); }); });
    $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (ev) { ev.preventDefault(); pick(a.getAttribute('data-go')); var g = d.getElementById(a.getAttribute('data-go')); if (g) g.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); }); });
    var h = location.hash.slice(1);
    if (h && cats.some(function (x) { return x.getAttribute('data-cat') === h; })) pick(h);
  }

  onScroll();
})();
