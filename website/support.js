/* Ducky, Shipyard's help bot: chat UI. Talks to /api/chat (Groq, server-side key). Answers are rendered from a tiny,
   safe markdown subset (escaped first, then **bold**, links and lists). */
(function () {
  'use strict';
  var log = document.getElementById('chat-log'), form = document.getElementById('chat-form'), input = document.getElementById('chat-q');
  var chips = document.getElementById('chips'), reset = document.getElementById('chat-reset');
  if (!log || !form) return;
  var KEY = 'sy-ducky', history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { history = []; }
  var first = log.innerHTML, busy = false;

  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function md(s) {
    var h = esc(s.trim());
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|[a-z]+\.html[^\s)]*|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    h = h.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    h = h.replace(/(^|\s)([\w.+-]+@[\w-]+\.[\w.]+)/g, '$1<a href="mailto:$2">$2</a>');
    var out = [], list = null;
    h.split(/\n/).forEach(function (line) {
      var m = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (m) { var tag = m[1] ? 'ol' : 'ul'; if (!list || list.tag !== tag) { list = { tag: tag, items: [] }; out.push(list); } list.items.push(m[2]); }
      else if (line.trim()) { list = null; out.push('<p>' + line + '</p>'); }
      else list = null;
    });
    return out.map(function (x) { return typeof x === 'string' ? x : '<' + x.tag + '>' + x.items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</' + x.tag + '>'; }).join('');
  }
  function add(role, text, cls) {
    var d = document.createElement('div');
    d.className = 'msg ' + (role === 'user' ? 'me' : 'bot') + (cls ? ' ' + cls : '');
    if (role === 'user') { var p = document.createElement('p'); p.textContent = text; d.appendChild(p); } else d.innerHTML = md(text);
    log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  history.forEach(function (m) { add(m.role, m.content); });
  if (history.length) chips.hidden = true;

  function ask(q) {
    q = (q || '').trim();
    if (!q || busy) return;
    busy = true; chips.hidden = true; input.value = '';
    add('user', q);
    history.push({ role: 'user', content: q });
    var t = document.createElement('div'); t.className = 'msg bot'; t.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; log.appendChild(t); log.scrollTop = log.scrollHeight;
    form.querySelector('button').disabled = true;
    fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history.slice(-10) }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'error'); return j; }); })
      .then(function (j) { t.remove(); add('assistant', j.reply); history.push({ role: 'assistant', content: j.reply }); sessionStorage.setItem(KEY, JSON.stringify(history.slice(-20))); })
      .catch(function (e) {
        t.remove(); history.pop();
        add('assistant', (/busy|limit/i.test(e.message) ? 'I\'m getting a lot of questions right now. Give me a few seconds and ask again.' : 'Sorry, I couldn\'t reach my brain just now.') + ' You can also check the [Help centre](help.html) or email shipyardcustomersupport@gmail.com.', 'err');
      })
      .then(function () { busy = false; form.querySelector('button').disabled = false; input.focus(); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) ask(b.textContent); });
  reset.addEventListener('click', function () { history = []; sessionStorage.removeItem(KEY); log.innerHTML = first; chips.hidden = false; input.focus(); });
  var pre = new URLSearchParams(location.search).get('q'); if (pre) ask(pre);
})();
