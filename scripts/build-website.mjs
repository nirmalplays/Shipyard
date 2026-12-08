// Generates the public website: website/index.html, download.html, help.html.
// Layout and type system follow the Veil / Hozeh template: Satoshi + Instrument Serif italic accents + Geist Mono labels,
// full-bleed violet film sections, numbered loop on a light section, split films, marquee, tabbed "what's inside", big footer.
// Usage: node scripts/build-website.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, VERSION, SUPPORT, SOCIALS, GROUPS, QUICK } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const V = '42'; // cache-buster for styles.css / script.js
const ANDROID_MIN = '7.0'; // React Native minSdk 24

const sizeMB = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? Math.round(fs.statSync(p).size / 1e6) : null; };
const sha = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : ''; };
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };

const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  down: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 2),
  chev: svg('<path d="M9 6l6 6-6 6"/>', 2),
  arrow: svg('<path d="M7 17L17 7M9 7h8v8"/>', 2),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 2),
  menu: svg('<path d="M4 8h16M4 16h16"/>', 2),
  free: svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.5-1 1.3-2.5 1.5-2.5.6-2.5 1.5 1 1.5 2.5 1.5 2.5-.5 2.5-1.5"/>'),
  shield: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  check: svg('<path d="M4 6h16M4 12h10M4 18h7"/><path d="M15 17l2 2 4-4"/>'),
  brush: svg('<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 20h4"/>'),
};
const phone = (img, alt, lazy = true) => `<div class="phone"><img src="media/${img}.jpg" alt="${alt}" width="720" height="1560"${lazy ? ' loading="lazy"' : ''} decoding="async" /></div>`;
const em = (s) => `<em>${s}</em>`; // Instrument Serif italic accent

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
  <meta name="theme-color" content="#060608" />
  <meta name="color-scheme" content="dark" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${APP}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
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
        <a class="btn btn-line btn-sm" href="download.html">Download for Android</a>
        <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Open menu">${I.menu}</button>
      </div>
    </div>
  </header>
  <div class="mnav" id="mnav" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="menu-x" id="menu-x" type="button">Close</button>
    ${NAV.map(([t, h], i) => `<a href="${h}"><small>0${i + 1}</small>${t}</a>`).join('\n    ')}
    <a class="btn btn-white" href="download.html">${I.down}Download for Android</a>
  </div>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="foot-glow" aria-hidden="true"></div>
    <div class="foot-top">
      <p class="foot-h">Jobless together.<br />Hired ${em('together.')}</p>
      <div class="foot-cols">
        <nav aria-label="Navigate"><span class="mono">Navigate</span><a href="index.html">Home</a><a href="index.html#inside">Features</a><a href="download.html">Download</a><a href="help.html">Help centre</a><a href="${APP}" rel="noopener">Web app</a></nav>
        <nav aria-label="Support"><span class="mono">Support</span><a href="help.html#install">Install guide</a><a href="help.html#account">Sign-in help</a><a href="help.html#contact">Contact</a><a href="${APP}/terms" rel="noopener">Terms</a><a href="${APP}/privacy" rel="noopener">Privacy</a></nav>
        <nav aria-label="Social"><span class="mono">Social</span><div class="soc">${SOCIALS.map(socIcon).join('')}</div><a href="mailto:${SUPPORT}" class="mail">${SUPPORT}</a></nav>
      </div>
    </div>
    <div class="foot-word" aria-hidden="true">SHIPYARD</div>
    <div class="foot-bar mono"><span>© <span id="yr">2026</span> Shipyard. All rights reserved.</span><span>Android app · v${VERSION}</span><span>Nobody ships alone.</span></div>
  </footer>
  <script src="script.js?v=${V}" defer></script>
</body>
</html>
`;

// ------------------------------------------------------------------ HOME
const LOOP = [
  { w: 'Join', t: 'Join a Pod', p: 'You are matched into a small crew on your goals, level, stack, city and graduation year. Group chat, voice and video calls from day one.', m: 'In the app: Pods · Study Buddy' },
  { w: 'Learn', t: 'Learn what gets asked', p: 'Forty-nine skill topics, from the basics to what interviewers dig into, plus live classes from mentors and Learning Pods.', m: 'In the app: 49 skill topics · live classes' },
  { w: 'Prove', t: 'Take a Skill Check', p: 'Twenty questions in forty minutes: multiple choice, written answers and coding tasks, graded by AI against a model answer.', m: 'In the app: 20 questions · 40 minutes' },
  { w: 'Practise', t: 'Run mock interviews', p: 'Call your Pod and take turns as interviewer, or book a free one-to-one mock interview with another member.', m: 'In the app: voice and video calls' },
  { w: 'Apply', t: 'Apply with fewer red flags', p: 'Internships and jobs with the stipend shown up front. You never pay to apply, and every listing carries a scam-risk score.', m: 'In the app: Internships · Jobs · tracker' },
  { w: 'Repeat', t: 'Show up every day', p: 'Five-minute coding games, a streak, Rep and badges keep the habit going until the offer lands.', m: 'In the app: daily games · streaks · Rep' },
];
const INSIDE = [
  { id: 'pods', scene: 'pods', word: 'Crew', tab: 'Pods', img: 'pods', h: 'A crew at your level.', p: 'Matched on goals, level, stack, city and graduation year. Chat, call and run mock interviews together.', cards: [['Matching', 'Goals · level · stack', 'Five profile fields decide who you are matched with.'], ['Talk', 'Chat · voice · video', 'Group chat plus calls you can start from the Pod.'], ['One to one', 'Study Buddy', 'Pair with a single partner on days a Pod is too much.']] },
  { id: 'learn', scene: 'learn', word: 'Learn', tab: 'Learn', img: 'learn', h: 'Learn what gets asked.', p: 'Short lessons across forty-nine topics, with live classes and progress saved to your account.', cards: [['Topics', '49 skill topics', 'From the basics to what interviewers dig into.'], ['Live', 'Classes', 'Join live sessions from mentors and Learning Pods.'], ['Progress', 'Saved to account', 'Carry on from any phone or the web app.']] },
  { id: 'skill', scene: 'skill', word: 'Prove', tab: 'Skill Check', img: 'skillcheck', h: 'Prove it in forty minutes.', p: 'Twenty questions mixing multiple choice, written answers and coding tasks.', cards: [['Format', '20 questions · 40 min', 'One topic per check, timed.'], ['Grading', 'AI vs model answer', 'Written and coding answers are marked point by point.'], ['Result', 'Where you lost marks', 'A low score tells you what to study next.']] },
  { id: 'jobs', scene: 'jobs', word: 'Apply', tab: 'Jobs', img: 'internships', h: 'Honest listings.', p: 'Internships and jobs from companies, startups and clubs: remote, hybrid and on-site.', cards: [['Pay', 'Stipend up front', 'You see the money before you apply.'], ['Cost', 'Never pay to apply', 'Real employers do not charge for interviews.'], ['Safety', 'Scam-risk score', 'Each listing is flagged for warning signs.']] },
  { id: 'career', scene: 'career', word: 'Track', tab: 'Career', img: 'career', h: 'Run your search like a project.', p: 'Resume builder, application tracker, resume reviews and free mock interviews with members.', cards: [['Resume', 'Builder + reviews', 'Ask a mentor or peer to review it.'], ['Tracker', 'Every application', 'Applications and interviews in one place.'], ['Mocks', 'Free one-to-one', 'Book a mock interview with a member.']] },
  { id: 'play', scene: 'play', word: 'Play', tab: 'Play', img: 'play', h: 'Five minutes a day.', p: 'Daily coding games keep you sharp, and your streak keeps you coming back.', cards: [['Games', 'Guess · Output · Spot the Bug', 'Guess the tech word, predict output, find the bug.'], ['Habit', 'Streaks', 'Count the days in a row you showed up.'], ['Rank', 'Leaderboard', 'Climb it with your Pod.']] },
];
const DIFF = [
  [I.free, 'Free to use', 'Learning, practice and applying are never behind a paywall. Cosmetics are optional.'],
  [I.coin, 'Stipend up front', 'Internship pay is shown on the listing, before you spend time applying.'],
  [I.shield, 'Scam-risk score', 'Listings are flagged for warning signs, like asking you for money.'],
  [I.check, 'Graded, not guessed', 'Skill Check answers are marked against a model answer, so you see where you lost marks.'],
  [I.brush, 'Original art', 'Card frames, nameplates and decorations drawn for Shipyard, earned with Rep.'],
];
const MARQ = ['Pods', '49 skill topics', 'Skill Checks', 'Mock interviews', 'Internships', 'Scam-risk score', 'Study Buddy', 'Clips', 'Daily games'];
const MARQ2 = ['Resume builder', 'Application tracker', 'Live classes', 'Voice and video calls', 'Stories', 'Streaks', 'Rep and badges', 'Leaderboard'];
const row = (a) => a.map((t) => `<span>${t}</span><i aria-hidden="true">•</i>`).join('');
const STATEMENT = 'Job hunting is lonely. You study alone, apply alone and get ghosted alone. Shipyard puts you in a small crew at your level, so you learn, practise and apply together, every day, until somebody says yes.';

const ring = () => {
  const n = LOOP.length, R = 150, cx = 200, cy = 200;
  const pts = LOOP.map((s, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), lx: cx + (R + 34) * Math.cos(a), ly: cy + (R + 34) * Math.sin(a), s, i }; });
  return `<svg class="ring" viewBox="0 0 400 400" aria-hidden="true">
            <circle cx="200" cy="200" r="${R}" class="ring-base" />
            <circle cx="200" cy="200" r="${R}" class="ring-arc" id="ring-arc" pathLength="100" transform="rotate(-90 200 200)" />
            ${pts.map((p) => `<g class="node" data-i="${p.i}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" /><text x="${p.lx.toFixed(1)}" y="${(p.ly + 3).toFixed(1)}" text-anchor="${Math.abs(p.lx - cx) < 8 ? 'middle' : p.lx > cx ? 'start' : 'end'}">0${p.i + 1} ${p.s.w.toUpperCase()}</text></g>`).join('\n            ')}
          </svg>`;
};

const home = head('Shipyard: jobless together, hired together', 'Shipyard is a free Android app where developers and students who are still job hunting learn, prove their skills and get hired together.', 'home') + `
    <section class="hero">
      <video class="film-bg" autoplay muted loop playsinline preload="auto" poster="media/bg-a.jpg"><source src="media/bg-a.mp4" type="video/mp4" /></video>
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="hero-in">
        <div class="hero-l">
          <span class="mono kick"><i class="dot"></i>Free Android app · v${VERSION}</span>
          <h1><span class="ln"><span>Jobless together.</span></span><span class="ln"><span>Hired ${em('together.')}</span></span></h1>
          <p class="lead">The daily hangout for developers and students who are still looking. Join a small crew at your level, learn what interviews ask, prove it, and apply to honest listings.</p>
          <div class="cta"><a class="btn btn-line" id="dl-main" href="download.html">${I.down}Download for Android</a><a class="btn btn-ghost" href="${APP}" rel="noopener">Use on the web</a></div>
        </div>
        <aside class="hero-r" aria-label="Shipyard at a glance">
          <div class="stat"><b data-count="49">49</b><p>skill topics, from the basics to what interviewers dig into</p><span class="mono">Learn · live classes · Learning Pods</span></div>
          <div class="stat"><b><span data-count="20">20</span><small>questions</small></b><p>in forty minutes, graded against a model answer</p></div>
          <div class="stat list"><span class="mono">Start now</span>
            <a href="download.html"><span><b>Download the app</b><small>Android ${ANDROID_MIN}+ · ${B64.mb} MB · free</small></span>${I.chev}</a>
            <a href="help.html#install"><span><b>Install guide</b><small>One minute, three steps</small></span>${I.chev}</a>
          </div>
        </aside>
      </div>
      <span class="mono scroll" aria-hidden="true">Scroll<i></i></span>
    </section>

    <section class="statement-s">
      <span class="mono label">01 · The problem</span>
      <p class="statement" id="statement">${STATEMENT.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</p>
    </section>

    <section class="try" id="film">
      <div class="try-l">
        <span class="mono label">02 · See it move</span>
        <h2>A day in the app,<br />${em('in under a minute.')}</h2>
        <p>The Shipyard launch film. Pods, lessons, Skill Checks, listings and the daily games, exactly as they look on your phone.</p>
      </div>
      <div class="try-card">
        <div class="tc-top mono"><span>The film</span><span>Shipyard · launch</span></div>
        <div class="tc-video"><video controls preload="none" playsinline poster="img/launch-poster.jpg"><source src="img/launch.mp4" type="video/mp4" /></video></div>
        <div class="tc-bot mono"><span>MP4 · plays here</span><span>No sign-up needed</span></div>
      </div>
    </section>

    <section class="loop" id="how">
      <div class="loop-in">
        <div class="words" id="words" aria-hidden="true">${LOOP.map((s, i) => `<span data-i="${i}">${s.w}</span>`).join(' ')}</div>
        <div class="loop-grid">
          <div>
            <span class="mono label dark">03 · How it works</span>
            <h2>Nobody ships alone.<br />${em('Here is the loop.')}</h2>
            <ol class="steps-l">
              ${LOOP.map((s, i) => `<li class="step" data-i="${i}"><span class="n">0${i + 1}</span><div><h3>${s.t}</h3><p>${s.p}</p><span class="mono">${s.m}</span></div></li>`).join('\n              ')}
            </ol>
          </div>
          <div class="loop-card-wrap">
            <div class="loop-card">
              <div class="lc-top mono"><span>The loop</span><span id="lc-n">01 / 06</span></div>
              ${ring()}
              <div class="lc-word" id="lc-word">Join</div>
              <div class="lc-bot mono" id="lc-next">Next: Learn</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="split">
      <article class="sp">
        <video class="film-bg" autoplay muted loop playsinline preload="metadata" poster="media/bg-b.jpg"><source src="media/bg-b.mp4" type="video/mp4" /></video>
        <div class="sp-in"><span class="mono">For students</span><h2>Learn</h2><p>Internships with the stipend up front, and the topics interviews ask, before you graduate.</p><a class="btn btn-white btn-sm" href="help.html#features">How Skill Checks work ${I.chev}</a></div>
      </article>
      <article class="sp sp-b">
        <video class="film-bg" autoplay muted loop playsinline preload="metadata" poster="media/bg-a.jpg"><source src="media/bg-a.mp4" type="video/mp4" /></video>
        <div class="sp-in"><span class="mono">For developers</span><h2>Ship</h2><p>Switching jobs or breaking in: prove your stack, practise mocks and keep a streak while you search.</p><a class="btn btn-white btn-sm" href="download.html">Get the app ${I.chev}</a></div>
      </article>
    </section>

    <section class="marq" aria-label="Features">
      <div class="mq"><div>${row(MARQ)}${row(MARQ)}</div></div>
      <div class="mq mq-r dim"><div>${row(MARQ2)}${row(MARQ2)}</div></div>
    </section>

    <section class="inside" id="inside">
      <span class="mono label">04 · What's inside</span>
      <h2>Pick a part. ${em('See what it does.')}</h2>
      <div class="seg" role="tablist" aria-label="App sections">${INSIDE.map((s, i) => `<button type="button" role="tab" data-t="${s.id}" aria-selected="${i === 0}"${i === 0 ? ' class="on"' : ''}>${s.tab}</button>`).join('')}</div>
      ${INSIDE.map((s, i) => `<div class="panel${i === 0 ? ' on' : ''}" data-p="${s.id}" role="tabpanel"${i === 0 ? '' : ' hidden'}>
        <div class="pc pc-main">
          <span class="mono">0${i + 1} · ${s.tab}</span>
          <h3>${s.h}</h3>
          <p class="pc-lead">${s.p}</p>
          <ul class="pc-list">${s.cards.map(([k, chip, t]) => `<li><span class="mono">${k}</span><div><b>${chip}</b><p>${t}</p></div></li>`).join('')}</ul>
        </div>
        <div class="pc scene"><img src="scenes/${s.scene}.jpg" alt="" loading="lazy" decoding="async" width="1280" height="720" /><div class="scene-in"><span class="mono">Shipyard · ${s.tab}</span><b>${s.word}</b></div></div>
      </div>`).join('\n      ')}
    </section>

    <section class="diff">
      <span class="mono label">05 · Different by design</span>
      <h2>Job hunting you don't have to ${em('do alone.')}</h2>
      <div class="diff-grid">${DIFF.map(([ic, t, p], i) => `<div class="dc reveal" style="--d:${i * 70}ms"><span class="ic">${ic}</span><b>0${i + 1}</b><h3>${t}</h3><p>${p}</p></div>`).join('')}</div>
    </section>

    <section class="built">
      <video class="film-bg" autoplay muted loop playsinline preload="metadata" poster="media/bg-b.jpg"><source src="media/bg-b.mp4" type="video/mp4" /></video>
      <div class="built-shade" aria-hidden="true"></div>
      <div class="built-in">
        <h2>Built for people<br />still looking.</h2>
        <p>Learn what gets asked.<br />Prove it.<br />Get hired together.</p>
        <div class="soc">${SOCIALS.map(socIcon).join('')}</div>
      </div>
    </section>

    <section class="final">
      <div class="final-glow" aria-hidden="true"></div>
      <h2>Ready to ship ${em('together?')}</h2>
      <p>Free on Android ${ANDROID_MIN} and newer. Takes about a minute to install, or open it in your browser.</p>
      <div class="cta"><a class="btn btn-white" href="download.html">${I.down}Download for Android</a><a class="btn btn-line" href="help.html">Read the help centre</a></div>
    </section>
` + foot;

// ------------------------------------------------------------------ DOWNLOAD
const GALLERY = [['pods', 'Pods', 'Crew', 'A small group at your level, with chat and calls.'], ['learn', 'Learn', 'Learn', '49 skill topics and live classes.'], ['skill', 'Skill Check', 'Prove', '20 questions in 40 minutes, graded.'], ['jobs', 'Internships & jobs', 'Apply', 'Stipend up front and a scam-risk score.']];
const shaBlock = (b) => `<div class="sha"><span class="mono">SHA-256</span><div class="sha-row"><code>${b.sha || 'Published with each release'}</code>${b.sha ? `<button class="copy" type="button" data-copy="${b.sha}">Copy</button>` : ''}</div></div>`;

const download = head('Download Shipyard for Android', 'Download the Shipyard Android app (APK): choose the 64-bit or 32-bit build, follow the install steps and verify the file.', 'download') + `
    <section class="ptop">
      <video class="film-bg" autoplay muted loop playsinline preload="auto" poster="media/bg-a.jpg"><source src="media/bg-a.mp4" type="video/mp4" /></video>
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="ptop-in dl-grid">
        <div>
          <span class="mono kick"><i class="dot"></i>Download · Android ${ANDROID_MIN}+</span>
          <h1>Shipyard<br />${em('for Android.')}</h1>
          <p class="lead">Free, and no account needed to install. Download the file, open it, allow your browser to install apps once, and you are in. About a minute, start to finish.</p>
          <div class="cta"><a class="btn btn-white" id="dl-main" href="downloads/${B64.file}" download>${I.down}Download for Android</a><a class="btn btn-line" href="help.html#install">Install guide</a></div>
          <p class="meta mono" id="dl-meta" data-32="v${VERSION} · 32-bit · ${B32.mb} MB · Android ${ANDROID_MIN}+">v${VERSION} · 64-bit · ${B64.mb} MB · Android ${ANDROID_MIN}+</p>
        </div>
        <div class="card appc">
          <div class="app-top"><img src="img/icon.svg" alt="Shipyard app icon" width="64" height="64" /><div><b>Shipyard</b><small class="mono">v${VERSION} · Android ${ANDROID_MIN}+</small></div></div>
          <div class="facts"><div><b>Free</b><small>No charge</small></div><div><b>${B64.mb} MB</b><small>64-bit build</small></div><div><b>APK</b><small>Direct install</small></div></div>
          <p class="alt">No Android phone? <a href="${APP}" rel="noopener">Use Shipyard in your browser ${I.arrow}</a></p>
        </div>
      </div>
    </section>

    <section class="blk">
      <span class="mono label">01 · Inside the app</span>
      <h2>What you are ${em('installing.')}</h2>
      <p class="sub">One app for the whole search, from your first lesson to the offer.</p>
      <div class="show">${GALLERY.map(([img, k, word, t]) => `<figure class="show-c scene"><img src="scenes/${img}.jpg" alt="" loading="lazy" decoding="async" width="1280" height="720" /><figcaption class="scene-in"><span class="mono">${k}</span><b>${word}</b><p>${t}</p></figcaption></figure>`).join('')}</div>
    </section>

    <section class="blk">
      <span class="mono label">02 · Choose your build</span>
      <h2>Two builds, ${em('one app.')}</h2>
      <p class="sub">Same app, same account. Pick the one that matches your phone's processor.</p>
      <div class="builds">
        <div class="card build rec" id="b64"><span class="tag mono">Recommended · most phones</span><h3>64-bit</h3><p>For almost every Android phone made in the last several years. If you are not sure, choose this one.</p><a class="btn btn-white" href="downloads/${B64.file}" download>${I.down}Download · ${B64.mb} MB</a>${shaBlock(B64)}</div>
        <div class="card build" id="b32"><span class="tag mono">Older phones</span><h3>32-bit</h3><p>For older or budget phones that only run 32-bit apps. If the 64-bit file will not install, use this one.</p><a class="btn btn-line" href="downloads/${B32.file}" download>${I.down}Download · ${B32.mb} MB</a>${shaBlock(B32)}</div>
      </div>
    </section>

    <section class="blk">
      <span class="mono label">03 · Install</span>
      <h2>Three steps, ${em('one minute.')}</h2>
      <p class="sub">Wording differs a little between phone brands, but the steps are the same.</p>
      <ol class="isteps">
        <li class="card"><span class="n">01</span><h3>Download the file</h3><p>Tap <b>Download for Android</b>. Your browser may warn that this type of file can harm your device; it says this for every app installed outside Google Play. Tap <b>Download anyway</b>.</p></li>
        <li class="card"><span class="n">02</span><h3>Allow your browser</h3><p>Open the downloaded file. Android asks whether your browser may install apps: tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.</p></li>
        <li class="card"><span class="n">03</span><h3>Install and open</h3><p>Tap <b>Install</b>, then <b>Open</b>. Sign in with Google or email and join your first Pod. You can switch the permission off again afterwards.</p></li>
      </ol>
      <p class="alt">Stuck? See <a href="help.html#install">install troubleshooting ${I.arrow}</a></p>
    </section>

    <section class="blk two">
      <div><span class="mono label">04 · Requirements</span><h2>What you ${em('need.')}</h2>
        <table class="spec">
          <tr><th>Android</th><td>${ANDROID_MIN} or newer</td></tr>
          <tr><th>Free space</th><td>About 150 MB while installing</td></tr>
          <tr><th>Internet</th><td>Needed for sign-in, Pods, calls and Clips</td></tr>
          <tr><th>Account</th><td>Free, created in the app (Google or email)</td></tr>
          <tr><th>Version</th><td>${VERSION}</td></tr>
        </table></div>
      <div><span class="mono label">05 · Verify</span><h2>Check the ${em('file.')}</h2>
        <ul class="notes">
          <li>Each build above lists its SHA-256 checksum. A free checksum app on your phone computes the same value for the downloaded file; if both match, the file is exactly the one we published.</li>
          <li>The app updates itself when new content is ready, so you normally download the file only once.</li>
          <li>Your account and progress live in the cloud: reinstalling or changing phones does not lose them.</li>
          <li>Questions? Email <a href="mailto:${SUPPORT}">${SUPPORT}</a>.</li>
        </ul></div>
    </section>
` + foot;

// ------------------------------------------------------------------ HELP
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}<i aria-hidden="true"></i></summary><div class="ans">${a}</div></details>`;
const help = head('Help centre | Shipyard', 'Install guide, account help and detailed answers about Pods, Skill Checks, listings, safety and troubleshooting for the Shipyard app.', 'help') + `
    <section class="ptop ptop-s">
      <div class="final-glow" aria-hidden="true"></div>
      <div class="ptop-in">
        <span class="mono kick"><i class="dot"></i>Help centre</span>
        <h1>How can we ${em('help?')}</h1>
        <p class="lead">Plain, detailed answers about installing, signing in and every part of Shipyard. Search, or pick a topic.</p>
        <label class="search">${I.search}<span class="sr">Search help</span><input id="q" type="search" placeholder="Search: install, Skill Check, password…" autocomplete="off" /></label>
        <div class="seg cats" role="group" aria-label="Topics"><button class="cat on" type="button" data-cat="all">All topics</button>${GROUPS.map(([id, t]) => `<button class="cat" type="button" data-cat="${id}">${t}</button>`).join('')}</div>
      </div>
    </section>
    <section class="blk">
      <div class="quick">${QUICK.map(([id, t, dsc], i) => `<a class="card" href="#${id}"><span class="mono">0${i + 1}</span><b>${t}</b><p>${dsc}</p>${I.arrow}</a>`).join('')}</div>
      <div class="help-grid">
        <nav class="toc" aria-label="Topics"><span class="mono">Topics</span>${GROUPS.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>
        <div>
          ${GROUPS.map(([id, t, dsc, items], gi) => `<div class="group" id="${id}"><span class="mono">0${gi + 1}</span><h2>${t}</h2><p>${dsc}</p>${items.map(([q, a]) => qa(id, q, a)).join('')}</div>`).join('\n          ')}
          <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
        </div>
      </div>
    </section>
    <section class="final">
      <div class="final-glow" aria-hidden="true"></div>
      <h2>Still ${em('stuck?')}</h2>
      <p>Email <a href="mailto:${SUPPORT}">${SUPPORT}</a>. We read every message.</p>
    </section>
` + foot;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built: index.html, download.html, help.html');

