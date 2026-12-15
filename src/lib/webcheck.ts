// Checks an HTML/CSS answer: renders it in a hidden, script-free iframe (sandbox without allow-scripts, so the
// member's own <script> tags never run) and evaluates each check against the rendered page. Web only.
import { Platform } from 'react-native';
import { call, NATIVE_RUNNER } from './runBridge';

export interface WebCheck {
  label: string;
  /** A JS expression over doc (the page's document) and win (its window). True means pass. Written by Shipyard. */
  check: string;
}
export interface WebCheckResult {
  label: string;
  pass: boolean;
  error?: string;
}

export const WEB_CHECKS_HERE = Platform.OS === 'web' ? typeof document !== 'undefined' : NATIVE_RUNNER;

/** The checking routine as source, so the phone runner page can run the exact same code. */
export const CHECK_SRC = `async function checkWebIn(html, checks) {
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-same-origin');
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;visibility:hidden';
  document.body.appendChild(f);
  try {
    await new Promise((r) => { const t = setTimeout(r, 3000); f.onload = () => { clearTimeout(t); r(); }; f.srcdoc = html; });
    const doc = f.contentDocument, win = f.contentWindow;
    return checks.map((c) => { try { return { label: c.label, pass: !!new Function('doc', 'win', '"use strict"; return (' + c.check + ');')(doc, win) }; } catch (e) { return { label: c.label, pass: false, error: String(e && e.message || e) }; } });
  } finally { f.remove(); }
}`;

export async function checkWeb(html: string, checks: WebCheck[]): Promise<WebCheckResult[]> {
  if (!WEB_CHECKS_HERE) return checks.map((c) => ({ label: c.label, pass: false, error: 'Checking HTML needs the latest Shipyard app or the web app.' }));
  if (Platform.OS !== 'web') return call<WebCheckResult[]>({ t: 'web', html, checks }, 15000, checks.map((c) => ({ label: c.label, pass: false, error: 'The check timed out.' })));
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-same-origin');
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;visibility:hidden';
  document.body.appendChild(f);
  try {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 3000);
      f.onload = () => {
        clearTimeout(t);
        resolve();
      };
      f.srcdoc = html;
    });
    const doc = f.contentDocument;
    const win = f.contentWindow;
    if (!doc || !win) return checks.map((c) => ({ label: c.label, pass: false, error: 'The page could not be rendered.' }));
    return checks.map((c) => {
      try {
        const pass = !!new Function('doc', 'win', `"use strict"; return (${c.check});`)(doc, win);
        return { label: c.label, pass };
      } catch (e) {
        return { label: c.label, pass: false, error: e instanceof Error ? e.message : String(e) };
      }
    });
  } finally {
    f.remove();
  }
}
