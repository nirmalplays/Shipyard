// Puts the in-browser Java and C/C++ compilers into website/rt/ (served from shipyardapp.vercel.app/rt/, not in git).
// The runner (src/lib/runner.ts) loads them on first use, on the web app and inside the phone app's hidden WebView.
//   Java:  OpenJDK javac + TeaVM compiled to WebAssembly (github.com/konsoletyper/teavm-javac), from teavm.org.
//   C/C++: Clang/LLD compiled to WebAssembly (@yowasp/clang on npm).
// Files are pinned by SHA-256 so an upstream change never ships unnoticed. Usage: node scripts/vendor-runtimes.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RT = path.join(root, 'website', 'rt');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---- Java (folder name is the runtime version the app asks for: bump it when the files change)
const JAVA_DIR = path.join(RT, 'java1');
const JAVA = {
  'compiler.wasm': 'a79245353ac623df4fde5740bb2bedacedc9c98544253f01aa4b63268f9cb8ba',
  'compiler.wasm-runtime.js': '75b2b94394f162c384d42d540836375cdbb0207e6e5605b92a18ce56eb158741',
  'compile-classlib-teavm.bin': '4ed72de9e6ea1b58adfaa1b75c30379d7bccde71c529f795df383d62045367d9',
  'runtime-classlib-teavm.bin': 'e62ab99ce291a3379abc0756a1e80f4796f00c60fee655e488b82e37b469d5b7',
};
fs.mkdirSync(JAVA_DIR, { recursive: true });
for (const [f, want] of Object.entries(JAVA)) {
  const dest = path.join(JAVA_DIR, f);
  if (fs.existsSync(dest) && sha(fs.readFileSync(dest)) === want) continue;
  const res = await fetch(`https://teavm.org/playground/${f}`);
  if (!res.ok) throw new Error(`download ${f}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== want) throw new Error(`${f} changed upstream (sha ${sha(buf)}). Test it, then update the pin and bump JAVA_DIR.`);
  fs.writeFileSync(dest, buf);
}

// ---- C/C++
const CLANG_VERSION = '22.0.0-git20695-13';
const CLANG_DIR = path.join(RT, 'clang22');
const CLANG = {
  'bundle.js': null,
  'llvm.core.wasm': null,
  'llvm.core2.wasm': null,
  'llvm.core3.wasm': null,
  'llvm.core4.wasm': null,
  'llvm-resources.tar': null,
};
if (!Object.keys(CLANG).every((f) => fs.existsSync(path.join(CLANG_DIR, f)))) {
  const tmp = fs.mkdtempSync(path.join(root, 'node_modules', '.yowasp-'));
  try {
    execSync(`npm pack @yowasp/clang@${CLANG_VERSION} --silent`, { cwd: tmp, stdio: 'pipe' });
    const tgz = fs.readdirSync(tmp).find((f) => f.endsWith('.tgz'));
    execSync(`tar xzf "${tgz}"`, { cwd: tmp, stdio: 'pipe' });
    fs.mkdirSync(CLANG_DIR, { recursive: true });
    for (const f of Object.keys(CLANG)) fs.copyFileSync(path.join(tmp, 'package', 'gen', f), path.join(CLANG_DIR, f));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
// <bits/stdc++.h> is GCC-only; many DSA answers include it, so provide one.
const STD = ['algorithm', 'array', 'bitset', 'cassert', 'cctype', 'climits', 'cmath', 'cstdint', 'cstdio', 'cstdlib', 'cstring', 'deque', 'functional', 'iomanip', 'iostream', 'iterator', 'limits', 'list', 'map', 'numeric', 'optional', 'queue', 'set', 'sstream', 'stack', 'string', 'string_view', 'tuple', 'unordered_map', 'unordered_set', 'utility', 'vector'];
fs.writeFileSync(path.join(CLANG_DIR, 'stdcpp.h'), '#pragma once\n' + STD.map((h) => `#include <${h}>\n`).join(''));

fs.writeFileSync(
  path.join(RT, 'NOTICE.txt'),
  `Shipyard runs Java, C and C++ practice code on your own device with these open-source compilers, unchanged:

java1/  teavm-javac: OpenJDK javac (GPL-2.0 with Classpath Exception) and TeaVM (Apache-2.0), compiled to WebAssembly.
        Source: https://github.com/konsoletyper/teavm-javac, https://github.com/konsoletyper/teavm, https://github.com/openjdk/jdk
clang22/ YoWASP Clang ${CLANG_VERSION}: LLVM/Clang/LLD (Apache-2.0 with LLVM Exceptions), wasi-libc and libc++.
        Source: https://github.com/YoWASP/clang, https://github.com/llvm/llvm-project, https://github.com/WebAssembly/wasi-libc
`,
);
const size = (d) => fs.readdirSync(d).reduce((n, f) => n + fs.statSync(path.join(d, f)).size, 0);
console.log(`rt ready: java1 ${(size(JAVA_DIR) / 1e6).toFixed(1)} MB, clang22 ${(size(CLANG_DIR) / 1e6).toFixed(1)} MB`);
