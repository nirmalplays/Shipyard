/* Shipyard website behaviours: nav, mobile menu, statement word reveal, the loop (scroll-driven steps + ring),
   tabs, count up, reveal, pause off-screen films, download build detection, checksum copy, help search. */
(function () {
  var d = document;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IO = 'IntersectionObserver' in window;

  // ------------------------------------------------------------ header
  var nav = $('#nav');
  var onScroll = function () { if (nav) nav.classList.toggle('solid', window.scrollY > 24); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  var mnav = $('#mnav'), mbtn = $('#menu-btn');
  var setMenu = function (open) { mnav.classList.toggle('open', open); mbtn.setAttribute('aria-expanded', String(open)); d.documentElement.style.overflow = open ? 'hidden' : ''; };
  if (mnav && mbtn) {
    mbtn.addEventListener('click', function () { setMenu(true); });
    $('#menu-x').addEventListener('click', function () { setMenu(false); });
    $$('a', mnav).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  // ------------------------------------------------------------ films: play only while on screen
  var films = $$('video.film-bg');
  if (calm) films.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
  else if (IO) {
    var vo = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
    }, { rootMargin: '120px 0px' });
    films.forEach(function (v) { vo.observe(v); });
  }

  // ------------------------------------------------------------ reveal
  var rv = $$('.reveal');
  if (IO) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // ------------------------------------------------------------ scroll-driven bits (one rAF)
  var st = $('#statement'), words = st ? $$('span', st) : [], lit = -1;
  var steps = $$('.step'), nodes = $$('.node'), arc = $('#ring-arc');
  var lcWord = $('#lc-word'), lcN = $('#lc-n'), lcNext = $('#lc-next'), cur = -1;
  var word = function (k) { return steps[k] ? steps[k].getAttribute('data-w') : ''; };
  var setStep = function (i) {
    if (i === cur) return; cur = i;
    steps.forEach(function (s, k) { s.classList.toggle('on', k === i); });
    nodes.forEach(function (s, k) { s.classList.toggle('on', k <= i); });
    if (arc) arc.style.strokeDashoffset = String(100 - ((i + 1) / steps.length) * 100);
    if (lcWord) lcWord.textContent = word(i);
    if (lcN) lcN.textContent = (i + 1) + ' of ' + steps.length;
    if (lcNext) lcNext.textContent = i < steps.length - 1 ? 'Next: ' + word(i + 1) : 'Then the loop starts again';
  };
  if (steps.length) setStep(0);
  var tick = false;
  var upd = function () {
    tick = false;
    var vh = window.innerHeight;
    if (words.length && !calm) {
      var r = st.getBoundingClientRect();
      var p = Math.max(0, Math.min(1, (vh * 1.0 - r.top) / (r.height + vh * 0.15)));
      var n = Math.round(p * words.length);
      if (n !== lit) { lit = n; for (var i = 0; i < words.length; i++) words[i].classList.toggle('on', i < n); }
    }
    if (steps.length) {
      var best = 0;
      for (var k = 0; k < steps.length; k++) { if (steps[k].getBoundingClientRect().top < vh * 0.55) best = k; }
      setStep(best);
    }
  };
  if (calm) words.forEach(function (w) { w.classList.add('on'); });
  window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  window.addEventListener('resize', upd, { passive: true });
  upd();

  // ------------------------------------------------------------ launch film: dark poster + play overlay, controls on demand
  var fv = $('#film-v'), fp = $('#film-play');
  if (fv && fp) {
    fp.addEventListener('click', function () {
      fv.controls = true; fp.classList.add('gone');
      var pr = fv.play(); if (pr && pr.catch) pr.catch(function () {});
    });
  }

  // ------------------------------------------------------------ tabs (what's inside)
  var tabs = $$('.inside .seg button');
  tabs.forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-t');
      tabs.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
      $$('.panel').forEach(function (p) { var on = p.getAttribute('data-p') === t; p.hidden = !on; p.classList.toggle('on', on); });
    });
  });

  // ------------------------------------------------------------ count up
  var counts = $$('[data-count]');
  if (counts.length && IO && !calm) {
    var co = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; co.unobserve(e.target);
        var el = e.target, end = +el.getAttribute('data-count'), t0 = performance.now();
        (function f(t) { var p = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
      });
    }, { threshold: 0.6 });
    counts.forEach(function (c) { co.observe(c); });
  }

  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  // ------------------------------------------------------------ download page
  var b64 = $('#b64'), b32 = $('#b32'), main = $('#dl-main'), meta = $('#dl-meta');
  if (b64 && b32 && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['bitness']).then(function (v) {
      if (v.bitness !== '32') return;
      b32.classList.add('rec'); b64.classList.remove('rec');
      $('.tag', b32).textContent = 'Recommended for this phone'; $('.tag', b64).textContent = '64-bit phones';
      if (main) main.href = main.href.replace('64bit', '32bit');
      if (meta) meta.textContent = meta.getAttribute('data-32');
    }).catch(function () {});
  }
  $$('.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      var txt = b.getAttribute('data-copy');
      var ok = function () { var o = b.textContent; b.textContent = 'Copied'; setTimeout(function () { b.textContent = o; }, 1400); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, function () {}); else ok();
    });
  });

  // ------------------------------------------------------------ help centre
  var q = $('#q');
  if (q) {
    var items = $$('.qa'), groups = $$('.group'), cats = $$('.cat'), empty = $('#empty'), cat = 'all';
    var run = function () {
      var term = q.value.trim().toLowerCase(), shown = 0;
      items.forEach(function (el) {
        var ok = (cat === 'all' || el.getAttribute('data-cat') === cat) && (!term || el.textContent.toLowerCase().indexOf(term) > -1);
        el.hidden = !ok; if (ok) shown++;
        if (term && ok && shown <= 2) el.open = true;
      });
      groups.forEach(function (g) { g.hidden = !$$('.qa', g).some(function (el) { return !el.hidden; }); });
      empty.hidden = shown > 0;
    };
    var pick = function (c) { cat = c; cats.forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cat') === c); }); run(); };
    q.addEventListener('input', run);
    cats.forEach(function (b) { b.addEventListener('click', function () { pick(b.getAttribute('data-cat')); }); });
    var fromHash = function () {
      var h = location.hash.slice(1), g = h && d.getElementById(h);
      if (!g || !g.classList.contains('group')) return;
      pick('all');
      var first = $('.qa', g); if (first) first.open = true;
      setTimeout(function () { g.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); }, 60);
    };
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }
})();
