// Turns Part 4 (voices) and Part 14 (life stories) of docs/bots-voice-playbook.md into data files.
// Usage: node scripts/bots/_parse.mjs
import fs from 'fs';
const L = fs.readFileSync('docs/bots-voice-playbook.md', 'utf8').split(/\r?\n/);
const at = (re, from = 0) => L.findIndex((l, i) => i >= from && re.test(l));
const block = (a, b) => L.slice(a, b);
const heads = (lines) => { const o = {}; let k = null; for (const l of lines) { const m = l.match(/^### .*\(@([a-z0-9_.]+)\)/); if (m) { k = m[1]; o[k] = []; } else if (/^#{2,3} /.test(l)) k = null; else if (k) o[k].push(l); } return o; };
const clean = (s) => s.replace(/\*\*/g, '').replace(/\*([^*]+)\*/g, '$1').replace(/`/g, '').trim();
const field = (ls, n) => { const l = ls.find((x) => x.startsWith(`- **${n}`)); return l ? l.replace(/^- \*\*[^*]+\*\*\s*/, '') : ''; };
const list = (ls, n) => { const i = ls.findIndex((x) => x.startsWith(`- **${n}`)); const out = []; for (let j = i + 1; i >= 0 && j < ls.length && /^\s+- /.test(ls[j]); j++) { const m = ls[j].match(/`(.+?)`(?:\s|$)/) ?? ls[j].match(/``(.+)``/); if (m) out.push(m[1].replace(/\\n/g, '\n').trim()); } return out; };
// split on commas/semicolons that aren't inside brackets
const split = (s, re) => { const out = []; let d = 0, cur = ''; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (!d && re.test(c)) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(clean).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean); };

const v4 = heads(block(at(/^## 4\. /), at(/^## 5\. /)));
const voices = {};
for (const [u, ls] of Object.entries(v4)) voices[u] = {
  typing: clean(field(ls, 'Typing')), length: clean(field(ls, 'Length')), habits: clean(field(ls, 'Tics')),
  topics: split(field(ls, 'Talks about'), /[,;]/), opinions: split(field(ls, 'Opinions'), /;/), never: clean(field(ls, 'Never')),
  post_examples: list(ls, 'Post examples'), chat_examples: list(ls, 'Chat examples'),
};
fs.writeFileSync('scripts/bots/voices.json', JSON.stringify(voices, null, 1));

const FACET = [[/^Now/, 'now'], [/^Family/, 'family'], [/^Childhood/, 'childhood'], [/^School/, 'school'], [/^How (he|she) got/, 'coding'], [/^College life/, 'college'], [/^Weekly/, 'timetable'], [/^This month/, 'this_month'], [/^Watches/, 'tastes'], [/^Phone/, 'devices'], [/^Inner/, 'inner'], [/^Romance/, 'romance'], [/^Doesn't know/, 'limits']];
const v14 = heads(block(at(/^## 14\. /), at(/^### 14\.1/)));
const life = {};
for (const [u, ls] of Object.entries(v14)) {
  life[u] = [];
  for (const l of ls) {
    const m = l.match(/^- \*\*([^*]+?):?\*\*:?\s*(.+)$/); if (!m) continue;
    const facet = FACET.find(([r]) => r.test(m[1]))?.[1]; if (!facet) { console.log('??', u, m[1]); continue; }
    // one fact per sentence (not inside brackets or quotes)
    const parts = []; let d = 0, cur = '';
    const s = clean(m[2]);
    for (let i = 0; i < s.length; i++) { const c = s[i]; cur += c; if (c === '(') d++; if (c === ')') d--; if (!d && /[.]/.test(c) && /^\s+[A-Z"0-9]/.test(s.slice(i + 1, i + 4)) && !/\b(B|Tech|Dr|Mr|St|vs|[A-Z])\.$/.test(cur.replace(/.*\s/, ' ')) ) { parts.push(cur.trim()); cur = ''; } }
    if (cur.trim()) parts.push(cur.trim());
    const label = { timetable: 'Usual week', this_month: 'This month', tastes: 'Likes', devices: 'Devices', romance: 'Romance', inner: 'Inner life', limits: "Doesn't know about" }[facet];
    for (const p of parts) if (p.length > 3) life[u].push({ facet, fact: (label ? label + ': ' : '') + p.replace(/\((?:the )?13\.3[^)]*\)/, '').trim() });
  }
}
fs.writeFileSync('scripts/bots/life_stories.json', JSON.stringify(life, null, 1));
for (const u of Object.keys(voices)) console.log(u, voices[u].post_examples.length, voices[u].chat_examples.length, voices[u].topics.length, voices[u].opinions.length, 'life', life[u]?.length);
