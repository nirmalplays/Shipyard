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
