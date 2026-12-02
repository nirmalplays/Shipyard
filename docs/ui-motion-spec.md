# Shipyard — UI, Motion & Community Spec (for Claude Code)

Nov 29, 2026 · @Nirmal

## Summary

Shipyard is one open community where every unemployed dev can talk to everyone, learn from mentors who were in their shoes, and play, build and get hired in the same app: the ultimate entertainment and the ultimate productivity, together. This spec tells Claude Code how the app should look, move and behave; it sits alongside the main PRD and overrides it on UI, motion, media, The Pool and Pods.

**The core idea in four lines**

1. **The Pool:** every member is in one big live chat with the whole community. 1,000 users means 1,000 people in one place.
2. **Pods:** Each member also gets an Onboarding Pod from their signup choices, a Skill Pod from their quiz level, and can join any open Learning Pod led by a mentor and sub-mentors. A Pod is a home base, never a wall: anyone can still DM anyone and join any open room.
3. **No dead Pods:** inactive Pods are merged automatically so every Pod stays alive.
4. **Learn by teaching:** chat, have fun, and swap skills. The person who knows React teaches you; you teach them what you know. No one loses hope.

**Look and feel:** Apple-inspired, light and friendly. Thin type, soft grey backgrounds, white rounded cards, system blue accent, iMessage-style bubbles, smooth spring motion everywhere.

**Scope of this spec:** design tokens, motion system, transitions, gestures, scroll effects, the Finding your Pod animation, micro-interactions, photo/video/voice/file sharing, The Pool, Pod health and merging, and implementation notes.

## Visual design system

Light mode is the default; dark mode follows the system setting using Apple's dark equivalents. Keep everything soft, thin and calm; colour is used sparingly for meaning.

**Colour tokens (light)**

| Token | Value | Use |
| --- | --- | --- |
| bg.grouped | #F2F2F7 | Screen background behind cards and lists |
| bg.card | #FFFFFF | Cards, list groups, chat screen background |
| bg.fill | #E9E9EB | Incoming chat bubbles, search field (#E3E3E8) |
| text.primary | #000000 | Main text |
| text.secondary | #6E6E73 | Subtitles, timestamps, section labels |
| separator | #C6C6C8 at 0.5 px | Row dividers, inset from the left |
| tint | #0071E3 | Buttons, outgoing bubbles, active tab, links (#0066CC for text links) |
| green | #34C759 | Online dots, Live badge, "Open to work" |
| orange | #FF9500 | Streak flame, "in voice" dot (text in orange uses #C93400) |
| tint.soft | #E5F0FF | Light blue chips (Captain, Turn into a Squad) |

**Typography:** system font stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif`. Apple devices show SF Pro; Android and web show Inter. Load Inter 300/400/500 only.

| Style | Size / line | Weight | Use |
| --- | --- | --- | --- |
| Large title | 34 / 41 | 300 (light) | Screen titles (Groups, Feed) |
| Title | 28 / 34 | 300 | Profile name, sheet titles |
| Title 2 | 22 / 28 | 300 | Daily prompt, card headings |
| Body | 17 / 22 | 400 | Messages, row titles |
| Subhead | 15 / 20 | 400 | Row subtitles |
| Footnote | 13 / 18 | 400 | Section labels (uppercase), meta |
| Caption | 12 / 16 | 400 | Sender names, timestamps |
| Tab label | 10 / 12 | 400 | Tab bar |

Rule: never use bold (600+) for text. Weight 500 only for small buttons and badge labels.

**Shape and spacing:** 4-pt grid; screen side padding 16; card radius 14; bubble radius 18; chips fully rounded; buttons 50 px tall (primary) or 36 px (pill); touch targets at least 44 × 44.

**Icons:** thin outline icons, 1.6 px stroke, rounded caps (SF Symbols style; use `lucide-react-native` with strokeWidth 1.6). Active tab icon switches to the filled version in tint.

**Avatars:** pastel circle with initials in a darker shade of the same hue, or the user's photo. Online = green dot with a 3 px ring in the background colour.

**No emoji in the app itself (strict rule).** The app's own interface never uses emoji: not in buttons, labels, badges, empty states, notifications, bot messages, onboarding, games or marketing screens. Use the thin outline icon set, custom-drawn illustrations and badges, or high-quality licensed photos instead. Users can still type and send emoji in their own messages and reactions; that's their content, not the app's.

## Motion system

Every movement is a spring, interruptible, and under 400 ms unless it is a celebration or the Pod-finding moment. Motion explains where things came from and where they went; it never makes the user wait.

**Principles**

- **Physical:** springs, not linear tweens. Things settle, they don't stop dead.
- **Interruptible:** a user can grab, swipe or tap mid-animation; the animation follows the finger.
- **Continuous:** elements move from where they were (a tapped avatar grows into the profile; a tapped photo grows into full screen).
- **Quiet by default, loud for wins:** everyday motion is subtle; confetti, haptics and bigger motion are saved for wins, streaks and the Pod match.
- **Respect Reduce Motion:** when the OS setting is on, replace movement with 150 ms cross-fades and turn off parallax, confetti and looping motion.

**Tokens**

| Token | Value | Used for |
| --- | --- | --- |
| duration.instant | 100 ms | Pressed state, toggle tick |
| duration.fast | 200 ms | Fades, chip select, badge pop |
| duration.base | 300 ms | Page push, sheet open, list item enter |
| duration.slow | 450 ms | Large shared-element moves, celebration cards |
| spring.default | damping 20, stiffness 220, mass 1 | Most moves (push, sheets, bubbles) |
| spring.snappy | damping 18, stiffness 320 | Buttons, chips, reactions |
| spring.bouncy | damping 10, stiffness 180 | Wins, badges, Pod match finale |
| spring.gentle | damping 26, stiffness 140 | Large title collapse, background moves |
| ease.standard | cubic-bezier(0.2, 0.0, 0.0, 1.0) | Fades and opacity only |
| press.scale | 0.97 | Any tappable card or button while pressed |
| stagger | 30 ms per item, max 8 items | Lists appearing |

Spring values are react-native-reanimated `withSpring` config; tune by eye on a real phone.

## Page-to-page transitions

Navigation should feel like iOS: pushed screens slide in from the right, sheets rise from the bottom, and anything the user tapped grows into its next screen.

| Transition | When | Motion |
| --- | --- | --- |
| Push | Groups → chat, list → detail | New screen slides in from right (100% → 0), old screen shifts left 30% and dims to 90%; spring.default; native stack on mobile |
| Pop / swipe back | Back button or edge swipe | Reverse of push; follows the finger from the left edge; release past 35% or fast flick completes it |
| Modal sheet | New post, create group, media picker, profile of someone else | Slides up with spring.default; background scales to 0.94 with 10 px top radius (iOS card style); drag handle; swipe down to dismiss |
| Tab switch | Bottom tab bar | Cross-fade 150 ms plus 8 px upward slide of the new content; no horizontal slide |
| Shared element | Avatar → profile, photo → full-screen viewer, project card → project page | The tapped element morphs (position, size, radius) into its place on the next screen in 300–450 ms; the rest fades in behind it |
| Onboarding steps | Step 1 → 4 | Content slides left 40 px and fades; progress dots fill with spring.snappy |
| Into the app | After "Say hi to your Pod" | Pod screen zooms out to 0.92 and fades as Groups home fades up from 1.04 to 1 |

Web: same ideas with lighter motion. Route changes cross-fade at 150 ms, side panels slide 16 px, modals scale from 0.96. No full-page slides on desktop.

## Swipes and gestures

Every common action has a one-thumb gesture, and every gesture has a visible button too (gestures are shortcuts, never the only way).

| Gesture | Where | Behaviour |
| --- | --- | --- |
| Swipe right on a message | Any chat | Bubble follows the finger up to 60 px, a reply arrow fades in; past 50 px light haptic + reply bar opens with the quoted message |
| Swipe left on a message | Any chat | Reveals the timestamp column (like iMessage) |
| Long-press a message | Any chat | Bubble lifts (scale 1.03, shadow), background blurs, reaction bar springs in above (Helpful, Ship it, Fire, Laugh, Heart, +), action menu below (Reply, Copy, Turn into Squad, Report) |
| Double-tap a message | Any chat | Adds Helpful reaction with a small pop |
| Swipe left on a group row | Groups list | Reveals Mute (grey) and Leave (red) actions; full swipe = Mute |
| Swipe right on a group row | Groups list | Mark read / unread (blue) |
| Pull to refresh | Feed, Explore, Groups | Spinner stretches with pull, light haptic at trigger point |
| Edge swipe back | Any pushed screen | Interactive pop (see transitions) |
| Drag down a sheet | Any modal sheet | Sheet follows the finger; release past 30% or fast flick dismisses |
| Swipe between media | Photo / video viewer | Horizontal paging; swipe down to close (image shrinks back to its bubble) |
| Pinch / double-tap | Photo viewer | Zoom up to 3x |
| Hold the mic button | Chat input | Records a voice note; slide left to cancel, slide up to lock hands-free |
| Swipe on the Pod reveal cards | Finding your Pod finale | Swipe through Pod members' mini profiles |

## Scroll animations

Scrolling should feel native and alive, with headers that react to scroll and lists that load without jumps.

| Effect | Where | Behaviour |
| --- | --- | --- |
| Large title collapse | Groups, Feed, Explore, Profile | 34 pt title shrinks into a 17 pt centred nav title as you scroll 0–52 px; nav bar background fades from clear to translucent blur with a hairline |
| Over-scroll stretch | Large titles | Pulling down past the top scales the title up to 1.1 from its left edge |
| Online row | Groups home | Horizontal scroll with snap; avatars scale 0.95 → 1 as they enter |
| List enter | First load of any list | Rows fade up 8 px with 30 ms stagger (first 8 rows only) |
| New item arrives | Feed, Groups | New row slides in from the top with spring.default; other rows shift down smoothly (layout animation) |
| Chat load | Opening a chat | Opens at the latest message with no visible scroll jump; older messages load on scroll up with a small spinner at top |
| Sticky date pill | Chat | "Today", "Yesterday" pill sticks to the top while scrolling, fades out 1 s after scrolling stops |
| Jump to latest | Chat | When scrolled up, a round down-arrow button (with unread count) springs in at bottom right; tap scrolls smoothly to bottom |
| Profile parallax | Profile | Avatar moves at 0.5x scroll speed and shrinks to 0.6; name moves into the nav bar |
| Tab bar | All main tabs | Stays visible (iOS style); background becomes translucent blur once content scrolls under it |
| Skeletons | Any loading list | Soft grey shapes with a slow shimmer (1.2 s), replaced by a 150 ms cross-fade |

Use a virtualised list (FlashList) for chat, feed and The Pool so scrolling stays at 60 fps with thousands of messages.

## Finding your Pod animation

The match plays as a short, joyful story of about 4.5 seconds: many people orbit, the right ones are pulled toward you, they converge into one Pod, and the screen says "Found your Pod". It runs after onboarding and again whenever a user is moved into a merged Pod.

**Storyboard**

| Phase | Time | What the user sees | Motion details |
| --- | --- | --- | --- |
| 1. Gather | 0.0–0.8 s | Soft grey screen. 24–30 small avatar circles (real community members, blurred initials for privacy) fade in on 3 rings around the centre. Text: "Finding your people…" | Circles fade + scale 0.6 → 1, 20 ms stagger. Rings at radius 70, 120, 170 px |
| 2. Orbit | 0.8–2.2 s | Rings rotate slowly in alternating directions; the user's own avatar pulses in the centre | Ring rotation 18°/s inner, 12°/s middle (reverse), 8°/s outer; centre avatar scale 1 ↔ 1.06 breathing every 1.2 s. Matching request runs in the background |
| 3. Select | 2.2–2.9 s | 9–11 of the circles glow blue (your Pod members); the rest fade to 20% and drift outward | Chosen circles get a 2 px tint ring and scale to 1.15; others opacity → 0.2 and radius +30 px. Text changes to "Matching by stack, goal and batch…" |
| 4. Converge | 2.9–3.7 s | The chosen circles spiral inward and cluster tightly around the user | Each chosen circle follows a curved path (angle continues +90° while radius shrinks to 48–64 px) with spring.default; rotation slows to a stop; unchosen circles fade out |
| 5. Merge | 3.7–4.1 s | The cluster snaps together into one rounded Pod badge showing the Pod number | Cluster scales to 0.9 then pops to 1.08 → 1 with spring.bouncy; a soft blue ripple ring expands from the centre and fades. Success haptic |
| 6. Reveal | 4.1–4.6 s | Big light title "Found your Pod", subtitle "Pod 14 · Builders", member avatars fan out in a row under it | Title fades up 12 px; avatars fan out from the badge with 40 ms stagger. Light confetti (blue, green, orange; 40 pieces, 1.2 s) |
| 7. Meet | after 4.6 s | Member list card (name, stack, Captain tag), "You're also in The Pool…" note, button "Say hi to your Pod" | Card slides up from bottom with spring.default; button appears last |

**Rules**

- If matching takes longer, Phase 2 keeps orbiting (up to 8 s) with the text cycling through "Checking who's online…", "Finding your level…". If it fails, show the user's batch group instead and retry Pod matching quietly in the background.
- If matching is instant, still play the full 4.5 s once; it's the emotional moment of joining.
- Tap anywhere after Phase 4 to skip to Phase 7.
- Reduce Motion: skip orbit and spiral; cross-fade from "Finding your people…" to the Pod badge, then the reveal.
- Build it with react-native-reanimated (shared values per ring, `useAnimatedStyle` per circle) or react-native-skia for the circles if 30 animated views drop frames on low-end Android. Confetti: lottie or a small Skia particle system.

## Micro-interactions and haptics

Small reactions to every action make the app feel friendly and alive. Every tap, toggle, send, vote and win has haptic feedback, so the app feels physical in the hand. Everyday taps get the lightest tick; bigger moments get stronger patterns. The full map is in **Haptics map** below.

| Moment | Animation | Haptic |
| --- | --- | --- |
| Tap any card or button | Scale to 0.97 while pressed, spring back | None |
| Send a message | Bubble rises from the input field into place, input clears with a short slide | Light (once per send) |
| Message arrives | Bubble fades + scales 0.9 → 1 from its side | None (sound off by default) |
| Typing indicator | Three grey dots bouncing in a bubble, 1.2 s loop | None |
| Add a reaction | Emoji pops 0 → 1.3 → 1 with spring.bouncy, count ticks up | Selection |
| Daily prompt answered | Card flips to show "Answered" + your Pod's answer count | Light |
| Streak continues | Flame icon wiggles and the number rolls up (odometer style) | Light |
| Post a win | Full-width card slides in, confetti from the top for 1.5 s, "Cheer" button pulses once | Success |
| Someone cheers your win | Small floating hearts rise from the cheer count | None |
| Turn into a Squad | Selected messages shrink into a hexagon squad badge that flies to the Build tab icon | Medium |
| Badge earned | Badge spins in (3D Y-rotation 180°) on a blurred sheet with a soft shine sweep | Success |
| Join a voice room | Avatar drops into the room's circle row; speaking avatars show a soft pulsing ring | Light |
| Error / failed send | Bubble shakes horizontally 3 times (6 px) and shows a red retry icon | Error |
| Unread badge change | Badge scales 1.2 → 1 when the number changes | None |

Haptics use `expo-haptics` on iOS and Android, and `navigator.vibrate` on the web where the browser supports it (Android Chrome; iOS Safari has none, so the web on iPhone stays silent).

## Haptics map

Every interaction in the app has a haptic. All calls go through one helper, `haptic(event)`, so strength, settings and rate limits live in one place. Never call `expo-haptics` directly from a screen.

### The seven haptic types

| Type | iOS (`expo-haptics`) | Android | Web (`navigator.vibrate`) | Feels like |
| --- | --- | --- | --- | --- |
| tick | `selectionAsync()` | `performAndroidHapticsAsync(Clock_Tick)` | `[6]` | A tiny click, for moving between choices |
| tap | `impactAsync(Light)` | `Virtual_Key` | `[10]` | A light press |
| press | `impactAsync(Medium)` | `Keyboard_Tap` | `[18]` | A firm press |
| thud | `impactAsync(Heavy)` | `Long_Press` | `[40]` | A heavy landing |
| success | `notificationAsync(Success)` | `Confirm` | `[12, 60, 24]` | Two quick rising pulses |
| warning | `notificationAsync(Warning)` | `Gesture_Threshold_Activate` | `[24, 80, 24]` | Two even pulses |
| error | `notificationAsync(Error)` | `Reject` | `[30, 50, 30, 50, 30]` | Three sharp pulses |

Patterns (sequences) for the big moments are built from these types with fixed gaps.

### Where each haptic fires

| Area | Action | Haptic |
| --- | --- | --- |
| Navigation | Tap a bottom tab | tick |
| Navigation | Tap the already-active tab (scroll to top) | tap |
| Navigation | Swipe back past the threshold | tick |
| Navigation | Open the Create (+) sheet | press |
| Navigation | Sheet snaps to a stop point | tick |
| Buttons | Any primary button | tap |
| Buttons | Disabled button tapped | warning |
| Forms | Toggle a switch, checkbox or radio | tick |
| Forms | Select a chip (stack, goal, filter) | tick |
| Forms | Picker or slider moves a step | tick per step |
| Forms | Form error or wrong code | error |
| Feed | Upvote | tap, then press when the count hits a milestone (100, 1k) |
| Feed | Downvote or remove a vote | tick |
| Feed | Save a post | tap |
| Feed | Double-tap to upvote | press |
| Feed | Pull to refresh reaches the trigger | press |
| Feed | Sort chip change (Hot, New, Top) | tick |
| Stories | Tap to next or previous story | tick |
| Stories | Long-press to pause | tap |
| Stories | Swipe down to close | tick |
| Chat | Send a message | tap |
| Chat | Message received while the chat is open | none (sound off too) |
| Chat | Long-press a message (menu opens) | press |
| Chat | Swipe to reply past 50 px | tick |
| Chat | Add a reaction | tap |
| Chat | Voice note: start recording | press |
| Chat | Voice note: slide to cancel | warning |
| Chat | Voice note: release to send | success |
| Chat | Upload finishes | tick |
| Chat | Someone posts a GOT HIRED card in The Pool | success |
| Social | Send a friend request | tap |
| Social | Request accepted | success |
| Social | Join a Thread or Pod | success |
| Learn | Class goes live (in-app banner) | success |
| Learn | Join a live class | press |
| Learn | Roadmap step completed | success |
| Play | Correct guess | success |
| Play | Close guess | tick |
| Play | Wrong guess | error |
| Play | Game won | win pattern (below) |
| Play | Leaderboard rank goes up | success |
| Progress | Streak extended | success |
| Progress | Rank up, Elite invite, badge earned | win pattern (below) |
| Moderation | Report sent, user blocked | press |
| Destructive | Delete or leave confirmation | warning when the sheet opens, thud on confirm |

### Big-moment patterns

- **Win pattern** (rank up, game won, badge, Star Mentor): press, 80 ms gap, press, 120 ms gap, success. Plays once with the celebration animation.
- **Pod match**: see the Finding your Pod sequence below.

### Finding your Pod sequence

The haptics play in step with the four phases of the animation, so the phone feels like it is scanning, locking on and landing.

| Phase | What you see | Haptic |
| --- | --- | --- |
| 0 · Scanning (0 to 2.3 s) | Ripple waves pulse out from your avatar every 0.64 s; the dot grid behind hums; blips ping in as the sweep passes | A tick each time a blip appears (at most one every 120 ms), plus a soft tap on each wave from the centre |
| 1 · Matched (2.3 s) | 8 people light up, the waves speed up, the whole screen buzzes for 0.4 s | Double buzz: press, 40 ms gap, press |
| 2 · Pod card lands (3.4 s) | A solid violet shockwave ring bursts out, the card rises and the screen dips slightly as it lands | thud, 60 ms gap, tap |
| 3 · Ready (4.4 s) | The Say hi button slides in | success |

The on-screen vibration and the haptic always fire together. With reduced motion on, the screen buzz, the hum and the shockwave are dropped, but the haptics still play unless haptics are turned off.

### Rules

- **No haptics on scroll.** Only snap points (sheets, carousels, story edges) get a tick.
- **Rate limit:** at most one haptic every 50 ms; extra calls are dropped, not queued.
- **Not while the app is in the background**, and never from push notifications.
- **Setting:** Settings → Haptics with three levels: Full (default), Subtle (only tick, tap and success) and Off. Off also turns off the on-screen buzz.
- **Respect the system:** if the phone's system haptics are off, the app's haptics are off too.
- **Test on real devices:** check each event on one iPhone and one mid-range Android before release; Android motors vary, so keep patterns short.

## Media in chat

Everything a user wants to share is sent inside the app, in every chat (DMs, Pods, groups, The Pool), with no need to leave for WhatsApp or Drive.

| Type | How to send | How it shows | Limits (starting values) |
| --- | --- | --- | --- |
| Photos | + menu → Photos (multi-select up to 10), or Camera | Single photo: rounded bubble at its aspect ratio (max 260 px wide). 2–4 photos: grid. 5+: grid with "+N". Tap opens full-screen viewer with shared-element zoom | Compressed to max 2048 px, JPEG/WebP \~80% quality; 10 MB original |
| Videos | + menu → Photos (videos) or Camera (record) | Thumbnail with duration and play icon; plays inline muted on tap, full-screen with sound on second tap | Up to 3 min / 100 MB at launch; compressed to 720p before upload; thumbnail generated on device |
| Voice notes | Hold the mic button (slide left = cancel, up = lock) | Waveform bubble with play/pause, duration, 1x / 1.5x / 2x speed; plays continuously into the next voice note | Up to 5 min; AAC / m4a |
| Files | + menu → File (PDF, ZIP, docs) | File card with icon, name, size, download | 25 MB; PDF preview for resumes |
| Code snippets | + menu → Code, or paste text with \`\`\` | Monospace block with syntax highlighting, language label, copy button | 5,000 characters |
| Links | Paste a URL | Preview card (title, image, site), GitHub repos show stars and language | Fetched server-side |
| GIFs and stickers | Sticker button in input | Animated sticker without bubble | Custom dev sticker pack + GIF search |
| Polls | + menu → Poll | Live-updating bars as people vote | Up to 6 options |
| Wins | + menu → Post a win | Celebration card (see micro-interactions) | Text + optional image |

**Upload behaviour**

- Optimistic UI: the bubble appears instantly with a circular progress ring; the user can keep chatting.
- Compress on device first, then upload to Supabase Storage (signed URLs, private bucket per conversation).
- Failed upload shows a retry button on the bubble; uploads resume when the network returns.
- Images use blurhash placeholders so bubbles never jump when they load.
- Every media message can be reported; uploads are scanned for nudity and violence before showing in The Pool or public rooms.

**Libraries:** `expo-image-picker` (photos, videos, camera), `expo-image` (display with caching and blurhash), `expo-video` (playback), `expo-audio` (recording and playback), `expo-document-picker` (files), `react-native-compressor` or `expo-image-manipulator` (compression).

## The Pool (Mega Pod): one chat for the whole community

The Pool is a single live chat that every member joins automatically, so 1,000 users means 1,000 people talking in one place. It is the heart of the fun; Pods and groups are quieter places to go deeper.

**What it looks like**

- Pinned at the top of Groups under **Everyone**, with a green Live badge and the count of people online now.
- Header: "The Pool", online count, and a row of filter chips: All, Help, Wins, Memes, Jobs, Collab. Chips filter the same stream by tag; they are not separate rooms.
- Messages look like every other chat (iMessage style) with the sender's name, level and stack tag under the name.
- New members get an automatic "Say hi to Nirmal, who just joined from Chennai" welcome line; tapping it opens a DM or a wave.
- A daily Pool prompt and weekly events ("Friday build night") are pinned at the top.

**Keeping a 1,000-person chat fun, not chaos**

| Feature | How it works |
| --- | --- |
| Replies | Any message can start a thread; the main stream shows "12 replies" under it. Long help discussions move into threads automatically after 5 replies |
| Tags | Each message can carry one tag (Help, Win, Meme, Job, Collab); the app suggests a tag from the text |
| Slow mode | When the Pool passes a busy threshold (e.g. more than 60 messages a minute), each user can send one message every 10 s; turns off automatically when it calms down |
| Highlights | A "Best of today" strip: the most-reacted messages, wins and answered questions |
| Mentions | @name notifies; @here is for Captains and mods only |
| Mute and block | Mute the Pool for 1 h / 8 h / until tomorrow; block any user |
| Moderation | Auto-filter for slurs and spam links, rate limits, report button, Captains and mods can delete and time out; new accounts can't post links for 24 h |
| Help routing | A Help-tagged question with no reply in 10 minutes is pushed to members whose stack matches |

**Technical notes**

- One `conversations` row with `kind = 'pool'`; every user is a member by default.
- Realtime via a Supabase Realtime Broadcast channel `pool`; messages also written to the `messages` table for history. Clients keep only the latest \~200 messages in memory and page older ones on scroll.
- Online count uses a server-side counter updated from presence heartbeats, not a full presence list on every client.
- Index `messages (conversation_id, created_at desc)` and consider partitioning the Pool's messages by month as history grows.
- Check Supabase plan limits for concurrent Realtime connections and messages per second before launch, and load-test with 1,000 simulated users.

## Pod health and merging

No Pod is allowed to stay dead: a nightly job scores every Pod, gives quiet ones 7 days of help to recover, and then merges them with a similar Pod so every member always has active people around them.

&#91;embedded content: Pod health and merging · nightly job, 2 decisions\]

A healthy Pod keeps going; a quiet one gets 7 days of nudges, and if it is still quiet it merges with a Pod at the same level and stack.

**Health score (computed nightly)**

| Signal | Counts as healthy when |
| --- | --- |
| Active members | At least 4 members sent a message or reaction in the last 7 days |
| Daily activity | Messages on at least 4 of the last 7 days |
| Replies | Most new messages get a reply within 12 hours |

A Pod that misses two of the three is **quiet**. These thresholds are starting values to tune after launch.

**Revive phase (7 days)**

- The Captain and active members get a "your Pod is quiet" nudge.
- The prompts bot posts more often and suggests a voice hangout.
- Inactive members get one friendly push: "Your Pod misses you."

**Merge rules**

- Partner Pod: also quiet or under 8 active members, same level, overlapping stacks and goals, same batch or city where possible.
- The merged Pod is capped at 12 active members; if a merge would exceed it, the extra members are matched into other small Pods.
- Both chat histories stay readable; the new Pod gets a new number and members can vote on a name.
- Every member sees a short version of the Finding your Pod animation (two clusters spiral into one) and a welcome message from the new Captain.

**Inactive members**

- A member with no activity for 14 days becomes "resting" and doesn't count toward Pod health.
- When a resting member comes back, they rejoin their Pod if it is still active, or are matched into an active one with the animation.

**Splitting:** a Pod that grows past 12 very active members can be offered a friendly split into two Pods (members choose), so Pods stay small enough for everyone to be noticed.

## Community structure

Everyone is in one Mega Pod (The Pool) and can talk to anyone; smaller spaces sit inside it so people also have close circles: open groups and rooms, small Pods by level, and an Elite circle at the top that mentors the newest Pods.

&#91;embedded content: community structure · Mega Pod, open spaces, Pods, Elite\]

People move right and up by levelling: Learning Pods to Build Pods to ranked Pods and the Elite circle, and Elite members come back to mentor Learning Pods. No tier ever removes access to The Pool, open rooms or DMs.

## Pod system and the learning curve

Every member is in four kinds of space at once: the Mega Pod with everyone, an Onboarding Pod from their signup choices, a Skill Pod from their quiz level, and any Learning Pods they choose or are offered. Learning Pods each have a mentor and sub-mentors, are open for anyone to browse and join, and split automatically when they fill up.

| Pod | Who is in it | How you join | Size |
| --- | --- | --- | --- |
| Mega Pod (The Pool) | Every member | Automatic | Everyone |
| Onboarding Pod | People with the same signup choices (stack, goal, batch, city) | Automatic at signup, with the Finding your Pod animation | 8–12 |
| Skill Pod | Same level in the same stack | Automatic after the Skill Check | 8–12 |
| Learning Pod | One topic (Flutter, DSA, React hooks, System design…) led by 1 mentor and 1–2 sub-mentors | Offered after the quiz, or anyone browses Explore → Learning and joins | Up to 25 learners; Pod B opens automatically when full |
| Elite circle | Elite rank | Earned (see Ranks) | Open-ended |

**The Skill Check** stays optional but nudged: 10 adaptive questions per stack, 45 seconds each, retake every 14 days. Results are a level (Explorer, Builder, Shipper, Expert) plus a per-topic breakdown of **strengths** and **areas to strengthen**.

**Right after the quiz, two questions**

1. "Want a learning curve? We'll put you in Learning Pods for your areas to strengthen." Yes / Not now.
2. If any topic is a strength: "You're strong in Flutter. Want to help others as a mentor or sub-mentor?" Yes / Maybe later.

**How the learning curve works**

1. The quiz maps each person's areas to strengthen to topics.
2. Each topic is offered as a Learning Pod that already exists; if none has space, the person joins a waitlist for that topic.
3. When 5 people are waiting on a topic and a mentor accepts it, a new Learning Pod opens automatically, with the Finding your Pod animation.
4. Mentors come from the mentor program; sub-mentors are strong members on the mentor track who assist the mentor (answer doubts, run practice, review tasks).
5. Learners grind: weekly tasks, topic quizzes and mini projects, each scored. Scores show progress over time on a personal chart.
6. When a learner masters a topic (passes the topic test), they are invited to become a sub-mentor in that Learning Pod, then a mentor. Learner → sub-mentor → mentor is the visible ladder in every Learning Pod.

**Learning Pods are open to everyone.** Explore → Learning lists every Learning Pod with its topic, mentor, schedule, member count and next class. Anyone can join, with or without the quiz, or just attend a single class.

**How we talk about results:** honest about weak areas, never shaming. Name the weakness clearly so people know what to work on, always paired with the next step.

| Never say | Say instead |
| --- | --- |
| "You scored low" / "You failed" | "Areas to strengthen: React hooks, async JavaScript. Here's your Learning Pod." |
| "3/10, poor" | "3 of 10 today. You're weak in arrays right now; 15 minutes on the basics will move you up." |
| "You're behind others" | "You're 2 tasks from the next level." |
| "Not good enough to mentor" | "Finish the Flutter topic test to unlock sub-mentor." |

## Mentor program

Any strong member can become a mentor by following five visible steps; free Pod mentoring earns perks, and mentors can also sell paid 1:1 sessions.

**The ladder:** learner → sub-mentor → mentor → Gold Mentor → Master Mentor. Sub-mentors are members who passed a topic test and assist a mentor in a Learning Pod; it's the first step into mentoring and builds toward the full steps below.

**Steps to become a mentor (shown as a checklist in the app)**

1. Reach Shipper level in the Skill Check for at least one stack.
2. Earn 300 Rep, with at least 10 answers marked Helpful.
3. Complete one shipped project or squad project on your profile.
4. Read the mentor guide and pass a short conduct check (5 questions on being kind, patient and safe).
5. Do a 2-week trial with one Learning Pod; graduate if the Pod rates you 4 or above out of 5.

Each step ticks off as it's done, so people can see exactly how far they are from becoming a mentor.

**Duties**

- Check in with your Pod at least twice a week (post, answer, or host a 20-minute voice session).
- Answer Help questions tagged with your stack when routed to you.
- Review one project or resume a week for your Pod.
- Follow the conduct rules; mentors who go inactive for 14 days are paused, not punished.

**Perks**

| Perk | Detail |
| --- | --- |
| Mentor title and badge | Shown on profile and next to the name in every chat |
| Rep boost | +30 per session, +50 when a mentee levels up |
| Free Pro | While actively mentoring |
| Company visibility | "Mentored 25 devs" shows on the profile companies see; mentors are featured in talent search |
| Paid sessions | Can sell 1:1 mock interviews and reviews (mentor keeps 75%) |
| Certificate and recommendation letter | After 3 months of active mentoring |
| Mentor-only room | A private group for mentors to share tips and plan events |
| Priority access | Early access to company hackathons and job referrals |

## Ranked Pods and the Elite circle

Ranked Pods put people of similar skill together so strong devs can push each other, and the Elite circle is where the top members discuss hackathons, form teams and share opportunities. Getting in is automatic, based on Rep plus a harder skill score, and is reviewed every season.

**Ranks** (shown as a thin outline badge, never an emoji)

| Rank | How to get it | What it unlocks |
| --- | --- | --- |
| Bronze | Take the Skill Check | Ranked Pod matching |
| Silver | Builder level + 250 Rep | Silver ranked Pods, squad priority |
| Gold | Shipper level + 1,000 Rep | Gold ranked Pods, can apply to mentor |
| Elite | Expert level in the Elite skill test + 3,000 Rep + one shipped project | The Elite circle, hackathon team-ups, company spotlights |

**The Elite circle**

- A private group (plus voice room) for Elite members only, organised by topic: Hackathons, AI, Web, Mobile, Open source, Startups.
- A **Hackathon board**: upcoming hackathons, "looking for team" posts, one-tap team formation.
- First look at company challenges, referrals and paid gigs.
- Elite members are expected to mentor at least one Pod a season (they can opt out, but lose the Mentor perks).
- Status is reviewed at the end of each season: members who stayed inactive drop to Gold, with a friendly note and the path back.

**Helping people become elite**

- Every profile shows a **"Path to Elite" card**: current rank, the next rank, and the exact gap ("120 Rep and one shipped project to Gold").
- Weekly "Level-up" sessions run by Elite members in Live, open to everyone.
- Elite members can sponsor one Gold member a season for a fast-track Elite test.
- Ranks never block anyone from The Pool, open rooms or DMs; they only add spaces, never remove them.

## Career roadmaps

Every user picks what they want to become, and the app turns it into a step-by-step roadmap with a matched mentor, weekly tasks and perks for each milestone.

**Setup:** in onboarding (or later from Profile), the user picks a target role: Frontend Developer, Backend Developer, Full Stack, Mobile Developer, AI/ML Engineer, Data Analyst, UI/UX Designer, DevOps Engineer. Their Skill Check result sets the starting point, so nobody repeats what they already know.

**What a roadmap contains**

| Part | Example for Frontend Developer |
| --- | --- |
| Stages (4–6) | Foundations → React basics → State and data → Real project → Interview ready |
| Each stage | 3–6 skills, free resources (docs, videos), one practice task, one mini project |
| Proof | Stage completes when the task is submitted and a mentor or peer reviews it |
| Weekly plan | "This week: 3 tasks, 1 Pod session, 1 mock question" card on the Groups home |
| Matched mentor | A mentor who has finished the same roadmap is suggested at the start |
| Study circle | Optional group of people on the same roadmap stage |

**Milestone perks**

- Each stage completed: Rep, a roadmap badge, and a shareable progress card.
- Halfway: one free resume review from a mentor.
- Interview-ready stage: one free mock interview and a "Ready to hire" tag visible to companies.
- Roadmaps are written and maintained by mentors and admins; members can suggest edits.

## Live classes

Mentors teach live inside the app, like a Google Meet built into the community. Every class is announced to the whole community, not just its Learning Pod, so anyone interested can join the Pod or attend just that class.

**Example:** Learning Pod A is about Flutter. Its mentor schedules "Flutter state management, Thursday 8 PM". Everyone whose stack or roadmap includes Flutter gets a notification, the class appears in the Live tab, The Pool gets an announcement card, and anyone can tap **Attend class** or **Join Pod A**.

| Part | How it works |
| --- | --- |
| Scheduling | Mentor or sub-mentor creates a class: topic, date, time, length (30–90 min), Learning Pod, level, max seats (default unlimited) |
| Announcement | Notifies the Learning Pod, everyone with that topic in their stack or roadmap, followers of the mentor, and posts a card in The Pool and the topic Thread |
| RSVP and reminders | "Attend" adds it to the user's schedule; reminders 1 hour and 5 minutes before |
| The class room | In-app video: mentor camera + screen share, sub-mentors as co-hosts, learners can raise hand, speak when invited, chat, react; a shared code snippet panel |
| Attendance and Rep | Attendance tracked; learners earn points for attending, mentors earn Rep per class and per learner rating |
| After class | Recording (if the mentor allows) saved to the Learning Pod; slides and code posted; a 3-question check quiz |
| Joining paths | "Attend this class only" or "Join Pod A" (stay for future classes, tasks and chat) |
| Free or paid | Learning Pod classes are free; mentors can also run separate paid classes (see PRD money split) |

**Tech:** LiveKit (video, screen share, up to large audiences with mentor as speaker), recordings to storage, class schedule in a `classes` table with `attendees`.

## Mentor ratings and class accountability

Learners rate every mentor after every class, the best-rated and most reliable mentors become Star Mentors with extra rewards, and the app checks automatically that every scheduled class actually happened on time.

**Ratings**

- After a class or 1:1 session, attendees who stayed at least 10 minutes rate it 1–5 and can tap tags: Clear, Patient, Well prepared, Good examples, Too fast, Too basic.
- Written feedback goes privately to the mentor and admins; the public profile shows the average, the number of ratings and the top tags.
- The average shows after 5 ratings and weights the last 60 days more heavily, so mentors can improve.
- Learners can also rate their Learning Pod's mentor once a month on overall support (check-ins, answers, reviews).

**Star Mentors**

| Benchmark (last 90 days) | Reward |
| --- | --- |
| 4.7+ average from 20+ ratings, 95%+ classes delivered on time, 10+ learners levelled up | Star Mentor badge and animated frame, spotlight on Explore and The Pool, top placement for paid sessions, first pick of company workshops, monthly Star Mentor shout-out on Shipyard socials |

Star status is reviewed every month; it's kept while the benchmark holds.

**Did the class really happen? (automatic check)**

The class room reports host and attendee joins, speaking time and screen share to the server (LiveKit webhooks to an Edge Function), and each class ends with one of these statuses:

| Status | Rule | What happens |
| --- | --- | --- |
| Delivered | Host joined by start + 10 min, room live for 60%+ of the scheduled length, host spoke or shared screen for most of it | Counts toward reliability; ratings open |
| Late start | Host joined 10–20 min after start | Attendees see "started late"; counts as half a miss |
| Cut short | Live for less than 50% of the scheduled length | Counts as half a miss; attendees can flag |
| No-show | Host didn't join within 20 min | Class auto-cancelled; attendees notified with an apology; paid seats refunded automatically; counts as a full miss |
| Empty class | Host joined but no audio, video or screen share for most of the time, or 3+ attendees report "no real class" | Sent to the admin review queue; counts as a miss if confirmed |
| Rescheduled | Moved with 4+ hours notice | No penalty; attendees notified and keep their seat |
| Late cancel | Cancelled with less than 4 hours notice | Counts as half a miss |

**Backup and reliability**

- If the host hasn't joined 5 minutes after start, the sub-mentors get an alert and can start the class as co-host, so learners aren't left waiting.
- Each mentor's **Reliability** (share of classes delivered as scheduled over the last 30 days) shows on their profile next to the rating, e.g. "Reliability 96%".
- Attendees get a one-tap "Did this class happen as described?" after each class; "No" answers feed the review queue.

**Consequences (fair and gradual)**

1. First miss in 30 days: private reminder, no public effect beyond reliability.
2. Two full misses in 30 days: can't schedule new community-wide classes for 7 days.
3. Three full misses in 30 days: mentor status paused; their Learning Pod is handed to a sub-mentor or another mentor; admin review before reinstating.

Paused mentors keep their badges earned so far but lose active perks (free Pro, priority placement) until reinstated.

**Data:** `class_sessions` (scheduled\_start, scheduled\_minutes, host\_joined\_at, actual\_start, actual\_end, host\_talk\_seconds, screen\_share\_seconds, peak\_attendees, status), `class_ratings` (session\_id, user\_id, stars, tags, feedback), `mentor_reliability` (mentor\_id, window, delivered, misses, score).

## Campus ambassadors

Campus ambassadors run Shipyard at their college, so they get real powers and real perks in return for growing and looking after their campus community.

**Who:** one to three students or recent grads per college, chosen by application (why you, your college, your reach). Reviewed every season based on activity.

**Powers**

| Power | Detail |
| --- | --- |
| Run the college group | Admin of their college group: pin, moderate, mute, remove spam, set the group's weekly theme |
| Host events | Create events and voice rooms in Live (workshops, mock interview nights, campus hackathons), pinned in the college group and announced in The Pool |
| Invite codes and referrals | 50 invite codes a season that skip the waitlist; a personal referral link with a dashboard of signups and how many stayed active |
| Verify students | Give a "Verified student" tick to members from their college (checked by college email or ID shown in person) |
| Campus leaderboard | Their college appears on the inter-college leaderboard; they can rally their campus for monthly college challenges |

**Perks**

| Perk | Detail |
| --- | --- |
| Ambassador badge and title | On profile and in every chat |
| Free Pro | For as long as they are an active ambassador |
| Certificate and recommendation letter | After one active season |
| Merch | Shipyard T-shirt and stickers after 25 active referrals |
| Rewards per active signup | Rep for every referred member still active after 14 days; top ambassadors each month featured on Shipyard's social pages |
| Ambassador room | Private group with the founders: early features, feedback calls |
| Priority opportunities | First access to company hackathons, internships and paid gigs |

**Guardrails:** ambassador powers apply only to their own college group; verification abuse or spam invites removes the role; a monthly check-in keeps them accountable.

## Companies and gigs

Companies come in to run hackathons, hiring hackathons and challenges, post jobs and internships, and find talent; members and small businesses post gigs. Everything lives in the Build tab under **Opportunities**, and the right people are notified by stack, rank and roadmap.

| Type | Posted by | How it works |
| --- | --- | --- |
| Hackathons | Companies, colleges, ambassadors, Shipyard | Registration, team formation from Squads or the Elite hackathon board, live leaderboard, submissions, judging, demo day in Live |
| Hiring hackathons / challenges | Companies | A real problem; top submissions get interviews; companies see each participant's profile, projects and Rep |
| Jobs and internships | Verified companies | Apply with the Shipyard profile in one tap; status tracking (Applied, Shortlisted, Interview, Offer) |
| Gigs | Members, small businesses, startups | Budget, deadline, skills; individuals or whole Squads send proposals; payment through escrow (later phase) |
| Bounties | Companies, open-source maintainers | Small paid tasks (fix this bug, build this component) |
| Referrals | Members who got hired | Post openings at their company and refer members directly |

**For companies:** a company page, verified badge, posting tools, applicant dashboard, and talent search by projects, skills, rank and mentoring record.

**Trust:** companies and gig posters are verified before posting paid work; members can rate clients; scam reports remove posts fast.

## Feeds and Threads

Beside the chats, the Feed tab is the scrollable, Reddit-and-Instagram side of the app: posts, replies, Threads (open topic pages anyone can create), and live activity, curated so the good stuff rises.

**Feeds (tabs at the top of Feed)**

| Feed | What's in it |
| --- | --- |
| For you | Curated mix: posts from your stack, Threads you joined, people you follow, trending wins and projects, upcoming classes and hackathons for your roadmap |
| Following | Only people and Threads you follow, newest first |
| Threads | Reddit-style topic communities (r/Flutter, r/DSA, r/FirstJob, r/InterviewExperiences, r/Memes); sort by Hot, New, Top |
| Live | What's happening right now: live classes, voice rooms, hackathons in progress, Pool highlights, new wins |
| Opportunities | Jobs, gigs, hackathons, bounties matched to you |

**Posts:** text, photos, carousels, short videos, code, polls, links, ship logs, wins and questions. Upvote and react, save, share to a chat, cross-post to a Thread.

**Replies:** every post and every chat message can open a threaded discussion; replies nest two levels deep with "continue thread" beyond that.

**Threads (open topic pages, like subreddits):** any member can create a Thread on any topic, and every member can see, join, post and discuss in every Thread. No rank or level is needed. Spam limit: 3 new Threads per person per day, account at least 24 hours old. The creator and the mods they pick can pin, set rules and flair, remove posts and ban from their Thread; Pool mods and admins can step in anywhere. A Thread can link a Learning Pod and schedule classes.

**Curation (For you ranking signals):** relevance to stack and roadmap, freshness, engagement quality (saves, Helpful reactions and thoughtful replies weigh more than likes), author Rep, and diversity so no single person or Thread floods the feed. Reported or low-quality posts are demoted. Users can tap "Show less like this".

## Usernames, friends and moderation

Every member has a unique username, can send friend requests and follow people, controls who can reach them, and the app ships a full moderation toolkit for members, community roles and admins from day one.

**Usernames**

- Unique handle like @nirmal.r: 3–20 characters, lowercase letters, numbers, underscore and dot; chosen at signup.
- Separate display name (any characters) shown in chats; the @handle shows on profiles and in mentions.
- Can be changed once every 30 days; the old handle is held for 14 days so nobody grabs it immediately.
- Reserved handles (admin, shipyard, mentor, support, company names on request) can't be taken.
- Profile link: `<domain>/@username`, shareable anywhere.

**Friends and following**

| Feature | How it works |
| --- | --- |
| Friend request | Send from any profile or chat; the other person accepts or declines; requests can be cancelled |
| Follow | One-way; see someone's posts in Following without being friends |
| Friends get | Online status, direct DMs with no request, friends-only leaderboards, invite to Squads and classes in one tap |
| Message requests | DMs from non-friends land in Requests; the receiver accepts, ignores or blocks (keeps "anyone can talk to anyone" without spam) |
| Suggestions | People from your Pods, college, roadmap and mutual friends |
| Limits | 50 friend requests a day; repeated declined requests to the same person are blocked |

**Privacy settings:** who can DM me (Everyone / Friends and Pod members / Friends only), who can send friend requests, show online status, show me in search, show my college.

**Moderation toolkit**

*For every member:* report (message, profile, post, group, class, gig), block, mute a person or group, restrict (their messages need approval), hide a post.

*Roles and powers:*

| Role | Where | Powers |
| --- | --- | --- |
| Captain | Their Pod | Delete messages, 10-min timeout, pin, welcome |
| Mentor / sub-mentor | Their Learning Pod and classes | Delete messages, mute or remove from a class, timeout up to 1 hour, pin |
| Thread creator / mod | Their Thread | Remove posts, lock threads, flair, rules, ban from the Thread |
| Campus ambassador | Their college group | Delete, timeout up to 24 hours, kick, slow mode, verify students |
| Pool mod (trusted volunteers) | The Pool | Delete, timeout up to 24 hours, slow mode, lock threads |
| Admin / Trust & Safety | Everywhere | All of the above, platform suspensions and bans, handle changes, appeals |

*Automation:* word and slur filter, spam and scam-link detection, no links from accounts under 24 hours old, image and video scanning, rate limits, raid protection (many new accounts joining a group at once triggers slow mode and approval), ban-evasion checks.

*Strike system:* warning → 24-hour mute → 7-day suspension → permanent ban; severe harm (threats, sharing private info, sexual content, scams) can skip straight to a ban.

*Process:* reports go to a queue reviewed within 24 hours; every mod action is written to an audit log; users see why they were actioned and can appeal once; mods who abuse powers lose them.

## Rewards, cosmetics and streaks

Good behaviour is rewarded with things people can show off: Discord-style profile cosmetics, titles and leaderboard spots. Every reward is earned by hitting a clear benchmark, never bought with points alone, so status always means something.

**Cosmetics (all custom-drawn assets, no emoji)**

| Cosmetic | What it is |
| --- | --- |
| Name banner | A styled strip behind the name on profile and in member lists (e.g. Mentor Gold, Ambassador Blue, Season 1 Champion) |
| Avatar frame | A decorative ring around the profile picture (thin animated outlines for top tiers) |
| Profile cover | Header image or pattern on the profile, like Discord banners |
| Name colour | Tinted name in chats (one subtle colour per role: Mentor, Ambassador, Elite) |
| Title | Text under the name: "Flutter Mentor", "RIT Ambassador", "Hackathon Winner" |
| Profile theme | Accent colour of the user's own profile page |
| Badges | Drawn badge icons for achievements, shown on the profile shelf |

**Daily login streak**

- Opening the app and doing one action (message, game, answer) keeps the streak.
- Milestones: 7 days (bronze frame), 30 days (silver frame + cover), 100 days (gold animated frame + title "100-Day Grinder"), 365 days (unique banner).
- One free streak freeze per week; a lost streak can be restored once a month by completing 3 daily games in a day.

**Leaderboards and rankings:** daily games, Rep, helpers, mentors (by learner ratings and level-ups), Learning Pods, colleges, and ambassadors; views by today, week, season, all time. Season winners get exclusive cosmetics that never return.

**Benchmarks for mentors**

| Tier | Benchmark | Rewards |
| --- | --- | --- |
| Sub-mentor | Passed topic test, assisting a Learning Pod | Sub-mentor title, blue name colour |
| Mentor | Mentor program steps complete | Mentor badge, banner, free Pro |
| Gold Mentor | 3 months active, 4.5+ rating, 10 learners levelled up | Gold animated frame, featured on Explore, certificate |
| Master Mentor | 6 months, 50 learners levelled up | Unique cover, recommendation letter, first pick of paid company workshops |

**Benchmarks for campus ambassadors**

| Tier | Benchmark (per season) | Rewards |
| --- | --- | --- |
| Ambassador | Accepted after application | Title, college group admin, invite codes |
| Bronze Ambassador | 25 referred members active after 14 days + 2 events | Bronze banner, free Pro, certificate |
| Silver Ambassador | 75 active referrals + 5 events + college in top 20 | Silver animated frame, merch kit, featured on socials |
| Gold Ambassador | 200 active referrals + 10 events + college in top 5 | Gold banner and cover, recommendation letter, founder call, priority internships |

Benchmarks are starting values to tune; rewards from a lower tier are kept when someone drops a tier, but animated top-tier frames need the tier to be held.

## Daily mini games, points and leaderboards

A set of short daily dev games, like LinkedIn's daily puzzles, gives everyone a reason to open the app every day: one puzzle per game per day, the same puzzle for everyone, each takes 1–3 minutes, and results feed points, streaks and leaderboards.

**Games (original, dev-themed)**

| Game | How it plays | Launch |
| --- | --- | --- |
| Output | A short code snippet; pick what it prints from 4 options | v1 |
| Spot the Bug | Tap the one buggy line in a 6–10 line snippet | v1 |
| Stackle | Guess the 5-letter tech word in 6 tries (letters turn green, yellow, grey) | v1 |
| Racks | Logic grid: place one server in every row, column and colour zone with no two touching | v2 |
| Big-O Order | Drag 5 snippets into order from fastest to slowest | v2 |
| Commit Chain | Word ladder of tech terms, each linked to the next by a clue | v2 |
| Pod Battle | Weekly live 10-question quiz, Pod vs Pod, in a voice room | v2 |
| Campus Cup | Monthly inter-college challenge summing members' game points | v3 |

**Points**

- Daily game solved: 10 points, plus speed bonus up to 10, minus 2 per hint used.
- Game streaks: playing all v1 games on a day keeps a separate game streak; 7 days in a row gives a bonus.
- Points are separate from Rep (Rep is for helping and building; points are for play), but a weekly top-10 finish also gives a little Rep.

**Leaderboards**

- Today, this week and this season; filtered by Everyone, My Pod, My college, Friends.
- Each game result screen shows rank, time, and "you beat 72% of players today" (computed, never invented).
- Shareable result card is an image with drawn squares and the Shipyard logo, never emoji squares.

**Rules:** puzzles reset at midnight IST; one attempt per game per day; answers are checked on the server; impossible solve times are flagged and excluded from leaderboards.

**Design:** every game uses the same calm Apple-style look: white card, thin type, the tint colour for correct, soft orange for close, grey for wrong; correct answers get a small spring pop and a success haptic; no emoji anywhere.

## Implementation notes for Claude Code

Build on Expo (React Native + React Native Web) with Supabase, using the libraries below so one codebase gives Android, web and later iOS.

| Need | Library |
| --- | --- |
| Navigation and native transitions | Expo Router (native stack, modal and formSheet presentations) |
| Animations, springs, layout animations | react-native-reanimated |
| Gestures (swipe to reply, swipe rows, sheets) | react-native-gesture-handler |
| Declarative simple animations | moti (on top of Reanimated) |
| Bottom sheets | @gorhom/bottom-sheet |
| Fast lists (chat, feed, Pool) | @shopify/flash-list |
| Blur (tab bar, nav bar, long-press backdrop) | expo-blur |
| Haptics | expo-haptics |
| Particles, Pod orbit if needed | @shopify/react-native-skia |
| Confetti / Lottie | lottie-react-native |
| Images, video, audio, files | expo-image, expo-image-picker, expo-video, expo-audio, expo-document-picker |
| Icons | lucide-react-native (stroke 1.6) |
| Fonts | expo-font with Inter 300/400/500 as fallback; system font first |
| Backend | Supabase (Auth, Postgres, Realtime, Storage, Edge Functions) |

**Structure**

- Put all tokens in `theme/tokens.ts` (colours, type styles, spacing, radius) and all motion values in `theme/motion.ts` (durations, springs). No hard-coded values in screens.
- Shared components: `Screen`, `LargeTitleHeader`, `InsetGroupedList`, `ListRow`, `Avatar`, `Bubble`, `MediaBubble`, `VoiceNoteBubble`, `ReactionBar`, `PillButton`, `PrimaryButton`, `Sheet`, `Confetti`.
- A `useReducedMotion()` hook gates every non-essential animation.

**Performance budget**

- 60 fps scrolling on a mid-range Android phone with 1,000+ messages loaded.
- Run animations on the UI thread (Reanimated worklets); never animate with React state.
- Images and video thumbnails cached; avatars small and cached.
- Cold start to Groups home under 2.5 s on a mid-range phone.

**Accessibility**

- Text contrast at least 4.5:1 (use #6E6E73 for secondary text, never lighter).
- Every icon button has a label; every gesture has a visible button alternative.
- Dynamic Type / font scaling respected up to 130% without layout breaking.
- Reduce Motion honoured everywhere (see Motion system).

## Prompt for Claude Code and acceptance checklist

Paste this into Claude Code from the project root, with this spec and the PRD saved as files in a `docs/` folder.

```markdown
Read docs/ui-motion-spec.md and docs/prd.md fully before changing anything.

Goal: rebuild the app UI to match the spec: Apple-inspired, light, thin type, spring motion, full media in chat, The Pool, Pods with auto-merge.

Work in this order and stop after each step so I can test:
1. Create theme/tokens.ts and theme/motion.ts exactly from the spec tables. Replace every hard-coded colour, font weight, size and duration in the app with these tokens.
2. Build the shared components listed in the spec (Screen, LargeTitleHeader, InsetGroupedList, ListRow, Avatar, Bubble, PrimaryButton, PillButton, Sheet).
3. Restyle screens: Onboarding, Groups home (with Everyone section: The Pool + Explore), Pod chat, Profile, web 3-column layout.
4. Add page transitions, swipe gestures and scroll effects from the spec.
5. Build the Finding your Pod animation exactly as the storyboard, with Reduce Motion fallback.
6. Add media in chat: photos, videos, voice notes, files, code, links, polls, with optimistic upload.
7. Build The Pool (single community chat) with tags, threads, slow mode and moderation.
8. Build Pod health scoring and the nightly merge job as described.
9. Build the optional Skill Check quiz, levels, quiz-based Learning/Build Pods and mentor assignment.
10. Build the mentor program (steps checklist, duties, perks), ranks (Bronze to Elite), the Elite circle and the Path to Elite card.
11. Build career roadmaps, campus ambassador tools (college group admin, events, invite codes, student verification, dashboard) and their perks.
12. Build the daily mini games (Output, Spot the Bug, Stackle first), points, streaks and leaderboards.
13. Build Learning Pods (open to browse and join, auto-split at 25 learners, mentor + sub-mentors) and live classes with community-wide announcements.
14. Build Opportunities (hackathons, hiring hackathons, jobs, gigs, bounties), the Feed tabs (For you, Following, Threads, Live, Opportunities), open Threads (anyone can create, everyone can join) and replies.
15. Build rewards: cosmetics (name banners, avatar frames, profile covers, name colours, titles), daily login streak, leaderboards, and the mentor and ambassador benchmark tiers.
16. Build usernames (@handles), friend requests, follows, message requests, privacy settings and the full moderation toolkit (roles, automation, strikes, report queue, audit log, appeals).
17. Build mentor ratings, Star Mentors, the automatic class-delivery check (LiveKit webhooks), reliability score, sub-mentor backup alerts and the consequences ladder.

Rules: NEVER use emoji anywhere in the app's own UI, copy, notifications, bot messages or games (users may send emoji themselves); use the outline icon set, custom illustrations or licensed photos instead. Use the libraries listed in the spec; animations on the UI thread with Reanimated; no bold text; respect Reduce Motion; keep 60 fps lists with FlashList. Ask me before adding any new dependency not in the spec.
```

**Acceptance checklist**

- [ ] No hard-coded colours, sizes or durations outside `theme/`
- [ ] No text heavier than weight 500 anywhere
- [ ] Push, pop, sheet, tab and shared-element transitions match the spec
- [ ] Swipe to reply, long-press reactions, swipe row actions and sheet drag all work
- [ ] Large titles collapse on scroll; chat opens at the latest message with no jump
- [ ] Finding your Pod plays all 7 phases in about 4.5 s; skip and Reduce Motion work
- [ ] Photos, videos, voice notes, files, code, links and polls send and display correctly, with retry on failure
- [ ] The Pool shows every member, online count, tags, threads; slow mode kicks in under load
- [ ] Inactive Pods merge overnight and members see the merge animation and a welcome message
- [ ] 60 fps scrolling with 1,000+ messages on a mid-range Android phone
- [ ] Web layout works from phone width to desktop

* [ ] No emoji anywhere in the app's own interface, copy, notifications, bot messages or games
* [ ] Skill Check is optional, gives levels (never a percentage), and re-matches Pods with the animation
* [ ] Learning Pods get a mentor; Shipper and Expert scorers are invited to mentor
* [ ] Mentor steps checklist, ranks and the Path to Elite card show exact progress
* [ ] Campus ambassadors can manage their college group, host events, use invite codes and verify students
* [ ] Daily games reset at midnight IST, score on the server, and update leaderboards by Everyone, Pod, college and friends

- [ ] Every user has a unique @username; friend requests, follows and message requests work; privacy settings are respected
- [ ] Every role has only its listed moderation powers; reports, strikes, audit log and appeals work
- [ ] Attendees can rate classes; Star Mentor status updates monthly
- [ ] A class where the host never joins is auto-cancelled within 20 minutes, attendees are notified and refunded, and the mentor's reliability drops
