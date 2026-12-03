// Illustrated cosmetics: a tiny vector scene format drawn by two renderers.
//  - Skia (IlloSkia.tsx) animates it live: profile header, Customize preview.
//  - react-native-svg (IlloSvg.tsx) draws one still frame: feeds, chat, lists and item tiles (no GPU canvas needed).
// Pure data + maths only. Colours may be "$1".."$3" to take the item's art.colors.

export type Stop = [number, string];
export type Grad =
  | { lin: [number, number, number, number]; s: Stop[] }
  | { rad: [number, number, number]; s: Stop[] };
export type Fill = string | Grad;

/** Static transforms, applied in order (like SVG `transform`). */
export type Tf = { t: [number, number] } | { r: number; o?: [number, number] } | { s: [number, number]; o?: [number, number] };

/**
 * Animations, all looping on period `p` seconds with phase `ph` (0..1):
 * bob (translate y by ±a), sway (rotate ±a degrees about o), spin (full turns about o, dir -1 reverses),
 * pulse (scale 1±a about o), flap (scale x between 1 and 1-a about o, for wings), drift (move dx,dy then wrap),
 * twinkle (opacity between min and 1), blink (on for `duty` of the period), burst (scale 0.2→1 while fading out),
 * flip (scale x through -1..1 like a spinning coin), hover (translate x by ±a).
 */
export type Anim =
  | { k: 'bob' | 'hover'; a: number; p: number; ph?: number }
  | { k: 'sway' | 'pulse' | 'flap'; a: number; p: number; o: [number, number]; ph?: number }
  | { k: 'spin'; p: number; o: [number, number]; dir?: number; ph?: number }
  | { k: 'drift'; dx: number; dy: number; p: number; ph?: number }
  | { k: 'twinkle'; p: number; ph?: number; min?: number }
  | { k: 'blink'; p: number; ph?: number; duty: number }
  | { k: 'burst' | 'flip'; p: number; o: [number, number]; ph?: number };

export interface Node {
  /** Shapes (one per node): SVG path, circle [cx,cy,r], rect [x,y,w,h,rx?], ellipse [cx,cy,rx,ry]. */
  d?: string;
  c?: [number, number, number];
  r?: [number, number, number, number, number?];
  e?: [number, number, number, number];
  fill?: Fill;
  stroke?: Fill;
  sw?: number;
  cap?: 'round' | 'butt' | 'square';
  op?: number;
  /** Soft glow (blur radius in view units). Live only; the still frame draws a faint halo instead. */
  glow?: number;
  tf?: Tf[];
  a?: Anim[];
  g?: Node[];
  /** Clip this node's children (g) to an SVG path in the node's own coordinates: shading cut to a silhouette. */
  clip?: string;
}

export interface Illo {
  /** View box size. */
  vb: [number, number];
  /** How the view box fits the canvas: cover (slice) or contain (meet). Anchor picks the part kept when slicing. */
  fit?: 'slice' | 'meet';
  anchor?: 'top' | 'mid' | 'bottom';
  /** Background colour under everything (scenes). */
  bg?: Fill;
  nodes: Node[];
}

// ------------------------------------------------------------------ deterministic randomness
export function rnd(i: number) {
  'worklet';
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// ------------------------------------------------------------------ animation maths (shared by both renderers)
export type Op = { t: [number, number] } | { r: number; o: [number, number] } | { s: [number, number]; o: [number, number] };

const TAU = Math.PI * 2;
function frac(x: number) {
  'worklet';
  return x - Math.floor(x);
}

/** Transform ops and opacity multiplier for a node's animations at time `t` seconds. */
export function animAt(anims: Anim[] | undefined, t: number): { ops: Op[]; op: number } {
  'worklet';
  const ops: Op[] = [];
  let op = 1;
  if (!anims) return { ops, op };
  for (let i = 0; i < anims.length; i++) {
    const a = anims[i];
    const ph = a.ph ?? 0;
    const f = frac(t / a.p + ph);
    const s = Math.sin(f * TAU);
    switch (a.k) {
      case 'bob':
        ops.push({ t: [0, s * a.a] });
        break;
      case 'hover':
        ops.push({ t: [s * a.a, 0] });
        break;
      case 'sway':
        ops.push({ r: s * a.a, o: a.o });
        break;
      case 'spin':
        ops.push({ r: f * 360 * (a.dir ?? 1), o: a.o });
        break;
      case 'pulse': {
        const k = 1 + s * a.a;
        ops.push({ s: [k, k], o: a.o });
        break;
      }
      case 'flap':
        ops.push({ s: [1 - a.a * (0.5 + 0.5 * s), 1], o: a.o });
        break;
      case 'flip':
        ops.push({ s: [Math.cos(f * TAU), 1], o: a.o });
        break;
      case 'drift':
        ops.push({ t: [a.dx * f, a.dy * f] });
        // Fade in and out at the ends of the loop so wrapping is invisible.
        op *= Math.min(1, f * 8, (1 - f) * 8);
        break;
      case 'twinkle': {
        const m = a.min ?? 0.15;
        op *= m + (1 - m) * (0.5 + 0.5 * s);
        break;
      }
      case 'blink':
        op *= f < a.duty ? 1 : 0;
        break;
      case 'burst': {
        const k = 0.2 + 0.8 * Math.sqrt(f);
        ops.push({ s: [k, k], o: a.o });
        op *= 1 - f;
        break;
      }
    }
  }
  return { ops, op };
}

export function staticOps(tf: Tf[] | undefined): Op[] {
  if (!tf) return [];
  return tf.map((x) => ('t' in x ? x : 'r' in x ? { r: x.r, o: x.o ?? [0, 0] } : { s: x.s, o: x.o ?? [0, 0] }));
}

/** View box → canvas placement. */
export function fitBox(vb: [number, number], w: number, h: number, fit: 'slice' | 'meet' = 'meet', anchor: 'top' | 'mid' | 'bottom' = 'mid') {
  const k = fit === 'slice' ? Math.max(w / vb[0], h / vb[1]) : Math.min(w / vb[0], h / vb[1]);
  const dx = (w - vb[0] * k) / 2;
  const free = h - vb[1] * k;
  const dy = anchor === 'top' ? 0 : anchor === 'bottom' ? free : free / 2;
  return { k, dx, dy };
}

export function tint(col: string, colors: string[]) {
  if (col[0] !== '$') return col;
  const i = Number(col[1]) - 1;
  return colors[i] ?? colors[0] ?? '#FFFFFF';
}

// ------------------------------------------------------------------ geometry helpers (return path strings)
const f1 = (n: number) => Math.round(n * 100) / 100;

export function star(cx: number, cy: number, r1: number, r2: number, n = 5, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    d += `${i ? 'L' : 'M'}${f1(cx + Math.cos(a) * r)} ${f1(cy + Math.sin(a) * r)}`;
  }
  return d + 'Z';
}

/** Four-point sparkle (the classic "shine" glint). */
export function sparkle(cx: number, cy: number, r: number) {
  const k = r * 0.16;
  return `M${f1(cx)} ${f1(cy - r)}Q${f1(cx + k)} ${f1(cy - k)} ${f1(cx + r)} ${f1(cy)}Q${f1(cx + k)} ${f1(cy + k)} ${f1(cx)} ${f1(cy + r)}Q${f1(cx - k)} ${f1(cy + k)} ${f1(cx - r)} ${f1(cy)}Q${f1(cx - k)} ${f1(cy - k)} ${f1(cx)} ${f1(cy - r)}Z`;
}

export function heart(cx: number, cy: number, s: number) {
  return `M${f1(cx)} ${f1(cy + s * 0.9)}C${f1(cx - s * 1.3)} ${f1(cy + s * 0.1)} ${f1(cx - s * 1.1)} ${f1(cy - s * 0.95)} ${f1(cx)} ${f1(cy - s * 0.35)}C${f1(cx + s * 1.1)} ${f1(cy - s * 0.95)} ${f1(cx + s * 1.3)} ${f1(cy + s * 0.1)} ${f1(cx)} ${f1(cy + s * 0.9)}Z`;
}

/** A pointed leaf/petal from (x,y) pointing at angle `deg`, length `len`, width `w`. */
export function leaf(x: number, y: number, len: number, w: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const px = -uy * w;
  const py = ux * w;
  const tx = x + ux * len;
  const ty = y + uy * len;
  const mx = x + ux * len * 0.5;
  const my = y + uy * len * 0.5;
  return `M${f1(x)} ${f1(y)}Q${f1(mx + px)} ${f1(my + py)} ${f1(tx)} ${f1(ty)}Q${f1(mx - px)} ${f1(my - py)} ${f1(x)} ${f1(y)}Z`;
}

/** Five-petal blossom as separate petal paths joined into one. */
export function blossom(cx: number, cy: number, r: number, rot = 0) {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = ((rot + i * 72 - 90) * Math.PI) / 180;
    const bx = cx + Math.cos(a) * r * 0.15;
    const by = cy + Math.sin(a) * r * 0.15;
    const tx = cx + Math.cos(a) * r;
    const ty = cy + Math.sin(a) * r;
    const pa = a + Math.PI / 2;
    const w = r * 0.55;
    // Notched tip like a cherry petal.
    const nx = cx + Math.cos(a) * r * 0.82;
    const ny = cy + Math.sin(a) * r * 0.82;
    d += `M${f1(bx)} ${f1(by)}C${f1(bx + Math.cos(pa) * w)} ${f1(by + Math.sin(pa) * w)} ${f1(tx + Math.cos(pa) * w * 0.7)} ${f1(ty + Math.sin(pa) * w * 0.7)} ${f1(tx + Math.cos(pa) * w * 0.25)} ${f1(ty + Math.sin(pa) * w * 0.25)}L${f1(nx)} ${f1(ny)}L${f1(tx - Math.cos(pa) * w * 0.25)} ${f1(ty - Math.sin(pa) * w * 0.25)}C${f1(tx - Math.cos(pa) * w * 0.7)} ${f1(ty - Math.sin(pa) * w * 0.7)} ${f1(bx - Math.cos(pa) * w)} ${f1(by - Math.sin(pa) * w)} ${f1(bx)} ${f1(by)}Z`;
  }
  return d;
}

/** Pixel art from rows of characters ('#' = filled) at (x,y) with pixel size px. */
export function pixels(rows: string[], x: number, y: number, px: number, ch = '#') {
  let d = '';
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === ch) d += `M${f1(x + i * px)} ${f1(y + j * px)}h${f1(px)}v${f1(px)}h${f1(-px)}Z`;
  });
  return d;
}

/** A soft sine wave band across [x0,x1] at baseline y, filled down to `bottom`. */
export function wave(x0: number, x1: number, y: number, amp: number, len: number, bottom: number, phase = 0) {
  let d = `M${f1(x0)} ${f1(bottom)}L${f1(x0)} ${f1(y)}`;
  for (let x = x0; x <= x1 + len / 8; x += len / 8) d += `L${f1(x)} ${f1(y + Math.sin(((x + phase) / len) * Math.PI * 2) * amp)}`;
  return d + `L${f1(x1 + len)} ${f1(bottom)}Z`;
}

/** Arc path on a circle (degrees, 0 = right, clockwise). */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + Math.cos((a * Math.PI) / 180) * r, cy + Math.sin((a * Math.PI) / 180) * r];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M${f1(x0)} ${f1(y0)}A${f1(r)} ${f1(r)} 0 ${large} ${a1 > a0 ? 1 : 0} ${f1(x1)} ${f1(y1)}`;
}

export const lin = (x1: number, y1: number, x2: number, y2: number, ...s: Stop[]): Grad => ({ lin: [x1, y1, x2, y2], s });
export const rad = (cx: number, cy: number, r: number, ...s: Stop[]): Grad => ({ rad: [cx, cy, r], s });
/** Mirror a group left-right about x = cx. */
export const mirror = (cx: number, g: Node[]): Node => ({ tf: [{ s: [-1, 1], o: [cx, 0] }], g });

/**
 * Particle emitter: `n` copies of `sprite(i)` (drawn around 0,0) spread over the box, each drifting by (dx,dy) per loop,
 * with optional extra per-particle animations (sway, spin, flap...).
 */
export function emitter(opts: {
  n: number;
  box: [number, number, number, number];
  dx: number;
  dy: number;
  p: number;
  sprite: (i: number) => Node[];
  extra?: (i: number) => Anim[];
  scale?: [number, number];
  seed?: number;
  /** Randomise start positions along the drift axis too (fireflies, bursts). */
  scatter?: boolean;
}): Node[] {
  const [bx, by, bw, bh] = opts.box;
  const seed = opts.seed ?? 1;
  const out: Node[] = [];
  for (let i = 0; i < opts.n; i++) {
    const r1 = rnd(i * 7.13 + seed);
    const r2 = rnd(i * 3.71 + seed * 2.3);
    const r3 = rnd(i * 5.17 + seed * 4.1);
    const sc = opts.scale ? opts.scale[0] + (opts.scale[1] - opts.scale[0]) * r3 : 1;
    // Start at the leading edge of the drift and spread across the other axis (or anywhere, when scattered).
    let startX = bx + r1 * bw;
    let startY = by + r2 * bh;
    if (!opts.scatter) {
      if (opts.dy !== 0) startY = opts.dy > 0 ? by : by + bh;
      if (opts.dx !== 0 && opts.dy === 0) startX = opts.dx > 0 ? bx : bx + bw;
      if (opts.dx !== 0 && opts.dy !== 0) startX = bx + r1 * bw - opts.dx * 0.5;
    }
    out.push({
      a: [{ k: 'drift', dx: opts.dx, dy: opts.dy, p: opts.p * (0.75 + r2 * 0.5), ph: r1 }],
      g: [{ tf: [{ t: [startX, startY] }, { s: [sc, sc] }], a: opts.extra?.(i), g: opts.sprite(i) }],
    });
  }
  return out;
}
