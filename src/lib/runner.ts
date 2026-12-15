// Runs member code for the coding sheets and the playground, on the member's own device (no server, no cost).
// Web: a dedicated Web Worker per page session. Python runs on Pyodide, SQL on sql.js (SQLite), TypeScript is
// stripped to JavaScript with Sucrase, JavaScript runs as-is. A run that takes too long (infinite loop) is stopped by
// terminating the worker. Phones (app 1.1.0+) run the same worker inside a hidden WebView (components/RunnerHost).
import { Platform } from 'react-native';
import { call, NATIVE_RUNNER } from './runBridge';
import { COMPILED_SRC } from './compiledLangs';

export type Lang = 'python' | 'javascript' | 'typescript' | 'sql' | 'java' | 'cpp' | 'c';
export const LANG_LABEL: Record<Lang, string> = { python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript', sql: 'SQL', java: 'Java', cpp: 'C++', c: 'C' };
/** Compiled on the device; the first run downloads the compiler (Java about 4 MB, C/C++ about 25 MB). */
export const COMPILED: Lang[] = ['java', 'cpp', 'c'];
/** Types of a function question in Java/C/C++: int | long | double | bool | string, with [] for arrays. */
export interface Sig {
  params: string[];
  ret: string;
}
export const RUNNABLE_HERE = Platform.OS === 'web' ? typeof Worker !== 'undefined' : NATIVE_RUNNER;

export interface FnTest {
  args: unknown[];
  expect: unknown;
  /** The answer is a list whose order does not matter. */
  unordered?: boolean;
}
export interface SqlTest {
  expect_rows: unknown[][];
  ordered?: boolean;
}
export interface TestResult {
  pass: boolean;
  args?: unknown[];
  expect?: unknown;
  got?: unknown;
  error?: string;
}
export interface RunResult {
  ok: boolean;
  stdout: string;
  error?: string;
  tests?: TestResult[];
  table?: { columns: string[]; values: unknown[][] };
  ms: number;
}
export interface RunRequest {
  lang: Lang;
  code: string;
  /** 'free' just runs it (playground); 'tests' checks it against the problem's test cases. */
  mode: 'free' | 'tests';
  entry?: string;
  tests?: (FnTest | SqlTest)[];
  /** SQL: schema + data created before the member's query runs. */
  setup?: string;
  /** Java/C/C++ function questions. */
  sig?: Sig;
}

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const SQLJS = 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/';
const SUCRASE = 'https://esm.sh/sucrase@3.35.0?bundle';

// The worker's source. Kept as a string so it needs no bundler setup (it is loaded from a Blob URL).
export const WORKER = `
let py = null, SQL = null, sucrase = null;
const close = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => close(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && close(a[k], b[k]));
  }
  return a === b;
};
const same = (got, t) => {
  if (t.unordered && Array.isArray(got) && Array.isArray(t.expect)) {
    const k = (a) => a.map((x) => JSON.stringify(x)).sort();
    const a = k(got), b = k(t.expect);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  }
  return close(got, t.expect);
};
const fmt = (v) => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); } };
async function getPy() {
  if (!py) { importScripts('${PYODIDE}pyodide.js'); py = await loadPyodide({ indexURL: '${PYODIDE}' }); }
  return py;
}
async function getSql() {
  if (!SQL) { importScripts('${SQLJS}sql-wasm.js'); SQL = await initSqlJs({ locateFile: (f) => '${SQLJS}' + f }); }
  return SQL;
}
async function toJs(code) {
  if (!sucrase) sucrase = await import('${SUCRASE}');
  return sucrase.transform(code, { transforms: ['typescript'] }).code;
}
function pyError(e) {
  const s = String(e && e.message ? e.message : e);
  const lines = s.split('\\n').filter((l) => !/\\/lib\\/python|_pyodide|pyodide\\.asm|File "<exec>", line \\d+, in <module>$/.test(l) || /<exec>/.test(l));
  const i = lines.findIndex((l) => l.includes('<exec>'));
  return (i >= 0 ? lines.slice(i) : lines.slice(-4)).join('\\n').replace(/File "<exec>", line (\\d+)(, in <module>)?/g, 'Line $1').trim();
}
async function runJs(req, code) {
  const out = [];
  const con = { log: (...a) => out.push(a.map(fmt).join(' ')), error: (...a) => out.push(a.map(fmt).join(' ')), warn: (...a) => out.push(a.map(fmt).join(' ')), info: (...a) => out.push(a.map(fmt).join(' ')) };
  const entry = req.entry || 'solve';
  let f;
  try {
    // Wrapped in an async function so top-level await works in the playground.
    f = await new Function('console', 'return (async () => {\\n' + code + '\\n;return typeof ' + entry + " === 'function' ? " + entry + ' : undefined;\\n})()')(con);
  } catch (e) { return { ok: false, stdout: out.join('\\n'), error: String(e && e.stack ? e.stack.split('\\n')[0] : e) }; }
  if (req.mode === 'free') return { ok: true, stdout: out.join('\\n') };
  if (typeof f !== 'function') return { ok: false, stdout: out.join('\\n'), error: 'Write a function called ' + entry + '.' };
  const tests = [];
  for (const t of req.tests || []) {
    try {
      let got = f(...structuredClone(t.args));
      if (got && typeof got.then === 'function') got = await got; // async functions (Async JS practice)
      tests.push({ pass: same(got, t), args: t.args, expect: t.expect, got });
    } catch (e) { tests.push({ pass: false, args: t.args, expect: t.expect, error: String(e && e.message ? e.message : e) }); }
  }
  return { ok: tests.every((t) => t.pass), stdout: out.join('\\n'), tests };
}
async function runPy(req) {
  const p = await getPy();
  const out = [];
  p.setStdout({ batched: (s) => out.push(s) });
  p.setStderr({ batched: (s) => out.push(s) });
  const ns = p.globals.get('dict')();
  try { p.runPython(req.code, { globals: ns }); }
  catch (e) { return { ok: false, stdout: out.join('\\n'), error: pyError(e) }; }
  if (req.mode === 'free') return { ok: true, stdout: out.join('\\n') };
  const entry = (req.entry || 'solve').replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
  if (!ns.has(entry)) return { ok: false, stdout: out.join('\\n'), error: 'Write a function called ' + entry + '.' };
  const tests = (req.tests || []).map((t) => {
    try {
      ns.set('__a', JSON.stringify(t.args));
      const r = p.runPython('import json as __j\\n__j.dumps(' + entry + '(*__j.loads(__a)))', { globals: ns });
      const got = JSON.parse(r);
      return { pass: same(got, t), args: t.args, expect: t.expect, got };
    } catch (e) { return { pass: false, args: t.args, expect: t.expect, error: pyError(e) }; }
  });
  return { ok: tests.every((t) => t.pass), stdout: out.join('\\n'), tests };
}
async function runSql(req) {
  const S = await getSql();
  const db = new S.Database();
  try {
    if (req.setup) db.exec(req.setup);
    let res;
    try { res = db.exec(req.code); } catch (e) { return { ok: false, stdout: '', error: String(e && e.message ? e.message : e) }; }
    const last = res.length ? res[res.length - 1] : { columns: [], values: [] };
    const table = { columns: last.columns, values: last.values };
    if (req.mode === 'free') return { ok: true, stdout: '', table };
    const canon = (rows, ordered) => { const r = rows.map((x) => JSON.stringify(x.map((v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)))); return ordered ? r : r.sort(); };
    const tests = (req.tests || []).map((t) => {
      const a = canon(table.values, t.ordered), b = canon(t.expect_rows, t.ordered);
      return { pass: a.length === b.length && a.every((x, i) => x === b[i]), expect: t.expect_rows, got: table.values };
    });
    return { ok: tests.every((t) => t.pass), stdout: '', tests, table };
  } finally { db.close(); }
}
${COMPILED_SRC}
onmessage = async (ev) => {
  const req = ev.data, t0 = performance.now();
  let res;
  try {
    if (req.lang === 'python') res = await runPy(req);
    else if (req.lang === 'sql') res = await runSql(req);
    else if (req.lang === 'java') res = await runJava(req);
    else if (req.lang === 'cpp' || req.lang === 'c') res = await runClangLang(req, req.lang);
    else res = await runJs(req, req.lang === 'typescript' ? await toJs(req.code) : req.code);
  } catch (e) { res = { ok: false, stdout: '', error: String(e && e.message ? e.message : e) }; }
  res.ms = Math.round(performance.now() - t0);
  res.id = req.id;
  postMessage(JSON.parse(JSON.stringify(res, (k, v) => (v === undefined ? null : v))));
};
`;

let worker: Worker | null = null;
const loaded = new Set<Lang>();
let seq = 0;

function getWorker() {
  if (!worker) worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })));
  return worker;
}

// Compiled languages: compiling takes a few seconds (longer on phones), and the first run downloads the compiler.
const timeLimit = (lang: Lang, first: number) => (COMPILED.includes(lang) ? (loaded.has(lang) ? 60000 : 180000) : loaded.has(lang) ? 8000 : first);

/** Runs code. The first Python or SQL run downloads its engine (a few MB), so it gets a longer time limit. */
export function runCode(req: RunRequest): Promise<RunResult> {
  if (!RUNNABLE_HERE) return Promise.resolve({ ok: false, stdout: '', error: 'Running code needs the latest Shipyard app. Update it from shipyardapp.vercel.app, or use the web app.', ms: 0 });
  if (Platform.OS !== 'web') {
    const limit = timeLimit(req.lang, 60000);
    return call<RunResult>({ t: 'run', req }, limit, { ok: false, stdout: '', error: `Stopped after ${limit / 1000} seconds. Look for an infinite loop or a very slow step, or check your connection (the first run downloads the engine).`, ms: limit }).then((r) => {
      if (r.ms < limit) loaded.add(req.lang);
      else loaded.clear();
      return r;
    });
  }
  const w = getWorker();
  const id = ++seq;
  const limit = timeLimit(req.lang, 45000);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      w.terminate();
      worker = null;
      loaded.clear();
      resolve({ ok: false, stdout: '', error: `Stopped after ${limit / 1000} seconds. Look for an infinite loop or a very slow step.`, ms: limit });
    }, limit);
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      loaded.add(req.lang);
      resolve(ev.data as RunResult);
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ ...req, id });
  });
}
