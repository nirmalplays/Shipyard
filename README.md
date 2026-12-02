# Shipyard

*Jobless together. Hired together.* A chat-first community app where unemployed devs and students hang out daily, help each other, build in squads, show their work and get hired. This is the v1 build of the PRD (`../Dev Community App — PRD.docx`).

One Expo codebase for web and Android (iOS later), backed by Supabase.

## Run it

```bash
npm install
npm run web        # browser
npm run android    # Expo Go / emulator
```

On the welcome screen, either **create an account** (Supabase) or tap **Explore the demo**. The demo runs on local data, and sample members reply automatically.

## Navigation

Feed first, chat one tap away, everything else behind it (LinkedIn / Instagram / WhatsApp pattern):

- **Phone:** Home (feed + stories) · Chats · ➕ Post · Jobs & Squads · More (Live, Hubs, Got Hired wall, settings). The header has search, notifications and a messages icon.
- **Desktop:** a LinkedIn-style top bar (Home, Chats, Opportunities, Live, Hubs, Notifications, Me) on every page, and a three-column Home with a profile card, the feed, and a Messaging panel plus open roles.

## Two modes

| | Demo | Cloud (Supabase) |
|---|---|---|
| Data | On the device (AsyncStorage) | Postgres + Realtime |
| Other members | Simulated replies | Real people, live |
| Sign-in | None | Email + password |

Both modes go through one store (`src/data/store.tsx`), so the screens don't know which one is active.

**Everything syncs to Supabase in cloud mode:** profiles, follows, auto-placement into a Pod and groups, group, squad and DM chat (realtime), reactions, polls, group streaks, the feed, comments, wins, squads (roles, applications, tasks, links, endorsements), project pages, Rep, reports, blocks, the waitlist, notifications and account deletion.

## Install on a phone

- **Any phone (PWA):** open the deployed site, then tap **Install app** on the welcome screen. On iPhone, use Share → Add to Home Screen. It opens full-screen from the home screen.
- **Android APK (already built):** `../Shipyard-0.1.0.apk` (arm64 phones + x86_64 emulators). Copy it to a phone and open it to install; Android will ask you to allow installs from that source. It is signed with the debug key, which is fine for testing but not for the Play Store.
- **Rebuilding the APK on this Windows PC:** the toolchain is installed (JDK 17 in `%LOCALAPPDATA%\Programs\Temurin`, Android SDK in `%LOCALAPPDATA%\Android\Sdk`, `JAVA_HOME`/`ANDROID_HOME` set) and Windows long paths are on. Build from a short path, because React Native's generated C++ paths are about 320 characters:
  ```powershell
  npx expo prebuild -p android --no-install
  robocopy . C:\sy /MIR /XD dist .expo /XF .env.local   # short build copy, without the DB password
  # C:\sy\android\local.properties needs: sdk.dir=...\Sdk and cmake.dir=...\Sdk\cmake\3.31.6 (ninja 1.12, long-path aware)
  cd C:\sy\android; .\gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
  ```
  The APK lands in `C:\sy\android\app\build\outputs\apk\release\`.
- **Cloud alternative:** `npx eas-cli@latest build -p android --profile preview` builds on Expo's servers (free Expo account).

## Deploy the web app (Vercel)

`vercel.json` is ready: the build runs `expo export --platform web` and outputs to `dist/`, with SPA rewrites and service-worker headers. The public Supabase URL and key come from `.env`.

## What's built (PRD P0 / v1)

- **Accounts:** sign-up, 5-step onboarding (role, stack, level, goal, city, college, guidelines, 18+ check), profile as portfolio, status tag, Rep levels.
- **Groups and Pods:** auto-placement into a Pod plus batch, stack and college groups. The server does this in the `place_new_member()` SQL function. Also: a Captain welcome by name, open groups (creating one requires Builder level), daily prompt bot, group streaks, Captain badges, and Chat to Squad.
- **Chat:** text, code snippets with highlighting, polls, replies, reactions, @mentions, stickers, voice note (sample), and wins with confetti.
- **Feed and DMs:** feed with text, code, link and ship-log posts; four reactions; comments; follow and suggested devs; DMs; notifications.
- **Build:** Squad Finder with filters and one-tap apply, squad workspace (chat, task board, links, roles, endorsements), ship-it flow that awards +100 Rep to every contributor, and project pages.
- **Showcase:** Got Hired wall with cheers.
- **Live and Hubs:** "coming soon" teasers with a waitlist.
- **Trust and safety:** report anything, block, guidelines at signup, in-app account deletion, RLS on every table, and server-side Rep rules (daily cap, no self-votes).

## Trust & safety

These are enforced in the database (`supabase/migrations/0003_safety.sql`), so no client can bypass them:

- **Auto-filters:** slurs and spam phrases (the `blocked_terms` table, whole-word match), shortened links and WhatsApp/Telegram invites, and over-long text. They cover messages, posts, comments, wins, profiles and applications.
- **Rate limits:** 20 messages a minute, 10 posts an hour, 10 comments a minute, 15 applications a day, 30 reports a day, and no repeating the same message three times in two minutes.
- **Refusals are visible:** a refused message or post is taken back in the app and a toast explains why.
- **Moderation queue:** admins get **More → Moderation queue**, which lists open reports with the content. **Remove** deletes the content, takes 50 Rep from its author and notifies them; **Dismiss** closes the report.
- **Making someone an admin:** `npm run db:make-admin -- you@example.com` (add `--revoke` to undo). Users can't make themselves admins.

## Database

```bash
npm run db:migrate   # applies supabase/migrations/*.sql and seeds the starter community (idempotent)
npm run db:test      # 28 checks of RLS, the RPCs and the safety rules, inside a rolled-back transaction
```

Both commands read `SUPABASE_DB_URL` from `.env.local`. See `.env.example`.

## Before launch

- **Rotate the Supabase secret key and database password.** Both were shared in a chat. The app needs neither: only the publishable key ships in the app.
- **Email confirmation:** this is on by default, so new users confirm by email, then sign in. Set a Site URL and redirect URLs in Supabase → Auth → URL Configuration.
- **Google / GitHub / email OTP login:** enable the providers in Supabase Auth, then add the buttons to `src/app/welcome.tsx`.
- **Not built yet:** push notifications (Expo Notifications), and real voice notes and media uploads (Supabase Storage).
- **Play Store release:** `npx eas-cli@latest build -p android --profile production` builds an .aab. Play Console closed testing takes time, so start it early.

## Layout

```
src/app/            screens (Expo Router)
src/components/     shared UI
src/data/           types, seed, store (demo + cloud), cloud.ts (Supabase adapter), placement, rep
src/lib/supabase.ts client
supabase/migrations schema, RLS, RPCs, realtime
scripts/            migrate + DB tests
```
