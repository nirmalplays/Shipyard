// HD nameplates, set 2. View box 360 x 64: a member-list / chat row with the avatar and name on the left.
// Same rules as platesHd: the illustration lives on the right third and fades toward the left so white name text
// stays readable; bold dark linework on the focal object, cel shading cut to each silhouette, rim lights so dark
// shapes never turn into blobs, and plenty of gentle motion. Original designs.
import { emitter, Illo, lin, Node, pixels, rad, rnd, sparkle } from './kit';

const V: [number, number] = [360, 64];
const OUT = '#24163A';
const f2 = (n: number) => Math.round(n * 100) / 100;

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF', p = 2.6): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.8,
  a: [{ k: 'twinkle', p, ph, min: 0.15 }, { k: 'pulse', a: 0.3, p, o: [x, y], ph }],
});

const dots = (n: number, box: [number, number, number, number], seed: number, col: string, maxR = 0.7, min = 0.2): Node[] =>
  Array.from({ length: n }, (_, i): Node => ({
    c: [f2(box[0] + rnd(i * 3.1 + seed) * box[2]), f2(box[1] + rnd(i * 7.7 + seed) * box[3]), f2(0.3 + rnd(i + seed * 5) * maxR)],
    fill: col,
    a: [{ k: 'twinkle', p: 1.6 + rnd(i + 5) * 2.4, ph: rnd(i + seed), min }],
  }));

/** Transform local points (rotate by deg, scale by s, move to cx,cy) into a closed polygon path. */
const poly = (pts: [number, number][], cx: number, cy: number, s: number, deg: number, close = true) => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const si = Math.sin(a);
  return (
    pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f2(cx + (x * c - y * si) * s)} ${f2(cy + (x * si + y * c) * s)}`).join('') + (close ? 'Z' : '')
  );
};

/** Multi-colour pixel art: one node per palette character. */
const pix = (rows: string[], x: number, y: number, px: number, pal: Record<string, string>): Node[] =>
  Object.entries(pal)
    .map(([ch, col]): Node => ({ d: pixels(rows, x, y, px, ch), fill: col }))
    .filter((n) => !!n.d);

// ================================================================ galaxy whale
// Facing right, local coords: nose at +44, flukes at -59.
const W_BODY =
  'M45 1C45 -10 32 -17 14 -17C-4 -17 -18 -11 -30 -5C-34 -3 -37 -3.5 -39 -5.5L-41 -2.5C-39 0.5 -35 3 -30 4.5C-18 10 -2 15 14 15C33 15 45 11 45 1Z';
const W_FLUKE = 'M-37 -3.5C-41 -9 -46 -15 -55 -17.5C-53 -12.5 -51.5 -8.5 -49 -5.5C-53 -4.5 -57 -1.5 -59.5 2.5C-52 3 -44.5 1 -37 -0.5Z';
const W_FIN = 'M19 9.5C17 16 11 21.5 2.5 23C5.5 18.5 7.5 14.5 8.5 11Z';
const W_BELLY = 'M47 3C40 11 20 15.5 2 15C-12 14.5 -24 9.5 -33 3.5L-34 22H47Z';
const W_STARS: [number, number, number][] = [
  [-20, -6, 1.2], [-8, -11, 0.9], [4, -7, 1.4], [14, -12, 0.8], [24, -5, 1], [-26, 0, 0.7], [-12, 2, 0.6], [8, 2, 0.8], [34, -11, 0.6], [-2, -2, 0.5], [18, 0, 0.6],
];
const whale: Node = {
  tf: [{ t: [291, 30] }, { r: -6, o: [0, 0] }, { s: [0.93, 0.93] }],
  a: [{ k: 'bob', a: 1.6, p: 5.6 }, { k: 'sway', a: 2.5, p: 5.6, o: [0, 0], ph: 0.2 }],
  g: [
    // soft cosmic halo
    { e: [0, 0, 58, 26], fill: rad(0, 0, 58, [0, '#8FA8FF40'], [0.6, '#7A5CFF18'], [1, '#7A5CFF00']) },
    // flukes beat on their own
    {
      a: [{ k: 'sway', a: 9, p: 2.8, o: [-37, -2] }],
      g: [
        { d: W_FLUKE, stroke: '#9FEFFF', sw: 4.6, op: 0.35 },
        { d: W_FLUKE, stroke: OUT, sw: 2.4 },
        {
          clip: W_FLUKE,
          g: [
            { d: W_FLUKE, fill: lin(-37, 0, -59, -10, [0, '#5A4AE0'], [1, '#B07CFF']) },
            { d: 'M-59 -1C-52 -1 -44 -2 -37 -3V4H-60Z', fill: '#2A1F8A', op: 0.6 },
            { d: W_FLUKE, stroke: '#D8FAFF', sw: 1.2, tf: [{ t: [1.2, 1.4] }], op: 0.85 },
            { c: [-50, -9, 0.6], fill: '#FFFFFF' },
            { c: [-54, -1, 0.5], fill: '#FFFFFF' },
          ],
        },
      ],
    },
    // body: outer rim glow, outline, then cel-shaded starry fill
    { d: W_BODY, stroke: '#9FEFFF', sw: 5, op: 0.35, glow: 3 },
    { d: W_BODY, stroke: OUT, sw: 2.8 },
    {
      clip: W_BODY,
      g: [
        { d: W_BODY, fill: lin(10, -14, 0, 14, [0, '#7D7BFF'], [0.55, '#4D3FD6'], [1, '#2B1E8E']) },
        // nebula clouds inside the body
        { e: [-14, -2, 20, 10], fill: rad(-14, -2, 20, [0, '#FF6FD8AA'], [0.5, '#D24FC844'], [1, '#D24FC800']) },
        { e: [16, -4, 16, 9], fill: rad(16, -4, 16, [0, '#4FF0E888'], [0.6, '#3FA8FF30'], [1, '#3FA8FF00']) },
        // luminous belly with grooves
        { d: W_BELLY, fill: lin(0, 4, 0, 14, [0, '#B8C8FF'], [1, '#E8E4FF']) },
        { d: 'M39 8.5C29 12 15 13 0 12M37 10.8C27 13.6 13 14.6 -2 13.8M41 6.2C31 9.8 17 11.2 2 10', stroke: '#8A86E0', sw: 0.7, op: 0.8 },
        // bottom shadow
        { d: 'M-40 2C-24 12 0 16 46 8V20H-40Z', fill: '#1A1060', op: 0.35 },
        // rim light top-left and pink bounce bottom
        { d: W_BODY, stroke: '#D8FAFF', sw: 1.8, tf: [{ t: [0.6, 1.8] }], op: 0.9 },
        { d: W_BODY, stroke: '#FF9FE6', sw: 1.4, tf: [{ t: [0, -1.6] }], op: 0.7 },
        // stars and a little constellation on the back
        { d: 'M-20 -6L-8 -11L4 -7L14 -12L24 -5', stroke: '#E6F4FF', sw: 0.5, op: 0.6 },
        ...W_STARS.map(([x, y, r], i): Node => ({ d: sparkle(x, y, r * 1.6), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.8 + (i % 4) * 0.5, ph: i * 0.17, min: 0.35 }] })),
        // specular
        { e: [20, -12.8, 9, 1.9], fill: '#FFFFFF', op: 0.75, tf: [{ r: -4, o: [20, -12.8] }] },
        { c: [34, -10.5, 1], fill: '#FFFFFF' },
      ],
    },
    // pectoral fin
    {
      a: [{ k: 'sway', a: 8, p: 2.8, o: [15, 8], ph: 0.3 }],
      g: [
        { d: W_FIN, stroke: OUT, sw: 2 },
        { clip: W_FIN, g: [{ d: W_FIN, fill: lin(16, 8, 4, 20, [0, '#6A5CF0'], [1, '#B48CFF']) }, { d: W_FIN, stroke: '#D8FAFF', sw: 1, tf: [{ t: [0.8, 0.6] }] }] },
      ],
    },
    // happy sleepy face
    { d: 'M45 3.5C39 6.6 32 7 26 6.2', stroke: OUT, sw: 0.9, cap: 'round', op: 0.75 },
    { d: 'M28 -3Q31.2 0.6 34.4 -3', stroke: OUT, sw: 1.5, cap: 'round' },
    { e: [32, 2.4, 2.6, 1.2], fill: '#FF8AD0', op: 0.7 },
    // blowhole spray of stardust
    {
      tf: [{ t: [22, -18] }],
      g: [
        { d: sparkle(0, -3, 1.8), fill: '#FFFFFF', a: [{ k: 'burst', p: 2.4, o: [0, -3] }] },
        { c: [-3, -6, 0.8], fill: '#BFF6FF', a: [{ k: 'burst', p: 2.4, o: [-3, -6], ph: 0.3 }] },
        { c: [3, -7, 0.7], fill: '#FFC4F0', a: [{ k: 'burst', p: 2.4, o: [3, -7], ph: 0.55 }] },
      ],
    },
  ],
};
const dust = (i: number): Node[] => {
  const s = 0.5 + rnd(i * 2.7) * 1.1;
  const col = ['#FFFFFF', '#BFF6FF', '#FFC4F0'][i % 3];
  return i % 3 === 0 ? [{ d: sparkle(0, 0, s * 1.8), fill: col }] : [{ c: [0, 0, s], fill: col }];
};
const galaxyWhale: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 64, [0, '#07071C'], [0.45, '#100C33'], [0.72, '#22145A'], [1, '#3A1A6A']),
  nodes: [
    // deep space haze on the right
    { c: [300, 30, 90], fill: rad(300, 30, 90, [0, '#5A3FD055'], [0.5, '#3A2AA022'], [1, '#3A2AA000']) },
    { c: [350, 60, 40], fill: rad(350, 60, 40, [0, '#FF5FC044'], [1, '#FF5FC000']) },
    ...dots(22, [196, 2, 164, 60], 11, '#FFFFFF', 0.6),
    ...dots(8, [210, 2, 150, 60], 23, '#BFF6FF', 0.5),
    glint(214, 10, 2, 0.1, '#FFE6F8', 3.2),
    glint(348, 52, 2.4, 0.5, '#FFFFFF', 2.8),
    glint(262, 56, 1.6, 0.8, '#BFF6FF', 2.4),
    // small moon, top right, with a soft halo and crescent shading
    {
      a: [{ k: 'bob', a: 0.6, p: 7 }],
      g: [
        { c: [344, 12, 12], fill: rad(344, 12, 12, [0, '#FFF3D066'], [1, '#FFF3D000']) },
        { c: [344, 12, 6.2], stroke: OUT, sw: 1.6 },
        { clip: 'M337.8 12A6.2 6.2 0 1 0 350.2 12A6.2 6.2 0 1 0 337.8 12Z', g: [
          { c: [344, 12, 6.2], fill: rad(342, 10, 7, [0, '#FFFFFF'], [0.6, '#FFF1D6'], [1, '#F2C9E6']) },
          { c: [347.5, 14.5, 6], fill: '#C9A6E8', op: 0.55 },
          { c: [341.6, 13.4, 1.3], fill: '#E8C8E0', op: 0.8 },
          { c: [345, 9.4, 0.9], fill: '#E8C8E0', op: 0.7 },
        ] },
        { e: [341.8, 9.6, 1.6, 0.8], fill: '#FFFFFF', tf: [{ r: -35, o: [341.8, 9.6] }] },
      ],
    },
    // nebula trail streaming behind the flukes, fading toward the name
    {
      a: [{ k: 'bob', a: 1.2, p: 5.6, ph: 0.1 }],
      g: [
        { d: 'M240 22C230 14 220 29 208 27C201 26 197 21 186 23C195 29 203 34 214 34C226 35 232 28 242 30Z', fill: lin(242, 0, 188, 0, [0, '#FF7AD9DD'], [0.5, '#9A6BFF66'], [1, '#6A5CFF00']), glow: 4 },
        { d: 'M238 27C228 24 220 39 208 40C201 40 196 36 190 37C197 43 205 46 214 45C226 43 230 34 240 31Z', fill: lin(240, 0, 190, 0, [0, '#4FE8F0BB'], [0.55, '#3FA8FF55'], [1, '#3FA8FF00']), glow: 4 },
        { d: 'M240 25C230 22 220 31 210 30C204 29.5 199 27.5 192 28', stroke: lin(240, 0, 192, 0, [0, '#FFFFFFDD'], [1, '#FFFFFF00']), sw: 0.9, cap: 'round' },
        { d: 'M238 33C230 34 222 40 212 41', stroke: lin(238, 0, 212, 0, [0, '#BFF6FFAA'], [1, '#BFF6FF00']), sw: 0.6, cap: 'round' },
        { e: [232, 26, 10, 6], fill: rad(232, 26, 10, [0, '#FFD6F4AA'], [1, '#FF7AD900']) },
      ],
    },
    ...emitter({
      n: 7,
      box: [214, 20, 26, 18],
      dx: -34,
      dy: 4,
      p: 6,
      seed: 3,
      sprite: dust,
      extra: (i) => [{ k: 'twinkle', p: 1.2 + rnd(i) * 1.4, ph: rnd(i + 2), min: 0.3 }],
    }),
    whale,
  ],
};

// ================================================================ autumn leaves
// Maple leaf: right half, top tip to stem notch, mirrored for the left half. Unit size, pointing up.
const MAPLE_R: [number, number][] = [
  [0, -1], [0.15, -0.66], [0.33, -0.76], [0.26, -0.38], [0.66, -0.58], [0.6, -0.4], [0.95, -0.3], [0.52, -0.04], [0.68, 0.2], [0.3, 0.14], [0.34, 0.38], [0.05, 0.22],
];
const MAPLE: [number, number][] = [...MAPLE_R, ...MAPLE_R.slice(1).reverse().map(([x, y]): [number, number] => [-x, y])];
const LEAF_PAL = [
  ['#FFE08A', '#F28A2A', '#A8341C'],
  ['#FFB27A', '#E5432A', '#8A1C2A'],
  ['#FFF0A8', '#F5B83A', '#B8661C'],
];
const mapleLeaf = (x: number, y: number, s: number, rot: number, hue: number, ph = 0, swing = true): Node => {
  const d = poly(MAPLE, x, y, s, rot);
  const [hi, mid, sh] = LEAF_PAL[hue % 3];
  const vein = (pts: [number, number][]) => poly(pts, x, y, s, rot, false);
  return {
    a: swing ? [{ k: 'sway', a: 6, p: 3.4, o: [x, y], ph }] : undefined,
    g: [
      { d: vein([[0, 0.22], [0.06, 0.66]]), stroke: OUT, sw: Math.max(1, s * 0.16), cap: 'round' },
      { d: vein([[0, 0.22], [0.06, 0.66]]), stroke: sh, sw: Math.max(0.4, s * 0.07), cap: 'round' },
      { d, stroke: OUT, sw: Math.max(0.8, s * 0.17) },
      {
        clip: d,
        g: [
          { d, fill: lin(x - s * 0.7, y - s, x + s * 0.6, y + s * 0.5, [0, hi], [0.45, mid], [1, mid]) },
          // shadow half (light from top-left)
          { d: poly([[0, -1.2], [1.2, -1.2], [1.2, 1], [0, 1]], x, y, s, rot), fill: sh, op: 0.45 },
          { d: vein([[0, 0.22], [0, -0.82]]) + vein([[0, 0.12], [0.72, -0.42]]) + vein([[0, 0.12], [-0.72, -0.42]]) + vein([[0, 0.2], [0.5, 0.14]]) + vein([[0, 0.2], [-0.5, 0.14]]), stroke: sh, sw: Math.max(0.3, s * 0.06), op: 0.85 },
          { d: vein([[-0.2, -0.5], [-0.12, -0.78]]), stroke: '#FFFFFF', sw: Math.max(0.35, s * 0.08), cap: 'round', op: 0.8 },
        ],
      },
    ],
  };
};
const twig = (d: string, w: number): Node[] => [
  { d, stroke: OUT, sw: w + 2.2, cap: 'round' },
  { d, stroke: lin(360, 0, 230, 40, [0, '#6A3A26'], [1, '#3A2018']), sw: w, cap: 'round' },
  { d, stroke: '#E8A65A', sw: Math.max(0.5, w * 0.24), cap: 'round', tf: [{ t: [0.2, -w * 0.28] }], op: 0.85 },
];
const A_BRANCH: [string, number][] = [
  ['M372 8C356 13 342 19 326 25', 8.5],
  ['M326 25C310 29 296 30 280 30', 6.6],
  ['M280 30C266 30 254 32 243 37', 4.4],
  ['M243 37C237 40 232 41 226 41', 2.2],
  ['M342 19C339 28 335 36 329 43', 3.2],
  ['M268 30C264 24 258 20 251 18', 2],
];
// Curled sleeping fox, facing left, local coords (base sits at y ~ 7).
const F_BODY = 'M-9 5C-11 -1 -7 -7.5 1 -8C9 -8.5 14 -4 13.5 1.5C13 5.5 9 7 1 7C-4 7 -8 6.5 -9 5Z';
const F_TAIL = 'M12 -1C17 -2.5 19.5 4 16 7.8C12 11.2 -2 11.2 -12 9.2C-16.5 8.2 -17 5.4 -13.5 5C-6 6.5 4 7 9 5C11.5 4 12.6 1.5 12 -1Z';
const F_HEAD = 'M-16 2.5C-17.5 -1.5 -14.5 -5.5 -9.5 -5.5C-5 -5.5 -3 -2 -4 1.5C-5 4.5 -9 5.5 -12 5.5C-14.5 5.5 -15.5 4 -16 2.5Z';
const F_SNOUT = 'M-15 1C-17.5 1.4 -20 2.8 -20.8 4.4C-19 5.6 -16 5.7 -13.5 5.1Z';
const F_EAR1 = 'M-14.2 -4L-15.8 -10.6L-10.4 -5.6Z';
const F_EAR2 = 'M-10.2 -5.6L-7.6 -11.2L-5.4 -4.6Z';
const shadeFur = (d: string, hi: string, mid: string, sh: string, rim = true): Node[] => [
  { d, stroke: OUT, sw: 1.6 },
  {
    clip: d,
    g: [
      { d, fill: lin(-10, -10, 6, 10, [0, hi], [0.5, mid], [1, sh]) },
      ...(rim ? [{ d, stroke: '#FFE08A', sw: 1.2, tf: [{ t: [-1.1, 0.4] }], op: 0.9 } as Node] : []),
    ],
  },
];
const fox: Node = {
  tf: [{ t: [301, 17.4] }, { s: [1.25, 1.25] }],
  g: [
    // breathing body + tail
    {
      a: [{ k: 'pulse', a: 0.025, p: 3.2, o: [2, 7] }],
      g: [
        ...shadeFur(F_BODY, '#FFC27A', '#F2802C', '#B8461C'),
        { clip: F_BODY, g: [{ d: 'M-12 3C-4 6 8 6 16 1V10H-12Z', fill: '#8A2E14', op: 0.35 }, { e: [2, -5.5, 6, 1.4], fill: '#FFF1D0', op: 0.6 }] },
        ...shadeFur(F_TAIL, '#FFB86A', '#EE7A28', '#A8401A'),
        { clip: F_TAIL, g: [
          { e: [-14, 7.4, 4.4, 3.2], fill: '#FFF6E8' },
          { d: 'M-12 9C-2 11 8 10.5 15 7.8V12H-12Z', fill: '#7A2812', op: 0.3 },
        ] },
        { d: 'M-12.5 7.2C-11 7.8 -10 8 -9 8', stroke: '#E8C8A8', sw: 0.5, op: 0.8 },
      ],
    },
    // head resting on the tail
    {
      a: [{ k: 'bob', a: 0.25, p: 3.2, ph: 0.15 }],
      g: [
        { d: F_EAR1, fill: '#C8521E', stroke: OUT, sw: 1.2 },
        { d: 'M-14 -5L-15 -8.6L-12 -5.8Z', fill: '#3A1A1A' },
        ...shadeFur(F_HEAD, '#FFC88A', '#F2842E', '#C04E1E'),
        { clip: F_HEAD, g: [{ e: [-12.5, 4.6, 4.6, 2.4], fill: '#FFF3E0' }] },
        { d: F_EAR2, fill: '#E86A26', stroke: OUT, sw: 1.2 },
        { d: 'M-9.2 -5.8L-7.8 -9.4L-6.4 -5.2Z', fill: '#3A1A1A' },
        { d: F_SNOUT, fill: '#FFF3E0', stroke: OUT, sw: 1.1 },
        { c: [-20.6, 4.2, 0.9], fill: OUT },
        { d: 'M-13.4 -0.6Q-11.8 1 -10.2 -0.6', stroke: OUT, sw: 0.85, cap: 'round' },
        { e: [-9.6, 2.2, 1.3, 0.7], fill: '#FF8A7A', op: 0.6 },
        { e: [-11, -3.8, 2, 0.6], fill: '#FFFFFF', op: 0.6, tf: [{ r: -10, o: [-11, -3.8] }] },
      ],
    },
    // fur tufts on the back
    { d: 'M-1 -7.6L0.6 -9.4L1.6 -7.8M4 -7.8L5.8 -9.2L6.4 -7.4', fill: '#F2802C', stroke: OUT, sw: 0.7 },
    // a tiny z drifting off up and to the left
    ...[0, 0.5].map((ph): Node => ({
      a: [{ k: 'drift', dx: -4, dy: -4, p: 3.6, ph }],
      g: [{ d: 'M-22 -6h2.2l-2.2 2.2h2.2', stroke: '#FFF3D6', sw: 0.7, cap: 'round' }],
    })),
  ],
};
const fallingLeaf = (i: number): Node[] => {
  const s = [2.4, 3.8, 5.4][i % 3];
  return [mapleLeaf(0, 0, s, rnd(i * 4.1) * 360, i % 3, 0, false)];
};
const autumn: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#1C0D1A'], [0.42, '#341624'], [0.66, '#6A2A2A'], [0.86, '#B45230'], [1, '#D9783A']),
  nodes: [
    // golden-hour sun low on the right, with long soft rays
    { c: [322, 46, 120], fill: rad(322, 46, 120, [0, '#FFD27AA0'], [0.35, '#FF9A4A50'], [1, '#FF6A2A00']) },
    {
      a: [{ k: 'twinkle', p: 6, min: 0.55 }],
      g: [
        { d: 'M322 46L210 0H232Z', fill: lin(322, 46, 210, 0, [0, '#FFE6A830'], [1, '#FFE6A800']) },
        { d: 'M322 46L256 0H270Z', fill: lin(322, 46, 256, 0, [0, '#FFE6A838'], [1, '#FFE6A800']) },
        { d: 'M322 46L200 26L200 38Z', fill: lin(322, 46, 200, 32, [0, '#FFE6A828'], [1, '#FFE6A800']) },
      ],
    },
    { c: [322, 46, 16], fill: '#FFF0C0', glow: 14, op: 0.55 },
    { c: [322, 46, 14], fill: rad(318, 42, 16, [0, '#FFFBE0'], [0.6, '#FFE08A'], [1, '#FFB04A']) },
    // hazy hills
    { d: 'M170 64C210 56 250 52 290 54C320 55 340 52 360 50V64Z', fill: '#7A3428', op: 0.55 },
    { d: 'M220 64C260 58 300 58 330 60C345 61 352 60 360 59V64Z', fill: '#4A1E22', op: 0.8 },
    ...dots(14, [180, 6, 170, 50], 7, '#FFE6A8', 0.6, 0.1),
    // leaves drifting off to the left behind the branch, fading before the name
    ...emitter({
      n: 8,
      box: [226, 4, 100, 24],
      dx: -100,
      dy: 44,
      p: 9,
      seed: 6,
      sprite: fallingLeaf,
      extra: (i) => [{ k: 'spin', p: 4 + rnd(i) * 3, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'flip', p: 2.4 + rnd(i + 3) * 2, o: [0, 0] }],
    }).map((n, i): Node => ({ ...n, a: [...(n.a ?? []), { k: 'hover', a: 4, p: 2.8, ph: rnd(i + 7) }] })),
    // the branch, gently swaying, with the fox asleep on it; leaves in a few full clusters
    {
      a: [{ k: 'sway', a: 1.2, p: 6.8, o: [372, 8] }],
      g: [
        ...A_BRANCH.flatMap(([d, w]) => twig(d, w)),
        mapleLeaf(258, 14, 3.6, -25, 0, 0.5),
        mapleLeaf(250, 17.5, 5.6, -75, 2, 0.1),
        mapleLeaf(238, 46, 3.6, 195, 2, 0.35),
        mapleLeaf(224, 36, 3.2, 285, 1, 0.65),
        mapleLeaf(228, 45, 5.2, 225, 0, 0.3),
        mapleLeaf(339, 49, 4.2, 215, 0, 0.45),
        mapleLeaf(319, 44, 5.2, 140, 2, 0.4),
        mapleLeaf(329, 48, 7.6, 185, 1, 0.2),
        mapleLeaf(352, 31, 6.4, 165, 2, 0.6),
        mapleLeaf(351, 12, 5, 15, 2, 0.9),
        mapleLeaf(338, 9, 7, -25, 1, 0.8),
        fox,
      ],
    },
    glint(288, 8, 1.8, 0.2, '#FFF3C0', 3),
    glint(236, 24, 1.4, 0.7, '#FFF3C0', 2.6),
  ],
};

// ================================================================ arcade night
const CAB = [
  '..KKKKKKKKKKKKKKKK..',
  '.KMMMMMMMMMMMMMMMMK.',
  '.KMmmmmmmmmmmmmmmMK.',
  '.KMMMMMMMMMMMMMMMMK.',
  '.KKKKKKKKKKKKKKKKKK.',
  '.KLPPPPPPPPPPPPPPpK.',
  '.KLKKKKKKKKKKKKKKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKKKKKKKKKKKKKKpK.',
  '.KLPPPPPPPPPPPPPPpK.',
  'KKKKKKKKKKKKKKKKKKKK',
  'KCCCCCCCCCCCCCCCCCCK',
  'KccccccccccccccccccK',
  'KKKKKKKKKKKKKKKKKKKK',
  '.KLPPPPPPPPPPPPPPpK.',
  '.KLPPKKKKPPKKKKPPpK.',
  '.KLPPKOOKPPKOOKPPpK.',
  '.KLPPKKKKPPKKKKPPpK.',
  '.KLZZZZZZZZZZZZZZpK.',
  '.KLPPPPPPPPPPPPPPpK.',
  '.KKKKKKKKKKKKKKKKKK.',
];
const PX = 2.1;
const CX = 296;
const CY = 3;
const cell = (c: number, r: number): [number, number] => [CX + c * PX, CY + r * PX];
// 3x5 pixel font
const FONT: Record<string, string[]> = {
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  ' ': ['.', '.', '.', '.', '.'],
};
const text = (s: string) => Array.from({ length: 5 }, (_, j) => s.split('').map((ch) => FONT[ch][j]).join('.'));
const plusStar = (x: number, y: number, p: number, ph: number, col: string, big = false): Node => ({
  a: [{ k: 'twinkle', p, ph, min: 0.1 }],
  g: [
    { d: pixels(big ? ['.#.', '###', '.#.'] : ['#'], x, y, 1.2), fill: col },
    ...(big ? [{ d: pixels(['#'], x + 1.2, y + 1.2, 1.2), fill: '#FFFFFF' } as Node] : []),
  ],
});
const [scrX, scrY] = cell(4, 7);
const SCR_W = 12 * PX;
const SCR_H = 8 * PX;
const cabinet: Node = {
  g: [
    // floor shadow + neon reflection
    { e: [CX + 10 * PX, 61.6, 26, 2.2], fill: '#05020C', op: 0.7 },
    // CRT light spilling out
    { c: [scrX + SCR_W / 2, scrY + SCR_H / 2, 40], fill: rad(scrX + SCR_W / 2, scrY + SCR_H / 2, 40, [0, '#3FE8FF55'], [0.5, '#3F8CFF22'], [1, '#3F8CFF00']), a: [{ k: 'twinkle', p: 0.9, min: 0.75 }] },
    { c: [CX + 10 * PX, CY + 4, 28], fill: rad(CX + 10 * PX, CY + 4, 28, [0, '#FF3FA455'], [1, '#FF3FA400']) },
    // neon rim lights around the cabinet silhouette (cyan left, magenta right)
    { r: [CX - 0.8, CY + 0.6, 20 * PX + 1.6, 27 * PX, 1], stroke: '#FF4FB8', sw: 1.2, op: 0.5, glow: 3 },
    ...pix(CAB, CX, CY, PX, {
      K: '#120A24',
      M: '#FF3FA4',
      m: '#FFD0EA',
      P: '#5B2A9E',
      p: '#38186A',
      L: '#9A6BFF',
      S: '#0A1838',
      C: '#7A44C8',
      c: '#4A2290',
      O: '#FFD23F',
      Z: '#2FD0F0',
    }),
    // marquee star logo
    { d: pixels(['..#..', '.###.', '#####', '.###.', '.#.#.'], ...cell(7.5, 0.95), 0.84), fill: '#FFE14A', a: [{ k: 'blink', p: 1.4, duty: 0.7 }] },
    // cabinet edge highlights (cyan rim on the left edge)
    { d: `M${CX + PX} ${CY + 5 * PX}V${CY + 17 * PX}M${CX + PX} ${CY + 21 * PX}V${CY + 27 * PX}`, stroke: '#5FF0FF', sw: 0.9, op: 0.9 },
    { d: `M${CX + 19 * PX} ${CY + 5 * PX}V${CY + 17 * PX}M${CX + 19 * PX} ${CY + 21 * PX}V${CY + 27 * PX}`, stroke: '#FF5FC8', sw: 0.9, op: 0.9 },
    // screen: the game
    {
      clip: `M${scrX} ${scrY}h${SCR_W}v${SCR_H}h${-SCR_W}Z`,
      g: [
        { r: [scrX, scrY, SCR_W, SCR_H], fill: rad(scrX + SCR_W / 2, scrY + SCR_H / 2, SCR_W * 0.7, [0, '#163A7A'], [1, '#071028']) },
        // invader
        { a: [{ k: 'hover', a: 3, p: 2.4 }], g: [{ d: pixels(['..#...#..', '...###...', '..##.##..', '.#######.', '.#.#.#.#.', '...#.#...'], scrX + 6.6, scrY + 1.8, 1.05), fill: '#FF5FC8' }] },
        // ship
        { a: [{ k: 'hover', a: 4, p: 3.1, ph: 0.3 }], g: [{ d: pixels(['..#..', '.###.', '#####'], scrX + 10, scrY + 13.2, 1.05), fill: '#5FF0FF' }] },
        { d: pixels(['#', '#'], scrX + 12.1, scrY + 9.4, 0.9), fill: '#FFF36A', a: [{ k: 'blink', p: 0.6, duty: 0.5 }] },
        // scanlines + glare
        { d: Array.from({ length: 9 }, (_, i) => `M${scrX} ${f2(scrY + 0.9 + i * 1.9)}h${SCR_W}`).join(''), stroke: '#000010', sw: 0.6, op: 0.45 },
        { d: `M${scrX} ${scrY + 7}L${scrX + 8} ${scrY}H${scrX + 12}L${scrX} ${scrY + 11}Z`, fill: '#FFFFFF', op: 0.14 },
        { r: [scrX, scrY, SCR_W, SCR_H], stroke: '#5FF0FF', sw: 0.8, op: 0.7, a: [{ k: 'twinkle', p: 0.5, min: 0.6 }] },
      ],
    },
    // joystick and buttons on the control panel
    { d: `M${cell(5, 18)[0]} ${cell(5, 18)[1]}V${cell(5, 15.6)[1]}`, stroke: '#120A24', sw: 1.6, a: [{ k: 'sway', a: 14, p: 1.3, o: cell(5, 18) }] },
    { c: [cell(5, 15.4)[0], cell(5, 15.4)[1], 1.9], fill: rad(...cell(4.7, 15), 2.4, [0, '#FFB0B0'], [0.5, '#FF3F4A'], [1, '#A8102A']), stroke: '#120A24', sw: 0.9, a: [{ k: 'sway', a: 14, p: 1.3, o: cell(5, 18) }] },
    ...([
      [11, '#5FF0FF'],
      [13.4, '#FFE14A'],
      [15.8, '#FF5FC8'],
    ] as [number, string][]).map(([c, col], i): Node => ({
      c: [cell(c, 18.3)[0], cell(c, 18.3)[1], 1.25],
      fill: col,
      stroke: '#120A24',
      sw: 0.7,
      a: [{ k: 'twinkle', p: 1.1, ph: i * 0.33, min: 0.55 }],
    })),
    // coin slots glow
    { c: [cell(7, 23.5)[0], cell(7, 23.5)[1], 4], fill: rad(...cell(7, 23.5), 4, [0, '#FFD23F66'], [1, '#FFD23F00']), a: [{ k: 'twinkle', p: 1.6, min: 0.4 }] },
    { c: [cell(13, 23.5)[0], cell(13, 23.5)[1], 4], fill: rad(...cell(13, 23.5), 4, [0, '#FFD23F66'], [1, '#FFD23F00']), a: [{ k: 'twinkle', p: 1.6, ph: 0.5, min: 0.4 }] },
  ],
};
const coin: Node = {
  tf: [{ t: [279, 40] }],
  a: [{ k: 'bob', a: 2.4, p: 2 }],
  g: [
    { c: [0, 0, 9], fill: rad(0, 0, 9, [0, '#FFE14A66'], [1, '#FFE14A00']) },
    {
      a: [{ k: 'flip', p: 1.6, o: [0, 0] }],
      g: [
        { d: pixels(['.####.', '######', '######', '######', '######', '.####.'], -4.5, -4.5, 1.5), fill: '#120A24' },
        { d: pixels(['.##.', '####', '####', '.##.'], -3, -3, 1.5), fill: '#FFD23F' },
        { d: pixels(['#.', '.#'], -3, -1.5, 1.5), fill: '#FFF6B0' },
        { d: pixels(['#', '#'], 1.5, -0.0, 1.5), fill: '#C88A10' },
      ],
    },
    { d: sparkle(5.5, -5, 2), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.6, min: 0 }] },
  ],
};
const arcade: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#0A0716'], [0.45, '#130B2A'], [0.75, '#26104A'], [1, '#3A1260']),
  nodes: [
    { c: [318, 34, 100], fill: rad(318, 34, 100, [0, '#7A2AD055'], [0.5, '#4A1AA022'], [1, '#4A1AA000']) },
    // floor with a magenta neon line and soft reflection
    { r: [150, 58.6, 210, 5.4], fill: lin(150, 0, 360, 0, [0, '#1A0B3000'], [0.5, '#1A0B3080'], [1, '#1A0B30']) },
    { d: 'M170 58.6H360', stroke: lin(170, 0, 360, 0, [0, '#FF3FA400'], [0.6, '#FF3FA4AA'], [1, '#FF3FA4']), sw: 0.9, glow: 2 },
    { r: [294, 59, 46, 5], fill: lin(0, 59, 0, 64, [0, '#3FE8FF40'], [1, '#3FE8FF00']) },
    // pixel stars
    ...([
      [196, 8, 2.2, 0.1, '#FFFFFF', false], [214, 20, 1.6, 0.4, '#5FF0FF', true], [252, 6, 2.6, 0.7, '#FFFFFF', false], [268, 30, 1.9, 0.2, '#FF8AD8', true],
      [238, 44, 2.4, 0.55, '#FFFFFF', false], [352, 6, 1.8, 0.35, '#FFE14A', true], [348, 30, 2.8, 0.85, '#FFFFFF', false], [286, 14, 2.1, 0.6, '#FFFFFF', false],
      [180, 34, 2.7, 0.3, '#9A8AFF', false], [226, 32, 2.3, 0.9, '#FFFFFF', false], [352, 46, 2, 0.15, '#5FF0FF', true],
    ] as [number, number, number, number, string, boolean][]).map(([x, y, p, ph, col, big]) => plusStar(x, y, p, ph, col, big)),
    // HI-SCORE blinking above, with a neon glow
    {
      tf: [{ t: [230, 9] }],
      g: [
        { d: pixels(text('HI 98890'), 0, 0, 1.25), fill: '#FF3FA4', op: 0.5, glow: 3, tf: [{ t: [0.6, 0.6] }] },
        { d: pixels(text('HI 98890'), 0, 0, 1.25), fill: '#FFE14A', a: [{ k: 'blink', p: 1.2, duty: 0.72 }] },
        { d: 'M0 8.6H39', stroke: '#5FF0FF', sw: 0.6, op: 0.6 },
      ],
    },
    coin,
    cabinet,
    // faint scanlines over the whole right side
    { d: Array.from({ length: 22 }, (_, i) => `M200 ${f2(1.5 + i * 2.9)}H360`).join(''), stroke: lin(200, 0, 360, 0, [0, '#00000000'], [1, '#00000033']), sw: 0.7 },
  ],
};

// ================================================================ ocean sunset
// Irregular crest: two sines beating against each other, so it never reads as a stock wave template.
const crest = (x0: number, x1: number, y: number, amp: number, len: number, phase = 0) => {
  let d = '';
  for (let x = x0; x <= x1 + 0.01; x += len / 10) {
    const k = ((x + phase) / len) * Math.PI * 2;
    d += `${d ? 'L' : 'M'}${f2(x)} ${f2(y + Math.sin(k) * amp + Math.sin(k * 2.3 + 1.1) * amp * 0.45)}`;
  }
  return d;
};
const waveBand = (y: number, amp: number, len: number, phase: number, fill: string, lip: string, p: number, ph: number): Node => {
  const top = crest(-30, 390, y, amp, len, phase);
  return {
    a: [{ k: 'hover', a: len / 4, p, ph }],
    g: [
      { d: `${top}L390 66L-30 66Z`, fill },
      // crest catches the sun: brightest under it, fading away
      { d: top, stroke: rad(306, y, 110, [0, '#FFE6B0'], [0.35, lip], [1, `${lip}00`]), sw: 1.1, cap: 'round' },
      { d: top, stroke: '#140A26', sw: 0.8, tf: [{ t: [0, 1.4] }], op: 0.35 },
    ],
  };
};
const gull = (x: number, y: number, s: number, ph: number): Node => ({
  a: [{ k: 'hover', a: 3, p: 6, ph }, { k: 'bob', a: 1.2, p: 2.2, ph }],
  g: [
    {
      tf: [{ t: [x, y] }, { s: [s, s] }],
      a: [{ k: 'flap', a: 0.3, p: 0.9, o: [0, 0], ph }],
      g: [
        { d: 'M-7 -0.6C-5 -3.6 -2 -3.2 0 0.2C2 -3.2 5 -3.6 7 -0.6C4.4 -1.6 2 -0.4 0 1.8C-2 -0.4 -4.4 -1.6 -7 -0.6Z', fill: '#FFF4E6', stroke: OUT, sw: 0.9 },
        { d: 'M3 -2.2C4.6 -2.4 6 -1.6 7 -0.6', stroke: '#3A2A4A', sw: 0.8, cap: 'round' },
        { d: 'M-3 -2.2C-4.6 -2.4 -6 -1.6 -7 -0.6', stroke: '#3A2A4A', sw: 0.8, cap: 'round' },
      ],
    },
  ],
});
const HULL = 'M-13 0H13.5L9.5 5.2C5 6.2 -5 6.2 -9.6 5.2Z';
const MAIN = 'M1.2 -23L1.2 -2.2L13.4 -2.2C11 -8 6.5 -16 1.2 -23Z';
const JIB = 'M-1.2 -19.5L-1.2 -2.2L-10.6 -2.2C-8 -7.5 -4.6 -14 -1.2 -19.5Z';
const boat: Node = {
  tf: [{ t: [281, 44.6] }, { s: [1.3, 1.3] }],
  a: [{ k: 'bob', a: 0.9, p: 3.4 }, { k: 'sway', a: 2.4, p: 3.4, o: [0, 4], ph: 0.25 }],
  g: [
    // lantern reflection rippling on the water
    { d: 'M-12 7.5h3M-11 9.5h2.4M-12.4 11.5h2', stroke: '#FFD27A', sw: 0.8, cap: 'round', a: [{ k: 'twinkle', p: 1.4, min: 0.3 }] },
    { d: 'M-2 -22V0.5', stroke: OUT, sw: 1.6, cap: 'round' },
    { d: 'M0 -23.6V0.5', stroke: '#2A1636', sw: 1.4, cap: 'round' },
    // sails: backlit by the sun, warm translucent glow with a hot rim on the sun side
    { d: MAIN, stroke: OUT, sw: 1.6 },
    { clip: MAIN, g: [
      { d: MAIN, fill: lin(1, -20, 13, -2, [0, '#6A3A6E'], [0.6, '#B8566A'], [1, '#FF9A5A']) },
      { d: MAIN, stroke: '#FFD6A0', sw: 1.6, tf: [{ t: [-1.1, 0.4] }] },
      { d: 'M1.2 -8H13M1.2 -14H9', stroke: '#2A1636', sw: 0.5, op: 0.5 },
    ] },
    { d: JIB, stroke: OUT, sw: 1.4 },
    { clip: JIB, g: [
      { d: JIB, fill: lin(-1, -18, -10, -2, [0, '#5A3060'], [1, '#8A3A5E']) },
      { d: JIB, stroke: '#FFB880', sw: 1.1, tf: [{ t: [-0.8, 0.3] }], op: 0.8 },
    ] },
    // hull
    { d: HULL, stroke: OUT, sw: 1.8 },
    { clip: HULL, g: [
      { d: HULL, fill: lin(0, 0, 0, 6, [0, '#3A2040'], [1, '#1C0E26']) },
      { d: 'M-13 0.8H13.5', stroke: '#FFB06A', sw: 1.2 },
      { d: HULL, stroke: '#FF8A5A', sw: 1, tf: [{ t: [-0.9, 0] }], op: 0.8 },
    ] },
    { c: [-4, 2.6, 0.7], fill: '#FFD27A' },
    { c: [-1, 2.6, 0.7], fill: '#FFD27A' },
    // lantern on a little stern pole
    { d: 'M-11 0V-6.4H-9', stroke: OUT, sw: 0.9, cap: 'round' },
    {
      a: [{ k: 'sway', a: 8, p: 2, o: [-9.5, -6.4] }],
      g: [
        { c: [-9.6, -3.6, 6], fill: rad(-9.6, -3.6, 6, [0, '#FFD27A88'], [1, '#FFD27A00']), a: [{ k: 'twinkle', p: 1.4, min: 0.6 }] },
        { d: 'M-9.6 -6.4V-5.6', stroke: OUT, sw: 0.6 },
        { r: [-11.2, -5.6, 3.2, 4, 1], fill: rad(-10, -4.2, 3, [0, '#FFFBE0'], [0.6, '#FFC24A'], [1, '#E0702A']), stroke: OUT, sw: 0.7, glow: 3 },
      ],
    },
  ],
};
const ocean: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 0, 40, [0, '#2A1450'], [0.45, '#7A2A6A'], [0.75, '#E0565A'], [1, '#FFA25A']),
  nodes: [
    // sun glow
    { c: [306, 37, 110], fill: rad(306, 37, 110, [0, '#FFD27AB0'], [0.3, '#FF8A5A55'], [1, '#FF5A6A00']) },
    // streaky clouds lit from below
    {
      a: [{ k: 'hover', a: 3, p: 12 }],
      g: [
        // scalloped cloud bank: dusky tops, hot-pink undersides, a bright lit rim
        { d: 'M234 17C234 14.4 237 13.2 240 14C241.6 11 246 10 249 12C251 8.6 257 8 260.4 10.8C263 8.4 269 8.6 271.4 11.6C274.6 10.2 279 11 280.6 13.6C285 12.6 289.6 14 290.6 17Z', fill: lin(0, 8, 0, 17, [0, '#5A2A66'], [0.6, '#A8406E'], [1, '#FF8A7A']) },
        { d: 'M236 17H290', stroke: '#FFD0A0', sw: 0.9, cap: 'round' },
        { d: 'M249 12.4C252 11.6 255 12 257 13.4M261 11.4C264 10.6 267 11 269 12.6', stroke: '#E07A8A', sw: 0.6, op: 0.8 },
        { d: 'M322 23C322 21 324.6 19.8 327 20.6C329 18 333.6 17.6 336 19.8C338.6 18.4 343 18.8 344.6 21.2C347.6 20.4 351 21.4 351.6 23Z', fill: lin(0, 18, 0, 23, [0, '#6A2A66'], [1, '#FF9A7A']) },
        { d: 'M323.6 23H350.4', stroke: '#FFD6A8', sw: 0.8, cap: 'round' },
        { d: 'M206 25.6C210 23.6 216 23.4 220 24.8C223 23.6 228 24 230 25.6Z', fill: '#B4507A', op: 0.7 },
      ],
    },
    ...dots(10, [170, 2, 190, 10], 9, '#FFE6F0', 0.5, 0.1),
    // sun, sinking into the horizon
    { c: [306, 37, 16], fill: '#FFE6A0', glow: 14, op: 0.5 },
    { clip: 'M250 0H360V38H250Z', g: [
      { c: [306, 37, 14], fill: lin(0, 23, 0, 38, [0, '#FFF6C8'], [0.5, '#FFD06A'], [1, '#FF8A3A']) },
      { d: 'M292 32H320M294 35H318', stroke: '#FF9A4A', sw: 0.9, op: 0.6 },
    ] },
    // the sea
    { r: [0, 37.6, 360, 27], fill: lin(0, 37.6, 0, 64, [0, '#6A2A6A'], [1, '#1E0E36']) },
    { d: 'M130 37.6H360', stroke: lin(130, 0, 360, 0, [0, '#FFC49A00'], [0.6, '#FFC49A88'], [1, '#FFC49A55']), sw: 0.8 },
    { e: [306, 40, 30, 3], fill: rad(306, 40, 30, [0, '#FFC27A99'], [1, '#FFC27A00']) },
    waveBand(44, 0.8, 18, 0, '#4A2060', '#E07A7A', 7, 0),
    // sun glitter path
    ...Array.from({ length: 16 }, (_, i): Node => {
      const y = 39.5 + i * 1.5;
      const w = 2 + rnd(i * 2.3) * 4 + i * 0.35;
      const x = 306 + (rnd(i * 5.1) - 0.5) * (6 + i * 1.6);
      return { d: `M${f2(x - w / 2)} ${f2(y)}h${f2(w)}`, stroke: i % 3 ? '#FFE6A0' : '#FFFFFF', sw: 0.8, cap: 'round', a: [{ k: 'twinkle', p: 0.9 + rnd(i) * 0.9, ph: rnd(i + 4), min: 0.1 }] };
    }),
    boat,
    waveBand(51, 1.1, 26, 7, '#341650', '#FF8A6A', 8, 0.3),
    ...Array.from({ length: 8 }, (_, i): Node => {
      const y = 53 + i * 1.4;
      const w = 4 + rnd(i * 3.3) * 5;
      const x = 306 + (rnd(i * 7.7) - 0.5) * (22 + i * 3);
      return { d: `M${f2(x - w / 2)} ${f2(y)}h${f2(w)}`, stroke: '#FFD27A', sw: 0.8, cap: 'round', a: [{ k: 'twinkle', p: 1.2 + rnd(i) * 0.9, ph: rnd(i + 2), min: 0.1 }] };
    }),
    waveBand(58, 1.4, 34, 15, '#1E0C36', '#C85A9A', 9, 0.6),
    // seagulls catching the last light
    gull(328, 10, 1.05, 0),
    gull(345, 17, 0.75, 0.4),
    gull(252, 26, 0.55, 0.7),
    glint(342, 32, 1.6, 0.3, '#FFF3C0', 3),
    // calm the left side for the name
    { r: [0, 0, 220, 64], fill: lin(0, 0, 220, 0, [0, '#140A26F0'], [0.55, '#140A26B0'], [1, '#140A2600']) },
  ],
};

export const HD_PLATES2: Record<string, Illo> = {
  galaxy_whale: galaxyWhale,
  autumn_leaves: autumn,
  arcade_night: arcade,
  ocean_sunset: ocean,
};
