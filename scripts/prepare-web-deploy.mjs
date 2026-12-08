// Prepares dist/ for a static Vercel deploy:
//  1. Vercel never uploads folders named node_modules, but `expo export` puts fonts in dist/assets/node_modules.
//     Move them to dist/assets/vendor and rewrite every reference.
//  3. Copy canvaskit.wasm (Skia on the web) into the build.
//  2. Write dist/vercel.json (SPA rewrites + cache headers) from the project's vercel.json, with no build step.
// Usage: npx expo export --platform web && node scripts/prepare-web-deploy.mjs && npx vercel deploy dist --prod
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Optional folder argument (e.g. dist-admin for the admin website build).
const dist = path.join(root, process.argv[2] ?? 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'vendor');

if (fs.existsSync(from)) {
  fs.rmSync(to, { recursive: true, force: true });
  // copy + delete instead of rename: Windows often locks freshly written folders (EPERM on rename)
  fs.cpSync(from, to, { recursive: true });
  fs.rmSync(from, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
// 3. Skia's CanvasKit engine for the GPU cosmetics (src/components/fx/FxView.web.tsx loads /canvaskit.wasm).
fs.copyFileSync(path.join(root, 'node_modules', 'canvaskit-wasm', 'bin', 'full', 'canvaskit.wasm'), path.join(dist, 'canvaskit.wasm'));

let rewritten = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html|json|css|map)$/.test(e.name)) {
      const s = fs.readFileSync(p, 'utf8');
      if (s.includes('/assets/node_modules/')) {
        fs.writeFileSync(p, s.split('/assets/node_modules/').join('/assets/vendor/'));
        rewritten++;
      }
    }
  }
};
walk(dist);

const isAdmin = /admin/.test(path.basename(dist));
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
// Security headers on every response. The admin site also refuses framing and search indexing.
const safe = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ...(isAdmin ? [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
];
const headers = [...cfg.headers, { source: '/(.*)', headers: safe }];
fs.writeFileSync(
  path.join(dist, 'vercel.json'),
  JSON.stringify({ $schema: cfg.$schema, framework: null, buildCommand: '', installCommand: '', outputDirectory: '.', rewrites: cfg.rewrites, headers }, null, 2),
);

// The admin site is not an installable offline app: no manifest, no service worker (a cached admin shell is a risk), and
// a self-removing worker replaces sw.js so browsers that already registered one drop it and its caches.
if (isAdmin) {
  const idx = path.join(dist, 'index.html');
  let html = fs.readFileSync(idx, 'utf8');
  html = html.replace(/<link rel="manifest"[^>]*>/, '').replace(/<script>\s*if \('serviceWorker' in navigator[\s\S]*?<\/script>/, '');
  html = html.replace('</head>', '<meta name="robots" content="noindex, nofollow" /></head>');
  fs.writeFileSync(idx, html);
  fs.writeFileSync(
    path.join(dist, 'sw.js'),
    [
      "self.addEventListener('install', () => self.skipWaiting());",
      "self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x)))).then(() => self.registration.unregister()).then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))));",
      '',
    ].join('\n'),
  );
  fs.copyFileSync(path.join(root, 'scripts', 'admin-gate', 'middleware.js'), path.join(dist, 'middleware.js'));
}
console.log(`${isAdmin ? 'admin ' : ''}dist ready: fonts moved to assets/vendor, ${rewritten} file(s) rewritten, vercel.json written.`);
