// Generates the public website: website/index.html, download.html, help.html.
// Black + violet, Dark Portfolio editorial layout, Aurora + Silk WebGL backdrop (website/script.js).
// Usage: node scripts/build-website.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, VERSION, SUPPORT, SOCIALS, GROUPS, QUICK } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const V = '30'; // cache-buster for styles.css / script.js
const ANDROID_MIN = '7.0'; // React Native minSdk 24

const sizeMB = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? Math.round(fs.statSync(p).size / 1e6) : null; };
const sha = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : ''; };
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };

const I = {
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
};
const phone = (img, alt, lazy = true) => `<div class="phone"><img src="media/${img}.jpg" alt="${alt}" width="720" height="1560"${lazy ? ' loading="lazy"' : ''} decoding="async" /></div>`;

const NAV = [['Home', 'index.html', 'home'], ['Features', 'index.html#features', ''], ['Download', 'download.html', 'download'], ['Help', 'help.html', 'help']];

const head = (title, desc, page, silk = 0.32) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#050507" />
  <meta name="color-scheme" content="dark" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${APP}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" href="favicon.ico" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css?v=${V}" />
</head>
<body data-page="${page}">
  <div id="bg" data-silk="${silk}" aria-hidden="true"></div>
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/icon.svg" alt="" width="38" height="38" /><span>Shipyard</span></a>
    <nav class="links" aria-label="Main">${NAV.map(([t, h, p]) => `<a href="${h}"${p && p === page ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    <div class="nav-r">
      <a class="btn btn-w btn-sm" href="download.html">Get the app</a>
      <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav">Menu</button>
    </div>
  </header>
  <div class="mnav" id="mnav" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="menu-btn x" id="menu-x" type="button">Close</button>
    ${NAV.map(([t, h], i) => `<a href="${h}">${t}<small>0${i + 1}</small></a>`).join('\n    ')}
    <a class="btn btn-w" href="download.html" style="font-size:16px;justify-content:center;border:0;padding:0">Get the app</a>
  </div>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand">
          <a class="brand" href="index.html"><img src="img/icon.svg" alt="" width="38" height="38" /><span>Shipyard</span></a>
          <p>Jobless together. Hired together. The daily hangout for developers and students who are still looking.</p>
          <div class="soc">${SOCIALS.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.name}</a>`).join('')}</div>
        </div>
        <nav aria-label="Product"><h4>Product</h4>
          <a href="index.html#features">Features</a>
          <a href="download.html">Download for Android</a>
          <a href="${APP}" rel="noopener">Use on the web</a>
          <a href="index.html#film">Watch the film</a>
        </nav>
        <nav aria-label="Support"><h4>Support</h4>
          <a href="help.html">Help centre</a>
          <a href="help.html#install">Install guide</a>
          <a href="help.html#contact">Contact support</a>
          <a href="mailto:${SUPPORT}">${SUPPORT}</a>
        </nav>
        <nav aria-label="Legal"><h4>Legal</h4>
          <a href="${APP}/terms" rel="noopener">Terms of Service</a>
          <a href="${APP}/privacy" rel="noopener">Privacy Policy</a>
          <a href="${APP}/guidelines" rel="noopener">Community Guidelines</a>
        </nav>
      </div>
      <div class="foot-bar"><span>© <span id="yr">2026</span> Shipyard. All rights reserved.</span><span>Android app version ${VERSION}</span></div>
    </div>
  </footer>
  <script src="script.js?v=${V}" defer></script>
</body>
</html>
`;

// ------------------------------------------------------------------ HOME
const ROWS = [
  { img: 'pods', chip: 'Pods', t: 'Find your <span class="v">crew.</span>', p: 'A Pod is a small group at your level, chasing the same kind of role. You are matched on goals, level, stack, city and graduation year, then you chat, call and run mock interviews together. Rather work one to one? Study Buddy pairs you with a single partner.', tags: ['Matched crews', 'Group chat', 'Voice and video calls', 'Mock interviews', 'Study Buddy'] },
  { img: 'learn', chip: 'Learn', t: 'Learn what <span class="v">gets asked.</span>', p: 'Forty-nine skill topics, from the basics to what interviewers dig into. Join live classes from mentors and Learning Pods, and your progress is saved to your account.', tags: ['49 skill topics', 'Live classes', 'Learning Pods', 'Saved progress'] },
  { img: 'skillcheck', chip: 'Skill Check', t: 'Prove it with a <span class="v">Skill Check.</span>', p: 'Twenty questions in forty minutes: multiple choice, written answers and coding tasks. Written and coding answers are graded by AI against a model answer, so you see exactly where you lost marks.', tags: ['20 questions', '40 minutes', 'Coding tasks', 'AI-graded'] },
  { img: 'internships', chip: 'Internships & jobs', t: 'Apply with <span class="v">fewer red flags.</span>', p: 'Real internships and jobs posted by companies, startups and clubs. The stipend is shown up front, you never pay to apply, and every listing carries a scam-risk score.', tags: ['Remote, hybrid, on-site', 'Stipend up front', 'Scam-risk score'] },
  { img: 'career', chip: 'Career', t: 'Run your search <span class="v">like a project.</span>', p: 'Build your resume, track every application and interview, ask a mentor or peer for a resume review, and book free one-to-one mock interviews with members.', tags: ['Resume builder', 'Application tracker', 'Resume reviews', 'Mock interviews'] },
  { img: 'play', chip: 'Daily games', t: 'Five minutes, <span class="v">every day.</span>', p: 'Short daily coding games keep you sharp: guess the tech word, pick what a snippet prints, spot the bug. Keep your streak and climb the leaderboard with your Pod.', tags: ['Guess the tech word', 'Output', 'Spot the Bug', 'Streaks'] },
  { img: 'customize', chip: 'Profile', t: 'Make it <span class="v">yours.</span>', p: 'Earn Rep and badges by helping others and showing up. Dress your profile with card frames, decorations and nameplates from the cosmetics shop, all original art.', tags: ['Rep and badges', 'Card frames', 'Nameplates', 'Original art'] },
];
const ART = ['c_hills', 'd_crane', 'c_jade', 'd_kitty', 'c_nebula', 'd_oni', 'c_matsuri', 'd_sheep', 'c_idol', 'd_idol'];
const STATEMENT = 'Job hunting is lonely. Shipyard turns it into a daily habit you share with people at your level, so nobody ships alone.';
const statementHtml = STATEMENT.split(' ').map((w) => `<span${/ships|alone\./.test(w) ? ' class="v"' : ''}>${w}</span>`).join(' ');

const home = head('Shipyard: jobless together, hired together', 'Shipyard is a free Android app where developers and students who are still job hunting learn, prove their skills and get hired together.', 'home') + `
    <section class="hero">
      <div class="wrap">
        <div class="hero-grid">
          <div>
            <span class="label">Free Android app · version ${VERSION}</span>
            <h1><span class="ln"><span style="--d:.1s">Jobless together.</span></span><span class="ln"><span class="v" style="--d:.25s">Hired together.</span></span></h1>
            <div class="hero-sub">
              <p class="lead">The daily hangout for developers and students who are still looking. Join a small crew at your level, learn what interviews ask, prove it, and apply to honest listings.</p>
              <div class="cta"><a class="btn btn-w" id="dl-main" href="download.html">${I.down}Download for Android</a><a class="btn btn-o" href="${APP}" rel="noopener">Use on the web</a></div>
            </div>
          </div>
          <div class="phone-wrap">${phone('pods', 'Pods screen in the Shipyard app', false)}</div>
        </div>
        <div class="stats">
          <div><b data-count="49">49</b><span>skill topics</span></div>
          <div><b data-count="20">20</b><span>questions per Skill Check</span></div>
          <div><b data-count="40">40</b><span>minutes to prove it</span></div>
          <div><b data-count="24" data-suffix="h">24h</b><span>stories, then they are gone</span></div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="kicker">01 · The idea</div>
        <p class="statement" id="statement">${statementHtml}</p>
      </div>
    </section>

    <section class="section" id="features" style="padding-top:0">
      <div class="wrap">
        <div class="kicker">02 · How it works</div>
        <div class="rows">
          ${ROWS.map((r, i) => `<article class="row reveal">
            <div class="row-t"><span class="num">0${i + 1}.</span><h3>${r.t}</h3><p>${r.p}</p><ul class="tags">${r.tags.map((t) => `<li>${t}</li>`).join('')}</ul></div>
            <div class="row-m"><span class="chip">${r.chip}</span>${phone(r.img, `${r.chip} screen in the Shipyard app`)}</div>
          </article>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="section" id="who">
      <div class="wrap">
        <div class="kicker">03 · Who it is for</div>
        <nav class="index" aria-label="Who Shipyard is for">
          <a href="download.html"><i>A</i><b>Students</b><p>Find internships with the stipend shown up front, learn what interviews ask and meet people at your level before graduation.</p>${I.arrow}</a>
          <a href="download.html"><i>B</i><b>Developers</b><p>Switching jobs or breaking in: prove your stack with Skill Checks, practise mock interviews and keep a streak while you search.</p>${I.arrow}</a>
        </nav>
      </div>
    </section>

    <section class="section" id="film">
      <div class="wrap">
        <div class="kicker">04 · The film</div>
        <div class="head"><h2>See it <span class="v">in motion.</span></h2><p>The Shipyard launch film: what a day in the app looks like.</p></div>
        <div class="film reveal"><video controls preload="none" playsinline poster="img/launch-poster.jpg"><source src="img/launch.mp4" type="video/mp4" /></video></div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="kicker">05 · The shop</div>
        <div class="head"><h2>Earn it. <span class="v">Wear it.</span></h2><p>Cosmetics drawn for Shipyard. New drops land regularly.</p></div>
        <div class="art">${ART.map((f, i) => `<figure class="reveal" style="--d:${(i % 5) * 60}ms"><img src="art/${f}.jpg" alt="Shipyard cosmetic artwork" loading="lazy" width="520" height="650" /></figure>`).join('')}</div>
      </div>
    </section>

    <section class="section" id="community">
      <div class="wrap">
        <div class="kicker">06 · Community</div>
        <nav class="flow" aria-label="Shipyard on social media">${SOCIALS.map((s) => `<a href="${s.url}" target="_blank" rel="noopener"><b>${s.name}</b><small>${s.handle}</small><span class="mq" aria-hidden="true"><span>${Array(8).fill(`<em>${s.name}</em>`).join('')}</span></span></a>`).join('')}</nav>
      </div>
    </section>

    <section class="final">
      <div class="wrap">
        <h2 class="reveal">Hired <span class="v">together.</span></h2>
        <p class="reveal">Free on Android ${ANDROID_MIN} and newer. Takes about a minute to install.</p>
        <div class="cta reveal"><a class="btn btn-w" href="download.html">${I.down}Download for Android</a><a class="btn btn-o" href="${APP}" rel="noopener">Use on the web</a></div>
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ DOWNLOAD
const GALLERY = ['pods', 'learn', 'skillcheck', 'internships', 'career', 'play', 'studybuddy', 'customize', 'explore'];
const shaBlock = (b) => `<div class="sha"><small>SHA-256 checksum</small><div class="sha-row"><code>${b.sha || 'Published with each release'}</code>${b.sha ? `<button class="copy" type="button" data-copy="${b.sha}">Copy</button>` : ''}</div></div>`;

const download = head('Download Shipyard for Android', 'Download the Shipyard Android app (APK): choose the 64-bit or 32-bit build, follow the install steps and verify the file.', 'download', 0.26) + `
    <section class="page-top">
      <div class="wrap dl-grid">
        <div>
          <div class="crumbs"><a href="index.html">Home</a><span>/</span><span>Download</span></div>
          <h1>Shipyard <span class="v">for Android.</span></h1>
          <p class="lead">Free, no account needed to install. Download the file, open it, allow your browser to install apps once, and you are in. The whole thing takes about a minute.</p>
          <div class="cta" style="margin-top:32px"><a class="btn btn-w" id="dl-main" href="downloads/${B64.file}" download>${I.down}Download for Android</a><a class="btn btn-o" href="help.html#install">Install guide</a></div>
          <p class="meta" id="dl-meta" data-32="Version ${VERSION} · 32-bit · ${B32.mb} MB · Android ${ANDROID_MIN}+">Version ${VERSION} · 64-bit · ${B64.mb} MB · Android ${ANDROID_MIN}+</p>
          <p class="alt">No Android phone? <a href="${APP}" rel="noopener">Use Shipyard in your browser</a>.</p>
        </div>
        <div class="card app">
          <div class="app-top"><img src="img/icon.svg" alt="Shipyard app icon" width="72" height="72" /><div><b>Shipyard</b><small>Version ${VERSION} · Android ${ANDROID_MIN}+</small></div></div>
          <div class="facts"><div><b>Free</b><small>No charge</small></div><div><b>${B64.mb} MB</b><small>64-bit build</small></div><div><b>APK</b><small>Direct install</small></div></div>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap">
        <div class="kicker">Screens</div>
        <div class="gallery" tabindex="0" aria-label="App screenshots">${GALLERY.map((g) => phone(g, `${g} screen in the Shipyard app`)).join('')}</div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap">
        <div class="kicker">01 · Choose your build</div>
        <div class="head"><h2>Two builds, <span class="v">one app.</span></h2><p>Same app, same account. Pick the one that matches your phone's processor.</p></div>
        <div class="builds">
          <div class="card build rec" id="b64"><span class="tag">Recommended · most phones</span><h3>64-bit</h3><p>For almost every Android phone made in the last several years. If you are not sure, choose this one.</p><a class="btn btn-w" href="downloads/${B64.file}" download>${I.down}Download · ${B64.mb} MB</a>${shaBlock(B64)}</div>
          <div class="card build" id="b32"><span class="tag">Older phones</span><h3>32-bit</h3><p>For older or budget phones that only run 32-bit apps. If the 64-bit file says it will not install, use this one.</p><a class="btn btn-o" href="downloads/${B32.file}" download>${I.down}Download · ${B32.mb} MB</a>${shaBlock(B32)}</div>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap">
        <div class="kicker">02 · Install</div>
        <div class="head"><h2>Three steps, <span class="v">one minute.</span></h2><p>Wording differs a little between phone brands, but the steps are the same.</p></div>
        <ol class="steps">
          <li class="card step"><span class="num">01.</span><h3>Download the file</h3><p>Tap <b>Download for Android</b>. Your browser may warn that this type of file can harm your device; it says this for every app installed outside Google Play. Tap <b>Download anyway</b>.</p></li>
          <li class="card step"><span class="num">02.</span><h3>Allow your browser</h3><p>Open the downloaded file. Android asks whether your browser may install apps: tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.</p></li>
          <li class="card step"><span class="num">03.</span><h3>Install and open</h3><p>Tap <b>Install</b>, then <b>Open</b>. Sign in with Google or email and join your first Pod. You can switch the permission off again afterwards.</p></li>
        </ol>
        <p class="alt" style="margin-top:22px">Stuck? See <a href="help.html#install">install troubleshooting</a>.</p>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap two">
        <div><div class="kicker">03 · Requirements</div><h2>What you need</h2>
          <table class="spec">
            <tr><th>Android</th><td>${ANDROID_MIN} or newer</td></tr>
            <tr><th>Free space</th><td>About 150 MB while installing</td></tr>
            <tr><th>Internet</th><td>Needed for sign-in, Pods, calls and Clips</td></tr>
            <tr><th>Account</th><td>Free, created in the app (Google or email)</td></tr>
            <tr><th>Version</th><td>${VERSION}</td></tr>
          </table></div>
        <div><div class="kicker">04 · Verify</div><h2>Check the file</h2>
          <ul class="notes">
            <li>Each build above lists its SHA-256 checksum. A free checksum app on your phone computes the same value for the downloaded file; if both match, the file is exactly the one we published.</li>
            <li>The app updates itself when new content is ready, so you normally download the file only once.</li>
            <li>Your account and progress live in the cloud: reinstalling or changing phones does not lose them.</li>
            <li>Questions? Email <a class="u" href="mailto:${SUPPORT}">${SUPPORT}</a>.</li>
          </ul></div>
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ HELP
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}</summary><div class="ans">${a}</div></details>`;
const help = head('Help centre | Shipyard', 'Install guide, account help and detailed answers about Pods, Skill Checks, listings, safety and troubleshooting for the Shipyard app.', 'help', 0.26) + `
    <section class="page-top">
      <div class="wrap">
        <div class="crumbs"><a href="index.html">Home</a><span>/</span><span>Help</span></div>
        <h1>Help <span class="v">centre.</span></h1>
        <p class="lead" style="margin-bottom:34px">Plain, detailed answers about installing, signing in and every part of Shipyard. Search, or pick a topic.</p>
        <label class="search">${I.search}<span class="sr">Search help</span><input id="q" type="search" placeholder="Search: install, Skill Check, password…" autocomplete="off" /></label>
        <div class="cats" role="group" aria-label="Topics"><button class="cat on" type="button" data-cat="all">All topics</button>${GROUPS.map(([id, t]) => `<button class="cat" type="button" data-cat="${id}">${t}</button>`).join('')}</div>
      </div>
    </section>
    <section class="section" style="padding-top:0">
      <div class="wrap">
        <div class="quick">${QUICK.map(([id, t, dsc], i) => `<a class="card" href="#${id}"><span class="num">0${i + 1}.</span><b>${t}</b><p>${dsc}</p></a>`).join('')}</div>
        <div class="help-grid">
          <nav class="toc" aria-label="Topics">${GROUPS.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>
          <div>
            ${GROUPS.map(([id, t, dsc, items]) => `<div class="group" id="${id}"><h2>${t}</h2><p>${dsc}</p>${items.map(([q, a]) => qa(id, q, a)).join('')}</div>`).join('\n            ')}
            <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="final">
      <div class="wrap"><h2 class="reveal" style="font-size:clamp(48px,8vw,140px)">Still <span class="v">stuck?</span></h2><p class="reveal">Email <a class="u" href="mailto:${SUPPORT}">${SUPPORT}</a>. We read every message.</p></div>
    </section>
` + foot;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built: index.html, download.html, help.html');
