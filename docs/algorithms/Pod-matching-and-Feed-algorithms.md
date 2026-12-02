# Shipyard: Pod matching and Feed algorithms

How Shipyard puts every new member into a Pod, and how it ranks posts in the feed. Both run on the server (Supabase Postgres), so the results are the same on web, Android and iOS and cannot be changed from the app.

| | Where it lives |
|---|---|
| Pod matching | `supabase/migrations/0005_algorithms.sql`: `pod_candidates`, `match_pod`, `place_new_member` |
| For you feed | `supabase/migrations/0005_algorithms.sql`: `feed_for_you`, `feed_feedback_add`, table `feed_feedback` |
| Same feed formula in the app (demo and offline) | `src/data/feed.ts`: `rankForYou`, `redditHot`, `sortPosts` |
| Pod health and merging (nightly) | `supabase/migrations/0004_v1.sql`: `pod_health_job`, scheduled by pg_cron at 22:00 UTC |
| Tests | `scripts/test-db.mjs` (`npm run db:test`) |

---

## 1. Pod matching

### What a Pod is

A Pod is a small, private group chat of 8 to 12 people with the same goal and a similar level. It is each member's home base from day one. Every Pod has a Captain who welcomes new members.

### When it runs

Once, right after onboarding. The app calls `place_new_member()`, which calls `match_pod(user)` for the Pod and then adds the member to their batch, stack and college groups and to The Pool. If the person is already in a Pod, nothing changes. Later moves (merging quiet Pods, members who stop coming) are handled by the nightly Pod health job (section 3).

### Inputs (from onboarding)

- **Goal**: first job, internship, freelance gigs, just learning
- **Level**: beginner, intermediate, advanced
- **Stack**: up to 4 technologies (React, Flutter, Python...)
- **City** and **college** (college is optional)

### Step 1: hard rules (which Pods can be considered at all)

A Pod is a candidate only if:

1. It has the **same goal** as the new member.
2. Its level is **at most one step away** (a beginner can join a beginner or intermediate Pod, never an advanced one).
3. It has **fewer than 12 members** (the cap).
4. The person is not already in it.

### Step 2: score each candidate (0 to 100)

| Signal | Points | How it is calculated |
|---|---|---|
| Level | 25 or 10 | Same level 25; one step away 10 |
| Stack | 0 to 25 | 25 x (share of Pod members who share at least one stack item with you) |
| Place | 0 to 15 | 10 x (share of members in your city) + 5 if anyone is from your college |
| Activity | 0 to 15 | 15 x (Pod health score / 100). A new Pod counts as 60 |
| Size fit | 0 to 10 | 10 - 1.5 x distance from 8 active members (fills small Pods toward a healthy size) |
| Cohort | 0 or 5 | 5 if the Pod was created in the last 21 days (people who join together bond faster) |

"Active member" means seen in the last 14 days. Resting members still belong to the Pod but do not count toward size fit or health.

### Step 3: decide

- Take the highest-scoring Pod. Ties go to the smaller Pod, then the older one.
- If the best score is **30 or more**, join it.
- Otherwise **start a new Pod**: named `Pod #N · <goal>` (for example "Pod #14 · Job hunters"), with the member's goal and level. The next people with a similar profile are matched into it, so new Pods fill up quickly.

### Step 4: Captain and welcome

- If the Pod has a Captain, they greet the newcomer by first name ("Hey Priya! Welcome to the Pod. Introduce yourself: name, stack, and your biggest struggle right now.").
- If it has none, the active member with the most Rep becomes Captain. If that is the newcomer (they started the Pod), they are told they are the Captain.
- A system line "<name> joined" is posted, and a notification links to the Pod.

### Worked example

Priya: goal "first job", beginner, stack React and Node.js, Chennai.

| Pod | Level | Stack | Place | Activity | Size fit | Cohort | Total |
|---|---|---|---|---|---|---|---|
| A: beginner, 7 members, 5 use React, 4 in Chennai, health 80 | 25 | 17.9 | 5.7 | 12 | 8.5 | 5 | **74.1** |
| B: intermediate, 11 members, 2 use React, 1 in Chennai, health 40 | 10 | 4.5 | 0.9 | 6 | 5.5 | 0 | **26.9** |

Priya joins Pod A. If Pod A did not exist, Pod B scores under 30, so a new "Job hunters" Pod would be started for her.

The automated test creates a second member with the same profile as the first and checks they land in the same Pod (fit score 82 / 100 in the last run), and that a member with a different goal and level gets a different Pod.

### Why these weights

- **Goal is a hard rule** because people chasing a first job and people freelancing need different conversations.
- **Level is weighted most** (25) because a big skill gap is the main reason beginners go quiet.
- **Stack** (25) gives people something to talk about on day one.
- **Activity and size fit** stop us from sending newcomers into dead or overcrowded Pods.
- **Place** is light (15) because the batch and college groups already cover location.

### Tuning

Every weight is a number in `pod_candidates`, and the join threshold (30) is in `match_pod`. Change them in a new migration. The test `similar member joins the same Pod` guards the basic behaviour.

---

## 2. Feed ranking

### Tabs

| Tab | What it shows | Order |
|---|---|---|
| **Hot** on Home (the "For you" feed) | Everything from the last 30 days, personalised | For you score (below) |
| **New** | Same posts | Newest first |
| **Top** | Same posts | Most upvotes first |
| **Following** | People you follow and Threads you joined | Newest first |
| **Hot** on a Thread page | Posts in that Thread | Reddit hot formula (section 2.4), pinned first |

### 2.1 The For you score

```
score = (0.4 + relevance) x (1 + quality) x freshness x trust x diversity
```

Higher is better. The server returns the top 80 with a one-line reason that the app shows above the post ("FROM YOUR POD", "FROM T/FLUTTER", "MATCHES YOUR STACK", "POPULAR ON SHIPYARD").

**Relevance (0 to 1): is this for you?**

| Signal | Adds |
|---|---|
| Posted in a Thread you joined | 0.35 |
| From someone you follow | 0.30 |
| From someone in your Pod | 0.20 |
| Author shares your stack | up to 0.25 (share of your stack the author also uses) |
| Mentions your stack (Thread name, title or body) | 0.15 |
| Author is in your city | 0.05 |

Capped at 1. The 0.4 base means a great post from outside your circle can still reach you.

**Quality: is it good?**

```
quality = ln(1 + upvotes + 3 x saves + 4 x Helpful reactions + 2 x comments)
```

Saves and Helpful count more than plain upvotes (from the PRD: "saves and Helpful count more than likes"). The logarithm stops viral posts from burying everything else.

**Freshness: is it new?**

```
freshness = 1 / (hours since posted + 2) ^ 1.3
```

A post loses about half its weight in its first 2 to 3 hours and keeps sinking slowly after that. Posts older than 30 days are not considered.

**Trust: should we show it?**

- Author Rep gives a small boost: x (1 + 0.08 x ln(1 + Rep / 100)).
- Open reports demote: 1 or 2 reports x0.5, 3 or more x0.1. Removed posts are gone.
- "Show less from t/X" x0.3. "Show less from @user" x0.3.
- Your own posts x0.6 (you have already seen them).
- "Not interested" hides the post completely. Blocked authors never appear.

**Diversity: no one floods the feed**

After scoring, each extra post from the **same author** is multiplied by 0.7 (second post x0.7, third x0.49...). Each post after the second from the **same Thread** is multiplied by 0.85.

### 2.2 Worked example

Two posts, read by a React developer in Chennai who joined t/FirstJob:

| | Post 1: "Signed my first offer" in t/FirstJob, 2 h old, 1,200 upvotes, 14 saves, 2 comments, author Rep 900 | Post 2: "My Go notes", no Thread, 30 min old, 12 upvotes, author Rep 100 |
|---|---|---|
| Relevance | 0.35 (from a Thread you joined) | 0 (no Thread, not followed, different stack) |
| Quality | ln(1 + 1200 + 42 + 4) = 7.13 | ln(1 + 12) = 2.56 |
| Freshness | 1 / 4^1.3 = 0.165 | 1 / 2.5^1.3 = 0.304 |
| Trust | 1 + 0.08 x ln(10) = 1.18 | 1 + 0.08 x ln(2) = 1.06 |
| Score (x1000) | 0.75 x 8.13 x 0.165 x 1.18 x 1000 = **1,187** | 0.4 x 3.56 x 0.304 x 1.06 x 1000 = **459** |

The offer post ranks first. If the Go post gets a few saves and Helpful reactions in its first hour, it climbs quickly.

### 2.3 Feedback from the reader

The post menu has **Not interested**, **Show less from t/<Thread>** and **Show less from <user>**. They are saved in the `feed_feedback` table (each person can only see and change their own rows) and applied on the next refresh.

### 2.4 Thread pages: Reddit "hot"

```
hot = sign(score) x log10(max(|score|, 1)) + (posted_at_seconds - 1767225600) / 45000
```

Every 10x more votes is worth about 12.5 hours of newness. Pinned posts always come first. "Top" sorts by votes and "New" by time.

---

## 3. Pod health and merging (nightly)

Runs every night at 22:00 UTC (03:30 IST), as `pod_health_job()`.

1. Each Pod gets a health score from 0 to 100: half from how many different people posted in the last 7 days (6 or more = full marks), half from how many of those 7 days had any activity (all 7 = full marks).
2. A Pod under 40 is "quiet". The date it went quiet is recorded and the Pod gets a nudge prompt ("What's one thing you're stuck on right now?").
3. A Pod that stays quiet for 7 days is merged into another Pod with the same goal and level that is also quiet or small (under 8), as long as the combined Pod stays at 12 or fewer. The healthiest such partner is chosen. Members are told and the old Pod is retired.
4. Members inactive for 14 days count as "resting": they stay in the Pod but don't count toward size fit when matching.

The health score is also the "Activity" input to matching (section 1, step 2), so new members go to Pods that are alive.

---

## 4. Privacy and safety

- Matching and ranking run inside the database with the signed-in user's ID. The app cannot request someone else's feed or force a Pod.
- Blocked users never appear in your feed.
- Signals used are only what members entered at onboarding and their on-platform activity. No contacts, location tracking or third-party data.
