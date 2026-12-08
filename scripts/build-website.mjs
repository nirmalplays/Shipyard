// Generates the public website (website/*.html) so the header, footer and social links live in one place.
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
  { id: 'instagram', name: 'Instagram', handle: '@shipyard.app', url: 'https://www.instagram.com/shipyard.app', glyph: 'IG' },
  { id: 'threads', name: 'Threads', handle: '@shipyard.app', url: 'https://www.threads.com/@shipyard.app', glyph: '@' },
  { id: 'x', name: 'X', handle: '@shipyardsocials', url: 'https://x.com/shipyardsocials', glyph: 'X' },
  { id: 'reddit', name: 'Reddit', handle: 'u/shipyardapp', url: 'https://www.reddit.com/u/shipyardapp/s/8tdVxkA3TY', glyph: 'r/' },
  { id: 'discord', name: 'Discord', handle: 'Join the server', url: 'https://discord.gg/hCWFPThfC', glyph: 'D' },
];

const sizeMB = (f) => {
  const p = path.join(root, 'downloads', f);
  return fs.existsSync(p) ? Math.round(fs.statSync(p).size / 1e6) : null;
};
const sha = (f) => {
  const p = path.join(root, 'downloads', f);
  return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : '';
};
const B64 = { file: 'Shipyard-64bit.apk', mb: sizeMB('Shipyard-64bit.apk') ?? 72, sha: sha('Shipyard-64bit.apk') };
const B32 = { file: 'Shipyard-32bit.apk', mb: sizeMB('Shipyard-32bit.apk') ?? 54, sha: sha('Shipyard-32bit.apk') };

const social = (s) => `<a class="soc" href="${s.url}" target="_blank" rel="noopener" aria-label="${s.name}"><i class="g g-${s.id}" aria-hidden="true">${s.glyph}</i><span>${s.name}</span></a>`;

const head = (title, desc, page) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="theme-color" content="#07070B" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${APP}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" href="favicon.ico" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body data-page="${page}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav" id="nav">
    <div class="nav-in">
      <a class="brand" href="index.html" aria-label="Shipyard home"><img src="img/mark.svg" alt="" width="30" height="30" /><span>shipyard</span></a>
      <nav class="links" aria-label="Main">
        <a href="index.html"${page === 'home' ? ' aria-current="page"' : ''}>Home</a>
        <a href="index.html#features">Features</a>
        <a href="download.html"${page === 'download' ? ' aria-current="page"' : ''}>Download</a>
        <a href="help.html"${page === 'help' ? ' aria-current="page"' : ''}>Help</a>
        <a href="index.html#community">Community</a>
      </nav>
      <div class="nav-cta">
        <a class="btn btn-ghost btn-sm hide-sm" href="${APP}" rel="noopener">Open web app</a>
        <a class="btn btn-ink btn-sm" href="download.html">Download</a>
      </div>
    </div>
  </header>
  <main id="main">
`;

const foot = `  </main>
  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand">
          <a class="brand" href="index.html"><img src="img/mark.svg" alt="" width="28" height="28" /><span>shipyard</span></a>
          <p>Jobless together. Hired together. The daily hangout for developers and students who are still looking.</p>
          <div class="foot-soc">${SOCIALS.map(social).join('')}</div>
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

// ------------------------------------------------------------------ shared blocks
const dlButtons = `<div class="dl">
  <a class="btn btn-brand btn-lg" id="dl-main" href="downloads/${B64.file}" download><span aria-hidden="true">⬇</span> <span>Download for Android</span></a>
  <p class="dl-meta" id="dl-meta">Version ${VERSION} · 64-bit · ${B64.mb} MB</p>
</div>`;

const faqItem = (cat, q, a) => `<details class="qa" data-cat="${cat}"><summary>${q}</summary><div class="ans">${a}</div></details>`;

// ------------------------------------------------------------------ HOME
const words = (s, start = 0) => s.split(' ').map((w, i) => `<span class="w"><em style="--i:${i + start}">${w}</em></span>`).join(' ');
const MARQ = ['Pods', 'Skill Checks', 'Scam-checked jobs', 'Mock interviews', 'Daily streaks', 'Clips', 'Study Buddy', 'Hackathons', 'Rep and badges', 'Profile drops'];
const marquee = `<div class="marquee" aria-hidden="true"><div class="track">${[...MARQ, ...MARQ].map((m) => `<span>${m}</span>`).join('')}</div></div>`;
const SHOP = [['c_idol', 'Starlight Concert'], ['c_nebula', 'Nebula Drift'], ['c_matsuri', 'Matsuri Night'], ['c_jade', 'Jade Crane'], ['c_hills', 'Golden Hills'], ['d_oni', 'Oni Mask'], ['d_idol', 'Stage Idol'], ['d_kitty', 'Orbit Kitty'], ['d_crane', 'Paper Crane'], ['d_sheep', 'Dream Sheep']];
const rail = [...SHOP, ...SHOP].map(([f, n]) => `<figure class="sc"><img src="art/${f}.jpg" alt="${n}" loading="lazy" /><span>${n}</span></figure>`).join('');
const aurora = '<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>';

const home = `${head('Shipyard: Jobless together. Hired together.', 'Shipyard is a community app for developers and students who are still looking. Join a Pod, take a Skill Check, find scam-checked opportunities and get hired together.', 'home')}
    <section class="hero">
      ${aurora}
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <p class="eyebrow"><span class="dot"></span> Now on Android · Version ${VERSION}</p>
          <h1>${words('Jobless together.')}<br />${'<span class="serif">' + words('Hired together.', 2) + '</span>'}</h1>
          <p class="lead">Job hunting is lonely. Shipyard puts you in a small Pod of people at your level, gives you honest skill checks, a jobs board that screens out scams, and friends who cheer when you ship.</p>
          <div class="cta">
            <a class="btn btn-brand btn-lg star" href="download.html"><span aria-hidden="true">&darr;</span> Download for Android</a>
            <a class="btn btn-ghost btn-lg" href="${APP}" rel="noopener">Use on the web</a>
          </div>
          <ul class="ticks"><li>Free to join</li><li>Google or email sign-in</li><li>Two-factor protection</li></ul>
        </div>
        <div class="hero-art">
          <div class="phone"><video src="media/home.mp4" poster="media/home.jpg" autoplay muted loop playsinline preload="auto"></video></div>
          <div class="float f1"><span class="ico">&#10003;</span><div><b>Skill Check</b><small>Shipper · 78%</small></div></div>
          <div class="float f2"><span class="ico ico-lime">&#9733;</span><div><b>6-day streak</b><small>Keep it going</small></div></div>
          <div class="float f3"><img src="art/d_idol.jpg" alt="" /></div>
        </div>
      </div>
      ${marquee}
    </section>

    <section class="section" id="about">
      <div class="wrap">
        <p class="kicker reveal">What Shipyard is for</p>
        <h2 class="statement reveal">Getting hired is easier with people beside you. <span class="dim">Shipyard is the community app that puts you with people at your level, shows you where you really stand, and points you to real, safe opportunities.</span></h2>
        <div class="purpose">
          <div class="p-item reveal"><b>01</b><h3>Find your people</h3><p>Join a small Pod matched on your goals, level and stack. Ask questions, share wins and hold each other to a daily streak.</p></div>
          <div class="p-item reveal" style="--d:100ms"><b>02</b><h3>Know your level</h3><p>Take Skill Checks and practice tests to see your strengths and gaps, then learn the weak spots with your Pod.</p></div>
          <div class="p-item reveal" style="--d:200ms"><b>03</b><h3>Land the role</h3><p>Browse a scam-checked board of jobs, internships and hackathons, build a profile that works as a portfolio and rehearse interviews on calls.</p></div>
        </div>
      </div>
    </section>

    <section class="section tint" id="tour">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Inside the app</p><h2>See it <span class="serif">move.</span></h2></div>
        <div class="tour">
          <div class="tour-stick"><div class="phone">
            <video class="on" data-for="home" src="media/home.mp4" poster="media/home.jpg" muted loop playsinline preload="auto"></video>
            <video data-for="pods" src="media/pods.mp4" poster="media/pods.jpg" muted loop playsinline preload="none"></video>
            <video data-for="study" src="media/studybuddy.mp4" poster="media/studybuddy.jpg" muted loop playsinline preload="none"></video>
            <video data-for="clips" src="media/clips.mp4" poster="media/clips.jpg" muted loop playsinline preload="none"></video>
            <video data-for="customize" src="media/customize.mp4" poster="media/customize.jpg" muted loop playsinline preload="none"></video>
          </div></div>
          <div class="tour-steps">
            <article class="tour-step on" data-show="home"><span class="chip c-violet">Home</span><h3>Your day, in one feed.</h3><p>Streak, your Pod, jobs that fit and what your friends shipped. Open it, see what matters, get on with it.</p></article>
            <article class="tour-step" data-show="pods"><span class="chip c-lime">Pods</span><h3>A small group that fits you.</h3><p>Tell us your goals, level and stack. We seat you with people who want the same thing, so somebody always replies.</p></article>
            <article class="tour-step" data-show="study"><span class="chip c-coral">Study Buddy</span><h3>Practise with a partner.</h3><p>Pair up for mock interviews and pair sessions. Voice and video calls with code snippets, polls and reactions built in.</p></article>
            <article class="tour-step" data-show="clips"><span class="chip c-violet">Clips</span><h3>Show your work, fast.</h3><p>Swipe short clips from other builders, post a 24-hour story, and let your wins build a profile that works like a portfolio.</p></article>
            <article class="tour-step" data-show="customize"><span class="chip c-lime">Customize</span><h3>A profile with personality.</h3><p>Avatar decorations, name banners, card frames and covers, drawn by hand and dropped often.</p></article>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="features">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Features</p><h2>Everything in <span class="serif">one place.</span></h2><p class="sub">Part community, part study group, part job board. Each piece is made to get you hired, and to make the wait more fun.</p></div>
        <div class="bento">
          <article class="bx spot b-a reveal"><span class="chip c-violet">Skill Checks</span><h3>Know where you really stand.</h3><p>Fresh AI-written tests on 49 topics, from React to system design. Multiple choice, written answers and coding, graded with feedback and a model answer.</p><img class="shot" src="media/skillcheck.jpg" alt="Skill Check screen" loading="lazy" /></article>
          <article class="bx spot b-b reveal" style="--d:100ms"><span class="chip c-lime">Opportunities</span><h3>Jobs without the scams.</h3><p>Filter by city, work mode and stack. Every listing is risk-scored.</p><img class="shot" src="media/internships.jpg" alt="Internships list" loading="lazy" /></article>
          <article class="bx spot b-c reveal"><span class="chip c-violet">Learn</span><h3>Learn the weak spots.</h3><p>Short lessons where your checks say you are shaky.</p><img class="shot" src="media/learn.jpg" alt="Learn screen" loading="lazy" /></article>
          <article class="bx spot b-d reveal" style="--d:100ms"><span class="chip c-coral">Leaderboard</span><h3>Rep you can see.</h3><p>Help people and ship things to climb. Rep is what others trust.</p><img class="shot" src="media/leaderboard.jpg" alt="Leaderboard" loading="lazy" /></article>
          <article class="bx spot b-e reveal" style="--d:200ms"><span class="chip c-violet">Career</span><h3>A path, not a pile.</h3><p>Roadmaps for the role you want, with checkpoints.</p><img class="shot" src="media/career.jpg" alt="Career roadmap" loading="lazy" /></article>
          <article class="bx spot b-f reveal"><div><span class="chip c-lime">By the numbers</span><h3>Built for the long search.</h3><p>Because the wait is easier with company.</p></div><div class="stats"><div><b data-count="49">49</b><small>skill topics</small></div><div><b data-count="5">5</b><small>daily games</small></div><div><b>24/7</b><small>your Pod</small></div></div></article>
        </div>
      </div>
    </section>

    <section class="section film" id="film">
      <div class="film-glow" aria-hidden="true"></div>
      <div class="wrap"><div class="head reveal"><p class="kicker">Promo</p><h2>Shipyard in <span class="serif" style="color:var(--lime)">36 seconds.</span></h2></div></div>
      <div class="wrap"><div class="video reveal">
        <video controls playsinline preload="none" poster="img/launch-poster.jpg"><source src="img/launch.mp4" type="video/mp4" />Your browser can't play this video. <a href="img/launch.mp4">Download it instead.</a></video>
      </div></div>
    </section>

    <section class="section" id="shop">
      <div class="wrap shop-top">
        <div class="head reveal"><p class="kicker">Make it yours</p><h2>Drawn by hand. <span class="serif">Worn by you.</span></h2></div>
        <p class="sub reveal" style="margin:0 0 clamp(40px,6vw,96px)">Unlock avatar decorations, name banners, card frames, effects and covers. New drops land often, from cozy night skies to galaxy nebulae and anime-style stage idols.</p>
      </div>
      <div class="rail-wrap"><div class="shop-rail">${rail}</div></div>
    </section>

    <section class="section tint" id="who">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Who it's for</p><h2>If you are building toward tech, <span class="serif">this is you.</span></h2></div>
        <div class="who">
          <div class="who-row reveal"><i>01</i><h3>Students</h3><p>Still in college and starting to look for internships and a first job.</p></div>
          <div class="who-row reveal"><i>02</i><h3>Bootcamp and self-taught grads</h3><p>Finished the course, now need real practice, feedback and a network.</p></div>
          <div class="who-row reveal"><i>03</i><h3>Career switchers</h3><p>Moving into tech from another field and wanting a friendly place to start.</p></div>
          <div class="who-row reveal"><i>04</i><h3>Devs between jobs</h3><p>Looking for the next role and wanting company, interview practice and leads.</p></div>
          <div class="who-row reveal"><i>05</i><h3>Freelancers and builders</h3><p>Showing projects, finding gigs and teaming up on hackathons.</p></div>
        </div>
      </div>
    </section>

    <section class="section" id="safety">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Trust and safety</p><h2>A friendly place that <span class="serif">looks out for you.</span></h2></div>
        <div class="trio">
          <div class="tile spot reveal"><h3>Scam-checked listings</h3><p>New jobs are risk-scored and risky ones are held for review. Reports hide a listing right away.</p></div>
          <div class="tile spot reveal" style="--d:100ms"><h3>You control your privacy</h3><p>Choose who can message you, who can find you and whether your college is shown. Block anyone, anywhere.</p></div>
          <div class="tile spot reveal" style="--d:200ms"><h3>Two-factor sign-in</h3><p>Protect your account with an authenticator app. Moderators handle reports, with appeals when a call looks wrong.</p></div>
        </div>
      </div>
    </section>

    <section class="section tint" id="community">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Community</p><h2>Come hang <span class="serif">out with us.</span></h2><p class="sub">News, new features, member wins and a place to say hi.</p></div>
        <div class="soc-list reveal">
          ${SOCIALS.map((s) => `<a class="soc-row" href="${s.url}" target="_blank" rel="noopener"><b>${s.name}</b><small>${s.handle}</small><span class="arr" aria-hidden="true">&rarr;</span></a>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="final">
      ${aurora}
      <div class="wrap final-in reveal">
        <h2>Your Pod is <span class="serif">waiting.</span></h2>
        <p>Download Shipyard today. Jobless together, hired together.</p>
        <div class="cta center"><a class="btn btn-lime btn-lg" href="download.html">&darr; Download for Android</a><a class="btn btn-outline-light btn-lg" href="${APP}" rel="noopener">Use on the web</a></div>
      </div>
      <div class="giant" aria-hidden="true">shipyard</div>
    </section>
${foot}`;

// ------------------------------------------------------------------ DOWNLOAD
const download = `${head('Download Shipyard for Android', 'Download the Shipyard Android app. Free, with install steps, system requirements and file checksums.', 'download')}
    <section class="page-hero">${aurora}
      <div class="wrap">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span>/</span><span>Download</span></nav>
        <div class="dl-hero">
          <div>
            <h1>Get Shipyard</h1>
            <p class="lead">The Android app is free. Download it, sign in with Google or email and you will be in your Pod in minutes.</p>
            ${dlButtons}
            <p class="alt-line">On iPhone or a computer? <a href="${APP}" rel="noopener">Use Shipyard in your browser</a>.</p>
          </div>
          <div class="app-card" aria-hidden="true">
            <img src="img/icon.svg" alt="" width="96" height="96" />
            <b>Shipyard</b>
            <small>Social · Careers</small>
            <div class="app-stats"><div><b>${VERSION}</b><small>Version</small></div><div><b>Android</b><small>Platform</small></div><div><b>Free</b><small>Price</small></div></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Choose your build</p><h2>Two files, one for each kind of phone.</h2><p class="sub">Most phones made in the last several years are 64-bit. If the 64-bit file won't install, try the 32-bit one.</p></div>
        <div class="builds">
          <article class="build reveal" id="b64">
            <div class="chip c-violet">Recommended</div>
            <h3>64-bit</h3>
            <p>For most Android phones.</p>
            <a class="btn btn-brand" href="downloads/${B64.file}" download>Download · ${B64.mb} MB</a>
            <details class="sha"><summary>SHA-256 checksum</summary><code>${B64.sha}</code></details>
          </article>
          <article class="build reveal" id="b32">
            <div class="chip c-lime">Older phones</div>
            <h3>32-bit</h3>
            <p>For older and low-end Android phones.</p>
            <a class="btn btn-ghost" href="downloads/${B32.file}" download>Download · ${B32.mb} MB</a>
            <details class="sha"><summary>SHA-256 checksum</summary><code>${B32.sha}</code></details>
          </article>
        </div>
      </div>
    </section>

    <section class="section tint" id="install">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Install guide</p><h2>Installing takes about a minute.</h2></div>
        <ol class="steps">
          <li class="step reveal"><span class="num">1</span><h3>Download the file</h3><p>Tap the download button. If your browser warns that this type of file can harm your device, choose <b>Download anyway</b>.</p></li>
          <li class="step reveal"><span class="num">2</span><h3>Allow the install</h3><p>Open the downloaded file. When Android asks, allow your browser to <b>install unknown apps</b>. This is a one-time permission.</p></li>
          <li class="step reveal"><span class="num">3</span><h3>Open Shipyard</h3><p>Tap Install, then Open. If Play Protect shows a notice for an app it hasn't seen before, tap <b>Install anyway</b>.</p></li>
        </ol>
        <p class="more reveal">Something not working? Visit the <a href="help.html#install">Help centre</a>.</p>
      </div>
    </section>

    <section class="section">
      <div class="wrap two">
        <div class="reveal">
          <p class="kicker">Requirements</p>
          <h2>What you need.</h2>
          <table class="spec">
            <tr><th>Device</th><td>Any Android phone or tablet</td></tr>
            <tr><th>Storage</th><td>At least 300 MB free</td></tr>
            <tr><th>Connection</th><td>Wi-Fi or mobile data</td></tr>
            <tr><th>Account</th><td>Google account or any email address</td></tr>
            <tr><th>Age</th><td>18 or older</td></tr>
          </table>
        </div>
        <div class="reveal">
          <p class="kicker">What's new</p>
          <h2>Version ${VERSION}</h2>
          <ul class="notes">
            <li>A new Shipyard launch screen when the app opens.</li>
            <li>Better Pod matching, with multiple goals and your graduation year.</li>
            <li>Two-factor sign-in with an authenticator app.</li>
            <li>New Clips tab and weekly prompts.</li>
            <li>New profile drops: Starlight Idol and Nebula Drift.</li>
            <li>Fixes to stories, profile photos and the password field.</li>
          </ul>
        </div>
      </div>
    </section>
${foot}`;

// ------------------------------------------------------------------ HELP
const help = `${head('Help centre · Shipyard', 'Answers about installing Shipyard, signing in, Pods, Skill Checks, safety and getting support.', 'help')}
    <section class="page-hero help-hero">${aurora}
      <div class="wrap">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span>/</span><span>Help</span></nav>
        <h1>How can we help?</h1>
        <label class="search"><span class="sr">Search help</span><input id="q" type="search" placeholder="Search for answers, for example &quot;install&quot; or &quot;Google sign-in&quot;" autocomplete="off" /></label>
        <div class="cats" id="cats" role="group" aria-label="Topics">
          <button class="cat on" data-cat="all" type="button">All</button>
          <button class="cat" data-cat="start" type="button">Getting started</button>
          <button class="cat" data-cat="install" type="button">Installing</button>
          <button class="cat" data-cat="account" type="button">Account and sign-in</button>
          <button class="cat" data-cat="use" type="button">Using Shipyard</button>
          <button class="cat" data-cat="safety" type="button">Safety and privacy</button>
        </div>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="wrap">
        <div id="results">
        ${[
          faqItem('start', 'What is Shipyard?', '<p>Shipyard is a community app for developers and students who are still looking for their first or next role. You join a Pod, take Skill Checks, find scam-checked opportunities and practise with other people.</p>'),
          faqItem('start', 'Who is Shipyard for?', '<p>Students, bootcamp and self-taught grads, career switchers, devs between jobs, and freelancers or builders looking for projects and teams.</p>'),
          faqItem('start', 'Is Shipyard free?', '<p>Yes. Downloading, joining, Pods, Skill Checks, the jobs board and chat are free.</p>'),
          faqItem('start', 'Which devices can I use?', '<p>Any Android phone with the app from our <a href="download.html">download page</a>. On iPhone or a computer you can use Shipyard in your browser at <a href="' + APP + '" rel="noopener">shipyard-orcin.vercel.app</a>.</p>'),
          faqItem('install', 'How do I install the Android app?', '<p>Download the file from the <a href="download.html">download page</a>, open it, and allow your browser to install unknown apps when Android asks. Then tap Install and Open. The full steps are on the download page.</p>'),
          faqItem('install', 'My browser says the file can harm my device.', '<p>Android shows this warning for any app that is not installed from Google Play. Choose <b>Download anyway</b>. You can compare the file with the SHA-256 checksum on the download page if you want to confirm it is unchanged.</p>'),
          faqItem('install', 'Play Protect shows a warning when I install.', '<p>Play Protect is cautious about apps it has not seen before. Tap <b>More details</b>, then <b>Install anyway</b>.</p>'),
          faqItem('install', 'The app will not install or says "App not installed".', '<p>Try the other build: use the <b>32-bit</b> file on an older phone, or the <b>64-bit</b> file on a newer one. Make sure you have at least 300 MB free, and that the download finished completely. If you installed an earlier copy signed differently, uninstall it first.</p>'),
          faqItem('install', 'Which download should I choose, 64-bit or 32-bit?', '<p>Most phones from the last several years are 64-bit, so start there. Choose 32-bit only if the 64-bit file will not install.</p>'),
          faqItem('install', 'How do I update the app?', '<p>Most improvements arrive on their own when you open the app. Close the app fully and open it again to apply a new update. Bigger releases are posted here on the download page.</p>'),
          faqItem('account', 'How do I sign in?', '<p>Use <b>Continue with Google</b> or sign up with your email and a password. You can add two-factor protection in Settings.</p>'),
          faqItem('account', 'Google sign-in does not work.', '<p>If you opened a Shipyard link inside Instagram, WhatsApp or another app, Google blocks sign-in in that built-in browser. Open the link in Chrome or Safari and try again. If it still fails, email us and tell us which Google account you used.</p>'),
          faqItem('account', 'I forgot my password.', '<p>On the sign-in screen tap <b>Forgot password?</b>, enter your email and follow the code we send you. Check your spam folder if it does not arrive within a few minutes.</p>'),
          faqItem('account', 'How do I turn on two-factor sign-in?', '<p>Open <b>Settings → Two-factor authentication</b>, scan the QR code with an authenticator app and enter the code it shows.</p>'),
          faqItem('account', 'How do I delete my account?', '<p>Go to Settings inside Shipyard and choose to delete your account. You can read what we keep in the <a href="' + APP + '/privacy" rel="noopener">Privacy Policy</a>.</p>'),
          faqItem('use', 'How does Pod matching work?', '<p>When you sign up you choose your goals (first job, internship, freelance or learning), role, stack, city and graduation year. We score Pods on how well they fit and seat you with the best match.</p>'),
          faqItem('use', 'How are Skill Checks graded?', '<p>Every attempt is written fresh by an AI on our servers. A Skill Check is 20 questions in 40 minutes with multiple choice, written and coding tasks, graded against a rubric. You get an explanation and a model answer for each question.</p>'),
          faqItem('use', 'How do I make my profile look different?', '<p>Open your profile and choose <b>Customize</b> to pick avatar decorations, name banners, card frames, effects and covers.</p>'),
          faqItem('safety', 'How do you keep job scams out?', '<p>Each new listing is risk-scored. Risky ones are held for review, reports hide a listing automatically, and anyone who applied to a removed listing is warned.</p>'),
          faqItem('safety', 'How do I report or block someone?', '<p>Open their profile or a message and choose <b>Report</b> or <b>Block</b>. Blocked people are hidden everywhere, including stories.</p>'),
          faqItem('safety', 'Who can see my information?', '<p>You choose who can message you, who can send friend requests, whether you appear in search and whether your college is shown. Find these in Settings → Privacy.</p>'),
        ].join('\n        ')}
        </div>
        <p class="empty" id="empty" hidden>No answers matched. Try different words, or <a href="#contact">contact support</a>.</p>
      </div>
    </section>

    <section class="section tint" id="contact">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Still stuck?</p><h2>Talk to a human.</h2><p class="sub">Tell us what happened and your phone model. We read every message.</p></div>
        <div class="trio">
          <a class="tile spot contact reveal" href="mailto:${SUPPORT}?subject=Shipyard%20support"><h3>Email support</h3><p>${SUPPORT}</p></a>
          <a class="tile spot contact reveal" href="https://discord.gg/hCWFPThfC" target="_blank" rel="noopener"><h3>Ask on Discord</h3><p>Chat with the community and the team.</p></a>
          <a class="tile spot contact reveal" href="https://x.com/shipyardsocials" target="_blank" rel="noopener"><h3>Message us on X</h3><p>@shipyardsocials</p></a>
        </div>
      </div>
    </section>
${foot}`;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built: index.html, download.html, help.html');