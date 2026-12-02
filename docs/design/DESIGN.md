# Shipyard design system

**This file and the screens in `/screens` are the source of truth for how the app looks.** Where `docs/SPEC.md` or `docs/PRD.md` describe an "Apple-inspired" look (system blue, soft grey backgrounds, iMessage bubbles), ignore those lines and follow this file. Everything else in those docs (features, flows, motion timings, haptics, data model) still applies.

## Identity

Our own social vibe: Reddit-style structure (Threads, upvotes, post titles, Hot / New / Top) plus stories and short notes, with a feed of posts as the home screen. Flat and confident, built for devs.

- **No gradients anywhere.** Solid fills only.
- **No emoji in the app's own interface.** Users may send emoji; the UI uses icons (lucide), drawn avatars and dev-native media (offer letters, code cards).
- **Thin type.** Weights 300 to 500; 600 only where it really helps.
- **Must not look like Instagram.** The profile is a "Builder card", not a photo grid.
- **Dark and light themes** for every screen.

## Type

| Role | Font | Notes |
|---|---|---|
| Everything | Geist 300 to 500 | Tight tracking on big titles (about -1.2 to -1.8 px at 34 to 44 px) |
| Brand accent | Instrument Serif italic | One word per moment: "ship*yard*", "Found your *pod.*", "Learn what you're *missing.*" |
| Labels, IDs, stats | Geist Mono 400 | 9 to 12 px, uppercase, +1 to 1.4 px letter spacing |

## Colour

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` | #000000 | #FFFFFF | Screen background |
| `s1` | #0E0E11 | #F5F5F7 | Cards, inputs, grouped lists |
| `s2` | #1C1C21 | #E7E7EC | Pressed states, segmented control track, progress track |
| `bd` | rgba(255,255,255,0.12) | rgba(0,0,0,0.10) | 0.5 px hairlines |
| `tx` | #FFFFFF | #0A0A0A | Text; primary buttons are a `tx` pill with `bg` text |
| `sub` | #A1A1AA | #6B6B73 | Secondary text |
| `ac` | #8B5CF6 | #5B3DF5 | Accent: active states, toggles, unseen story rings, votes |
| `danger` | #FF5A5F | #E5484D | Destructive actions, LIVE tags |

**Signature colours (same in both themes)**

| Name | Hex | Use |
|---|---|---|
| Shipyard violet | #5B3DF5 | The one big solid card per screen: The Pool, Pod card, roadmap, live class, Thread banner, GOT HIRED card |
| Pod lime | #C8FF4D | Only on the Found your Pod moment (match rings, MATCHED tag, CTA in dark) |
| Open to work | #34D399 | The green chip on profiles |
| Gold / Silver | #F5C451 / #C0C4CC | Rank dots and tags |

**Found your Pod screen palette:** dark `bg` #0B0A12, grid dots #1E1B2E, radar rings #2A2545, sweep #8B6CFF, waves #6D4DFF. Light `bg` #F4F2FF, grid #DDD7FA, rings #D3CBF8, sweep and highlights #5B3DF5, CTA black.

## Shape and spacing

- Screen padding 16 to 20 px. Radius: cards 16 to 22 px, big hero cards 28 px, pills fully round, avatars round (profile avatar is a rounded square, 22 px radius).
- Hairlines are 0.5 px `bd`. No drop shadows on cards; shadows only on floating things (toggle knob, offer-letter illustration).
- Bottom tab bar: icons only — Home, Threads (compass), Create (+ in a solid `tx` pill), Learn, Play. Active tab uses the filled icon. Chats live in the Inbox (top right of Home), Settings in Profile (sliders icon, top right).

## Motion

- Default easing `cubic-bezier(.22, 1, .36, 1)`; springs for pops `cubic-bezier(.34, 1.3, .5, 1)`.
- Animate only `transform` and `opacity` (Reanimated on the UI thread). Never animate width, height, top/left, box-shadow or border width — that was the cause of the jank in early prototypes.
- Reduced motion: drop shakes, ripples and the radar sweep; keep fades.
- Found your Pod: 4 phases at 0 / 2.3 / 3.4 / 4.4 s (scan, match, card lands, CTA). Screen buzz on match, shockwave and thud when the card lands. Full storyboard and haptics in `docs/SPEC.md` under "Haptics map".

## Haptics

Every interaction has haptic feedback through one `haptic(event)` helper. The full map (7 types, about 45 actions, Pod sequence, rules and the Full / Subtle / Off setting) is in `docs/SPEC.md` → **Haptics map**.
