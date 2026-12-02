// Design tokens. Source of truth: docs/design/DESIGN.md + docs/design/screens (overrides the older
// "Apple-inspired" lines in docs/ui-motion-spec.md). No gradients, no emoji, thin type, dark + light.
// Screens must import from here; no hard-coded colours, sizes or weights.
import { Appearance, TextStyle } from 'react-native';

const dark = {
  bg: '#000000', // screen background
  s1: '#0E0E11', // cards, inputs, grouped lists
  s2: '#1C1C21', // pressed states, segmented track, progress track, chips
  bd: 'rgba(255,255,255,0.12)', // 0.5 px hairlines
  tx: '#FFFFFF', // text; primary buttons are a tx pill with bg text
  sub: '#A1A1AA', // secondary text
  faint: '#8E8E96', // inactive tab icons, placeholders
  ac: '#8B5CF6', // accent: active states, toggles, unseen story rings, votes
  acSoft: 'rgba(139,92,246,0.18)',
  danger: '#FF5A5F', // destructive, LIVE tags
  dangerSoft: 'rgba(255,90,95,0.16)',
  badge: '#FF3B5C', // unread counters
  tabBar: 'rgba(0,0,0,0.9)',
  podBg: '#0B0A12', // Found your Pod screen
  podGrid: '#1E1B2E',
  podRing: '#2A2545',
  podSweep: '#8B6CFF',
  podWave: '#6D4DFF',
};

const light: typeof dark = {
  bg: '#FFFFFF',
  s1: '#F5F5F7',
  s2: '#E7E7EC',
  bd: 'rgba(0,0,0,0.10)',
  tx: '#0A0A0A',
  sub: '#6B6B73',
  faint: '#7A7A82',
  ac: '#5B3DF5',
  acSoft: 'rgba(91,61,245,0.12)',
  danger: '#E5484D',
  dangerSoft: 'rgba(229,72,77,0.12)',
  badge: '#FF3B5C',
  tabBar: 'rgba(255,255,255,0.92)',
  podBg: '#F4F2FF',
  podGrid: '#DDD7FA',
  podRing: '#D3CBF8',
  podSweep: '#5B3DF5',
  podWave: '#5B3DF5',
};

/** Signature colours, identical in both themes. */
export const sig = {
  violet: '#5B3DF5', // the one big solid hero card per screen
  lime: '#C8FF4D', // only on the Found your Pod moment
  openToWork: '#34D399',
  gold: '#F5C451',
  silver: '#C0C4CC',
  live: '#FF3B5C',
  onViolet: '#FFFFFF',
  onVioletSub: 'rgba(255,255,255,0.75)',
};

/** Theme preference. Web can override the system setting (Settings → Appearance); phones follow the system. */
export const THEME_KEY = 'shipyard-theme';
function savedTheme(): 'light' | 'dark' | null {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_KEY) : null;
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}
export const scheme: 'light' | 'dark' = savedTheme() ?? (Appearance.getColorScheme() === 'light' ? 'light' : 'dark');
const base = scheme === 'dark' ? dark : light;

/** Resolved once at start-up from the system setting (dark and light for every screen). */
export const c = {
  ...base,
  // Aliases used by shared components (kept so older code maps onto the design tokens).
  bgGrouped: base.bg,
  bgCard: base.s1,
  bgFill: base.s2,
  bgSearch: base.s2,
  textPrimary: base.tx,
  textSecondary: base.sub,
  textTertiary: base.faint,
  separator: base.bd,
  tint: base.ac,
  tintPressed: base.ac,
  link: base.ac,
  tintSoft: base.acSoft,
  green: sig.openToWork,
  greenText: sig.openToWork,
  greenSoft: 'rgba(52,211,153,0.14)',
  orange: sig.gold,
  orangeText: scheme === 'dark' ? sig.gold : '#B7791F',
  orangeSoft: 'rgba(245,196,81,0.16)',
  red: base.danger,
  redText: base.danger,
  redSoft: base.dangerSoft,
  codeBg: scheme === 'dark' ? '#0E0E11' : '#111114',
  codeText: '#E4E4E7',
  onTint: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.55)',
};

/** Solid avatar/tile fills (no gradients): the design's swatches. */
export const swatches = ['#7C5CFF', '#1E3A8A', '#B45309', '#DB2777', '#0F766E', '#7C3AED', '#2563EB', '#BE185D'];
export function swatchFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return swatches[h % swatches.length];
}
/** Back-compat for code that asked for a [background, foreground] pair. */
export function pastelFor(seed: string): [string, string] {
  return [swatchFor(seed), '#FFFFFF'];
}

// ---------------------------------------------------------------- type
export type Weight = 300 | 400 | 500 | 600;
const geist: Record<Weight, string> = { 300: 'Geist_300Light', 400: 'Geist_400Regular', 500: 'Geist_500Medium', 600: 'Geist_600SemiBold' };
/** Geist at the given weight (300 to 500; 600 only where it really helps). */
export function weight(w: Weight): TextStyle {
  return { fontFamily: geist[w], fontWeight: 'normal' };
}
export const serifItalic: TextStyle = { fontFamily: 'InstrumentSerif_400Regular_Italic', fontWeight: 'normal' };
export const monoFamily = 'GeistMono_400Regular';
export const mono = monoFamily;

export const type = {
  display: { fontSize: 40, lineHeight: 44, letterSpacing: -1.6, ...weight(300) }, // "Learn what you're missing."
  largeTitle: { fontSize: 34, lineHeight: 40, letterSpacing: -1.2, ...weight(400) }, // "Today's games."
  title: { fontSize: 26, lineHeight: 32, letterSpacing: -0.8, ...weight(500) }, // profile name, wordmark
  title2: { fontSize: 22, lineHeight: 28, letterSpacing: -0.5, ...weight(400) },
  headline: { fontSize: 18, lineHeight: 23, letterSpacing: -0.3, ...weight(500) }, // post titles
  navTitle: { fontSize: 17, lineHeight: 22, ...weight(500) },
  body: { fontSize: 15, lineHeight: 20, ...weight(400) },
  bodyMedium: { fontSize: 15, lineHeight: 20, ...weight(500) },
  callout: { fontSize: 14, lineHeight: 20, ...weight(400) },
  footnote: { fontSize: 13, lineHeight: 18, ...weight(400) },
  caption: { fontSize: 12, lineHeight: 16, ...weight(400) },
  tiny: { fontSize: 11, lineHeight: 14, ...weight(400) },
  // compat names used by older components
  subhead: { fontSize: 14, lineHeight: 20, ...weight(400) },
  tabLabel: { fontSize: 10, lineHeight: 12, ...weight(400) },
  button: { fontSize: 16, lineHeight: 20, ...weight(500) },
  buttonSmall: { fontSize: 13, lineHeight: 16, ...weight(500) },
  badge: { fontSize: 11, lineHeight: 14, ...weight(500) },
  /** Geist Mono labels, IDs, stats: 9-12 px uppercase with wide tracking. */
  mono: { fontFamily: monoFamily, fontSize: 11, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' as const },
  monoSmall: { fontFamily: monoFamily, fontSize: 9.5, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase' as const },
} satisfies Record<string, TextStyle>;

// ---------------------------------------------------------------- shape and spacing
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };
export const radius = { card: 18, hero: 28, tile: 16, bubble: 18, button: 999, pill: 999, input: 12, thread: 9 };
export const size = { button: 50, pill: 34, touch: 44, hairline: 0.5, tabBar: 56 };
export const iconStroke = 1.6;
