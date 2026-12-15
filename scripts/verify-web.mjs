// Proves every HTML/CSS practice question is fair: its reference answer passes every check and its starter fails at
// least one, using the same sandboxed-iframe method the app uses (src/lib/webcheck.ts), in headless Edge/Chrome.
// Usage: PUPPETEER_DIR=<folder whose node_modules has puppeteer-core> BROWSER=<path to msedge/chrome> node scripts/verify-web.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'coding');
const qs = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mjs') && !x.startsWith('_'))) {
  const m = await import('file:///' + path.join(dir, f).replace(/\\/g, '/'));
  qs.push(...m.problems.filter((p) => p.type === 'web'));
}
const req = createRequire(path.join(process.env.PUPPETEER_DIR ?? '.', 'x.js'));
const puppeteer = req('puppeteer-core');
const b = await puppeteer.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new' });
const page = await b.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setContent('<!doctype html><body></body>');
const run = (html, checks) =>
  page.evaluate(async (html, checks) => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;visibility:hidden';
    document.body.appendChild(f);
    await new Promise((r) => { f.onload = r; f.srcdoc = html; });
    const doc = f.contentDocument, win = f.contentWindow;
    const out = checks.map((c) => { try { return !!new Function('doc', 'win', `"use strict"; return (${c.check});`)(doc, win); } catch (e) { return 'ERR ' + e.message; } });
    f.remove();
    return out;
  }, html, checks);
let bad = 0;
for (const p of qs) {
  const ref = await run(p.ref, p.checks);
  const st = await run(p.starter, p.checks);
  const refOk = ref.every((x) => x === true);
  const stFails = st.some((x) => x !== true);
  if (!refOk || !stFails) {
    bad++;
    console.log('FAIL', p.id, !refOk ? 'ref: ' + JSON.stringify(ref.map((x, i) => (x === true ? 'ok' : `${p.checks[i].label}: ${x}`))) : '', !stFails ? 'starter already passes' : '');
  }
}
await b.close();
console.log(`${qs.length} web questions, ${bad} failing`);
process.exitCode = bad ? 1 : 0;
