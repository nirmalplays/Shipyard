/* Shipyard website behaviours.
   Backdrop: React Bits "Aurora" + "Silk" ported to one WebGL1 fragment shader, drawn at reduced resolution,
   capped at 30 fps, paused when the tab is hidden; a still frame when reduced motion is on.
   Other React Bits ports: Split Text (hero lines, CSS), Scroll Reveal, Count Up, Flowing Menu. */
(function () {
  var d = document;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ Aurora + Silk backdrop
  (function backdrop() {
    var host = $('#bg');
    if (!host) return;
    var cv = d.createElement('canvas');
    var gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) return; // CSS gradient on #bg stays as the fallback
    host.appendChild(cv);
    var vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    var fs = [
      'precision highp float;',
      'uniform vec2 uRes;uniform float uTime;uniform float uSilk;uniform float uFade;',
      // --- Aurora (React Bits): simplex noise height field, violet colour ramp
      'vec3 permute(vec3 x){return mod(((x*34.0)+1.0)*x,289.0);}',
      'float snoise(vec2 v){const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);',
      'vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);',
      'vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.0);',
      'vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));',
      'vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);m=m*m;m=m*m;',
      'vec3 x=2.0*fract(p*C.www)-1.0;vec3 h=abs(x)-0.5;vec3 ox=floor(x+0.5);vec3 a0=x-ox;',
      'm*=1.79284291400159-0.85373472095314*(a0*a0+h*h);vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;',
      'return 130.0*dot(m,g);}',
      'vec3 ramp(float t){vec3 a=vec3(0.17,0.11,0.72);vec3 b=vec3(0.55,0.48,1.0);vec3 c=vec3(0.36,0.24,0.96);',
      'return t<0.5?mix(a,b,t*2.0):mix(b,c,(t-0.5)*2.0);}',
      // --- Silk (React Bits): satin folds + grain
      'float grain(vec2 tc){float G=2.71828182845904523536;vec2 r=(G*sin(G*tc));return fract(r.x*r.y*(1.0+tc.x));}',
      'void main(){',
      '  vec2 uv=gl_FragCoord.xy/uRes;',
      '  float t=uTime;',
      '  float hgt=snoise(vec2(uv.x*2.0+t*0.05,t*0.12))*0.5;',
      '  hgt=exp(hgt);hgt=(uv.y*2.0-hgt+0.2);',
      '  float inten=0.6*hgt;',
      '  float aA=smoothstep(0.2-0.25,0.2+0.25,inten);',
      '  vec3 aurora=inten*ramp(uv.x)*aA;',
      '  vec2 tex=vec2(uv.x*uRes.x/uRes.y,uv.y)*1.1;',
      '  float off=t*0.5;',
      '  tex.y+=0.03*sin(8.0*tex.x-off);',
      '  float pat=0.6+0.4*sin(5.0*(tex.x+tex.y+cos(3.0*tex.x+5.0*tex.y)+0.02*off)+sin(20.0*(tex.x+tex.y-0.1*off)));',
      '  vec3 silk=vec3(0.36,0.24,0.96)*pow(pat,3.0)*uSilk;',
      '  vec3 col=silk+aurora*uFade;',
      '  col-=grain(gl_FragCoord.xy)/40.0;',
      '  col=mix(vec3(0.02,0.02,0.028),col,0.92);',
      '  gl_FragColor=vec4(max(col,0.0),1.0);',
      '}',
    ].join('\n');
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) { host.removeChild(cv); return; }
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { host.removeChild(cv); return; }
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var uRes = gl.getUniformLocation(pr, 'uRes'), uTime = gl.getUniformLocation(pr, 'uTime'), uSilk = gl.getUniformLocation(pr, 'uSilk'), uFade = gl.getUniformLocation(pr, 'uFade');
    var silkLevel = +(host.getAttribute('data-silk') || 0.32);
    var size = function () {
      var scale = window.innerWidth < 700 ? 0.4 : 0.5;
      var w = Math.max(1, Math.round(window.innerWidth * scale)), h = Math.max(1, Math.round(window.innerHeight * scale));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(uRes, w, h);
    };
    size();
    window.addEventListener('resize', size, { passive: true });
    var start = performance.now(), last = 0, raf = 0, frozen = 3.0;
    var draw = function (now) {
      var y = window.scrollY, vh = window.innerHeight;
      gl.uniform1f(uTime, calm ? frozen : (now - start) / 1000);
      gl.uniform1f(uSilk, silkLevel);
      gl.uniform1f(uFade, Math.max(0.25, 1 - y / (vh * 1.4)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    var loop = function (now) {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30 fps
      last = now; draw(now);
    };
    if (calm) { draw(performance.now()); window.addEventListener('scroll', function () { requestAnimationFrame(draw); }, { passive: true }); return; }
    raf = requestAnimationFrame(loop);
    d.addEventListener('visibilitychange', function () {
      if (d.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { raf = requestAnimationFrame(loop); }
    });
  })();

  // ------------------------------------------------------------ header
  var nav = $('#nav');
  var onScroll = function () { if (nav) nav.classList.toggle('solid', window.scrollY > 12); };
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

  // ------------------------------------------------------------ reveal on scroll
  var rv = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // ------------------------------------------------------------ Scroll Reveal statement
  var st = $('#statement');
  if (st && !calm) {
    var words = $$('span', st), lit = -1, tick = false;
    var upd = function () {
      tick = false;
      var r = st.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.max(0, Math.min(1, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      var n = Math.round(p * words.length);
      if (n === lit) return; lit = n;
      for (var i = 0; i < words.length; i++) words[i].classList.toggle('on', i < n);
    };
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  } else if (st) $$('span', st).forEach(function (w) { w.classList.add('on'); });

  // ------------------------------------------------------------ Count Up
  var counts = $$('[data-count]');
  if (counts.length && 'IntersectionObserver' in window && !calm) {
    var co = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; co.unobserve(e.target);
        var el = e.target, end = +el.getAttribute('data-count'), suf = el.getAttribute('data-suffix') || '', t0 = performance.now();
        (function f(t) { var p = Math.min(1, (t - t0) / 1300); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(f); })(t0);
      });
    }, { threshold: 0.6 });
    counts.forEach(function (c) { co.observe(c); });
  }

  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  // ------------------------------------------------------------ Download page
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

  // ------------------------------------------------------------ Help centre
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
