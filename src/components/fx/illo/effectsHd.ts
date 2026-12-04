// Redesigned profile effects (HD). View box 300 x 260, anchored to the top, transparent: sprites play over the whole
// profile card. Density sits on the edges, corners and the cover band; the middle (avatar, name, bio) stays light.
import { Anim, arc, blossom, Illo, lin, Node, rad, rnd, sparkle } from './kit';

const W = 300;
const H = 260;
const fx = (nodes: Node[]): Illo => ({ vb: [W, H], fit: 'slice', anchor: 'top', nodes });
const f2 = (n: number) => Math.round(n * 100) / 100;

/** One particle: starts at (x, y), drifts by (dx, dy) every `p` seconds from phase `ph`, scaled by `s`. */
function mote(x: number, y: number, dx: number, dy: number, p: number, ph: number, s: number, g: Node[], extra?: Anim[], op = 1): Node {
  return { a: [{ k: 'drift', dx, dy, p, ph }], op, g: [{ tf: [{ t: [x, y] }, { s: [s, s] }], a: extra, g }] };
}

/** Twinkling glint that pulses as it blinks. */
const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF', p = 2.6): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.6,
  a: [{ k: 'twinkle', p, ph, min: 0 }, { k: 'pulse', a: 0.35, p, o: [x, y], ph }],
});

// ================================================================ sakura storm
const PINK_OUT = '#C8487F';
/** A notched cherry petal pointing up, centred on 0,0, half-length s. */
const petalPath = (s: number) =>
  `M0 ${f2(s)}C${f2(-s * 0.95)} ${f2(s * 0.35)} ${f2(-s * 0.85)} ${f2(-s * 0.62)} ${f2(-s * 0.26)} ${f2(-s * 0.98)}L0 ${f2(-s * 0.66)}L${f2(s * 0.26)} ${f2(-s * 0.98)}C${f2(s * 0.85)} ${f2(-s * 0.62)} ${f2(s * 0.95)} ${f2(s * 0.35)} 0 ${f2(s)}Z`;

/** Near petal: crisp outline, 3-tone shading, vein and a white edge highlight. */
const petalNear = (s: number, deep = false): Node[] => [
  {
    d: petalPath(s),
    fill: lin(0, s, 0, -s, [0, '#FFFFFF'], [0.35, '#FFD3E4'], [0.75, deep ? '#FF7FB0' : '#FF9CC2'], [1, deep ? '#E8558F' : '#F47BAA']),
    stroke: PINK_OUT,
    sw: 0.7,
    // soft focus: these are closest to the lens
    glow: 1.8,
  },
  { d: `M${f2(s * 0.2)} ${f2(-s * 0.85)}C${f2(s * 0.78)} ${f2(-s * 0.5)} ${f2(s * 0.85)} ${f2(s * 0.2)} ${f2(s * 0.15)} ${f2(s * 0.8)}`, stroke: '#E0679A', sw: s * 0.16, op: 0.45 },
  { d: `M0 ${f2(s * 0.85)}Q${f2(-s * 0.12)} 0 0 ${f2(-s * 0.55)}`, stroke: '#E86A9E', sw: 0.6, op: 0.7 },
  { d: `M${f2(-s * 0.55)} ${f2(-s * 0.45)}Q${f2(-s * 0.62)} ${f2(s * 0.1)} ${f2(-s * 0.3)} ${f2(s * 0.55)}`, stroke: '#FFFFFF', sw: s * 0.14, op: 0.9 },
];
/** Mid petal: softer, no outline. */
const petalMid = (s: number): Node[] => [
  { d: petalPath(s), fill: lin(0, s, 0, -s, [0, '#FFF4F8'], [0.5, '#FFB8D2'], [1, '#F27FAE']) },
  { d: `M${f2(-s * 0.5)} ${f2(-s * 0.4)}Q${f2(-s * 0.55)} ${f2(s * 0.1)} ${f2(-s * 0.25)} ${f2(s * 0.5)}`, stroke: '#FFFFFF', sw: s * 0.14, op: 0.8 },
];
/** Far petal: pale, hazy, lavender-pink (atmospheric depth). */
const petalFar = (s: number): Node[] => [{ d: petalPath(s), fill: lin(0, s, 0, -s, [0, '#FFE1EE'], [1, '#FF86BC']), glow: 1.2 }];

/** A full five-petal blossom with gold stamens. */
const flower = (r: number): Node[] => {
  const stamens: Node[] = [];
  let d = '';
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    const l = r * (k % 2 ? 0.42 : 0.52);
    d += `M${f2(Math.cos(a) * r * 0.14)} ${f2(Math.sin(a) * r * 0.14)}L${f2(Math.cos(a) * l)} ${f2(Math.sin(a) * l)}`;
    stamens.push({ c: [f2(Math.cos(a) * l), f2(Math.sin(a) * l), r * 0.075], fill: '#FFD45C' });
  }
  return [
    { c: [0, 0, r * 1.25], fill: rad(0, 0, r * 1.25, [0, '#FF9CC455'], [1, '#FF9CC400']) },
    { d: blossom(0, 0, r), fill: rad(0, 0, r, [0, '#E04A86'], [0.3, '#FF9CC2'], [0.7, '#FFD6E6'], [1, '#FFFFFF']), stroke: PINK_OUT, sw: 0.8 },
    { d: blossom(0, 0, r * 0.62, 0), fill: '#FFFFFF', op: 0.18 },
    { d: d, stroke: '#C2306F', sw: 0.55 },
    ...stamens,
    { c: [0, 0, r * 0.16], fill: '#B8235F' },
  ];
};

/**
 * The effect layer is 260 px tall in the app and the view box is scaled to the card's width, so on a phone only the top
 * ~200-236 units show. Every moving sprite ends its loop (and fades out) above BOT, so nothing is sliced at the bottom.
 */
const BOT = 192;
/** Text-safe zone: the left 60% of the card, from the avatar's top to the bio. Big sprites stay out of it. */
const frac = (n: number) => ((n % 1) + 1) % 1;

/** Petal particle set: tier 0 far (small, dim, slow), 1 mid, 2 near (big, soft-focus, fast). Paths end above BOT. */
function petals(n: number, tier: 0 | 1 | 2, seed: number, spawn: [number, number][], y0 = -24, slope?: number): Node[] {
  const out: Node[] = [];
  for (let i = 0; i < n; i++) {
    const r1 = rnd(i * 7.13 + seed);
    const r2 = rnd(i * 3.71 + seed * 2.3);
    const r3 = rnd(i * 5.17 + seed * 4.1);
    const [a, b] = spawn[i % spawn.length];
    const x = a + (b - a) * r1;
    const s = tier === 0 ? 2 + r3 * 1.1 : tier === 1 ? 4.6 + r3 * 1.8 : 9 + r3 * 3;
    const sprite = tier === 0 ? petalFar(s) : tier === 1 ? petalMid(s) : petalNear(s, i % 3 === 0);
    const dy = BOT - y0;
    const dx = dy * (slope ?? (tier === 0 ? 0.3 : tier === 1 ? 0.36 : 0.24));
    const speed = (tier === 0 ? 13 : tier === 1 ? 24 : 36) * (0.85 + r2 * 0.3);
    const p = Math.hypot(dx, dy) / speed;
    out.push(
      mote(x, y0, f2(dx), f2(dy), f2(p), r2, 1, [
        {
          // swirl: a wide sway around a far pivot bends the straight drift into a gentle S
          a: [{ k: 'sway', a: 8 + r3 * 8, p: 3 + r1 * 2, o: [-40, -60], ph: r1 }],
          g: [{ a: [{ k: 'spin', p: 3 + r3 * 4, o: [0, 0], dir: i % 2 ? 1 : -1, ph: r2 }, { k: 'flip', p: 1.6 + r1 * 1.6, o: [0, 0], ph: r3 }], g: sprite }],
        },
      ], undefined, tier === 0 ? 0.4 : tier === 1 ? 0.92 : 0.72),
    );
  }
  return out;
}

/** Cherry branch reaching in from the top-right corner (drawn small, scaled up where it is placed). */
const branch: Node = {
  a: [{ k: 'sway', a: 2.2, p: 5, o: [300, 0] }],
  g: [
    { d: 'M304 6C284 10 270 6 252 14C240 19 232 18 222 16', stroke: '#2A1426', sw: 5, cap: 'round' },
    { d: 'M304 6C284 10 270 6 252 14C240 19 232 18 222 16', stroke: lin(222, 16, 304, 6, [0, '#7A3E52'], [1, '#4A2236']), sw: 3.2, cap: 'round' },
    { d: 'M270 8C276 18 274 26 280 34', stroke: '#2A1426', sw: 3.4, cap: 'round' },
    { d: 'M270 8C276 18 274 26 280 34', stroke: '#6A3448', sw: 1.8, cap: 'round' },
    { d: 'M252 14C250 6 244 2 238 0', stroke: '#2A1426', sw: 2.6, cap: 'round' },
    { d: 'M252 14C250 6 244 2 238 0', stroke: '#6A3448', sw: 1.2, cap: 'round' },
    { d: 'M258 10C266 8 276 7 290 8', stroke: '#B07088', sw: 0.8, op: 0.6 },
    // buds
    { e: [221, 15, 3.2, 2.4], fill: lin(218, 13, 224, 17, [0, '#FFC2D8'], [1, '#E2508A']), stroke: PINK_OUT, sw: 0.6 },
    { e: [281, 36, 2.4, 3], fill: lin(279, 33, 283, 39, [0, '#FFC2D8'], [1, '#E2508A']), stroke: PINK_OUT, sw: 0.6 },
    { d: 'M216 14L219 16M223 19L222 16', stroke: '#5E8F4A', sw: 1, cap: 'round' },
    // little leaves
    { d: 'M262 12Q268 22 276 20Q270 12 262 12Z', fill: lin(262, 12, 276, 20, [0, '#A6D676'], [1, '#4F8A3C']), stroke: '#2E5426', sw: 0.6 },
    { d: 'M240 17Q236 27 228 28Q232 19 240 17Z', fill: lin(240, 17, 228, 28, [0, '#A6D676'], [1, '#4F8A3C']), stroke: '#2E5426', sw: 0.6 },
    // blossoms on the branch
    { tf: [{ t: [248, 20] }], a: [{ k: 'sway', a: 6, p: 3.2, o: [0, 0], ph: 0.1 }], g: flower(9.5) },
    { tf: [{ t: [288, 18] }], a: [{ k: 'sway', a: 5, p: 3.8, o: [0, 0], ph: 0.5 }], g: flower(11.5) },
    { tf: [{ t: [268, 28] }], a: [{ k: 'sway', a: 7, p: 2.9, o: [0, 0], ph: 0.8 }], g: flower(7) },
    { tf: [{ t: [232, 8] }], a: [{ k: 'sway', a: 6, p: 3.4, o: [0, 0], ph: 0.3 }], g: flower(6.5) },
    { tf: [{ t: [224, 24] }], a: [{ k: 'sway', a: 8, p: 3.1, o: [0, 0], ph: 0.6 }], g: flower(5) },
  ],
};

/** Full blossoms tumbling down the right side (out of the text zone). */
const tumblers: Node[] = [
  [214, -30, 0.05, 11],
  [250, 30, 0.55, 9],
  [190, -30, 0.35, 8],
  [262, -36, 0.8, 10],
  [236, -30, 0.25, 7],
].map(([x, y, ph, r], i) =>
  mote(x, y, 40, BOT - y, 9 + i * 1.3, ph, 1, [{ a: [{ k: 'spin', p: 7 + i, o: [0, 0], dir: i % 2 ? -1 : 1 }, { k: 'flip', p: 4 + i * 0.7, o: [0, 0], ph: ph }], g: flower(r) }], [
    { k: 'hover', a: 10, p: 4.2, ph: ph },
  ]),
);

/** Wind gust: every 5 s the whole petal flow is shoved sideways and tilted, then eases back. */
const gust = (g: Node[]): Node => ({
  a: [
    { k: 'hover', a: 9, p: 5 },
    { k: 'hover', a: 5, p: 2.5 },
    { k: 'sway', a: 3, p: 5, o: [150, -220] },
  ],
  g,
});

const sakura_storm = fx([
  // soft pink glow in the top corners for depth
  { c: [292, 10, 80], fill: rad(292, 10, 80, [0, '#FF8DBB3A'], [1, '#FF8DBB00']) },
  { c: [20, 14, 46], fill: rad(20, 14, 46, [0, '#FFC2DA22'], [1, '#FFC2DA00']) },
  ...[
    [34, 22, 9],
    [270, 150, 12],
    [288, 96, 6],
    [120, 12, 6],
  ].map(([x, y, r], i): Node => ({ c: [x, y, r], fill: rad(x, y, r, [0, '#FFB3D6AA'], [0.45, '#FF7AB455'], [1, '#FF7AB400']), a: [{ k: 'twinkle', p: 4 + i, ph: rnd(i + 30), min: 0.3 }] })),
  gust([
    // far layer: tiny, dim, slow; the only petals allowed over the text
    ...petals(30, 0, 3, [[-60, 40], [20, 200], [150, 300], [200, 300]]),
    // mid layer: right half and the cover band
    ...petals(22, 1, 5, [[150, 290], [200, 300], [170, 260], [230, 300], [90, 170]]),
    // petals shed by the branch, falling down the right edge
    ...petals(10, 1, 31, [[196, 292]], 18, -0.12),
    // left edge: a thin vertical curtain outside the text column
    ...petals(6, 1, 41, [[-8, 6]], -24, 0.03),
  ]),
  ...Array.from({ length: 7 }, (_, i): Node => {
    const s = 4.4 + rnd(i + 70) * 2;
    const y0 = -8 + rnd(i + 71) * 30;
    return mote(-20 + rnd(i + 72) * 60, y0, 120, 44 - y0, 4.5 + rnd(i + 73) * 2, rnd(i + 74), 1, [
      { a: [{ k: 'spin', p: 3 + i * 0.4, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'flip', p: 1.8 + rnd(i) * 1.2, o: [0, 0], ph: rnd(i + 75) }], g: petalMid(s) },
    ], undefined, 0.9);
  }),
  { tf: [{ s: [1.35, 1.35], o: [300, 0] }], g: [branch] },
  gust([
    ...tumblers,
    // near layer: big, soft-focus, fast, right edge only
    ...petals(9, 2, 9, [[196, 250], [230, 290], [210, 280]]),
  ]),
  glint(196, 34, 4.5, 0.1),
  glint(290, 120, 3.5, 0.45, '#FFE3EF'),
  glint(150, 20, 2.6, 0.6, '#FFE3EF'),
  glint(270, 176, 3, 0.85),
]);

// ================================================================ bubble pop
const IRI = (r: number) => lin(-r, -r, r, r, [0, '#FF8AD8'], [0.35, '#FFE27A'], [0.65, '#7FEFFF'], [1, '#FF8AD8']);
/** Muted rim for small background bubbles (depth). */
const IRI_SOFT = (r: number) => lin(-r, -r, r, r, [0, '#F2B8E4'], [0.35, '#F2E2B4'], [0.65, '#B4EAF2'], [1, '#F2B8E4']);
/** Oil-film hue pairs: each bubble gets its own swirl. */
const FILMS: [string, string][] = [
  ['#FF7FD0', '#6FE8FF'],
  ['#FFD36E', '#B48CFF'],
  ['#7CF5C4', '#FF8AD8'],
  ['#6EC8FF', '#FFE27A'],
  ['#C58AFF', '#7CF5C4'],
];
const circ = (r: number) => `M${f2(-r)} 0A${f2(r)} ${f2(r)} 0 1 0 ${f2(r)} 0A${f2(r)} ${f2(r)} 0 1 0 ${f2(-r)} 0Z`;

/**
 * A clear soap bubble lit from the top left: transparent body, faint white rim gradient, a dusky tint on the shadow side,
 * an oil-film swirl (own angle, offset, colours) that slowly turns inside the bubble, a rim that is thin on the lit side
 * and fuller on the shadow side, a big specular arc, a secondary window highlight and a dot. Small ones are muted.
 */
const bubble = (r: number, v: number): Node[] => {
  const soft = r < 7;
  const [c1, c2] = FILMS[v % FILMS.length];
  const rim = soft ? IRI_SOFT(r) : IRI(r);
  const ang = f2(rnd(v * 3.1 + 1) * 180);
  const off = f2((rnd(v * 1.7 + 2) - 0.5) * r * 0.7);
  const k = f2(r * (0.25 + rnd(v * 2.3 + 3) * 0.45));
  const band = (y: number, w: number, a: string, b: string): Node => ({
    d: `M${f2(-r)} ${f2(y)}C${f2(-r * 0.4)} ${f2(y + k)} ${f2(r * 0.2)} ${f2(y - k)} ${f2(r)} ${f2(y + r * 0.12)}`,
    stroke: lin(-r, 0, r, 0, [0, a + '00'], [0.5, a + '6A'], [1, b + '00']),
    sw: f2(r * w),
    cap: 'round',
  });
  const swirl: Node[] = [band(off, 0.2, c1, c2)];
  if (v % 2 === 0) swirl.push(band(off + r * 0.38, 0.12, c2, c1));
  const nodes: Node[] = [
    // shadow side: faint dusky violet on the lower right, away from the light
    { c: [0, 0, r], fill: rad(-r * 0.4, -r * 0.4, r * 1.75, [0, '#1A103000'], [0.62, '#1A103000'], [1, '#1A10305A']) },
    { c: [0, 0, r], fill: rad(0, 0, r, [0, '#FFFFFF00'], [0.6, '#FFFFFF06'], [1, '#FFFFFF30']) },
    // oil film, clipped to the bubble and turning slowly
    { clip: circ(r * 0.96), g: [{ a: [{ k: 'spin', p: f2(8 + rnd(v + 5) * 8), o: [0, 0], dir: v % 2 ? 1 : -1, ph: rnd(v + 6) }], g: [{ tf: [{ r: ang }], g: swirl }] }] },
    // rim: hairline all round, fuller on the shadow side (lower right)
    { c: [0, 0, r], stroke: rim, sw: f2(Math.max(0.7, r * 0.055)) },
    { d: arc(0, 0, r * 0.985, -40, 160), stroke: rim, sw: f2(Math.max(0.9, r * 0.1)), cap: 'round' },
    { d: arc(0, 0, r * 0.975, 0, 115), stroke: rim, sw: f2(Math.max(1.1, r * 0.15)), cap: 'round' },
    // thin dark inner rim on the shadow side
    { d: arc(0, 0, r * 0.86, -10, 125), stroke: '#140A2A', sw: f2(Math.max(0.5, r * 0.045)), op: 0.4 },
    // big specular arc, secondary window highlight, dot
    { d: arc(0, 0, r * 0.7, 198, 262), stroke: '#FFFFFF', sw: f2(Math.max(1.2, r * 0.14)), cap: 'round' },
    { d: arc(0, 0, r * 0.64, 24, 52), stroke: '#FFFFFF', sw: f2(Math.max(0.7, r * 0.075)), cap: 'round', op: 0.55 },
    { c: [f2(-r * 0.5), f2(-r * 0.12), f2(Math.max(0.6, r * 0.06))], fill: '#FFFFFF' },
  ];
  // small background bubbles: no shadow tint or dark rim, so they stay airy instead of grey
  return soft ? [{ op: 0.85, g: nodes.filter((_, i) => i !== 0 && i !== 6) }] : nodes;
};

/** Burst: the film tears into bright curled shards and clear droplets fly outward (scaled out by the burst, fading). */
const burstBits = (r: number, v: number): Node[] => {
  const cols = ['#FF7FD0', '#FFD95C', '#5FF0FF', '#C58AFF', '#6DF7BE', '#FF9AE6'];
  const out: Node[] = [];
  [12, 66, 124, 178, 236, 292].forEach((deg, i) => {
    const a = ((deg + rnd(i + v) * 22) * Math.PI) / 180;
    const len = 0.4 + rnd(i * 3 + v) * 0.35;
    const r0 = r * 1.0;
    const r1 = r * (1.5 + rnd(i * 5 + v) * 0.5);
    const x0 = Math.cos(a) * r0;
    const y0 = Math.sin(a) * r0;
    const x1 = Math.cos(a + len) * r1;
    const y1 = Math.sin(a + len) * r1;
    const cx = Math.cos(a + len * 0.5) * r0 * 1.05;
    const cy = Math.sin(a + len * 0.5) * r0 * 1.05;
    const d = `M${f2(x0)} ${f2(y0)}Q${f2(cx)} ${f2(cy)} ${f2(x1)} ${f2(y1)}`;
    out.push({ d, stroke: cols[(i + v) % 6], sw: f2(Math.max(1.6, r * (0.2 - i * 0.012))), cap: 'round', glow: 1.5 }, { d, stroke: '#FFFFFF', sw: f2(Math.max(0.6, r * 0.05)), cap: 'round' });
  });
  // 5 clear droplets: tiny bubbles with a coloured rim and a glint
  [38, 138, 204, 258, 326].forEach((deg, i) => {
    const a = ((deg + rnd(i * 7 + v) * 18) * Math.PI) / 180;
    const s = f2(Math.max(1.2, r * (0.15 + rnd(i * 2 + v) * 0.1)));
    const dist = r * (1.9 + rnd(i * 9 + v) * 0.6);
    const x = f2(Math.cos(a) * dist);
    const y = f2(Math.sin(a) * dist);
    out.push({ c: [x, y, s], fill: '#FFFFFF24', stroke: cols[(i + v + 2) % 6], sw: f2(Math.max(0.7, s * 0.3)) }, { c: [f2(x - s * 0.35), f2(y - s * 0.35), f2(s * 0.32)], fill: '#FFFFFF' });
  });
  return out;
};

/** Show `g` only during [start, start + 1/m) of the loop, playing one burst over exactly that window. */
const during = (p: number, ph: number, start: number, m: number, g: Node[]): Node => ({
  a: [{ k: 'blink', p, ph: frac(ph - start), duty: 1 / m }],
  g: [{ a: [{ k: 'burst', p: p / m, o: [0, 0], ph: frac(m * (ph - start)) }], g }],
});

/**
 * A rising bubble that wobbles (bigger ones squash and stretch). With `popAt` it squashes just before popAt (fraction of
 * the loop), flashes white for a blink, then tears into shards and droplets. It drifts by (dx, -rise) every p seconds and
 * fades in and out at the ends of its path.
 */
function riser(x: number, y0: number, r: number, dx: number, rise: number, p: number, ph: number, popAt: number, v: number, sway = 1.8): Node {
  const wob = rnd(v + 8);
  const sq = 0.04;
  const jiggle: Anim[] = r >= 10 ? [{ k: 'flap', a: 0.07, p: 1.1 + wob * 0.5, o: [0, 0], ph }, { k: 'pulse', a: 0.035, p: 0.8 + wob * 0.4, o: [0, 0], ph: ph + 0.3 }] : [{ k: 'flap', a: 0.05, p: 1.2 + wob * 0.6, o: [0, 0], ph }];
  const inner: Node[] = [];
  if (popAt) {
    inner.push({ a: [{ k: 'blink', p, ph, duty: popAt - sq }, ...jiggle], g: bubble(r, v) });
    inner.push({ a: [{ k: 'blink', p, ph: frac(ph - popAt + sq), duty: sq }], g: [{ tf: [{ s: [1.2, 0.8] }], g: bubble(r, v) }] });
    // white flash for a couple of frames
    inner.push({
      a: [{ k: 'blink', p, ph: frac(ph - popAt), duty: 0.025 }],
      g: [
        { c: [0, 0, r * 1.1], fill: '#FFFFFF38' },
        { c: [0, 0, r * 1.1], stroke: '#FFFFFF', sw: f2(Math.max(1.6, r * 0.2)), glow: 3 },
      ],
    });
    inner.push(during(p, ph, popAt, 10, burstBits(r, v)));
  } else {
    inner.push({ a: jiggle, g: bubble(r, v) });
  }
  return mote(x, y0, dx, -rise, p, ph, 1, inner, [{ k: 'hover', a: sway, p: 2.6 + wob * 2, ph: rnd(v + 40) }]);
}

/** Phase that puts a loop of period p at fraction f when t = 7.3 s (the still frame). */
const at73 = (p: number, f: number) => frac(f - 7.3 / p);

const bubbles: Node[] = [];
{
  // One stream up the right side, leaning left as it rises: it starts right of the text (x 268) and ends in the cover
  // band (x 240). All share one speed, spaced along the path by their radii, so they never knot together.
  const X0 = 268;
  const Y0 = 176;
  const DX = -28;
  const RISE = 160;
  const L = Math.hypot(DX, RISE);
  const P = f2(L / 20);
  // [radius, popAt, sideways offset]
  const stream: [number, number, number][] = [
    [11, 0.68, -6],
    [12, 0, 4],
    [14, 0, 0],
    [8, 0.6, -3],
    [6, 0, 5],
    [5, 0, -5],
  ];
  const need = stream.map(([r], i) => (r + stream[(i + 1) % stream.length][0] + 5) / L);
  const spare = 1 - need.reduce((a, b) => a + b, 0);
  // uneven spare spacing so the stream clusters and gaps instead of reading as a bead chain
  const wts = [0.3, 0.2, 2.5, 0.3, 1, 1.7];
  // still frame: the lead bubble is mid-burst (just after its flash)
  let f = 0.715;
  stream.forEach(([r, pop, jx], i) => {
    bubbles.push(riser(X0 + jx, Y0, r, DX, RISE, P, at73(P, frac(f)), pop, i));
    f -= need[i] + (spare * wts[i]) / 6;
  });
  // little muted ones in the cover band, above the name line
  const top: [number, number, number][] = [
    [110, 4, 0.2],
    [140, 6, 0.6],
    [156, 3.5, 0.4],
    [126, 5, 0.85],
  ];
  top.forEach(([x, r, ph], i) => bubbles.push(riser(x, 46, r, 2, 70, f2(70 / (30 - r * 0.6)), ph, 0, i + 11)));
  // a big slow one drifting up through the cover band, above the name line (also the tile's hero); it pops near the top
  bubbles.push(riser(190, 80, 18, 3, 52, 7.4, at73(7.4, 0.45), 0.86, 3, 2.5));
}

const bubble_pop = fx([
  { c: [300, 0, 90], fill: rad(300, 0, 90, [0, '#FF9AE626'], [1, '#FF9AE600']) },
  { c: [300, 120, 70], fill: rad(300, 120, 70, [0, '#7CC8FF1E'], [1, '#7CC8FF00']) },
  ...bubbles,
  glint(272, 26, 3.6, 0.2),
  glint(290, 150, 2.6, 0.85, '#FFE6F7'),
  glint(130, 10, 2.4, 0.4),
  glint(206, 120, 2.4, 0.6, '#DFF8FF'),
]);

// ================================================================ starfall
/** Shooting star: bright head with a tapered, tinted tail trailing up-left (it travels down-right). */
const comet = (len: number, col: string): Node[] => [
  { d: `M0 -4.5L${-len * 0.6} -0.6L${-len * 0.6} 0.6L0 4.5Z`, fill: lin(0, 0, -len * 0.6, 0, [0, col + '55'], [1, col + '00']), glow: 3 },
  { d: `M0 -2.6L${-len} -0.3L${-len} 0.3L0 2.6Z`, fill: lin(0, 0, -len, 0, [0, col], [0.4, col + '88'], [1, col + '00']), glow: 2 },
  { d: sparkle(-len * 0.3, 4, 2), fill: '#FFFFFF', op: 0.8 },
  { d: sparkle(-len * 0.55, -3.5, 1.6), fill: col, op: 0.7 },
  { c: [-len * 0.75, 2.5, 0.8], fill: '#FFFFFF', op: 0.6 },
  { d: `M0 -1.3L${f2(-len * 0.75)} 0L0 1.3Z`, fill: lin(0, 0, -len * 0.7, 0, [0, '#FFFFFF'], [1, '#FFFFFF00']) },
  { c: [0, 0, 9], fill: rad(0, 0, 9, [0, col + 'AA'], [1, col + '00']) },
  { d: sparkle(0, 0, 7.5), fill: '#FFFFFF', glow: 2 },
  { c: [0, 0, 1.8], fill: '#FFFFFF' },
];

/** A shooting star crossing on a diagonal; it rests for two thirds of its loop, so the sky is calm between streaks. */
function streak(x: number, y: number, ang: number, len: number, col: string, p: number, ph: number, s = 1): Node {
  const a = (ang * Math.PI) / 180;
  const dist = 300;
  // on for a third of the loop: it streaks 300 units and burns out (fading) before reaching the bottom edge
  return { a: [{ k: 'blink', p, ph, duty: 1 / 3 }], g: [mote(x, y, f2(Math.cos(a) * dist), f2(Math.sin(a) * dist), f2(p / 3), frac(3 * ph), s, [{ tf: [{ r: ang }], g: comet(len, col) }])] };
}

/** Classic four-point twinkle star with a soft halo. */
const tw = (x: number, y: number, r: number, col: string, ph: number, p = 2.2): Node => ({
  a: [{ k: 'twinkle', p, ph, min: 0.45 }, { k: 'pulse', a: 0.25, p, o: [x, y], ph }],
  g: [
    { c: [x, y, r * 1.3], fill: rad(x, y, r * 1.3, [0, col + '66'], [1, col + '00']) },
    { d: sparkle(x, y, r), fill: col, glow: r * 0.4 },
    { d: sparkle(x, y, r * 0.45), fill: '#FFFFFF' },
  ],
});

// Constellation: a little sailboat (Shipyard's ship) drawing itself in the top-right corner, star by star.
const CP: [number, number][] = [
  [214, 58], // A hull left tip
  [226, 70], // B hull bottom left
  [258, 70], // C hull bottom right
  [272, 56], // D hull right tip
  [244, 58], // E mast foot
  [244, 16], // F mast top
  [220, 50], // G sail corner
];
const SEGS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [4, 5],
  [5, 6],
  [6, 4],
];
const CON_P = 12;
const CON_PH = 0.1;
function constellation(): Node {
  const kids: Node[] = [];
  const SUB = 4;
  SEGS.forEach(([i, j], k) => {
    const [x0, y0] = CP[i];
    const [x1, y1] = CP[j];
    const start = (2 + k) / 16;
    for (let q = 0; q < SUB; q++) {
      const ax = x0 + ((x1 - x0) * q) / SUB;
      const ay = y0 + ((y1 - y0) * q) / SUB;
      const bx = x0 + ((x1 - x0) * (q + 1)) / SUB;
      const by = y0 + ((y1 - y0) * (q + 1)) / SUB;
      const on = start + q / (16 * SUB);
      kids.push({
        a: [{ k: 'blink', p: CON_P, ph: CON_PH - on + 1, duty: 0.999 - on }],
        g: [
          { d: `M${f2(ax)} ${f2(ay)}L${f2(bx)} ${f2(by)}`, stroke: '#9FD4FF', sw: 2.4, op: 0.35, glow: 2 },
          { d: `M${f2(ax)} ${f2(ay)}L${f2(bx)} ${f2(by)}`, stroke: '#E8F4FF', sw: 1.2 },
        ],
      });
    }
    // the travelling pen of light for this segment
    kids.push({
      a: [{ k: 'blink', p: CON_P, ph: CON_PH - start + 1, duty: 1 / 16 }],
      g: [
        {
          a: [{ k: 'drift', dx: x1 - x0, dy: y1 - y0, p: CON_P / 16, ph: (((CON_PH - start) * 16) % 1 + 1) % 1 }],
          g: [
            { c: [x0, y0, 4], fill: rad(x0, y0, 4, [0, '#FFFFFF'], [0.4, '#BFE3FFAA'], [1, '#BFE3FF00']) },
            { d: sparkle(x0, y0, 4), fill: '#FFFFFF' },
          ],
        },
      ],
    });
  });
  // stars light up as the pen reaches them
  CP.forEach(([x, y], i) => {
    const on = i === 4 ? 5 / 16 : i < 4 ? (2 + i) / 16 : (i === 5 ? 6 : 7) / 16;
    const big = i === 5 || i === 3 || i === 0;
    kids.push({
      a: [{ k: 'blink', p: CON_P, ph: CON_PH - on + 1, duty: 0.999 - on }],
      g: [tw(x, y, big ? 5.8 : 4.2, i === 5 ? '#FFE9A8' : '#CFE8FF', i * 0.17, 1.8)],
    });
  });
  return { a: [{ k: 'drift', dx: 0, dy: 0, p: CON_P, ph: CON_PH }], g: kids };
}

const starfall = fx([
  // night haze in the corners
  { c: [300, 0, 110], fill: rad(300, 0, 110, [0, '#5B6CFF30'], [0.6, '#7A5BFF14'], [1, '#7A5BFF00']) },
  // a faint milky-way ribbon across the top-left corner
  { d: 'M-10 70C30 50 60 20 110 -10', stroke: '#8E7BFF', sw: 34, op: 0.07, glow: 8 },
  { d: 'M-10 70C30 50 60 20 110 -10', stroke: '#C9B8FF', sw: 12, op: 0.07, glow: 4 },
  ...Array.from({ length: 30 }, (_, i): Node => {
    const u = rnd(i * 2.1 + 50);
    const v = (rnd(i * 4.3 + 51) - 0.5) * 30;
    const x = -10 + u * 120 + v * 0.5;
    const y = 70 - u * 80 + v * 0.8 - Math.sin(u * 3) * 6;
    return { c: [f2(x), f2(y), 0.35 + rnd(i + 52) * 0.6], fill: i % 3 ? '#E6E0FF' : '#FFFFFF', op: 0.5 + rnd(i + 53) * 0.5 };
  }),
  // star dust, denser at the edges
  ...Array.from({ length: 48 }, (_, i): Node => {
    const edge = i % 3 !== 0;
    const x = edge ? (rnd(i + 2) < 0.5 ? rnd(i * 3.3) * 60 : 240 + rnd(i * 3.3) * 60) : rnd(i * 3.3) * 300;
    const y = edge ? rnd(i * 1.7) * 188 : rnd(i * 1.7) * 44;
    return { c: [f2(x), f2(y), 0.5 + rnd(i * 5.1) * 0.9], fill: i % 4 ? '#FFFFFF' : '#CDE2FF', a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 2.4, ph: rnd(i + 9), min: 0.1 }] };
  }),
  tw(20, 24, 7, '#FFE9A8', 0.1),
  tw(46, 12, 3, '#CFE8FF', 0.5),
  tw(196, 20, 3.6, '#FFFFFF', 0.75),
  tw(288, 112, 5.6, '#CFE8FF', 0.3),
  tw(272, 168, 3, '#FFD7F0', 0.9),
  tw(12, 150, 3.2, '#FFFFFF', 0.4),
  tw(286, 184, 6.5, '#FFE9A8', 0.65),
  tw(62, 6, 3.6, '#CFE8FF', 0.2),
  tw(140, 34, 2.4, '#FFD7F0', 0.85),
  tw(292, 56, 2.6, '#FFFFFF', 0.55, 1.7),
  tw(262, 92, 2.2, '#FFE9A8', 0.05, 2.6),
  tw(8, 88, 2.4, '#CFE8FF', 0.7, 2),
  tw(8, 120, 2.2, '#FFFFFF', 0.33, 1.9),
  tw(256, 186, 2.8, '#CFE8FF', 0.12, 2.4),
  tw(100, 8, 2.8, '#FFFFFF', 0.95, 2.8),
  constellation(),
  // shooting stars: down-right diagonals, staggered so one is usually crossing
  streak(-60, -30, 32, 70, '#9FD4FF', 3.6, 0.142, 1.1),
  streak(80, -40, 36, 56, '#FFE08A', 4.4, 0.75, 0.9),
  streak(-80, 60, 28, 64, '#FF9FD8', 5.2, 0.1, 1),
  streak(150, -30, 40, 44, '#FFFFFF', 3.9, 0.55, 0.7),
  streak(-40, 70, 24, 50, '#B9A6FF', 4.8, 0.9, 0.8),
  streak(200, -20, 44, 34, '#FFFFFF', 3.1, 0.15, 0.55),
  streak(-60, 10, 30, 40, '#FFE08A', 3.4, 0.42, 0.6),
  streak(60, -20, 38, 60, '#9FD4FF', 5.8, 0.62, 1.2),
]);

export const HD_EFFECTS: Record<string, Illo> = { sakura_storm, bubble_pop, starfall };
