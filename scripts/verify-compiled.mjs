// Checks Java, C and C++ in the runner, in headless Edge, against the local website/rt/ files:
//  1. every Java/C/C++ starter of every function question compiles and every test runs (starters fail the tests),
//  2. hand-written solutions pass,
//  3. compile errors, crashes, infinite loops and the playground behave.
// Usage: DUMP=<rows.json from `DUMP=... node scripts/import-coding.mjs --dry`> PUPPETEER_DIR=<folder with puppeteer-core>
//        node scripts/verify-compiled.mjs [--quick]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8767;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Rebuild the worker source exactly as runner.ts does, but pointing at the local rt/ folder.
const compiled = read('src/lib/compiledLangs.ts');
const COMPILED_SRC = compiled.slice(compiled.indexOf('String.raw`') + 11, compiled.lastIndexOf('`;')).replace('https://shipyardapp.vercel.app/rt/', process.env.LIVE ? 'https://shipyardapp.vercel.app/rt/' : `http://localhost:${PORT}/rt/`);
const runner = read('src/lib/runner.ts');
const consts = Object.fromEntries([...runner.matchAll(/^const (PYODIDE|SQLJS|SUCRASE) = '([^']+)';/gm)].map((m) => [m[1], m[2]]));
const body = runner.slice(runner.indexOf('export const WORKER = `') + 23, runner.indexOf('\n`;', runner.indexOf('export const WORKER = `')));
const WORKER = new Function('COMPILED_SRC', 'PYODIDE', 'SQLJS', 'SUCRASE', 'return `' + body + '`;')(COMPILED_SRC, consts.PYODIDE, consts.SQLJS, consts.SUCRASE);

const PAGE = `<!doctype html><script>
const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(WORKER).replace(/</g, '\\u003c')}], { type: 'text/javascript' })));
let id = 0; const wait = {};
w.onmessage = (e) => { const f = wait[e.data.id]; if (f) { delete wait[e.data.id]; f(e.data); } };
window.run = (req) => new Promise((r) => { const i = ++id; wait[i] = r; w.postMessage({ ...req, id: i }); });
</script>`;
const types = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' };
const server = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { s.writeHead(200, { 'content-type': 'text/html' }); return s.end(PAGE); }
  fs.readFile(path.join(root, 'website', u), (e, b) => {
    if (e) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': types[path.extname(u)] || 'application/octet-stream', 'access-control-allow-origin': '*' });
    s.end(b);
  });
}).listen(PORT);

// ---- hand-written solutions
const SOL = {
  'two-sum': {
    java: `import java.util.*;\nclass Solution { public int[] twoSum(int[] nums, int target) { Map<Integer,Integer> m = new HashMap<>(); for (int i = 0; i < nums.length; i++) { Integer j = m.get(target - nums[i]); if (j != null) return new int[]{j, i}; m.put(nums[i], i); } return new int[0]; } }`,
    cpp: `class Solution { public: vector<int> twoSum(vector<int>& nums, int target) { unordered_map<int,int> m; for (int i = 0; i < (int) nums.size(); i++) { auto it = m.find(target - nums[i]); if (it != m.end()) return {it->second, i}; m[nums[i]] = i; } return {}; } };`,
  },
  'reverse-words': {
    java: `class Solution { public String reverseWords(String s) { String[] w = s.trim().split("\\\\s+"); StringBuilder b = new StringBuilder(); for (int i = w.length - 1; i >= 0; i--) { if (w[i].isEmpty()) continue; if (b.length() > 0) b.append(' '); b.append(w[i]); } return b.toString(); } }`,
    cpp: `class Solution { public: string reverseWords(string s) { stringstream ss(s); vector<string> w; string x; while (ss >> x) w.push_back(x); reverse(w.begin(), w.end()); string r; for (auto& t : w) { if (!r.empty()) r += ' '; r += t; } return r; } };`,
    c: `#include <string.h>\n#include <stdlib.h>\nchar* reverseWords(char* s) { int n = strlen(s); char* out = malloc(n + 1); int k = 0; int i = n - 1; while (i >= 0) { while (i >= 0 && s[i] == ' ') i--; if (i < 0) break; int e = i; while (i >= 0 && s[i] != ' ') i--; if (k) out[k++] = ' '; for (int j = i + 1; j <= e; j++) out[k++] = s[j]; } out[k] = 0; return out; }`,
  },
  'valid-anagram': {
    java: `class Solution { public boolean isAnagram(String s, String t) { if (s.length() != t.length()) return false; int[] c = new int[256]; for (char ch : s.toCharArray()) c[ch]++; for (char ch : t.toCharArray()) if (--c[ch] < 0) return false; return true; } }`,
    cpp: `class Solution { public: bool isAnagram(string s, string t) { sort(s.begin(), s.end()); sort(t.begin(), t.end()); return s == t; } };`,
    c: `#include <string.h>\nbool isAnagram(char* s, char* t) { int c[256] = {0}; if (strlen(s) != strlen(t)) return false; for (; *s; s++) c[(unsigned char)*s]++; for (; *t; t++) if (--c[(unsigned char)*t] < 0) return false; return true; }`,
  },
  'three-sum': {
    java: `import java.util.*;\nclass Solution { public int[][] threeSum(int[] a) { Arrays.sort(a); List<int[]> r = new ArrayList<>(); for (int i = 0; i < a.length; i++) { if (i > 0 && a[i] == a[i-1]) continue; int l = i + 1, h = a.length - 1; while (l < h) { int s = a[i] + a[l] + a[h]; if (s == 0) { r.add(new int[]{a[i], a[l], a[h]}); l++; while (l < h && a[l] == a[l-1]) l++; } else if (s < 0) l++; else h--; } } return r.toArray(new int[0][]); } }`,
    cpp: `class Solution { public: vector<vector<int>> threeSum(vector<int>& a) { sort(a.begin(), a.end()); vector<vector<int>> r; int n = a.size(); for (int i = 0; i < n; i++) { if (i && a[i] == a[i-1]) continue; int l = i + 1, h = n - 1; while (l < h) { int s = a[i] + a[l] + a[h]; if (!s) { r.push_back({a[i], a[l], a[h]}); l++; while (l < h && a[l] == a[l-1]) l++; } else if (s < 0) l++; else h--; } } return r; } };`,
  },
  'longest-common-prefix': {
    java: `class Solution { public String longestCommonPrefix(String[] s) { if (s.length == 0) return ""; String p = s[0]; for (String x : s) while (!x.startsWith(p)) p = p.substring(0, p.length() - 1); return p; } }`,
    cpp: `class Solution { public: string longestCommonPrefix(vector<string>& s) { if (s.empty()) return ""; string p = s[0]; for (auto& x : s) while (x.compare(0, p.size(), p) != 0) p.pop_back(); return p; } };`,
  },
  'al-power': {
    java: `class Solution { public double myPow(double x, int n) { long m = n; if (m < 0) { x = 1 / x; m = -m; } double r = 1; while (m > 0) { if ((m & 1) == 1) r *= x; x *= x; m >>= 1; } return Math.round(r * 100000.0) / 100000.0; } }`,
    cpp: `class Solution { public: double myPow(double x, int n) { long long m = n; if (m < 0) { x = 1 / x; m = -m; } double r = 1; while (m) { if (m & 1) r *= x; x *= x; m >>= 1; } return round(r * 100000.0) / 100000.0; } };`,
    c: `#include <math.h>\ndouble myPow(double x, int n) { long long m = n; if (m < 0) { x = 1 / x; m = -m; } double r = 1; while (m) { if (m & 1) r *= x; x *= x; m >>= 1; } return round(r * 100000.0) / 100000.0; }`,
  },
  'al-min-rooms': {
    java: `import java.util.*;\nclass Solution { public int minRooms(int[][] a) { int n = a.length; int[] s = new int[n], e = new int[n]; for (int i = 0; i < n; i++) { s[i] = a[i][0]; e[i] = a[i][1]; } Arrays.sort(s); Arrays.sort(e); int r = 0, j = 0; for (int i = 0; i < n; i++) { if (s[i] < e[j]) r++; else j++; } return r; } }`,
    cpp: `class Solution { public: int minRooms(vector<vector<int>>& a) { vector<int> s, e; for (auto& x : a) { s.push_back(x[0]); e.push_back(x[1]); } sort(s.begin(), s.end()); sort(e.begin(), e.end()); int r = 0, j = 0; for (size_t i = 0; i < s.size(); i++) { if (s[i] < e[j]) r++; else j++; } return r; } };`,
  },
  'group-anagrams': {
    java: `import java.util.*;\nclass Solution { public String[][] groupAnagrams(String[] w) { Map<String, List<String>> m = new LinkedHashMap<>(); for (String x : w) { char[] c = x.toCharArray(); Arrays.sort(c); m.computeIfAbsent(new String(c), k -> new ArrayList<>()).add(x); } String[][] r = new String[m.size()][]; int i = 0; for (List<String> g : m.values()) { Collections.sort(g); r[i++] = g.toArray(new String[0]); } return r; } }`,
    cpp: `class Solution { public: vector<vector<string>> groupAnagrams(vector<string>& w) { map<string, vector<string>> m; for (auto& x : w) { string k = x; sort(k.begin(), k.end()); m[k].push_back(x); } vector<vector<string>> r; for (auto& [k, g] : m) { sort(g.begin(), g.end()); r.push_back(g); } return r; } };`,
  },
};
// The entry name and the starter's method name must agree; adapt the solution to each question's entry.
const rows = JSON.parse(fs.readFileSync(process.env.DUMP, 'utf8'));
const byId = Object.fromEntries(rows.map((r) => [r.id, r]));

const CASES = [
  // playground
  { name: 'java free', req: { lang: 'java', mode: 'free', code: 'import java.util.*;\npublic class Main { public static void main(String[] a) { List<Integer> l = new ArrayList<>(List.of(3, 1, 2)); Collections.sort(l); System.out.println("sorted " + l); } }' }, want: (r) => r.ok && r.stdout === 'sorted [1, 2, 3]' },
  { name: 'java free exception', req: { lang: 'java', mode: 'free', code: 'public class Main { public static void main(String[] a) { throw new IllegalStateException("boom"); } }' }, want: (r) => /IllegalStateException: boom/.test(r.stdout + (r.error ?? '')) },
  { name: 'java compile error', req: { lang: 'java', mode: 'free', code: 'public class Main { public static void main(String[] a) { int x = "s"; } }' }, want: (r) => !r.ok && /Line 1: incompatible types/.test(r.error) },
  { name: 'java infinite loop', req: { lang: 'java', mode: 'free', code: 'public class Main { public static void main(String[] a) { System.out.println("start"); while (true) {} } }' }, want: (r) => !r.ok && /Stopped/.test(r.error) && r.stdout === 'start' },
  { name: 'cpp free', req: { lang: 'cpp', mode: 'free', code: '#include <bits/stdc++.h>\nusing namespace std;\nint main() { vector<int> v{3,1,2}; sort(v.begin(), v.end()); for (int x : v) cout << x << " "; cout << "\\n" << fixed << setprecision(2) << 3.14159 << endl; }' }, want: (r) => r.ok && r.stdout === '1 2 3 \n3.14' },
  { name: 'cpp compile error', req: { lang: 'cpp', mode: 'free', code: '#include <iostream>\nint main() { int x = "s"; }' }, want: (r) => !r.ok && /main.cpp:2:18: error/.test(r.error) },
  { name: 'cpp crash', req: { lang: 'cpp', mode: 'free', code: '#include <vector>\n#include <iostream>\nint main() { std::cout << "a" << std::endl; std::vector<int> v; std::cout << v.at(3); }' }, want: (r) => !r.ok && r.stdout.startsWith('a') && /crash|abort/.test(r.error) },
  { name: 'c free', req: { lang: 'c', mode: 'free', code: '#include <stdio.h>\nint main(void) { printf("%d %.3f %s\\n", 42, 2.5, "ok"); return 0; }' }, want: (r) => r.ok && r.stdout === '42 2.500 ok' },
  { name: 'c exit code', req: { lang: 'c', mode: 'free', code: 'int main(void) { return 3; }' }, want: (r) => !r.ok && /code 3/.test(r.error) },
  { name: 'cpp deep recursion', req: { lang: 'cpp', mode: 'free', code: '#include <cstdio>\nint f(int n) { return n == 0 ? 0 : 1 + f(n - 1); }\nint main() { std::printf("%d\\n", f(100000)); }' }, want: (r) => r.ok && r.stdout === '100000' },
];
for (const [id, sols] of Object.entries(SOL)) {
  const row = byId[id];
  if (!row) { console.log(`skip ${id}: not a compiled question`); continue; }
  for (const [lang, code] of Object.entries(sols)) {
    if (!row.langs[lang]) { console.log(`skip ${id} ${lang}: no ${lang} version`); continue; }
    CASES.push({ name: `${id} ${lang} solution`, req: { lang, mode: 'tests', code, entry: row.entry, tests: row.tests, sig: row.langs[lang].sig }, want: (r) => r.ok && r.tests.every((t) => t.pass) });
  }
}
// a crash part-way through the tests
const ts = byId['two-sum'];
CASES.push({ name: 'java crash mid-tests', req: { lang: 'java', mode: 'tests', entry: ts.entry, tests: ts.tests, sig: ts.langs.java.sig, code: 'class Solution { int n = 0; static int k = 0; public int[] twoSum(int[] a, int t) { if (++k == 2) { int[] z = null; return new int[]{z[0]}; } return new int[]{0, 1}; } }' }, want: (r) => !r.ok && r.tests.length === ts.tests.length && r.tests[1].error && r.tests[0].got },
  { name: 'cpp wrong signature', req: { lang: 'cpp', mode: 'tests', entry: ts.entry, tests: ts.tests, sig: ts.langs.cpp.sig, code: 'class Solution { public: int other() { return 1; } };' }, want: (r) => !r.ok && /error/.test(r.error) });
if (!process.argv.includes('--quick')) {
  for (const row of rows) for (const lang of ['java', 'cpp', 'c']) {
    if (!row.langs[lang]) continue;
    CASES.push({ name: `${row.id} ${lang} starter`, req: { lang, mode: 'tests', code: row.langs[lang].starter, entry: row.entry, tests: row.tests, sig: row.langs[lang].sig }, want: (r) => !r.error && r.tests?.length === row.tests.length && r.tests.every((t) => !t.error) });
  }
}

const req = createRequire(path.join(process.env.PUPPETEER_DIR ?? '.', 'x.js'));
const puppeteer = req('puppeteer-core');
const b = await puppeteer.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000 });
const p = await b.newPage();
await p.goto(`http://localhost:${PORT}/`);
let bad = 0;
const t0 = Date.now();
for (const c of CASES) {
  const r = await p.evaluate((q) => window.run(q), c.req);
  const ok = c.want(r);
  if (!ok) bad++;
  if (!ok || process.env.V) console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.name} (${r.ms} ms)${ok ? '' : '\n     ' + JSON.stringify({ error: r.error, stdout: r.stdout, tests: r.tests?.slice(0, 3) }).slice(0, 700)}`);
}
console.log(`${CASES.length - bad}/${CASES.length} OK in ${Math.round((Date.now() - t0) / 1000)} s`);
await b.close();
server.close();
process.exitCode = bad ? 1 : 0;
