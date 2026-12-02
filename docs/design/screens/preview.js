/* Shipyard design preview runtime.
   Lets the .dc.html screen files open directly in a browser (no build step).
   Each screen: <x-dc> holds the template, <script type="text/x-dc"> holds the Component class.
   Supports {{holes}}, <sc-for>, <sc-if>, onClick, setState, <dc-import> (as an iframe) and ?prop=value in the URL. */
(function () {
  document.write('<style>x-dc{display:none!important}</style>');

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      this.state = Object.assign({}, this.state, p);
      if (this.__render) this.__render();
    }
  }
  window.DCLogic = DCLogic;

  function lookup(path, scopes) {
    const parts = path.trim().split('.');
    if (parts[0] === 'true') return true;
    if (parts[0] === 'false') return false;
    for (let i = scopes.length - 1; i >= 0; i--) {
      const s = scopes[i];
      if (s && Object.prototype.hasOwnProperty.call(s, parts[0])) {
        let v = s[parts[0]];
        for (let j = 1; j < parts.length; j++) v = v == null ? undefined : v[parts[j]];
        return v;
      }
    }
    return undefined;
  }
  const HOLE = /\{\{([^}]+)\}\}/g;
  const fill = (str, scopes) => str.replace(HOLE, (_, p) => { const v = lookup(p, scopes); return v == null || v === false ? '' : String(v); });

  function build(node, scopes, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(fill(node.nodeValue, scopes))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'sc-for') {
      const m = /^\{\{(.+)\}\}$/.exec(node.getAttribute('list') || '');
      const list = m ? lookup(m[1], scopes) : [];
      const as = node.getAttribute('as') || 'item';
      (list || []).forEach((item, index) => {
        const sc = scopes.concat([{ [as]: item, index }]);
        node.childNodes.forEach(c => build(c, sc, out));
      });
      return;
    }
    if (tag === 'sc-if') {
      const m = /^\{\{(.+)\}\}$/.exec(node.getAttribute('value') || '');
      if (m && lookup(m[1], scopes)) node.childNodes.forEach(c => build(c, scopes, out));
      return;
    }
    if (tag === 'dc-import') {
      const name = node.getAttribute('name');
      const q = [];
      for (const a of node.attributes) if (a.name !== 'name' && !a.name.startsWith('hint')) q.push(encodeURIComponent(a.name) + '=' + encodeURIComponent(fill(a.value, scopes)));
      const size = (node.getAttribute('hint-size') || '390px,844px').split(',');
      const f = document.createElement('iframe');
      f.src = name + '.dc.html' + (q.length ? '?' + q.join('&') : '');
      f.style.cssText = 'display:block;border:0;width:' + size[0] + ';height:' + size[1];
      out.push(f);
      return;
    }
    const el = document.createElementNS(node.namespaceURI || 'http://www.w3.org/1999/xhtml', node.localName);
    for (const a of node.attributes) {
      if (a.name.startsWith('hint-')) continue;
      if (/^on[a-z]+$/i.test(a.name)) {
        const m = /^\{\{(.+)\}\}$/.exec(a.value);
        if (m) { el.__h = el.__h || {}; el.__h[a.name.slice(2).toLowerCase()] = lookup(m[1], scopes); }
        continue;
      }
      el.setAttribute(a.name, fill(a.value, scopes));
    }
    const kids = [];
    (node.content || node).childNodes.forEach(c => build(c, scopes, kids));
    kids.forEach(k => el.appendChild(k));
    out.push(el);
  }

  function bindHandlers(el, h) {
    el.__cur = h || {};
    el.__bound = el.__bound || {};
    for (const ev in el.__cur) if (!el.__bound[ev]) {
      el.__bound[ev] = true;
      el.addEventListener(ev, e => { const fn = el.__cur[ev]; if (typeof fn === 'function') fn(e); });
    }
  }

  // Minimal DOM morph so elements persist between renders (keeps CSS transitions smooth).
  function morph(cur, next) {
    if (cur.nodeType !== next.nodeType || cur.nodeName !== next.nodeName || (cur.nodeName === 'IFRAME' && cur.src !== next.src)) {
      cur.replaceWith(next); if (next.nodeType === 1) bindTree(next); return;
    }
    if (cur.nodeType === 3) { if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue; return; }
    for (const a of [...cur.attributes]) if (!next.hasAttribute(a.name)) cur.removeAttribute(a.name);
    for (const a of next.attributes) if (cur.getAttribute(a.name) !== a.value) cur.setAttribute(a.name, a.value);
    bindHandlers(cur, next.__h);
    if (cur.nodeName === 'IFRAME') return;
    const cn = [...cur.childNodes], nn = [...next.childNodes];
    nn.forEach((n, i) => { if (cn[i]) morph(cn[i], n); else { cur.appendChild(n); if (n.nodeType === 1) bindTree(n); } });
    for (let i = nn.length; i < cn.length; i++) cn[i].remove();
  }
  function bindTree(el) { bindHandlers(el, el.__h); el.querySelectorAll('*').forEach(c => bindHandlers(c, c.__h)); }

  function parseVal(v, def) {
    if (typeof def === 'boolean') return v === 'true' || v === '';
    if (typeof def === 'number') return Number(v);
    return v;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const xdc = document.querySelector('x-dc');
    const script = document.querySelector('script[type="text/x-dc"]');
    if (!xdc || !script) return;
    const helmet = xdc.querySelector('helmet');
    if (helmet) [...helmet.childNodes].forEach(n => document.head.appendChild(n));
    const tpl = [...xdc.childNodes].filter(n => n !== helmet);

    const defs = JSON.parse(script.getAttribute('data-props') || '{}');
    const props = {};
    for (const k in defs) if (k[0] !== '$' && defs[k] && 'default' in defs[k]) props[k] = defs[k].default;
    new URLSearchParams(location.search).forEach((v, k) => { props[k] = parseVal(v, defs[k] && defs[k].default); });

    const Component = new Function('DCLogic', script.textContent + '\n;return Component;')(DCLogic);
    const comp = new Component(props);
    const host = document.createElement('div');
    document.body.appendChild(host);
    document.body.style.margin = '0';

    const draw = () => {
      const vals = comp.renderVals ? comp.renderVals() : {};
      const out = [];
      tpl.forEach(n => build(n, [vals], out));
      const frag = document.createElement('div');
      out.forEach(n => frag.appendChild(n));
      if (!host.firstChild) { out.forEach(n => host.appendChild(n)); bindTree(host); }
      else morph(host, Object.assign(frag, { __h: null }));
    };
    comp.__render = draw;
    draw();
    if (comp.componentDidMount) comp.componentDidMount();
    window.addEventListener('beforeunload', () => comp.componentWillUnmount && comp.componentWillUnmount());
  });
})();
