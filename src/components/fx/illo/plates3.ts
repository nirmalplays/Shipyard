// Nameplates, set 3 (v1). View box 360 x 64: a member-list row, avatar at the far left, name + status over x 60..220.
// Two families: gilded fantasy frames (night sky, dawn) and jade watercolour plates (crane, bamboo).
// The left two thirds stay calm and dark for white text; heroes live on the right end and on the frame edges.
// Bold outlines on hero objects only; the watercolour washes are soft and unoutlined. Original designs.
import { emitter, Illo, leaf, lin, Node, rad, rnd, sparkle, star } from './kit';

const V: [number, number] = [360, 64];
const OUT = '#24163A';
const f2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- shared helpers
/** Rounded rect path, clockwise. */
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
/** Rounded rect path, counter-clockwise (punches a hole under the nonzero rule). */
const rrCcw = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}Q${x} ${y} ${x} ${y + r}V${y + h - r}Q${x} ${y + h} ${x + r} ${y + h}H${x + w - r}Q${x + w} ${y + h} ${x + w} ${y + h - r}V${y + r}Q${x + w} ${y} ${x + w - r} ${y}Z`;
/** Everything outside the panel: the dark mat the frame floats on. */
const mat = (x: number, y: number, w: number, h: number, r: number) => `M0 0H360V64H0Z${rrCcw(x, y, w, h, r)}`;

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF', p = 2.6): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.8,
  a: [{ k: 'twinkle', p, ph, min: 0 }, { k: 'pulse', a: 0.3, p, o: [x, y], ph }],
});

const dots = (n: number, box: [number, number, number, number], seed: number, col: string, maxR = 0.7): Node[] =>
  Array.from({ length: n }, (_, i): Node => ({
    c: [box[0] + rnd(i * 3.1 + seed) * box[2], box[1] + rnd(i * 7.7 + seed) * box[3], 0.3 + rnd(i + seed * 5) * maxR],
    fill: col,
    a: [{ k: 'twinkle', p: 1.6 + rnd(i + 5) * 2.4, ph: rnd(i + seed), min: 0.15 }],
  }));

// ---------------------------------------------------------------- gilded frame kit
type Metal = { dk: string; md: string; lt: string; hi: string };
const GOLD: Metal = { dk: '#8A5412', md: '#E3AA3C', lt: '#FFE38A', hi: '#FFFBE6' };
const ROSE: Metal = { dk: '#8A3E52', md: '#E5A094', lt: '#FFD8CC', hi: '#FFF7F2' };

/** A gilded line: dark outline, shadow-tone body, mid band and a bright top-left edge (cel-shaded metal). */
const gild = (d: string, w: number, m: Metal, lx = -1, ly = -1): Node[] => [
  { d, stroke: OUT, sw: w + 1.7 },
  { d, stroke: m.dk, sw: w },
  { d, stroke: m.md, sw: w * 0.6, tf: [{ t: [lx * w * 0.08, ly * w * 0.18] }] },
  { d, stroke: m.lt, sw: w * 0.24, tf: [{ t: [lx * w * 0.14, ly * w * 0.3] }] },
];

/** Faceted star: every point split into a lit and a shaded half, lit from the top-left. */
const gemStar = (x: number, y: number, r1: number, r2: number, n: number, rot: number, m: Metal, sw = 2.2): Node[] => {
  const P = (a: number, r: number) => [f2(x + Math.cos((a * Math.PI) / 180) * r), f2(y + Math.sin((a * Math.PI) / 180) * r)];
  const facets: Node[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i * 360) / n;
    const t = P(a, r1);
    for (const side of [-1, 1]) {
      const q = P(a + (side * 180) / n, r2);
      const lum = Math.cos(((a + (side * 90) / n + 135) * Math.PI) / 180);
      facets.push({ d: `M${x} ${y}L${t[0]} ${t[1]}L${q[0]} ${q[1]}Z`, fill: lum > 0.3 ? m.lt : lum < -0.3 ? m.dk : m.md });
    }
  }
  const d = star(x, y, r1, r2, n, rot);
  return [{ d, stroke: OUT, sw, fill: m.md }, ...facets, { c: [x, y, r2 * 0.42], fill: m.hi }];
};

// Corner filigree in local space: the corner sits at 0,0 and the scrolls grow into +x,+y.
const CORNER: [string, number][] = [
  ['M2.4 2.4C8 -0.6 16 -0.4 20.4 2.8C23 4.8 21.8 8.6 18.8 8.2C16.6 7.9 16.6 5.4 18.4 5.1', 1.6],
  ['M2.4 2.4C0 7.2 0.4 11.6 3 14.2C5 16.2 7.8 15 7.2 12.8C6.8 11.2 4.9 11.4 4.9 12.7', 1.5],
  ['M21 3C25 1.4 29.6 1.8 33.6 3.4', 1],
  ['M10.4 1C12 -1.8 15 -2.2 16.6 -0.6', 0.9],
];
const corner = (x: number, y: number, sx: number, sy: number, k: number, m: Metal): Node => ({
  tf: [{ t: [x, y] }, { s: [sx * k, sy * k] }],
  g: [
    ...CORNER.flatMap(([d, w]) => gild(d, w, m, -sx, -sy)),
    { d: leaf(4, 4, 11, 2.8, 45), fill: lin(4, 4, 12, 12, [0, m.lt], [0.55, m.md], [1, m.dk]), stroke: OUT, sw: 0.9 },
    { d: `M5 5L11.4 11.4`, stroke: m.hi, sw: 0.4, op: 0.8 },
    { c: [2.6, 2.6, 2.6], fill: rad(1.6, 1.6, 3.4, [0, m.hi], [0.45, m.lt], [1, m.md]), stroke: OUT, sw: 1 },
  ],
});

/** The full gilded frame: dark mat, thick outer border, thin inner border and four corner pieces (bigger on the right). */
const gildFrame = (m: Metal, matCol: string): Node[] => [
  { d: mat(3.5, 4, 353, 56, 8), fill: matCol },
  ...gild(rr(3.5, 4, 353, 56, 8), 2.4, m),
  { d: rr(7.5, 8, 345, 48, 5), stroke: OUT, sw: 1.7, op: 0.8 },
  { d: rr(7.5, 8, 345, 48, 5), stroke: m.md, sw: 0.7 },
  { d: 'M12 8.3H340', stroke: m.hi, sw: 0.3, op: 0.6 },
  corner(3.5, 4, 1, 1, 0.8, m),
  corner(3.5, 60, 1, -1, 0.8, m),
  corner(356.5, 4, -1, 1, 1.25, m),
  corner(356.5, 60, -1, -1, 1.25, m),
];

/** Left end finial: a small compass star sitting on the border. */
const leftFinial = (m: Metal): Node => ({
  a: [{ k: 'pulse', a: 0.05, p: 3.4, o: [5.5, 32] }],
  g: [...gemStar(5.5, 32, 3.6, 1.4, 4, -45, m, 1.6), ...gemStar(5.5, 32, 6.2, 1.8, 4, -90, m, 2)],
});

// ---------------------------------------------------------------- 1. celestial gilt
// A constellation shaped like a little sailing ship: the Shipyard wink.
const SHIP: Record<string, [number, number, number]> = {
  M: [266, 14, 1.5],
  F: [266, 33, 0.9],
  S: [281, 30, 1.2],
  J: [255, 30, 0.8],
  HL: [250, 35, 1],
  HR: [287, 35, 1.1],
  KL: [256, 41, 0.8],
  KR: [281, 41, 0.9],
  P: [272, 16, 0.6],
};
const SHIP_LINES: [string, string][] = [
  ['M', 'F'], ['M', 'S'], ['S', 'F'], ['M', 'J'], ['J', 'F'], ['HL', 'HR'], ['HL', 'KL'], ['KL', 'KR'], ['KR', 'HR'], ['M', 'P'],
];
const shipConstellation: Node = {
  g: [
    {
      d: SHIP_LINES.map(([a, b]) => `M${SHIP[a][0]} ${SHIP[a][1]}L${SHIP[b][0]} ${SHIP[b][1]}`).join(''),
      stroke: '#D8DEFF',
      sw: 0.7,
      op: 0.8,
      a: [{ k: 'twinkle', p: 4.4, min: 0.55 }],
    },
    ...Object.values(SHIP).map(([x, y, r], i): Node => ({
      a: [{ k: 'twinkle', p: 2.2 + rnd(i * 3) * 1.6, ph: rnd(i + 2), min: 0.55 }],
      g: [
        { c: [x, y, r * 3], fill: rad(x, y, r * 3, [0, '#BFD0FF90'], [1, '#BFD0FF00']) },
        { c: [x, y, r * 1.2], fill: i === 0 ? '#FFF6D0' : '#F4F6FF' },
      ],
    })),
    glint(266, 14, 4, 0.2, '#FFF3C4', 3),
  ],
};
const shootingStar: Node = {
  a: [{ k: 'drift', dx: -46, dy: 23, p: 3.8, ph: 0.42 }],
  g: [
    { d: 'M334 8L364 -7', stroke: lin(334, 8, 364, -7, [0, '#FFF2C0F0'], [0.35, '#FFC86A80'], [1, '#FFC86A00']), sw: 3.4, cap: 'round' },
    { d: 'M334 8L352 -1', stroke: lin(334, 8, 352, -1, [0, '#FFFFFF'], [1, '#FFFFFF00']), sw: 1.2, cap: 'round' },
    { d: 'M336 11L352 4', stroke: lin(336, 11, 352, 4, [0, '#FFB0E080'], [1, '#FFB0E000']), sw: 0.8, cap: 'round' },
    { c: [334, 8, 7], fill: rad(334, 8, 7, [0, '#FFE8A0A0'], [1, '#FFE8A000']) },
    { a: [{ k: 'spin', p: 2.4, o: [334, 8] }], g: gemStar(334, 8, 5, 1.6, 4, -90, GOLD, 1.6) },
  ],
};
const celestial: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 64, [0, '#090722'], [0.45, '#120F42'], [0.75, '#221864'], [1, '#34237E']),
  nodes: [
    { e: [312, 32, 86, 30], fill: rad(312, 32, 86, [0, '#7A5CFF48'], [0.5, '#4A36C020'], [1, '#4A36C000']) },
    { e: [288, 30, 74, 8], fill: rad(288, 30, 74, [0, '#C9B8FF26'], [1, '#C9B8FF00']), tf: [{ r: -16, o: [288, 30] }] },
    { e: [330, 50, 40, 12], fill: rad(330, 50, 40, [0, '#FF8AD830'], [1, '#FF8AD800']) },
    ...dots(30, [150, 10, 200, 44], 3, '#F2F0FF'),
    ...dots(8, [70, 12, 120, 40], 11, '#C8C4FF', 0.4),
    shipConstellation,
    shootingStar,
    ...gildFrame(GOLD, '#06051A'),
    leftFinial(GOLD),
    // right finial: a halo, two gilded leaf wings, a ring and a two-layer compass star
    { c: [348, 32, 20], fill: rad(348, 32, 20, [0, '#FFD86A70'], [1, '#FFD86A00']), a: [{ k: 'twinkle', p: 3, min: 0.5 }] },
    {
      a: [{ k: 'sway', a: 5, p: 5.2, o: [348, 32] }],
      g: [
        ...[-128, 128].flatMap((a): Node[] => [
          { d: leaf(348, 32, 17, 3.4, a), stroke: OUT, sw: 2 },
          { d: leaf(348, 32, 17, 3.4, a), fill: lin(348, 32, 338, a < 0 ? 18 : 46, [0, GOLD.dk], [0.5, GOLD.md], [1, GOLD.lt]) },
          { d: leaf(348, 32, 13, 1.2, a + (a < 0 ? -4 : 4)), fill: GOLD.lt, op: 0.8 },
        ]),
        { c: [337.6, 18.6, 1.8], fill: rad(337, 18, 2.4, [0, GOLD.hi], [1, GOLD.md]), stroke: OUT, sw: 1 },
        { c: [337.6, 45.4, 1.8], fill: rad(337, 45, 2.4, [0, GOLD.hi], [1, GOLD.md]), stroke: OUT, sw: 1 },
        ...gild('M348 24A8 8 0 1 1 347.99 24', 1.6, GOLD),
        { c: [348, 32, 7], fill: '#1A1250' },
        ...gemStar(348, 32, 7.4, 2.2, 4, -45, GOLD, 1.8),
        ...gemStar(348, 32, 11.4, 3, 4, -90, GOLD, 2.4),
      ],
    },
    // two floating gilt stars of different sizes near the constellation
    { a: [{ k: 'bob', a: 1, p: 3.4 }], g: gemStar(312, 44, 4.2, 1.8, 5, -90, GOLD, 1.6) },
    { a: [{ k: 'bob', a: 0.8, p: 2.8, ph: 0.4 }], g: gemStar(238, 18, 2.6, 1.1, 5, -80, GOLD, 1.2) },
    glint(341, 23, 2.6, 0.3, '#FFFFFF', 2.4),
    glint(232, 16, 2, 0.7, '#E6E2FF', 3.2),
    glint(306, 46, 2.4, 0.5, '#FFF3C4', 2.8),
    glint(318, 16, 1.8, 0.9, '#FFFFFF', 3.4),
  ],
};

// ---------------------------------------------------------------- 2. dawn gilt
const CRES = 'M349 17A14 14 0 0 0 349 45A18 18 0 0 1 349 17Z';
const sleepyStar = (x: number, y: number): Node => ({
  a: [{ k: 'sway', a: 8, p: 3.6, o: [x, y - 6] }],
  g: [
    { d: `M${x} ${y - 6}V${y - 12}`, stroke: ROSE.dk, sw: 0.6 },
    ...gemStar(x, y, 6.4, 3.3, 5, -90, { dk: '#E8A04A', md: '#FFD36A', lt: '#FFF0B0', hi: '#FFFBE6' }, 1.6),
    { d: `M${x - 2.2} ${y - 0.2}Q${x - 1.4} ${y + 0.6} ${x - 0.6} ${y - 0.2}M${x + 0.6} ${y - 0.2}Q${x + 1.4} ${y + 0.6} ${x + 2.2} ${y - 0.2}`, stroke: OUT, sw: 0.45 },
    { c: [x - 2.6, y + 1, 0.7], fill: '#FF9AA8', op: 0.8 },
    { c: [x + 2.6, y + 1, 0.7], fill: '#FF9AA8', op: 0.8 },
  ],
});
const cloud = (x: number, y: number, k: number, ph: number): Node => {
  const C: [number, number, number][] = [[-9, 2, 4.4], [-3, -1.8, 5.6], [4, -0.6, 4.8], [9.6, 2.2, 3.6], [0, 3, 5]];
  const sil = C.map(([cx, cy, r]): Node => ({ c: [cx, cy, r] }));
  return {
    tf: [{ t: [x, y] }, { s: [k, k] }],
    a: [{ k: 'hover', a: 1.4, p: 7, ph }],
    g: [
      ...sil.map((n): Node => ({ ...n, stroke: '#7A3E6E', sw: 1.8 })),
      ...sil.map((n): Node => ({ ...n, fill: '#F4B2BE' })),
      ...C.map(([cx, cy, r]): Node => ({ c: [cx - r * 0.18, cy - r * 0.22, r * 0.8], fill: '#FFE2DC' })),
      ...C.slice(0, 3).map(([cx, cy, r]): Node => ({ c: [cx - r * 0.35, cy - r * 0.45, r * 0.38], fill: '#FFFFFF' })),
    ],
  };
};
const dawn: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#3E2F6A'], [0.35, '#5E4A92'], [0.62, '#A27CB8'], [0.84, '#EAA6B4'], [1, '#FFCCA4']),
  nodes: [
    // sunrise glow along the bottom right, a cool top veil, soft bands of dawn haze
    { e: [320, 70, 110, 40], fill: rad(320, 70, 110, [0, '#FFE2A8B0'], [0.45, '#FFB79A50'], [1, '#FFB79A00']) },
    { r: [0, 0, 360, 22], fill: lin(0, 0, 0, 22, [0, '#2A1E5040'], [1, '#2A1E5000']) },
    { e: [250, 44, 90, 5], fill: rad(250, 44, 90, [0, '#FFD8E040'], [1, '#FFD8E000']) },
    { e: [300, 24, 70, 3.4], fill: rad(300, 24, 70, [0, '#FFFFFF30'], [1, '#FFFFFF00']) },
    ...dots(14, [150, 10, 150, 22], 7, '#FFF4FA', 0.6),
    ...gildFrame(ROSE, '#241838'),
    cloud(252, 53, 0.72, 0.5),
    cloud(302, 51, 1.15, 0),
    leftFinial(ROSE),
    // crescent-moon finial cradling a sleepy star
    { c: [346, 31, 22], fill: rad(346, 31, 22, [0, '#FFF0D8A0'], [1, '#FFF0D800']), a: [{ k: 'twinkle', p: 3.6, min: 0.55 }] },
    {
      tf: [{ r: -24, o: [349, 31] }],
      a: [{ k: 'sway', a: 4, p: 5, o: [349, 31] }],
      g: [
        { d: CRES, stroke: OUT, sw: 2.6 },
        {
          clip: CRES,
          g: [
            { d: CRES, fill: lin(338, 20, 349, 42, [0, ROSE.lt], [0.5, ROSE.md], [1, '#C46E78']) },
            { d: 'M349 18.6A12.6 12.6 0 0 0 349 43.4', stroke: ROSE.hi, sw: 1.8, op: 0.9, tf: [{ t: [-0.6, 0] }] },
            { d: 'M349 45A18 18 0 0 1 349 17', stroke: ROSE.dk, sw: 3.6 },
            { d: 'M338.4 27C339 23.4 341 20.6 343.4 19.2', stroke: '#FFFFFF', sw: 1.3, cap: 'round' },
          ],
        },
        ...gemStar(349, 16.6, 3, 1.1, 4, -90, ROSE, 1.3),
        ...gemStar(349, 45.4, 3, 1.1, 4, -90, ROSE, 1.3),
      ],
    },
    sleepyStar(351.5, 33),
    ...([[318, 19, 4.6, 0], [286, 31, 3, 0.4], [262, 16, 2.2, 0.7]] as const).map(([x, y, r, ph]): Node => ({
      a: [{ k: 'pulse', a: 0.16, p: 2.6, o: [x, y], ph }, { k: 'twinkle', p: 2.6, ph, min: 0.5 }],
      g: [{ c: [x, y, r * 1.8], fill: rad(x, y, r * 1.8, [0, '#FFFFFF90'], [1, '#FFFFFF00']) }, ...gemStar(x, y, r, r * 0.32, 4, -90, { dk: '#E59AA4', md: '#FFD2D2', lt: '#FFFFFF', hi: '#FFFFFF' }, 1.3)],
    })),
    glint(300, 17, 2.6, 0.1, '#FFFFFF', 2.6),
    glint(326, 44, 2.4, 0.55, '#FFF2E6', 2.2),
    glint(266, 13, 2.2, 0.35, '#FFFFFF', 3),
    glint(236, 40, 1.6, 0.8, '#FFE6F0', 2.8),
    glint(334, 13, 2, 0.65, '#FFFFFF', 2.4),
    glint(282, 33, 1.4, 0.2, '#FFF2E6', 3.2),
  ],
};

// ---------------------------------------------------------------- watercolour kit
/** A soft watercolour bloom: a rotated ellipse fading to nothing, with a faint darker pooled rim. */
const wash = (x: number, y: number, rx: number, ry: number, col: string, a: string, rot = 0): Node => ({
  c: [x, y, rx],
  fill: rad(x, y, rx, [0, col + a], [0.5, col + a], [0.78, col + '30'], [1, col + '00']),
  tf: [{ r: rot, o: [x, y] }, { s: [1, ry / rx], o: [x, y] }],
});
/** Pigment granulation: tiny darker specks. */
const grain = (n: number, box: [number, number, number, number], seed: number, col: string): Node[] =>
  Array.from({ length: n }, (_, i): Node => ({
    c: [box[0] + rnd(i * 4.3 + seed) * box[2], box[1] + rnd(i * 6.1 + seed) * box[3], 0.25 + rnd(i * 2.9 + seed) * 0.5],
    fill: col,
    op: 0.18 + rnd(i * 1.7 + seed) * 0.2,
  }));
const PANEL = rr(4, 6, 352, 52, 5);
const panelFrame = (line: string): Node[] => [
  { d: rr(4, 6, 352, 52, 5), stroke: '#0A1410', sw: 1.4 },
  { d: rr(4.8, 6.8, 350.4, 50.4, 4.4), stroke: line, sw: 0.9, op: 0.85 },
  { d: rr(7.4, 9.4, 345.2, 45.2, 3), stroke: line, sw: 0.45, op: 0.55 },
];

// ---------------------------------------------------------------- 3. jade crane
const NEAR_WING = 'M-2 -2.6C0 -9 4 -14 13 -18.6C12.2 -15 12.6 -12.6 14.4 -10.4C12.4 -9.8 11.8 -8 12.6 -6.2C10.6 -6.2 9.6 -4.8 10 -3C7 -3.4 4 -2 2 -0.4Z';
const NEAR_TIPS = 'M13 -18.6C12.2 -15 12.6 -12.6 14.4 -10.4C12.4 -9.8 11.8 -8 12.6 -6.2C10.6 -6.2 9.6 -4.8 10 -3L6.4 -3.4C7.6 -8 9.4 -13.4 13 -18.6Z';
const FAR_WING = 'M-4 -2.6C-6.6 -8 -7.4 -13 -5.4 -17.4C-3.2 -14.6 -1 -12.6 1.4 -11C0.4 -9 0.8 -7 2 -5.4C1 -4.4 1 -3.2 1.6 -2Z';
const FAR_TIPS = 'M-5.4 -17.4C-3.2 -14.6 -1 -12.6 1.4 -11C0.4 -9 0.8 -7 2 -5.4L-1.6 -5.6C-3.4 -9 -4.8 -13 -5.4 -17.4Z';
const BODY = 'M-8 -1.2C-5 -4.4 3 -4.6 8 -2.4C10.4 -1.4 10.4 1.6 8 2.6C3 4.4 -5 3.6 -8 1Z';
const crane: Node = {
  tf: [{ t: [294, 24] }, { s: [1.3, 1.3] }],
  a: [{ k: 'bob', a: 1.4, p: 3.6 }, { k: 'hover', a: 1.2, p: 6.2 }],
  g: [
    // far wing (behind the body)
    {
      a: [{ k: 'sway', a: -9, p: 1.8, o: [-2, -2.4] }],
      g: [
        { d: FAR_WING, stroke: OUT, sw: 2 },
        { clip: FAR_WING, g: [{ d: FAR_WING, fill: lin(-6, -17, 2, -2, [0, '#D6E4E2'], [1, '#9DB7B6']) }, { d: FAR_TIPS, fill: '#23222E' }, { d: 'M-4.6 -15.4C-4 -12 -2.6 -9 -0.6 -6.6', stroke: '#4A4A5E', sw: 0.5 }] },
      ],
    },
    // legs trailing behind
    { d: 'M7.6 1.6L21 4.4M7.4 2.6L20 6.6', stroke: OUT, sw: 2.4 },
    { d: 'M7.6 1.6L21 4.4M7.4 2.6L20 6.6', stroke: '#4A4452', sw: 1 },
    // black neck, then the body over its base
    { d: 'M-6.6 -1C-11 -3.4 -15 -4.6 -19.4 -4.6', stroke: OUT, sw: 4.6 },
    { d: 'M-6.6 -1C-11 -3.4 -15 -4.6 -19.4 -4.6', stroke: '#1E1E28', sw: 2.8 },
    { d: 'M-8 -2.4C-12 -4.4 -15 -5.4 -18.6 -5.6', stroke: '#5A5A72', sw: 0.6 },
    { d: BODY, stroke: OUT, sw: 2.2 },
    {
      clip: BODY,
      g: [
        { d: BODY, fill: '#F2F6F4' },
        { d: 'M-9 1.2C-3 3.4 4 3.4 11 0.6V6H-9Z', fill: '#A9C3C2' },
        { d: 'M-6 -2.4C-2 -3.8 3 -3.8 7 -2.4', stroke: '#FFFFFF', sw: 1.2 },
      ],
    },
    // black tail tuft
    { d: 'M6.6 -1.6C10 -2 13.4 -0.6 13.6 2.2C11.4 3 8.6 2.6 6.6 1.6Z', fill: '#1E1E28', stroke: OUT, sw: 1 },
    { d: 'M8 -1C10.4 -1 12.2 0 12.8 1.4', stroke: '#5A5A72', sw: 0.5 },
    // head, red crown, beak
    { d: 'M-21 -5.4L-28.6 -3.8L-20.8 -3.2Z', fill: lin(-28, 0, -21, 0, [0, '#9A8A5A'], [1, '#E8D49A']), stroke: OUT, sw: 0.9 },
    { c: [-20.2, -4.8, 2.8], fill: '#FFFFFF', stroke: OUT, sw: 1.4 },
    { d: 'M-21.2 -7C-20.2 -7.8 -18.8 -7.6 -18.2 -6.6C-19 -6 -20.4 -6 -21.2 -7Z', fill: '#E3262E' },
    { d: 'M-22.4 -4.2C-21 -2.6 -19 -2.2 -17.6 -3', stroke: '#1E1E28', sw: 1.4 },
    { c: [-21, -5, 0.6], fill: OUT },
    { c: [-21.2, -5.2, 0.2], fill: '#FFFFFF' },
    // near wing (in front)
    {
      a: [{ k: 'sway', a: 10, p: 1.8, o: [0, -2.4] }],
      g: [
        { d: NEAR_WING, stroke: OUT, sw: 2.4 },
        {
          clip: NEAR_WING,
          g: [
            { d: NEAR_WING, fill: '#FFFFFF' },
            { d: 'M3 -1C6 -6 9 -10 13 -14L16 -4L6 0Z', fill: '#D8E6E4' },
            { d: NEAR_TIPS, fill: '#23222E' },
            { d: 'M10.6 -12.4L13 -11.6M10 -8.6L12.4 -7.8M8.4 -5.4L10.6 -4.6', stroke: '#5A5A72', sw: 0.5 },
            { d: 'M-1 -3.6C1.6 -9 5 -13 11.6 -17', stroke: '#FFFFFF', sw: 1, op: 0.9 },
            { d: 'M1 -2C3 -6 5 -8 7 -9', stroke: '#B8CECC', sw: 0.6 },
          ],
        },
      ],
    },
  ],
};
// Lotus leaf seen from the side: a wavy cupped umbrella with a darker underside lip.
const padTop = (x: number, y: number, w: number, h: number) =>
  `M${x - w} ${y}Q${x - w * 0.8} ${y - h * 0.9} ${x - w * 0.45} ${y - h * 0.95}Q${x - w * 0.25} ${y - h * 1.25} ${x} ${y - h}Q${x + w * 0.3} ${y - h * 1.3} ${x + w * 0.55} ${y - h * 0.9}Q${x + w * 0.85} ${y - h * 0.85} ${x + w} ${y}Q${x} ${y + h * 0.55} ${x - w} ${y}Z`;
const lotusLeaf = (x: number, y: number, w: number, h: number, ph: number): Node => {
  const d = padTop(x, y, w, h);
  return {
    a: [{ k: 'sway', a: 2.4, p: 5.4, o: [x, y + h * 2], ph }],
    g: [
      { d: `M${x} ${y + h * 0.3}V${y + h * 3}`, stroke: OUT, sw: 2.6 },
      { d: `M${x} ${y + h * 0.3}V${y + h * 3}`, stroke: '#4E8A4A', sw: 1.2 },
      { d, stroke: OUT, sw: 2.2 },
      {
        clip: d,
        g: [
          { d, fill: rad(x - w * 0.35, y - h, w * 1.3, [0, '#C8EE9A'], [0.5, '#6CB866'], [1, '#2E7444']) },
          ...[-0.75, -0.4, 0, 0.4, 0.78].map((k): Node => ({ d: `M${x} ${y + h * 0.2}L${x + k * w} ${y - h * (1 - Math.abs(k) * 0.4)}`, stroke: '#A8DC86', sw: 0.5, op: 0.7 })),
          { d: `M${x - w} ${y}Q${x} ${y - h * 0.3} ${x + w} ${y}V${y + h}H${x - w}Z`, fill: '#2A5E3E', op: 0.85 },
          { d: `M${x - w * 0.7} ${y - h * 0.75}Q${x - w * 0.4} ${y - h * 1.05} ${x - w * 0.1} ${y - h * 0.95}`, stroke: '#F2FFD8', sw: 0.9, op: 0.9 },
        ],
      },
      { c: [x + w * 0.3, y - h * 0.45, 0.9], fill: '#E8FFF6', stroke: '#2E7444', sw: 0.3 },
      { c: [x + w * 0.28, y - h * 0.52, 0.32], fill: '#FFFFFF' },
    ],
  };
};
const LOTUS_PETALS: [number, number, number][] = [
  [-152, 12.4, 4.4], [-28, 12.4, 4.4], [-126, 15, 5], [-54, 15, 5], [-104, 15.8, 5.2], [-76, 15.8, 5.2], [-90, 13, 5],
];
const lotusFlower = (x: number, y: number): Node => ({
  a: [{ k: 'sway', a: 3, p: 4.6, o: [x, y + 16] }],
  g: [
    { d: `M${x} ${y + 1}C${x + 1} ${y + 8} ${x - 1} ${y + 14} ${x} ${y + 20}`, stroke: OUT, sw: 2.6 },
    { d: `M${x} ${y + 1}C${x + 1} ${y + 8} ${x - 1} ${y + 14} ${x} ${y + 20}`, stroke: '#4E8A4A', sw: 1.2 },
    ...LOTUS_PETALS.map(([a, len, w]): Node => ({ d: leaf(x, y + 1, len, w, a), stroke: OUT, sw: 2 })),
    ...LOTUS_PETALS.map(([a, len, w], i): Node => {
      const t = (a * Math.PI) / 180;
      const tx = x + Math.cos(t) * len;
      const ty = y + 1 + Math.sin(t) * len;
      const front = i >= 4;
      return {
        g: [
          { d: leaf(x, y + 1, len, w, a), fill: lin(x, y + 1, tx, ty, [0, '#FFFFFF'], [0.45, front ? '#FFE4EC' : '#FFC6D8'], [1, front ? '#F47AA2' : '#D9507E']) },
          { d: `M${x} ${y + 1}L${f2(x + Math.cos(t) * len * 0.8)} ${f2(y + 1 + Math.sin(t) * len * 0.8)}`, stroke: '#E890B0', sw: 0.4, op: 0.8 },
        ],
      };
    }),
    { e: [x - 1.6, y - 8, 0.8, 2], fill: '#FFFFFF', op: 0.9, tf: [{ r: -12, o: [x - 1.6, y - 8] }] },
    { e: [x, y + 1.4, 3.6, 1.4], fill: '#FFD24A', stroke: OUT, sw: 0.6 },
  ],
});
// A twisting silk ribbon: sampled along a bezier chain, its width follows cos(twist) so it flips front to back.
type P2 = [number, number];
const RIB: P2[][] = [
  [[356, 44], [344, 58], [326, 60], [306, 56]],
  [[306, 56], [288, 52], [276, 46], [260, 52]],
  [[260, 52], [248, 57], [238, 60], [228, 55]],
  [[228, 55], [222, 52], [224, 47], [229, 48]],
];
const bz = (q: P2[], t: number): P2 => {
  const u = 1 - t;
  return [u * u * u * q[0][0] + 3 * u * u * t * q[1][0] + 3 * u * t * t * q[2][0] + t * t * t * q[3][0], u * u * u * q[0][1] + 3 * u * u * t * q[1][1] + 3 * u * t * t * q[2][1] + t * t * t * q[3][1]];
};
const RIB_N = 18;
const ribPts: P2[] = RIB.flatMap((q, j) => Array.from({ length: RIB_N + (j === RIB.length - 1 ? 1 : 0) }, (_, i) => bz(q, i / RIB_N)));
const ribEdges = ribPts.map((p, i) => {
  const a = ribPts[Math.max(0, i - 1)];
  const b = ribPts[Math.min(ribPts.length - 1, i + 1)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / len;
  const ny = (b[0] - a[0]) / len;
  const t = i / (ribPts.length - 1);
  const c = Math.cos(t * Math.PI * 3.2 + 0.3);
  const w = 2.6 * (0.22 + 0.78 * Math.abs(c)) * (1 - t * 0.35);
  return { l: [p[0] + nx * w, p[1] + ny * w] as P2, r: [p[0] - nx * w, p[1] - ny * w] as P2, front: c >= 0, t };
});
const pt = (q: P2) => `${f2(q[0])} ${f2(q[1])}`;
const RIB_SIL = 'M' + ribEdges.map((e) => pt(e.l)).join('L') + 'L' + ribEdges.slice().reverse().map((e) => pt(e.r)).join('L') + 'Z';
const ribbon: Node = {
  a: [{ k: 'sway', a: 1.4, p: 5.6, o: [356, 44] }],
  g: [
    { d: RIB_SIL, stroke: OUT, sw: 1.8 },
    ...ribEdges.slice(0, -1).map((e, i): Node => {
      const n = ribEdges[i + 1];
      const col = e.front ? (e.t < 0.5 ? '#FFB4CC' : '#CFEFD8') : e.t < 0.5 ? '#D86A92' : '#7CBE9A';
      return { d: `M${pt(e.l)}L${pt(n.l)}L${pt(n.r)}L${pt(e.r)}Z`, fill: col, stroke: col, sw: 0.4 };
    }),
    // a bright sheen along the front faces
    ...ribEdges.slice(0, -1).filter((e) => e.front).map((e, i): Node => {
      const k = ribEdges.indexOf(e);
      const n = ribEdges[k + 1];
      const m = (q: P2, r: P2): P2 => [q[0] * 0.7 + r[0] * 0.3, q[1] * 0.7 + r[1] * 0.3];
      return { d: `M${pt(m(e.l, e.r))}L${pt(m(n.l, n.r))}`, stroke: '#FFFFFF', sw: 0.55, op: 0.75 + (i % 2) * 0 };
    }),
  ],
};
const jade: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: '#0B1A15',
  nodes: [
    {
      clip: PANEL,
      g: [
        { d: PANEL, fill: lin(0, 0, 360, 0, [0, '#163F33'], [0.4, '#22604C'], [0.62, '#3E8A6C'], [0.82, '#9CCCA4'], [1, '#EEEBC6']) },
        wash(120, 20, 90, 26, '#0E3428', '90', -6),
        wash(200, 52, 80, 18, '#1A5442', '80', 4),
        wash(280, 30, 50, 30, '#3E8E6E', '80', -12),
        wash(330, 22, 46, 26, '#F4F0CE', 'B0', 10),
        wash(300, 50, 40, 14, '#E6F2D0', '70', -4),
        wash(250, 12, 40, 10, '#6CB892', '60', 8),
        wash(160, 40, 50, 12, '#2E7058', '50', -10),
        ...grain(40, [150, 8, 210, 50], 3, '#0E3A2C'),
        // faint distant pavilion on a misty ridge
        { d: 'M206 58C222 50 236 47 252 46C266 45 280 48 296 58Z', fill: '#2E6E58', op: 0.35 },
        { d: 'M241.6 46.4V42.6H243.2V46.4ZM252.8 46.4V42.6H254.4V46.4ZM238 42.9Q241.4 42.2 243.4 40.2L248 37.4L252.6 40.2Q254.6 42.2 258 42.9Q252.4 42.1 248 42.3Q243.6 42.1 238 42.9ZM242.2 38.7Q244.6 38.1 246 36.6L248 34.7L250 36.6Q251.4 38.1 253.8 38.7Q250.2 38.1 248 38.2Q245.8 38.1 242.2 38.7ZM247.6 34.9V32.6H248.4V34.9Z', fill: '#1A4C3C', op: 0.55 },
        ...emitter({
          n: 6,
          box: [240, 4, 110, 40],
          dx: -70,
          dy: 18,
          p: 8,
          seed: 6,
          sprite: (i) => [{ d: leaf(0, 0, 2.6 + rnd(i) * 1.4, 1.2, 0), fill: '#FFC4D6', stroke: '#C4507A', sw: 0.3 }],
          extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [1.4, 0] }],
        }),
      ],
    },
    ...panelFrame('#E8E2B2'),
    ribbon,
    lotusLeaf(326, 58, 25, 8.4, 0),
    lotusFlower(341, 41),
    lotusLeaf(354, 47, 10, 5, 0.4),
    lotusLeaf(306, 60, 9, 4, 0.7),
    crane,
    glint(234, 20, 2.2, 0.3, '#FFFFFF', 2.8),
    glint(350, 12, 1.8, 0.7, '#FFF8E0', 3.2),
  ],
};

// ---------------------------------------------------------------- 4. bamboo swallow
const stalk = (x: number, w: number, nodes: number[], tilt: number): Node => {
  const body = `M${x - w / 2} 66V-2H${x + w / 2}V66Z`;
  return {
    tf: [{ r: tilt, o: [x, 64] }],
    g: [
      { d: body, stroke: OUT, sw: 1.8 },
      {
        clip: body,
        g: [
          { d: body, fill: lin(x - w / 2, 0, x + w / 2, 0, [0, '#BFE29A'], [0.35, '#7DBE62'], [0.7, '#4E9248'], [1, '#2E6838']) },
          { d: `M${x - w * 0.22} -2V66`, stroke: '#E8FFC8', sw: w * 0.14, op: 0.8 },
          ...nodes.flatMap((y): Node[] => [
            { d: `M${x - w} ${y}H${x + w}`, stroke: OUT, sw: 1.1 },
            { d: `M${x - w} ${y - 1}H${x + w}`, stroke: '#DFF5B8', sw: 0.6 },
            { d: `M${x - w} ${y + 1.4}H${x + w}`, stroke: '#2E6838', sw: 1.2, op: 0.7 },
          ]),
        ],
      },
    ],
  };
};
const bLeaf = (x: number, y: number, len: number, w: number, deg: number): Node[] => {
  const d = leaf(x, y, len, w, deg);
  const t = (deg * Math.PI) / 180;
  return [
    { d, stroke: OUT, sw: 1.5 },
    { d, fill: lin(x, y, x + Math.cos(t) * len, y + Math.sin(t) * len, [0, '#3E8A44'], [0.5, '#6DB85A'], [1, '#A8DC7A']) },
    { d: `M${x} ${y}L${f2(x + Math.cos(t) * len * 0.85)} ${f2(y + Math.sin(t) * len * 0.85)}`, stroke: '#D6F2A8', sw: 0.45, op: 0.9 },
  ];
};
const leafSpray = (x: number, y: number, leaves: [number, number, number][], ph: number): Node => ({
  a: [{ k: 'sway', a: 4, p: 4.2, o: [x, y], ph }],
  g: leaves.flatMap(([len, w, deg]) => bLeaf(x, y, len, w, deg)),
});
// Swallows: draw every part's outline first, then every fill, so the silhouette gets one clean outline.
const perched: Node = {
  tf: [{ t: [298, 33] }, { s: [1.3, 1.3] }],
  a: [{ k: 'bob', a: 0.3, p: 2.8 }],
  g: [
    { d: 'M5 -3L14 8.6L11.4 3.6L13 9.6L6.6 1Z', stroke: OUT, sw: 2 },
    { e: [0.6, -4.6, 7.2, 4.6], stroke: OUT, sw: 2.2, tf: [{ r: 28, o: [0.6, -4.6] }] },
    { c: [-5.4, -9.6, 3.8], stroke: OUT, sw: 2.2 },
    { d: 'M-8.6 -10.4L-11.8 -9.4L-8.8 -8.6Z', fill: OUT, stroke: OUT, sw: 0.8 },
    { d: 'M5 -3L14 8.6L11.4 3.6L13 9.6L6.6 1Z', fill: '#1A2450' },
    { e: [0.6, -4.6, 7.2, 4.6], fill: '#F6F0E2', tf: [{ r: 28, o: [0.6, -4.6] }] },
    {
      clip: 'M-9 -14H12V-2C6 -4 0 -6 -4 -8Z',
      g: [{ e: [0.6, -4.6, 7.2, 4.6], fill: '#22306A', tf: [{ r: 28, o: [0.6, -4.6] }] }],
    },
    { c: [-5.4, -9.6, 3.8], fill: '#22306A' },
    { d: 'M-2 -8.6C2 -8 6 -5 8.6 -0.6C6 -1.6 2 -3.6 -1 -5.4Z', fill: '#1A2450', stroke: '#4A6AD0', sw: 0.5 },
    { d: 'M-1 -10.6C2 -10 5 -8 7 -5', stroke: '#6A8CF0', sw: 0.7, op: 0.9 },
    { d: 'M-8.8 -8.4C-8 -6.4 -5.8 -5.6 -4 -6.6C-4.4 -8 -6.4 -9 -8.8 -8.4Z', fill: '#D9452E' },
    { c: [-6.4, -10.6, 0.8], fill: '#0A0A14' },
    { c: [-6.7, -10.9, 0.3], fill: '#FFFFFF' },
    { c: [-3.6, -12, 0.9], fill: '#4A6AD0', op: 0.8 },
    { d: 'M-1 -0.2L-1.6 2.4M1.4 0.4L1 2.6', stroke: OUT, sw: 0.8 },
  ],
};
const GW_UP = 'M-1 -1C2 -6 8 -11 17 -14C12 -9 7 -4 3 0Z';
const GW_DN = 'M-1 1C3 4 9 7 16 7.6C11 4 6 1.6 3 0Z';
const glider: Node = {
  tf: [{ t: [250, 20] }, { s: [1.4, 1.4] }],
  a: [{ k: 'hover', a: 5, p: 6.4 }, { k: 'bob', a: 2, p: 3.2 }],
  g: [
    { tf: [{ r: 8, o: [0, 0] }], g: [
      { a: [{ k: 'sway', a: 8, p: 1.4, o: [1, -0.5] }], g: [{ d: GW_UP, stroke: OUT, sw: 2 }] },
      { a: [{ k: 'sway', a: -6, p: 1.4, o: [1, 0.5] }], g: [{ d: GW_DN, stroke: OUT, sw: 2 }] },
      { d: 'M5 -0.6L15 -3.6L11 0L15 3.4L5 0.8Z', stroke: OUT, sw: 2 },
      { e: [0, 0, 6.4, 2.6], stroke: OUT, sw: 2.2 },
      { d: 'M5 -0.6L15 -3.6L11 0L15 3.4L5 0.8Z', fill: '#1A2450' },
      { a: [{ k: 'sway', a: -6, p: 1.4, o: [1, 0.5] }], g: [{ d: GW_DN, fill: '#2A3A7A' }, { d: 'M2 1.6C6 4 10 6 14 6.8', stroke: '#6A8CF0', sw: 0.5 }] },
      {
        clip: 'M-8 -4H8V0.4H-8Z',
        g: [{ e: [0, 0, 6.4, 2.6], fill: '#22306A' }],
      },
      { clip: 'M-8 0.4H8V4H-8Z', g: [{ e: [0, 0, 6.4, 2.6], fill: '#F6F0E2' }] },
      { d: 'M-6.2 0.2C-5.6 1.8 -4 2.4 -2.6 1.8V0.2Z', fill: '#D9452E' },
      { c: [-4, -0.8, 0.6], fill: '#0A0A14' },
      { d: 'M-6.4 -0.4L-8.6 0L-6.4 0.6Z', fill: OUT },
      // a bamboo leaf carried home for the nest
      { d: leaf(-8.2, 0.2, 7, 1.4, 150), fill: '#8CCB6A', stroke: OUT, sw: 0.6 },
      { a: [{ k: 'sway', a: 8, p: 1.4, o: [1, -0.5] }], g: [
        { d: GW_UP, fill: lin(0, 0, 17, -14, [0, '#22306A'], [1, '#33488E']) },
        { d: 'M0 -1.6C4 -5.4 9 -9.6 15 -12.6', stroke: '#6A8CF0', sw: 0.6 },
        { d: 'M5 -4.4L8 -3M8 -7L11 -6', stroke: '#141C3E', sw: 0.5 },
      ] },
      { d: 'M-4.4 -1.6C-2 -2.4 1 -2.4 3.4 -1.8', stroke: '#6A8CF0', sw: 0.5 },
    ] },
  ],
};
const bamboo: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: '#0A1612',
  nodes: [
    {
      clip: PANEL,
      g: [
        { d: PANEL, fill: lin(0, 0, 360, 0, [0, '#143A30'], [0.42, '#205444'], [0.66, '#4E8A6E'], [0.86, '#A6CCAA'], [1, '#D8EAD0']) },
        wash(110, 18, 90, 24, '#0C3026', '90', 4),
        wash(190, 50, 70, 16, '#1A4E40', '70', -6),
        wash(300, 26, 60, 28, '#E2F0D6', '80', -8),
        wash(250, 44, 50, 12, '#7AB290', '60', 6),
        // faint distant mountains, two layers of mist
        { d: 'M170 58C186 50 194 38 204 36C212 35 216 44 224 42C232 40 236 28 248 26C258 25 262 38 272 40C282 42 290 34 300 36C312 38 320 48 340 58Z', fill: '#3E7A62', op: 0.38 },
        { d: 'M200 58C214 52 222 46 232 46C242 46 246 52 256 50C268 48 272 42 284 42C296 42 304 52 320 58Z', fill: '#2E6652', op: 0.4 },
        wash(270, 50, 100, 7, '#E8F4E0', '50', 0),
        ...grain(36, [150, 8, 210, 50], 9, '#0E3A2C'),
        ...emitter({
          n: 6,
          box: [250, 2, 100, 40],
          dx: -70,
          dy: 20,
          p: 7.5,
          seed: 12,
          sprite: (i) => [{ d: leaf(0, 0, 4 + rnd(i) * 2, 1, 0), fill: '#8CCB6A', stroke: '#2E6838', sw: 0.35 }],
          extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [2, 0], dir: i % 2 ? 1 : -1 }],
        }),
      ],
    },
    ...panelFrame('#E2ECC6'),
    // bamboo: a thin back stalk, then two chunky ones breaking out top and bottom
    { a: [{ k: 'sway', a: 0.8, p: 6.6, o: [326, 64] }], g: [stalk(326, 3.4, [10, 30, 50], -3)] },
    leafSpray(318, 28, [[18, 3, 160], [15, 2.6, 188], [13, 2.4, 138]], 0.6),
    { d: 'M332 34C320 34 306 35 290 37', stroke: OUT, sw: 2.6 },
    { d: 'M332 34C320 34 306 35 290 37', stroke: '#5E9A4E', sw: 1.2 },
    { d: 'M296 36.4L290 32', stroke: OUT, sw: 2 },
    { d: 'M296 36.4L290 32', stroke: '#5E9A4E', sw: 0.9 },
    ...bLeaf(290, 32, 8, 1.6, 200),
    perched,
    { a: [{ k: 'sway', a: 0.6, p: 7, o: [338, 64] }], g: [stalk(338, 6.4, [6, 22, 40, 58], 2)] },
    { a: [{ k: 'sway', a: 0.6, p: 6, o: [352, 64], ph: 0.3 }], g: [stalk(352, 5, [14, 34, 52], -1.5)] },
    leafSpray(336, 10, [[21, 3.4, 168], [17, 3, 196], [15, 2.8, 142], [11, 2.4, 222]], 0),
    leafSpray(352, 26, [[16, 2.8, 158], [13, 2.4, 186], [10, 2, 128]], 0.3),
    leafSpray(338, 50, [[17, 3, 172], [14, 2.6, 146], [11, 2.2, 200]], 0.5),
    glider,
    glint(270, 10, 1.8, 0.4, '#F4FFE8', 3),
    glint(214, 44, 1.4, 0.8, '#F4FFE8', 3.4),
  ],
};

export const HD_PLATES3: Record<string, Illo> = {
  celestial_gilt: celestial,
  dawn_gilt: dawn,
  jade_crane: jade,
  bamboo_swallow: bamboo,
};
