// Java, C and C++ for the runner worker (src/lib/runner.ts). Compilers are WebAssembly builds served from
// shipyardapp.vercel.app/rt/ (scripts/vendor-runtimes.mjs) and run on the member's device: javac + TeaVM for Java,
// Clang for C/C++. The compiled program runs in a nested worker so an infinite loop can be stopped without throwing the
// compiler away.
//
// Function questions: the member writes `class Solution` (Java/C++) or a plain function (C), and a generated main()
// calls it once per test with the arguments written as literals, printing each answer as JSON on a marked line.
// The signature types come from the question (langs[lang].sig): int | long | double | bool | string, with [] for arrays.
//
// This is plain JavaScript kept as a raw string (it runs inside a Worker), so: no backticks and no dollar-brace in it.
export const COMPILED_SRC = String.raw`
const RT = 'https://shipyardapp.vercel.app/rt/';
const MARK = String.fromCharCode(1);
let javac = null, clang = null;

async function getJavac() {
  if (!javac) {
    const rt = await import(RT + 'java1/compiler.wasm-runtime.js');
    const t = await rt.load(RT + 'java1/compiler.wasm');
    const C = t.exports.createCompiler();
    const bin = async (f) => { const r = await fetch(RT + 'java1/' + f); if (!r.ok) throw new Error('Could not download the Java compiler.'); return new Int8Array(await r.arrayBuffer()); };
    const [sdk, lib] = await Promise.all([bin('compile-classlib-teavm.bin'), bin('runtime-classlib-teavm.bin')]);
    C.setSdk(sdk);
    C.setTeaVMClasslib(lib);
    const diags = [];
    C.onDiagnostic((d) => diags.push(d));
    javac = { C, diags };
  }
  return javac;
}
async function getClang() {
  if (!clang) {
    const m = await import(RT + 'clang22/bundle.js');
    const r = await fetch(RT + 'clang22/stdcpp.h');
    if (!r.ok) throw new Error('Could not download the C/C++ compiler.');
    clang = { run: m.runClang, hdr: await r.text() };
  }
  return clang;
}

// ---- running a compiled program (nested worker, stoppable)
const RUN_SRC = [
  'let buf = "", sent = 0;',
  'const flush = (all) => { const i = all ? buf.length : buf.lastIndexOf("\\n") + 1; if (i > 0) { if (sent < 300000) postMessage({ out: buf.slice(0, i) }); sent += i; buf = buf.slice(i); } };',
  'const put = (s) => { buf += s; if (s.indexOf("\\n") >= 0 || buf.length > 4096) flush(false); };',
  'const finish = (err, code) => { flush(true); postMessage({ done: true, err: err || "", code: code || 0, cut: sent >= 300000 }); };',
  'const msg = (x) => String(x && x.message ? x.message : x);',
  'onmessage = async (e) => {',
  '  const d = e.data;',
  '  if (d.kind === "java") {',
  '    try {',
  '      const rt = await import(d.rt + "java1/compiler.wasm-runtime.js");',
  '      const m = await rt.load(d.bytes, { installImports(o) { o.teavmConsole.putcharStdout = (c) => put(String.fromCharCode(c)); o.teavmConsole.putcharStderr = (c) => put(String.fromCharCode(c)); } });',
  '      m.exports.main([]);',
  '      finish();',
  '    } catch (x) { finish(msg(x)); }',
  '    return;',
  '  }',
  '  let mem = null; const dec = [new TextDecoder(), new TextDecoder()];',
  '  class Exit { constructor(c) { this.code = c; } }',
  '  const v = () => new DataView(mem.buffer);',
  '  const imp = {',
  '    fd_write(fd, iovs, n, nw) { let t = 0; for (let i = 0; i < n; i++) { const p = v().getUint32(iovs + i * 8, true), l = v().getUint32(iovs + i * 8 + 4, true); put(dec[fd === 2 ? 1 : 0].decode(new Uint8Array(mem.buffer, p, l), { stream: true })); t += l; } v().setUint32(nw, t, true); return 0; },',
  '    fd_read(fd, iovs, n, nr) { v().setUint32(nr, 0, true); return 0; },',
  '    proc_exit(c) { throw new Exit(c); },',
  '    environ_sizes_get(a, b) { v().setUint32(a, 0, true); v().setUint32(b, 0, true); return 0; },',
  '    environ_get() { return 0; },',
  '    args_sizes_get(a, b) { v().setUint32(a, 0, true); v().setUint32(b, 0, true); return 0; },',
  '    args_get() { return 0; },',
  '    clock_time_get(id, prec, p) { v().setBigUint64(p, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return 0; },',
  '    random_get(p, l) { crypto.getRandomValues(new Uint8Array(mem.buffer, p, l)); return 0; },',
  '    fd_fdstat_get(fd, p) { v().setUint8(p, 2); return 0; },',
  '  };',
  '  const wasi = new Proxy(imp, { get: (o, k) => o[k] || (() => 52) });',
  '  try {',
  '    const inst = new WebAssembly.Instance(new WebAssembly.Module(d.bytes), { wasi_snapshot_preview1: wasi });',
  '    mem = inst.exports.memory;',
  '    inst.exports._start();',
  '    finish();',
  '  } catch (x) { if (x instanceof Exit) finish("", x.code); else finish(msg(x)); }',
  '};',
].join('\n');
let runUrl = null;
function runProgram(kind, bytes, limitMs) {
  if (!runUrl) runUrl = URL.createObjectURL(new Blob([RUN_SRC], { type: 'text/javascript' }));
  return new Promise((resolve) => {
    const w = new Worker(runUrl);
    let out = '';
    const timer = setTimeout(() => { w.terminate(); resolve({ out, err: '', timeout: true }); }, limitMs);
    w.onmessage = (e) => {
      if (e.data.out) out += e.data.out;
      if (e.data.done) { clearTimeout(timer); w.terminate(); resolve({ out, err: e.data.err, code: e.data.code, cut: e.data.cut }); }
    };
    w.onerror = (e) => { clearTimeout(timer); w.terminate(); resolve({ out, err: e.message || 'The program could not start.' }); };
    w.postMessage({ kind, bytes, rt: RT });
  });
}
function crashText(err, lang) {
  const s = String(err || '');
  if (/null pointer/i.test(s)) return 'NullPointerException';
  if (/array element access out of bounds/i.test(s)) return 'ArrayIndexOutOfBoundsException';
  if (/call stack/i.test(s)) return 'Stack overflow: too much recursion.';
  if (/divide by zero/i.test(s)) return lang === 'java' ? 'ArithmeticException: / by zero' : 'Division by zero.';
  if (/memory access out of bounds/i.test(s)) return 'Invalid memory access (like a segmentation fault): an index or pointer went outside its array.';
  if (/unreachable/i.test(s)) return lang === 'java' ? 'The program crashed.' : 'The program crashed (abort).';
  if (/could not fetch message/.test(s)) return 'An exception was thrown.';
  return s || 'The program crashed.';
}

// ---- literals (test arguments written into the generated source)
const sLit = (s) => '"' + Array.from(s).map((ch) => {
  const c = ch.codePointAt(0);
  if (ch === '"') return '\\"';
  if (ch === '\\') return '\\\\';
  if (ch === '\n') return '\\n';
  if (ch === '\t') return '\\t';
  if (ch === '\r') return '\\r';
  if (c < 32 || c === 127) return '\\' + c.toString(8).padStart(3, '0');
  return ch;
}).join('') + '"';
const base = (t) => t.replace(/\[\]/g, '');
const depth = (t) => (t.length - base(t).length) / 2;
function scalar(b, v, lang) {
  if (b === 'string') return sLit(String(v));
  if (b === 'bool') return v ? 'true' : 'false';
  if (b === 'double') { const s = String(Number(v)); return /[.e]/.test(s) ? s : s + '.0'; }
  if (b === 'long') return String(v) + (lang === 'java' ? 'L' : 'LL');
  return String(v);
}
function lit(t, v, lang) {
  if (depth(t) === 0) return scalar(base(t), v, lang);
  return '{' + v.map((x) => lit(t.slice(0, -2), x, lang)).join(', ') + '}';
}
const JT = { int: 'int', long: 'long', double: 'double', bool: 'boolean', string: 'String' };
const CT = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'string' };
const jType = (t) => JT[base(t)] + '[]'.repeat(depth(t));
function cppType(t) { let s = CT[base(t)]; for (let i = 0; i < depth(t); i++) s = 'vector<' + s + '>'; return s; }

// ---- harnesses
const JAVA_ENC = [
  'static void w(StringBuilder b, Object o) {',
  '  if (o == null) { b.append("null"); return; }',
  '  if (o instanceof String) { String s = (String) o; b.append((char) 34); for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); if (c == 34 || c == 92) { b.append((char) 92); b.append(c); } else if (c < 32) { b.append((char) 92); b.append("u00"); b.append(Character.forDigit(c >> 4, 16)); b.append(Character.forDigit(c & 15, 16)); } else b.append(c); } b.append((char) 34); return; }',
  '  if (o instanceof Character) { w(b, String.valueOf(o)); return; }',
  '  if (o instanceof Double || o instanceof Float) { double d = ((Number) o).doubleValue(); if (Double.isNaN(d) || Double.isInfinite(d)) b.append("null"); else b.append(Double.toString(d)); return; }',
  '  if (o instanceof Number || o instanceof Boolean) { b.append(o.toString()); return; }',
  '  if (o instanceof int[]) { int[] x = (int[]) o; b.append((char) 91); for (int i = 0; i < x.length; i++) { if (i > 0) b.append((char) 44); b.append(x[i]); } b.append((char) 93); return; }',
  '  if (o instanceof long[]) { long[] x = (long[]) o; b.append((char) 91); for (int i = 0; i < x.length; i++) { if (i > 0) b.append((char) 44); b.append(x[i]); } b.append((char) 93); return; }',
  '  if (o instanceof double[]) { double[] x = (double[]) o; b.append((char) 91); for (int i = 0; i < x.length; i++) { if (i > 0) b.append((char) 44); w(b, x[i]); } b.append((char) 93); return; }',
  '  if (o instanceof boolean[]) { boolean[] x = (boolean[]) o; b.append((char) 91); for (int i = 0; i < x.length; i++) { if (i > 0) b.append((char) 44); b.append(x[i]); } b.append((char) 93); return; }',
  '  if (o instanceof char[]) { w(b, new String((char[]) o)); return; }',
  '  if (o instanceof Object[]) { Object[] x = (Object[]) o; b.append((char) 91); for (int i = 0; i < x.length; i++) { if (i > 0) b.append((char) 44); w(b, x[i]); } b.append((char) 93); return; }',
  '  if (o instanceof java.util.Collection) { b.append((char) 91); boolean f = true; for (Object x : (java.util.Collection<?>) o) { if (!f) b.append((char) 44); f = false; w(b, x); } b.append((char) 93); return; }',
  '  w(b, o.toString());',
  '}',
].join('\n');
function javaHarness(req) {
  const sig = req.sig, entry = req.entry;
  const tests = (req.tests || []).map((t, i) => {
    const decl = sig.params.map((p, k) => jType(p) + ' a' + k + ' = ' + (depth(p) ? 'new ' + jType(p) + ' ' : '') + lit(p, t.args[k], 'java') + ';').join(' ');
    const call = 'new Solution().' + entry + '(' + sig.params.map((p, k) => 'a' + k).join(', ') + ')';
    return 'static void t' + i + '() { System.out.println(M + "T" + ' + i + '); try { ' + decl + ' Object r = ' + call + '; StringBuilder b = new StringBuilder(); w(b, r); System.out.println(M + "R" + ' + i + ' + " " + b); } catch (Throwable e) { System.out.println(M + "E" + ' + i + ' + " " + e); } }';
  });
  return 'public class ShipyardMain {\nstatic final String M = String.valueOf((char) 1);\n' + JAVA_ENC + '\n' + tests.join('\n') + '\npublic static void main(String[] a) { ' + tests.map((_, i) => 't' + i + '();').join(' ') + ' }\n}\n';
}
const CPP_ENC = [
  'namespace shipyard {',
  'inline void e(std::string& b, int v) { b += std::to_string(v); }',
  'inline void e(std::string& b, long v) { b += std::to_string(v); }',
  'inline void e(std::string& b, long long v) { b += std::to_string(v); }',
  'inline void e(std::string& b, unsigned v) { b += std::to_string(v); }',
  'inline void e(std::string& b, unsigned long v) { b += std::to_string(v); }',
  'inline void e(std::string& b, unsigned long long v) { b += std::to_string(v); }',
  'inline void e(std::string& b, bool v) { b += v ? "true" : "false"; }',
  'inline void e(std::string& b, double v) { if (!std::isfinite(v)) { b += "null"; return; } char t[40]; std::snprintf(t, sizeof t, "%.17g", v); b += t; }',
  'inline void e(std::string& b, float v) { e(b, (double) v); }',
  'inline void e(std::string& b, char v) { b += (char) 34; if (v == 34 || v == 92) b += (char) 92; b += v; b += (char) 34; }',
  'inline void e(std::string& b, const std::string& s) { b += (char) 34; for (unsigned char c : s) { if (c == 34 || c == 92) { b += (char) 92; b += (char) c; } else if (c < 32) { char t[8]; std::snprintf(t, sizeof t, "%cu%04x", 92, c); b += t; } else b += (char) c; } b += (char) 34; }',
  'inline void e(std::string& b, const char* s) { if (!s) b += "null"; else e(b, std::string(s)); }',
  'template <class T> void e(std::string& b, const std::vector<T>& v) { b += (char) 91; for (size_t i = 0; i < v.size(); i++) { if (i) b += (char) 44; e(b, (T) v[i]); } b += (char) 93; }',
  'inline void mark(char k, int i) { std::fflush(stdout); std::printf("%c%c%d", 1, k, i); }',
  '}',
].join('\n');
function cppHarness(req) {
  const sig = req.sig, entry = req.entry;
  const tests = (req.tests || []).map((t, i) => {
    const decl = sig.params.map((p, k) => cppType(p) + ' a' + k + ' = ' + lit(p, t.args[k], 'cpp') + ';').join(' ');
    return 'static void t' + i + '() { shipyard::mark(84, ' + i + '); std::putchar(10); ' + decl + ' auto r = Solution().' + entry + '(' + sig.params.map((p, k) => 'a' + k).join(', ') + '); std::string b; shipyard::e(b, r); shipyard::mark(82, ' + i + '); std::printf(" %s", b.c_str()); std::putchar(10); std::fflush(stdout); }';
  });
  return '#include "prelude.h"\n#include "solution.cpp"\n' + CPP_ENC + '\n' + tests.join('\n') + '\nint main() { ' + tests.map((_, i) => 't' + i + '();').join(' ') + ' return 0; }\n';
}
const CC = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'char*' };
function cHarness(req) {
  const sig = req.sig, entry = req.entry;
  const tests = (req.tests || []).map((t, i) => {
    const decl = [], args = [];
    sig.params.forEach((p, k) => {
      const v = t.args[k];
      if (p === 'string') { decl.push('char a' + k + '[] = ' + sLit(String(v)) + ';'); args.push('a' + k); }
      else if (depth(p) === 1) {
        const b = CC[base(p)];
        decl.push(v.length ? b + ' a' + k + '[] = ' + lit(p, v, 'c') + ';' : b + ' a' + k + '[1] = {0};');
        decl.push('int a' + k + 'n = ' + v.length + ';');
        args.push('a' + k, 'a' + k + 'n');
      } else { decl.push(CC[p] + ' a' + k + ' = ' + scalar(p, v, 'c') + ';'); args.push('a' + k); }
    });
    const r = sig.ret;
    const pr = r === 'string' ? 'shipyard_str(r);' : r === 'bool' ? 'printf(r ? "true" : "false");' : r === 'double' ? 'shipyard_num(r);' : r === 'long' ? 'printf("%lld", r);' : 'printf("%d", r);';
    return 'static void t' + i + '(void) { fflush(stdout); printf("%cT%d", 1, ' + i + '); putchar(10); ' + decl.join(' ') + ' ' + CC[r] + ' r = ' + entry + '(' + args.join(', ') + '); fflush(stdout); printf("%cR%d ", 1, ' + i + '); ' + pr + ' putchar(10); fflush(stdout); }';
  });
  const enc = 'static void shipyard_str(const char* s) { if (!s) { printf("null"); return; } putchar(34); for (; *s; s++) { unsigned char c = (unsigned char) *s; if (c == 34 || c == 92) { putchar(92); putchar(c); } else if (c < 32) printf("%cu%04x", 92, c); else putchar(c); } putchar(34); }\nstatic void shipyard_num(double v) { if (!isfinite(v)) printf("null"); else printf("%.17g", v); }';
  return '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdbool.h>\n#include <math.h>\n#include "solution.c"\n' + enc + '\n' + tests.join('\n') + '\nint main(void) { ' + tests.map((_, i) => 't' + i + '();').join(' ') + ' return 0; }\n';
}

// ---- reading the program's output back
function collect(out, n) {
  const results = new Array(n).fill(null), user = [];
  let started = -1;
  for (let line of out.split('\n')) {
    const k = line.indexOf(MARK);
    if (k < 0) { user.push(line); continue; }
    if (k > 0) user.push(line.slice(0, k));
    line = line.slice(k + 1);
    const sp = line.indexOf(' ');
    const i = Number(line.slice(1, sp < 0 ? undefined : sp));
    const rest = sp < 0 ? '' : line.slice(sp + 1);
    if (line[0] === 'T') started = i;
    else if (line[0] === 'R') { try { results[i] = { got: JSON.parse(rest) }; } catch (e) { results[i] = { error: 'Could not read the answer: ' + rest.slice(0, 200) }; } }
    else if (line[0] === 'E') results[i] = { error: rest };
  }
  while (user.length && user[user.length - 1] === '') user.pop();
  return { results, started, stdout: user.join('\n') };
}
function testResults(req, run, lang) {
  const tests = req.tests || [];
  const c = collect(run.out, tests.length);
  const list = tests.map((t, i) => {
    const r = c.results[i];
    if (r && 'got' in r) return { pass: same(r.got, t), args: t.args, expect: t.expect, got: r.got };
    if (r) return { pass: false, args: t.args, expect: t.expect, error: r.error };
    if (i === c.started) return { pass: false, args: t.args, expect: t.expect, error: run.timeout ? 'Stopped: took too long (look for an infinite loop).' : crashText(run.err, lang) };
    return { pass: false, args: t.args, expect: t.expect, error: 'Not run: the program stopped at an earlier test.' };
  });
  return { ok: list.every((t) => t.pass), stdout: c.stdout, tests: list };
}
function freeResult(run, lang) {
  let error;
  if (run.timeout) error = 'Stopped after 6 seconds. Look for an infinite loop or a very slow step.';
  else if (run.err) error = crashText(run.err, lang);
  else if (run.code) error = 'Exited with code ' + run.code + '.';
  const out = run.out.replace(/\n$/, '') + (run.cut ? '\n… (output cut)' : '');
  return { ok: !error, stdout: out, error };
}

// ---- Java
function javaDiag(j) {
  const errs = j.diags.filter((d) => String(d.severity).toLowerCase() === 'error');
  j.diags.length = 0;
  if (!errs.length) return 'Could not compile. Some Java library classes are not available here (for example Scanner and String.format).';
  const harness = errs.some((d) => d.fileName === 'ShipyardMain.java');
  const lines = errs.filter((d) => d.fileName !== 'ShipyardMain.java').slice(0, 8).map((d) => (d.lineNumber > 0 ? 'Line ' + d.lineNumber + ': ' : '') + d.message);
  if (harness) lines.push('Keep the class name Solution and the method name and parameters from the starter code.');
  return lines.join('\n');
}
async function runJava(req) {
  const j = await getJavac();
  const C = j.C;
  j.diags.length = 0;
  C.clearSourceFiles();
  C.clearOutputFiles();
  let mainClass;
  if (req.mode === 'tests') {
    if (!req.sig) return { ok: false, stdout: '', error: 'This question has no Java version yet.' };
    C.addSourceFile('Solution.java', req.code);
    C.addSourceFile('ShipyardMain.java', javaHarness(req));
    if (!C.compile()) return { ok: false, stdout: '', error: javaDiag(j) };
    mainClass = 'ShipyardMain';
  } else {
    const m = req.code.match(/public\s+(?:final\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/);
    C.addSourceFile((m ? m[1] : 'Main') + '.java', req.code);
    if (!C.compile()) return { ok: false, stdout: '', error: javaDiag(j) };
    const found = C.detectMainClasses();
    if (found.length !== 1) return { ok: false, stdout: '', error: found.length ? 'More than one class has a main method. Keep one.' : 'Add a main method: public static void main(String[] args) { ... }' };
    const target = String(found[0]).replace(/\//g, '.');
    C.addSourceFile('ShipyardRun.java', 'public class ShipyardRun { public static void main(String[] a) { try { ' + target + '.main(a); } catch (Throwable t) { System.out.flush(); System.out.println("Exception: " + t); } } }');
    if (!C.compile()) return { ok: false, stdout: '', error: javaDiag(j) };
    mainClass = 'ShipyardRun';
  }
  let okWasm;
  try { okWasm = await C.generateWebAssembly({ outputName: 'app', mainClass }); }
  catch (e) { return { ok: false, stdout: '', error: 'Could not build: ' + String(e && e.message ? e.message : e) }; }
  if (!okWasm) {
    const msgs = j.diags.filter((d) => d.severity === 'error' || d.severity === 'ERROR').map((d) => d.message);
    j.diags.length = 0;
    return { ok: false, stdout: '', error: msgs.length ? 'Not available here: ' + msgs.slice(0, 4).join('\n') : 'Could not build. Some Java library classes are not available here (for example Scanner and String.format).' };
  }
  const bytes = C.getWebAssemblyOutputFile('app.wasm');
  const run = await runProgram('java', bytes, 6000);
  return req.mode === 'tests' ? testResults(req, run, 'java') : freeResult(run, 'java');
}

// ---- C and C++
async function runClangLang(req, lang) {
  const k = await getClang();
  const cpp = lang === 'cpp';
  let files, main;
  if (req.mode === 'tests') {
    if (!req.sig) return { ok: false, stdout: '', error: 'This question has no ' + (cpp ? 'C++' : 'C') + ' version yet.' };
    if (cpp) { files = { 'prelude.h': '#include <bits/stdc++.h>\nusing namespace std;\n', 'solution.cpp': req.code, 'main.cpp': cppHarness(req) }; main = 'main.cpp'; }
    else { files = { 'solution.c': req.code, 'main.c': cHarness(req) }; main = 'main.c'; }
  } else {
    main = cpp ? 'main.cpp' : 'main.c';
    files = { [main]: req.code };
  }
  if (cpp) files.bits = { 'stdc++.h': k.hdr };
  const args = cpp
    ? ['clang++', '-std=c++20', '-O1', '-fno-exceptions', '-I.', '-Wl,-z,stack-size=8388608', main, '-o', 'a.wasm']
    : ['clang', '-std=c17', '-O1', '-I.', '-Wl,-z,stack-size=8388608', main, '-lm', '-o', 'a.wasm'];
  let err = '';
  const td = new TextDecoder();
  let res;
  try { res = await k.run(args, files, { stdout: null, stderr: (b) => { if (b) err += td.decode(b, { stream: true }); }, fetchProgress: () => {} }); }
  catch (e) {
    let m = (err || String(e && e.message ? e.message : e)).replace(/\/tmp\/[^:]+\.o: /g, '');
    if (/exceptions disabled/.test(m)) m += '\nNote: try/throw are not available here. Return a value instead.';
    if (/undefined symbol: main/.test(m)) m = 'Add a main function: int main() { ... }';
    return { ok: false, stdout: '', error: m.trim().split('\n').slice(0, 30).join('\n') };
  }
  const run = await runProgram('wasi', res['a.wasm'], 6000);
  return req.mode === 'tests' ? testResults(req, run, lang) : freeResult(run, lang);
}
`;
