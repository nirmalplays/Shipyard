/* Shipyard website, shared behaviours (every page): nav hide/show, mobile menu, binary-scramble headings,
   scroll reveal, download build detection, checksum copy, help search + topic filter. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  // nav: hide on scroll down, show on scroll up
  var nav = $('#nav'), lastY = 0;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (nav) nav.classList.toggle('hide', y > 300 && y > lastY + 4);
    if (y < lastY - 4 || y < 300) nav && nav.classList.remove('hide');
    lastY = y;
  }, { passive: true });

  // mobile menu
  var mb = $('#menu-btn'), mn = $('#mnav'), mx = $('#menu-x');
  function menu(open) { if (!mn) return; mn.hidden = !open; mb.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : ''; if (open) mx.focus(); else mb.focus(); }
  if (mb) mb.addEventListener('click', function () { menu(true); });
  if (mx) mx.addEventListener('click', function () { menu(false); });
  if (mn) { $$('a', mn).forEach(function (a) { a.addEventListener('click', function () { menu(false); }); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !mn.hidden) menu(false); }); }

  // binary scramble (PHOSPHOR): each letter flickers through 0 and 1 before settling
  function scramble(el) {
    var txt = el.textContent, n = txt.length, t0 = performance.now(), dur = 700;
    (function f(now) {
      var p = Math.min(1, (now - t0) / dur), out = '';
      for (var i = 0; i < n; i++) {
        var ch = txt[i];
        out += ch === ' ' || i / n < p * 1.15 - 0.15 ? ch : (Math.random() < 0.5 ? '0' : '1');
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(f); else el.textContent = txt;
    })(t0);
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target.hasAttribute('data-scr')) { if (!reduce) scramble(e.target); }
      else e.target.classList.add('in');
    });
  }, { threshold: 0.2 }) : null;
  $$('[data-scr]').forEach(function (el) { io && io.observe(el); });
  $$('.blk h2, .builds > *, .isteps > li, .qcards > *, .req, .group, .scard, .appc').forEach(function (el) { if (io && !reduce) { el.classList.add('rv'); io.observe(el); } });

  // download: pick the build the browser reports (64-bit by default)
  var main = $('#dl-main');
  function pick(is32) {
    if (!main) return;
    if (is32) { main.href = 'downloads/Shipyard-32bit.apk'; var meta = $('#dl-meta'); if (meta && meta.dataset['32']) meta.textContent = meta.dataset['32']; }
    var b = $(is32 ? '#b32' : '#b64'); if (b) b.classList.add('pick');
  }
  if (main && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['bitness', 'architecture']).then(function (v) { pick(v.bitness === '32' || /arm$/.test(v.architecture || '') && v.bitness === '32'); }).catch(function () { pick(false); });
  } else if (main) pick(/armv7|armv8l|i686/i.test(navigator.userAgent) && !/aarch64|arm64|x86_64/i.test(navigator.userAgent));

  // checksum copy
  $$('.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { b.textContent = 'Copied'; b.classList.add('ok'); setTimeout(function () { b.textContent = 'Copy'; b.classList.remove('ok'); }, 1800); }).catch(function () {});
    });
  });

  // help: search + topic filter, open from hash
  var q = $('#q');
  if (q) {
    var cat = 'all', cats = $$('.cat'), empty = $('#empty');
    var apply = function () {
      var t = q.value.trim().toLowerCase(), any = false;
      $$('.group').forEach(function (g) {
        var shown = 0;
        $$('.qa', g).forEach(function (d) {
          var ok = (cat === 'all' || d.getAttribute('data-cat') === cat) && (!t || d.textContent.toLowerCase().indexOf(t) > -1);
          d.classList.toggle('hide', !ok); if (ok) shown++;
          if (t && ok) d.open = true;
        });
        g.classList.toggle('hide', !shown); if (shown) any = true;
      });
      empty.hidden = any;
    };
    q.addEventListener('input', apply);
    cats.forEach(function (c) {
      c.addEventListener('click', function () {
        cat = c.getAttribute('data-cat');
        cats.forEach(function (x) { x.classList.toggle('on', x === c); });
        apply();
        var g = cat === 'all' ? $('.help-main') : document.getElementById(cat);
        if (g) window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 110, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    var h = location.hash.slice(1);
    if (h && document.getElementById(h)) { var first = $('#' + h + ' .qa'); if (first) first.open = true; }
  }
})();

// Links, handled once for every page (including links Ducky writes into the chat later):
// - email links open Gmail's compose window, not the computer's default mail app (often Outlook)
// - the web app opens in a new tab on a computer and in the same tab on a phone
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = a.getAttribute('href');
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)').matches && window.innerWidth >= 900;
  if (/^mailto:/i.test(href)) {
    e.preventDefault();
    const [to, qs = ''] = href.slice(7).split('?');
    const q = new URLSearchParams(qs);
    const g = new URLSearchParams({ view: 'cm', fs: '1', to: decodeURIComponent(to) });
    if (q.get('subject')) g.set('su', q.get('subject'));
    if (q.get('body')) g.set('body', q.get('body'));
    const url = `https://mail.google.com/mail/?${g}`;
    if (desktop) window.open(url, '_blank', 'noopener'); else location.href = url;
    return;
  }
  if (/^https:\/\/shipyard-orcin\.vercel\.app/i.test(a.href)) {
    e.preventDefault();
    if (desktop) window.open(a.href, '_blank', 'noopener'); else location.href = a.href;
  }
});
