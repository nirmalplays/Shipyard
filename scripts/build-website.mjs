// Generates the public website: website/index.html, download.html, help.html, support.html.
// 2026-12-09 redesign: "Sunny Harbour Pop". Light, loud and playful for Gen Z: cream paper, chunky ink outlines, hard
// sticker shadows, Shipyard's own cosmetic art as stickers, and a 3D toy tugboat that sails down the page.
// Mechanics adapted from the user's prompt pack: arched card row + hand-drawn notes (Reelmark), sunny drifting sky
// (Meadowbell), physics keychain of charms (Glaze), fact ticker that flips with scroll (Glaze/PHOSPHOR), sentence slots
// that stickers fly into (Glaze), a pinned card pile that fans into a wheel (Tidewell), a curved shelf with a turned
// active item and a ruler (Leon Vasari), a cursor "unmask" trail (MONS), a re-theming picker (Aero Drift), binary
// scramble headings (PHOSPHOR), a scroll-flown 3D object (Melli) and a particle field that bursts on hover (Lilac Arbor).
// Usage: node scripts/build-website.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, VERSION, WHATS_NEW, SUPPORT, SOCIALS, GROUPS } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const SITE = 'https://shipyardapp.vercel.app';
const V = '67';
const ANDROID_MIN = '7.0'; // React Native minSdk 24
// From `apksigner verify --print-certs` on both builds (same certificate). Update when the signing key changes.
// 1.3.0+: Shipyard release key (APK Signature Scheme v3, Android 9+), rotated from the 1.0–1.2 key so existing
// installs update in place. Android 8 and older still verify with the previous key (PREV_CERT_SHA256).
const CERT_SHA256 = '0331fc65c83ffdc4dd960ce0e86020a7aad67edf5f9c72e900a2e6a5de5004a8';
const PREV_CERT_SHA256 = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';

const apkPath = (f) => path.join(root, 'downloads', f);
const sizeMB = (f) => (fs.existsSync(apkPath(f)) ? Math.round(fs.statSync(apkPath(f)).size / 1e6) : null);
const sha = (f) => (fs.existsSync(apkPath(f)) ? crypto.createHash('sha256').update(fs.readFileSync(apkPath(f))).digest('hex') : '');
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };
const RELEASED = fs.existsSync(apkPath(B64.file)) ? fs.statSync(apkPath(B64.file)).mtime.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

const svg = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  down: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 2.4),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 2.4),
  ext: svg('<path d="M7 17L17 7M9 7h8v8"/>', 2.4),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 2.4),
  menu: svg('<path d="M4 8h16M4 16h16"/>', 2.4),
  left: svg('<path d="M15 6l-6 6 6 6"/>', 2.6),
  right: svg('<path d="M9 6l6 6-6 6"/>', 2.6),
  tick: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.6),
  send: svg('<path d="M4 12l16-8-6 16-2-7z"/>', 2.2),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>', 2.2),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>', 2.2),
  bug: svg('<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8V5M9 5l1.5 2M15 5l-1.5 2M3 13h4M17 13h4M4 19l3-2M20 19l-3-2M4 8l3 2M20 8l-3 2"/>', 2),
};
const st = (name, cls = '', alt = '') => `<img class="stk ${cls}" src="stk/${name}.webp" alt="${alt}" width="420" height="420" loading="lazy" decoding="async" />`;

const NAV = [['Home', 'index.html', 'home'], ['Download', 'download.html', 'download'], ['Help', 'help.html', 'help'], ['Support', 'support.html', 'support'], ['Web app', APP, '']];
const SOC_ICON = {
  Instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>',
  Threads: '<path d="M16.5 11.2c-.4-2.4-2-3.7-4.4-3.7-2.6 0-4.4 1.9-4.4 4.6 0 2.9 1.8 4.9 4.6 4.9 2.3 0 4.2-1.3 4.2-3.3 0-1.7-1.4-2.7-3.6-2.7-1.6 0-2.7.8-2.7 2 0 1 .9 1.7 2.1 1.7 2 0 2.9-1.7 2.9-4.2"/>',
  X: '<path d="M5 5l14 14M19 5L5 19"/>',
  Reddit: '<circle cx="12" cy="13.5" r="6.5"/><circle cx="17.5" cy="5.5" r="1.3"/><path d="M12 7l1.2-3.5 4.3 2M9.5 15.5c1.4 1 3.6 1 5 0"/>',
  Discord: '<path d="M7 7.5c3.3-1.4 6.7-1.4 10 0 1.6 2.6 2.3 5.3 2 8.3-1.4 1-2.8 1.7-4.3 2l-1-1.8M7 7.5c-1.6 2.6-2.3 5.3-2 8.3 1.4 1 2.8 1.7 4.3 2l1-1.8"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/>',
};
const socIcon = (s) => `<a class="soc-i" href="${s.url}" target="_blank" rel="noopener" aria-label="${s.name}">${svg(SOC_ICON[s.name] || '<circle cx="12" cy="12" r="8"/>')}</a>`;

const head = (title, desc, page, extraHead = '') => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#FFF4E4" />
  <meta name="color-scheme" content="light" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${SITE}/img/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="favicon.ico" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Caveat:wght@600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css?v=${V}" />${extraHead}
</head>
<body data-page="${page}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/icon.svg" alt="" width="36" height="36" /><span>Shipyard</span></a>
    <nav class="tabs" aria-label="Main">${NAV.map(([t, h, p]) => `<a href="${h}"${p && p === page ? ' aria-current="page"' : ''}${h.startsWith('http') ? ' rel="noopener"' : ''}>${t}</a>`).join('')}</nav>
    <a class="btn btn-pop btn-sm nav-dl" href="download.html">${I.down}<span>Get the app</span></a>
    <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Open menu">${I.menu}</button>
  </header>
  <div class="mnav" id="mnav" role="dialog" aria-modal="true" aria-label="Menu" hidden>
    <button class="menu-x" id="menu-x" type="button">Close ✕</button>
    ${NAV.map(([t, h], i) => `<a href="${h}" style="--i:${i}">${t}</a>`).join('\n    ')}
    <a class="btn btn-pop" href="download.html">${I.down}Download for Android</a>
  </div>
  <main id="main">
  <div id="invite-banner" hidden style="margin:12px auto 0;max-width:720px;padding:14px 18px;border-radius:18px;background:#5B3DF5;color:#fff;font:500 15px/1.45 system-ui,sans-serif;text-align:center">
    You were invited! Install the app, and when you sign up enter this invite code:
    <div id="invite-code" style="margin-top:6px;font:700 24px/1.2 ui-monospace,Consolas,monospace;letter-spacing:3px;user-select:all"></div>
  </div>
  <script>(function(){try{var c=new URLSearchParams(location.search).get('invite');if(c&&/^[A-Za-z0-9-]{5,20}$/.test(c)){c=c.toUpperCase();localStorage.setItem('sy-invite',c);}else{c=localStorage.getItem('sy-invite');}if(c){document.getElementById('invite-code').textContent=c;document.getElementById('invite-banner').hidden=false;document.querySelectorAll('a[href="download.html"]').forEach(function(a){a.href='download.html?invite='+c;});}}catch(e){}})();</script>
`;

const foot = (scripts = '') => `  </main>
  <footer class="foot">
    <div class="foot-in">
      <div class="foot-brand">
        <a class="brand brand-light" href="index.html"><img src="img/icon.svg" alt="" width="36" height="36" /><span>Shipyard</span></a>
        <p>Jobless together. Hired together. A free app for students and developers who are still looking.</p>
        <div class="soc">${SOCIALS.map(socIcon).join('')}</div>
      </div>
      <nav aria-label="Product"><b>Product</b><a href="index.html#how">How it works</a><a href="download.html">Download for Android</a><a href="${APP}" rel="noopener">Web app</a><a href="index.html#look">Customize</a></nav>
      <nav aria-label="Help"><b>Help</b><a href="help.html">Help centre</a><a href="help.html#install">Install guide</a><a href="support.html">Ask Ducky (help bot)</a><a href="download.html#safety">Is it safe?</a></nav>
      <nav aria-label="Legal"><b>Legal</b><a href="${APP}/terms" rel="noopener">Terms</a><a href="${APP}/privacy" rel="noopener">Privacy</a><a href="${APP}/guidelines" rel="noopener">Guidelines</a></nav>
      <nav aria-label="Contact"><b>Contact</b><a href="mailto:${SUPPORT}" class="mail">${SUPPORT.replace("@","<wbr>@")}</a><a href="https://discord.gg/9kWPUzM9VQ" target="_blank" rel="noopener">Discord server</a></nav>
    </div>
    <div class="foot-word" aria-hidden="true">
      <span>SHIPYARD</span>
      ${st('debug_duck', 'fw fw1')}${st('latte_cat', 'fw fw2')}${st('frog_prince', 'fw fw3')}
    </div>
    <div class="foot-bar"><span>© <span id="yr">2026</span> Shipyard</span><span>Android app v${VERSION}</span><span>Nobody ships alone ⚓</span></div>
  </footer>
  <script src="script.js?v=${V}" defer></script>${scripts}
</body>
</html>
`;

const trust = `<p class="trust">Free · ${B64.mb} MB · Android ${ANDROID_MIN}+ · v${VERSION} · <a href="download.html#safety">checksums published</a></p>`;

// ------------------------------------------------------------------ HOME
const ARCH = [
  { s: 'frog_prince', k: 'Pods', t: 'A crew at your level', c: 'lime' },
  { s: 'latte_cat', k: 'Learn', t: '49 skill topics', c: 'pink' },
  { s: 'ghost_buddy', k: 'Skill Check', t: '20 Qs · 40 min', c: 'violet' },
  { s: 'lucky_daruma', k: 'Jobs', t: 'Pay shown up front', c: 'sun' },
  { s: 'nightcap_nap', k: 'Study Buddy', t: 'One-to-one study', c: 'sky' },
  { s: 'phones', k: 'Clips', t: 'Swipe study tips', c: 'orange' },
  { s: 'game_controller', k: 'Play', t: '5-minute games', c: 'mint' },
];
const TICK1 = ['100% free', '49 skill topics', 'Pay shown on every listing', 'You never pay to apply', 'Scam-risk checks', 'Voice + video calls'];
const TICK2 = ['20 questions · 40 minutes', 'Graded against a model answer', 'Study Buddy', 'Daily coding games', 'Original sticker art', 'Same account on the web'];
const STEPS = [
  { s: 'frog_prince', t: 'Join a Pod', p: 'Get matched into a small crew on your goals, level, stack, city and graduation year. Group chat and calls from day one.', c: 'lime' },
  { s: 'latte_cat', t: 'Learn what gets asked', p: '49 skill topics, from the basics to what interviewers dig into, plus live classes from mentors.', c: 'pink' },
  { s: 'ghost_buddy', t: 'Take a Skill Check', p: '20 questions in 40 minutes: multiple choice, written and coding. AI marks them against a model answer.', c: 'violet' },
  { s: 'phones', t: 'Run mock interviews', p: 'Call your Pod and take turns as interviewer, or book a free one-to-one mock with another member.', c: 'sky' },
  { s: 'lucky_daruma', t: 'Apply, minus the scams', p: 'Internships and jobs posted by members show the pay up front (or say unpaid), and every listing is checked for scam warning signs.', c: 'sun' },
  { s: 'game_controller', t: 'Show up daily', p: 'Five-minute coding games, a streak, Rep and ranks keep the habit going until the offer lands.', c: 'orange' },
];
const SHELF = [
  ['Web', ['HTML and accessibility', 'CSS and layout', 'JavaScript', 'TypeScript', 'Async JavaScript', 'React', 'Next.js', 'Browser and web performance', 'Web security', 'WebSockets and real-time']],
  ['Mobile', ['Android (Kotlin, Jetpack)', 'iOS and Swift', 'Flutter and Dart', 'React Native', 'Kotlin']],
  ['Backend', ['Node.js', 'Building APIs (REST and GraphQL)', 'Auth and sessions (JWT, OAuth)', 'SQL and databases', 'MongoDB and NoSQL', 'Caching and Redis', 'Django', 'Spring Boot', 'PHP and Laravel']],
  ['Languages', ['Python', 'Java', 'C', 'C++', 'C# and .NET', 'Go', 'Rust']],
  ['Data & AI', ['Machine learning', 'Data science (pandas, NumPy)', 'LLMs and AI apps']],
  ['CS core', ['Arrays, strings and hashing', 'Trees, graphs and DP', 'Algorithms and complexity', 'OOP and design patterns', 'Operating systems', 'Computer networks and HTTP', 'System design']],
  ['Tools & more', ['Git and tooling', 'Linux and the shell', 'Testing', 'Docker and Kubernetes', 'CI/CD and DevOps', 'Cloud (AWS, GCP, Azure)', 'UI and UX', 'Web3 and smart contracts']],
];
const CLOSET = [
  ['debug_duck', 'Debug Duck', '#FFE27A', '#FFB648', '#1B1433'],
  ['latte_cat', 'Latte Cat', '#FFD9E6', '#FF8FB8', '#1B1433'],
  ['orbit_kitty', 'Orbit Kitty', '#2A1C5C', '#7A5CFF', '#FFFFFF'],
  ['oni_mask', 'Oni Mask', '#2B0F1A', '#FF4D5E', '#FFFFFF'],
  ['starlight_wink', 'Starlight Wink', '#E9E1FF', '#9B7BFF', '#1B1433'],
  ['perched_crane', 'Perched Crane', '#D6F7E8', '#2FC58E', '#1B1433'],
  ['frog_prince', 'Frog Prince', '#E2F9B8', '#7BD143', '#1B1433'],
  ['strawberry_milk', 'Strawberry Milk', '#FFE3EC', '#FF6F9B', '#1B1433'],
  ['astro_helmet', 'Astro Helmet', '#0F1638', '#FF8A3D', '#FFFFFF'],
  ['game_controller', 'Game Controller', '#E6E0FF', '#6C47FF', '#1B1433'],
  ['koi_lantern', 'Koi Lantern', '#08362F', '#FF7A3D', '#FFFFFF'],
  ['angel_wings', 'Angel Wings', '#FFF7D6', '#F5C451', '#1B1433'],
];
const FAKE = { co: 'Definitely Legit Careers™', role: 'Work From Home Intern', pay: 'Earn lakhs from home!', bullets: ['No interview needed, start today!', 'Guaranteed placement, 100%', 'Only 3 seats left, apply in 1 hour'] };
const FLAGS = [
  ['Mentions a fee, deposit or payment from applicants', '“Pay a registration fee to confirm your seat”'],
  ['Pay looks unrealistic for this role', '“Earn lakhs from home”'],
  ['Promises guaranteed jobs, no interview or daily earnings', '“No interview · guaranteed placement”'],
  ['Sends applicants to Telegram, WhatsApp or a phone number', '“Message HR on Telegram to join”'],
  ['Uses a shortened link', 'A short link that hides where it goes'],
];

const LISTING = (x) => {
  const m = (n, t, lab) => x ? `<mark class="fl"><span>${t}</span><em>${n} · ${lab}</em></mark>` : `<span>${t}</span>`;
  return `<div class="um-top"><span class="um-logo">DL</span><div><b>${FAKE.co}</b><small>Made-up example · not a real company</small></div><span class="um-hot">${x ? 'SCAM RISK' : '🔥 HOT'}</span></div>
          <h3>${FAKE.role}</h3>
          <p class="um-pay">${m(2, FAKE.pay, 'Unrealistic pay')}</p>
          <ul><li>${m(3, FAKE.bullets[0], 'No interview')}</li><li>${m(3, FAKE.bullets[1], 'Guaranteed job')}</li><li>${FAKE.bullets[2]}</li></ul>
          <p class="um-fee">${m(1, 'Pay a small registration fee to confirm your seat', 'Asks you to pay')}</p>
          <p class="um-dm">${m(4, 'Message HR on Telegram to join', 'Off-app chat')}</p>
          <p class="um-apply">Apply here: ${m(5, 'bit.ly/•••••', 'Short link')}</p>`;
};

// Mock app screens for the statement section: illustrative templates with made-up data (no real members).
const av = (l, c) => `<i class="av" style="background:${c}">${l}</i>`;
const PHONES = [
  { s: 'ghost_buddy', cap: 'Alone: ghosted', html: `<div class="sb"><span>9:41</span><span>●●●</span></div><h4>Applications</h4><p class="mut">Last 30 days</p>
    ${[['Frontend Intern', '21 days'], ['SDE Intern', '18 days'], ['React Developer', '14 days']].map(([r, d]) => `<div class="row"><div><b>${r}</b><small>applied ${d} ago</small></div><span class="chip grey">No reply</span></div>`).join('')}
    <div class="big-zero"><b>0</b><small>replies this month</small></div>` },
  { s: 'frog_prince', cap: 'Your crew', html: `<div class="sb"><span>9:41</span><span>●●●</span></div><div class="chat-h">${av('R', '#FF5EA8')}<div><b>React Night Owls</b><small><i class="on"></i>Pod · 5 online</small></div></div>
    <div class="bub l">${av('A', '#5CC8FF')}<p>anyone up for a mock interview at 9?</p></div>
    <div class="bub r"><p>me! revising hooks rn</p></div>
    <div class="bub l">${av('K', '#FFCB3D')}<p>dropped the DSA sheet in files 🔥</p></div>
    <div class="bub l">${av('M', '#C6F35A')}<p>I got the interview!! ty for the mock</p></div>
    <div class="call">📞 Join call · 3 in room</div>` },
  { s: 'latte_cat', cap: 'Learn', html: `<div class="sb"><span>9:41</span><span>●●●</span></div><p class="mut up">Skill topic</p><h4>React</h4><div class="bar"><i style="width:62%"></i></div><p class="mut">8 of 13 lessons · 62%</p>
    ${[['useEffect cleanup', 'done'], ['Lifting state up', 'done'], ['useMemo vs useCallback', 'now'], ['Custom hooks', 'lock'], ['Context without re-renders', 'lock']].map(([t, k]) => `<div class="les ${k}"><span>${k === 'done' ? '✓' : k === 'now' ? '▶' : '🔒'}</span>${t}</div>`).join('')}
    <div class="streak">🔥 12-day streak</div>` },
  { s: 'astro_helmet', cap: 'Prove it', html: `<div class="sb"><span>9:41</span><span>●●●</span></div><div class="sc-top"><span class="chip lime">Skill Check</span><b class="timer">32:14</b></div><p class="mut">Question 7 of 20 · JavaScript</p><div class="bar"><i style="width:35%"></i></div>
    <h5>What does this log?</h5><pre>console.log(typeof [])</pre>
    ${['"array"', '"object"', '"list"', '"undefined"'].map((o, i) => `<div class="opt${i === 1 ? ' pick' : ''}"><span>${'ABCD'[i]}</span>${o}</div>`).join('')}` },
  { s: 'lucky_daruma', cap: 'Hired', html: `<div class="sb"><span>9:41</span><span>●●●</span></div><div class="offer"><span class="conf">🎉</span><b>Offer received!</b><small>Frontend Intern</small><span class="pay">Logged in your tracker</span></div>
    <div class="track3">${['Applied', 'Interview', 'Offer'].map((t) => `<div><i>✓</i>${t}</div>`).join('')}</div>
    <div class="react"><span>Your Pod reacted</span><b>🎉 🔥 🙌 +5</b></div><div class="cta-m">Share the news</div>` },
];

const home = head('Shipyard: Jobless together. Hired together.', 'Shipyard is a free Android app for students and developers hunting for internships and jobs. Join a small crew at your level, learn 49 skill topics, prove it with Skill Checks and stay clear of job scams.', 'home', `
  <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"}}</script>`) + `
    <div class="loader" id="loader" aria-hidden="true"><div class="ld-row">${st('debug_duck', 'ld ld1')}${st('latte_cat', 'ld ld2')}${st('frog_prince', 'ld ld3')}</div><b>Shipyard</b></div>

    <section class="hero" id="top">
      <div class="sky" aria-hidden="true">
        <div class="sun"><i></i></div>
        <div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div><div class="cloud c4"></div><div class="cloud c5"></div>
        <div class="sea"><svg viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 60 Q 90 20 180 60 T 360 60 T 540 60 T 720 60 T 900 60 T 1080 60 T 1260 60 T 1440 60 V120 H0z"/></svg></div>
      </div>
      <canvas class="keys" id="keys" aria-hidden="true"></canvas>
      <div class="hero-in">
        <span class="badge"><i></i>Free Android app · for students &amp; devs</span>
        <h1 class="h-hero"><span class="ln">Jobless <mark class="hl hl-pink">together.</mark></span><span class="ln">Hired <mark class="hl hl-lime">together.</mark></span></h1>
        <p class="sub">Stop job hunting alone. Join a small crew at your level, learn what interviews actually ask, prove it, and stay clear of job scams.</p>
        <div class="cta">
          <a class="btn btn-pop btn-lg" id="dl-main" href="downloads/${B64.file}" download>${I.down}Download for Android</a>
          <a class="btn btn-white btn-lg" href="${APP}" rel="noopener">Use on the web ${I.ext}</a>
        </div>
        ${trust}
        <span class="note n1" aria-hidden="true">no paywall,<br/>no card<svg viewBox="0 0 80 60"><path d="M6 6 C 30 10, 52 22, 66 48 M66 48 l-12 -4 M66 48 l2 -12"/></svg></span>
        <span class="note n2" aria-hidden="true">drag the charms!<svg viewBox="0 0 80 60"><path d="M10 52 C 30 44, 52 30, 66 8 M66 8 l1 13 M66 8 l-12 5"/></svg></span>
      </div>
      <div class="arch" id="arch" aria-label="What is inside Shipyard">
        ${ARCH.map((a, i) => `<div class="acard c-${a.c}" style="--i:${i}"><span class="ak">${a.k}</span>${st(a.s, '', '')}<b>${a.t}</b></div>`).join('\n        ')}
      </div>
      <div class="boat-at" data-boat="hero" aria-hidden="true"></div>
    </section>

    <section class="ticker" aria-label="Shipyard in short">
      <div class="strip s1"><div class="track">${[...TICK1, ...TICK1, ...TICK1].map((t) => `<span>${t}</span><i>✦</i>`).join('')}</div></div>
      <div class="strip s2"><div class="track">${[...TICK2, ...TICK2, ...TICK2].map((t) => `<span>${t}</span><i>★</i>`).join('')}</div></div>
    </section>

    <section class="say" id="say">
      <div class="say-in">
        <span class="kick" data-scr>The problem</span>
        <p class="say-text">Job hunting alone is <span class="slot" data-k="0"></span> lonely. You study alone, apply alone and get ghosted alone. Shipyard puts you in a <span class="slot" data-k="1"></span> crew at your level, so you <span class="slot" data-k="2"></span> learn, <span class="slot" data-k="3"></span> prove it and get <span class="slot" data-k="4"></span> hired, together.</p>
        <div class="phones" id="tray" aria-label="Example app screens">
          ${PHONES.map((ph, i) => `<figure class="ph" style="--i:${i}">${st(ph.s, 'fly')}<div class="ph-frame"><div class="scr">${ph.html}</div></div><figcaption><b>0${i + 1}</b> ${ph.cap}</figcaption></figure>`).join('')}
        </div>
        <p class="ph-note">Example screens with made-up data.</p>
      </div>
      <div class="boat-at" data-boat="say" aria-hidden="true"></div>
    </section>

    <section class="fan" id="how">
      <div class="fan-pin">
        <div class="fan-head">
          <span class="kick" data-scr>How it works</span>
          <h2>From jobless to hired,<br/>in <mark class="hl hl-sun">six moves.</mark></h2>
        </div>
        <div class="deck" id="deck">
          ${STEPS.map((s, i) => `<article class="fcard c-${s.c}" style="--i:${i}"><span class="fn">0${i + 1}</span>${st(s.s)}<h3>${s.t}</h3><p>${s.p}</p></article>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="shelf" id="topics">
      <div class="shelf-head">
        <span class="kick" data-scr>Learn</span>
        <h2>49 topics on the shelf.<br/><mark class="hl hl-pink">Pull one out.</mark></h2>
        <p class="sub">From the basics to the stuff interviewers dig into. Spin the shelf, or tap a book.</p>
      </div>
      <div class="shelf-stage" id="shelf" tabindex="0" aria-label="Skill topics shelf. Use the arrow keys to browse." data-topics='${JSON.stringify(SHELF.flatMap(([cat, ts], ci) => ts.map((t) => [t, cat, ci])))}'>
        <div class="books" id="books"></div>
        <button class="sh-btn sh-l" type="button" id="sh-prev" aria-label="Previous topic">${I.left}</button>
        <button class="sh-btn sh-r" type="button" id="sh-next" aria-label="Next topic">${I.right}</button>
      </div>
      <div class="ruler" id="ruler">${SHELF.map(([cat, ts], ci) => `<button type="button" data-ci="${ci}" style="flex:${Math.max(ts.length, 7)}">${cat} <small>${ts.length}</small></button>`).join('')}<i class="ruler-dot" id="ruler-dot"></i></div>
      <p class="shelf-live" id="shelf-live" aria-live="polite"></p>
    </section>

    <section class="unmask" id="safe">
      <div class="um-copy">
        <span class="kick" data-scr>Jobs &amp; internships</span>
        <h2>Some listings are <mark class="hl hl-sun">too good</mark> to be true.</h2>
        <p class="sub">Plenty of apps post whatever they are sent. Shipyard checks every internship and job first. If a listing looks like it could be a scam, it does not go live: a moderator reviews it, and it reaches you only once a person has verified it. <b>Drag the lens</b> to see the kind of thing the check catches.</p>
        <ul class="um-list">
          <li><b>₹</b>Every listing shows its pay, or says it is unpaid.</li>
          <li><b>0</b>You never pay to apply. Ever.</li>
          <li><b>✓</b>Possible scams are held for a moderator, never shown to you first.</li>
          <li><b>!</b>Spot something off? A few reports hide a listing until it is reviewed.</li>
        </ul>
        <button class="btn um-all" id="um-all" type="button" aria-pressed="false">Show every warning sign</button>
      </div>
      <div class="um-stage" id="um" role="img" aria-label="Example scam listing. Warning signs: ${FLAGS.map((f) => f[0]).join('; ')}.">
        <span class="um-stamp" aria-hidden="true">EXAMPLE · NOT A REAL LISTING</span>
        <div class="um-card um-fake">
          ${LISTING(false)}
        </div>
        <div class="um-card um-xray" id="um-x" aria-hidden="true">
          ${LISTING(true)}
        </div>
        <div class="um-lens" id="um-l" aria-hidden="true"></div>
        <span class="um-hint" aria-hidden="true">drag the lens ✦</span>
      </div>
      <div class="boat-at" data-boat="safe" aria-hidden="true"></div>
    </section>

    <section class="closet" id="look" style="--b1:${CLOSET[0][2]};--b2:${CLOSET[0][3]};--fg:${CLOSET[0][4]}">
      <div class="cl-name" id="cl-name" aria-hidden="true">${CLOSET[0][1]}</div>
      <div class="cl-top">
        <span class="kick kick-ink" data-scr>Customize</span>
        <h2>Make your profile<br/>look like <mark class="hl hl-white">you.</mark></h2>
      </div>
      <div class="cl-hud">
        <span class="hex">✦</span>
        <div><small>Avatar decoration</small><b id="cl-title">${CLOSET[0][1]}</b></div>
        <span class="rank">ORIGINAL ART</span>
      </div>
      <div class="cl-stage">
        <button class="cl-btn" id="cl-prev" type="button" aria-label="Previous item">${I.left}</button>
        <div class="cl-av" id="cl-av"><div class="you">YOU</div><img id="cl-img" src="stk/${CLOSET[0][0]}.webp" alt="${CLOSET[0][1]} avatar decoration" width="420" height="420" /></div>
        <button class="cl-btn" id="cl-next" type="button" aria-label="Next item">${I.right}</button>
      </div>
      <div class="cl-bar"><i id="cl-prog"></i></div>
      <div class="cl-row" id="cl-row" role="listbox" aria-label="Decorations">
        ${CLOSET.map(([k, n, b1, b2, fg], i) => `<button type="button" role="option" aria-selected="${i === 0}" data-i="${i}" data-k="${k}" data-n="${n}" data-b1="${b1}" data-b2="${b2}" data-fg="${fg}"><img src="stk/${k}.webp" alt="${n}" width="420" height="420" loading="lazy" /></button>`).join('')}
      </div>
      <p class="cl-foot"><kbd>←</kbd><kbd>→</kbd> to browse · cosmetic only, they never change what you can learn or apply for</p>
    </section>

    <section class="finale" id="get">
      <video class="fin-bg" id="fin-v" muted loop playsinline preload="none" poster="media/meadow.webp" aria-hidden="true"><source src="media/meadow.mp4" type="video/mp4" /></video>
      <canvas id="burst" aria-hidden="true"></canvas>
      <div class="fin-in">
        <span class="kick" data-scr>Ready?</span>
        <h2>Nobody ships alone.</h2>
        <p class="sub">Install in about a minute. Free, no card, no catch.</p>
        <div class="cta"><a class="btn btn-pop btn-xl" id="fin-dl" href="downloads/${B64.file}" download>${I.down}Download for Android</a><a class="btn btn-white btn-lg" href="${APP}" rel="noopener">Use on the web ${I.ext}</a></div>
        ${trust}
      </div>
      <div class="boat-at" data-boat="fin" aria-hidden="true"></div>
    </section>
    <canvas class="boat3d" id="boat3d" aria-hidden="true"></canvas>
` + foot(`\n  <script type="module" src="home.js?v=${V}"></script>`);

// ------------------------------------------------------------------ DOWNLOAD
const shaBlock = (b) => `<div class="sha"><small>APK SHA-256</small><div class="sha-row"><code>${b.sha || 'Published with each release'}</code>${b.sha ? `<button class="copy" type="button" data-copy="${b.sha}">Copy</button>` : ''}</div></div>`;
const PERMS = [
  ['Camera', 'Video calls with your Pod, and taking a profile photo if you choose to'],
  ['Microphone', 'Voice and video calls, including mock interviews'],
  ['Notifications', 'Messages from your Pod, call invites, Study Buddy requests and reminders. You can turn them off'],
  ['Bluetooth', 'Using a Bluetooth headset during a call'],
  ['Audio settings', 'Switching call audio between speaker and earpiece'],
  ['Run in background', 'Keeping a call connected when the screen turns off'],
  ['Display over other apps', 'The in-call window from the calling library'],
  ['Internet and network state', 'Signing in, loading content, and noticing when you are offline'],
  ['Vibration and wake lock', 'Notification buzz, and keeping the phone awake during a call'],
];
const phone = (inner) => `<div class="mphone" aria-hidden="true"><div class="mph-in">${inner}</div></div>`;
const download = head('Download Shipyard for Android', 'Download the free Shipyard Android app (APK): pick the 64-bit or 32-bit build, follow the three install steps and check the file is genuine.', 'download') + `
    <section class="ptop dl-top">
      <div class="sky sky-soft" aria-hidden="true"><div class="cloud c1"></div><div class="cloud c3"></div><div class="cloud c5"></div></div>
      <div class="ptop-in dl-grid">
        <div>
          <span class="badge"><i></i>Download · v${VERSION}</span>
          <h1 class="h-page">Shipyard for <mark class="hl hl-lime">Android.</mark></h1>
          <p class="sub">Free, and no account needed to install. Download the file, open it, allow your browser to install apps once, done. About a minute.</p>
          <div class="cta"><a class="btn btn-pop btn-lg" id="dl-main" href="downloads/${B64.file}" download>${I.down}Download for Android</a><a class="btn btn-white btn-lg" href="#install">How to install</a></div>
          <p class="sub"><b>New in v${VERSION}:</b> ${WHATS_NEW} Already have Shipyard? Download and install this over it; your account and progress stay.</p>
          <p class="trust" id="dl-meta" data-32="v${VERSION} · 32-bit · ${B32.mb} MB · Android ${ANDROID_MIN}+ · Released ${RELEASED}">v${VERSION} · 64-bit · ${B64.mb} MB · Android ${ANDROID_MIN}+ · Released ${RELEASED}</p>
        </div>
        <div class="appc">
          ${st('debug_duck', 'appc-stk')}
          <div class="app-top"><img src="img/icon.svg" alt="Shipyard app icon" width="72" height="72" /><div><b>Shipyard</b><small>Jobless together. Hired together.</small></div></div>
          <div class="facts"><div><b>Free</b><small>no card</small></div><div><b>${B64.mb} MB</b><small>64-bit</small></div><div><b>${ANDROID_MIN}+</b><small>Android</small></div></div>
          <ul class="ticks"><li>${I.tick}SHA-256 checksum for both builds</li><li>${I.tick}Every permission explained</li><li>${I.tick}Same account as the web app</li></ul>
          <p class="alt">No Android phone? <a href="${APP}" rel="noopener">Use Shipyard in your browser ${I.ext}</a></p>
        </div>
      </div>
    </section>

    <section class="blk" id="builds">
      <span class="kick" data-scr>Choose your build</span>
      <h2>Two builds. Same app.</h2>
      <p class="sub">Pick the one that matches your phone's processor. Not sure? Go 64-bit, it fits almost every phone from the last several years.</p>
      <div class="builds">
        <div class="build rec c-lime" id="b64"><span class="tag">⭐ Recommended</span><h3>64-bit</h3><p>For almost every Android phone made in the last several years.</p><a class="btn btn-pop" href="downloads/${B64.file}" download>${I.down}Download 64-bit · ${B64.mb} MB</a>${shaBlock(B64)}</div>
        <div class="build c-sky" id="b32"><span class="tag">Older phones</span><h3>32-bit</h3><p>For older or budget phones. Use this if the 64-bit file says it will not install.</p><a class="btn btn-white" href="downloads/${B32.file}" download>${I.down}Download 32-bit · ${B32.mb} MB</a>${shaBlock(B32)}</div>
      </div>
    </section>

    <section class="blk" id="install">
      <span class="kick" data-scr>Install</span>
      <h2>Three taps. <mark class="hl hl-pink">One minute.</mark></h2>
      <p class="sub">The wording changes a little between phone brands, but the steps are always the same.</p>
      <ol class="isteps">
        <li class="istep c-sun"><span class="n">1</span>${phone('<div class="dlg"><b>Download file?</b><p>This type of file can harm your device.</p><div class="dlg-b"><span>Cancel</span><span class="on">Download anyway</span></div></div>')}<h3>Download the file</h3><p>Tap <b>Download for Android</b>. Browsers warn about <i>every</i> app from outside Google Play, so tap <b>Download anyway</b>.</p></li>
        <li class="istep c-pink"><span class="n">2</span>${phone('<div class="set"><small>Install unknown apps</small><b>Chrome</b><div class="tg"><span>Allow from this source</span><i class="sw"></i></div></div>')}<h3>Allow your browser</h3><p>Open the file. Android asks if your browser may install apps: tap <b>Settings</b>, switch on <b>Allow from this source</b>, go back.</p></li>
        <li class="istep c-lime"><span class="n">3</span>${phone('<div class="dlg ins"><img src="img/icon.svg" alt="" width="44" height="44"/><b>Shipyard</b><p>Do you want to install this app?</p><div class="dlg-b"><span>Cancel</span><span class="on">Install</span></div></div>')}<h3>Install and open</h3><p>Tap <b>Install</b>, then <b>Open</b>. Sign in with Google or email and join your first Pod. You can switch the permission off again after.</p></li>
      </ol>
      <p class="alt">Stuck? <a href="help.html#install">Install troubleshooting ${I.arrow}</a> or <a href="support.html">ask Ducky, our help bot ${I.arrow}</a></p>
    </section>

    <section class="blk" id="safety">
      <span class="kick" data-scr>Safety</span>
      <h2>Is it safe to install?</h2>
      <p class="sub">Everything you can check before you tap Install.</p>
      <div class="two">
        <div class="qcards">
          <div class="qcard c-sun"><h3>Why isn't it on Google Play?</h3><p>Shipyard is not on Google Play yet, so you install it straight from this site. That is why Android asks you to allow your browser to install apps.</p></div>
          <div class="qcard c-mint"><h3>How do I know the file is ours?</h3><p>Compare the SHA-256 checksum of the file you downloaded with the one shown for your build. A free checksum app can compute it. If they match, it is exactly the file we published.</p></div>
          <div class="qcard c-pink"><h3>What happens to my data?</h3><p>Your account and progress are stored so the app works across devices. We do not sell personal data. <a href="${APP}/privacy" rel="noopener">Read the Privacy Policy ${I.ext}</a></p></div>
        </div>
        <div class="specs">
          <table class="spec">
            <tr><th>Released</th><td>${RELEASED} · v${VERSION}</td></tr>
            <tr><th>64-bit SHA-256</th><td><code>${B64.sha}</code></td></tr>
            <tr><th>32-bit SHA-256</th><td><code>${B32.sha}</code></td></tr>
            <tr><th>Signing certificate SHA-256</th><td><code>${CERT_SHA256}</code></td></tr>
            <tr><th>Previous certificate (Android 8 and older)</th><td><code>${PREV_CERT_SHA256}</code></td></tr>
          </table>
          <h3 class="perm-h">Permissions the app asks for</h3>
          <table class="spec perms">
            ${PERMS.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('\n            ')}
          </table>
        </div>
      </div>
    </section>

    <section class="blk two" id="requirements">
      <div class="req c-violet"><span class="kick kick-light">Requirements</span><h2>What you need.</h2>
        <table class="spec spec-light">
          <tr><th>Android</th><td>${ANDROID_MIN} or newer</td></tr>
          <tr><th>Free space</th><td>About 150 MB while installing</td></tr>
          <tr><th>Internet</th><td>Needed for sign-in, Pods, calls and Clips</td></tr>
          <tr><th>Account</th><td>Free, created in the app (Google or email)</td></tr>
        </table></div>
      <div class="req c-cream"><span class="kick">After installing</span><h2>Good to know.</h2>
        <ul class="notes">
          <li>Most updates arrive inside the app on their own. When a bigger version comes out, the app shows a banner with a link here; install it over the old one and you stay signed in.</li>
          <li>Your account and progress live in the cloud: reinstalling or changing phones does not lose them.</li>
          <li>Questions? <a href="support.html">Ask Ducky</a> or email <a href="mailto:${SUPPORT}">${SUPPORT}</a>.</li>
        </ul></div>
    </section>
` + foot();

// ------------------------------------------------------------------ HELP
const GROUP_STK = { start: ['frog_prince', 'lime'], install: ['phones', 'sky'], account: ['chrome_heart', 'pink'], features: ['game_controller', 'violet'], safety: ['perched_crane', 'mint'], trouble: ['debug_duck', 'sun'], contact: ['latte_cat', 'orange'] };
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary><span>${q}</span><i aria-hidden="true"></i></summary><div class="ans">${a}</div></details>`;
const help = head('Help centre | Shipyard', 'Detailed answers about installing Shipyard, signing in, Pods, Study Buddy, Skill Checks, Rep, scam-risk checks, safety and troubleshooting.', 'help') + `
    <section class="ptop help-top">
      <div class="sky sky-soft" aria-hidden="true"><div class="cloud c2"></div><div class="cloud c4"></div></div>
      <div class="ptop-in">
        <span class="badge"><i></i>Help centre · ${GROUPS.reduce((n, g) => n + g[3].length, 0)} answers</span>
        <h1 class="h-page">How can we <mark class="hl hl-sun">help?</mark></h1>
        <p class="sub">Real, detailed answers about installing, signing in and every part of Shipyard. Search, pick a topic, or <a href="support.html">ask Ducky</a>.</p>
        <label class="search">${I.search}<span class="sr">Search help</span><input id="q" type="search" placeholder="Try: install, Study Buddy, password, Rep…" autocomplete="off" enterkeyhint="search" /></label>
        <p class="search-hint">Press <kbd>Enter</kbd> to ask Ducky, our help bot</p>
      </div>
    </section>
    <section class="help-grid">
      <aside class="help-side" aria-label="Help topics">
        <button class="cat on" type="button" data-cat="all">✦ All topics</button>
        ${GROUPS.map(([id, t, , items]) => `<button class="cat" type="button" data-cat="${id}"><img src="stk/${GROUP_STK[id][0]}.webp" alt="" width="420" height="420" />${t}<small>${items.length}</small></button>`).join('\n        ')}
        <a class="side-bot" href="support.html">${st('debug_duck')}<b>Can't find it?</b><span>Ask Ducky, our help bot ${I.arrow}</span></a>
      </aside>
      <div class="help-main">
        ${GROUPS.map(([id, t, dsc, items]) => `<div class="group c-${GROUP_STK[id][1]}" id="${id}"><div class="g-head">${st(GROUP_STK[id][0])}<div><h2>${t}</h2><p>${dsc}</p></div></div>${items.map(([q, a]) => qa(id, q, a)).join('')}</div>`).join('\n        ')}
        <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, <a href="support.html">ask Ducky</a>, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
      </div>
    </section>
` + foot();

// ------------------------------------------------------------------ SUPPORT
const SUGGEST = ['How do I install the APK?', 'Google sign-in keeps failing', 'How does Study Buddy work?', 'Which build do I need, 64 or 32-bit?', 'How are Skill Checks graded?', 'A listing asked me for money'];
const support = head('Support | Shipyard', 'Get help with Shipyard: chat with Ducky, our help bot, or email the team. Install, sign-in, Pods, Study Buddy and more.', 'support') + `
    <section class="sup">
      <div class="sky sky-soft" aria-hidden="true"><div class="cloud c1"></div><div class="cloud c4"></div></div>
      <div class="sup-in">
        <div class="sup-l">
          <span class="badge"><i></i>Support · real humans read every email</span>
          <h1 class="h-page">Ask <mark class="hl hl-sun">Ducky.</mark></h1>
          <p class="sub">Ducky is Shipyard's help bot. Ask anything about installing, signing in, Pods, Study Buddy, Skill Checks or staying safe. Rubber-duck debugging, but for your job hunt.</p>
          ${st('debug_duck', 'duck-big')}
          <div class="sup-cards">
            <a class="scard c-pink" href="mailto:${SUPPORT}">${I.mail}<b>Email a human</b><span class="em">${SUPPORT.replace("@","<wbr>@")}</span></a>
            <a class="scard c-violet" href="https://discord.gg/9kWPUzM9VQ" target="_blank" rel="noopener">${I.chat}<b>Discord</b><span>Chat with members and the team</span></a>
            <a class="scard c-lime" href="help.html">${I.search}<b>Help centre</b><span>${GROUPS.reduce((n, g) => n + g[3].length, 0)} detailed answers</span></a>
            <a class="scard c-sun" href="mailto:${SUPPORT}?subject=Bug%20report&body=Phone%20model%3A%0AAndroid%20version%3A%0AApp%20version%3A%20${VERSION}%0AWhat%20I%20tapped%3A%0AWhat%20I%20expected%3A%0AWhat%20happened%3A">${I.bug}<b>Report a bug</b><span>Opens a ready-made email</span></a>
          </div>
        </div>
        <div class="chat" id="chat">
          <div class="chat-top"><img src="stk/debug_duck.webp" alt="" width="420" height="420" /><div><b>Ducky</b><small><i></i>Shipyard help bot · usually instant</small></div><button type="button" id="chat-reset" class="chat-reset">New chat</button></div>
          <div class="chat-log" id="chat-log" aria-live="polite">
            <div class="msg bot"><p>Quack! I'm Ducky 🦆 I know Shipyard inside out. What can I help you with?</p></div>
          </div>
          <div class="chips" id="chips">${SUGGEST.map((s) => `<button type="button">${s}</button>`).join('')}</div>
          <form class="chat-in" id="chat-form"><label class="sr" for="chat-q">Your question</label><input id="chat-q" maxlength="500" placeholder="Type your question…" autocomplete="off" /><button type="submit" aria-label="Send">${I.send}</button></form>
          <p class="chat-note">Ducky is an AI and can make mistakes. For account problems, <a href="mailto:${SUPPORT}">email a human</a>. Don't share passwords or codes here.</p>
        </div>
      </div>
    </section>
` + foot(`\n  <script src="support.js?v=${V}" defer></script>`);

// The help bot's knowledge: every Help answer as plain text, plus core facts. Read by api/chat.js.
const strip = (h) => h.replace(/<li>/g, '\n- ').replace(/<[^>]+>/g, '').replace(/&ldquo;|&rdquo;/g, '"').replace(/&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\n\s*\n/g, '\n').trim();
const KB = `FACTS
- Shipyard: free app for students and developers looking for internships and jobs. Tagline: Jobless together. Hired together.
- Android app v${VERSION}, needs Android ${ANDROID_MIN}+. Download page: ${SITE}/download.html. 64-bit build ${B64.mb} MB (recommended), 32-bit build ${B32.mb} MB for older phones. Released ${RELEASED}.
- Not on Google Play yet; installed as an APK from the website. Web app (same account, works on iPhone and computers): ${APP}
- Support email: ${SUPPORT}. Discord: https://discord.gg/9kWPUzM9VQ. Help centre: ${SITE}/help.html
- 49 skill topics: ${SHELF.flatMap(([, t]) => t).join(', ')}.
- Permissions: ${PERMS.map(([k, v]) => `${k} (${v})`).join('; ')}.

HELP CENTRE
${GROUPS.map(([, t, , items]) => `## ${t}\n` + items.map(([q, a]) => `Q: ${strip(q)}\nA: ${strip(a)}`).join('\n')).join('\n\n')}
`;
fs.mkdirSync(path.join(root, 'api'), { recursive: true });
fs.writeFileSync(path.join(root, 'api', '_kb.js'), `// Generated by scripts/build-website.mjs. Do not edit.\nexport const KB = ${JSON.stringify(KB)};\n`);

fs.writeFileSync(path.join(root, 'index.html'), home);
// The phone app reads this to tell members a newer version is out (src/components/UpdateBanner.tsx).
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version: VERSION, url: `${SITE}/download.html`, note: WHATS_NEW }) + '\n');
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
fs.writeFileSync(path.join(root, 'support.html'), support);
console.log('website built: index, download, help, support (+ api/_kb.js,', KB.length, 'chars)');
