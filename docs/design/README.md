# Shipyard — design pack

The full design for Shipyard: the community app for unemployed devs and recent grads.

## What's inside

```
shipyard-design/
├── index.html        Open this: every screen side by side, dark and light
├── DESIGN.md         Colours, type, spacing, motion rules (source of truth for the look)
├── docs/
│   ├── PRD.md        What we're building: features, flows, roadmap, revenue, data model
│   └── SPEC.md       How it looks, moves and behaves: motion, haptics, Pods, mentors, games
└── screens/
    ├── *.dc.html     One file per screen (dark); *-light.dc.html is the light version
    ├── assets/       Avatar images
    ├── preview.js    Tiny runtime so the screens open straight in a browser
    └── canvas.json   Board layout from the original design canvas
```

Screens: 1 Onboarding · 2 Found your Pod · 3 Home feed · 4 Inbox · 5 The Pool (chat) · 6 Thread page · 7 Learn · 8 Play · 9 Profile · 10 Settings · Web 3-column layout · Tab bar component.

## Viewing the screens

Open `index.html` in Chrome, or any single file in `screens/`. Buttons, tabs, toggles and links between screens work. Add `?theme=light` to any dark screen's URL to flip it.

If the light screens show blank in your browser, it's blocking local files inside frames. Run a quick local server from this folder instead: `npx serve .` (or `python3 -m http.server`) and open the address it prints.

## Handing it to Claude Code

Put this folder at `/design` in your project, then tell Claude Code:

> Read design/README.md, design/DESIGN.md, design/docs/PRD.md and design/docs/SPEC.md. Build the Expo (React Native + web) app to match the screens in design/screens exactly, in dark and light. DESIGN.md overrides any older look-and-feel lines in the PRD and Spec. Never use emoji in the app's own UI. Start with the Spec's build steps.

The screen files are HTML mockups, not app code: each one has the markup at the top and a small `Component` class at the bottom with the exact colours, sizes and animation timings. Claude Code should read them as the spec for each Expo screen.
