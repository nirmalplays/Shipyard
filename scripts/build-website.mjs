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
  <meta name="theme-color" content="#FFFFFF" />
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
    <div class="wrap nav-in">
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
const home = `${head('Shipyard: Jobless together. Hired together.', 'Shipyard is a community app for developers and students who are still looking. Join a Pod, take a Skill Check, find scam-checked opportunities and get hired together.', 'home')}
    <section class="hero">
      <div class="blob b1" aria-hidden="true"></div>
      <div class="blob b2" aria-hidden="true"></div>
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <p class="eyebrow"><span class="dot"></span> Now available on Android</p>
          <h1>Jobless together.<br /><span class="serif">Hired together.</span></h1>
          <p class="lead">Job hunting is lonely. Shipyard puts you in a small Pod of people at your level with your goals, gives you honest skill checks, a jobs board that screens out scams, and friends who cheer when you ship.</p>
          <div class="cta">
            <a class="btn btn-brand btn-lg" href="download.html"><span aria-hidden="true">⬇</span> Download for Android</a>
            <a class="btn btn-ghost btn-lg" href="${APP}" rel="noopener">Use on the web</a>
          </div>
          <ul class="ticks"><li>Free to join</li><li>Sign in with Google or email</li><li>Two-factor protection</li></ul>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="phone">
            <div class="phone-top"><span class="pill">POD · LEARNERS</span><span class="live"><i></i>6 online</span></div>
            <div class="chat">
              <div class="msg"><b class="av a1">A</b><div><small>Aarav</small><p>Finished the React skill check. Level: Shipper 🎉</p></div></div>
              <div class="msg"><b class="av a2">M</b><div><small>Meera</small><p>Mock interview tonight at 8? I'll go first.</p></div></div>
              <div class="msg me"><div><p>I'm in. Sharing my resume in the thread.</p></div></div>
              <div class="msg"><b class="av a3">R</b><div><small>Rohan</small><p>Just got my first internship offer. Thank you all.</p></div></div>
            </div>
            <div class="typing"><i></i><i></i><i></i></div>
          </div>
          <div class="float f1"><span class="ico">✓</span><div><b>Skill Check</b><small>Shipper · 78%</small></div></div>
          <div class="float f2"><span class="ico ico-lime">★</span><div><b>6-day streak</b><small>Keep it going</small></div></div>
          <div class="float f3"><img src="img/idol_deco.png" alt="" /></div>
        </div>
      </div>
    </section>

    <section class="section about" id="about">
      <div class="wrap">
        <div class="head reveal">
          <p class="kicker">What Shipyard is for</p>
          <h2>Getting hired is easier with people beside you.</h2>
          <p class="sub">Learning to code and job hunting can feel lonely and confusing. Shipyard is a community app that puts you with people at your level, shows you where you really stand, and points you to real, safe opportunities.</p>
        </div>
        <div class="purpose">
          <div class="p-item reveal"><b>1</b><div><h3>Find your people</h3><p>Join a small Pod matched on your goals, level and stack. Ask questions, share wins and hold each other to a daily streak.</p></div></div>
          <div class="p-item reveal"><b>2</b><div><h3>Know your level</h3><p>Take Skill Checks and practice tests to see your strengths and gaps, then learn the weak spots with your Pod.</p></div></div>
          <div class="p-item reveal"><b>3</b><div><h3>Land the role</h3><p>Browse a scam-checked board of jobs, internships and hackathons, build a profile that works as a portfolio and practise interviews on calls.</p></div></div>
        </div>
        <div class="head reveal who-head">
          <p class="kicker">Who it's for</p>
          <h2>If you are building toward a tech career, this is for you.</h2>
        </div>
        <div class="who">
          <article class="who-card reveal"><h3>Students</h3><p>Still in college and starting to look for internships and a first job.</p></article>
          <article class="who-card reveal"><h3>Bootcamp and self-taught grads</h3><p>Finished the course, now need real practice, feedback and a network.</p></article>
          <article class="who-card reveal"><h3>Career switchers</h3><p>Moving into tech from another field and wanting a friendly place to start.</p></article>
          <article class="who-card reveal"><h3>Devs between jobs</h3><p>Looking for the next role and wanting company, interview practice and leads.</p></article>
          <article class="who-card reveal"><h3>Freelancers and builders</h3><p>Showing projects, finding gigs and teaming up on hackathons.</p></article>
        </div>
      </div>
    </section>

    <section class="section tint" id="features">
      <div class="wrap">
        <div class="head reveal">
          <p class="kicker">Features</p>
          <h2>Everything in one place.</h2>
          <p class="sub">Part community, part study group, part job board. Each piece is made to get you hired, and to make the wait more fun.</p>
        </div>
        <div class="grid">
          <article class="card reveal"><div class="chip c-violet">Pods</div><h3>A small group that fits you</h3><p>Tell us your goals, level and stack. We match you with a Pod of people who want the same things, so someone always replies.</p></article>
          <article class="card reveal"><div class="chip c-lime">Skill Checks</div><h3>Know where you really stand</h3><p>Fresh AI-written tests on 49 topics, from React to system design. Multiple choice, written answers and coding, graded with feedback and a model answer.</p></article>
          <article class="card reveal"><div class="chip c-violet">Opportunities</div><h3>Jobs, internships and hackathons</h3><p>Filter by city, work mode and your stack. Every listing is risk-scored for scams, and applicants are warned if one is taken down.</p></article>
          <article class="card reveal"><div class="chip c-lime">Clips and Stories</div><h3>Show your work, quickly</h3><p>Swipe through short clips from other builders, post a 24-hour story, and let your projects and wins build a profile that works like a portfolio.</p></article>
          <article class="card reveal"><div class="chip c-violet">Chat and calls</div><h3>Talk like real people</h3><p>DMs, group chats and voice or video calls for mock interviews and pair sessions, with code snippets, polls and reactions built in.</p></article>
          <article class="card reveal"><div class="chip c-lime">Rep and rewards</div><h3>Progress you can see</h3><p>Help people, ship things and keep your streak to earn Rep, badges and a level that others can trust when you are ready to be hired.</p></article>
        </div>
      </div>
    </section>

    <section class="section film" id="film">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Promo</p><h2>See Shipyard in 36 seconds.</h2></div>
        <div class="video reveal">
          <video controls playsinline preload="metadata" poster="img/launch-poster.jpg">
            <source src="img/launch.mp4" type="video/mp4" />
            Your browser can't play this video. <a href="img/launch.mp4">Download it instead.</a>
          </video>
        </div>
      </div>
    </section>

    <section class="section tint" id="shop">
      <div class="wrap shop">
        <div class="shop-copy reveal">
          <p class="kicker">Make it yours</p>
          <h2>A profile with some personality.</h2>
          <p class="sub">Unlock avatar decorations, name banners, card frames, effects and covers drawn by hand. New drops land often, from cozy night skies to galaxy nebulae and anime-style stage idols.</p>
          <ul class="bul"><li>Animated decorations around your photo</li><li>Name styles, banners and full-card frames</li><li>Themed bundles that match across your whole profile</li></ul>
        </div>
        <div class="shop-art reveal" aria-hidden="true">
          <div class="art-card a-big"><img src="img/idol_cover.png" alt="" loading="lazy" /><span>Starlight Concert</span></div>
          <div class="art-card a-two"><img src="img/nebula_cover.png" alt="" loading="lazy" /><span>Nebula Drift</span></div>
          <div class="art-deco"><img src="img/nebula_deco.png" alt="" loading="lazy" /></div>
        </div>
      </div>
    </section>

    <section class="section" id="safety">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Trust and safety</p><h2>A friendly place that looks out for you.</h2></div>
        <div class="trio">
          <div class="tile reveal"><h3>Scam-checked listings</h3><p>New jobs are risk-scored and risky ones are held for review. Reports hide a listing right away.</p></div>
          <div class="tile reveal"><h3>You control your privacy</h3><p>Choose who can message you, who can find you and whether your college is shown. Block anyone, anywhere.</p></div>
          <div class="tile reveal"><h3>Two-factor sign-in</h3><p>Protect your account with an authenticator app. Moderators handle reports, with appeals when a call looks wrong.</p></div>
        </div>
      </div>
    </section>

    <section class="section tint" id="community">
      <div class="wrap">
        <div class="head reveal"><p class="kicker">Community</p><h2>Come hang out with us.</h2><p class="sub">News, new features, member wins and a place to say hi. Pick your favourite and follow along.</p></div>
        <div class="soc-grid reveal">
          ${SOCIALS.map((s) => `<a class="soc-card" href="${s.url}" target="_blank" rel="noopener"><i class="g g-${s.id}" aria-hidden="true">${s.glyph}</i><div><b>${s.name}</b><small>${s.handle}</small></div><span class="arr" aria-hidden="true">&rarr;</span></a>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="final">
      <div class="wrap final-in reveal">
        <h2>Your Pod is waiting.</h2>
        <p>Download Shipyard today. Jobless together, hired together.</p>
        <div class="cta center"><a class="btn btn-lime btn-lg" href="download.html">⬇ Download for Android</a><a class="btn btn-outline-light btn-lg" href="${APP}" rel="noopener">Use on the web</a></div>
      </div>
    </section>
${foot}`;

// ------------------------------------------------------------------ DOWNLOAD
const download = `${head('Download Shipyard for Android', 'Download the Shipyard Android app. Free, with install steps, system requirements and file checksums.', 'download')}
    <section class="page-hero">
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
    <section class="page-hero help-hero">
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
      <div class="wrap narrow">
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
          <a class="tile contact reveal" href="mailto:${SUPPORT}?subject=Shipyard%20support"><h3>Email support</h3><p>${SUPPORT}</p></a>
          <a class="tile contact reveal" href="https://discord.gg/hCWFPThfC" target="_blank" rel="noopener"><h3>Ask on Discord</h3><p>Chat with the community and the team.</p></a>
          <a class="tile contact reveal" href="https://x.com/shipyardsocials" target="_blank" rel="noopener"><h3>Message us on X</h3><p>@shipyardsocials</p></a>
        </div>
      </div>
    </section>
${foot}`;

fs.writeFileSync(path.join(root, 'index.html'), home);
fs.writeFileSync(path.join(root, 'download.html'), download);
fs.writeFileSync(path.join(root, 'help.html'), help);
console.log('website built: index.html, download.html, help.html');
