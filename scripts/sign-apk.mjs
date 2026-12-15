// node scripts/sign-apk.mjs <in.apk> [out.apk]
// Re-signs a Gradle-built APK with key rotation: debug key (what 1.0–1.2 shipped with)
// -> Shipyard release key. Existing installs update in place on Android 9+ (v3 rotation);
// older devices keep verifying with the original signer. Secrets come from .env.local only.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const KS = env.SHIPYARD_KEYSTORE, PW = env.SHIPYARD_KEYSTORE_PASSWORD, ALIAS = env.SHIPYARD_KEY_ALIAS || 'shipyard';
if (!KS || !PW) throw new Error('SHIPYARD_KEYSTORE / SHIPYARD_KEYSTORE_PASSWORD missing in .env.local');

const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk');
const bt = fs.readdirSync(path.join(sdk, 'build-tools')).sort().pop();
const apksigner = path.join(sdk, 'build-tools', bt, process.platform === 'win32' ? 'apksigner.bat' : 'apksigner');
const DEBUG_KS = process.env.DEBUG_KEYSTORE || 'C:/sy/android/app/debug.keystore';
const LINEAGE = path.join(path.dirname(KS), 'shipyard.lineage');

const [, , inp, outArg] = process.argv;
if (!inp) throw new Error('usage: node scripts/sign-apk.mjs <in.apk> [out.apk]');
const out = outArg || inp;
// Passwords go through env vars, never argv (argv is visible in process lists).
const opts = { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32', env: { ...process.env, SY_KS_PW: PW, SY_DBG_PW: 'android' } };
const run = (args) => execFileSync(apksigner, args, opts).toString();

if (!fs.existsSync(LINEAGE)) {
  run(['rotate', '--out', LINEAGE,
    '--old-signer', '--ks', DEBUG_KS, '--ks-key-alias', 'androiddebugkey', '--ks-pass', 'env:SY_DBG_PW', '--key-pass', 'env:SY_DBG_PW',
    '--new-signer', '--ks', KS, '--ks-key-alias', ALIAS, '--ks-pass', 'env:SY_KS_PW', '--key-pass', 'env:SY_KS_PW']);
  console.log('created lineage', LINEAGE);
}
const tmp = out + '.signing.apk';
run(['sign', '--out', tmp, '--rotation-min-sdk-version', '28',
  '--ks', DEBUG_KS, '--ks-key-alias', 'androiddebugkey', '--ks-pass', 'env:SY_DBG_PW', '--key-pass', 'env:SY_DBG_PW',
  '--next-signer', '--ks', KS, '--ks-key-alias', ALIAS, '--ks-pass', 'env:SY_KS_PW', '--key-pass', 'env:SY_KS_PW',
  '--lineage', LINEAGE, inp]);
fs.renameSync(tmp, out);
fs.rmSync(out + '.idsig', { force: true });
const v = run(['verify', '-v', '--print-certs', out]);
const certs = [...v.matchAll(/Signer[^:]*: certificate SHA-256 digest: ([0-9a-f]+)/g)].map((m) => m[1]);
console.log('signed', out, '\n v3 rotation verified:', /Verified using v3 scheme \(APK Signature Scheme v3\): true/.test(v), '\n certs:', [...new Set(certs)].join(', '));
