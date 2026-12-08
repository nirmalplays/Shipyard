// Small behaviours: nav shadow, reveal-on-scroll, footer year, socials, recommended download.
(function () {
  // Add a social link by filling in its url. Empty urls are not shown.
  var SOCIALS = [
    { name: 'Instagram', url: '' },
    { name: 'YouTube', url: '' },
    { name: 'X', url: '' },
    { name: 'LinkedIn', url: '' },
    { name: 'Discord', url: '' },
    { name: 'GitHub', url: 'https://github.com/nirmalplays/Shipyard' },
  ];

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

  // Socials
  var live = SOCIALS.filter(function (s) { return s.url; });
  if (live.length) {
    var make = function (s) {
      var a = document.createElement('a');
      a.className = 'soc'; a.href = s.url; a.textContent = s.name; a.rel = 'noopener'; a.target = '_blank';
      return a;
    };
    var list = document.getElementById('soc-list');
    var foot = document.getElementById('foot-soc');
    live.forEach(function (s) { list.appendChild(make(s)); foot.appendChild(make(s)); });
    document.getElementById('socials').hidden = false;
  }

  // Recommended download: Chrome on Android can tell us if the phone is 64-bit.
  var main = document.getElementById('dl-main');
  var label = document.getElementById('dl-main-label');
  var meta = document.getElementById('dl-meta');
  var is64 = true;
  var alts = document.querySelectorAll('.alt');
  var apply = function () {
    var f = is64 ? '64' : '32';
    main.href = 'downloads/Shipyard-' + f + 'bit.apk';
    label.textContent = 'Download for Android';
    meta.textContent = 'Version 1.0.0 · ' + f + '-bit · about ' + (is64 ? '72' : '54') + ' MB';
    alts.forEach(function (a) { a.classList.toggle('rec', a.getAttribute('href').indexOf(f + 'bit') > -1); });
  };
  apply();
  if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['bitness']).then(function (v) {
      if (v.bitness === '32') { is64 = false; apply(); }
    }).catch(function () {});
  }
})();
