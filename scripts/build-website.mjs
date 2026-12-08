// Generates the public website (website/*.html). Hozeh-style: violet cinematic backdrop, glass UI, numbered chapters.
// Usage: node scripts/build-website.mjs   (then deploy the website/ folder)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'website');
const APP = 'https://shipyard-orcin.vercel.app';
const VERSION = '1.0.0';
const SUPPORT = 'shipyardcustomersupport@gmail.com';

const SOCIALS = [
  { name: 'Instagram', handle: '@shipyard.app', url: 'https://www.instagram.com/shipyard.app' },
  { name: 'Threads', handle: '@shipyard.app', url: 'https://www.threads.com/@shipyard.app' },
  { name: 'X', handle: '@shipyardsocials', url: 'https://x.com/shipyardsocials' },
  { name: 'Reddit', handle: 'u/shipyardapp', url: 'https://www.reddit.com/u/shipyardapp/s/8tdVxkA3TY' },
  { name: 'Discord', handle: 'Join the server', url: 'https://discord.gg/hCWFPThfC' },
];

const sizeMB = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? Math.round(fs.statSync(p).size / 1e6) : null; };
const sha = (f) => { const p = path.join(root, 'downloads', f); return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : ''; };
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };

const NAV = [['Home', 'index.html', 'home'], ['Features', 'index.html#features', ''], ['Download', 'download.html', 'download'], ['Help', 'help.html', 'help'], ['Community', 'index.html#community', '']];

const head = (title, desc, page) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#09060F" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${APP}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" href="favicon.ico" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet" />
  <script>try{if(!sessionStorage.getItem("sy_pre")&&"${page}"==="home")document.documentElement.classList.add("pre")}catch(e){}</script>
  <link rel="stylesheet" href="styles.css" />
</head>
<body data-page="${page}">
  <div id="pre" aria-hidden="true"><div class="pre-box"><img src="img/mark.svg" alt="" width="64" height="64" /><b id="pre-n">000</b></div><button type="button" id="pre-skip">Skip</button></div>
  <div class="bgv" aria-hidden="true">
    <video id="bgA" class="on" muted loop playsinline preload="auto" poster="media/bg-a.jpg" data-src="media/bg-a.mp4"></video>
    <video id="bgB" muted loop playsinline preload="none" poster="media/bg-b.jpg" data-src="media/bg-b.mp4"></video>
  </div>
  <div class="shade" aria-hidden="true"></div>
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/mark.svg" alt="" width="30" height="30" /><span>Shipyard</span></a>
    <nav class="links" aria-label="Main">
      ${NAV.map(([t, h, p]) => `<a href="${h}"${p && p === page ? ' aria-current="page"' : ''}>${t}</a>`).join('\n      ')}
    </nav>
    <div style="display:flex;gap:10px;align-items:center">
      <a class="btn btn-dk btn-sm" href="download.html">Download app</a>
      <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="mnav">Menu</button>
    </div>
  </header>
  <div class="mnav" id="mnav" role="dialog" aria-label="Menu">
    <button class="x" id="menu-x" type="button">Close</button>
    ${NAV.map(([t, h], i) => `<a href="${h}"><small>0${i + 1}</small>${t}</a>`).join('\n    ')}
  </div>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand">
          <a class="brand" href="index.html"><img src="img/mark.svg" alt="" width="28" height="28" /><span>Shipyard</span></a>
          <p>Jobless together. Hired together. The daily hangout for developers and students who are still looking.</p>
          <div class="foot-soc">${SOCIALS.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.name}</a>`).join('')}</div>
        </div>
        <nav aria-label="Product"><h4>Product</h4>
          <a href="index.html#features">Features</a>
          <a href="download.html">Download for Android</a>
          <a href="${APP}" rel="noopener">Use on the web</a>
          <a href="index.html#film">Promo video</a>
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
      <div class="foot-bar"><small>© <span id="yr">2026</span> Shipyard. All rights reserved.</small><small>Android app version ${VERSION}</small></div>
    </div>
  </footer>
  <script src="script.js"></script>
</body>
</html>
`;

const words = (s) => s.split(' ').map((w, i) => `<span class="w"><em style="--i:${i}">${w}</em></span>`).join(' ');
const split = (s) => s.split(' ').map((w) => `<span>${w}</span>`).join(' ');

// ------------------------------------------------------------------ HOME
const CASES = [
  { id: 'pods', t: 'Find your <span class="serif">Pod.</span>', p: 'A Pod is a small crew of people at your level, chasing the same kind of role. You are matched on goals, level, stack, city and graduation year, so the people you hang out with are the people you should be.', tags: ['Matched on goals', 'Group chat', 'Voice and video calls', 'Mock interviews'], out: 'You stop job hunting alone, and someone notices when you go quiet.', img: 'pods' },
  { id: 'learn', t: 'Learn what <span class="serif">gets asked.</span>', p: 'Forty-nine skill topics, from the basics to the things interviewers actually dig into. Short lessons you can finish on a commute, with progress that is saved across devices.', tags: ['49 skill topics', 'Short lessons', 'Saved progress'], out: 'You always know the next thing worth learning.', img: 'learn' },
  { id: 'skillcheck', t: 'Prove it with a <span class="serif">Skill Check.</span>', p: 'Twenty questions in forty minutes: multiple choice, written answers and coding. Written and coding answers are graded by AI against a model answer, and you see where you lost marks.', tags: ['20 questions', '40 minutes', 'Multiple choice, written, coding', 'AI-graded with model answer'], out: 'A result you can point to, not a claim on a CV.', img: 'skillcheck' },
  { id: 'career', t: 'Apply with <span class="serif">fewer red flags.</span>', p: 'Internship and job listings carry a scam-risk score so suspicious ones are obvious before you spend an evening on an application.', tags: ['Internships', 'Jobs', 'Scam-risk scoring'], out: 'Less time wasted, fewer fake offers.', img: 'internships' },
  { id: 'clips', t: 'Watch <span class="serif">Clips.</span>', p: 'A swipe feed of short videos from other people on the same road: study tips, project demos, interview stories. Stories last 24 hours, so there is always something new and nothing to keep up with.', tags: ['Swipe feed', '24-hour stories'], out: 'Motivation that is made by people like you.', img: 'clips' },
  { id: 'customize', t: 'Make it <span class="serif">yours.</span>', p: 'Earn Rep, keep a streak, collect badges and spend on cosmetics from the shop. New drops land regularly, all original art.', tags: ['Rep and streaks', 'Badges', 'Cosmetics shop'], out: 'Showing up every day feels like something.', img: 'customize' },
];
const ART = [['c_hills', 'Hills'], ['d_crane', 'Crane'], ['c_jade', 'Jade'], ['d_kitty', 'Kitty'], ['c_nebula', 'Nebula'], ['d_oni', 'Oni'], ['c_matsuri', 'Matsuri'], ['d_sheep', 'Sheep'], ['c_idol', 'Idol'], ['d_idol', 'Stage']];
const artFig = ART.map(([f, n]) => `<figure><img src="art/${f}.jpg" alt="${n} cosmetic" loading="lazy" width="520" height="650" /><figcaption>${n}</figcaption></figure>`).join('');
const FLOW = ['Pods', 'Skill Checks', 'Mock interviews', 'Learn', 'Internships', 'Jobs', 'Clips', 'Stories', 'Leaderboard', 'Study buddy', 'Badges', 'Streaks'];
const flowSpans = FLOW.map((x) => `<span>${x} &nbsp;/</span>`).join('');

const home = head('Shipyard: jobless together, hired together', 'Shipyard is a free Android app where developers and students who are still job hunting learn, prove their skills and get hired together.', 'home') + `
    <section class="hero" id="top">
      <div class="wrap hero-in">
        <div>
          <span class="tag">Android app · v${VERSION} · free</span>
          <h1 aria-label="Jobless together. Hired together.">${words('Jobless together.')}<br />${words('Hired')} <span class="w"><em class="serif" style="--i:3">together.</em></span></h1>
          <p class="type" aria-live="off"><span>A hangout for</span> <b id="typed">students</b></p>
          <p class="lead">Shipyard puts you in a small crew of people chasing the same kind of job, then gives you the lessons, skill checks and honest listings to actually get there.</p>
          <div class="cta">
            <a class="btn btn-w btn-lg" href="download.html">Download for Android</a>
            <a class="btn btn-o btn-lg" href="#film">Watch the film</a>
          </div>
        </div>
        <aside class="hero-cards" aria-label="Highlights">
          <div class="glass stat"><b>49</b><p>skill topics to learn from, with progress that follows you.</p><span class="mono">Learn</span></div>
          <div class="glass now"><span class="mono">Inside the app</span>
            <a href="#features"><span><b>Skill Checks</b><small>20 questions · 40 minutes</small></span><span>→</span></a>
            <a href="#features"><span><b>Pods</b><small>Matched crews, calls, mock interviews</small></span><span>→</span></a>
          </div>
        </aside>
      </div>
      <a class="scroll" href="#why">Scroll</a>
    </section>

    <section class="section" id="why">
      <div class="wrap">
        <span class="chap">01 / The idea</span>
        <h2 class="big" id="sr">${split('Job hunting is lonely. Shipyard makes it a daily habit you do with other people, and a place you are glad to open.')}</h2>
        <ul class="pair reveal"><li>Free to use</li><li>Built for students</li><li>Built for developers</li><li>Android &amp; web</li></ul>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <span class="chap">02 / The problem</span>
        <p class="treadmill reveal">Apply. Wait. Hear nothing. Repeat.</p>
        <div class="loopline reveal"><span>Alone, the loop never ends.</span><span><s>Alone,</s> With a Pod, it has people in it.</span></div>
        <div class="real reveal">
          <div><small>Isolation</small>Nobody to compare notes with.</div>
          <div><small>Guesswork</small>No idea which skills matter.</div>
          <div><small>Proof</small>Claims on a CV, nothing to show.</div>
          <div><small>Risk</small>Fake listings waste your week.</div>
        </div>
      </div>
    </section>

    <section class="section" id="method">
      <div class="wrap step-wrap">
        <div class="reveal">
          <span class="chap">03 / The loop</span>
          <h2>One loop, <span class="serif">every day.</span></h2>
          <p class="sub">Four steps that repeat. Each one takes a few minutes, and together they are the difference between waiting and moving.</p>
        </div>
        <div class="glass stepper reveal" id="stepper">
          <div class="st-top"><span class="mono">The Shipyard loop</span><span class="mono" id="st-count">01 / 04</span></div>
          <div class="st-body">
            <div class="st-it on"><i>STEP 01</i><h3>Join a Pod</h3><p>Answer a few questions about your goals, level, stack, city and graduation year. Shipyard matches you with a crew.</p></div>
            <div class="st-it"><i>STEP 02</i><h3>Learn a topic</h3><p>Pick from 49 skill topics and finish a short lesson. Your progress is saved to your account.</p></div>
            <div class="st-it"><i>STEP 03</i><h3>Take a Skill Check</h3><p>Twenty questions, forty minutes. See your result and the model answers so you know exactly what to fix.</p></div>
            <div class="st-it"><i>STEP 04</i><h3>Apply, together</h3><p>Browse listings with scam-risk scores, apply, and practise interviews with your Pod on a call.</p></div>
          </div>
          <div>
            <div class="st-bar" role="tablist" aria-label="Steps"><button type="button" class="on" aria-label="Step 1"></button><button type="button" aria-label="Step 2"></button><button type="button" aria-label="Step 3"></button><button type="button" aria-label="Step 4"></button></div>
            <div class="st-nav"><button class="btn btn-o btn-sm" type="button" id="st-prev">Back</button><span class="mono">Auto-plays</span><button class="btn btn-w btn-sm" type="button" id="st-next">Next</button></div>
          </div>
        </div>
      </div>
    </section>

    <section class="split" id="who">
      <div class="half reveal"><div><span class="chap">04 / Who it is for</span><div class="giant">Students</div></div><div><h3>Still in college, still figuring it out.</h3><p>Find internships, learn what interviews ask, and meet people at your level before graduation arrives.</p><a class="btn btn-w" href="download.html">Get the app</a></div></div>
      <div class="half reveal" style="--d:120ms"><div><span class="chap">&nbsp;</span><div class="giant">Devs</div></div><div><h3>Switching jobs, or breaking in.</h3><p>Prove your stack with Skill Checks, practise with mock interviews, and keep a streak while you search.</p><a class="btn btn-o" href="help.html">How it works</a></div></div>
    </section>
    <div class="wrap"><div class="flow" aria-hidden="true"><div class="track">${flowSpans}${flowSpans}</div></div></div>

    <section class="section" id="features">
      <div class="wrap">
        <div class="work-head reveal"><div><span class="chap">05 / Inside the app</span><h2>Six things, <span class="serif">one app.</span></h2></div><p>Real screens from the Android app. Scroll to stack them.</p></div>
        ${CASES.map((c, i) => `<article class="case" style="--i:${i}">
          <div class="case-t"><div class="case-n"><span class="mono">0${i + 1} / 0${CASES.length}</span><span class="mono">${c.id}</span></div>
            <h3>${c.t}</h3><p>${c.p}</p><h4>What is in it</h4><ul>${c.tags.map((t) => `<li>${t}</li>`).join('')}</ul>
            <div class="out"><small>Outcome</small>${c.out}</div></div>
          <div class="case-v"><div class="dev"><img src="media/${c.img}.jpg" alt="${c.id} screen in the Shipyard app" loading="lazy" width="720" height="1560" /></div></div>
        </article>`).join('\n        ')}
      </div>
    </section>

    <section class="section film" id="film">
      <div class="wrap">
        <span class="chap">06 / The film</span>
        <h2 class="reveal" style="margin-bottom:clamp(30px,4vw,60px)">See it <span class="serif">in motion.</span></h2>
        <div class="video reveal"><video controls preload="none" playsinline poster="img/launch-poster.jpg"><source src="img/launch.mp4" type="video/mp4" /></video></div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <span class="chap">07 / The shop</span>
        <h2 class="reveal">Earn it. <span class="serif">Wear it.</span></h2>
        <p class="sub reveal">Original cosmetics, drawn for Shipyard. New drops land regularly.</p>
      </div>
      <div class="rail"><div class="art">${artFig}${artFig}</div></div>
    </section>

    <section class="section" id="community">
      <div class="wrap">
        <span class="chap">08 / Community</span>
        <h2 class="reveal" style="margin-bottom:clamp(30px,4vw,60px)">Say <span class="serif">hello.</span></h2>
        <nav class="fm" aria-label="Social links">${SOCIALS.map((s) => `<a href="${s.url}" target="_blank" rel="noopener" data-t="${s.name}"><b>${s.name}</b><small>${s.handle}</small></a>`).join('')}</nav>
      </div>
    </section>

    <section class="final">
      <div class="wrap">
        <h2 class="reveal">Hired <span class="serif">together.</span></h2>
        <p class="reveal">Free on Android. Takes about a minute to install.</p>
        <div class="cta center reveal"><a class="btn btn-w btn-lg" href="download.html">Download for Android</a><a class="btn btn-o btn-lg" href="${APP}" rel="noopener">Use on the web</a></div>
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ DOWNLOAD
const download = head('Download Shipyard for Android', 'Download the Shipyard Android app (APK), with install steps, file checksums and system requirements.', 'download') + `
    <section class="page-hero">
      <div class="wrap dl-hero">
        <div>
          <div class="crumbs"><a href="index.html">Home</a><span>/</span><span>Download</span></div>
          <h1>Get <span class="serif">Shipyard</span> for Android.</h1>
          <p class="lead">Free. No account needed to install. Download the file, open it, and follow the prompts. The steps below take about a minute.</p>
          <div class="cta"><a class="btn btn-w btn-lg" id="dl-main" href="downloads/${B64.file}" download>Download for Android</a><a class="btn btn-o btn-lg" href="help.html#install">Install guide</a></div>
          <p class="dl-meta mono" id="dl-meta">Version ${VERSION} · 64-bit · ${B64.mb} MB</p>
          <p class="alt-line">Prefer not to install? <a href="${APP}" rel="noopener">Use Shipyard in your browser</a>.</p>
        </div>
        <div class="glass app-card"><img src="img/icon.svg" alt="Shipyard app icon" width="88" height="88" /><b>Shipyard</b><small>Version ${VERSION} · Android 8.0+</small>
          <div class="app-stats"><div><b>Free</b><small>No charge</small></div><div><b>${B64.mb} MB</b><small>64-bit</small></div><div><b>APK</b><small>Direct install</small></div></div></div>
      </div>
    </section>

    <section class="section" style="padding-top:40px">
      <div class="wrap">
        <div class="head"><span class="chap">01 / Choose your build</span><h2>Two builds, <span class="serif">one app.</span></h2></div>
        <div class="builds">
          <div class="glass build rec" id="b64"><span class="mono">Recommended · most phones</span><h3>64-bit</h3><p>For almost every Android phone made in the last several years. If you are unsure, pick this one.</p><a class="btn btn-w" href="downloads/${B64.file}" download>Download · ${B64.mb} MB</a><details class="sha"><summary>SHA-256 checksum</summary><code>${B64.sha || 'Published with each release'}</code></details></div>
          <div class="glass build" id="b32"><span class="mono">Older phones</span><h3>32-bit</h3><p>For older or budget phones that only support 32-bit apps. If the 64-bit file will not install, try this one.</p><a class="btn btn-o" href="downloads/${B32.file}" download>Download · ${B32.mb} MB</a><details class="sha"><summary>SHA-256 checksum</summary><code>${B32.sha || 'Published with each release'}</code></details></div>
        </div>
        <p class="more">Not sure which you need? Your phone's Settings → About phone lists the processor, and our <a href="help.html#install">install guide</a> explains how to tell.</p>
      </div>
    </section>

    <section class="section" style="padding-top:40px">
      <div class="wrap">
        <div class="head"><span class="chap">02 / Install</span><h2>Three steps, <span class="serif">one minute.</span></h2></div>
        <ol class="steps">
          <li class="glass step"><span class="num">01</span><h3>Download the file</h3><p>Tap the download button above. Your browser may warn that this type of file can harm your device. That is a standard warning for any app installed outside Google Play. Choose <b>Download anyway</b> or <b>Keep</b>.</p></li>
          <li class="glass step"><span class="num">02</span><h3>Allow installs from your browser</h3><p>When you open the file, Android asks permission for your browser to install apps. Tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.</p></li>
          <li class="glass step"><span class="num">03</span><h3>Install and open</h3><p>Tap <b>Install</b>. When it finishes, tap <b>Open</b>, create an account or sign in, and join your first Pod. You can switch the permission off again afterwards.</p></li>
        </ol>
        <p class="more">Something went wrong? See <a href="help.html#install">Install troubleshooting in the Help centre</a>.</p>
      </div>
    </section>

    <section class="section" style="padding-top:40px">
      <div class="wrap two">
        <div><h2>Requirements</h2>
          <table class="spec"><tr><th>Android</th><td>8.0 or newer</td></tr><tr><th>Storage</th><td>About ${B64.mb * 2} MB free to install</td></tr><tr><th>Connection</th><td>Internet required for Pods, Clips and sign-in</td></tr><tr><th>Account</th><td>Free, created inside the app</td></tr><tr><th>Version</th><td>${VERSION}</td></tr></table></div>
        <div><h2>Good to know</h2>
          <ul class="notes"><li>Shipyard updates itself in the app when new versions are ready, so you only download the file once.</li><li>Verify your download by comparing its SHA-256 checksum with the one above.</li><li>Your account and progress live in the cloud, so reinstalling or changing phones will not lose them.</li><li>No Android phone? The <a class="u" href="${APP}" rel="noopener">web version</a> works in any browser.</li></ul></div>
      </div>
    </section>
` + foot;

// ------------------------------------------------------------------ HELP
const qa = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}</summary><div class="ans">${a}</div></details>`;
const GROUPS = [
  ['start', 'Getting started', 'What Shipyard is and how to begin.', [
    ['What is Shipyard?', '<p>Shipyard is a free app for developers and students who are looking for their first or next job. Instead of searching alone, you join a <b>Pod</b>, a small matched crew, and use shared tools: lessons, Skill Checks, job and internship listings, mock interviews and a feed of short Clips.</p><p>The idea is simple: people who job-hunt together stay consistent, learn faster and feel less alone.</p>'],
    ['Who is it for?', '<p>Two groups: <b>students</b> who want internships and a head start before graduating, and <b>developers</b> who are switching jobs or breaking into the industry. You choose your level, stack and goals when you set up your profile, and Shipyard uses that to match you.</p>'],
    ['Is it really free?', '<p>Yes. Installing and using Shipyard costs nothing. There is a cosmetics shop for optional visual items, but nothing you need to learn, practise or apply is locked behind payment.</p>'],
    ['How do I get started?', '<ol><li>Install the app (see <b>Install &amp; update</b> below).</li><li>Create an account or sign in with Google.</li><li>Fill in your profile: goals, level, stack, city and graduation year.</li><li>Join the Pod you are matched with and say hello.</li><li>Pick a skill topic and finish one lesson. That is your first day.</li></ol>'],
    ['Does it work on iPhone?', '<p>The Android app is what this site distributes. If you are on an iPhone or a computer, use the <a href="' + APP + '" rel="noopener">web version</a> in your browser, which has the same account and the same data.</p>'],
  ]],
  ['install', 'Install & update', 'Getting the APK onto your phone, and fixing it when it will not install.', [
    ['How do I install the app?', '<ol><li>Open the <a href="download.html">Download page</a> on your phone and tap <b>Download for Android</b>.</li><li>When the file finishes, tap <b>Open</b> in the download notification, or find it in your Files app under <b>Downloads</b>.</li><li>Android asks whether your browser may install apps. Tap <b>Settings</b> and switch on <b>Allow from this source</b>.</li><li>Press back and tap <b>Install</b>, then <b>Open</b>.</li></ol><p class="tip">The exact wording differs by phone brand, but the permission is always called something like &ldquo;Install unknown apps&rdquo;.</p>'],
    ['Why does my browser say the file may be harmful?', '<p>Browsers show this warning for every APK that is not downloaded from Google Play, no matter who made it. It does not mean a virus was found. If you want to be sure the file is the original, compare its SHA-256 checksum, shown on the Download page, with the one your phone computes (see the checksum question below).</p>'],
    ['Which build do I download, 64-bit or 32-bit?', '<p>Choose <b>64-bit</b> unless it will not install. Almost every phone from the last several years is 64-bit. The <b>32-bit</b> build exists for older or budget phones. If you try the 64-bit file and see &ldquo;App not installed&rdquo; or &ldquo;not compatible with your phone&rdquo;, download the 32-bit one instead. The Download page also highlights the better match automatically in browsers that report it.</p>'],
    ['It says &ldquo;App not installed&rdquo;. What now?', '<ul><li><b>Free up space.</b> You need roughly double the file size free while installing.</li><li><b>Try the other build.</b> A 64-bit file will not install on a 32-bit phone, and the reverse can fail on some devices.</li><li><b>Re-download.</b> A download that was interrupted can be corrupt. Delete it and download again on a stable connection.</li><li><b>Remove an old copy.</b> If you installed an earlier version signed differently, uninstall it first.</li></ul>'],
    ['I can\'t find &ldquo;Allow from this source&rdquo;', '<p>Open <b>Settings</b>, search for <b>Install unknown apps</b>, choose your browser (Chrome, Samsung Internet, Firefox) or your Files app, and switch on <b>Allow from this source</b>. On some phones it sits under <b>Settings → Apps → Special access</b>. If a work or school profile manages your phone, that setting may be locked by your administrator.</p>'],
    ['How do I verify the file is genuine?', '<p>Each build on the Download page shows a SHA-256 checksum. On your phone, a free checksum app can compute the hash of the downloaded file. If the two strings match exactly, the file is unmodified and intact. If they differ, delete it and download again from this site.</p>'],
    ['How does updating work?', '<p>When a new version is ready, the app can update its content in the background and prompt you to restart. For larger releases that change the app itself, download the new file from this page and install it over the old one. Your account and data are kept.</p>'],
    ['Can I switch phones or reinstall without losing progress?', '<p>Yes. Your profile, lessons, Skill Check history and Pod membership are saved to your account in the cloud. Sign in on the new phone and everything is there.</p>'],
  ]],
  ['account', 'Account & sign-in', 'Signing in, security and recovering access.', [
    ['How do I sign in?', '<p>Use your email and password, or tap <b>Continue with Google</b>. Both methods lead to the same kind of account. Use the same method each time, so you land in the same account.</p>'],
    ['Google sign-in keeps loading or fails', '<ol><li>Make sure you are online and your date and time are set automatically.</li><li>Close the app fully and reopen it, then try again.</li><li>If a message appears, read it, as the app now tells you when Google sign-in is rejected.</li><li>Still stuck? Sign in with email and password, or email us at <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a> with your phone model and what you saw on screen.</li></ol>'],
    ['I forgot my password', '<p>On the sign-in screen, tap <b>Forgot password</b>, enter your email, and we send a reset link. Check spam and promotions if it does not arrive within a few minutes. The link opens a page to choose a new password.</p>'],
    ['The confirmation email never arrived', '<p>Wait five minutes, then check spam, junk and promotions. Confirm the address you typed is correct, then request the email again from the app. Messages come from our branded Shipyard sender. If it still does not arrive, contact support and we will help.</p>'],
    ['How do I turn on two-factor authentication?', '<p>Shipyard supports two-factor authentication with an authenticator app (such as Google Authenticator or Authy). Turn it on from your account security settings, scan the QR code, and enter the six-digit code to confirm. From then on, signing in asks for a code from the app. Keep your backup access somewhere safe in case you lose the phone.</p>'],
    ['How do I delete my account?', '<p>Email <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a> from the address on your account and ask for deletion. We remove your profile and associated data. See the <a href="' + APP + '/privacy" rel="noopener">Privacy Policy</a> for what is kept and for how long.</p>'],
  ]],
  ['features', 'Using Shipyard', 'How each part of the app works.', [
    ['What is a Pod and how am I matched?', '<p>A Pod is a small group of people at a similar stage, aiming at similar roles. Shipyard matches you using what you put in your profile: <b>goals, level, stack, city and graduation year</b>. The more accurate your profile, the better the match. Pods have a group chat, and members can start voice and video calls, including mock interviews.</p>'],
    ['Can I leave or change my Pod?', '<p>Yes. You are never locked into a Pod. Leave from the Pod screen, and update your profile if your goals changed so the next match fits better.</p>'],
    ['How do Skill Checks work?', '<p>A Skill Check is a timed test on one topic: <b>20 questions in 40 minutes</b>, mixing multiple choice, written answers and coding questions. Multiple choice is marked instantly. Written and coding answers are graded by AI against a model answer, so you get a score and can see where you lost marks.</p><p class="tip">Treat the result as feedback. A low score tells you exactly what to study next.</p>'],
    ['How are Skill Checks graded? Can I trust the score?', '<p>The AI compares your answer with a model answer written for each question and awards marks for the points you covered. It is consistent and fast, but it is feedback, not a formal certificate. If you think a mark is wrong, tell us and we will review the question.</p>'],
    ['What can I learn in the app?', '<p>There are <b>49 skill topics</b>. Open <b>Learn</b>, pick one, and work through short lessons. Your progress is saved to your account, so you can continue on any device.</p>'],
    ['How do the job and internship listings work?', '<p>Listings are collected in the <b>Internships</b> and <b>Jobs</b> sections. Each carries a <b>scam-risk score</b> that flags warning signs such as requests for money or vague employers, so you can avoid wasting time or being scammed. The score is a guide, not a guarantee: always research an employer before sharing personal information.</p>'],
    ['What are Clips and Stories?', '<p><b>Clips</b> is a swipe feed of short videos from other members: study tips, project demos and interview stories. <b>Stories</b> are short posts that disappear after <b>24 hours</b>.</p>'],
    ['What are Rep, streaks, badges and cosmetics?', '<p><b>Rep</b> is your reputation score, earned by taking part. A <b>streak</b> counts the days in a row you have been active. <b>Badges</b> mark milestones. <b>Cosmetics</b> are optional visual items from the shop to personalise your profile. None of them change what you can learn or apply for.</p>'],
    ['How do mock interviews and calls work?', '<p>Open your Pod, start a voice or video call, and invite members. Agree who plays the interviewer, pick a topic you are weak on from your Skill Check results, and take turns. Calls need microphone and camera permission, which the app asks for the first time.</p>'],
    ['What is Study Buddy?', '<p>Study Buddy pairs you with another member for focused one-to-one study sessions on a topic, for accountability on days when a whole Pod is too much.</p>'],
  ]],
  ['safety', 'Safety & privacy', 'How we keep the community and your data safe.', [
    ['Is Shipyard safe to install?', '<p>The app is a standard Android package. It only asks for the permissions needed for its features, such as notifications, and camera and microphone for calls. Check the SHA-256 checksum on the Download page to confirm the file is the one we published.</p>'],
    ['What do you do with my data?', '<p>We store your account, profile and activity so the app works across devices, and we do not sell personal data. The full details, including what we collect and your rights, are in the <a href="' + APP + '/privacy" rel="noopener">Privacy Policy</a>.</p>'],
    ['How do I report someone or something?', '<p>Use the report option on any message, Clip or profile, or email <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a> with a screenshot. Our <a href="' + APP + '/guidelines" rel="noopener">Community Guidelines</a> explain what is not allowed.</p>'],
    ['A listing asked me for money. What should I do?', '<p>Do not pay. Real employers and internships do not charge for interviews, training or equipment up front. Report the listing from its page so we can remove it and warn others.</p>'],
  ]],
  ['trouble', 'Troubleshooting', 'When something is not working.', [
    ['The app is slow or crashes', '<ol><li>Update to the latest version from the Download page.</li><li>Free up storage: Android struggles below roughly 1 GB free.</li><li>Close the app fully and reopen it.</li><li>If it continues, clear the app cache in <b>Settings → Apps → Shipyard → Storage</b>. Do not clear data unless asked: that signs you out.</li></ol>'],
    ['I am not getting notifications', '<p>Check <b>Settings → Apps → Shipyard → Notifications</b> is on, and that battery saver is not restricting the app. On some brands (Xiaomi, Oppo, Vivo, Samsung), also allow <b>Autostart</b> or turn off <b>battery optimisation</b> for Shipyard.</p>'],
    ['Calls have no sound or no video', '<p>Check Shipyard has microphone and camera permission in <b>Settings → Apps → Shipyard → Permissions</b>, that your phone is not on silent or in another call, and that your connection is stable. Switching between Wi-Fi and mobile data often fixes a stuck call.</p>'],
    ['My progress or Pod is missing', '<p>You are likely signed into a different account than before, for example Google instead of email. Sign out and try the other method. If your data is still missing, contact support with your account email.</p>'],
  ]],
  ['contact', 'Contact us', 'We reply to every message.', [
    ['How do I contact support?', '<p>Email <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a>. To get a faster answer, include your phone model, Android version, the app version (' + VERSION + ' now) and a screenshot or short description of what happened.</p>'],
    ['Where can I follow news or chat with other members?', '<p>Join us on <a href="https://discord.gg/hCWFPThfC" target="_blank" rel="noopener">Discord</a>, or follow <a href="https://www.instagram.com/shipyard.app" target="_blank" rel="noopener">Instagram</a>, <a href="https://www.threads.com/@shipyard.app" target="_blank" rel="noopener">Threads</a>, <a href="https://x.com/shipyardsocials" target="_blank" rel="noopener">X</a> and <a href="https://www.reddit.com/u/shipyardapp/s/8tdVxkA3TY" target="_blank" rel="noopener">Reddit</a>.</p>'],
    ['I have an idea or found a bug', '<p>Please tell us. Send an email or a message in Discord. For bugs, tell us what you tapped, what you expected and what happened instead.</p>'],
  ]],
];
const QUICK = [['install', 'Install the app', 'Step-by-step APK installation and fixes.'], ['account', 'Sign-in problems', 'Google, email, passwords and 2FA.'], ['features', 'Using Shipyard', 'Pods, Skill Checks, listings and more.']];

const help = head('Help centre | Shipyard', 'Install guide, account help and answers about Pods, Skill Checks, listings, safety and troubleshooting for the Shipyard app.', 'help') + `
    <section class="page-hero">
      <div class="wrap">
        <div class="crumbs"><a href="index.html">Home</a><span>/</span><span>Help</span></div>
        <h1>Help <span class="serif">centre.</span></h1>
        <p class="lead" style="margin-bottom:34px">Plain answers about installing, signing in and using every part of Shipyard. Search, or pick a topic.</p>
        <label class="search"><span class="sr">Search help</span><input id="q" type="search" placeholder="Search, for example “install”, “Skill Check”, “password”" autocomplete="off" /></label>
        <div class="cats" role="group" aria-label="Topics"><button class="cat on" type="button" data-cat="all">All</button>${GROUPS.map(([id, t]) => `<button class="cat" type="button" data-cat="${id}">${t}</button>`).join('')}</div>
      </div>
    </section>
    <section class="section" style="padding-top:20px">
      <div class="wrap">
        <div class="quick">${QUICK.map(([id, t, d], i) => `<a class="glass" href="#${id}" data-go="${id}"><span class="mono">0${i + 1}</span><b>${t}</b><p>${d}</p></a>`).join('')}</div>
        ${GROUPS.map(([id, t, d, items]) => `<div class="faq-group" id="${id}"><h2>${t}</h2><p>${d}</p>${items.map(([q, a]) => qa(id, q, a)).join('')}</div>`).join('\n        ')}
        <p class="empty" id="empty" hidden>Nothing matched that search. Try fewer words, or <a href="mailto:${SUPPORT}">email us</a> and we will answer personally.</p>
      </div>
    </section>
    <section class="final" style="padding-top:20px">
      <div class="wrap"><h2 class="reveal" style="font-size:clamp(40px,7vw,120px)">Still <span class="serif">stuck?</span></h2><p class="reveal">Email <a class="u" href="mailto:${SUPPORT}">${SUPPORT}</a>. We read every message.</p></div>
    </section>
` + foot;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built:', ['index.html', 'download.html', 'help.html'].join(', '));
