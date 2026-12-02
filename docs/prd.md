# Dev Community App — PRD

Nov 28, 2026 · @Nirmal

## Overview

We are building one open community app for unemployed devs and students: everyone chats together in one Mega Pod, learns from mentors who were in their shoes, levels up through Learning Pods and live classes, plays daily games, builds in squads, and gets hired or paid. The goal is to be the ultimate entertainment and the ultimate productivity app for this group at the same time.

**Working name:** Shipyard (placeholder until the brand is chosen).

**One line:** WhatsApp + Discord + Reddit + LinkedIn games + a free bootcamp, for jobless devs, where helping others is how you rise.

**Mission:** the unemployed help the unemployed. Nobody is coming to save jobless devs, so they lift each other up, and everyone who makes it pulls the next person up. Tagline: *Jobless together. Hired together.*

**Platforms:** Web app and Android (Play Store) at launch, from one Expo codebase. iOS (App Store) ships later as a standalone release once the app has traction.

**How it is different:**

| Platform | What it does well | What it misses |
| --- | --- | --- |
| LinkedIn | Professional profile, jobs | Built for people who already have jobs; feels formal and dead for freshers |
| Unstop | Hackathons and hiring challenges | A place you visit to register and leave; no daily community, no team-finding |
| Discord | Live chat and voice | Not built for careers; no profile, no portfolio, no hiring |
| Reddit | Topic communities | Anonymous, no portfolio, no collaboration tools |
| **Shipyard** | All of the above in one place | Daily hangout + learning + squads + showcase + jobs, tied together by reputation |

**Positioning for students:** Unstop is where you apply. Shipyard is where you belong.

**The pitch (10 seconds):** Every other platform treats unemployed devs as job seekers; we treat them as a community. LinkedIn is for people who already made it, Unstop is for competitions, Discord has no career path. This is the only place where jobless devs hang out daily, help each other, build together, and get hired from what they've built.

**Why it's hard to copy:** features can be copied, the community can't. The moat is the people, the helping culture, and reputation data (who helped whom, who built what, who works well in a team) that grows every day.

**Look and feel:** Apple-inspired, light and friendly: thin type (no bold text), soft grey backgrounds, white rounded cards, system blue accent, iMessage-style chat, spring animations everywhere. **The app's own interface never uses emoji** (users may send them); icons, custom illustrations and licensed photos only.

**Companion doc:** the [Shipyard — UI, Motion & Community Spec](https://claude.ai/artifact/QKGSUseZF5UjNWy9CPGZot) holds the full design tokens, every animation and gesture, and the detailed rules for Pods, mentors, ranks, rewards, games and moderation. This PRD says what we build and when; the Spec says exactly how it looks and behaves.

## Problem and target users

Fresh grads apply to hundreds of jobs, get ghosted, build tutorial projects alone, and have nothing credible to show. Companies and small businesses don't trust fresher resumes and can't find juniors who can actually ship.

| Persona | Who they are | What they need from the app |
| --- | --- | --- |
| The Grinder | Final-year student or recent grad, job hunting | Motivation, a squad, real projects, interview practice, visibility |
| The Skilled-but-Stuck | Strong dev, still unemployed | A way to earn (mentoring, freelance), reputation, recognition |
| The Beginner | Early-year student or career switcher | Roadmaps, help with doubts, study circles, a friendly place to ask |
| The Builder | Has an idea, needs a team | Teammates, a workspace, a launch audience |
| The Small Business | Cafe, shop, clinic, local agency | Cheap, fast freelance work: websites, apps, automations |
| The Startup / Company (later) | Hiring interns and juniors | Talent found by projects, hosted hackathons, squads to hire |

## Goals and success metrics

The north-star metric is **members who got an outcome**: a hire, an interview, a paid gig, or a shipped squad project.

| Goal | Metric | Target for first 6 months (proposed) |
| --- | --- | --- |
| People come back daily | DAU / MAU | 25%+ |
| Active community | Weekly active users | 2,000+ |
| Collaboration happens | Squads formed / projects shipped | 150 squads, 50 shipped projects |
| People help each other | Help Desk answers, mentor sessions | 70% of questions answered within 24 hours |
| Real outcomes | Interviews, hires, paid gigs reported | 50 outcomes |
| Early revenue | Monthly revenue | First ₹50K month |

These targets are starting guesses to revise after the beta.

**Learning and community metrics (from v2)**

| Goal | Metric | Starting target |
| --- | --- | --- |
| People actually level up | Learners who move up one Skill level within 60 days | 30% |
| Learners become teachers | Members who become sub-mentors or mentors | 5% of active members |
| Classes really happen | Mentor reliability (classes delivered as scheduled) | 95%+ |
| Daily habit | Members who play at least one daily game | 40% of daily actives |
| No dead Pods | Pods meeting the health score | 90%+ |

## App structure

The app opens on Groups, because chat is the product: five bottom tabs (Groups, Feed, Learn, Build, Play), with the profile and friends one tap away on every screen. On the web app the same tabs sit in a left sidebar.

&#91;embedded content: screen map · 5 tabs + profile\]

In v1, Learn shows a teaser for Learning Pods and live classes, and Build shows Squads and projects only; Opportunities and the Elite circle arrive in later phases.

## Feature specs by module

The app has twelve modules. Priority maps to release: **P0** = v1 launch, **P1** = v2, **P2** = v3, **P3** = v4. Exact behaviour, numbers and animations for each are in the companion Spec.

### 1. Accounts, usernames, profile and friends

| Feature | What it does | Priority |
| --- | --- | --- |
| Sign up / log in | Email OTP, Google, GitHub; Sign in with Apple when iOS ships | P0 |
| Username | Unique @handle (3–20 chars), separate display name, change every 30 days, reserved handles | P0 |
| Onboarding | Pick stack, goal, batch, city, college, target role; ends in the Finding your Pod animation | P0 |
| Profile as portfolio | @handle, rank, title, banner, avatar frame, cover, projects, badges, Rep, streak, status tag | P0 |
| Friend requests | Send, accept, decline, cancel; friends see online status and DM freely | P0 |
| Follow | One-way follow for posts | P0 |
| Message requests | DMs from non-friends land in Requests to accept or ignore | P0 |
| Privacy settings | Who can DM, who can friend-request, online status, show in search, show college | P0 |
| Friend suggestions | From Pods, college, roadmap, mutual friends | P1 |
| Path to Elite card | Current rank, next rank, exact gap | P1 |
| GitHub import, shareable profile card | Pull repos; image card for LinkedIn and Instagram | P1 |

### 2. Mega Pod and the Pod system

| Feature | What it does | Priority |
| --- | --- | --- |
| The Pool (Mega Pod) | One live chat with every member; tags (Help, Wins, Memes, Jobs, Collab), threads, highlights, slow mode under load, welcome line for new members | P0 |
| Onboarding Pod | 8–12 people with the same signup choices; Captain; Finding your Pod animation (orbit, converge, "Found your Pod") | P0 |
| Open groups and rooms | Batch, stack, college groups auto-joined; anyone can create and join open rooms | P0 |
| Pod health and merging | Nightly score; quiet Pods get 7 days of nudges, then merge with a matching Pod (max 12 active); resting members after 14 days | P0 |
| Skill Pods | 8–12 people at the same Skill Check level in a stack | P1 |
| Learning Pods | Topic Pods with mentor and sub-mentors (see Learn) | P1 |
| Ranked Pods and Elite circle | See Ranks | P1 / P2 |
| Explore | Browse open rooms, Learning Pods, people, Threads | P0 |

### 3. Chat and media

| Feature | What it does | Priority |
| --- | --- | --- |
| DMs and group chats | iMessage-style bubbles, replies, reactions, mentions, read receipts, typing indicator | P0 |
| Photos and videos | Multi-select up to 10 photos; videos up to 3 min; compressed on device; full-screen viewer with swipe and zoom | P0 |
| Voice notes | Hold to record, slide to cancel or lock; waveform, speed control | P0 |
| Files, code, links, polls | PDFs and files up to 25 MB; highlighted code with copy; link previews; live polls | P0 |
| Stickers and GIFs | Custom dev sticker pack and GIF search (users' choice; the app's UI itself stays emoji-free) | P1 |
| Daily prompts bot | Daily question in every Pod and group; nudges quiet chats | P0 |
| Group streaks and celebrations | Group streak, confetti cards for wins, cheers | P0 |
| Captains | Trusted members who welcome newcomers and keep chats alive; welcome guarantee within 30 minutes | P0 |
| Chat to Squad | Turn a conversation into a squad in one tap | P0 |
| Voice hangouts | One-tap voice room from any group; Random Pair | P1 |
| Anonymous corner | Moderated space for rejections and burnout | P1 |

### 4. Feed and Threads

| Feature | What it does | Priority |
| --- | --- | --- |
| Feed: For you | Curated mix by stack, roadmap, Threads and follows; ranked on relevance, freshness and quality engagement (saves and Helpful count more than likes) | P0 |
| Feed: Following | People and Threads you follow, newest first | P0 |
| Feed: Live | Live classes, voice rooms, hackathons in progress, Pool highlights | P1 |
| Feed: Opportunities | Jobs, gigs, hackathons, bounties matched to you | P2 |
| Posts | Text, photos, carousels, short videos, code, polls, links, ship logs, wins, questions; save and share | P0 |
| Replies | Nested replies on any post or chat message | P0 |
| Threads (like subreddits) | Open topic pages that ANY member can create on any subject; every member can see, join, post and discuss in every Thread; Hot / New / Top sorting, flairs, rules; the creator and their chosen mods moderate it. Spam limit: 3 new Threads per person per day, account at least 24 hours old | P0 |
| Interview Experience Vault | Real interview questions by company | P1 |
| Got Hired wall | Celebration feed of hires and paid gigs | P0 |
| Dev Reels | 60-second build demos | P3 |

### 5. Learn: Skill Check, Learning Pods, live classes, roadmaps

| Feature | What it does | Priority |
| --- | --- | --- |
| Skill Check | Optional, nudged 10-question adaptive quiz per stack; gives a level (Explorer, Builder, Shipper, Expert) plus strengths and areas to strengthen; retake every 14 days | P1 |
| After-quiz questions | "Want a learning curve?" and "Want to mentor or sub-mentor?" | P1 |
| Learning Pods | One topic each, 1 mentor + 1–2 sub-mentors + up to 25 learners; open to browse and join by anyone; auto-created when 5 people wait on a topic and a mentor accepts; Pod B opens when full | P1 |
| Grind and marks | Weekly tasks, topic quizzes and mini projects, each scored; personal progress chart | P1 |
| Learner → sub-mentor ladder | Pass the topic test to be invited as sub-mentor, then mentor | P1 |
| Live classes | In-app video classes (camera, screen share, raise hand, chat, code panel); announced to everyone with that topic, not just the Pod; attend one class or join the Pod; reminders; recordings | P1 |
| Career roadmaps | Pick a target role; stages, skills, tasks, mentor review, weekly plan, milestone perks (free resume review, free mock interview, Ready to hire tag) | P1 |
| Help Desk | Ask a doubt; matching experts pinged; best answer marked | P1 |
| Study circles | Groups on the same roadmap stage | P2 |
| Kind but honest feedback | Name weak areas clearly with a next step; never shaming language (see Spec table) | P1 |

### 6. Mentors: program, ratings, Star Mentors, class accountability

| Feature | What it does | Priority |
| --- | --- | --- |
| Mentor ladder | Learner → sub-mentor → mentor → Gold Mentor → Master Mentor | P1 |
| Become a mentor | 5 visible steps: Shipper level, 300 Rep with 10 Helpful answers, a shipped project, conduct check, 2-week trial rated 4+ | P1 |
| Duties | Check in twice a week, answer routed questions, one review a week | P1 |
| Mentor perks | Title, badge, banner, Rep boost, free Pro, company visibility, certificate and recommendation letter, mentor-only room, priority access | P1 |
| Ratings | Attendees rate each class 1–5 with tags; monthly Pod mentor rating; private written feedback | P1 |
| Star Mentors | 4.7+ from 20+ ratings, 95%+ on time, 10+ learners levelled up in 90 days → Star badge, animated frame, spotlight, top placement, company workshops | P1 |
| Class delivery check | Automatic status per class (Delivered, Late start, Cut short, No-show, Empty class, Rescheduled, Late cancel) from video-room data | P1 |
| No-show handling | Auto-cancel after 20 min, notify and refund attendees, sub-mentor backup alert at 5 min | P1 |
| Reliability score | Share of classes delivered as scheduled, shown on the profile | P1 |
| Consequences ladder | Reminder → 7-day scheduling pause → mentor status paused and Pod handed over | P1 |
| Paid 1:1 sessions and paid classes | Mock interviews, reviews, special classes; mentor keeps 75% | P1 |
| Replays, Mentor Pro | Sell recordings; analytics and featured placement | P2 |

### 7. Ranks, Elite circle, Rep

| Feature | What it does | Priority |
| --- | --- | --- |
| Rep | Earned by helping, shipping, mentoring, endorsements; shown on profiles and to companies | P0 |
| Ranks | Bronze (take Skill Check) → Silver (Builder + 250 Rep) → Gold (Shipper + 1,000 Rep) → Elite (Expert in Elite test + 3,000 Rep + shipped project) | P1 |
| Ranked Pods | Pods of similar rank so strong devs push each other | P1 |
| Elite circle | Private group and voice room by topic; hackathon board with one-tap team formation; first look at company challenges and referrals; reviewed each season | P2 |
| Path to Elite | Exact gap to the next rank on every profile; weekly Level-up sessions by Elite members; Elite sponsorship of one Gold member a season | P1 |
| Seasons | 3-month seasons; season leaderboards reset, lifetime Rep never does; season-only rewards | P1 |

### 8. Play: daily games and leaderboards

| Feature | What it does | Priority |
| --- | --- | --- |
| Output | Pick what a code snippet prints | P0 |
| Spot the Bug | Tap the buggy line | P0 |
| Stackle | Guess the 5-letter tech word in 6 tries | P0 |
| Racks | Logic grid: one server per row, column and zone | P1 |
| Big-O Order | Drag snippets fastest to slowest | P1 |
| Commit Chain | Word ladder of tech terms | P1 |
| Pod Battle | Weekly live 10-question quiz, Pod vs Pod | P1 |
| Campus Cup | Monthly inter-college challenge | P2 |
| Points and game streaks | 10 points per solve + speed bonus; separate game streak | P0 |
| Leaderboards | Today, week, season; Everyone, My Pod, My college, Friends; server-checked answers, cheat flags | P0 |
| Share card | Image result card with drawn squares and logo (no emoji) | P0 |

### 9. Rewards, cosmetics and streaks

Every reward is earned by hitting a benchmark, never bought, so status always means something.

| Feature | What it does | Priority |
| --- | --- | --- |
| Daily login streak | One action a day keeps it; milestones at 7, 30, 100, 365 days unlock frames, covers, titles, banners; one free freeze a week | P0 |
| Badges | Drawn badges for achievements (First ship, Helper x25, Hackathon winner, Captain, Mentor, Made It) | P0 |
| Name banners | Styled strip behind the name (Mentor Gold, Ambassador Blue, Season Champion) | P1 |
| Avatar frames | Decorative ring around the profile picture; animated for top tiers | P1 |
| Profile covers | Discord-style header image or pattern | P1 |
| Name colours and titles | Subtle role colour in chats; title under the name | P1 |
| Leaderboards and rankings | Games, Rep, helpers, mentors, Learning Pods, colleges, ambassadors | P0 (games) / P1 (rest) |
| Mentor and ambassador tiers | Benchmark tables in the Spec (Sub-mentor to Master Mentor; Ambassador to Gold Ambassador) | P1 |

### 10. Build and Opportunities

| Feature | What it does | Priority |
| --- | --- | --- |
| Squad Finder and squads | Post roles needed, apply in one tap; squad chat, task board, squad page | P0 |
| Project pages | Screenshots, demo video, links, stack, who built what; endorsements | P0 |
| Idea Board | Post ideas, upvote, request to join | P1 |
| Hackathons | Companies, colleges, ambassadors or Shipyard run them: registration, team formation, live leaderboard, submissions, judging, demo day | P2 |
| Hiring hackathons and challenges | Company posts a real problem; top submissions get interviews | P2 |
| Jobs and internships | Verified companies; apply with profile; status tracking | P2 |
| Gigs | Members, small businesses and startups post paid work; individuals or squads send proposals | P2 |
| Bounties | Small paid tasks from companies and open-source maintainers | P2 |
| Referrals | Hired members post openings and refer members | P2 |
| Company pages and talent search | Verified badge, applicant dashboard, search by projects, skills, rank and mentoring record | P3 |
| Escrow, Hire a Squad, Startup Garage | Payments held until delivery; hire a proven team; help squads become startups | P3 |

### 11. Campus ambassadors

| Feature | What it does | Priority |
| --- | --- | --- |
| Application and selection | 1–3 per college, reviewed each season | P0 |
| Run the college group | Admin powers: pin, moderate, timeout up to 24 h, kick, slow mode, weekly theme | P0 |
| Host events | Workshops, mock interview nights, campus hackathons in Live; announced to the college group and The Pool | P1 |
| Invite codes and referral dashboard | 50 waitlist-skipping codes a season; signups and 14-day retention tracked | P0 |
| Verify students | Give the Verified student tick to members from their college | P1 |
| Campus leaderboard and Campus Cup | Inter-college rankings and monthly challenge | P2 |
| Benchmark tiers | Ambassador → Bronze (25 active referrals + 2 events) → Silver (75 + 5 events + top 20 college) → Gold (200 + 10 events + top 5 college) | P1 |
| Perks | Title, badge, free Pro, certificate and recommendation letter, merch, featured on socials, founder calls, priority internships, tier banners and frames | P0–P1 |
| Guardrails | Powers only in their own college group; abuse removes the role; monthly check-in | P0 |

### 12. Moderation and safety

| Feature | What it does | Priority |
| --- | --- | --- |
| Member tools | Report anything, block, mute, restrict, hide a post | P0 |
| Role-based powers | Captain, mentor and sub-mentor, Thread mod, campus ambassador, Pool mod, admin, each with only their listed powers | P0 |
| Automation | Word and slur filter, spam and scam-link detection, no links from new accounts for 24 h, image and video scanning, rate limits, raid protection, ban-evasion checks | P0 |
| Strike system | Warning → 24-hour mute → 7-day suspension → ban; severe harm goes straight to ban | P0 |
| Report queue and audit log | Reviewed within 24 hours; every mod action logged; one appeal per action | P0 |
| Company and gig verification | Verify before posting paid work; client ratings; scam reports | P2 |

## Reputation, XP, badges and seasons

Reputation (Rep) is what makes the app productive: useful actions earn Rep, and Rep is what companies, clients and squads see first. Posting and scrolling alone earn very little.

| Action | Rep earned (starting values) |
| --- | --- |
| Ship a squad project | +100 |
| Win or place in a sprint or hackathon | +150 / +75 |
| Answer marked best on Help Desk | +25 |
| Complete a mentor session or mock interview (with good rating) | +30 |
| Code or resume review accepted | +15 |
| Peer endorsement from a squadmate | +20 |
| Daily challenge solved | +5 |
| Post upvoted (capped per day) | +1 per upvote, max +20 a day |
| Content removed for spam or abuse | -50 |

**Levels and ranks:** Skill levels (Explorer, Builder, Shipper, Expert) come from the Skill Check. Ranks (Bronze, Silver, Gold, Elite) combine Skill level and Rep (see module 7). Daily-game points are separate from Rep: Rep is for helping and building, points are for play.

**More Rep sources:** teaching a live class (+30), a learner you mentor levels up (+50), Captain duties each week (+10), a referred member still active after 14 days (+10), Star Mentor month (+100).

**Badges:** Shipped 5 projects, 100 people helped, Hackathon winner, Captain, Mentor, Made It (hired alumni), 100-day streak, First gig, Got hired.

**Seasons:** every 3 months. Season leaderboards reset; lifetime Rep never does. Season-end badges and profile frames reward the top builders, mentors and squads.

**Rules:** caps on low-effort Rep (likes, posts), no Rep for self-votes or vote rings, and Rep is never sold.

## Key user flows

**Flow 1: First day (new user to first interaction in under 5 minutes)**

1. Download the app and sign up with Google or GitHub.
2. Onboarding: pick stack, level, goal and city.
3. Auto-placed into a Pod and 3–4 groups (batch, stack, college); a Captain welcomes them by name.
4. Prompt: introduce yourself in your Pod (name, stack, biggest struggle), with a template.
5. Land on Groups with replies already coming in, and a banner pointing to open squads that match your stack.

**Flow 2: Find a squad and build**

1. Open Squad Finder and filter by stack, idea type and time commitment.
2. Apply to a squad post in one tap (your profile is the application).
3. The squad owner accepts; you join the squad chat and task board.
4. The squad posts ship logs to the feed as they build.
5. Publish a project page; each member tags their role.
6. Squadmates endorse each other, and Rep goes to everyone.

**Flow 3: Get help**

1. Post a doubt on Help Desk with tags (React, auth).
2. Devs with matching skills and a high rep level are notified.
3. Answers come in; the asker marks the best one.
4. The helper earns Rep; the asker can tip, book a paid session, or follow them.

**Flow 4: Book a mock interview (paid)**

1. Browse mentors by topic, rating and price.
2. Pick a slot and pay through UPI or card.
3. Join the voice room at the slot time.
4. Both sides fill a feedback form; the mentor gets paid out after the session.

**Flow 5: Freelance gig (v3)**

1. A small business posts a gig with budget and deadline.
2. Devs or squads send proposals.
3. The client picks one and pays into escrow.
4. Work is delivered and approved; payment is released minus commission.
5. The project goes onto the dev's profile with a client review.

**Flow 6: Skill Check to Learning Pod**

1. On day 1 the app offers "Find your level, 3 minutes".
2. The user takes the adaptive quiz and gets a level plus strengths and areas to strengthen.
3. The app asks "Want a learning curve?"; on yes, it places them in Learning Pods for their weak topics (or a waitlist that opens a new Pod at 5 people).
4. If they're strong in a topic, it asks "Want to mentor or sub-mentor?"
5. The Finding your Pod animation plays and they land in the Learning Pod with the mentor's welcome.

**Flow 7: A mentor runs a live class**

1. The Flutter mentor of Learning Pod A schedules "State management, Thursday 8 PM".
2. Everyone with Flutter in their stack or roadmap is notified; the class shows in Learn and The Pool.
3. People tap Attend class or Join Pod A; reminders go out 1 hour and 5 minutes before.
4. The mentor goes live with camera and screen share; sub-mentors co-host.
5. The system marks the class Delivered; attendees rate it; recording and a 3-question check quiz are posted.

**Flow 8: Learner becomes a mentor**

1. The learner completes their Learning Pod tasks and passes the topic test.
2. They're invited to be a sub-mentor and assist the mentor.
3. The mentor checklist shows their progress to full mentor.
4. After the trial Pod rates them 4+, they become a mentor with perks.

**Flow 9: Campus ambassador**

1. A student applies to be ambassador for their college and is approved.
2. They get admin powers in the college group, 50 invite codes and a referral dashboard.
3. They run a mock interview night in Live and verify students.
4. At 25 active referrals and 2 events they reach Bronze and unlock the banner, free Pro and a certificate.

**Flow 10: Daily habit**

1. The user opens the app; the login streak ticks up.
2. They answer the daily prompt in their Pod, play Output, Spot the Bug and Stackle, and check their rank on the leaderboard.
3. They share their result card and drop into The Pool to chat.

## Release phases

v1 ships the community core (Mega Pod, Pods, chat with full media, feed, daily games, streaks, moderation) on the web and Google Play in about 12 weeks; v2 adds the learning engine (Skill Check, Learning Pods, live classes, mentors); iOS launches as a standalone App Store release in v3, and each phase starts only once the previous gate is met.

&#91;embedded content: release roadmap · 4 phases, each with a gate\]

**v1 build plan (12 weeks, solo or with one teammate)**

1. Week 1: name, brand, Figma screens in the Apple-style system (onboarding, Groups, The Pool, chat, feed, profile, games); landing page with waitlist live
2. Week 2: Expo project (Android + web), theme tokens and motion tokens, Supabase schema, auth, usernames, onboarding
3. Weeks 3–4: The Pool, Onboarding Pods, auto-placement, Finding your Pod animation, realtime chat
4. Week 5: full media in chat (photos, videos, voice notes, files, code, links, polls) with optimistic upload
5. Week 6: friends, follows, message requests, privacy settings, DMs, notifications, prompts bot, group streaks
6. Week 7: feed (For you, Following), posts, threads, Got Hired wall, celebrations
7. Week 8: daily games (Output, Spot the Bug, Stackle), points, leaderboards, login streak, badges
8. Week 9: Chat to Squad, Squad Finder, project pages, Pod health and merge job
9. Week 10: moderation toolkit (roles, filters, strikes, report queue, audit log), campus ambassador basics, invite codes, admin panel
10. Week 11: closed beta wave 1 (200–500 waitlist users), fix bugs, polish motion and speed
11. Week 12: Play Store release, web app public, wave 2 invites

**iOS later (v3):** the same Expo codebase builds the iPhone app. Before submitting: Apple Developer account ($99/year), Sign in with Apple, in-app purchase for group sessions and Pro, and an App Store review pass on moderation.

## Monetization plan

Year one runs on students paying small amounts for outcomes plus commission on small-business gigs; companies come later, once there is traction. The community itself stays free: chat, posts, Threads, the Pool and applying to anything are never paywalled.

| Stream | Who pays | Price (starting point) | Platform cut | Starts in |
| --- | --- | --- | --- | --- |
| Mock interviews | Students | ₹99–₹299 per session | \~30% (mentor keeps \~70%) | v2 |
| Resume / portfolio review | Students | ₹49–₹149 | \~30% | v2 |
| Paid mentor sessions | Students | Set by mentor | \~25–30% | v2 |
| Paid cohorts / guided sprints | Students | ₹299–₹999 for 3–4 weeks | 100% if run by us, \~30% if by a mentor | v2 |
| Pro membership | Students | ₹49–₹99 / month | 100% | v3 |
| Premium hackathons | Students | ₹49–₹99 entry, prize pool funded from entries | \~20–30% of pool | v3 |
| Verified skill badges | Students | ₹99–₹199 per test | 100% | v3 |
| Freelance gig commission | Clients (small businesses) | Gig budget | 10–15% | v3 |
| Startup-hosted hackathons | Startups | ₹10K–₹25K per event | 100% | v3 |
| Talent search / pay-per-hire | Companies | Subscription or per hire | 100% | v4 |
| College placement cohorts | Colleges | Per batch | 100% | v4 |

**How a mentor session makes money.** A skilled dev posts "React Interview Prep, live, Sunday 7 PM, ₹99, 50 seats". It is promoted in the feed, their groups and the Mentors list; students pay in the app; the session runs in an in-app room; the platform keeps its cut and pays the mentor weekly by UPI.

| Example: 40 seats sold at ₹99 | Amount |
| --- | --- |
| Total collected | ₹3,960 |
| Mentor share (75%) | ₹2,970 |
| Platform share (25%) | ₹990 |

On iOS, group sessions go through Apple's in-app purchase, so Apple's fee comes out of the platform share or the iOS price is set higher. Free sessions are always allowed; they grow the mentor's following and the app's crowd.

**Pro membership includes:** profile boost in search, see who viewed your profile, priority in squad matching, AI resume and portfolio builder, extra storage. Never: access to people, jobs or core features.

**Payments and store rules:**

- **Web app and Android:** Razorpay or Cashfree (UPI, cards) for sessions, reviews and gig payments. Check Google Play's billing policy before v2: digital items like Pro may need Play Billing inside the Android app, while the web app can always take Razorpay.
- **iOS (v3):** Apple allows other payment methods for real-time 1:1 services between two people (a 1:1 mock interview), with no Apple commission. Group or one-to-many live sessions, paid async Q&A, and digital perks like Pro must use Apple in-app purchase ([App Review Guidelines 3.1.3(d)](https://developer.apple.com/app-store/review/guidelines/)).
- **Payouts:** weekly UPI payouts to mentors and freelancers after the session or delivery is confirmed.

**Example year-one picture:** 5,000 users × 3% paying × \~₹150 average ≈ ₹22K a month, plus gig commission and a few small hackathons, gives roughly ₹50K–₹1L a month.

**Added revenue streams from the new features**

| Stream | Who pays | Platform share | Starts in |
| --- | --- | --- | --- |
| Paid live classes (beyond free Learning Pod classes) | Students | 25% (mentor keeps 75%) | v2 |
| Company-hosted hackathons and hiring hackathons | Companies, startups | Flat fee per event | v3 |
| Bounties | Companies, maintainers | 10% of bounty | v3 |
| Featured job and gig posts | Companies, clients | Flat fee | v3 |
| Sponsored daily games or Campus Cup | Dev-tool and laptop brands | Sponsorship | v4 |

**Rule on rewards:** status cosmetics (banners, frames, covers, titles, ranks) are earned only and never sold, so they keep their meaning. Pro gives convenience perks (profile boost, see who viewed you, AI resume builder, extra storage), never status.

## Growth plan: pulling in the crowd

The app grows through one loop: a stuck dev joins, the community helps them, they win, and their story brings in the next people. Everything below feeds that loop.

### Students

| Channel | What we do | When |
| --- | --- | --- |
| Waitlist launch | Landing page with referral links 4–6 weeks before launch; moving up the list gets earlier access | Before v1 |
| Invite-only waves | Open 200–500 people at a time so every group is busy; each member gets 3–5 invites | v1 |
| Campus ambassadors | 20–50 colleges, starting in Chennai and Tamil Nadu; title, badge, certificate, referral perks | From v1 |
| College clubs and placement cells | Free events with coding clubs, IEEE/ACM chapters and placement cells | From v1 |
| Build in public | Daily Threads, Instagram reels and LinkedIn posts: the jobless-dev journey, memes, community wins | Ongoing |
| Win stories | Every hire or paid gig becomes a post and a shareable in-app card | From v1 |
| Free pull events | Weekly mock interview nights, resume roasts, a monthly community hackathon | v1–v2 |
| Interview Experience Vault | Real questions per company; people join to read, then stay | v2 |
| Creator Threads | Dev YouTubers and tech Instagram creators get their own group for their followers | v2 |
| Referral rewards | Invite friends to unlock badges, themes or a month of Pro | v1–v3 |

### Startups and companies

Companies come for talent, so give value first and charge after the first hires.

1. **First 10 companies from our own network:** past agency clients and Chennai startup founders; small businesses start with freelance gigs.
2. **Free first:** free internship posts and free hackathons for early startups ("post your internship, get 50 strong applicants with real projects").
3. **Founders on stage:** AMAs and live talks; founders see the talent and some start hiring.
4. **Weekly talent spotlight:** "Top builders of the week" on LinkedIn, tagging startups.
5. **Case studies:** "Startup X hired 2 interns through us in 10 days" becomes the sales pitch.
6. **Then charge:** featured posts, sponsored hackathons, paid talent search.

### What brings people back every day

- **Daily games** with streaks and leaderboards (like LinkedIn's daily puzzles).
- **Login streak** milestones that unlock visible rewards.
- **Live classes** announced to the whole community: free, topic-based, a reason to show up at a set time.
- **The Pool** always busy, plus Pod prompts and celebrations.
- **Ambassador tiers** drive campus growth: Bronze, Silver and Gold benchmarks on active referrals and events.
- **Mentor ladder** turns learners into teachers, so the help supply grows with the community.

## Tech stack and architecture

One React Native codebase ships to both stores, backed by Supabase; anything heavy (voice, payments, push, video) uses a managed service, so a solo builder never runs servers.

&#91;embedded content: architecture · clients, Supabase, managed services\]

| Layer | Choice | Why |
| --- | --- | --- |
| App | React Native + Expo (TypeScript), Expo Router with web output (React Native Web) | You already know React; one codebase for web, Android and later iOS |
| UI | NativeWind (Tailwind) or Tamagui | Fast styling, consistent design system |
| State and data | TanStack Query + Supabase JS client | Caching, pagination, optimistic likes |
| Backend | Supabase: Auth, Postgres, Realtime, Storage, Edge Functions | Free tier to start; chat and presence built in |
| Voice (v2) | LiveKit Cloud (or Agora) | Managed voice rooms with a free tier |
| Payments (v2) | Razorpay or Cashfree; App Store / Play billing for Pro | UPI support in India |
| Push | Expo Notifications (FCM + APNs) | One API for both platforms |
| Media | Supabase Storage, Cloudinary for video later | Image resizing, video transcoding |
| Admin | Next.js web panel on Vercel | Moderation queue, Threads, users, payouts |
| Analytics and errors | PostHog, Sentry | Funnels, retention, crash reports |
| Builds and release | EAS Build + EAS Submit | Store builds without a Mac for Android; EAS builds iOS in the cloud |

**Store accounts:** Google Play costs a one-time $25 and is needed for v1; new personal Play accounts may have to run a closed test with real testers before production access, so start that early. The web app deploys to Vercel or Netlify at your domain. Apple Developer ($99 a year) is needed only for v3; Apple review usually takes a few days, and social apps get extra scrutiny on moderation. A separate Next.js landing page handles the waitlist and SEO.

**Added for the new features:** LiveKit video for live classes (camera, screen share, co-hosts, recordings) and its webhooks into Edge Functions for the class delivery check; scheduled Edge Functions (cron) for the nightly Pod health job, daily game rotation at midnight IST, streak checks and season resets; server-side answer checking for games; moderation services for text filtering and image and video scanning; Reanimated, Gesture Handler, Skia and Lottie for motion (full list in the Spec).

## Data model: core tables

Postgres (Supabase) tables for v1 and v2. Every table has `id` (uuid) and `created_at`; row-level security restricts reads and writes.

| Table | Key columns | Notes |
| --- | --- | --- |
| users | username, name, avatar\_url, bio, role, level, goal, city, college, status\_tag, rep, streak | One row per account |
| skills / user\_skills | skill name; user\_id, skill\_id, proficiency | Many-to-many |
| follows | follower\_id, following\_id | People follow people |
| threads (communities) | slug, name, description, icon, created\_by, is\_anonymous\_allowed | Reddit-style communities |
| thread\_members | thread\_id, user\_id, role (member, mod, owner) |  |
| posts | author\_id, thread\_id (nullable), type, body, media\[\], code, project\_id, is\_anonymous | Feed and Thread posts |
| comments | post\_id, author\_id, parent\_id, body | Threaded via parent\_id |
| reactions / votes | post\_id or comment\_id, user\_id, type or value |  |
| conversations | type (dm, group, squad), title | Chats |
| conversation\_members | conversation\_id, user\_id, last\_read\_at |  |
| messages | conversation\_id, sender\_id, type, body, media\_url | Realtime channel per conversation |
| squads | name, logo, description, owner\_id, status, conversation\_id | Each squad gets a chat |
| squad\_members | squad\_id, user\_id, role\_title |  |
| squad\_openings | squad\_id, role\_needed, skills\[\], commitment, status | Squad Finder posts |
| squad\_applications | opening\_id, user\_id, message, status |  |
| tasks | squad\_id, title, assignee\_id, status, due\_date | Squad task board |
| projects | squad\_id, title, description, media\[\], live\_url, repo\_url, stack\[\], launched\_at | Showcase pages |
| project\_contributors | project\_id, user\_id, role | Who built what |
| endorsements | from\_user\_id, to\_user\_id, squad\_id, text | Peer reviews |
| ideas / idea\_votes | author\_id, title, body, roles\_needed\[\] | Idea Board |
| help\_questions / help\_answers | tags\[\], body, best\_answer\_id | Help Desk (v2) |
| rooms | type (voice, pomodoro, stage), name, host\_id, is\_live | Pool Room (v2) |
| mentor\_profiles / bookings | topics\[\], price, slots; mentor\_id, student\_id, slot, status, payment\_id | Paid sessions (v2) |
| rep\_events | user\_id, action, points, ref\_id | Ledger behind every Rep change |
| badges / user\_badges | name, icon, rule; user\_id, badge\_id |  |
| reports | reporter\_id, target\_type, target\_id, reason, status | Moderation |
| blocks | blocker\_id, blocked\_id | Required for app store approval |
| notifications | user\_id, type, payload, read\_at |  |
| gigs / proposals / payments | v3 freelance tables | Escrow later |

**Added for the social-first v1, mentoring and growth**

| Table | Key columns | Notes |
| --- | --- | --- |
| conversations (extended) | kind (dm, pod, batch, stack, college, open, squad), auto\_join\_rule, level, theme | Groups and Pods live here |
| pods | conversation\_id, level, goal, max\_size | Matching job fills pods of 8–12 |
| group\_streaks | conversation\_id, current\_streak, best\_streak, last\_active\_date | Updated nightly |
| prompts / prompt\_posts | text, category; conversation\_id, prompt\_id, posted\_at | Daily prompts bot |
| captains | user\_id, conversation\_id, since | Captain role per group |
| wins | user\_id, type (interview, gig, job, shipped), text, verified | Got Hired wall and celebrations |
| invites | inviter\_id, code, used\_by, used\_at | Invite-only waves |
| waitlist | email, referral\_code, referred\_by, position, invited\_at | Pre-launch |
| mentor\_sessions | mentor\_id, title, type (1:1, group), starts\_at, price, seats, room\_id, status |  |
| session\_registrations | session\_id, user\_id, payment\_id, attended, rating |  |
| payments / payouts | user\_id, amount, gateway, status; mentor\_id, amount, upi\_id, paid\_at | Razorpay webhooks via Edge Functions |

**Added for usernames, learning, mentors, ranks, games, rewards and moderation**

| Table | Key columns | Notes |
| --- | --- | --- |
| users (extended) | username (unique), display\_name, handle\_changed\_at, rank, skill\_level, title, banner\_id, frame\_id, cover\_id, name\_color, login\_streak, last\_active\_at |  |
| friendships | requester\_id, addressee\_id, status (pending, accepted, declined), created\_at | Friend requests |
| message\_requests | from\_id, to\_id, conversation\_id, status | DMs from non-friends |
| privacy\_settings | user\_id, who\_can\_dm, who\_can\_friend, show\_online, searchable, show\_college |  |
| pods (extended) | kind (mega, onboarding, skill, learning, ranked, elite), topic, level, rank, mentor\_id, capacity, health\_score, status | One table for all Pod kinds |
| pod\_roles | pod\_id, user\_id, role (learner, sub\_mentor, mentor, captain) |  |
| topic\_waitlist | topic, user\_id, created\_at | Opens a Learning Pod at 5 |
| quizzes / quiz\_attempts | stack, questions; user\_id, score, level, strengths\[\], weak\_topics\[\], taken\_at | Skill Check and topic tests |
| tasks / task\_submissions | pod\_id, title, due; user\_id, score, reviewer\_id | Learning Pod grind and marks |
| roadmaps / roadmap\_progress | role, stages; user\_id, stage, completed\_at |  |
| classes / class\_sessions | pod\_id, mentor\_id, topic, scheduled\_start, minutes; host\_joined\_at, actual\_start, actual\_end, host\_talk\_seconds, status | Live classes and delivery check |
| class\_attendance / class\_ratings | session\_id, user\_id, minutes; stars, tags, feedback |  |
| mentor\_profiles (extended) | tier, rating, reliability, star\_until, paused\_until |  |
| ranks\_history | user\_id, season, rank | Seasons |
| games / game\_plays | type, date, puzzle; user\_id, solved, seconds, points, flagged | Daily games |
| leaderboards | scope (global, pod, college, friends), period, user\_id, score | Materialised nightly |
| cosmetics / user\_cosmetics | type (banner, frame, cover, title, color), rule; user\_id, cosmetic\_id, earned\_at, equipped | Earned only |
| ambassadors | user\_id, college, tier, season, invite\_codes\_left |  |
| opportunities | kind (hackathon, hiring\_hackathon, job, gig, bounty), company\_id, details, deadline |  |
| moderation\_actions / strikes / appeals | actor\_id, target, action, reason; user\_id, level; action\_id, status | Audit log |

## Trust, safety, moderation and app store requirements

Both stores reject social apps without moderation, so these ship in v1, not later.

- [ ] **Report** any post, comment, message, profile, Thread or room
- [ ] **Block** users (hides their content and stops DMs)
- [ ] **Community guidelines** shown at sign-up and linked in settings
- [ ] **Moderation queue** (admin panel) to review reports and act within 24 hours
- [ ] **Auto-filters** for slurs, spam links and repeated messages
- [ ] **Thread mods** with remove, pin, mute and ban tools
- [ ] **Account deletion** from inside the app (Apple requirement)
- [ ] **Sign in with Apple** on iOS if Google or GitHub login is offered
- [ ] **Privacy policy and terms** pages, linked in the store listings
- [ ] **Age gate**: 18+ only, or a clear policy for under-18 users
- [ ] **Rate limits** on posts, DMs and applications to stop spam
- [ ] **Verified companies and clients** before they can post paid gigs or jobs
- [ ] **Anonymous posts** still traceable by admins, and removable
- [ ] **Data protection**: follow India's DPDP Act (consent, data access and deletion requests)

* [ ] **Role-based moderation** for Captains, mentors, Thread mods, ambassadors and Pool mods, each limited to their own spaces
* [ ] **Strikes, audit log and appeals** for every moderation action
* [ ] **Class delivery check** so learners aren't left waiting on fake or missed classes; refunds for paid no-shows
* [ ] **Message requests and privacy settings** so "anyone can talk to anyone" doesn't become spam or harassment
* [ ] **Safe live video**: hosts can mute and remove; classes with minors not allowed (18+ app)

## Risks and open questions

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Empty app at launch | Social apps die if the first users see no activity | Seed from Students Pool Discord and Threads; invite-only beta of 100-300 people; staff-run weekly events |
| Too many features for one builder | v1 never ships | Strict P0 list; ship v1 in about 9 weeks, add one pillar per release |
| Spam and toxicity | Kills trust and blocks store approval | Moderation in v1, rate limits, Rep penalties, volunteer mods |
| Members leave after getting hired | Community shrinks as it succeeds | Alumni roles: mentor, referrer, paid mock interviewer |
| Students won't pay | Revenue stalls | Charge only for outcomes, price at ₹49–₹299, add gig commission early |
| Realtime costs grow | Chat and voice are expensive at scale | Supabase Realtime for chat; managed voice (LiveKit / Agora) with free-tier limits; cap room sizes |
| Payment rules in app stores | Rejection or forced 15–30% cut | Use in-app purchase for Pro; check rules for person-to-person services before v2 |

**Open questions**

- [ ] Final app name and brand
- [ ] India-only at launch, or global from day one?
- [ ] Students only, or open to all early-career devs (switchers, self-taught)?
- [ ] Solo build or with a co-founder (e.g. from Hozeh)?
- [ ] Who are the first 3 mentors and the first 5 small-business clients?

**Risks added by the new features**

| Risk | Mitigation |
| --- | --- |
| Scope is now very large | Ship strictly by phase: v1 is the community core only; learning engine in v2; work and iOS in v3 |
| Not enough good mentors early | Founder and early volunteers mentor first; strong perks; the learner-to-mentor ladder grows supply |
| A 1,000+ person Pool gets chaotic | Tags, threads, slow mode, highlights and Pool mods from day one |
| Video cost for live classes | LiveKit free tier first; cap class length and recording storage; paid classes cover costs later |
| Gaming the ranks, games or referrals | Server-side checks, cheat flags, 14-day active rule for referrals, seasonal reviews |

**New open questions**

- [ ] Who are the first 10 mentors and the first 5 Learning Pod topics?
- [ ] Which 10 colleges get campus ambassadors first?
- [ ] Should live classes be recorded by default?
- [ ] Final names for Pods, ranks and games before launch
