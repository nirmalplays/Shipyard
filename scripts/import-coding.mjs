// Loads scripts/coding-bank.mjs into coding_sheets / coding_problems (upsert; problems no longer in the bank are
// hidden, not deleted, so members' progress survives). Expected answers are computed here from each problem's
// reference solution (function problems) or by running the reference query on SQLite (SQL problems).
// Usage: node scripts/import-coding.mjs [--dry]
// SQL needs sql.js: `npm i --no-save sql.js@1.10.3`, or point SQLJS_DIR at a folder whose node_modules has it.
// Reads SUPABASE_DB_URL from .env.local. Never prints secrets.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { SHEETS, DSA, PYTHON, JAVASCRIPT, SQL, SQL_SETUP } from './coding-bank.mjs';

// Every sheet's problems: the core bank plus scripts/coding/*.mjs (each exports sheet = '<sheet id>' and problems = [...]).
const BANK = { dsa: [...DSA], python: [...PYTHON], javascript: [...JAVASCRIPT], sql: [...SQL] };
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'coding');
for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.mjs') && !x.startsWith('_')).sort() : []) {
  const m = await import('file:///' + path.join(dir, f).replace(/\\/g, '/'));
  (BANK[m.sheet] ??= []).push(...m.problems);
  // A file can define its own sheet: export const meta = { title, blurb, skill_topic, sort, langs? }
  if (m.meta && !SHEETS.some((x) => x.id === m.sheet)) SHEETS.push({ id: m.sheet, kind: 'practice', ...m.meta });
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dry = process.argv.includes('--dry');

// ---- starters
const pyName = (s) => s.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
function pyType(t) {
  t = t.trim();
  if (t.endsWith('[]')) return `list[${pyType(t.slice(0, -2))}]`;
  if (t === 'number') return 'int';
  if (t === 'string') return 'str';
  if (t === 'boolean') return 'bool';
  const rec = t.match(/^Record<(\w+),\s*(.+)>$/);
  if (rec) return `dict[${pyType(rec[1])}, ${pyType(rec[2])}]`;
  if (t.startsWith('{')) return 'dict';
  return 'object';
}
function starters(sig, langs) {
  const [entry, params, ret] = sig;
  const out = {};
  const as = ret.startsWith('Promise') ? 'async ' : '';
  if (langs.includes('python'))
    out.python = { starter: `def ${pyName(entry)}(${params.map(([n, t]) => `${pyName(n)}: ${pyType(t)}`).join(', ')}) -> ${pyType(ret)}:\n    # Write your code here\n    pass\n` };
  if (langs.includes('javascript'))
    out.javascript = { starter: `${as}function ${entry}(${params.map(([n]) => n).join(', ')}) {\n  // Write your code here\n}\n` };
  if (langs.includes('typescript'))
    out.typescript = { starter: `${as}function ${entry}(${params.map(([n, t]) => `${n}: ${t}`).join(', ')}): ${ret} {\n  // Write your code here\n}\n` };
  return out;
}

// ---- Java, C++ and C (DSA-style sheets). Types come from the TypeScript signature plus the actual test values:
// a number is int if every value fits in 32 bits, long if it is a larger whole number, double otherwise.
const COMPILED_SHEETS = new Set(['dsa', 'arrays', 'algorithms', 'graphs']);
const RESERVED = new Set('abstract assert auto bool boolean break byte case catch char class const continue default delete do double else enum extends final finally float for friend goto if implements import inline instanceof int interface long namespace native new operator package private protected public register return short signed sizeof static struct super switch synchronized template this throw throws transient try typedef typename union unsigned using var virtual void volatile while'.split(' '));
const DOUBLE_WORDS = /\b(average|mean|median|ratio|probability|decimal|fraction)\b/i;
function numKind(values) {
  if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  if (values.some((v) => !Number.isInteger(v))) return 'double';
  if (values.some((v) => Math.abs(v) > 2147483647)) return 'long';
  return 'int';
}
// ts type + every value seen for it -> neutral type ('int[]', 'string', ...) or null if Java/C/C++ cannot take it
function neutral(ts, values, preferDouble) {
  ts = ts.trim();
  if (ts.endsWith('[]')) {
    if (!values.every(Array.isArray)) return null;
    const inner = neutral(ts.slice(0, -2), values.flat(), preferDouble);
    return inner && inner + '[]';
  }
  if (ts === 'string') return values.every((v) => typeof v === 'string') ? 'string' : null;
  if (ts === 'boolean') return values.every((v) => typeof v === 'boolean') ? 'bool' : null;
  if (ts === 'number') { const k = numKind(values); return k && (preferDouble ? 'double' : k); }
  return null;
}
const depthOf = (t) => (t.match(/\[\]/g) ?? []).length;
const baseOf = (t) => t.replace(/\[\]/g, '');
const J = { int: 'int', long: 'long', double: 'double', bool: 'boolean', string: 'String' };
const CP = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'string' };
const CC = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'char*' };
const jT = (t) => J[baseOf(t)] + '[]'.repeat(depthOf(t));
const cppT = (t) => { let s = CP[baseOf(t)]; for (let i = 0; i < depthOf(t); i++) s = `vector<${s}>`; return s; };
const zero = { int: '0', long: '0', double: '0.0', bool: 'false' };
function compiledStarters(p, tests) {
  const [entry, params, ret] = p.sig;
  const dbl = DOUBLE_WORDS.test(p.title + ' ' + p.statement);
  const ps = params.map(([, t], k) => neutral(t, tests.map((x) => x.args[k]), false));
  const r = neutral(ret, tests.map((x) => x.expect), dbl && ret.trim() === 'number');
  if (!r || ps.some((x) => !x)) return {};
  const names = params.map(([n]) => (RESERVED.has(n) ? n + '_' : n));
  const sig = { params: ps, ret: r };
  const out = {};
  out.java = { sig, starter: `import java.util.*;\n\nclass Solution {\n    public ${jT(r)} ${entry}(${ps.map((t, k) => `${jT(t)} ${names[k]}`).join(', ')}) {\n        // Write your code here\n        return ${depthOf(r) || r === 'string' ? 'null' : zero[r]};\n    }\n}\n` };
  out.cpp = { sig, starter: `class Solution {\npublic:\n    ${cppT(r)} ${entry}(${ps.map((t, k) => `${depthOf(t) ? cppT(t) + '&' : cppT(t)} ${names[k]}`).join(', ')}) {\n        // Write your code here\n        return {};\n    }\n};\n` };
  // C: whole numbers, decimals, true/false and text, plus one-level number arrays (passed with their length).
  const cOk = ps.every((t) => depthOf(t) === 0 || (depthOf(t) === 1 && ['int', 'long', 'double'].includes(baseOf(t)))) && depthOf(r) === 0;
  if (cOk) {
    const cps = ps.map((t, k) => (depthOf(t) ? `${CC[baseOf(t)]}* ${names[k]}, int ${names[k]}Size` : `${CC[t]} ${names[k]}`));
    out.c = { sig, starter: `#include <stdbool.h>\n\n${CC[r]} ${entry}(${cps.join(', ')}) {\n    // Write your code here\n    return ${r === 'string' ? '""' : zero[r]};\n}\n` };
  }
  return out;
}

// Options are written with the right answer anywhere (often first); shuffle them, seeded by the question id so the
// order is stable between imports, and remap the answer index.
function shuffled(id, options, answer) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0), (h ^= h >>> 13), (h >>> 0) / 4294967296);
  const idx = options.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return { options: idx.map((i) => options[i]), answer: idx.indexOf(answer) };
}

// ---- rows
const rows = [];
const add = async (sheet, list, langs) => {
  for (const [i, p] of list.entries()) {
    const base = { id: p.id, sheet_id: sheet, topic: p.topic, subtopic: '', title: p.title, difficulty: p.difficulty, sort: (i + 1) * 10, must_do: !!p.must_do, hints: p.hints ?? [], source: p.type === 'link' ? 'LeetCode' : 'Shipyard' };
    if (p.type === 'link') rows.push({ ...base, kind: 'code', statement: '', langs: {}, entry: '', setup: '', tests: [], external_url: p.url });
    else if (p.type === 'mcq') {
      if (!(p.answer >= 0 && p.answer < p.options.length) || new Set(p.options).size !== p.options.length) throw new Error(`${p.id}: bad options/answer`);
      rows.push({ ...base, kind: 'mcq', statement: p.statement, langs: {}, entry: '', setup: '', tests: [shuffled(p.id, p.options, p.answer)], explanation: p.explanation ?? '', external_url: null });
    } else if (p.type === 'typed') {
      if (!p.accept?.length) throw new Error(`${p.id}: no accepted answers`);
      rows.push({ ...base, kind: 'typed', statement: p.statement, langs: {}, entry: '', setup: '', tests: [{ accept: p.accept, ...(p.exact ? { exact: true } : {}) }], explanation: p.explanation ?? '', external_url: null });
    } else if (p.type === 'web') {
      rows.push({ ...base, kind: 'web', statement: p.statement, langs: { html: { starter: p.starter } }, entry: '', setup: '', tests: p.checks, explanation: p.explanation ?? '', external_url: null, ref: { lang: 'html', code: p.ref } });
    }
    else if (p.type === 'fn') {
      const tests = [];
      for (const args of p.args) {
        const expect = await p.ref(...structuredClone(args));
        if (expect === undefined) throw new Error(`${p.id}: reference returned undefined for ${JSON.stringify(args)}`);
        tests.push(p.unordered ? { args, expect, unordered: true } : { args, expect });
      }
      rows.push({ ...base, kind: 'code', explanation: p.explanation ?? '', statement: p.statement, langs: { ...starters(p.sig, langs), ...(COMPILED_SHEETS.has(sheet) ? compiledStarters(p, tests) : {}) }, entry: p.sig[0], setup: '', tests, external_url: null, ref: { lang: 'javascript', code: p.ref.toString() } });
    }
  }
};
for (const sh of SHEETS) {
    await add(sh.id, (BANK[sh.id] ?? []).filter((p) => p.type !== 'sql'), sh.langs ?? ['python', 'javascript', 'typescript']);
}

const req = createRequire(process.env.SQLJS_DIR ? path.join(process.env.SQLJS_DIR, 'x.js') : import.meta.url);
const initSqlJs = req('sql.js');
const S = await initSqlJs();
const sqlRows = (setup, q) => { const db = new S.Database(); db.exec(setup); try { const r = db.exec(q); return r.length ? r[r.length - 1].values : []; } finally { db.close(); } };
(BANK.sql ?? []).filter((p) => p.type === 'sql').forEach((p, i) => {
  const setup = (p.setup ?? SQL_SETUP).trim();
  const values = sqlRows(setup, p.ref);
  if (!values.length) throw new Error(`${p.id}: reference query returned no rows`);
  if (p.check) { const v2 = sqlRows(setup, p.check); if (JSON.stringify([...v2].map(String).sort()) !== JSON.stringify([...values].map(String).sort())) throw new Error(`${p.id}: check query disagrees with reference`); }
  rows.push({ kind: 'sql', explanation: p.explanation ?? '', id: p.id, sheet_id: 'sql', topic: p.topic, subtopic: '', title: p.title, difficulty: p.difficulty, sort: (i + 1) * 10, must_do: !!p.must_do, hints: p.hints ?? [], source: 'Shipyard',
    statement: p.statement, langs: { sql: { starter: '-- Write your query here. The tables are listed above.\nSELECT \n' } }, entry: '', setup, tests: [{ expect_rows: values, ordered: !!p.ordered }], external_url: null, ref: { lang: 'sql', code: p.ref } });
});

const ids = new Set();
for (const r of rows) { if (ids.has(r.id)) throw new Error(`duplicate id ${r.id}`); ids.add(r.id); }
const count = (s) => rows.filter((r) => r.sheet_id === s).length;
console.log(SHEETS.map((s) => `${s.id}: ${count(s.id)} (${rows.filter((r) => r.sheet_id === s.id && r.external_url).length} link-outs)`).join(' | '));

if (dry) {
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(rows.filter((r) => r.langs?.java || r.langs?.cpp)));
  const pos = [0, 0, 0, 0, 0];
  for (const r of rows) if (r.kind === 'mcq') pos[r.tests[0].answer]++;
  console.log('quiz answer positions A-E:', pos.join(' '), '| total', rows.length);
  const sample = process.argv[process.argv.indexOf('--dry') + 1];
  if (sample) console.log(JSON.stringify(rows.find((r) => r.id === sample), null, 2));
  process.exit(0);
}

for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  await c.query('begin');
  for (const s of SHEETS)
    await c.query(`insert into coding_sheets (id, title, blurb, kind, sort, skill_topic, live) values ($1,$2,$3,$4,$5,$6,true)
      on conflict (id) do update set title=excluded.title, blurb=excluded.blurb, kind=excluded.kind, sort=excluded.sort, skill_topic=excluded.skill_topic, live=true`, [s.id, s.title, s.blurb, s.kind, s.sort, s.skill_topic ?? null]);
  await c.query('update coding_sheets set live = false where not (id = any($1))', [SHEETS.map((s) => s.id)]);
  for (const r of rows)
    await c.query(`insert into coding_problems (id, sheet_id, topic, subtopic, title, difficulty, sort, must_do, statement, langs, entry, setup, tests, hints, external_url, source, kind, explanation, live)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,true)
      on conflict (id) do update set sheet_id=excluded.sheet_id, topic=excluded.topic, subtopic=excluded.subtopic, title=excluded.title, difficulty=excluded.difficulty,
        sort=excluded.sort, must_do=excluded.must_do, statement=excluded.statement, langs=excluded.langs, entry=excluded.entry, setup=excluded.setup,
        tests=excluded.tests, hints=excluded.hints, external_url=excluded.external_url, source=excluded.source, kind=excluded.kind, explanation=excluded.explanation, live=true`,
      [r.id, r.sheet_id, r.topic, r.subtopic, r.title, r.difficulty, r.sort, r.must_do, r.statement, JSON.stringify(r.langs), r.entry, r.setup, JSON.stringify(r.tests), JSON.stringify(r.hints), r.external_url, r.source, r.kind, r.explanation ?? '']);
  for (const r of rows) if (r.ref) await c.query('insert into coding_refs (problem_id, lang, code) values ($1,$2,$3) on conflict (problem_id, lang) do update set code = excluded.code', [r.id, r.ref.lang, r.ref.code]);
  const hidden = await c.query('update coding_problems set live = false where live and not (id = any($1)) returning id', [[...ids]]);
  await c.query('commit');
  console.log(`imported ${rows.length} problems in ${SHEETS.length} sheets${hidden.rowCount ? `, hid ${hidden.rowCount} removed` : ''}`);
} catch (e) {
  await c.query('rollback').catch(() => {});
  console.error('FAILED (rolled back):', e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
