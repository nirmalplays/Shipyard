// Generates the public website: website/index.html, download.html, help.html.
// Static output (styles.css + script.js are hand-written). Usage: node scripts/build-website.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, VERSION, SUPPORT, SOCIALS, GROUPS, QUICK } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const V = '20'; // cache-buster for styles.css / script.js

const sizeMB = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? Math.round(fs.statSync(p).size / 1e6) : null; };
const sha = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : ''; };
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };

const ICON = {
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
};

const NAV = [['Home', 'index.html', 'home'], ['Features', 'index.html#features', ''], ['Download', 'download.html', 'download'], ['Help', 'help.html', 'help']];

const head = (title, desc, page) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#050407" />
  <meta name="color-scheme" content="dark" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${APP}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" href="favicon.ico" />
  <link rel="icon" type="image/svg+xml" href="img/icon.svg" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css?v=${V}" />
</head>
<body data-page="${page}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <div class="nav-in">
      <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/icon.svg" alt="" width="40" height="40" /><span>Shipyard</span></a>
      <nav class="pills" aria-label="Main">
        ${NAV.map(([t, h, p]) => `<a href="${h}"${p === page ? ' aria-current="page"' : ''}>${t}</a>`).join('\n        ')}
      </nav>
      <div class="nav-r">
        <a class="btn btn-w btn-sm" href="download.html">Get the app</a>
        <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Open menu"><i></i></button>
      </div>
    </div>
  </header>
  <div class="mnav" id="mnav" aria-label="Menu">
    ${NAV.map(([t, h], i) => `<a href="${h}"><small>0${i + 1}</small>${t}</a>`).join('\n    ')}
    <a class="btn btn-w btn-lg" href="download.html">${ICON.down} Download for Android</a>
  </div>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div>
          <a class="brand" href="index.html"><img src="img/icon.svg" alt="" width="40" height="40" /><span>Shipyard</span></a>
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
          <a href="mailto:${SUPPORT}">Email us</a>
        </nav>
        <nav aria-label="Legal"><h4>Legal</h4>
          <a href="${APP}/terms" rel="noopener">Terms of Service</a>
          <a href="${APP}/privacy" rel="noopener">Privacy Policy</a>
          <a href="${APP}/guidelines" rel="noopener">Community Guidelines</a>
        </nav>
      </div>
      <div class="foot-bar"><span>&copy; <span id="yr">2026</span> Shipyard. All rights reserved.</span><span>Android app version ${VERSION}</span></div>
    </div>
  </footer>
  <script src="script.js?v=${V}" defer></script>
</body>
</html>
`;

// word-split heading (React Bits "Split Text", ported): each word slides up from a mask
let wi = 0;
const split = (s) => s.split(' ').map((w) => `<span class="w"><span style="--i:${wi++}">${w}</span></span>`).join(' ');
const phone = (img, alt, cls = '', eager = false) => `<div class="phone ${cls}"><div class="scr"><img class="on" src="media/${img}.jpg" alt="${alt}" width="720" height="1560" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" /></div></div>`;

// ------------------------------------------------------------------ HOME
const FEATS = [
  { k: 'pods', name: 'Pods', word: 'Pods', h: 'A crew that notices when you go quiet.', p: 'A Pod is a small crew of people at your level chasing the same kind of role. You are matched on goals, level, stack, city and graduation year. Every Pod has a group chat, voice and video calls, and room for mock interviews.', tags: ['Matched on goals, level, stack, city, grad year', 'Group chat', 'Voice and video calls', 'Mock interviews'], out: 'You stop job hunting alone.' },
  { k: 'learn', name: 'Learn', word: 'Learn', h: 'Learn what actually gets asked.', p: '49 skill topics, from the basics to the things interviewers dig into. Short lessons you can finish on a commute, with progress saved to your account so you can pick up on any device.', tags: ['49 skill topics', 'Short lessons', 'Progress saved'], out: 'You always know the next thing to learn.' },
  { k: 'skillcheck', name: 'Skill Checks', word: 'Prove it', h: 'Twenty questions. Forty minutes.', p: 'Each Skill Check mixes multiple choice, written answers and coding questions. Written and coding answers are graded by AI against a model answer, so you see exactly where you lost marks.', tags: ['20 questions', '40 minutes', 'Multiple choice, written, coding', 'AI-graded against a model answer'], out: 'A result you can point to, not just a line on a CV.' },
  { k: 'internships', name: 'Jobs & internships', word: 'Apply', h: 'Listings with the red flags marked.', p: 'Internship and job listings carry a scam-risk score, so suspicious ones are obvious before you spend an evening on an application.', tags: ['Internships', 'Jobs', 'Scam-risk scores'], out: 'Less wasted time, fewer fake offers.' },
  { k: 'clips', name: 'Clips & stories', word: 'Clips', h: 'Swipe through people on the same road.', p: 'Clips is a swipe feed of short videos from other members: study tips, project demos and interview stories. Stories disappear after 24 hours, so there is always something new and nothing to catch up on.', tags: ['Swipe feed', 'Short videos', '24-hour stories'], out: 'Motivation made by people like you.' },
  { k: 'studybuddy', name: 'Study Buddy', word: 'Buddy', h: 'One partner, one topic, one hour.', p: 'Study Buddy pairs you with one other member for focused one-to-one sessions. It is accountability for the days when a whole Pod is too much.', tags: ['1:1 sessions', 'Accountability'], out: 'Someone is expecting you, so you show up.' },
  { k: 'leaderboard', name: 'Rep & rewards', word: 'Rep', h: 'Showing up every day feels like something.', p: 'Earn Rep by taking part, keep your streak alive, collect badges and climb the leaderboard. Spend on cosmetics from the shop, with original art drops.', tags: ['Rep', 'Streaks', 'Badges', 'Leaderboard', 'Cosmetics shop'], out: 'Progress you can see.' },
];
const SCREENS = [['home', 'Home'], ['pods', 'Pods'], ['learn', 'Learn'], ['skillcheck', 'Skill Check'], ['internships', 'Internships'], ['career', 'Career'], ['clips', 'Clips'], ['explore', 'Explore'], ['studybuddy', 'Study Buddy'], ['leaderboard', 'Leaderboard'], ['customize', 'Customize'], ['play', 'Play']];
const ART = [['c_hills', 'Hills', 'Card'], ['d_crane', 'Crane', 'Drop'], ['c_jade', 'Jade', 'Card'], ['d_kitty', 'Kitty', 'Drop'], ['c_nebula', 'Nebula', 'Card'], ['d_oni', 'Oni', 'Drop'], ['c_matsuri', 'Matsuri', 'Card'], ['d_sheep', 'Sheep', 'Drop'], ['c_idol', 'Idol', 'Card'], ['d_idol', 'Stage', 'Drop']];
const artFig = (hidden) => ART.map(([f, n, t]) => `<figure class="tilt"${hidden ? ' aria-hidden="true"' : ''}><div class="tilt-in"><img src="art/${f}.jpg" alt="${hidden ? '' : n + ' cosmetic artwork'}" loading="lazy" decoding="async" width="520" height="650" /><figcaption>${n}<span>${t}</span></figcaption></div></figure>`).join('');
const STEPS = [
  ['Join a Pod', 'Answer a few questions about your goals, level, stack, city and graduation year. Shipyard matches you with a crew and you say hello in the group chat.'],
  ['Learn one topic', 'Pick one of the 49 skill topics and finish a short lesson. Your progress is saved, so tomorrow starts where today stopped.'],
  ['Take a Skill Check', 'Twenty questions in forty minutes. Read the model answers for anything you missed, and you know exactly what to fix next.'],
  ['Apply, together', 'Browse listings with scam-risk scores, apply to the real ones, and practise the interview with your Pod on a call.'],
];
const WORDS = 'Job hunting is lonely. You apply, you wait, you hear nothing, and you do it again on your own. Shipyard turns it into a daily habit you share with people at your level, and a place you are actually glad to open.';
const VIOLET = new Set(['daily', 'habit', 'share', 'glad']);

wi = 0;
const home = head('Shipyard: jobless together, hired together', 'Shipyard is a free Android app where developers and students who are still job hunting learn, prove their skills and get hired together.', 'home') + `
    <section class="hero" id="top">
      <div class="bgv" aria-hidden="true" style="background-image:url(media/bg-a.jpg)"><video id="heroVid" muted loop playsinline preload="none" poster="media/bg-a.jpg" data-src="media/bg-a.mp4"></video></div>
      <div class="wrap">
        <div class="hero-grid">
          <div>
            <span class="eyebrow rv"><i>&#9650;</i>Free Android app &middot; version ${VERSION}</span>
            <h1 class="split" aria-label="Jobless together. Hired together.">${split('Jobless together.')}<br /><span class="soft">${split('Hired together.')}</span></h1>
            <p class="rot rv" style="--d:500ms"><span>The daily hangout for</span> <span class="rot-box" id="rot" aria-live="off"><span class="on">students</span><span>developers</span><span>internship hunters</span><span>first-job seekers</span><span>job switchers</span></span></p>
            <p class="lede rv" style="--d:600ms">Shipyard puts you in a small crew of people chasing the same kind of job, then gives you the lessons, Skill Checks and honest listings to actually get there.</p>
            <div class="cta rv" style="--d:700ms">
              <span class="mag"><a class="btn btn-w btn-lg" href="download.html">${ICON.down} Download for Android</a></span>
              <a class="btn btn-d btn-lg" href="${APP}" rel="noopener">Use on the web</a>
            </div>
          </div>
          <div class="hero-side rv" style="--d:400ms">
            <div class="hero-cards">
              <div class="mini"><b>49</b><p>skill topics to learn from, with progress that follows you.</p><small>Learn</small></div>
              <div class="mini">
                <a href="#features"><span><strong>Skill Checks</strong><em>20 questions &middot; 40 minutes</em></span><span>&rarr;</span></a>
                <a href="#features"><span><strong>Pods</strong><em>Matched crews, calls, mock interviews</em></span><span>&rarr;</span></a>
              </div>
            </div>
            ${phone('home', 'Shipyard home screen', 'hero-phone', true)}
          </div>
        </div>
        <div class="stats rv">
          <div><b data-count="49">49</b><span>skill topics</span></div>
          <div><b data-count="20">20</b><span>questions per Skill Check</span></div>
          <div><b data-count="40">40</b><span>minutes to prove it</span></div>
          <div><b><span data-count="24">24</span>h</b><span>stories, then they are gone</span></div>
        </div>
      </div>
    </section>

    <section class="sec" id="idea">
      <div class="wrap idea">
        <div>
          <p class="chap"><b>01</b> The idea</p>
          <p class="say" id="say">${WORDS.split(' ').map((w) => `<span class="sw${VIOLET.has(w.replace(/[.,]/g, '')) ? ' v' : ''}">${w}</span>`).join(' ')}</p>
          <div class="chips rv"><span>Free to use</span><span>Built for students</span><span>Built for developers</span><span>Android and web</span><span>Google or email sign-in</span></div>
        </div>
        <div class="crane-box rv" id="crane" aria-hidden="true">
          <img class="bgp" src="media/bg-b.jpg" alt="" loading="lazy" />
          <svg class="crane" viewBox="0 0 400 560" preserveAspectRatio="xMidYMax meet">
            <defs><pattern id="lat" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0L14 14M14 0L0 14" stroke="#cbbcff" stroke-width="1.2"/></pattern></defs>
            <g fill="none" stroke="#e9e3ff" stroke-width="2">
              <rect x="292" y="92" width="22" height="430" fill="url(#lat)"/>
              <path d="M303 92L303 40"/>
              <rect x="40" y="92" width="320" height="16" fill="url(#lat)"/>
              <rect x="314" y="108" width="34" height="26" fill="#2a1f4d"/>
              <path d="M303 40L60 92M303 40L360 92"/>
              <rect x="282" y="104" width="42" height="36" rx="4" fill="#120e1c"/>
              <path d="M270 522h70"/>
            </g>
            <g class="load" id="load">
              <rect x="110" y="106" width="22" height="8" rx="2" fill="#e9e3ff"/>
              <line id="cable" x1="121" y1="114" x2="121" y2="200" stroke="#e9e3ff" stroke-width="2"/>
              <g id="hook" transform="translate(0 86)">
                <path d="M121 114v10a6 6 0 1 1-6 6" fill="none" stroke="#e9e3ff" stroke-width="3" stroke-linecap="round"/>
                <path d="M121 136L76 176M121 136L166 176" stroke="#e9e3ff" stroke-width="1.5"/>
                <image href="img/icon.svg" x="71" y="176" width="100" height="100"/>
              </g>
            </g>
            <rect x="0" y="522" width="400" height="38" fill="#0d0b12"/>
            <path d="M0 522h400" stroke="#3a3247" stroke-width="2"/>
          </svg>
          <div class="crane-cap"><span>Loading</span><b id="crane-pct">0%</b></div>
        </div>
      </div>
    </section>

    <section class="sec" id="who">
      <div class="wrap">
        <div class="head-row"><div><p class="chap"><b>02</b> Who it is for</p><h2 class="h2 rv">Two kinds of people.<br /><span class="dim">One shared problem.</span></h2></div><p class="lede rv">Whether you are still in college or already writing code for a living, finding the next role is easier when you are not doing it alone.</p></div>
        <div class="who">
          <article class="spot rv">
            <div>
              <div class="big">Students</div>
              <h3>Still in college, still figuring it out.</h3>
              <p>Find internships, learn what interviews ask, and meet people at your level before graduation arrives.</p>
              <ul class="ticks"><li>Pods matched on your graduation year and city</li><li>Internship listings with scam-risk scores</li><li>Short lessons across 49 skill topics</li></ul>
              <a class="btn btn-w" href="download.html">Get the app</a>
            </div>
            ${phone('internships', 'Internships screen')}
          </article>
          <article class="spot rv" style="--d:120ms">
            <div>
              <div class="big">Developers</div>
              <h3>Switching jobs, or breaking in.</h3>
              <p>Prove your stack with Skill Checks, practise with mock interviews, and keep a streak going while you search.</p>
              <ul class="ticks"><li>Skill Checks with written and coding questions</li><li>Mock interviews over voice and video</li><li>Rep, streaks and a leaderboard</li></ul>
              <a class="btn btn-d" href="help.html">How it works</a>
            </div>
            ${phone('skillcheck', 'Skill Check screen')}
          </article>
        </div>
      </div>
    </section>

    <section class="sec" id="features">
      <div class="wrap">
        <div class="head-row"><div><p class="chap"><b>03</b> Inside the app</p><h2 class="h2 rv">Everything you need,<br /><span class="dim">in one app.</span></h2></div><p class="lede rv">Real screens from the Android app. Pick a feature, or let it play.</p></div>
        <div class="feat rv" id="feat">
          <div class="fl" role="tablist" aria-label="Features">
            ${FEATS.map((f, i) => `<button type="button" role="tab" aria-selected="${i ? 'false' : 'true'}" class="${i ? '' : 'on'}" data-i="${i}"><i>0${i + 1}</i>${f.name}<span class="pg"></span></button>`).join('\n            ')}
          </div>
          <div class="stage">
            <div class="word" id="fword" aria-hidden="true">${FEATS[0].word}</div>
            <div class="phone" id="fphone"><div class="scr">${FEATS.map((f, i) => `<img${i ? '' : ' class="on"'} src="media/${f.k}.jpg" alt="${f.name} screen in the Shipyard app" width="720" height="1560" loading="lazy" decoding="async" />`).join('')}</div></div>
          </div>
          <div class="fd"><div class="fd-in" id="fd" aria-live="polite"></div></div>
        </div>
        <script type="application/json" id="feat-data">${JSON.stringify(FEATS.map(({ name, h, p, tags, out, word }) => ({ name, h, p, tags, out, word })))}</script>
      </div>
    </section>

    <section class="tunnel" id="screens" aria-label="Every screen">
      <div class="tun-pin">
        <div class="tun-head"><p class="chap"><b>04</b> Every screen</p></div>
        <div class="tun-title" id="tun-title"><div><h2>Walk through the app.</h2><p>Twelve real screens. Keep scrolling.</p></div></div>
        <div class="tun-world" id="tun">
          ${SCREENS.map(([f, n]) => `<figure class="tun-card"><div class="phone"><div class="scr"><img class="on" data-src="media/${f}.jpg" alt="${n} screen" width="720" height="1560" decoding="async" /></div></div><figcaption>${n}</figcaption></figure>`).join('\n          ')}
        </div>
        <div class="tun-bar"><i id="tun-bar"></i></div>
      </div>
    </section>

    <section class="sec" id="day">
      <div class="wrap">
        <div class="head-row"><div><p class="chap"><b>05</b> The daily loop</p><h2 class="h2 rv">Four steps.<br /><span class="dim">A few minutes each.</span></h2></div><p class="lede rv">Repeat them every day and the difference between waiting and moving starts to show.</p></div>
        <div class="day">
          <ol class="steps" id="steps">
            ${STEPS.map(([t, p], i) => `<li${i ? '' : ' class="on"'}><span class="num">0${i + 1}</span><div><h3>${t}</h3><p>${p}</p></div></li>`).join('\n            ')}
          </ol>
          <div class="loopcard" aria-hidden="true">
            <img src="media/bg-b.jpg" alt="" loading="lazy" />
            <div class="top"><span>The Shipyard loop</span><span id="loop-n">01 / 04</span></div>
            <div class="ring" id="ring">
              <svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="90" fill="none" stroke="#3a3247" stroke-width="1.5"/><circle id="ring-arc" cx="100" cy="100" r="90" fill="none" stroke="#c3b4ff" stroke-width="2" stroke-linecap="round" stroke-dasharray="565.5" stroke-dashoffset="424" transform="rotate(-90 100 100)" style="transition:stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)"/>
                <circle class="dot" cx="100" cy="10" r="6" fill="#fff"/><circle class="dot" cx="190" cy="100" r="5" fill="#120e1c" stroke="#fff" stroke-width="1.5"/><circle class="dot" cx="100" cy="190" r="5" fill="#120e1c" stroke="#fff" stroke-width="1.5"/><circle class="dot" cx="10" cy="100" r="5" fill="#120e1c" stroke="#fff" stroke-width="1.5"/></svg>
              <span class="lab on" style="left:50%;top:-6%">01 Pod</span><span class="lab" style="left:108%;top:50%">02 Learn</span><span class="lab" style="left:50%;top:106%">03 Check</span><span class="lab" style="left:-8%;top:50%">04 Apply</span>
              <div class="mid" id="ring-mid">Join a Pod</div>
            </div>
            <p class="bot">After 04, you loop back to 01.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="sec" id="film">
      <div class="wrap">
        <div class="head-row"><div><p class="chap"><b>06</b> The film</p><h2 class="h2 rv">See it in motion.</h2></div><p class="lede rv">A short look at Shipyard, start to finish.</p></div>
        <div class="film rv" id="filmbox"><video preload="none" playsinline poster="img/launch-poster.jpg" src="img/launch.mp4"></video><button class="play" type="button" id="playfilm" aria-label="Play the Shipyard film"><span><i></i>Play the film</span></button></div>
      </div>
    </section>

    <section class="sec" id="shop">
      <div class="wrap"><div class="head-row"><div><p class="chap"><b>07</b> The shop</p><h2 class="h2 rv">Earn it. <span class="dim">Wear it.</span></h2></div><p class="lede rv">Original cosmetics, drawn for Shipyard, with new drops landing regularly. Spend Rep on them to make your profile yours.</p></div></div>
      <div class="rail" id="rail"><div class="rail-track">${artFig(false)}${artFig(true)}</div></div>
    </section>

    <section class="sec" id="community">
      <div class="wrap">
        <div class="head-row"><div><p class="chap"><b>08</b> Community</p><h2 class="h2 rv">Come say hello.</h2></div><p class="lede rv">News, drops and the people building Shipyard. Pick your platform.</p></div>
        <nav class="flow" aria-label="Social links">
          ${SOCIALS.map((s) => `<a href="${s.url}" target="_blank" rel="noopener"><b>${s.name}</b><small>${s.handle}</small><span class="band" aria-hidden="true"><div>${`<span>${s.name}</span><span>${s.handle}</span>`.repeat(4)}</div></span></a>`).join('\n          ')}
        </nav>
      </div>
    </section>

    <section class="final">
      <div class="bgv" aria-hidden="true" style="background-image:url(media/bg-b.jpg)"><video id="finVid" muted loop playsinline preload="none" poster="media/bg-b.jpg" data-src="media/bg-b.mp4"></video></div>
      <div class="wrap">
        <h2 class="rv">Hired together.</h2>
        <p class="rv">Free on Android. Takes about a minute to install.</p>
        <div class="cta rv"><span class="mag"><a class="btn btn-w btn-lg" href="download.html">${ICON.down} Download for Android</a></span><a class="btn btn-d btn-lg" href="${APP}" rel="noopener">Use on the web</a></div>
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ DOWNLOAD
const GAL = [['shot', 'home', 'Home', 'Your day at a glance'], ['film', 'launch-poster', 'The Shipyard film'], ['shot', 'pods', 'Pods', 'Your matched crew'], ['shot', 'learn', 'Learn', '49 skill topics'], ['shot', 'skillcheck', 'Skill Checks', '20 questions in 40 minutes'], ['shot', 'internships', 'Internships', 'Scam-risk scored listings'], ['shot', 'clips', 'Clips', 'Short videos, swipe feed'], ['shot', 'leaderboard', 'Leaderboard', 'Rep, streaks and badges']];
const shaBlock = (b) => `<div class="sha"><div class="lbl"><span>SHA-256</span>${b.sha ? `<button class="copy" type="button" data-copy="${b.sha}">Copy</button>` : ''}</div><code class="dec" data-text="${b.sha || 'Published with each release'}">${b.sha || 'Published with each release'}</code></div>`;
const download = head('Download Shipyard for Android', 'Download the free Shipyard Android app (APK). 64-bit and 32-bit builds, SHA-256 checksums, install steps and requirements.', 'download') + `
    <section class="phero">
      <canvas class="silk" id="silk" aria-hidden="true"></canvas>
      <div class="wrap">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span aria-hidden="true">/</span><span>Download</span></nav>
        <div class="app-title rv"><img src="img/icon.svg" alt="Shipyard app icon" width="112" height="112" /><h1>Shipyard</h1></div>
        <p class="app-sub rv">Jobless together, hired together. The free app where developers and students who are still looking learn, prove their skills and get hired with a crew.</p>
        <div class="taglist rv"><span>Free</span><span>Android ${'8.0+'}</span><span>Careers</span><span>Learning</span><span>Community</span><span>Version ${VERSION}</span></div>
      </div>
    </section>
    <div class="wrap">
      <nav class="tabs" id="tabs" aria-label="Sections"><a href="#overview" class="on">Overview</a><a href="#builds">Builds</a><a href="#install">Install</a><a href="#specs">Requirements</a><a href="#verify">Verify</a></nav>
      <div class="store">
        <div class="store-main">
          <section id="overview">
            <div class="gal" id="gal">
              <div class="gal-main">
                ${GAL.map((g, i) => g[0] === 'film'
                  ? `<div class="gal-slide${i ? '' : ' on'}"><video controls preload="none" playsinline poster="img/${g[1]}.jpg" src="img/launch.mp4"></video></div>`
                  : `<div class="gal-slide shot${i ? '' : ' on'}">${phone(g[1], g[2] + ' screen')}<p class="cap">${g[2]}<small>${g[3]}</small></p></div>`).join('\n                ')}
                <button class="gal-arrow p" type="button" aria-label="Previous">${ICON.left}</button><button class="gal-arrow n" type="button" aria-label="Next">${ICON.right}</button>
              </div>
              <div class="gal-thumbs" role="tablist" aria-label="Gallery">${GAL.map((g, i) => `<button type="button" class="${i ? '' : 'on'}" aria-label="Show ${g[2]}"><img src="${g[0] === 'film' ? 'img/' : 'media/'}${g[1]}.jpg" alt="" loading="lazy" /></button>`).join('')}</div>
            </div>
            <div class="about" style="margin-top:clamp(32px,3vw,48px)">
              <h2>About Shipyard</h2>
              <p>Job hunting is lonely. Shipyard puts you in a <b>Pod</b>, a small crew matched on goals, level, stack, city and graduation year, with a group chat, voice and video calls and mock interviews.</p>
              <p>Around it are the tools to get hired: lessons across 49 skill topics, timed Skill Checks graded against model answers, internship and job listings with scam-risk scores, a Clips feed of short videos, and Rep, streaks and badges that make showing up every day feel like progress.</p>
              <div class="hl">
                <div><b>Pods</b><p>Matched crews with chat, calls and mock interviews.</p></div>
                <div><b>Skill Checks</b><p>20 questions in 40 minutes: multiple choice, written and coding.</p></div>
                <div><b>Honest listings</b><p>Internships and jobs, each with a scam-risk score.</p></div>
                <div><b>Secure account</b><p>Google or email sign-in, with optional two-factor authentication.</p></div>
              </div>
            </div>
          </section>

          <section id="builds">
            <h2>Choose your build</h2>
            <div class="builds">
              <article class="build rec" id="b64">
                <div class="top"><h3>64-bit</h3><span class="badge" data-badge="64">Recommended</span></div>
                <p>For almost every Android phone made in the last several years. If you are not sure, pick this one.</p>
                <dl><dt>File</dt><dd>${B64.file}</dd><dt>Size</dt><dd>${B64.mb} MB</dd><dt>Version</dt><dd>${VERSION}</dd></dl>
                <a class="btn btn-w" href="downloads/${B64.file}" download>${ICON.down} Download 64-bit &middot; ${B64.mb} MB</a>
                ${shaBlock(B64)}
              </article>
              <article class="build" id="b32">
                <div class="top"><h3>32-bit</h3><span class="badge g" data-badge="32">Older phones</span></div>
                <p>For older or budget phones that only run 32-bit apps. If the 64-bit file will not install, use this one.</p>
                <dl><dt>File</dt><dd>${B32.file}</dd><dt>Size</dt><dd>${B32.mb} MB</dd><dt>Version</dt><dd>${VERSION}</dd></dl>
                <a class="btn btn-d" href="downloads/${B32.file}" download>${ICON.down} Download 32-bit &middot; ${B32.mb} MB</a>
                ${shaBlock(B32)}
              </article>
            </div>
            <p class="note" id="arch-note">Not sure which you need? Your phone&rsquo;s Settings &rarr; About phone lists the processor, and the <a href="help.html#install">install guide</a> explains how to tell.</p>
          </section>

          <section id="install">
            <h2>Install in three steps</h2>
            <ol class="install">
              <li><span class="k">1</span><h3>Download the file</h3><p>Tap a download button on this page. Your browser may warn that this type of file can harm your device. That warning appears for every app installed outside Google Play. Choose <b>Download anyway</b> or <b>Keep</b>.</p></li>
              <li><span class="k">2</span><h3>Allow the install</h3><p>Open the file from the notification or your <b>Downloads</b> folder. Android asks whether your browser may install apps: tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.</p></li>
              <li><span class="k">3</span><h3>Install and open</h3><p>Tap <b>Install</b>, then <b>Open</b>. Sign in with Google or email and join your first Pod. You can switch the permission off again afterwards.</p></li>
            </ol>
            <p class="note">Something went wrong? See <a href="help.html#install">install troubleshooting in the Help centre</a>.</p>
          </section>

          <section id="specs">
            <h2>Requirements</h2>
            <div class="spec">
              <div><h3>Phone</h3><dl>
                <div><dt>Operating system</dt><dd>Android 8.0 or newer</dd></div>
                <div><dt>Processor</dt><dd>64-bit, or 32-bit with the 32-bit build</dd></div>
                <div><dt>Free storage</dt><dd>About ${B64.mb * 2} MB while installing</dd></div>
                <div><dt>Permissions</dt><dd>Notifications; camera and mic for calls</dd></div>
              </dl></div>
              <div><h3>Account</h3><dl>
                <div><dt>Connection</dt><dd>Internet for Pods, Clips and sign-in</dd></div>
                <div><dt>Sign-in</dt><dd>Google or email</dd></div>
                <div><dt>Security</dt><dd>Optional 2FA (authenticator app)</dd></div>
                <div><dt>Other devices</dt><dd>Same account on the <a class="lnk" href="${APP}" rel="noopener">web app</a></dd></div>
              </dl></div>
            </div>
          </section>

          <section id="verify">
            <h2>Verify your download</h2>
            <div class="about"><p>Every build is listed with its SHA-256 checksum above. A free checksum app on your phone can calculate the hash of the file you downloaded. If the two strings match exactly, the file is the one we published and it arrived intact. If they differ, delete it and download again from this page.</p>
            <p>Shipyard updates its content inside the app when new versions are ready, so most people only download the file once. Your account, progress and Pod live in the cloud, so reinstalling or changing phones does not lose anything.</p></div>
          </section>
        </div>

        <aside class="buy" aria-label="Get Shipyard">
          <div class="buy-logo"><img src="img/icon.svg" alt="" width="120" height="120" /></div>
          <div class="price"><b>Free</b><span>No purchase, no subscription</span></div>
          <a class="btn btn-w btn-lg" id="dl-main" href="downloads/${B64.file}" download>${ICON.down} Download for Android</a>
          <a class="btn btn-d" id="dl-alt" href="downloads/${B32.file}" download>32-bit build &middot; ${B32.mb} MB</a>
          <p class="meta" id="dl-meta">Version ${VERSION} &middot; 64-bit &middot; ${B64.mb} MB &middot; APK</p>
          <dl>
            <div><dt>Developer</dt><dd>Shipyard</dd></div>
            <div><dt>Version</dt><dd>${VERSION}</dd></div>
            <div><dt>Platform</dt><dd>Android 8.0+ &middot; Web</dd></div>
            <div><dt>Size</dt><dd>${B64.mb} MB (64-bit) &middot; ${B32.mb} MB (32-bit)</dd></div>
            <div><dt>Install type</dt><dd>Direct APK</dd></div>
            <div><dt>Price</dt><dd>Free</dd></div>
          </dl>
          <div class="row"><a href="${APP}" rel="noopener">Use on web</a><a href="help.html#install">Install help</a></div>
        </aside>
      </div>
    </div>
` + foot;

// ------------------------------------------------------------------ HELP
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}</summary><div class="ans">${a}</div></details>`;
const help = head('Help centre | Shipyard', 'Install guide, account help and detailed answers about Pods, Skill Checks, listings, safety and troubleshooting for the Shipyard app.', 'help') + `
    <section class="phero help-hero">
      <canvas class="silk" id="silk" aria-hidden="true"></canvas>
      <div class="wrap">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span aria-hidden="true">/</span><span>Help</span></nav>
        <h1 class="rv">Help centre</h1>
        <p class="lede rv">Plain, detailed answers about installing, signing in and using every part of Shipyard. Search, or pick a topic.</p>
        <label class="search rv">${ICON.search}<span class="sr">Search help</span><input id="q" type="search" placeholder="Search, for example install, Skill Check, password" autocomplete="off" /></label>
        <div class="cats rv" role="group" aria-label="Topics"><button class="on" type="button" data-cat="all">All topics</button>${GROUPS.map(([id, t]) => `<button type="button" data-cat="${id}">${t}</button>`).join('')}</div>
      </div>
    </section>
    <div class="wrap" style="padding-top:clamp(28px,3vw,44px)">
      <div class="quick">${QUICK.map(([id, t, d], i) => `<a href="#${id}" data-go="${id}"><div class="spot"><span class="k">0${i + 1}</span><b>${t}</b><p>${d}</p></div></a>`).join('')}</div>
      <div class="help-grid">
        <nav class="toc" id="toc" aria-label="Topics">${GROUPS.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>
        <div>
          ${GROUPS.map(([id, t, d, items]) => `<section class="faq-group" id="${id}"><h2>${t}</h2><p>${d}</p>${items.map(([q, a]) => qa(id, q, a)).join('')}</section>`).join('\n          ')}
          <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
          <div class="contact">
            <div class="spot"><h2>Still stuck?</h2><p>Email us with your phone model, Android version, app version (${VERSION}) and a screenshot. We read every message.</p><a class="btn btn-w" href="mailto:${SUPPORT}">Email ${SUPPORT}</a></div>
            <div class="spot"><h2>Ask the community</h2><p>Other members and the team hang out on Discord.</p><a class="btn btn-d" href="https://discord.gg/hCWFPThfC" target="_blank" rel="noopener">Join the Discord</a></div>
          </div>
        </div>
      </div>
    </div>
` + foot;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built:', 'index.html, download.html, help.html', `(64-bit ${B64.mb} MB, 32-bit ${B32.mb} MB, sha ${B64.sha ? 'ok' : 'missing'})`);
