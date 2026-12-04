// Avatar decorations, batch 2. View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// Same house style as decosHd: one chunky focal object, bold dark outline, 3-tone cel shading clipped
// to each silhouette, glossy speculars, a small story detail and cheap looping motion. Original designs.
import { heart, Illo, lin, Node, rad, sparkle, star } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';
const f = (n: number) => Math.round(n * 100) / 100;
const P = (x: number, y: number) => `${f(x)} ${f(y)}`;
type Pt = [number, number];
type Blob = [number, number, number];
const hash = (i: number) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.4, ph, min: 0.1 }, { k: 'pulse', a: 0.3, p: 2.4, o: [x, y], ph }],
});

// ================================================================ angel wings
/** A feather from base to tip, half-width w, with a rounded tip. */
function feather(b: Pt, t: Pt, w: number) {
  const len = Math.hypot(t[0] - b[0], t[1] - b[1]);
  const ux = (t[0] - b[0]) / len;
  const uy = (t[1] - b[1]) / len;
  const px = -uy;
  const py = ux;
  const l1: Pt = [t[0] + px * w - ux * w, t[1] + py * w - uy * w];
  const r1: Pt = [t[0] - px * w - ux * w, t[1] - py * w - uy * w];
  const k = w * 1.38;
  return (
    `M${P(b[0] + px * w * 0.45, b[1] + py * w * 0.45)}` +
    `Q${P(b[0] + px * w * 1.15 + ux * len * 0.45, b[1] + py * w * 1.15 + uy * len * 0.45)} ${P(l1[0], l1[1])}` +
    `C${P(l1[0] + ux * k, l1[1] + uy * k)} ${P(r1[0] + ux * k, r1[1] + uy * k)} ${P(r1[0], r1[1])}` +
    `Q${P(b[0] - px * w * 1.15 + ux * len * 0.45, b[1] - py * w * 1.15 + uy * len * 0.45)} ${P(b[0] - px * w * 0.45, b[1] - py * w * 0.45)}Z`
  );
}

/** A feather with a gently curved shaft: wide vane, tip that sweeps to one side. */
function quill(b: Pt, t: Pt, w: number, bend = 0.3) {
  const len = Math.hypot(t[0] - b[0], t[1] - b[1]);
  const ux = (t[0] - b[0]) / len;
  const uy = (t[1] - b[1]) / len;
  const px = -uy;
  const py = ux;
  const m: Pt = [b[0] + ux * len * 0.5 + px * len * bend * 0.18, b[1] + uy * len * 0.5 + py * len * bend * 0.18];
  const tip: Pt = [t[0] + px * w * 0.25, t[1] + py * w * 0.25];
  return (
    `M${P(b[0] + px * w * 0.6, b[1] + py * w * 0.6)}` +
    `C${P(m[0] + px * w * 1.3, m[1] + py * w * 1.3)} ${P(tip[0] + px * w * 0.75 - ux * w * 0.9, tip[1] + py * w * 0.75 - uy * w * 0.9)} ${P(tip[0], tip[1])}` +
    `C${P(tip[0] - px * w * 0.7 - ux * w * 1.1, tip[1] - py * w * 0.7 - uy * w * 1.1)} ${P(m[0] - px * w * 1.1, m[1] - py * w * 1.1)} ${P(b[0] - px * w * 0.6, b[1] - py * w * 0.6)}Z`
  );
}

type Fe = { b: Pt; t: Pt; w: number };
const lerp = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
// Left wing, drawn in avatar space. The root (wrist) sits at about 9:30 on the ring, tucked behind it;
// the feathers fan up and out in a V so the longest primaries rise above the halo line.
const ROOT: Pt = [30, 52];
const fan = (tips: [number, number, number][], start: number): Fe[] =>
  tips.map(([x, y, w]) => {
    const len = Math.hypot(x - ROOT[0], y - ROOT[1]);
    const u: Pt = [(x - ROOT[0]) / len, (y - ROOT[1]) / len];
    return { b: [ROOT[0] + u[0] * start, ROOT[1] + u[1] * start], t: [x, y], w };
  });
// Row 3: primaries, longest at the top, fanning from straight up round to the left.
const PRIMARIES = fan([[27, 9, 4.4], [17, 3, 5], [7.5, 6, 5.2], [2.5, 17, 5], [1.5, 29, 4.6], [3.5, 40, 4]], 8);
// Row 2: secondaries in between, about 60% as long.
const SECONDARIES = fan([[25, 22, 4.6], [16.5, 18, 5], [9.6, 22, 5], [6, 31, 4.6], [6.6, 41, 4]], 6);
// Row 1: two rows of scalloped coverts near the root, big then small.
const COVERTS_A = fan([[26, 32, 4.6], [19.6, 30, 4.8], [14.6, 34, 4.6], [12.6, 41, 4.2]], 3);
const COVERTS_B = fan([[26.6, 40.4, 3.6], [22, 39, 3.8], [19, 43, 3.6], [18.6, 48, 3.2]], 2);

type Tone = { lit: string; mid: string; shade: string; ink: string };
const NEAR: Tone = { lit: '#FFFFFF', mid: '#E4DBFD', shade: '#C9BBF5', ink: '#7A66BC' };
const FAR: Tone = { lit: '#F1ECFF', mid: '#D6CAF9', shade: '#B8A8EE', ink: '#6A57AC' };

const row = (fs: Fe[], kind: 'quill' | 'round', tone: Tone, split: number, quills: boolean): Node[] => {
  const path = (fe: Fe) => (kind === 'quill' ? quill(fe.b, fe.t, fe.w) : feather(fe.b, fe.t, fe.w));
  return [
    ...fs.map((fe): Node => ({ d: path(fe), stroke: tone.ink, sw: 2 })),
    ...fs.map((fe): Node => ({
      d: path(fe),
      fill: lin(fe.b[0], fe.b[1], fe.t[0], fe.t[1], [0, tone.shade], [split, tone.shade], [split + 0.01, tone.mid], [split + 0.3, tone.mid], [split + 0.31, tone.lit], [1, tone.lit]),
    })),
    ...(quills
      ? fs.map((fe): Node => {
          const len = Math.hypot(fe.t[0] - fe.b[0], fe.t[1] - fe.b[1]);
          const px = -(fe.t[1] - fe.b[1]) / len;
          const py = (fe.t[0] - fe.b[0]) / len;
          const a = lerp(fe.b, fe.t, 0.3);
          const m = lerp(fe.b, fe.t, 0.6);
          const e = lerp(fe.b, fe.t, 0.88);
          return { d: `M${P(a[0], a[1])}Q${P(m[0] + px * len * 0.05, m[1] + py * len * 0.05)} ${P(e[0], e[1])}`, stroke: '#A897E4', sw: 0.8, cap: 'round' };
        })
      : // coverts catch the warm halo glow on their upper edge
        fs.map((fe): Node => {
          const c = lerp(fe.b, fe.t, 0.62);
          return { e: [c[0] + 1, c[1] - 0.6, fe.w * 0.38, fe.w * 0.16], fill: '#FFF1D0', tf: [{ r: -50, o: [c[0] + 1, c[1] - 0.6] }] };
        })),
  ];
};
// Everything but the avatar disc: the wing roots tuck behind the ring.
const AV_HOLE = 'M-10 -10H130V130H-10ZM60 25.6A34.4 34.4 0 0 0 60 94.4A34.4 34.4 0 0 0 60 25.6Z';
const wing = (tone: Tone, ph: number, tilt: number): Node => {
  const all: [Fe, 'quill' | 'round'][] = [
    ...[...PRIMARIES, ...SECONDARIES].map((x): [Fe, 'quill'] => [x, 'quill']),
    ...[...COVERTS_A, ...COVERTS_B].map((x): [Fe, 'round'] => [x, 'round']),
  ];
  return {
    clip: AV_HOLE,
    g: [
      {
        tf: [{ r: tilt, o: ROOT }],
        a: [{ k: 'flap', a: 0.08, p: 2.6, o: ROOT, ph }, { k: 'sway', a: 3, p: 2.6, o: ROOT, ph: ph + 0.25 }],
        g: [
          ...all.map(([fe, k]): Node => ({ d: k === 'quill' ? quill(fe.b, fe.t, fe.w) : feather(fe.b, fe.t, fe.w), stroke: OUT, sw: 5 })),
          ...row(PRIMARIES, 'quill', tone, 0.3, true),
          ...row(SECONDARIES, 'quill', tone, 0.3, true),
          ...row(COVERTS_A, 'round', { ...tone, lit: tone.lit === '#FFFFFF' ? '#F6F2FF' : '#E2D9FB', mid: tone.mid === '#E4DBFD' ? '#D3C7FA' : '#C3B4F1' }, 0.3, false),
          ...row(COVERTS_B, 'round', { ...tone, lit: tone.mid, mid: tone.shade }, 0.34, false),
        ],
      },
      // contact shade where the wing slips behind the ring, then the ring's own edge line over the seam
      { d: 'M32.2 35A37.4 37.4 0 0 0 24.4 48.4', stroke: '#B4A4EC', sw: 3.4, cap: 'round' },
      { d: 'M35 35A35.4 35.4 0 0 0 25.8 50.8', stroke: OUT, sw: 2, cap: 'round' },
    ],
  };
};

// Small curved loose feathers with a visible quill, drifting down the sides at different angles.
const looseFeather = (x: number, y: number, deg: number, len: number, ph: number): Node => {
  const a = (deg * Math.PI) / 180;
  const b: Pt = [x, y];
  const t: Pt = [x + Math.cos(a) * len, y + Math.sin(a) * len];
  const w = len * 0.24;
  const d = quill(b, t, w, 0.5);
  return {
    a: [{ k: 'drift', dx: -4, dy: 10, p: 5, ph }, { k: 'sway', a: 18, p: 2.5, o: [x, y], ph }],
    g: [
      { d, stroke: OUT, sw: 1.8 },
      { d, fill: lin(x, y, t[0], t[1], [0, '#D6CAF9'], [0.3, '#D6CAF9'], [0.31, '#FFFFFF'], [1, '#FFFFFF']) },
      { d: `M${P(x - Math.cos(a) * len * 0.25, y - Math.sin(a) * len * 0.25)}Q${P(x + Math.cos(a) * len * 0.45 - Math.sin(a) * 0.6, y + Math.sin(a) * len * 0.45 + Math.cos(a) * 0.6)} ${P(t[0] - Math.cos(a) * 1.2, t[1] - Math.sin(a) * 1.2)}`, stroke: OUT, sw: 0.8, cap: 'round' },
    ],
  };
};

const HALO_C: Pt = [60, 12.5];
const halo: Node = {
  a: [{ k: 'bob', a: 1.3, p: 3.2 }],
  g: [
    { c: [HALO_C[0], HALO_C[1] + 1, 28], fill: rad(HALO_C[0], HALO_C[1] + 1, 28, [0, '#FFE9A030'], [0.5, '#FFD86E1C'], [1, '#FFC94A00']) },
    {
      tf: [{ r: -8, o: HALO_C }],
      g: [
        { e: [HALO_C[0], HALO_C[1], 20, 5.6], stroke: OUT, sw: 8.4 },
        { e: [HALO_C[0], HALO_C[1], 20, 5.6], stroke: lin(0, 6, 0, 19, [0, '#FFE08A'], [0.35, '#FFC94A'], [1, '#E39A1B']), sw: 5.2 },
        { e: [HALO_C[0], HALO_C[1], 18.2, 4.1], stroke: '#C98012', sw: 1.2, op: 0.8 },
        { d: `M${P(42, 14)}C${P(46, 17.8)} ${P(54, 19)} ${P(61, 19.2)}`, stroke: '#FFF6D6', sw: 1.6, cap: 'round' },
        { d: `M${P(44, 15.6)}C${P(46.4, 17)} ${P(49, 17.6)} ${P(51.6, 18)}`, stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
        { d: `M${P(67, 7.2)}C${P(71, 7.4)} ${P(74.6, 8)} ${P(77, 9)}`, stroke: '#FFF3C4', sw: 0.9, cap: 'round' },
      ],
    },
  ],
};

const angelWings: Illo = {
  vb: V,
  nodes: [
    // faint golden glow under the ring
    { c: [60, 66, 52], fill: rad(60, 66, 52, [0.62, '#FFD86E00'], [0.72, '#FFD86E2A'], [1, '#FFC94A00']) },
    // far wing (right, mirrored), darker and a touch lower
    { tf: [{ s: [-1, 1], o: [60, 0] }], g: [wing(FAR, 0.08, -4)] },
    // near wing (left), spread a little wider
    wing(NEAR, 0, 3),
    halo,
    looseFeather(12, 80, 118, 11, 0.1),
    looseFeather(106, 84, 62, 8, 0.55),
    looseFeather(94, 104, 20, 6, 0.8),
    glint(96, 4, 3, 0, '#FFF3B0'),
    glint(36, 3, 2.2, 0.5, '#FFFFFF'),
    glint(22, 104, 2.4, 0.3, '#FFF3B0'),
    glint(114, 66, 2, 0.75, '#E7DEFF'),
  ],
};

// ================================================================ chrome heart
const CHROME = (x1: number, y1: number, x2: number, y2: number) =>
  lin(x1, y1, x2, y2, [0, '#FFFFFF'], [0.2, '#DCE3F7'], [0.4, '#8D97BE'], [0.5, '#2A2D4C'], [0.58, '#5A6294'], [0.76, '#EBD3F6'], [1, '#FFFFFF']);
const stud = (x: number, y: number, r: number): Node[] => [
  { c: [x, y, r], fill: rad(x - r * 0.4, y - r * 0.45, r * 1.7, [0, '#FFFFFF'], [0.35, '#C8D1EE'], [0.7, '#4A5080'], [1, '#B9C6F0']), stroke: OUT, sw: Math.max(0.9, r * 0.45) },
  { c: [x - r * 0.35, y - r * 0.38, r * 0.3], fill: '#FFFFFF' },
];
const chromeHeart = (cx: number, cy: number, s: number, rot: number, ink: number): Node => {
  const d = heart(cx, cy, s);
  return {
    tf: [{ r: rot, o: [cx, cy] }],
    g: [
      { d, stroke: OUT, sw: ink },
      {
        clip: d,
        g: [
          { d, fill: CHROME(cx - s, cy - s, cx + s * 0.6, cy + s) },
          { e: [cx + s * 0.25, cy + s * 0.2, s * 0.5, s * 0.22], fill: '#FF9AD866', tf: [{ r: -30, o: [cx, cy] }] },
          { e: [cx - s * 0.5, cy - s * 0.4, s * 0.28, s * 0.14], fill: '#FFFFFF', tf: [{ r: -35, o: [cx - s * 0.5, cy - s * 0.4] }] },
        ],
      },
    ],
  };
};
const keyhole = (x: number, y: number): Node[] => [
  { d: `M${x} ${y - 4.2}a2.7 2.7 0 0 1 1.6 4.9L${x + 1.9} ${y + 4.2}H${x - 1.9}L${x - 1.6} ${y + 0.7}A2.7 2.7 0 0 1 ${x} ${y - 4.2}Z`, fill: '#1A1C36', stroke: '#FFFFFF', sw: 0.8 },
  { d: `M${x} ${y - 2.2}V${y + 3}`, stroke: '#FF7FC8', sw: 1, cap: 'round', glow: 2, a: [{ k: 'twinkle', p: 1.1, min: 0.4 }] },
];
const HC: Pt = [94, 94];
const BIG = heart(HC[0], HC[1], 21);
const FACE = heart(HC[0], HC[1] + 1.4, 16);
const bigHeart: Node = {
  a: [{ k: 'pulse', a: 0.055, p: 1.1, o: [HC[0], HC[1] + 4] }],
  tf: [{ r: 12, o: HC }],
  g: [
    { d: BIG, stroke: OUT, sw: 3.6 },
    // bevel
    {
      clip: BIG,
      g: [
        { d: BIG, fill: lin(74, 76, 114, 114, [0, '#FFFFFF'], [0.28, '#C9D1EC'], [0.55, '#5E6593'], [0.8, '#252743'], [1, '#8994C6']) },
        { d: `M${P(73, 88)}C${P(76, 78)} ${P(84, 73)} ${P(92, 80)}`, stroke: '#FFFFFF', sw: 2.4, cap: 'round' },
        { d: `M${P(110, 96)}C${P(106, 104)} ${P(100, 110)} ${P(94, 114)}`, stroke: '#9FD8FF', sw: 1.8, cap: 'round', op: 0.8 },
      ],
    },
    // polished face
    {
      clip: FACE,
      g: [
        { d: FACE, fill: lin(0, 80, 0, 111, [0, '#FFFFFF'], [0.3, '#CFD8F4'], [0.46, '#6A74A8'], [0.52, '#2A2D52'], [0.6, '#7F95DA'], [0.76, '#F5C2EE'], [1, '#FFFFFF']) },
        // liquid horizon wobble
        { d: `M${P(74, 94)}C${P(82, 90)} ${P(88, 97)} ${P(95, 93)}S${P(106, 91)} ${P(114, 95)}L${P(114, 97)}C${P(106, 94)} ${P(102, 98)} ${P(95, 96)}S${P(82, 94)} ${P(74, 97)}Z`, fill: '#1B1D38', op: 0.7 },
        { e: [83, 101, 7, 3.6], fill: '#7FD8FF77' },
        { e: [104, 100, 7, 3.6], fill: '#FF9AD877' },
        { d: `M${P(82, 104)}C${P(88, 106)} ${P(96, 106)} ${P(104, 103)}`, stroke: '#FFFFFF', sw: 1.4, cap: 'round' },
        { d: `M${P(80, 85)}C${P(84, 82)} ${P(89, 83)} ${P(92, 86)}`, stroke: '#FFFFFF', sw: 2.2, cap: 'round' },
        { e: [101, 85.6, 3.4, 1.6], fill: '#FFFFFFDD', tf: [{ r: 25, o: [101, 85.6] }] },
      ],
    },
    { d: FACE, stroke: '#2A2D4C', sw: 0.9 },
    ...keyhole(HC[0], HC[1] + 3),
  ],
};
const key: Node = {
  a: [{ k: 'sway', a: 9, p: 2.2, o: [24, 74] }],
  g: [
    { c: [24, 76.5, 2.2], stroke: OUT, sw: 3 },
    { c: [24, 76.5, 2.2], stroke: CHROME(21, 74, 27, 79), sw: 1.4 },
    { d: 'M23 84V97M23 92.5H26.4M23 95.5H25.6', stroke: OUT, sw: 4, cap: 'round' },
    { d: 'M23 84V97M23 92.5H26.4M23 95.5H25.6', stroke: CHROME(21, 84, 27, 97), sw: 2, cap: 'round' },
    { d: heart(23, 82.4, 4.2), fill: CHROME(19, 79, 27, 86), stroke: OUT, sw: 1.6 },
    { c: [21.6, 81.2, 0.8], fill: '#FFFFFF' },
  ],
};
const chromeStar = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.12, p: 2.4, o: [x, y], ph }, { k: 'sway', a: 8, p: 4.8, o: [x, y], ph }],
  g: [
    { d: sparkle(x, y, r), stroke: OUT, sw: 2.4 },
    { d: sparkle(x, y, r), fill: CHROME(x - r * 0.6, y - r, x + r * 0.6, y + r) },
    { c: [x - r * 0.12, y - r * 0.18, r * 0.1], fill: '#FFFFFF' },
  ],
});
const chromeHeartItem: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 57], fill: rad(60, 60, 57, [0.6, '#9FD8FF00'], [0.7, '#9FD8FF55'], [0.8, '#C8B8FF30'], [0.9, '#FF9AD840'], [1, '#FF9AD800']) },
    // thin chrome ring
    { c: [60, 60, 37.6], stroke: OUT, sw: 4.6 },
    { c: [60, 60, 37.6], stroke: lin(26, 26, 94, 94, [0, '#FFFFFF'], [0.25, '#C8D1EE'], [0.45, '#3B4070'], [0.55, '#9FD8FF'], [0.7, '#FFFFFF'], [0.85, '#F2B8E6'], [1, '#5A6294']), sw: 2.6 },
    { d: 'M32 36A37.6 37.6 0 0 1 48 24.5', stroke: '#FFFFFF', sw: 1, cap: 'round' },
    ...stud(26.2, 77, 2.8),
    ...stud(30.5, 84.5, 1.8),
    ...stud(35, 89.5, 1.2),
    ...stud(84.5, 29, 2.2),
    ...stud(92, 37, 1.3),
    ...stud(22.4, 62, 1.4),
    key,
    chromeHeart(22, 25, 8.4, -18, 2.6),
    chromeHeart(39, 9.5, 4.8, 12, 2),
    chromeHeart(9, 44, 3.2, -30, 1.6),
    chromeStar(104, 18, 8, 0),
    bigHeart,
    glint(76, 78, 3.4, 0.1),
    glint(113, 76, 2.6, 0.55, '#DFF4FF'),
    glint(58, 114, 2.2, 0.35, '#FFD6F2'),
    glint(10, 14, 2.2, 0.8),
  ],
};

// ================================================================ sleepy sheep
const WOOL_FILL = (x: number, y: number, r: number) => rad(x - r * 0.4, y - r * 0.45, r * 1.6, [0, '#FFFFFF'], [0.5, '#F1EDFF'], [1, '#B8AEE8']);
const wool = (bs: Blob[], ink = 2.4, seed = 0): Node[] => {
  const sorted = [...bs].sort((p, q) => p[1] - q[1]);
  return [
    ...sorted.map(([x, y, r]): Node => ({ c: [x, y, r], stroke: OUT, sw: ink * 2 })),
    ...sorted.flatMap(([x, y, r], i): Node[] => {
      const h = hash(i + seed);
      const out: Node[] = [{ c: [x, y, r], fill: WOOL_FILL(x, y, r), ...(r > 1.6 ? { stroke: '#C9C0F2', sw: 0.6 } : {}) }];
      if (r > 2.6) out.push({ e: [x - r * 0.36, y - r * 0.4, r * (0.22 + h * 0.18), r * (0.12 + h * 0.08)], fill: '#FFFFFF', tf: [{ r: -20 - h * 40, o: [x - r * 0.36, y - r * 0.4] }] });
      return out;
    }),
  ];
};
// A rounded loaf of wool draped over the top of the ring: big varied bumps on the outer edge, filler inside.
const polar = (deg: number, r: number): Pt => [60 + Math.cos((deg * Math.PI) / 180) * r, 60 + Math.sin((deg * Math.PI) / 180) * r];
const LOAF: Blob[] = [
  // outer contour bumps, varied 1:2:3
  ...([[-106, 51, 4.6], [-96, 53, 5.6], [-85, 53.4, 4.2], [-75, 52.6, 6.2], [-63, 53, 5], [-52, 52.6, 6], [-41, 52, 4.6], [-31, 51, 5.4], [-21, 49, 4.4], [-12, 46.4, 3.6]] as Blob[]).map(([a, r, s]): Blob => [...polar(a, r), s] as Blob),
  // body filler
  ...([[-98, 46.5, 6.4], [-83, 47.5, 7], [-68, 47.5, 7], [-53, 47, 6.8], [-38, 46.5, 6.4], [-25, 45.5, 5.6], [-15, 43.5, 4.4]] as Blob[]).map(([a, r, s]): Blob => [...polar(a, r), s] as Blob),
  // belly bumps hugging the ring's outer edge
  ...([[-92, 41.4, 3.6], [-77, 41.6, 4.2], [-61, 41.4, 3.4], [-46, 41.4, 4], [-31, 41, 3.2], [-19, 40.4, 3]] as Blob[]).map(([a, r, s]): Blob => [...polar(a, r), s] as Blob),
];

function crescent(cx: number, cy: number, R: number, ox: number, oy: number, r2: number) {
  const d = Math.hypot(ox, oy);
  const a = (R * R - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(R * R - a * a);
  const ux = ox / d;
  const uy = oy / d;
  const mx = cx + ux * a;
  const my = cy + uy * a;
  const p1: Pt = [mx - uy * h, my + ux * h];
  const p2: Pt = [mx + uy * h, my - ux * h];
  return `M${P(p1[0], p1[1])}A${f(R)} ${f(R)} 0 1 1 ${P(p2[0], p2[1])}A${f(r2)} ${f(r2)} 0 0 0 ${P(p1[0], p1[1])}Z`;
}
const MOON = crescent(16, 98, 12, 6, -5, 10.5);
// Everything except the avatar disc, so the moon can tuck behind the ring.
const NOT_AVATAR = 'M-10 -10H130V130H-10ZM60 23.6A36.4 36.4 0 0 0 60 96.4A36.4 36.4 0 0 0 60 23.6Z';
const moon: Node = {
  clip: NOT_AVATAR,
  g: [
    {
      tf: [{ t: [11, -6] }],
      a: [{ k: 'sway', a: 4, p: 5, o: [16, 98] }],
      g: [
        { d: MOON, fill: '#FFE58A', glow: 6, op: 0.5 },
        { d: MOON, stroke: OUT, sw: 2.8 },
        {
          clip: MOON,
          g: [
            { d: MOON, fill: lin(6, 88, 22, 110, [0, '#FFF6C2'], [0.5, '#FFD447'], [1, '#F0A21A']) },
            { c: [22, 93, 11.6], stroke: '#E58A0A', sw: 3.2, op: 0.7 },
            { d: 'M6 92C5 99 8 105 14 108', stroke: '#FFFFFF', sw: 1.6, cap: 'round' },
          ],
        },
        // sleepy face: closed eye, blush, little smile
        { d: 'M8.6 97.4Q10.6 99.6 12.6 97.6', stroke: OUT, sw: 1.2, cap: 'round' },
        { d: 'M9.6 96.2L8.6 95.2', stroke: OUT, sw: 0.8, cap: 'round' },
        { e: [11, 101.4, 1.9, 1.1], fill: '#FF8FA888' },
        { d: 'M10.6 104.4Q12 105.4 13.6 104.6', stroke: OUT, sw: 0.9, cap: 'round' },
      ],
    },
  ],
};
const cloud: Node = {
  a: [{ k: 'hover', a: 1.6, p: 4.4 }],
  g: wool([[14, 107, 3.6], [19.5, 105, 4.6], [25, 107.4, 3.4], [9.6, 109, 2.4], [29, 109, 2.2]], 1.1, 21),
};
const zee = (x: number, y: number, s: number, ph: number): Node => {
  const d = `M${P(x, y)}h${f(s)}l${f(-s)} ${f(s)}h${f(s)}`;
  return {
    a: [{ k: 'bob', a: 1.6, p: 3, ph }, { k: 'twinkle', p: 3, ph, min: 0.85 }],
    g: [
      { d, stroke: OUT, sw: s * 0.42 + 2.4, cap: 'round' },
      { d, stroke: lin(x, y, x + s, y + s, [0, '#FFFFFF'], [1, '#D6CCFF']), sw: s * 0.42, cap: 'round' },
    ],
  };
};
// Head at the top-left end of the loaf, tipped down-left, fast asleep.
const HEADC: Pt = [33, 25];
const MUZ = '#9A8E98';
const FACE_S = 'M26 24C26 17.5 29 14 33 14C37 14 40 17.5 40 24C40 30 37 34 33 34C29 34 26 30 26 24Z';
const sheepHead: Node = {
  tf: [{ r: 28, o: HEADC }],
  g: [
    // droopy ears sticking out sideways from under the cap
    { d: 'M27 19.4C23 18.6 19 20 17.4 23C20.6 24.4 24.6 23.6 27.4 21.8Z', fill: MUZ, stroke: OUT, sw: 1.8 },
    { d: 'M25.6 20.6C23 20.4 20.8 21.4 19.8 22.6C21.8 23.2 24 22.8 25.6 21.8Z', fill: '#FF9FB8' },
    { d: 'M39 19.4C43 18.6 47 20 48.6 23C45.4 24.4 41.4 23.6 38.6 21.8Z', fill: MUZ, stroke: OUT, sw: 1.8 },
    { d: FACE_S, stroke: OUT, sw: 3.2 },
    {
      clip: FACE_S,
      g: [
        { d: FACE_S, fill: lin(26, 14, 40, 34, [0, '#B4AAB2'], [0.5, MUZ], [1, '#7C707E']) },
        { e: [33, 30.6, 6.4, 4.4], fill: '#867A86' },
        { e: [29.4, 19.4, 2.4, 1.2], fill: '#D2CAD0', tf: [{ r: -30, o: [29.4, 19.4] }] },
      ],
    },
    // closed eyes (light lids on the dark face), blush, pink nose
    { d: 'M27.8 23.6Q29.6 25.6 31.4 23.6M34.6 23.6Q36.4 25.6 38.2 23.6', stroke: OUT, sw: 1.3, cap: 'round' },
    { e: [28.4, 27.2, 1.8, 1], fill: '#FF8FA899' },
    { e: [37.6, 27.2, 1.8, 1], fill: '#FF8FA899' },
    { d: 'M31.2 29.6Q33 28.6 34.8 29.6Q34.2 31.4 33 31.6Q31.8 31.4 31.2 29.6Z', fill: '#FF9FB8', stroke: OUT, sw: 0.8 },
    { d: 'M33 31.6V32.6M31.8 33.4Q33 34.2 34.2 33.4', stroke: '#2A2030', sw: 0.8, cap: 'round' },
    // wool tuft on the forehead
    ...wool([[29.6, 15.4, 2.6], [33.4, 14.4, 3.2], [37, 15.6, 2.4], [31.6, 17.4, 1.8], [35.4, 17.6, 1.6]], 1.2, 5),
  ],
};
// A clear bubble from one nostril that slowly inflates, then pops.
const NOSE: Pt = [26.6, 32.2];
const bubble: Node = {
  a: [{ k: 'pulse', a: 0.45, p: 2.8, o: NOSE }, { k: 'blink', p: 2.8, ph: 0.2, duty: 0.47 }],
  g: [
    { c: [NOSE[0] - 4.4, NOSE[1] + 2.6, 2.6], fill: rad(NOSE[0] - 4.4, NOSE[1] + 2.6, 2.6, [0, '#F4FBFFD8'], [0.65, '#E4F5FFE0'], [1, '#FFFFFF']) },
    { c: [NOSE[0] - 4.4, NOSE[1] + 2.6, 2.6], stroke: lin(NOSE[0] - 7, NOSE[1] - 2, NOSE[0] + 1, NOSE[1] + 6, [0, '#9FE3FF'], [0.5, '#FFFFFF'], [1, '#FFA8E0']), sw: 1.2 },
    { d: `M${P(NOSE[0] - 6.2, NOSE[1] + 2)}A1.8 1.8 0 0 1 ${P(NOSE[0] - 4.8, NOSE[1] + 0.8)}`, stroke: '#FFFFFF', sw: 0.8, cap: 'round' },
  ],
};
const nightcap: Node = {
  a: [{ k: 'sway', a: 4, p: 3.4, o: [36, 12] }],
  g: [
    { d: 'M27 13C29 5 38 0 49 1.6C54 2.4 57 6 54.4 9.6C49 6.4 43 8.6 40.4 13.4Z', fill: lin(27, 0, 55, 14, [0, '#6C7BFF'], [0.6, '#3D46C8'], [1, '#272C8E']), stroke: OUT, sw: 2 },
    { d: 'M30 9C34 4.4 40 2.6 46 2.6', stroke: '#9AA6FF', sw: 1.2, cap: 'round' },
    { d: star(41, 6.4, 1.6, 0.7), fill: '#FFE58A' },
    { d: star(48.4, 5, 1.1, 0.5), fill: '#FFE58A' },
    { r: [25.4, 10.6, 17, 4.4, 2.2], fill: '#FFFFFF', stroke: OUT, sw: 1.6, tf: [{ r: -14, o: [34, 12.8] }] },
    ...wool([[55.4, 10, 2.8]], 1.1, 9),
  ],
};
const hoof = (x: number, y: number, len: number, ph: number): Node => ({
  a: [{ k: 'sway', a: 7, p: 3.2, o: [x, y], ph }],
  g: [
    { d: `M${x} ${y}V${y + len}`, stroke: OUT, sw: 3.4, cap: 'round' },
    { d: `M${x} ${y}V${y + len - 1.4}`, stroke: '#5A4C64', sw: 1.6, cap: 'round' },
    { r: [x - 1.8, y + len - 1.2, 3.6, 2.4, 1], fill: '#2A2030', stroke: OUT, sw: 0.8 },
  ],
});
const tinyStar = (x: number, y: number, r: number, ph: number): Node => ({ d: star(x, y, r, r * 0.45), fill: '#FFF3B0', a: [{ k: 'twinkle', p: 2.6, ph, min: 0.2 }] });
const sleepySheep: Illo = {
  vb: V,
  nodes: [
    // soft starry night glow behind the sheep
    { c: [72, 26, 44], fill: rad(72, 26, 44, [0, '#6E7BFF40'], [0.6, '#6E7BFF1C'], [1, '#6E7BFF00']) },
    tinyStar(62, 4, 1.6, 0),
    tinyStar(110, 22, 1.4, 0.4),
    tinyStar(96, 4, 1.1, 0.7),
    tinyStar(18, 48, 1.2, 0.2),
    // four hooves dangling over the edge
    hoof(99.6, 40, 8, 0),
    hoof(104.4, 45, 7, 0.3),
    hoof(27, 35, 6, 0.15),
    hoof(31.6, 37, 5, 0.45),
    // breathing loaf of wool
    {
      a: [{ k: 'pulse', a: 0.02, p: 3.2, o: [74, 30] }],
      g: [
        ...wool(LOAF, 1.3, 1),
        // lavender shadow along the underside: the belly bumps sit in shade
        {
          clip: LOAF.map(([x, y, r]) => `M${P(x - r, y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`).join(''),
          g: [
            { c: [60, 60, 43.6], stroke: '#DDD4FC', sw: 3 },
            { c: [60, 60, 40], stroke: '#B4A6EE', sw: 5 },
          ],
        },
      ],
    },
    // little tail puff
    { a: [{ k: 'sway', a: 10, p: 2.4, o: [104, 38] }], g: wool([[105.6, 36.6, 2.8], [108, 34.4, 1.8]], 1.1, 3) },
    { a: [{ k: 'bob', a: 0.6, p: 3.2 }], g: [sheepHead, nightcap, bubble] },
    zee(14, 27, 3.2, 0),
    zee(8, 17.6, 4.2, 0.33),
    zee(2, 6, 5.4, 0.66),
    moon,
    cloud,
    tinyStar(104, 96, 1.8, 0.5),
    tinyStar(112, 80, 1.2, 0.1),
    glint(96, 108, 2.8, 0.6, '#FFFFFF'),
    glint(114, 62, 2, 0.4, '#FFF3B0'),
  ],
};

// ================================================================ strawberry milk
const berry = (x: number, y: number, s: number, rot: number, bite = false): Node => {
  const body = `M${P(x, y + s)}C${P(x - s * 1.05, y + s * 0.5)} ${P(x - s * 1.05, y - s * 0.75)} ${P(x, y - s * 0.7)}C${P(x + s * 1.05, y - s * 0.75)} ${P(x + s * 1.05, y + s * 0.5)} ${P(x, y + s)}Z`;
  const seeds: Pt[] = [[-0.45, -0.25], [0.1, -0.35], [0.5, -0.1], [-0.2, 0.15], [0.3, 0.3], [-0.5, 0.25], [0, 0.6]];
  return {
    tf: [{ r: rot, o: [x, y] }],
    g: [
      { d: body, stroke: OUT, sw: Math.max(1.6, s * 0.3) },
      {
        clip: body,
        g: [
          { d: body, fill: rad(x - s * 0.4, y - s * 0.4, s * 2, [0, '#FF8A9A'], [0.45, '#F2364E'], [1, '#A3102B']) },
          { e: [x + s * 0.5, y + s * 0.5, s * 0.7, s * 0.6], fill: '#8A0A2244' },
          ...seeds.map(([sx, sy]): Node => ({ e: [x + sx * s, y + sy * s, s * 0.07, s * 0.11], fill: '#FFE08A' })),
          { e: [x - s * 0.42, y - s * 0.3, s * 0.22, s * 0.12], fill: '#FFFFFFDD', tf: [{ r: -40, o: [x - s * 0.42, y - s * 0.3] }] },
          ...(bite
            ? [
                { c: [x + s * 0.95, y + s * 0.05, s * 0.36], fill: '#FFD6DE', stroke: OUT, sw: 1 } as Node,
                { c: [x + s * 0.75, y + s * 0.42, s * 0.3], fill: '#FFD6DE', stroke: OUT, sw: 1 } as Node,
              ]
            : []),
        ],
      },
      { d: star(x, y - s * 0.72, s * 0.62, s * 0.22, 5), fill: lin(x, y - s, x, y - s * 0.4, [0, '#8FE36B'], [1, '#2E9A3A']), stroke: OUT, sw: Math.max(1, s * 0.16) },
      { d: `M${P(x, y - s * 0.8)}Q${P(x + s * 0.1, y - s * 1.1)} ${P(x + s * 0.3, y - s * 1.2)}`, stroke: '#2E7A2A', sw: Math.max(0.8, s * 0.12), cap: 'round' },
    ],
  };
};
// Carton, drawn upright then tilted.
const CT: Pt = [99, 99];
const FRONT = 'M84 84H106V114C106 115.5 105 116.5 103.5 116.5H86.5C85 116.5 84 115.5 84 114Z';
const SIDE = 'M106 84L113 80V110C113 111.5 112 112.6 110.6 113.4L106 116.5Z';
const ROOF_F = 'M84 84L95 73L106 84Z';
const ROOF_S = 'M95 73L102 69L113 80L106 84Z';
const FIN = 'M94 73.6L101.4 69.4V66.4L94 70.6Z';
const carton: Node = {
  tf: [{ r: -9, o: CT }],
  a: [{ k: 'sway', a: 3, p: 2.8, o: [98, 116] }],
  g: [
    // bendy straw behind the roof
    { d: 'M98 74V58Q98 54 94.5 52.6L86 49', stroke: OUT, sw: 5.6, cap: 'round' },
    { d: 'M98 74V58Q98 54 94.5 52.6L86 49', stroke: '#FFFFFF', sw: 3.4, cap: 'round' },
    { d: 'M98 71V68.5M98 64.5V62M98 58.4V57M90.4 51.2L88.4 50.4', stroke: '#FF5C8A', sw: 3.4 },
    { d: 'M96.5 57.4L99.6 56.6M96.2 55.6L99 54.4M95.4 54.2L97.6 52.6', stroke: '#E4D7E8', sw: 0.8, cap: 'round' },
    { d: 'M96.9 72V59', stroke: '#FFFFFFAA', sw: 0.8, cap: 'round' },
    // roof panels and fin
    { d: ROOF_S, fill: lin(95, 70, 113, 84, [0, '#FF9CC2'], [1, '#D9437D']), stroke: OUT, sw: 2.4 },
    { d: FIN, fill: '#F25C95', stroke: OUT, sw: 1.8 },
    { d: ROOF_F, fill: lin(84, 73, 106, 84, [0, '#FFD3E4'], [1, '#FF8DB8']), stroke: OUT, sw: 2.4 },
    { d: 'M88 82.4L95 75.6', stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
    // strawberry slice garnish on the roof
    { d: 'M100.5 76.5A4.8 4.8 0 0 1 109 80.6Z', fill: '#FF5470', stroke: OUT, sw: 1.4 },
    { d: 'M101.8 77.4A3.4 3.4 0 0 1 107.4 80.2Z', fill: '#FFC2CC' },
    // side and front
    { d: SIDE, stroke: OUT, sw: 3.2 },
    { clip: SIDE, g: [{ d: SIDE, fill: lin(106, 0, 113, 0, [0, '#E8487F'], [1, '#B42A63']) }, { d: 'M106 102L113 98V114H106Z', fill: '#FFC9DD' }, { d: 'M106 102L113 98', stroke: '#FFFFFF', sw: 1 }] },
    { d: FRONT, stroke: OUT, sw: 3.2 },
    {
      clip: FRONT,
      g: [
        { d: FRONT, fill: lin(84, 84, 106, 116, [0, '#FF9CC2'], [1, '#F2508C']) },
        // milky lower band with a wavy top
        { d: 'M84 100C88 97 91 102 95 99S102 97 106 100V117H84Z', fill: lin(0, 98, 0, 117, [0, '#FFFFFF'], [1, '#FFE0EC']) },
        { d: 'M84 100C88 97 91 102 95 99S102 97 106 100', stroke: '#FF7FAE', sw: 1 },
        { r: [84, 84, 3, 33, 0], fill: '#FFFFFF55' },
        { d: 'M104 102V116H106V102Z', fill: '#F7B9D2' },
      ],
    },
    // face
    { e: [90, 92.4, 1.6, 2.1], fill: OUT },
    { e: [100, 92.4, 1.6, 2.1], fill: OUT },
    { c: [89.4, 91.6, 0.65], fill: '#FFFFFF' },
    { c: [99.4, 91.6, 0.65], fill: '#FFFFFF' },
    { e: [87, 96, 2, 1.1], fill: '#FF5C8A99' },
    { e: [103, 96, 2, 1.1], fill: '#FF5C8A99' },
    { d: 'M93.4 95.4Q94.2 96.6 95 95.4Q95.8 96.6 96.6 95.4', stroke: OUT, sw: 1, cap: 'round' },
    // little strawberry label
    berry(95, 108, 4, -8),
  ],
};
const PUDDLE = 'M66 113C66 108.6 73 107.4 79 108.6C86 106.4 106 106 112 108C117 108.6 119 110.6 118.6 113C118 116.6 108 118 92 118C76 118 66 116.6 66 113Z';
const CROWN = 'M70 111C68.4 107.6 69 104.6 70.6 103.6C72.4 102.6 73.6 104.4 74 106.6C73.4 102.6 74.4 99.6 76.6 99C79 98.4 79.8 101.4 79.2 105.6C80.2 103.8 82 103.2 83.2 104.2C84.4 105.4 84.2 107.6 84.6 109.6Z';
const CROWN_R = 'M110 109.6C109.6 106.4 110.8 104 112.6 103.8C114.4 103.6 114.8 105.6 114.6 107.4C115.4 106.4 116.6 106.2 117.4 107C118 108 117.6 109.6 117.2 111Z';
const splash: Node = {
  g: [
    { d: PUDDLE, stroke: OUT, sw: 2.4 },
    { clip: PUDDLE, g: [{ d: PUDDLE, fill: lin(0, 106, 0, 118, [0, '#FFE6F0'], [0.5, '#FFB8D2'], [1, '#F27BA8']) }, { e: [80, 110.6, 9, 1.6], fill: '#FFFFFFCC' }] },
    {
      a: [{ k: 'pulse', a: 0.08, p: 1.4, o: [78, 110] }],
      g: [
        { d: CROWN, fill: lin(0, 98, 0, 111, [0, '#FFD6E6'], [0.6, '#FFA8C8'], [1, '#F27BA8']), stroke: OUT, sw: 1.8 },
        { c: [71, 105, 0.7], fill: '#FFFFFF' },
        { c: [76.4, 100.8, 0.8], fill: '#FFFFFF' },
        { c: [73, 96, 1.6], fill: '#FFE6EF', stroke: OUT, sw: 1.1, a: [{ k: 'bob', a: 1.6, p: 1.4 }] },
        { c: [81.6, 98.4, 1.2], fill: '#FFE6EF', stroke: OUT, sw: 1, a: [{ k: 'bob', a: 1.6, p: 1.4, ph: 0.3 }] },
      ],
    },
    {
      a: [{ k: 'pulse', a: 0.08, p: 1.4, o: [114, 110], ph: 0.4 }],
      g: [{ d: CROWN_R, fill: lin(0, 100, 0, 110, [0, '#FFD6E6'], [1, '#F27BA8']), stroke: OUT, sw: 1.6 }],
    },
  ],
};
const drop = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'bob', a: 2, p: 1.4, ph }],
  g: [
    { d: `M${P(x, y - r * 1.8)}C${P(x + r, y - r * 0.5)} ${P(x + r, y + r)} ${P(x, y + r)}C${P(x - r, y + r)} ${P(x - r, y - r * 0.5)} ${P(x, y - r * 1.8)}Z`, fill: '#FFE6EF', stroke: OUT, sw: 1.2 },
    { c: [x - r * 0.3, y - r * 0.1, r * 0.28], fill: '#FFFFFF' },
  ],
});
const blossomN = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'sway', a: 14, p: 3.6, o: [x, y], ph }],
  g: [
    ...[0, 72, 144, 216, 288].map((deg): Node => {
      const a = ((deg - 90) * Math.PI) / 180;
      return { c: [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5], fill: '#FFFFFF', stroke: OUT, sw: 1 };
    }),
    ...[0, 72, 144, 216, 288].map((deg): Node => {
      const a = ((deg - 90) * Math.PI) / 180;
      return { c: [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42], fill: rad(x, y, r * 1.1, [0.4, '#FFFFFF'], [1, '#FFD3E4']) };
    }),
    { c: [x, y, r * 0.34], fill: '#FFD447', stroke: OUT, sw: 0.8 },
  ],
});
const pinkHeart = (x: number, y: number, s: number, rot: number, ph: number): Node => ({
  a: [{ k: 'bob', a: 1.4, p: 2.8, ph }],
  tf: [{ r: rot, o: [x, y] }],
  g: [
    { d: heart(x, y, s), fill: lin(x - s, y - s, x + s, y + s, [0, '#FFB3CF'], [1, '#FF4F8A']), stroke: OUT, sw: Math.max(1.2, s * 0.3) },
    { e: [x - s * 0.45, y - s * 0.3, s * 0.24, s * 0.14], fill: '#FFFFFF', tf: [{ r: -35, o: [x - s * 0.45, y - s * 0.3] }] },
  ],
});
const strawberryMilk: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 57], fill: rad(60, 60, 57, [0.6, '#FFB8D600'], [0.74, '#FFB8D64D'], [1, '#FFB8D600']) },
    { a: [{ k: 'sway', a: 5, p: 3.4, o: [22, 26] }], g: [berry(22, 25, 9.5, -20, true)] },
    { a: [{ k: 'bob', a: 1.2, p: 3, ph: 0.3 }], g: [berry(40, 9, 5, 15)] },
    { a: [{ k: 'bob', a: 1, p: 3.4, ph: 0.6 }], g: [berry(9, 43, 4.4, -30)] },
    blossomN(35, 22, 4.2, 0),
    blossomN(10, 9, 3, 0.4),
    pinkHeart(12, 60, 2.8, -20, 0.7),
    pinkHeart(104, 18, 5.6, 14, 0),
    pinkHeart(114, 34, 3.2, -10, 0.5),
    pinkHeart(55, 6, 2.4, -14, 0.25),
    { tf: [{ t: [2, -3] }, { s: [0.92, 0.92], o: [96, 118] }], g: [splash, carton] },
    drop(64, 112, 1.8, 0),
    drop(118, 96, 1.5, 0.5),
    glint(78, 74, 3, 0.2),
    glint(8, 104, 2.4, 0.6, '#FFD6E6'),
    glint(116, 60, 2.2, 0.4, '#FFFFFF'),
  ],
};

export const DECOS2: Record<string, Illo> = {
  angel_wings: angelWings,
  chrome_heart: chromeHeartItem,
  sleepy_sheep: sleepySheep,
  strawberry_milk: strawberryMilk,
};
