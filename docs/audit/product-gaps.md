# Shipyard: product and logic audit

30 Nov 2026 · Product lead review · Read-only audit, no code was changed.

**What I looked at:** `docs/prd.md`, `docs/ui-motion-spec.md`, `docs/design/DESIGN.md` plus the screens, `docs/algorithms/Pod-matching-and-Feed-algorithms.md`, every migration `0001`–`0007`, `src/data/*`, every screen in `src/app/`, and the components. The question each time was: does this work for a real signed-in user in **cloud mode**?

**Snapshot warning:** another developer was building the Learn tab while I worked. `src/app/(tabs)/learn.tsx`, `src/app/skill-check.tsx`, `src/app/learning/[id].tsx` and `src/data/learning.ts` all changed between 02:06 and 02:10. Learn rows below describe the code as of 02:10.

Status legend: **DONE** = works end to end on the real backend · **PARTIAL** = real, but pieces are missing · **MOCK** = the UI shows hard-coded, made-up or seed-only data in cloud mode · **MISSING** = nothing exists.

---

## 0. Top findings (read this first)

| # | Finding | Severity | Evidence |
|---|---|---|---|
| 1 | **Real users' Pods are filled with seed people who never reply.** A new Pod gets 7 `is_seed` profiles, and a seed "Captain" greets the user by name. The intro the user is nudged to send goes unanswered. That is deceptive, and it is the worst first impression we could give. Seeds also count as "active" forever, so health and size scores are skewed. | Critical | `0005_algorithms.sql` `match_pod` (seed insert "limit 7"), `0001_init.sql` `_place_in`, `0005` `is_active_member` (`is_seed or ...`) |
| 2 | **Hard-coded numbers in the UI.** `"Live · 8 PM"`, `comments.length + 30 going`, a made-up activity heatmap on every other user's profile, and a Thread "online" count derived from member count. These values were copied from the design mockups. | High | `RightRail.tsx:55,62`, `PostCard.tsx:289`, `profile/[id].tsx:51-57`, `thread/[id].tsx:29` |
| 3 | **Instant permanent ban for "Spam or scam".** `moderate()` marks a report severe when the reason matches `scam`. The app's own reason label is "Spam or scam", so every removal under it skips straight to strike level 4 (ban). | High | `0004_v1.sql` `moderate` lines 563-564, `Sheet.tsx:65` |
| 4 | **Rep farming.** `schedule_class` gives +30 Rep each time a class is *scheduled*, with no cap or rate limit and no `rep_events` row. A sub-mentor can farm Rep, top leaderboards and qualify as a mentor (300 Rep). Every schedule also notifies everyone with a matching stack and posts in The Pool, so the same call is a spam cannon. | High | `0006_learning.sql` `schedule_class` lines 382-393 |
| 5 | **Daily-game answers leak.** `game_plays` is readable by every signed-in user (`using (true)`) and includes `guesses`. Today's solved Stackle words and Output answers can be read, so the leaderboards can't be trusted. | High | `0004_v1.sql` policy `game_plays_read` |
| 6 | **Privacy settings only work in the client.** The app loads `profiles.select('*')` for every user, which includes `last_seen_at`, `college`, `city`, `banned`, `is_admin`. That happens even when the person turned off "show online", "show college" or "appear in search". `/search?people=1` lists people who opted out of search. | High | `cloud.ts:163`, `search.tsx:20-21`, `0001` `profiles_read` |
| 7 | **Fake titles.** `profiles.title` can be written by its owner (not in `protect_profile_fields`), so anyone can show "Flutter Mentor" or "Shipyard Team" under their name. That is an impersonation and scam vector. | High | `0004_v1.sql` `protect_profile_fields`, `cloud.ts profileRow` |
| 8 | **Anyone can turn on camera and screen share in a class.** The LiveKit token gives every attendee `canPublish: true`. Classes are open to the whole community, and the call opens in the external `meet.livekit.io` page with the token in the URL. Nothing stops zoom-bombing or abuse. | High | `0007_livekit.sql` lines 31-46, `learning.ts joinCall` |
| 9 | **Fake "made it" stories.** Wins are unverifiable, and seeded wins are inserted with `verified=true`. In a community of job seekers, invented "got hired" stories create false hope and pressure. | Medium | `scripts/migrate.mjs:131`, `0001` `wins_insert` |
| 10 | **Opportunities, push notifications, appeals UI, Thread mod UI, cosmetics, seasons, ambassadors: none exist.** Decision 2 ("anyone can post jobs") has no anti-scam layer at all. Job posts happen today as Pool messages tagged "Job". | High | No tables or screens; `cloud.ts:477` `appeal` is never called |
| 11 | **Every launch downloads everything.** All profiles, 1,500 messages, 200 posts and 1,000 comments, plus a realtime subscription to every message insert. On cheap Android phones and prepaid data this is slow and expensive, and it will not scale past a few hundred users. | Medium | `cloud.ts loadCloud`, `subscribe` |
| 12 | **Four overlapping level systems.** Rep levels (Rookie..Legend, including a "Mentor" level at 3,000 Rep), rep ranks (Rookie/Silver/Gold/Elite), Skill levels (Explorer..Expert) and the spec's Bronze..Elite. Users can't tell what anything means. | Medium | `rep.ts`, `0006` `submit_skill_check`, spec "Ranks" |

---

## 1. Feature matrix (cloud mode)

### 1.1 Accounts, profile, friends

| Feature | PRD | Status | Evidence | Missing / notes |
|---|---|---|---|---|
| Google sign-in | P0 | DONE | `store.tsx signInWithGoogle`, `auth-callback.tsx` | Nothing |
| Email + password | P0 | DONE | `store.tsx signUp/signIn`; confirmation is off | No email or phone verification, so creating sock-puppet accounts is trivial (matters for votes, reviews and job posts) |
| GitHub sign-in, Email OTP | P0 | MISSING | `welcome.tsx` has Google + email only | GitHub is the obvious one for devs |
| Username rules (3-20, reserved, 30-day change) | P0 | PARTIAL | `0004` `guard_handle`, `reserved_handles` | No UI to change the handle: Settings → Username opens `edit-profile.tsx`, which has no username field. The old handle is not held for 14 days |
| Onboarding (stack, goal, level, city, college) | P0 | PARTIAL | `onboarding.tsx` | **Batch year is not asked**, yet the batch group is hard-coded "2026 Grads – City" (`0005 place_new_member`). No target role (roadmap) |
| Finding your Pod animation | P0 | DONE (UI) | `onboarding.tsx Matching` | Merge animation (spec) missing |
| Profile / Builder card | P0 | PARTIAL | `profile/[id].tsx` | Activity heatmap is **MOCK** for others (`:51-57`); bio has a made-up fallback ("Building things that actually ship"); HELPED is counted only from loaded messages; no avatar photo, banner, frame or cover |
| Friend requests | P0 | DONE | `0004 send/respond_friend_request`, `inbox.tsx` Requests | Notification href `/friends` has no route |
| Follow | P0 | DONE | `cloud.follow`, `follows` RLS | Nothing |
| Message requests | P0 | DONE | `0004 open_dm` (`accepted`), `chat/[id].tsx` pending bar | The sender can keep messaging before acceptance (no cap) |
| Privacy settings | P0 | PARTIAL | `settings.tsx` → `profiles` columns | Enforced in the client only (finding 6) |
| Friend suggestions, Path to Elite, GitHub import, share card image | P1 | PARTIAL / MISSING | `profile/[id].tsx` Path to card is Rep-only; share is a text link | Suggestions, GitHub import and the image card are missing |
| Account deletion | Store req. | DONE | `0002 delete_my_account` | Deletes the user's messages in The Pool, which leaves gaps in threads (acceptable) |

### 1.2 The Pool and Pods

| Feature | PRD | Status | Evidence | Missing / notes |
|---|---|---|---|---|
| The Pool (one chat for everyone) | P0 | DONE | `0004` conversation `pool`, `join_pool_on_profile`, `chat/[id].tsx` | No "Best of today" highlights; nothing pinned at the top (daily prompt / weekly event); `@here` is not limited |
| Pool tags and filter chips | P0 | DONE | `messages.tag`, `chat/[id].tsx TAGS` | No auto-suggest tag |
| Pool threads (replies) | P0 | DONE | `messages.parent_id`, `count_reply`, `ThreadSheet` | No auto-move after 5 replies |
| Slow mode | P0 | DONE | `0004 guard_message` | Nothing |
| Online count | P0 | DONE (Pool/groups) / MOCK (Threads) | `online_count`, `heartbeat`; `thread/[id].tsx:29` is an estimate | Thread count is invented |
| Welcome line for new members | P0 | DONE | `join_pool_on_profile` | Tapping it to DM or wave isn't wired |
| Onboarding Pod matching | P0 | PARTIAL | `0005 match_pod/pod_candidates` | **Seed members injected into real Pods** (finding 1); Captain is a seed |
| Batch, stack and college groups auto-join | P0 | DONE | `0005 place_new_member` | Batch year is wrong (see onboarding) |
| Open groups (anyone creates) | P0 | PARTIAL | `0001 create_group` needs **250 Rep** | Contradicts the PRD ("anyone can create and join open rooms"); new users are blocked |
| Pod health + merge (nightly) | P0 | PARTIAL | `0004 pod_health_job`, pg_cron | Only works if pg_cron exists. No revive nudges to individuals, no merge animation, no "resting" rejoin, no split. Seeds inflate counts |
| Daily prompts bot | P0 | DONE (if pg_cron) | `daily_prompts_job` | Posts in every group every day: noisy |
| Group streaks | P0 | DONE | `bump_group_streak` trigger | Nothing |
| Captains (welcome guarantee in 30 min) | P0 | MOCK | The welcome message is inserted as if sent by a seed/captain profile at join time | No real Captain role flow or 30-minute guarantee |
| Skill Pods | P1 | DONE (backend) | `0006 _join_skill_pod` via `submit_skill_check` | No merging; one per user |
| Ranked Pods, Elite circle | P1/P2 | MISSING | none | Nothing exists |
| Explore (rooms, Learning Pods, people, Threads) | P0 | PARTIAL | `groups.tsx`, `search.tsx`, `threads.tsx` | Search is client-side over loaded data only |

### 1.3 Chat and media

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| DMs, group chats, replies, reactions | P0 | DONE | `chat.tsx`, `toggle_message_reaction` | Reaction set is emoji; no read receipts or typing indicator; can't delete or edit your own message from the UI |
| Photos / videos / voice notes / files | P0 | DONE | `chat.tsx` (ImagePicker, expo-audio), `chat-media` bucket | No on-device compression (spec 2048 px / 720p); 100 MB limit is heavy on Indian data plans; no scanning |
| Code snippets, polls | P0 | DONE | `CodeComposer`, `vote_poll` | Polls capped at 4 options (spec says 6) |
| Link previews | P0 | MISSING | none | Nothing exists |
| Chat to Squad | P0 | DONE | `squad/new.tsx?from=` | Nothing |
| Voice hangouts / video in chats | P1 | MOCK | `chat/[id].tsx:168-171` "coming soon" | The backend token (`conv_` rooms) exists in `0007` but isn't wired; no Random Pair |
| Stickers / GIFs, Anonymous corner | P1 | MISSING | none | Nothing exists |

### 1.4 Feed and Threads

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| For you ranking | P0 | DONE | `0005 feed_for_you`, `index.tsx` | Ranks only the 200 posts the client has loaded |
| Following, New, Top | P0 | DONE | `feed.ts sortPosts` | Nothing |
| Live feed | P1 | MOCK | `RightRail`, `PostCard` treat any post with a `live` flair as live ("Live · 8 PM") | Needs a real `feed_live` from classes, rooms and hackathons |
| Opportunities feed | P2 | MISSING | none | Nothing exists |
| Posts: text, code, link, question, ship log | P0 | PARTIAL | `compose.tsx` | No images, carousels, polls or video in posts; code language hard-coded `ts`; can't edit or delete your own post |
| Nested replies | P0 | PARTIAL | `comments.parent_id` exists | `cloud.comment` never sends `parent_id`, so replies are flat |
| Save, share, "not interested", show less | P0 | DONE | `save_post`, `feed_feedback_add` | Nothing |
| Threads: anyone creates, join, Hot/New/Top | P0 | DONE | `0004 create_thread`, `threads.tsx`, `thread/[id].tsx` | Wiki tab is empty; no flair picker |
| Thread mods (remove, pin, ban, make mod) | P0 | PARTIAL | `0004 thread_mod_action` | **No UI**, and the RPC isn't wrapped in `cloud.ts` |
| Got Hired wall | P0 | PARTIAL | `wins.tsx`, `toggle_win_cheer` | Unverified; seeded wins marked verified (finding 9) |
| Stories | (design) | REDUNDANT | `Stories.tsx` rebuilds posts and wins from the last 7 days | Same content as the feed in a second format |
| Interview Experience Vault | P1 | MISSING | none | Nothing exists |

### 1.5 Learn (in progress during the audit)

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| Skill Check (10 questions, level, strengths, weak topics, 14-day retake) | P1 | PARTIAL (new UI) | `0006 start/submit_skill_check`, `skill-check.tsx` (new), bank in `scripts/skill-bank.mjs` | 45 s per question is not enforced on the server. Unsubmitted attempts can be restarted endlessly (the lock is only set on submit), so a user can look questions up. Not adaptive |
| "Want a learning curve?" → Learning Pods | P1 | PARTIAL | `set_learning_curve`, `join_learning` | Waitlist → auto-open at 5 works only when the mentor condition is met; no Finding your Pod moment |
| "Want to mentor?" | P1 | PARTIAL | `offer_mentor` | The gate is too weak: 300 Rep + Shipper → instantly "mentor" with title; no conduct check, no trial, no rating gate (spec says 5 steps) |
| Learning Pods open to all, auto-split | P1 | PARTIAL | `learning_pods`, `learn.tsx`, `learning/[id].tsx` (new) | Pod B opens only via the waitlist path; mentor hand-over when a mentor leaves is missing |
| Live classes: schedule, announce to all, RSVP | P1 | PARTIAL | `schedule_class`, `rsvp_class`, `ClassCard` | No reminders (no push), no cancel or reschedule, no ratings, no delivery check, no recordings. **Farming and spam bug** (finding 4) |
| In-app class room (camera, screen share, raise hand, co-hosts) | P1 | PARTIAL | `0007 livekit_token`, `learning.ts joinCall` → external `meet.livekit.io` | Not in the app; no host controls; every attendee can publish (finding 8) |
| Grind: tasks, topic quizzes, marks, progress chart | P1 | MISSING | none | Nothing exists |
| Learner → sub-mentor ladder (topic test) | P1 | MISSING | sub-mentor comes from Skill Check strengths only | Nothing exists |
| Career roadmaps | P1 | MOCK → removed | The old `learn.tsx` had a hard-coded ROADMAP with stage = rep/400; the new screen drops it | No roadmap tables at all |
| Help Desk (routing, best answer +25) | P1 | MISSING | `question` post type only | Nothing exists |
| Mentor ratings, Star Mentors, reliability, no-show handling | P1 | MISSING | none | Nothing exists |

### 1.6 Play

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| Output, Spot the Bug, Stackle (server-checked, one try, midnight IST) | P0 | DONE | `0004 start_game/answer_game/stackle_guess`, `game/[type].tsx`, 60-day bank seeded by `migrate.mjs` | The bank runs out after 60 days unless migrate re-runs. **Answer leak** (finding 5). Cheat flag is only `< 3 s` |
| Points, game streak | P0 | DONE | `finish_game` | Nothing |
| Leaderboards (today / week / season × Everyone / Pod / College / Friends) | P0 | PARTIAL | `game_leaderboard`, `play.tsx` | The UI only offers "week"; no today/season toggle |
| "You beat X%" (computed) | P0 | DONE | `finish_game beat_pct` | Nothing |
| Share card image | P0 | MISSING | no share in `game/[type].tsx` | Nothing exists |
| Racks, Big-O, Commit Chain, Pod Battle, Campus Cup | P1/P2 | MISSING | none | Nothing exists |

### 1.7 Ranks, rewards, cosmetics

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| Rep ledger | P0 | PARTIAL | `add_rep`, `rep_events` | `schedule_class` bypasses the ledger; Rep events are not visible in the UI |
| Ranks (Bronze → Elite, skill + Rep) | P1 | MOCK | `rep.ts rankFor` is Rep-only, Rookie/Silver/Gold/Elite | Doesn't match the spec; there are two other level ladders |
| Daily login streak + freeze | P0 | DONE | `0004 heartbeat` | No milestone cosmetics (only badge text); no "restore by 3 games" |
| Badges | P0 | PARTIAL | `profiles.badges` text array | Only streak and Skill Check; no drawn badges, no First ship / Helper ×25 |
| Name banners, avatar frames, profile covers, name colours, titles | P1 | MISSING | no `cosmetics` tables | Nothing exists |
| Leaderboards for Rep, helpers, mentors, Pods, colleges, ambassadors | P1 | MISSING | none | Nothing exists |
| Seasons | P1 | MISSING | none | Nothing exists |
| Mentor / ambassador benchmark tiers, rewards only after benchmarks | P1 | MISSING | none | Nothing exists |
| Pro perks granted by rewards or admin (no payments) | Decision | MISSING | no `pro_until` | Nothing exists |

### 1.8 Build and Opportunities

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| Squad Finder, apply, accept, squad chat, task board, links | P0 | DONE | `0002` RPCs, `build.tsx`, `squad/[id].tsx` | Can't leave a squad or remove a member; openings never expire |
| Project pages, contributors, endorsements, ship → +100 Rep | P0 | DONE | `publish_project`, `endorse` | Solo "project" gives +100 Rep with no review, so it's farmable; no screenshots, demo video or media |
| Idea Board | P1 | MISSING | none | Nothing exists |
| Hackathons / hiring hackathons | P2 | MOCK | `build.tsx:214` "Coming soon" + waitlist | Nothing real |
| Jobs, internships, gigs, bounties, referrals | P2 | MISSING | none | **Decision: anyone can post**, so this needs anti-scam design (see 3.2) |
| Company pages, applicant dashboard, talent search | P3 | MISSING | none | Nothing exists |

### 1.9 Campus ambassadors

| Feature | PRD | Status | Evidence |
|---|---|---|---|
| Application, college-group admin powers, invite codes, referral dashboard, verify students, tiers, perks | P0–P1 | MISSING | Only a `waitlist.referral_code` column (`0001`); `chat_mod_action` knows captain / pool mod / admin only |

### 1.10 Moderation and safety

| Feature | PRD | Status | Evidence | Missing |
|---|---|---|---|---|
| Report, block | P0 | DONE | `reports`, `blocks`, sheets in chat, profile and post | No report targets for Thread, class, squad or opportunity |
| Word and slur filter, short-link and WhatsApp/Telegram invite block, rate limits, no links for 24 h | P0 | DONE | `0003 check_content`, `0004 guard_message` | No image scanning; no scam-domain list; no raid protection or ban-evasion checks |
| Strikes ladder, audit log | P0 | PARTIAL | `apply_strike`, `moderation_actions` | **Severity regex bug** (finding 3); `remove` on a user only clears the bio |
| Appeals | P0 | PARTIAL | `0004 appeal` RPC | **No UI**, yet `terms.tsx` promises users can appeal |
| Admin queue | P0 | DONE | `admin.tsx`, `moderation_queue` | No user lookup, sanctions, role grants or audit viewer |
| Role powers (Captain, Pool mod, Thread mod, ambassador, mentor) | P0 | PARTIAL | `chat_mod_action`; Thread mod has no UI; mentor and ambassador have none | Nothing more exists |
| Company / gig verification, scam reports | P2 | MISSING | none | Nothing exists |

### 1.11 Infrastructure

| Item | Status | Evidence |
|---|---|---|
| Push notifications | MISSING | No `expo-notifications` in `package.json`; Settings → Notifications toggles are only saved to AsyncStorage (`settings.tsx:105-111`), which misleads users |
| In-app notifications | PARTIAL | `notifications.tsx` renders `icon` as text, so it shows the words "video", "users", "flame", plus emoji from `0001`/`0002` (breaks the no-emoji rule). Dead links: `/learning/<id>` worked only after the new route; `/friends` has no route |
| Server-side search | MISSING | `search.tsx` filters the in-memory state |
| Pagination / scale | MISSING | `loadCloud` loads everything (finding 11) |
| Tests | PARTIAL | `scripts/test-db.mjs` is one shared file |

---

## 2. Every fake value in cloud mode

| Where | What the user sees | Real source to use instead |
|---|---|---|
| `RightRail.tsx:55` | "Live · 8 PM" on any post with a `live` flair | `classes.starts_at` |
| `RightRail.tsx:62` | `comments.length + 30` going | `count(class_rsvps)` |
| `PostCard.tsx:276,289` | "live class", "Live 8 PM" tag | Same as above, or drop the tag |
| `profile/[id].tsx:51-57` | A made-up activity heatmap for every other user | Server `activity_days(user)` RPC, or hide it |
| `profile/[id].tsx:152-154` | A made-up bio ("Building things that actually ship...") | Empty state: "No bio yet" |
| `thread/[id].tsx:29` | Online = global online × memberCount/50 | `online_count` per Thread members, or drop it |
| `0005 match_pod`, `0001 _place_in` | 7 seed "members" and a seed Captain greeting in a real user's Pod | Real people only; for small cohorts use a bot clearly labelled "Shipyard" |
| `migrate.mjs:131` | Seed wins flagged `verified=true` | `verified=false`, or don't seed wins in production |
| `migrate.mjs` (posts, threads, squads, projects) | Seed posts, Threads with 6 seed members, seed squads with open roles you can apply to (seed owners never answer) | Production seed: only Threads and prompts, no fake people or fake openings |
| `onboarding.tsx` (SEED_USERS import) | Matching animation shows seed avatars | OK if blurred; don't show seed names |
| `0005 place_new_member` | "2026 Grads – <city>" for everyone | Ask for the batch year |
| `settings.tsx` Notifications | Push toggles that do nothing | Server `notification_prefs` + real push |

---

## 3. Logic review for the target user (broke, job-hunting Indian students and devs)

### 3.1 Harmful or illogical: fix or remove (in priority order)

1. **Fake people and fake activity** (findings 1, 2, 9). A jobless user who posts an intro and hears nothing back, or sees fake hire stories, leaves and stops trusting us. *Remove all seed people from cloud production. Seed only Threads, prompts and the game bank.*
2. **Scams on open job posting** (decision: anyone can post). Indian job seekers are routinely hit by "registration fee", "training deposit", "laptop fee" and Telegram-task scams. Today the Pool `Job` tag is already an open, unmoderated job board. *Ship the Opportunities trust layer (WP-06) before promoting job posting; until then, add a banner on the Pool Job filter: "Shipyard never asks for money. Never pay to apply."*
3. **The moderation severity bug** bans people for ordinary spam (finding 3). Unfair, and it will generate angry appeals with no UI to file them.
4. **Mentor gate too weak** (`offer_mentor`): a 10-question quiz plus 300 Rep (farmable) makes someone a "Mentor" with a title that beginners trust. Combined with open DMs and future paid sessions, that is a grooming and scam risk. *Require all 5 spec steps, an admin approval for the first cohort, and keep the title server-only.*
5. **Live-class safety** (finding 8). Learners publish by default, the room lives outside the app, and there are no host mute or kick controls.
6. **Privacy leaks** (finding 6) plus **real name + city + college on every card** make doxxing easy. Women in particular will be harassed. *Enforce privacy on the server (a view or RPC), add "show city" and "display name = handle only", and keep `last_seen_at` private.*
7. **Streak pressure in a mental-health-sensitive group.** Login streak, game streak, group streak, "Your Pod has been quiet", "Your Pod misses you" (planned), plus a public activity heatmap. For unemployed users facing rejection, that can feel like guilt-tripping. *Keep streaks, but: auto-freeze, never shame copy, an option to hide the streak and heatmap, no "quiet" messages to individuals, celebrate return not loss. Soften the house rule "Answer one doubt for every one you ask": beginners can't.*
8. **Rep farming** in `schedule_class` (finding 4) and solo `publish_project` (+100 with no review). Rep is what "companies see first", so farmed Rep means misleading signals to recruiters.
9. **Group creation needs 250 Rep, but Threads need only 24 h.** The rules are inconsistent and newcomers are blocked. *One rule: account older than 24 h, max 3 a day.*
10. **Four level ladders** (finding 12). *Keep exactly two: Skill level (Explorer..Expert, from the quiz) and Rank (Bronze..Elite, skill + Rep). Delete `LEVELS` in `rep.ts` and rename the "Mentor" level.*
11. **Day-one noise.** Auto-joined into Pool + Pod + batch + stack + college (+ Skill Pod after the quiz), each with a daily bot prompt, means 5–6 unread chats on day one. *Auto-join Pool + Pod only; suggest the others as one-tap joins; one prompt a day in the Pod and The Pool only.*
12. **Stories duplicate the feed.** *Remove them, or make them real ephemeral "status" posts (e.g. "interviewing at X today").*
13. **Data cost.** Full-state downloads, 100 MB uploads and no media compression. *Paginate, compress, cap uploads at 25 MB on mobile data.*
14. **The Help Desk is missing, but the house rules demand helping.** There is no structured place where help is credited (best answer, +25).

### 3.2 Anti-scam rules for "anyone can post" opportunities (must ship together)

| Rule | Mechanism |
|---|---|
| A poster must have an account 7+ days old, a verified email or phone, and 50+ Rep, *or* be admin-verified as an org | Check inside `create_opportunity` |
| Never accept money from applicants | Server text filter (fee, deposit, registration charge, refundable, pay to apply, UPI ID patterns, Telegram/WhatsApp numbers); posts that trip it go to a quarantine queue |
| Apply inside Shipyard only | No external "DM me on WhatsApp"; an external apply URL only for verified orgs |
| A new poster's first 3 posts need approval | Status `pending_review`, visible to admins in the queue |
| Auto-hide at 3 reports from distinct accounts at least 7 days old | Trigger on `opportunity_reports` |
| Scam strike = ban the poster, auto-hide all their posts, notify applicants | Extend `moderate()` (owned by WP-09) |
| Labels | "Verified org", "Community post (unverified)", "Paid / unpaid / stipend ₹ range required" |
| A banner on every listing | "Shipyard never asks you to pay. Report anyone who does." |

### 3.3 What a platform like this obviously needs and doesn't have (in priority order)

| Priority | Missing capability | Why it matters for this user |
|---|---|---|
| P0 | **Push notifications** (class reminders, replies, friend requests, application status) | Without them there is no daily habit and classes are empty |
| P0 | **Opportunities board + application tracker** (Applied → Shortlisted → Interview → Offer / Rejected), including off-platform applications the user logs themselves | The core outcome metric; also replaces their messy spreadsheets |
| P0 | **Resume and portfolio**: PDF upload (private, shareable link), GitHub repos, projects with screenshots, a public `/@handle` page and an image share card | Students apply with it; recruiters land on it |
| P0 | **Real cold-start plan instead of seed people**: staff-run Pool events, larger first Pods, Pods merging into batch groups until 8 real members | Honest liveness |
| P0 | **Server-side search** (people, Threads, posts, opportunities) with privacy | Discovery |
| P1 | **Peer mock interviews** (free, matched by stack, using the LiveKit room, rubric feedback) | The #1 thing freshers can't get for free |
| P1 | **Referrals board** (hired alumni post "I can refer at X", with limits and cool-downs) | The highest-converting path into Indian tech jobs |
| P1 | **Interview Experience Vault** (company + role + rounds + questions, anonymous-to-public, traceable to admins) | A pull reason to join |
| P1 | **Help Desk** (question → matching-stack routing → best answer +25 Rep) | Turns "help first" into something visible and credited |
| P1 | **Resume review requests** (peer / mentor queue, +15 Rep) | Cheap, high value |
| P1 | **Appeals + transparency** ("why was I actioned", one appeal) | Already promised in the Terms |
| P2 | **Company onboarding** (org page, verification by domain email, posting tools, applicant dashboard) | Needed before companies post at scale |
| P2 | **Low-data mode** and Hindi/Tamil UI strings later | Matches the audience |

---

## 4. Build backlog: independent work packages

### 4.1 Conflict hotspots and the rules that avoid them

| Hotspot | Risk | Rule |
|---|---|---|
| `src/data/store.tsx`, `src/data/cloud.ts`, `src/data/types.ts` | Everyone wants to add state | **Owned by WP-02 only.** Every other package creates `src/data/<feature>.ts` with its own typed RPC wrappers and a `use<Feature>()` hook that fetches on focus (as `learning.ts` already does). Read the user from `useMe()`, call `actions.reloadCloud()` if memberships change. No package adds slices to `AppState`. |
| Realtime | Each feature wants live updates | WP-02 adds `src/data/realtime.ts` with `onTable(table, handler)` in Wave 0; packages register handlers from their own module |
| `src/app/_layout.tsx` (`APP_SCREENS`) | Every new route edits the same array | WP-01 pre-registers every planned route in Wave 0 (list in 4.3). Packages only create files |
| `src/components/NavBar.tsx` (Sidebar) | New entries | WP-01 adds Opportunities and Leaderboards entries in Wave 0. Phone tabs stay as they are; new areas are reached from Build, Learn, Play and Profile |
| `src/components/ui.tsx` (`Avatar`) | Cosmetics need frames | Don't edit `Avatar`. WP-07 adds `src/components/rewards/FramedAvatar.tsx`; screens adopt it in a final pass |
| `app.json`, `package.json` | LiveKit RN SDK + expo-notifications plugins | WP-05 (push) owns `app.json`; WP-04 (calls) sends its plugin block to WP-05 or merges last. Install with `npx expo install` only; both need a new dev build |
| `supabase/migrations` | Number clashes, and two packages redefining the same function | One reserved number per package (below). **A function or policy is owned by one package**; others must not `create or replace` it. Every migration must be idempotent, because `scripts/migrate.mjs` re-applies all files on every run and `0001` drops all public policies first |
| `scripts/test-db.mjs` | One shared file | WP-01 changes it to run every `scripts/tests/*.test.mjs`; each package adds its own file |
| `scripts/migrate.mjs` seeding | Fake people in production | WP-01 adds `SEED_MODE=prod|demo`; prod seeds only topics, prompts, games and Threads |

### 4.2 Migration numbers and function ownership

| No. | Package | Owns these functions / tables |
|---|---|---|
| 0008 | WP-01 Trust hotfix | `moderate`, `protect_profile_fields`, `schedule_class` (Rep part), `game_plays` policy, `match_pod`, `_place_in`, `is_active_member`, `public_profile` view or RPC |
| 0009 | WP-02 Data layer | `feed_page`, `messages_page`, `search_all` RPCs, indexes |
| 0010 | WP-03 Learn v2 | `classes` status columns, `cancel_class`, `reschedule_class`, `rate_class`, `topic_tasks`, `task_submissions`, `topic_tests`, `mentor_applications`; owns `offer_mentor`, `join_learning`, `_open_learning_pod` from now on |
| 0011 | WP-04 Live rooms | `livekit_token` (from now on), `class_sessions`, `class_attendance`, `room_events`; Edge Function `livekit-webhook` |
| 0012 | WP-05 Push | `push_tokens`, `notification_prefs`, `notify()` (replaces direct inserts), trigger → Edge Function `send-push` |
| 0013 | WP-06 Opportunities | `orgs`, `opportunities`, `opportunity_applications`, `opportunity_reports`, `create_opportunity`, `apply_opportunity`, `set_application_status`, `scam_terms` |
| 0014 | WP-07 Rewards and ranks | `cosmetics`, `user_cosmetics`, `seasons`, `rank_history`, `compute_rank`, `grant_pro`, `leaderboard(kind, period, scope)`; `profiles.pro_until`, `rank`, `equipped_*` |
| 0015 | WP-08 Ambassadors | `ambassador_applications`, `ambassadors`, `invite_codes`, `referrals`, `verify_student`, `ambassador_tier_job` |
| 0016 | WP-09 Moderation 2.0 | `appeals` review RPCs, `admin_user_action`, report targets (thread, class, opportunity, squad); owns `chat_mod_action` and `thread_mod_action` |
| 0017 | WP-10 Career toolkit | `resumes` bucket + table, `portfolio` fields, `mock_interview_requests`, `mock_interviews`, `interview_experiences`, `referral_offers` |
| 0018 | WP-11 Feed and Help Desk | `feed_live`, `post_media`, comment `parent_id` insert path, posts update/delete policies, `mark_best_answer`, `route_help_question` |
| 0019 | WP-12 Pods v2 | `match_pod`, `pod_health_job`, `create_group`, `place_new_member` (taken over from WP-01 after Wave 0) |

### 4.3 Work packages, in priority order

Sizes: S = 1–3 days, M = 1–2 weeks, L = 2–4 weeks for one developer.

#### Wave 0 (blocks everything; one developer each, start now)

**WP-01 Trust and truth hotfix**: Size M
- **Goal:** no fake people, no fake numbers, no exploitable Rep, no unfair bans; unblock parallel work.
- **Owns:** `supabase/migrations/0008_trust_hotfix.sql`, `src/components/RightRail.tsx`, `src/components/PostCard.tsx` (live tag only), `src/app/profile/[id].tsx` (heatmap and bio only), `src/app/thread/[id].tsx` (online only), `src/app/notifications.tsx`, `src/app/_layout.tsx`, `src/components/NavBar.tsx`, `scripts/migrate.mjs`, `scripts/test-db.mjs`.
- **Backend:** fix the severity regex (severe only for an explicit severe reason list, never "Spam"); add `title`, `skill_*`, `mentor_status`, `badges` to the protected fields; remove `+30` from `schedule_class` (WP-03 re-adds it on *delivery*); restrict `game_plays` select to own rows, with leaderboards via a SECURITY DEFINER RPC only; stop the `is_seed` insert in `match_pod` and `_place_in` and drop seeds from `is_active_member`; one-time cleanup removing seed members from Pods that contain real users; a `public_profiles` view honouring `show_online`, `show_college` and `searchable`.
- **App:** remove "+30 going" and "Live · 8 PM" (use a real class or hide); hide the heatmap for others until WP-02 ships `activity_days`; drop the invented bio and Thread online estimate; render notification `icon` names through lucide; pre-register routes `skill-check`, `learning/[id]`, `class/[id]`, `call/[room]`, `opportunities/index`, `opportunities/[id]`, `opportunities/new`, `applications`, `leaderboards`, `rewards`, `ambassador`, `appeals`, `admin/users`, `admin/audit`, `portfolio/[handle]`, `mock-interviews`, `vault`, `referrals`, `help`; Sidebar entries for Opportunities and Leaderboards.
- **Acceptance:** a new cloud signup lands in a Pod with no `is_seed` member; a report "Spam or scam" → remove → strike level = previous + 1, not 4; `update profiles set title='Mentor'` as `authenticated` leaves the title unchanged; selecting another user's `game_plays` returns 0 rows; `grep -r "+ 30\|8 PM" src` finds nothing; tests live in `scripts/tests/trust.test.mjs`.

**WP-02 Data layer and scale**: Size M
- **Goal:** fast cold start on cheap phones; one owner for the shared store.
- **Owns:** `src/data/store.tsx`, `src/data/cloud.ts`, `src/data/types.ts`, new `src/data/realtime.ts`, `0009_data_layer.sql`.
- **Backend:** paginated `messages_page(conv, before, limit)`, `feed_page(cursor)`, `search_all(q)` (respects `searchable`), an `activity_days(uid)` RPC; indexes.
- **App:** load only my conversations, the last 50 messages each, page older ones on scroll; load profiles lazily (by id batch); subscribe to realtime filtered by my conversation ids; send `parent_id` for comments; expose `onTable()`.
- **Acceptance:** cold start downloads < 500 KB for a user in 6 chats; the For you feed is paginated beyond 200 posts; search finds a user not in local state; an opted-out user never appears.

#### Wave 1 (parallel after Wave 0)

**WP-05 Push notifications**: Size M
- **Owns:** `src/data/push.ts`, `src/app/settings.tsx` (Notifications section), `app.json`, `package.json` (expo-notifications), `0012_push.sql`, `supabase/functions/send-push/`.
- **Backend:** `push_tokens`, `notification_prefs` (server), an `after insert on notifications` trigger → Edge Function → Expo Push (needs the Firebase project and `google-services.json`); quiet hours 23:00–08:00 IST; per-type caps (max 1 class announcement per user per day).
- **Acceptance:** an Android dev build gets a push for a friend request within 10 s; turning a type off in Settings stops it (checked on the server); no push between 23:00 and 08:00 except replies to the user.

**WP-03 Learn v2 (finish the in-progress Learn)**: Size L
- **Owns:** `src/app/(tabs)/learn.tsx`, `src/app/skill-check.tsx`, `src/app/learning/[id].tsx`, `src/app/class/[id].tsx`, `src/components/learn/*`, `src/data/learning.ts`, `0010_learn_v2.sql`.
- **Backend:** class cancel / reschedule (4-hour rule), max 3 community-wide announcements per host per week, ratings (1–5 + tags, visible after 5), weekly tasks and submissions with scores, topic test → sub-mentor invite, mentor application with the 5 spec steps (conduct quiz + 2-week trial + admin approve), server-enforced Skill Check timer (reject answers after `started_at + 10×45 s + grace`; one open attempt at a time).
- **Screens:** Skill Check result with "learning curve?" and "mentor?" prompts; Learning Pod page (mentor, sub-mentors, tasks, classes, ladder); schedule-class sheet; class detail with Attend class / Join Pod.
- **Acceptance:** 5 waitlisted users + an eligible mentor → Pod opens and all 5 are notified; a 4th announcement in a week is refused; rating opens only for attendees with 10+ minutes (needs WP-04 attendance; stub until then); a user can't become mentor without admin approval.

**WP-04 In-app live rooms (classes + chat calls)**: Size L
- **Owns:** `src/app/call/[room].tsx`, `src/components/call/*`, `src/data/calls.ts`, `0011_live_rooms.sql`, `supabase/functions/livekit-webhook/`; the two call buttons in `src/app/chat/[id].tsx` (header lines only).
- **Backend:** token tiers: hosts publish; attendees `canPublish=false` until a host grants it (raise hand via data channel); `roomAdmin` only for host and co-hosts; DM calls only between friends or accepted DMs; webhook writes `class_sessions` (host_joined_at, actual start/end, peak attendees, status) and `class_attendance`; no-show auto-cancel at +20 min with a sub-mentor alert at +5 min; +30 Rep on *Delivered* only.
- **Acceptance:** an attendee can't unmute until a host approves; a host can mute or remove; a class with no host by +20 min is `No-show` and attendees are notified; the call opens inside the app on Android and web (no `meet.livekit.io`).

**WP-06 Opportunities (anyone can post, scam-protected)**: Size L
- **Owns:** `src/app/(tabs)/build.tsx` (Hackathons/Opportunities tab), `src/app/opportunities/*`, `src/app/applications.tsx`, `src/components/opportunities/*`, `src/data/opportunities.ts`, `0013_opportunities.sql`.
- **Backend:** tables in 4.2; kinds: job, internship, gig, hackathon, hiring_hackathon, bounty, referral; required fields (pay or stipend range, location / remote, deadline, apply method); every rule in 3.2; apply with profile + optional resume (WP-10 link); status pipeline the poster sets; applicant-only notes; auto-expire at the deadline; hackathons with registration + team (link a squad) + submission URL.
- **Acceptance:** a post containing "registration fee" goes to `pending_review`, not public; a 2-day-old account can't post; 3 distinct reports auto-hide; an applicant sees status changes in `applications.tsx`; every listing shows the "never pay" banner; a poster sees an applicant list with builder cards.

**WP-09 Moderation 2.0**: Size M
- **Owns:** `src/app/admin.tsx`, `src/app/admin/*`, `src/app/appeals.tsx`, `src/components/moderation/*` (Thread mod sheet, consumed by `thread/[id].tsx` via a single import added by WP-01 in Wave 0), `src/data/moderation.ts`, `0016_moderation.sql`.
- **Backend:** appeal review (`uphold` / `overturn` restores content where possible), admin user actions (warn, mute, suspend, ban, grant Pool mod), report targets thread/class/opportunity/squad, audit log viewer RPC, scam-domain list.
- **Acceptance:** an actioned user files one appeal from Settings → it shows in the admin queue → overturn lifts the sanction; a Thread owner can pin, remove, ban and make mod from the Thread page; every action appears in the audit log.

**WP-10 Career toolkit (resume, portfolio, mock interviews, Vault, referrals)**: Size L (can split into 10a resume+portfolio M, 10b mock interviews M, 10c Vault+referrals S)
- **Owns:** `src/app/portfolio/[handle].tsx`, `src/app/mock-interviews.tsx`, `src/app/vault.tsx`, `src/app/referrals.tsx`, `src/components/career/*`, `src/data/career.ts`, `0017_career.sql`; one "Resume / Portfolio" button in `edit-profile.tsx`.
- **Backend:** private `resumes` bucket with signed share links; portfolio fields; mock-interview requests matched by stack and level, run via a WP-04 room, with a rubric feedback form and +30 Rep to the interviewer on a 4+ rating; Vault entries (company, role, rounds, questions, outcome; anonymous to the public, traceable to admins); referral offers (one active per company per user, max 5 referrals a month, "I was referred" confirmation).
- **Acceptance:** upload a PDF ≤ 5 MB → shareable link works signed-out and expires after 30 days; two users with the same stack get matched for a mock interview within the requested slot; the Vault is searchable by company.

#### Wave 2

**WP-07 Ranks, rewards, cosmetics, leaderboards, Pro perks**: Size L
- **Owns:** `src/app/leaderboards.tsx`, `src/app/rewards.tsx`, `src/components/rewards/*` (FramedAvatar, NameBanner, ProfileCover), `src/data/rewards.ts`, `src/data/rep.ts`, `0014_rewards.sql`; `src/app/(tabs)/play.tsx` (period toggle + share card).
- **Backend:** one rank model (Bronze..Elite = Skill level + Rep, spec table); cosmetics earned by benchmark only (streak 7/30/100/365, mentor tiers, Star Mentor, season top-N); `grant_pro(user, days, reason)` admin + automatic for active mentors and ambassadors; seasons (quarterly) with season leaderboards; leaderboards for Rep, helpers, mentors, colleges, Learning Pods.
- **Acceptance:** a 7-day streak unlocks the bronze frame, which can be equipped; a user can't equip a cosmetic they haven't earned (server check); Pro shows on the profile only when `pro_until > now()`; the season reset leaves lifetime Rep unchanged.

**WP-08 Campus ambassadors**: Size M
- **Owns:** `src/app/ambassador.tsx`, `src/components/ambassador/*`, `src/data/ambassadors.ts`, `0015_ambassadors.sql`.
- **Backend:** application → admin approve (max 3 per college); powers in their own college group only (extends WP-09's role check via a new `has_role(conv, 'ambassador')` helper owned here); 50 invite codes per season; referral counted active after 14 days; tier job (Bronze 25 + 2 events, etc.) that grants WP-07 cosmetics and Pro only on hitting the benchmark; verify-student tick.
- **Acceptance:** an ambassador can time out up to 24 h in their college group and nowhere else; the dashboard shows signups and 14-day-active counts; the Bronze banner appears only after 25 active referrals + 2 events.

**WP-11 Feed v2 and Help Desk**: Size M
- **Owns:** `src/app/(tabs)/index.tsx`, `src/app/compose.tsx`, `src/app/post/[id].tsx`, `src/app/help.tsx`, `src/components/PostCard.tsx` (after WP-01's change), `src/components/Stories.tsx` (remove or replace), `src/data/feed.ts`, `0018_feed_help.sql`.
- **Backend:** `feed_live` (live and upcoming classes, open voice rooms, running hackathons, top Pool messages today, new wins); post images and polls; edit/delete own posts; `mark_best_answer` (+25 Rep, ledgered); routing a question to 5 members with matching stack and Rep after 10 minutes without an answer (uses WP-05 notifications).
- **Acceptance:** the Live tab is empty when nothing is live (no fake cards); nested replies persist across reloads; a best answer gives +25 Rep exactly once; a routed question notifies at most 5 people.

**WP-12 Pods v2 (honest liveness)**: Size M
- **Owns:** `0019_pods_v2.sql` (takes over `match_pod` / `pod_health_job` after WP-01), `src/components/pods/*` (merge animation), `src/app/groups.tsx`.
- **Backend:** a Pod opens publicly only at 4+ real members (until then the user sees the batch group as home with an honest "your Pod is forming: 2 of 4" card); a real Captain is elected by activity; revive nudges; resting members; a split offer above 12 active; group creation rule = account older than 24 h, max 3 a day (replaces the 250 Rep rule in `create_group`); auto-join only Pool + Pod, other groups suggested.
- **Acceptance:** no user is ever in a Pod whose other members are all inactive for 14+ days; a merge sends one notification and shows the merge animation once; new users have at most 2 auto-joined chats.

### 4.4 Suggested sequencing

| Wave | Packages (parallel) | Exit gate |
|---|---|---|
| 0 | WP-01, WP-02 | No fake data in cloud mode; routes pre-registered; store split done |
| 1 | WP-05, WP-03, WP-04, WP-06, WP-09, WP-10 | Push works on an Android dev build; Opportunities live behind the trust rules; classes run inside the app |
| 2 | WP-07, WP-08, WP-11, WP-12 | Rewards only on benchmarks; Live feed real; Pods honest |

**Don't build yet:** paid sessions, escrow, Razorpay (per decision), Dev Reels, Campus Cup, Elite circle (needs ranks + traction first), Stories in their current form.
