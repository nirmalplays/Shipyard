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

const cfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
fs.writeFileSync(
  path.join(dist, 'vercel.json'),
  JSON.stringify({ $schema: cfg.$schema, framework: null, buildCommand: '', installCommand: '', outputDirectory: '.', rewrites: cfg.rewrites, headers: cfg.headers }, null, 2),
);
console.log(`dist ready: fonts moved to assets/vendor, ${rewritten} file(s) rewritten, vercel.json written.`);
