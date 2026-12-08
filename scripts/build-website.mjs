// Generates the public website: website/index.html, download.html, help.html.
// Dark Veil/Hozeh-style site, revised after the design judge's review (2026-12-08):
// filled primary CTAs, trust line, no light section, no repeated films, a safety section on the download page,
// three type voices, one numbering system per page, 12px label floor.
// Usage: node scripts/build-website.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, VERSION, SUPPORT, SOCIALS, GROUPS } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const SITE = 'https://shipyardapp.vercel.app';
const V = '50'; // cache-buster for styles.css / script.js
const ANDROID_MIN = '7.0'; // React Native minSdk 24
// From `apksigner verify --print-certs` on both builds (same certificate). Update when the signing key changes.
const CERT_SHA256 = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';

const apkPath = (f) => path.join(root, 'downloads', f);
const sizeMB = (f) => (fs.existsSync(apkPath(f)) ? Math.round(fs.statSync(apkPath(f)).size / 1e6) : null);
const sha = (f) => (fs.existsSync(apkPath(f)) ? crypto.createHash('sha256').update(fs.readFileSync(apkPath(f))).digest('hex') : '');
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };
const RELEASED = fs.existsSync(apkPath(B64.file)) ? fs.statSync(apkPath(B64.file)).mtime.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  down: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 2),
  chev: svg('<path d="M9 6l6 6-6 6"/>', 2),
  arrow: svg('<path d="M7 17L17 7M9 7h8v8"/>', 2),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 2),
  menu: svg('<path d="M4 8h16M4 16h16"/>', 2),
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  free: svg('<path d="M20 12v8H4v-8M2 7h20v5H2zM12 22V7M12 7H8a2.5 2.5 0 1 1 0-5c3 0 4 5 4 5zM12 7h4a2.5 2.5 0 1 0 0-5c-3 0-4 5-4 5z"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.5-1 1.3-2.5 1.5-2.5.6-2.5 1.5 1 1.5 2.5 1.5 2.5-.5 2.5-1.5"/>'),
  shield: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  check: svg('<path d="M4 6h16M4 12h10M4 18h7"/><path d="M15 17l2 2 4-4"/>'),
  brush: svg('<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 20h4"/>'),
  tick: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.2),
};
const em = (s) => `<em>${s}</em>`; // Instrument Serif italic: rationed to 2–3 headings per page

const NAV = [['Home', 'index.html', 'home'], ['Features', 'index.html#inside', ''], ['Download', 'download.html', 'download'], ['Help', 'help.html', 'help'], ['Web app', APP, '']];
const SOC_ICON = {
  Instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>',
  Threads: '<path d="M16.5 11.2c-.4-2.4-2-3.7-4.4-3.7-2.6 0-4.4 1.9-4.4 4.6 0 2.9 1.8 4.9 4.6 4.9 2.3 0 4.2-1.3 4.2-3.3 0-1.7-1.4-2.7-3.6-2.7-1.6 0-2.7.8-2.7 2 0 1 .9 1.7 2.1 1.7 2 0 2.9-1.7 2.9-4.2"/>',
  X: '<path d="M5 5l14 14M19 5L5 19"/>',
  Reddit: '<circle cx="12" cy="13.5" r="6.5"/><circle cx="17.5" cy="5.5" r="1.3"/><path d="M12 7l1.2-3.5 4.3 2M9.5 15.5c1.4 1 3.6 1 5 0"/>',
  Discord: '<path d="M7 7.5c3.3-1.4 6.7-1.4 10 0 1.6 2.6 2.3 5.3 2 8.3-1.4 1-2.8 1.7-4.3 2l-1-1.8M7 7.5c-1.6 2.6-2.3 5.3-2 8.3 1.4 1 2.8 1.7 4.3 2l1-1.8"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/>',
};
const socIcon = (s) => `<a class="soc-i" href="${s.url}" target="_blank" rel="noopener" aria-label="${s.name}">${svg(SOC_ICON[s.name] || '<circle cx="12" cy="12" r="8"/>')}</a>`;

const head = (title, desc, page) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#07070a" />
  <meta name="color-scheme" content="dark" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${SITE}/scenes/final.jpg" />
  <meta property="og:image:width" content="1280" />
  <meta property="og:image:height" content="720" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="favicon.ico" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://api.fontshare.com" crossorigin />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap" rel="stylesheet" />
  <link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css?v=${V}" />
</head>
<body data-page="${page}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <div class="nav-in">
      <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/icon.svg" alt="" width="34" height="34" /><span>SHIPYARD</span></a>
      <nav class="tabs" aria-label="Main">${NAV.map(([t, h, p]) => `<a href="${h}"${p && p === page ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
      <div class="nav-r">
        <a class="btn btn-white btn-sm" href="download.html">${I.down}Download</a>
        <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Open menu">${I.menu}</button>
      </div>
    </div>
  </header>
  <div class="mnav" id="mnav" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="menu-x" id="menu-x" type="button">Close</button>
    ${NAV.map(([t, h]) => `<a href="${h}">${t}</a>`).join('\n    ')}
    <a class="btn btn-white" href="download.html">${I.down}Download for Android</a>
  </div>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="foot-top">
      <div class="foot-brand">
        <a class="brand" href="index.html"><img src="img/icon.svg" alt="" width="34" height="34" /><span>SHIPYARD</span></a>
        <p>Jobless together. Hired together. A free app for developers and students who are still looking.</p>
        <div class="soc">${SOCIALS.map(socIcon).join('')}</div>
      </div>
      <div class="foot-cols">
        <nav aria-label="Product"><span class="mono">Product</span><a href="index.html#inside">Features</a><a href="download.html">Download for Android</a><a href="${APP}" rel="noopener">Web app</a><a href="index.html#film">Launch film</a></nav>
        <nav aria-label="Help"><span class="mono">Help</span><a href="help.html">Help centre</a><a href="help.html#install">Install guide</a><a href="download.html#safety">Is it safe?</a><a href="help.html#account">Sign-in help</a></nav>
        <nav aria-label="Legal"><span class="mono">Legal</span><a href="${APP}/terms" rel="noopener">Terms</a><a href="${APP}/privacy" rel="noopener">Privacy</a><a href="${APP}/guidelines" rel="noopener">Guidelines</a></nav>
        <nav aria-label="Support"><span class="mono">Support</span><span class="foot-note">Email us, we reply to every message</span><a href="mailto:${SUPPORT}" class="mail">${SUPPORT}</a></nav>
      </div>
    </div>
    <div class="foot-word" aria-hidden="true">SHIPYARD</div>
    <div class="foot-bar mono"><span>© <span id="yr">2026</span> Shipyard</span><span>Android app v${VERSION}</span><span>Nobody ships alone</span></div>
  </footer>
  <script src="script.js?v=${V}" defer></script>
</body>
</html>
`;

// ------------------------------------------------------------------ HOME
const LOOP = [
  { w: 'Join', t: 'Join a Pod', p: 'You are matched into a small crew on your goals, level, stack, city and graduation year. Group chat, voice and video calls from day one.', m: 'Pods · Study Buddy' },
  { w: 'Learn', t: 'Learn what gets asked', p: 'Forty-nine skill topics, from the basics to what interviewers dig into, plus live classes from mentors and Learning Pods.', m: '49 skill topics · live classes' },
  { w: 'Prove', t: 'Take a Skill Check', p: 'Twenty questions in forty minutes: multiple choice, written answers and coding tasks, graded by AI against a model answer.', m: '20 questions · 40 minutes' },
  { w: 'Practise', t: 'Run mock interviews', p: 'Call your Pod and take turns as interviewer, or book a free one-to-one mock interview with another member.', m: 'Voice and video calls' },
  { w: 'Apply', t: 'Apply with fewer red flags', p: 'Internships and jobs with the stipend shown up front. You never pay to apply, and every listing carries a scam-risk score.', m: 'Internships · jobs · tracker' },
  { w: 'Repeat', t: 'Show up every day', p: 'Five-minute coding games, a streak, Rep and badges keep the habit going until the offer lands.', m: 'Daily games · streaks · Rep' },
];
const INSIDE = [
  { id: 'pods', scene: 'pods', tab: 'Pods', h: 'A crew at your level.', p: 'Small groups matched on goals, level, stack, city and graduation year. Chat, call and run mock interviews together.', facts: [['Matching', 'Five profile fields decide your crew'], ['Talk', 'Group chat, voice and video calls'], ['One to one', 'Study Buddy pairs you with a single partner']] },
  { id: 'learn', scene: 'learn', tab: 'Learn', h: 'Learn what gets asked.', p: 'Short lessons across forty-nine topics, live classes from mentors, and progress saved to your account.', facts: [['Topics', '49, from basics to interview depth'], ['Live', 'Classes from mentors and Learning Pods'], ['Progress', 'Carry on from any phone or the web']] },
  { id: 'skill', scene: 'skill', tab: 'Skill Check', h: 'Prove it in forty minutes.', p: 'Twenty questions on one topic, mixing multiple choice, written answers and coding tasks.', facts: [['Grading', 'AI marks answers against a model answer'], ['Feedback', 'See exactly where you lost marks'], ['Next step', 'A low score tells you what to study']] },
  { id: 'jobs', scene: 'jobs', tab: 'Jobs', h: 'Listings you can trust more.', p: 'Internships and jobs from companies, startups and clubs, remote, hybrid and on-site.', facts: [['Pay', 'The stipend is on the listing'], ['Cost', 'You never pay to apply'], ['Safety', 'Every listing carries a scam-risk score']] },
  { id: 'career', scene: 'career', tab: 'Career', h: 'Run your search like a project.', p: 'Build your resume, track every application and get a second pair of eyes before you send it.', facts: [['Resume', 'Builder plus reviews from mentors and peers'], ['Tracker', 'Applications and interviews in one place'], ['Mocks', 'Book a free one-to-one with a member']] },
  { id: 'play', scene: 'play', tab: 'Play', h: 'Five minutes a day.', p: 'Short daily coding games keep you sharp, and a streak keeps you coming back.', facts: [['Games', 'Guess the tech word, Output, Spot the Bug'], ['Habit', 'Streaks count the days you show up'], ['Rank', 'Climb the leaderboard with your Pod']] },
];
const DIFF = [
  [I.free, 'Free to use', 'Learning, practice and applying are never behind a paywall. Cosmetics are optional.', 'money'],
  [I.coin, 'Stipend up front', 'Internship pay is on the listing, before you spend time applying.', 'money'],
  [I.shield, 'Scam-risk score', 'Listings are flagged for warning signs, like asking you for money.', 'safe'],
  [I.check, 'Graded, not guessed', 'Skill Check answers are marked against a model answer, so you see where you lost marks.', ''],
  [I.brush, 'Original art', 'Card frames, nameplates and decorations drawn for Shipyard, earned with Rep.', ''],
];
const STATEMENT = 'Job hunting is lonely. You study alone, apply alone and get ghosted alone. Shipyard puts you in a small crew at your level, so you keep going together until somebody says yes.';
const trust = `<p class="trust mono">Free · ${B64.mb} MB · Android ${ANDROID_MIN}+ · v${VERSION} · <a href="download.html#safety">SHA-256 published</a></p>`;

const ring = () => {
  const n = LOOP.length, R = 150, cx = 200, cy = 200;
  const pts = LOOP.map((s, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), lx: cx + (R + 30) * Math.cos(a), ly: cy + (R + 30) * Math.sin(a), s, i }; });
  return `<svg class="ring" viewBox="-40 0 480 400" aria-hidden="true">
            <circle cx="200" cy="200" r="${R}" class="ring-base" />
            <circle cx="200" cy="200" r="${R}" class="ring-arc" id="ring-arc" pathLength="100" transform="rotate(-90 200 200)" />
            ${pts.map((p) => `<g class="node" data-i="${p.i}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" /><text x="${p.lx.toFixed(1)}" y="${(p.ly + 4).toFixed(1)}" text-anchor="${Math.abs(p.lx - cx) < 8 ? 'middle' : p.lx > cx ? 'start' : 'end'}">${p.s.w.toUpperCase()}</text></g>`).join('\n            ')}
          </svg>`;
};

const home = head('Shipyard: jobless together, hired together', 'Shipyard is a free Android app where developers and students who are still job hunting learn, prove their skills and get hired together.', 'home') + `
    <section class="hero">
      <video class="film-bg" autoplay muted loop playsinline preload="auto" poster="media/bg-a.jpg"><source src="media/bg-a.mp4" type="video/mp4" /></video>
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="hero-in">
        <div class="hero-l">
          <span class="mono kick"><i class="dot"></i>Free Android app</span>
          <h1><span class="ln"><span>Jobless together.</span></span><span class="ln"><span>Hired ${em('together.')}</span></span></h1>
          <p class="lead">For students chasing a first internship and developers switching jobs. Join a small crew at your level, learn what interviews ask, prove it, and apply to honest listings.</p>
          <div class="cta"><a class="btn btn-white" id="dl-main" href="download.html">${I.down}Download for Android</a><a class="btn btn-ghost" href="${APP}" rel="noopener">Use on the web</a></div>
          ${trust}
        </div>
        <aside class="hero-r" aria-label="Get started">
          <div class="stat"><b data-count="49">49</b><p>skill topics, from the basics to what interviewers dig into</p></div>
          <div class="stat list"><span class="mono">Start here</span>
            <a href="download.html"><span><b>Download the app</b><small>Choose 64-bit or 32-bit</small></span>${I.chev}</a>
            <a href="help.html#install"><span><b>Install guide</b><small>One minute, three steps</small></span>${I.chev}</a>
          </div>
        </aside>
      </div>
    </section>

    <section class="statement-s">
      <span class="mono label">The problem</span>
      <p class="statement" id="statement">${STATEMENT.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</p>
    </section>

    <section class="try" id="film">
      <div class="try-l">
        <span class="mono label">Launch film</span>
        <h2>A day in Shipyard, in 37 seconds.</h2>
        <p>Pods, lessons, Skill Checks, listings and the daily games, exactly as they look on your phone.</p>
      </div>
      <div class="try-card">
        <div class="tc-video" id="film-box">
          <video id="film-v" preload="none" playsinline poster="scenes/dock.jpg"><source src="img/launch.mp4" type="video/mp4" /></video>
          <button class="film-play" id="film-play" type="button" aria-label="Play the launch film"><span class="fp-btn">${I.play}</span><span class="fp-t"><b>Watch the launch film</b><small class="mono">37 s · sound on</small></span></button>
        </div>
      </div>
    </section>

    <section class="loop" id="how">
      <div class="loop-in">
        <div class="loop-grid">
          <div>
            <span class="mono label">How it works</span>
            <h2>Nobody ships alone. Here is the loop.</h2>
            <ol class="steps-l">
              ${LOOP.map((s, i) => `<li class="step" data-i="${i}" data-w="${s.w}"><span class="n">0${i + 1}</span><div><h3>${s.t}</h3><p>${s.p}</p><span class="mono">${s.m}</span></div></li>`).join('\n              ')}
            </ol>
          </div>
          <div class="loop-card-wrap">
            <div class="loop-card">
              <div class="lc-top mono"><span>The loop</span><span id="lc-n">1 of 6</span></div>
              ${ring()}
              <div class="lc-word" id="lc-word">Join</div>
              <div class="lc-bot mono" id="lc-next">Next: Learn</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="inside" id="inside">
      <span class="mono label">What's inside</span>
      <h2>Pick a part of the app.</h2>
      <div class="seg" role="tablist" aria-label="App sections">${INSIDE.map((s, i) => `<button type="button" role="tab" data-t="${s.id}" aria-selected="${i === 0}"${i === 0 ? ' class="on"' : ''}>${s.tab}</button>`).join('')}</div>
      ${INSIDE.map((s, i) => `<div class="panel${i === 0 ? ' on' : ''}" data-p="${s.id}" role="tabpanel"${i === 0 ? '' : ' hidden'}>
        <img src="scenes/${s.scene}.jpg" alt="" loading="lazy" decoding="async" width="1280" height="720" />
        <div class="panel-in">
          <div class="panel-top"><span class="mono">${s.tab}</span><h3>${s.h}</h3><p>${s.p}</p></div>
          <ul class="facts-row">${s.facts.map(([k, t]) => `<li><span class="mono">${k}</span><b>${t}</b></li>`).join('')}</ul>
        </div>
      </div>`).join('\n      ')}
    </section>

    <section class="diff">
      <span class="mono label">Different by design</span>
      <h2>Built to be fair to the people still looking.</h2>
      <div class="diff-grid">${DIFF.map(([ic, t, p, tone], i) => `<div class="dc reveal${tone ? ' ' + tone : ''}" style="--d:${i * 60}ms"><span class="ic">${ic}</span><h3>${t}</h3><p>${p}</p></div>`).join('')}</div>
    </section>

    <section class="closer">
      <img class="closer-bg" src="scenes/final.jpg" alt="" loading="lazy" decoding="async" width="1280" height="720" />
      <div class="closer-shade" aria-hidden="true"></div>
      <div class="closer-in">
        <span class="mono label">Built for people still looking</span>
        <h2>Ready to ship ${em('together?')}</h2>
        <p>Free on Android ${ANDROID_MIN} and newer. About a minute to install, or open it in your browser.</p>
        <div class="cta"><a class="btn btn-white" href="download.html">${I.down}Download for Android</a><a class="btn btn-ghost" href="${APP}" rel="noopener">Use on the web</a></div>
        ${trust}
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ DOWNLOAD
const shaBlock = (b) => `<div class="sha"><span class="mono">APK SHA-256</span><div class="sha-row"><code>${b.sha || 'Published with each release'}</code>${b.sha ? `<button class="copy" type="button" data-copy="${b.sha}">Copy</button>` : ''}</div></div>`;
const PERMS = [
  ['Camera', 'Video calls with your Pod, and taking a profile photo if you choose to'],
  ['Microphone', 'Voice and video calls, including mock interviews'],
  ['Notifications', 'Messages from your Pod, call invites and reminders. You can turn them off'],
  ['Bluetooth', 'Using a Bluetooth headset during a call'],
  ['Audio settings', 'Switching call audio between speaker and earpiece'],
  ['Run in background', 'Keeping a call connected when the screen turns off'],
  ['Display over other apps', 'The in-call window from the calling library'],
  ['Internet and network state', 'Signing in, loading content, and noticing when you are offline'],
  ['Vibration and wake lock', 'Notification buzz, and keeping the phone awake during a call'],
];

const download = head('Download Shipyard for Android', 'Download the Shipyard Android app (APK): choose the 64-bit or 32-bit build, follow the install steps and check the file is genuine.', 'download') + `
    <section class="ptop">
      <img class="ptop-bg" src="scenes/dock.jpg" alt="" width="1280" height="720" />
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="ptop-in dl-grid">
        <div>
          <span class="mono kick"><i class="dot"></i>Download</span>
          <h1>Shipyard<br />${em('for Android.')}</h1>
          <p class="lead">Free, and no account needed to install. Download the file, open it, allow your browser to install apps once, and you are in. About a minute, start to finish.</p>
          <div class="cta"><a class="btn btn-white" id="dl-main" href="downloads/${B64.file}" download>${I.down}Download for Android</a><a class="btn btn-ghost" href="#install">Install steps</a></div>
          <p class="trust mono" id="dl-meta" data-32="v${VERSION} · 32-bit · ${B32.mb} MB · Android ${ANDROID_MIN}+">v${VERSION} · 64-bit · ${B64.mb} MB · Android ${ANDROID_MIN}+</p>
        </div>
        <div class="card appc">
          <div class="app-top"><img src="img/icon.svg" alt="Shipyard app icon" width="64" height="64" /><div><b>Shipyard</b><small class="mono">v${VERSION} · Android ${ANDROID_MIN}+</small></div></div>
          <div class="facts"><div><b class="money">Free</b><small>No charge</small></div><div><b>${B64.mb} MB</b><small>64-bit build</small></div><div><b>APK</b><small>Direct install</small></div></div>
          <ul class="ticks">
            <li>${I.tick}SHA-256 checksum published for both builds</li>
            <li>${I.tick}Every permission explained below</li>
            <li>${I.tick}Same account as the web app</li>
          </ul>
          <p class="alt">No Android phone? <a href="${APP}" rel="noopener">Use Shipyard in your browser ${I.arrow}</a></p>
        </div>
      </div>
    </section>

    <section class="blk" id="builds">
      <span class="mono label">Choose your build</span>
      <h2>Two builds, one app.</h2>
      <p class="sub">Same app, same account. Pick the one that matches your phone's processor. If you are not sure, choose 64-bit.</p>
      <div class="builds">
        <div class="card build rec" id="b64"><span class="tag mono">Recommended · most phones</span><h3>64-bit</h3><p>For almost every Android phone made in the last several years.</p><a class="btn btn-white" href="downloads/${B64.file}" download>${I.down}Download 64-bit · ${B64.mb} MB</a>${shaBlock(B64)}</div>
        <div class="card build" id="b32"><span class="tag mono">Older phones</span><h3>32-bit</h3><p>For older or budget phones. Use this if the 64-bit file says it will not install.</p><a class="btn btn-ghost" href="downloads/${B32.file}" download>${I.down}Download 32-bit · ${B32.mb} MB</a>${shaBlock(B32)}</div>
      </div>
    </section>

    <section class="blk" id="install">
      <span class="mono label">Install</span>
      <h2>Three steps, one minute.</h2>
      <p class="sub">Wording differs a little between phone brands, but the steps are the same.</p>
      <ol class="isteps">
        <li class="card"><span class="n">01</span><h3>Download the file</h3><p>Tap <b>Download for Android</b>. Your browser may warn that this type of file can harm your device; it says this for every app installed outside Google Play. Tap <b>Download anyway</b>.</p></li>
        <li class="card"><span class="n">02</span><h3>Allow your browser</h3><p>Open the downloaded file. Android asks whether your browser may install apps: tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.</p></li>
        <li class="card"><span class="n">03</span><h3>Install and open</h3><p>Tap <b>Install</b>, then <b>Open</b>. Sign in with Google or email and join your first Pod. You can switch the permission off again afterwards.</p></li>
      </ol>
      <p class="alt">Stuck? See <a href="help.html#install">install troubleshooting ${I.arrow}</a></p>
    </section>

    <section class="blk" id="safety">
      <span class="mono label">Safety</span>
      <h2>Is it safe to install?</h2>
      <p class="sub">Here is everything you can check before you tap Install.</p>
      <div class="two">
        <div class="safe-l">
          <div class="qcard"><h3>Why isn't it on Google Play?</h3><p>Shipyard is not on Google Play yet, so you install it straight from this site. That is why Android asks you to allow your browser to install apps.</p></div>
          <div class="qcard"><h3>How do I know the file is ours?</h3><p>Compare the SHA-256 checksum of the file you downloaded with the one shown for your build. A free checksum app on your phone can compute it. If they match, the file is exactly the one we published.</p></div>
          <div class="qcard"><h3>What happens to my data?</h3><p>Your account and progress are stored so the app works across devices. We do not sell personal data. <a href="${APP}/privacy" rel="noopener">Read the Privacy Policy ${I.arrow}</a></p></div>
        </div>
        <div>
          <table class="spec">
            <tr><th>Released</th><td>${RELEASED} · v${VERSION}</td></tr>
            <tr><th>64-bit SHA-256</th><td><code>${B64.sha}</code></td></tr>
            <tr><th>32-bit SHA-256</th><td><code>${B32.sha}</code></td></tr>
            <tr><th>Signing certificate SHA-256</th><td><code>${CERT_SHA256}</code></td></tr>
          </table>
          <h3 class="perm-h">Permissions the app asks for</h3>
          <table class="spec perms">
            ${PERMS.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('\n            ')}
          </table>
        </div>
      </div>
    </section>

    <section class="blk two" id="requirements">
      <div><span class="mono label">Requirements</span><h2>What you need.</h2>
        <table class="spec">
          <tr><th>Android</th><td>${ANDROID_MIN} or newer</td></tr>
          <tr><th>Free space</th><td>About 150 MB while installing</td></tr>
          <tr><th>Internet</th><td>Needed for sign-in, Pods, calls and Clips</td></tr>
          <tr><th>Account</th><td>Free, created in the app (Google or email)</td></tr>
        </table></div>
      <div><span class="mono label">After installing</span><h2>Good to know.</h2>
        <ul class="notes">
          <li>The app updates itself when new content is ready, so you normally download the file only once.</li>
          <li>Your account and progress live in the cloud: reinstalling or changing phones does not lose them.</li>
          <li>Questions? Email support at <a href="mailto:${SUPPORT}">${SUPPORT}</a>.</li>
        </ul></div>
    </section>
` + foot;

// ------------------------------------------------------------------ HELP
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}<i aria-hidden="true"></i></summary><div class="ans">${a}</div></details>`;
const help = head('Help centre | Shipyard', 'Install guide, account help and detailed answers about Pods, Skill Checks, listings, safety and troubleshooting for the Shipyard app.', 'help') + `
    <section class="ptop ptop-s">
      <img class="ptop-bg dim" src="scenes/career.jpg" alt="" width="1280" height="720" />
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="ptop-in">
        <span class="mono kick"><i class="dot"></i>Help centre</span>
        <h1>How can we ${em('help?')}</h1>
        <p class="lead">Plain, detailed answers about installing, signing in and every part of Shipyard. Search, or pick a topic.</p>
        <label class="search">${I.search}<span class="sr">Search help</span><input id="q" type="search" placeholder="Search: install, Skill Check, password…" autocomplete="off" /></label>
        <div class="seg cats" role="group" aria-label="Topics"><button class="cat on" type="button" data-cat="all">All topics</button>${GROUPS.map(([id, t]) => `<button class="cat" type="button" data-cat="${id}">${t}</button>`).join('')}</div>
      </div>
    </section>
    <section class="blk help-blk">
      ${GROUPS.map(([id, t, dsc, items]) => `<div class="group" id="${id}"><h2>${t}</h2><p>${dsc}</p>${items.map(([q, a]) => qa(id, q, a)).join('')}</div>`).join('\n      ')}
      <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
    </section>
    <section class="final">
      <h2>Still stuck?</h2>
      <p>Email support at <a href="mailto:${SUPPORT}">${SUPPORT}</a>. We read every message.</p>
    </section>
` + foot;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built: index.html, download.html, help.html');
