// Behaviours: nav shadow, reveal-on-scroll, footer year, recommended download, help-centre search and filters.
(function () {
  var nav = document.getElementById('nav');
  var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 8); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  // Tour: the sticky phone plays the clip that matches the step in view.
  var steps = document.querySelectorAll('.tour-step');
  var vids = document.querySelectorAll('.tour-stick video');
  if (steps.length && vids.length && 'IntersectionObserver' in window) {
    var show = function (key) {
      steps.forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-show') === key); });
      vids.forEach(function (v) {
        var on = v.getAttribute('data-for') === key;
        v.classList.toggle('on', on);
        if (on) { v.preload = 'auto'; var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
      });
    };
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) show(e.target.getAttribute('data-show')); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (s) { so.observe(s); });
    show('home');
  }
  // Hero video: play only while visible, and respect reduced motion.
  var hv = document.querySelector('.hero video');
  if (hv) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) hv.removeAttribute('autoplay');
    else { var pp = hv.play(); if (pp && pp.catch) pp.catch(function () {}); }
  }

  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Spotlight Card: pointer position drives a CSS radial light (set only while hovering, no rAF loop).
  if (fine) {
    document.querySelectorAll('.spot').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { passive: true });
    });
    // Tilted Card: the hero phone leans toward the pointer.
    var art = document.querySelector('.hero-art'), ph = art && art.querySelector('.phone');
    if (ph && !calm) {
      var raf = 0;
      art.addEventListener('pointermove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          var r = art.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
          ph.style.transform = 'rotateY(' + (x * 14).toFixed(1) + 'deg) rotateX(' + (-y * 10).toFixed(1) + 'deg) rotate(3deg)';
        });
      }, { passive: true });
      art.addEventListener('pointerleave', function () { ph.style.transform = ''; });
    }
  }

  // Count Up
  var counts = document.querySelectorAll('[data-count]');
  if (counts.length && 'IntersectionObserver' in window && !calm) {
    var co = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        co.unobserve(e.target);
        var el = e.target, end = +el.getAttribute('data-count'), t0 = performance.now();
        (function tick(t) { var p = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); })(t0);
      });
    }, { threshold: .6 });
    counts.forEach(function (c) { co.observe(c); });
  }

  // Pause every looping animation and video that is off screen (the main source of jank on long pages).
  if ('IntersectionObserver' in window) {
    var po = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        e.target.classList.toggle('paused', !e.isIntersecting);
        var v = e.target.querySelector && e.target.querySelector('video[autoplay]');
        if (v && !calm) { if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
      });
    }, { rootMargin: '80px' });
    document.querySelectorAll('.hero, .marquee, .rail-wrap, .final').forEach(function (s) { po.observe(s); });
  }

  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  // Download page: highlight the build that suits this phone (Chrome on Android reports 32 or 64 bit).
  var b64 = document.getElementById('b64');
  var b32 = document.getElementById('b32');
  var main = document.getElementById('dl-main');
  var meta = document.getElementById('dl-meta');
  if (b64 && b32) {
    var use = function (bits) {
      (bits === '32' ? b32 : b64).classList.add('rec');
      (bits === '32' ? b64 : b32).classList.remove('rec');
      if (main && bits === '32') {
        main.href = main.href.replace('64bit', '32bit');
        if (meta) meta.textContent = meta.textContent.replace('64-bit', '32-bit');
      }
    };
    use('64');
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(['bitness']).then(function (v) { if (v.bitness === '32') use('32'); }).catch(function () {});
    }
  }

  // Help centre: search + topic filter, and open the answer linked from the address bar.
  var q = document.getElementById('q');
  if (q) {
    var items = Array.prototype.slice.call(document.querySelectorAll('.qa'));
    var cats = Array.prototype.slice.call(document.querySelectorAll('.cat'));
    var empty = document.getElementById('empty');
    var cat = 'all';
    var run = function () {
      var term = q.value.trim().toLowerCase();
      var shown = 0;
      items.forEach(function (d) {
        var okCat = cat === 'all' || d.getAttribute('data-cat') === cat;
        var okTerm = !term || d.textContent.toLowerCase().indexOf(term) > -1;
        d.hidden = !(okCat && okTerm);
        if (!d.hidden) shown++;
      });
      empty.hidden = shown > 0;
    };
    q.addEventListener('input', run);
    cats.forEach(function (b) {
      b.addEventListener('click', function () {
        cat = b.getAttribute('data-cat');
        cats.forEach(function (x) { x.classList.toggle('on', x === b); });
        run();
      });
    });
    if (location.hash === '#install') {
      cat = 'install';
      cats.forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cat') === 'install'); });
      run();
    }
  }
})();
