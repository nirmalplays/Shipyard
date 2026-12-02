# Shipyard

*Jobless together. Hired together.* Shipyard is a social network for developers, students and people between jobs. Members hang out, help each other, learn in Pods, build in squads, show their work and get hired.

One Expo codebase builds the Android app, the public website and a separate admin website. The backend is Supabase (Postgres, Auth, Realtime, Storage).

| | Where |
|---|---|
| Public website | https://shipyard-orcin.vercel.app |
| Admin website (admins only) | https://shipyard-admin-pi.vercel.app |
| Android app | `Shipyard-1.0.0.apk`: package `app.shipyard.community`, installs on any Android phone |
| Source | https://github.com/nirmalplays/Shipyard |

---

## Features

### Accounts and profiles
- Sign-up with email and password or Google, then onboarding: role, stack, experience, goal, city, college, guidelines, an age check and terms consent.
- The profile is a portfolio. The **Posts** tab comes first, followed by projects, wins, Rep level, badges and a "Ready to hire" status.
- Profile photo upload, bio and links. Privacy settings control who can DM you, who can send friend requests, online status, search visibility and whether your college is shown.
- Friend suggestions and follows. Blocking hides a member everywhere, including stories and ads.

### Feed, posts and stories
- A Home feed ranked by relevance, with a Following tab. Shipyard announcements are pinned first.
- Post types: text, code, links and ship logs. Posts can carry **up to 4 photos or 1 video**. You can edit your own posts (they show an "edited" label) and delete them.
- Comments, reactions, saves, and Threads (topic communities, like subreddits). **58 official Threads come built in**: one for every Skill Check topic (React, Flutter, Python, C++, Web3...) plus Vue, Angular, Svelte, Firebase, game dev, open source, show-and-tell, interview prep and careers. They are owned by @nirmalplays, and new topics get a Thread automatically. Members can still create their own.
- **Stories:** 24-hour photo or video stories, with a viewer that shows progress, a list of who viewed yours, and delete.
- **Sponsored and collab ads**, labelled "Sponsored". They only appear in the Home feed, at most every N posts.

### Chat and calls
- DMs, groups, squads and **The Pool**, a public chat everyone shares.
- Messages can include text, code snippets, polls, replies, reactions and @mentions. **Swipe right on a message to reply.** You can **delete a message for everyone** within 24 hours.
- **In-app voice and video calls** in DMs and groups, built on native WebRTC through LiveKit:
  - Incoming-call screen with Accept and Decline.
  - In the call: mute, camera on/off, flip camera, and speaker or earpiece.
  - Missed, declined and finished calls are logged in the chat.

### Learning
- **Topic Pods:** one Pod per topic (49 topics), run like a class.
  - Joining gives you a **random seat** in a Pod that has room: up to **50 active learners** (seen in the last 14 days). Inactive members keep their seat but don't count, and a Pod holds at most 150 people.
  - When every Pod for a topic is full, a new one opens. A nightly job frees seats after 45 days of inactivity and merges Pods that have gone quiet.
  - Each public Pod is mentored by an eligible member (Shipper/Expert level, strong in the topic, 300+ Rep) with up to 4 sub-mentors. Inactive mentors step down after 14 days and the next candidate takes over.
  - **Private Pods** are joined by invite code. The owner can remove members, change the code, transfer ownership or close the Pod.
- **Classes:** scheduled live sessions in a Pod, held in the same in-app call screen.
- **Skill Check and practice tests** (`/skill-check`): pick up to 3 of 49 topics (C, C++, JavaScript, TypeScript, Node.js, building APIs, WebSockets, HTML, CSS, Web3, system design, OS, networks, security, Docker, Rust, Go and more).
  - Every attempt is **written fresh by AI** (Groq, `gpt-oss-120b`) on the server.
  - A Skill Check is 20 questions in 40 minutes: hard multiple choice, written answers and coding tasks, graded against a rubric. Practice tests (12 questions) are open any time.
  - After submitting you can review every answer, with an explanation, the grader's feedback and a model answer.
  - A Skill Check sets your level (Explorer, Builder, Shipper, Expert), strengths and weak topics, and seats you in a Pod for each topic. Retake every 14 days.
  - Answers never reach the app before you submit. If the AI is unavailable, tests come from the stored bank, which grows with every AI-written question.

### Jobs, hackathons and career
- **Opportunities board:** jobs, internships, gigs, hackathons, hiring hackathons and bounties.
  - Filters for work mode, city and paid roles, plus "closing soon" and "matches my stack".
  - You can save and apply to listings, and track your applications.
- **Scam protection:**
  - New listings are risk-scored, and risky ones are held for admin review.
  - Reports hide a listing automatically.
  - When a listing is removed, everyone who applied or saved it is warned.
- **Career hub:** resume builder with peer review, mock interviews with volunteers, referrals, and the Interview Vault (real interview questions shared by members).
- **Internships page** (`/internships`): filters for work mode, your city, paid roles and closing in 7 days, plus "matches my stack". Sort by newest, closing first or best match, with the stipend shown on every card.
- **Featured page** (`/featured`), Unstop-style:
  - Pinned by Shipyard
  - Company hackathons
  - College hackathons & fests
  - Closing soon
  - Top internships

### Build and show
- **Squads:** find teammates, apply to open roles, and work in a squad workspace with chat, a task board, links and endorsements.
- **Ship it:** shipping a project awards Rep to every contributor, and the project gets its own page.
- **Got Hired** wall, wins with confetti, and leaderboards.

### Rewards and profile style (Discord-style)
- Rep, levels, login streaks, daily games, seasons and badges.
- Cosmetics, **20 or more in every slot**, many of them animated. **47 illustrated items** are hand-built vector art animated by Skia (`src/components/fx/illo`): avatar decorations that sit on the avatar (crown, cat ears, angel wings, devil horns, wizard hat, neon headphones, rubber duck, laurel, ringed planet...), scene nameplates and covers (neon city, outrun, firefly forest, ocean sunset, starship, hanami, terminal, alpine, deep sea, magma) and sprite profile effects (butterflies, rockets, coins, fireworks, lanterns...). Lists draw a still SVG frame, so only the profile and Customize use GPU canvases. **48 GPU items** are drawn live by Skia shaders: aurora, holographic foil, synthwave and inferno nameplates and covers; flame, neon, galaxy, glitch and frost avatar decorations; snow, embers, starfall and confetti profile effects; and fire, neon, chrome and gold-foil name styles. **Try anything on in Customize**, even locked items, before you equip it:
  - nameplates
  - avatar decorations (frames)
  - profile covers
  - profile effects (falling, rising, drifting and twinkling particles)
  - display-name styles
  - name colours
  - titles
  - banner colours
- **How they're earned:** shipping projects, getting hired, mentoring, streaks, helping others, games, seasons and the ambassador program.
- **"Shipyard Team" certified items** are granted only by admins. Admins own every item.

### Safety, enforced in the database
- Row-level security on every table. Every action that needs privileges goes through a server function.
- Auto-filters for slurs, spam phrases, link shorteners and WhatsApp/Telegram invites. Rate limits on messages, posts, comments, reports and calls.
- Report anything: posts, comments, messages, profiles, Threads and listings.
- **Strike ladder:** 1 is a warning, 2 is a 24-hour mute, 3 is a 7-day suspension, 4 is a ban.
- **Appeals:** an admin can reverse a decision, which restores the content and voids the strike.
- **IP bans** for spam rings. The server records which networks a member posts from.
- In-app account deletion. Groups and Threads the member led pass to someone else.

---

## Admin website

The admin console is a separate website: `EXPO_PUBLIC_ADMIN_SITE=1`. It never appears in the Android app or on the public website. Only accounts with `is_admin` can use it, and the database refuses admin actions from anyone else. Opening a member-app page on the admin site sends you back to the console.

| Section | What you can do |
|---|---|
| **Overview** | See what needs attention (open reports, appeals, listings to review), platform numbers and 14-day charts. |
| **Members** | Browse every account. Filter by new, active, reported, sanctioned, banned, admins and mods, mentors, or Pro. Sort and search by name, @handle, email or college. A member's record shows their email, sign-in method and last sign-in, and lets you:<br>â€¢ warn, strike, mute, suspend or ban<br>â€¢ reset their name, @handle, bio, photo or style<br>â€¢ change Pool mod or admin roles, grant Pro, or delete the account<br>â€¢ send them a message<br>â€¢ see their posts, comments, stories and listings, and remove any of them<br>â€¢ grant badges and certified items<br>â€¢ see their IPs and ban one<br>â€¢ read their strikes and full moderation history |
| **Reports queue / Appeals** | Act on reported content, grouped by item. Approve an appeal (which reverses the action) or reject it. |
| **Posts, Comments, Stories, Pool chat** | Browse and search, with filters for reported, last 24 h, media, pinned and removed. Pin a post, remove it (restorable), or delete it. Private DMs are not browsable. |
| **Threads, Learning Pods** | Clear a Thread's description or delete the Thread. Step down a Pod's mentor (the next one is found automatically) or close the Pod. |
| **Jobs & hackathons** | The review queue comes first. Approve, hide, verify the organisation, or remove a listing (the poster gets a strike and applicants are warned). |
| **Announcements** | Pinned Hiring, Hackathon, Announcement or Sponsored posts on everyone's Home, with up to 4 photos or a video and an optional notification to all members. |
| **Notifications** | Send a notification to everyone, a stack, a city, one member, or admins, with up to 4 photos or a video. |
| **Sponsored & collab ads** | Create a campaign with an advertiser, an optional creator partner, an image, a button, stack and city targeting, a duration and a frequency. Results show live (impressions, clicks, click-through rate), and you can pause, resume or end a campaign. |
| **Controls** | Switches that apply immediately to every client: new sign-ups, **read-only mode**, stories, calls and ads. Plus an **in-app banner** (info or warning) that updates live. |
| **Banned networks** | Ban or unban IP addresses, with an optional expiry. |
| **Audit log** | Every admin action, who took it and why. |

Make someone an admin: `npm run db:make-admin -- someone@example.com` (add `--revoke` to undo), or use **Make admin** on their record in the console.

---

## Run it locally

```bash
npm install
npm run web                                   # member app in the browser
EXPO_PUBLIC_ADMIN_SITE=1 npx expo start --web # admin console
npm run android                               # dev build on a device / emulator
```

`.env` holds the public Supabase URL and publishable key (`EXPO_PUBLIC_*`, which are bundled into the app). `.env.local` holds the server secrets and is git-ignored: `SUPABASE_DB_URL`, the LiveKit keys and the Google OAuth client. See `.env.example`. Never put a secret in an `EXPO_PUBLIC_*` variable.

## Database

Schema, RLS, functions and cron jobs live in `supabase/migrations/` (0001 onwards). Every file is idempotent.

```bash
node scripts/apply-migration.mjs 00NN_name.sql                       # apply ONE new migration (all or nothing)
npm run db:migrate                                                   # FRESH database only: runs every migration in order
```

Don't run `db:migrate` against the live database. Older migrations can't be re-applied on top of newer schema. Use `apply-migration.mjs` for each new file instead.

**Tests:** each suite runs inside a transaction that is always rolled back, using throwaway users.

```bash
node scripts/test-db.mjs
node scripts/tests/<suite>.test.mjs   # security, rewards, explore, opportunities, moderation, career, pods, calls, social, admin, control, assess
```

## Build the Android APK (Windows)

React Native's generated paths are long, so build from a short path:

```powershell
npx expo prebuild -p android --no-install
robocopy . C:\sy /MIR /XD dist dist-admin .expo node_modules\.cache /XF .env.local
cd C:\sy\android; .\gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64
```

The APK lands in `C:\sy\android\app\build\outputs\apk\release\`. For a JS-only change, copy `src\` to `C:\sy\src` and run `gradlew assembleRelease` again (incremental). The current APK is signed with a debug key: fine for sideloading, not for the Play Store. For a store build: `npx eas-cli@latest build -p android --profile production`.

## Deploy the AI test function (Supabase Edge Function)

```bash
npx supabase secrets set --env-file <file with GROQ_API_KEY=...> --remote=<project-ref> --yes
npx supabase functions deploy assess --remote=<project-ref> --use-api --yes
node scripts/tests/assess.test.mjs         # database side (rolled back)
npx deno run -A scripts/tests/assess-ai.ts # live generation + grading against Groq
```

## Deploy the websites (Vercel)

```bash
npx expo export -p web && node scripts/prepare-web-deploy.mjs                                                    # public site -> dist/
EXPO_PUBLIC_ADMIN_SITE=1 npx expo export -p web --output-dir dist-admin && node scripts/prepare-web-deploy.mjs dist-admin  # admin site
```

Deploy each folder with `vercel deploy --prod`. Scan the build for secrets before every upload.

## Before a public launch

- **Rotate** the Supabase database password, the service keys and the LiveKit secret. Some were shared in chat during development.
- **Push notifications:** add Firebase (`google-services.json`) and an Expo account. Until then, calls ring only while the app is open.
- **Payments for cosmetics:** needs a Razorpay account.
- **Legal review** of the Terms, Privacy Policy and Guidelines pages, and the Google OAuth branding page.
- **AI tests:** `GROQ_API_KEY` lives in the `assess` Edge Function's secrets (and `.env.local` for local tests). The free Groq tier allows 8,000 tokens a minute per model, about one test a minute. Move to a paid Groq tier before launch.
- **Code runner (later):** `JUDGE0_RAPIDAPI_KEY` goes in `.env.local` and stays server-side.

## Code layout

```
src/app/              screens (Expo Router); admin.tsx is the admin console shell
src/components/       shared UI; admin/ = console pages (members, content, controls); call/ = in-app calls
src/data/             store (demo + cloud), cloud.ts (Supabase adapter), social, calls, learning, rewards, moderation
src/lib/              supabase client, LiveKit setup, site flag
supabase/migrations/  schema, RLS, RPCs, realtime, cron
scripts/              migrate, apply-migration, admin tools, DB test suites
```
