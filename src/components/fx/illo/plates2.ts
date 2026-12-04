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
    ...dots(26, [160, 2, 200, 60], 11, '#FFFFFF', 0.6),
    ...dots(8, [200, 2, 160, 60], 23, '#BFF6FF', 0.5),
    glint(198, 10, 2, 0.1, '#FFE6F8', 3.2),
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
        { d: 'M240 22C226 14 210 30 192 27C182 25 174 19 160 22C172 28 184 35 200 35C218 36 230 28 242 30Z', fill: lin(242, 0, 160, 0, [0, '#FF7AD9CC'], [0.5, '#9A6BFF55'], [1, '#6A5CFF00']), glow: 4 },
        { d: 'M238 27C222 24 214 40 196 41C184 41 176 36 166 38C178 44 190 47 204 45C220 43 228 34 240 31Z', fill: lin(240, 0, 166, 0, [0, '#4FE8F0AA'], [0.55, '#3FA8FF44'], [1, '#3FA8FF00']), glow: 4 },
        { d: 'M240 25C226 22 214 32 200 31C190 30 182 27 172 28', stroke: lin(240, 0, 172, 0, [0, '#FFFFFFCC'], [1, '#FFFFFF00']), sw: 0.9, cap: 'round' },
        { e: [232, 26, 10, 6], fill: rad(232, 26, 10, [0, '#FFD6F4AA'], [1, '#FF7AD900']) },
      ],
    },
    ...emitter({
      n: 10,
      box: [186, 18, 50, 20],
      dx: -70,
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
// Maple leaves in three cuts (classic, deep-cut, broad) so the clusters never read as one repeated stamp.
const MAPLE_CUTS = [
  { L: [1, 0.86, 0.56], d: 0.34 },
  { L: [1, 0.98, 0.76], d: 0.18 },
  { L: [0.86, 0.78, 0.44], d: 0.5 },
];
const P = (a: number, r: number): [number, number] => [Math.sin((a * Math.PI) / 180) * r, -Math.cos((a * Math.PI) / 180) * r];
const mapleShape = (cut: number): [number, number][] => {
  const { L, d } = MAPLE_CUTS[cut];
  const right: [number, number][] = [
    P(0, L[0]), P(9, 0.7 * L[0]), P(14, 0.76 * L[0]), P(26, d),
    P(40, 0.72 * L[1]), P(45, 0.8 * L[1]), P(52, L[1]), P(61, 0.72 * L[1]), P(78, d),
    P(96, 0.72 * L[2]), P(105, L[2]), P(115, 0.7 * L[2]), P(148, d * 0.8), P(174, 0.16),
  ];
  return [...right, ...right.slice(1).reverse().map(([x, y]): [number, number] => [-x, y])];
};
const SHAPES = [0, 1, 2].map(mapleShape);
const LEAF_PAL = [
  ['#FFE08A', '#F28A2A', '#A8341C'],
  ['#FFB27A', '#E5432A', '#7E1A28'],
  ['#FFF0A8', '#F5B83A', '#B0601A'],
];
const mapleLeaf = (x: number, y: number, s: number, rot: number, hue: number, cut: number, ph = 0, swing = true): Node => {
  const d = poly(SHAPES[cut % 3], x, y, s, rot);
  const L = MAPLE_CUTS[cut % 3].L;
  const [hi, mid, sh] = LEAF_PAL[hue % 3];
  const line = (pts: [number, number][]) => poly(pts, x, y, s, rot, false);
  const veins = [P(0, 0.84 * L[0]), P(52, 0.84 * L[1]), P(-52, 0.84 * L[1]), P(105, 0.84 * L[2]), P(-105, 0.84 * L[2])]
    .map((tip) => line([[0, 0.1], tip]))
    .join('');
  return {
    a: swing ? [{ k: 'sway', a: 6, p: 3.4, o: [x, y], ph }] : undefined,
    g: [
      { d: line([[0, 0.14], [0.06, 0.62]]), stroke: OUT, sw: Math.max(1, s * 0.16), cap: 'round' },
      { d: line([[0, 0.14], [0.06, 0.62]]), stroke: sh, sw: Math.max(0.4, s * 0.07), cap: 'round' },
      { d, stroke: OUT, sw: Math.max(0.8, s * 0.16) },
      {
        clip: d,
        g: [
          { d, fill: lin(x - s * 0.6, y - s, x + s * 0.5, y + s * 0.4, [0, hi], [0.5, mid], [1, mid]) },
          // dark half (light from the upper left)
          { d: poly([[0, -1.3], [1.3, -1.3], [1.3, 1], [0, 1]], x, y, s, rot), fill: sh, op: 0.55 },
          { d: veins, stroke: sh, sw: Math.max(0.3, s * 0.06), op: 0.9 },
          { d: line([[-0.22, -0.46], [-0.12, -0.76]]), stroke: '#FFFFFF', sw: Math.max(0.35, s * 0.08), cap: 'round', op: 0.85 },
        ],
      },
    ],
  };
};
// Out-of-focus foreground leaf: no outline, soft doubled edge.
const softLeaf = (x: number, y: number, s: number, rot: number): Node => ({
  a: [{ k: 'sway', a: 14, p: 5, o: [x, y] }, { k: 'bob', a: 2, p: 4.2 }],
  g: [
    { d: poly(SHAPES[0], x, y, s * 1.12, rot), fill: '#F0742A', op: 0.22, glow: 4 },
    { d: poly(SHAPES[0], x, y, s, rot), fill: lin(x - s, y - s, x + s, y + s, [0, '#FFB060'], [1, '#C8401E']), op: 0.6, glow: 3 },
  ],
});
const twig = (d: string, w: number): Node[] => [
  { d, stroke: OUT, sw: w + 2.2, cap: 'round' },
  { d, stroke: lin(360, 0, 230, 40, [0, '#6A3A26'], [1, '#43251A']), sw: w, cap: 'round' },
  // shaded underside, lit top edge
  { d, stroke: '#24110C', sw: Math.max(0.6, w * 0.38), cap: 'round', tf: [{ t: [0, w * 0.3] }], op: 0.75 },
  { d, stroke: '#FFC46A', sw: Math.max(0.5, w * 0.22), cap: 'round', tf: [{ t: [0.2, -w * 0.3] }], op: 0.9 },
];
const A_BRANCH: [string, number][] = [
  ['M374 15C356 22 340 29 322 35', 9],
  ['M322 35C308 39 296 40 282 40', 7],
  ['M282 40C268 40 256 42 244 47', 4.6],
  ['M244 47C238 50 233 51 227 51', 2.4],
  ['M338 29C341 22 346 15 353 10', 3.4],
  ['M353 10C354.6 8.8 356 8 357.6 7.6', 1.8],
  ['M268 40C264 34 259 30 252 27', 2.2],
];
const BARK = 'M356 21.6l1.4 3.4M344 26l1.2 3.6M333 30.4l0.8 3.2M309 37.6l0.6 3M296 39l0.4 2.8M288 38.6l0.3 2.6M268 39.4l0.3 2.4M256 41.8l0.4 2.2';
// Curled sleeping fox, facing left, local coords. The big white-tipped tail wraps around the front; the chin rests on it.
const F_BODY = 'M-6 2C-8 -5 -2 -10 6 -10C14 -10 18 -5 17 1C16 5 10 6 4 6C-1 6 -5 5 -6 2Z';
const F_TAIL = 'M15 -4C22 -3 24.5 4 20.5 9C15.5 14 0 15 -12 13.2C-20 11.8 -24.5 8.4 -22.6 5.2C-20.6 2.6 -16.5 3.6 -13 5C-6 8 6 8 12 5C15 3.5 16 0 15 -4Z';
const F_HEAD = 'M-17 1C-18 -4 -14 -7.5 -9 -7.5C-4 -7.5 -1.5 -4 -2.5 0C-3.5 3 -7 4.5 -11 4.5C-14 4.5 -16.5 3.5 -17 1Z';
const F_SNOUT = 'M-16 -0.6C-19 -0.2 -22 1.4 -23.2 3.2C-21 4.6 -17.5 4.8 -14.6 4Z';
const F_EAR1 = 'M-14.5 -5.6L-16.8 -12.8L-10.6 -7.2Z';
const F_EAR2 = 'M-9.6 -7.4L-6.6 -13.6L-3.8 -6.2Z';
const RIM = '#FFE9A8';
const fur = (d: string, hi: string, mid: string, sh: string, extra: Node[] = []): Node[] => [
  { d, stroke: OUT, sw: 1.7 },
  {
    clip: d,
    g: [
      { d, fill: lin(-12, -12, 4, 12, [0, hi], [0.5, mid], [1, sh]) },
      ...extra,
      // warm backlight rim along the top edge
      { d, stroke: RIM, sw: 1.5, tf: [{ t: [0, 1.2] }], op: 0.95 },
    ],
  },
];
const ear = (d: string, tipClip: string): Node[] => [
  { d, fill: '#E8742A', stroke: OUT, sw: 1.2 },
  { clip: d, g: [{ d: tipClip, fill: '#2A1012' }, { d, stroke: RIM, sw: 0.9, tf: [{ t: [0.4, 0.8] }], op: 0.8 }] },
];
const fox: Node = {
  tf: [{ t: [300, 20] }, { s: [1.15, 1.15] }],
  g: [
    {
      a: [{ k: 'pulse', a: 0.022, p: 3.2, o: [4, 6] }],
      g: [
        ...fur(F_BODY, '#FFC27A', '#F2802C', '#B8461C', [{ d: 'M-8 2C0 6 10 6 18 0V10H-8Z', fill: '#8A2E14', op: 0.35 }]),
        { d: 'M3 -10L4.6 -12L5.8 -9.8M9 -9.6L11 -11.2L11.6 -8.8', fill: '#F2802C', stroke: OUT, sw: 0.7 },
        ...fur(F_TAIL, '#FFBE70', '#EE7A28', '#A8401A', [
          { d: 'M-24 8C-10 15 10 15 23 6V18H-24Z', fill: '#7A2812', op: 0.35 },
          { d: 'M-13.6 2C-15.6 6 -15.4 10 -12.6 15H-27V0Z', fill: lin(-24, 4, -14, 12, [0, '#FFFFFF'], [1, '#F0E0E8']) },
          { d: 'M-14.4 13.4C-18 12.6 -21 11 -22.4 8.6', stroke: '#C8B8D0', sw: 0.8, op: 0.8 },
        ]),
        { d: 'M-12 10.4C-2 12 10 11 18 5', stroke: '#A8401A', sw: 0.6, op: 0.7 },
        { d: 'M-13.6 6.4C-14.6 8.2 -14.6 10.4 -13.4 12.2', stroke: '#E89A5A', sw: 0.5, op: 0.7 },
      ],
    },
    {
      a: [{ k: 'bob', a: 0.25, p: 3.2, ph: 0.15 }],
      g: [
        ...ear(F_EAR1, 'M-20 -14H-8V-9L-15 -7.6Z'),
        ...fur(F_HEAD, '#FFC88A', '#F2842E', '#C04E1E', [{ e: [-12, 3.4, 5.2, 2.6], fill: '#FFF3E0' }]),
        ...ear(F_EAR2, 'M-12 -15H-2V-8.6L-8.4 -9.6Z'),
        { d: F_SNOUT, fill: lin(-22, 0, -16, 5, [0, '#FFFFFF'], [1, '#F2E2D8']), stroke: OUT, sw: 1.1 },
        { c: [-23, 3, 1.25], fill: '#1A0C10' },
        { c: [-23.4, 2.6, 0.35], fill: '#FFFFFF' },
        { d: 'M-14.4 -2.4Q-12.6 -0.6 -10.8 -2.4', stroke: '#1A0C10', sw: 1.1, cap: 'round' },
        { d: 'M-14.6 -2.6L-15.4 -3.2', stroke: '#1A0C10', sw: 0.6, cap: 'round' },
        { e: [-10.2, 0.8, 1.4, 0.7], fill: '#FF8A7A', op: 0.6 },
      ],
    },
    ...[0, 0.5].map((ph): Node => ({
      a: [{ k: 'drift', dx: -4, dy: -4, p: 3.6, ph }],
      g: [{ d: 'M-24 -9h2.2l-2.2 2.2h2.2', stroke: '#FFF3D6', sw: 0.7, cap: 'round' }],
    })),
  ],
};
const autumn: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#1C0D1A'], [0.42, '#341624'], [0.64, '#6A2A2A'], [0.84, '#B45230'], [1, '#D9783A']),
  nodes: [
    // golden-hour sun sitting just behind the fox: a backlight
    { c: [314, 20, 120], fill: rad(314, 20, 120, [0, '#FFD27AB0'], [0.3, '#FF9A4A50'], [1, '#FF6A2A00']) },
    {
      a: [{ k: 'twinkle', p: 6, min: 0.55 }],
      g: [
        { d: 'M314 20L206 0H226Z', fill: lin(314, 20, 210, 0, [0, '#FFE6A840'], [1, '#FFE6A800']) },
        { d: 'M314 20L206 40L206 52Z', fill: lin(314, 20, 206, 46, [0, '#FFE6A838'], [1, '#FFE6A800']) },
        { d: 'M314 20L240 64H262Z', fill: lin(314, 20, 250, 64, [0, '#FFE6A830'], [1, '#FFE6A800']) },
      ],
    },
    { c: [314, 20, 17], fill: '#FFF0C0', glow: 14, op: 0.5 },
    { c: [314, 20, 14], fill: rad(310, 16, 16, [0, '#FFFBE0'], [0.6, '#FFE08A'], [1, '#FFB04A']) },
    // hazy hills
    { d: 'M170 64C210 56 250 53 290 55C320 56 340 53 360 51V64Z', fill: '#7A3428', op: 0.55 },
    { d: 'M220 64C260 59 300 59 330 61C345 62 352 61 360 60V64Z', fill: '#4A1E22', op: 0.8 },
    ...dots(12, [190, 6, 160, 50], 7, '#FFE6A8', 0.6, 0.1),
    // far falling leaves: small, soft, no outline
    ...emitter({
      n: 4,
      box: [232, 2, 90, 20],
      dx: -70,
      dy: 36,
      p: 11,
      seed: 9,
      sprite: (i) => [{ d: poly(SHAPES[i % 3], 0, 0, 2.4, i * 70), fill: ['#E5732A', '#C8402A', '#E0A03A'][i % 3], op: 0.7 }],
      extra: (i) => [{ k: 'spin', p: 5 + i, o: [0, 0] }],
    }),
    // mid-depth falling leaves
    ...emitter({
      n: 3,
      box: [236, 4, 70, 18],
      dx: -80,
      dy: 40,
      p: 9,
      seed: 6,
      sprite: (i) => [mapleLeaf(0, 0, 3.8, i * 110, i, i + 1, 0, false)],
      extra: (i) => [{ k: 'spin', p: 4 + i, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'flip', p: 2.6 + i * 0.4, o: [0, 0] }],
    }),
    // the branch, gently swaying, with the fox asleep on it
    {
      a: [{ k: 'sway', a: 1.1, p: 6.8, o: [374, 15] }],
      g: [
        ...A_BRANCH.flatMap(([d, w]) => twig(d, w)),
        { d: BARK, stroke: '#24110C', sw: 0.8, cap: 'round', op: 0.8 },
        mapleLeaf(342, 13, 4.6, -40, 1, 2, 0.9),
        mapleLeaf(350, 8, 5.8, 20, 0, 0, 0.7),
        mapleLeaf(355, 17, 3.6, 75, 2, 1, 0.4),
        mapleLeaf(250, 24, 6, -70, 2, 0, 0.1),
        mapleLeaf(259, 21, 3.6, -15, 1, 1, 0.5),
        mapleLeaf(228, 47.5, 5.6, 235, 0, 1, 0.3),
        mapleLeaf(238, 55, 3.6, 190, 2, 0, 0.6),
        mapleLeaf(221, 43, 3.2, 290, 1, 2, 0.8),
        mapleLeaf(343, 41, 6.8, 172, 1, 0, 0.2),
        mapleLeaf(353, 36, 4.2, 135, 2, 2, 0.45),
        mapleLeaf(333, 46, 3.6, 205, 0, 1, 0.65),
        fox,
      ],
    },
    // one big out-of-focus leaf drifting past in the foreground
    softLeaf(274, 54, 7.5, 200),
    glint(288, 6, 1.8, 0.2, '#FFF3C0', 3),
    glint(236, 30, 1.4, 0.7, '#FFF3C0', 2.6),
  ],
};

// ================================================================ arcade night
// 3/4-view pixel cabinet: a receding side panel (with neon side art) on the left, the front face on the right.
const FRONT = [
  '.KKKKKKKKKKKKKKKKKK.',
  'KmmmmmmmmmmmmmmmmmmK',
  'KMMMMMMMMMMMMMMMMMMK',
  'KMMMMMMMMMMMMMMMMMMK',
  'KMMMMMMMMMMMMMMMMMMK',
  'KbbbbbbbbbbbbbbbbbbK',
  'KKKKKKKKKKKKKKKKKKKK',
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
  '.KLKSSSSSSSSSSSSKpK.',
  '.KLKKKKKKKKKKKKKKpK.',
  'KKKKKKKKKKKKKKKKKKKK',
  'KCCCCCCCCCCCCCCCCCCK',
  'KCCCCCCCCCCCCCCCCCCK',
  'KccccccccccccccccccK',
  'KKKKKKKKKKKKKKKKKKKK',
  '.KLPPKKKKPPKKKKPPpK.',
  '.KLPPKOOKPPKOOKPPpK.',
  '.KLPPKKKKPPKKKKPPpK.',
  '.KLZZZZZZZZZZZZZZpK.',
  '.KKKKKKKKKKKKKKKKKK.',
];
const SIDE_W = 7;
const CAB_ROWS = FRONT.map((row, r) => {
  let side = '';
  for (let c = 0; c < SIDE_W; c++) {
    const t = Math.floor((SIDE_W - 1 - c) / 2);
    const b = FRONT.length - 1 - t;
    if (r < t || r > b) side += '.';
    else if (r === t || r === b || c === 0) side += 'K';
    else if (c === SIDE_W - 1) side += 'R';
    else if (r === 11 + c || r === 12 + c) side += 'X';
    else if (r === 17 + c) side += 'Y';
    else side += 'D';
  }
  return side + (row[0] === '.' ? 'K' : row[0]) + row.slice(1);
});
const PX = 2.1;
const CX = 299;
const CY = 1.6;
const FX = CX + SIDE_W * PX;
const cell = (c: number, r: number): [number, number] => [FX + c * PX, CY + r * PX];
// 3-wide pixel font (N is 4 wide)
const FONT: Record<string, string[]> = {
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  S: ['###', '#..', '###', '..#', '###'],
  E: ['###', '#..', '##.', '#..', '###'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  C: ['###', '#..', '#..', '#..', '###'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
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
const [scrX, scrY] = cell(4, 9);
const SCR_W = 12 * PX;
const SCR_H = 9 * PX;
const SCX = scrX + SCR_W / 2;
const SCY = scrY + SCR_H / 2;
const INVADER = ['..#.....#..', '...#...#...', '..#######..', '.##o###o##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
const cabinet: Node = {
  g: [
    // CRT light spilling out + marquee glow
    { c: [SCX, SCY, 44], fill: rad(SCX, SCY, 44, [0, '#3FE8FF60'], [0.5, '#3F8CFF22'], [1, '#3F8CFF00']), a: [{ k: 'twinkle', p: 0.9, min: 0.75 }] },
    { c: [FX + 10 * PX, CY + 6, 30], fill: rad(FX + 10 * PX, CY + 6, 30, [0, '#FF3FA460'], [1, '#FF3FA400']) },
    ...pix(CAB_ROWS, CX, CY, PX, {
      K: '#120A24',
      M: '#FF3FA4',
      m: '#FFD0EA',
      b: '#B0207A',
      P: '#5B2A9E',
      p: '#38186A',
      L: '#9A6BFF',
      S: '#0A1838',
      C: '#B48CFF',
      c: '#4A2290',
      O: '#FFD23F',
      Z: '#2FD0F0',
      D: '#26104A',
      R: '#4A2A8A',
      X: '#FF3FA4',
      Y: '#2FD0F0',
    }),
    // marquee logo: a chunky star with a white core
    { a: [{ k: 'blink', p: 1.4, duty: 0.75 }], g: [
      { d: pixels(['...#...', '..###..', '#######', '.#####.', '.##.##.'], ...cell(6.5, 1.6), 1.05), fill: '#FFE14A' },
      { d: pixels(['#'], ...cell(9.5, 3.1), 1.05), fill: '#FFFFFF' },
    ] },
    // neon edge rims: cyan on the side corner, magenta on the right
    { d: `M${FX - 0.4} ${CY + 7 * PX}V${CY + 19 * PX}M${FX - 0.4} ${CY + 24 * PX}V${CY + 28 * PX}`, stroke: '#5FF0FF', sw: 0.9, op: 0.9 },
    { d: `M${FX + 18.5 * PX} ${CY + 7 * PX}V${CY + 19 * PX}M${FX + 18.5 * PX} ${CY + 24 * PX}V${CY + 28 * PX}`, stroke: '#FF5FC8', sw: 0.9, op: 0.9, glow: 2 },
    // lit control panel top
    { r: [FX, CY + 20 * PX, 20 * PX, 2 * PX], fill: lin(0, CY + 20 * PX, 0, CY + 22 * PX, [0, '#FFFFFF55'], [1, '#FFFFFF00']) },
    // screen
    {
      clip: `M${scrX} ${scrY}h${SCR_W}v${SCR_H}h${-SCR_W}Z`,
      g: [
        { r: [scrX, scrY, SCR_W, SCR_H], fill: rad(SCX, SCY, SCR_W * 0.7, [0, '#1E4A8A'], [1, '#071028']) },
        { c: [SCX, SCY - 1, 11], fill: rad(SCX, SCY - 1, 11, [0, '#9FF8FF70'], [1, '#9FF8FF00']), a: [{ k: 'twinkle', p: 0.7, min: 0.6 }] },
        {
          a: [{ k: 'hover', a: 2.5, p: 2.4 }],
          g: [
            { d: pixels(INVADER, SCX - 5.5 * 1.6, scrY + 2, 1.6), fill: '#7CFF6A', glow: 2 },
            { d: pixels(INVADER, SCX - 5.5 * 1.6, scrY + 2, 1.6, 'o'), fill: '#FF3FA4' },
          ],
        },
        { d: pixels(['.#.', '###'], SCX - 2.4, scrY + SCR_H - 3.6, 1.6), fill: '#FFE14A', a: [{ k: 'hover', a: 4, p: 3.1, ph: 0.3 }] },
        { d: Array.from({ length: 10 }, (_, i) => `M${scrX} ${f2(scrY + 0.9 + i * 1.9)}h${SCR_W}`).join(''), stroke: '#000010', sw: 0.6, op: 0.4 },
        { d: `M${scrX} ${scrY + 7}L${scrX + 8} ${scrY}H${scrX + 12}L${scrX} ${scrY + 11}Z`, fill: '#FFFFFF', op: 0.14 },
        { r: [scrX, scrY, SCR_W, SCR_H], stroke: '#9FF8FF', sw: 0.9, op: 0.8, a: [{ k: 'twinkle', p: 0.5, min: 0.6 }] },
      ],
    },
    // joystick and buttons
    { d: `M${cell(4, 20.4)[0]} ${cell(4, 20.4)[1]}V${cell(4, 18.3)[1]}`, stroke: '#120A24', sw: 1.6, a: [{ k: 'sway', a: 14, p: 1.3, o: cell(4, 20.4) }] },
    { c: [cell(4, 18)[0], cell(4, 18)[1], 2], fill: rad(...cell(3.7, 17.6), 2.6, [0, '#FFB0B0'], [0.5, '#FF3F4A'], [1, '#A8102A']), stroke: '#120A24', sw: 0.9, a: [{ k: 'sway', a: 14, p: 1.3, o: cell(4, 20.4) }] },
    ...([
      [10.5, '#5FF0FF'],
      [13.2, '#FFE14A'],
      [15.9, '#FF5FC8'],
    ] as [number, string][]).map(([c, col], i): Node => ({
      c: [cell(c, 21)[0], cell(c, 21)[1], 1.3],
      fill: col,
      stroke: '#120A24',
      sw: 0.7,
      a: [{ k: 'twinkle', p: 1.1, ph: i * 0.33, min: 0.55 }],
    })),
    // coin slots glow
    { c: [cell(7, 25.5)[0], cell(7, 25.5)[1], 4], fill: rad(...cell(7, 25.5), 4, [0, '#FFD23F77'], [1, '#FFD23F00']), a: [{ k: 'twinkle', p: 1.6, min: 0.4 }] },
    { c: [cell(13, 25.5)[0], cell(13, 25.5)[1], 4], fill: rad(...cell(13, 25.5), 4, [0, '#FFD23F77'], [1, '#FFD23F00']), a: [{ k: 'twinkle', p: 1.6, ph: 0.5, min: 0.4 }] },
  ],
};
const COIN: [number, number] = [276, 36];
const coin: Node = {
  g: [
    // sparkle trail arcing toward the coin slot
    ...Array.from({ length: 6 }, (_, i): Node => {
      const t = (i + 1) / 7;
      const [sx, sy] = cell(7, 25.5);
      const x = COIN[0] + (sx - COIN[0]) * t;
      const y = COIN[1] + (sy - COIN[1]) * t - Math.sin(t * Math.PI) * 8;
      return { d: pixels(i % 2 ? ['#'] : ['.#.', '###', '.#.'], x - 1, y - 1, i % 2 ? 1 : 0.8), fill: i % 2 ? '#FFE14A' : '#FFFFFF', a: [{ k: 'twinkle', p: 1.4, ph: 1 - t, min: 0.05 }] };
    }),
    {
      tf: [{ t: COIN }],
      a: [{ k: 'bob', a: 2, p: 2 }],
      g: [
        { c: [0, 0, 10], fill: rad(0, 0, 10, [0, '#FFE14A70'], [1, '#FFE14A00']) },
        {
          a: [{ k: 'flip', p: 1.6, o: [0, 0] }],
          g: [
            { d: pixels(['.####.', '######', '######', '######', '######', '.####.'], -4.5, -4.5, 1.5), fill: '#120A24' },
            { d: pixels(['.##.', '####', '####', '.##.'], -3, -3, 1.5), fill: '#FFC21F' },
            { d: pixels(['.#', '.#'], -3, -1.5, 1.5), fill: '#C88A10' },
            { d: pixels(['#.', '#.'], -1.5, -1.5, 1.5), fill: '#FFF0A0' },
            { d: pixels(['#'], -1.5, -3, 1.5), fill: '#FFFFFF' },
          ],
        },
      ],
    },
  ],
};
const arcade: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#0A0716'], [0.45, '#130B2A'], [0.72, '#26104A'], [1, '#3A1260']),
  nodes: [
    { c: [318, 34, 100], fill: rad(318, 34, 100, [0, '#7A2AD055'], [0.5, '#4A1AA022'], [1, '#4A1AA000']) },
    // pixel stars
    ...([
      [200, 8, 2.2, 0.1, '#FFFFFF', false], [214, 22, 1.6, 0.4, '#5FF0FF', true], [252, 4, 2.6, 0.7, '#FFFFFF', false], [262, 22, 1.9, 0.2, '#FF8AD8', true],
      [236, 32, 2.4, 0.55, '#FFFFFF', false], [290, 6, 1.8, 0.35, '#FFE14A', true], [286, 24, 2.8, 0.85, '#FFFFFF', false], [186, 30, 2.7, 0.3, '#9A8AFF', false],
    ] as [number, number, number, number, string, boolean][]).map(([x, y, p, ph, col, big]) => plusStar(x, y, p, ph, col, big)),
    // neon floor: pink and cyan pools of light, a glowing edge line, and the cabinet's reflection
    { e: [262, 61, 46, 6], fill: rad(262, 61, 46, [0, '#FF3FA455'], [1, '#FF3FA400']) },
    { e: [318, 62, 40, 6], fill: rad(318, 62, 40, [0, '#3FE8FF50'], [1, '#3FE8FF00']) },
    { d: 'M176 62.6H360', stroke: lin(176, 0, 360, 0, [0, '#FF3FA400'], [0.45, '#FF3FA4CC'], [0.8, '#5FF0FFCC'], [1, '#5FF0FF']), sw: 0.9, glow: 2 },
    { d: 'M210 60.4H250M262 60.4H286M228 58.6H244', stroke: '#FF8AD8', sw: 0.5, op: 0.5, a: [{ k: 'twinkle', p: 2.2, min: 0.3 }] },
    // HI score and INSERT COIN, blinking in turn
    {
      tf: [{ t: [226, 8] }],
      g: [
        { d: pixels(text('HI 98890'), 0, 0, 1.3), fill: '#FF3FA4', op: 0.55, glow: 3, tf: [{ t: [0.65, 0.65] }] },
        { d: pixels(text('HI 98890'), 0, 0, 1.3), fill: '#FFE14A', a: [{ k: 'blink', p: 1.2, duty: 0.72 }] },
        { d: 'M0 8.8H40.3', stroke: '#5FF0FF', sw: 0.6, op: 0.6 },
      ],
    },
    {
      tf: [{ t: [232, 46] }],
      a: [{ k: 'blink', p: 1.6, duty: 0.6, ph: 0.2 }],
      g: [
        { d: pixels(text('INSERT COIN'), 0, 0, 0.95), fill: '#2FD0F0', op: 0.5, glow: 2, tf: [{ t: [0.5, 0.5] }] },
        { d: pixels(text('INSERT COIN'), 0, 0, 0.95), fill: '#E8FBFF' },
      ],
    },
    coin,
    cabinet,
    // faint scanlines over the right side
    { d: Array.from({ length: 22 }, (_, i) => `M200 ${f2(1.5 + i * 2.9)}H360`).join(''), stroke: lin(200, 0, 360, 0, [0, '#00000000'], [1, '#00000030']), sw: 0.7 },
  ],
};

// ================================================================ ocean sunset
const SUN: [number, number] = [306, 37];
const HZ = 37.6;
// Short wave strokes in rows that compress toward the horizon: rows get closer, strokes shorter and flatter.
const waveRow = (k: number): Node => {
  const t = k / 8;
  const y = HZ + 1.6 + 24 * Math.pow(t, 1.45);
  const len = 2.6 + k * 1.7;
  const amp = 0.25 + k * 0.14;
  let d = '';
  let x = 150 + rnd(k * 3.3) * len;
  let i = 0;
  while (x < 364) {
    const l = len * (0.6 + rnd(k * 11 + i * 1.7) * 0.8);
    const yy = y + (rnd(k * 5 + i * 2.9) - 0.5) * (0.6 + k * 0.15);
    d += `M${f2(x)} ${f2(yy)}Q${f2(x + l / 2)} ${f2(yy - amp)} ${f2(x + l)} ${f2(yy)}`;
    x += l * (2.3 + rnd(k * 7 + i * 3.1) * 2.2);
    i++;
  }
  return {
    a: [{ k: 'hover', a: 1 + k * 0.35, p: 4 + k * 0.4, ph: k * 0.17 }],
    g: [
      { d, stroke: '#140A26', sw: 0.5 + k * 0.08, cap: 'round', tf: [{ t: [0, 0.6 + k * 0.08] }], op: 0.45 },
      { d, stroke: rad(SUN[0], y, 130, [0, '#FFE6B0'], [0.3, '#FF9A7A'], [0.7, '#C060A0A0'], [1, '#8A50A000']), sw: 0.45 + k * 0.09, cap: 'round' },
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
const BOAT: [number, number] = [274, 44.4];
const BS = 1.6;
const boat: Node[] = [
  // lantern glow pooled on the water + an orange reflected smear
  {
    a: [{ k: 'twinkle', p: 1.4, min: 0.55 }],
    g: [
      { e: [BOAT[0] - 10 * BS, 52, 12, 3.4], fill: rad(BOAT[0] - 10 * BS, 52, 12, [0, '#FFB04A70'], [1, '#FFB04A00']) },
      { d: `M${BOAT[0] - 18} 50.4h4.4M${BOAT[0] - 17.4} 52.6h3.2M${BOAT[0] - 18.6} 55h4M${BOAT[0] - 17} 57.6h2.4M${BOAT[0] - 18} 60h2`, stroke: '#FF9A3A', sw: 0.9, cap: 'round' },
    ],
  },
  {
    tf: [{ t: BOAT }, { s: [BS, BS] }],
    a: [{ k: 'bob', a: 0.6, p: 3.4 }, { k: 'sway', a: 2.2, p: 3.4, o: [0, 4], ph: 0.25 }],
    g: [
      { d: 'M0 -23.6V0.5', stroke: OUT, sw: 1.5, cap: 'round' },
      { d: 'M0 -23.6V0.5', stroke: '#4A2A50', sw: 0.6, cap: 'round' },
      // mainsail: shaded luff, sun-lit leech glowing through the cloth
      { d: MAIN, stroke: OUT, sw: 1.3 },
      { clip: MAIN, g: [
        { d: MAIN, fill: lin(1, -12, 13, -6, [0, '#5A3068'], [0.45, '#B85A72'], [1, '#FFB070']) },
        { d: 'M1.2 -23L5 -2.2H1.2Z', fill: '#3A1E4A', op: 0.55 },
        { d: MAIN, stroke: '#FFE6B0', sw: 1.4, tf: [{ t: [-1, 0.3] }] },
        { d: 'M1.2 -8.4H12M1.2 -14.4H9', stroke: '#3A1E4A', sw: 0.4, op: 0.5 },
      ] },
      // jib: in the mainsail's shadow, lit only along its edge
      { d: JIB, stroke: OUT, sw: 1.2 },
      { clip: JIB, g: [
        { d: JIB, fill: lin(-1, -12, -10, -4, [0, '#7A3A66'], [1, '#4A2452']) },
        { d: 'M-1.2 -19.5L-4 -2.2H-1.2Z', fill: '#B8607A', op: 0.6 },
        { d: JIB, stroke: '#FFB880', sw: 0.9, tf: [{ t: [0.6, 0.3] }], op: 0.8 },
      ] },
      // hull with a warm rim and a glossy highlight
      { d: HULL, stroke: OUT, sw: 1.4 },
      { clip: HULL, g: [
        { d: HULL, fill: lin(0, 0, 0, 6, [0, '#4A2A50'], [1, '#1C0E26']) },
        { d: 'M-13 0.7H13.5', stroke: '#FFC27A', sw: 1 },
        { d: HULL, stroke: '#FF8A5A', sw: 0.9, tf: [{ t: [-0.8, 0] }] },
        { d: 'M-6 2.4H5', stroke: '#FFFFFF', sw: 0.5, cap: 'round', op: 0.5 },
      ] },
      { c: [-3.6, 3, 0.6], fill: '#FFD27A' },
      { c: [-0.8, 3, 0.6], fill: '#FFD27A' },
      // lantern on a little stern pole
      { d: 'M-11 0V-6.4H-9.4', stroke: OUT, sw: 0.8, cap: 'round' },
      {
        a: [{ k: 'sway', a: 8, p: 2, o: [-9.6, -6.4] }],
        g: [
          { c: [-9.6, -3.6, 9], fill: rad(-9.6, -3.6, 9, [0, '#FFD27A90'], [0.4, '#FFA04A40'], [1, '#FFA04A00']), a: [{ k: 'twinkle', p: 1.4, min: 0.65 }] },
          { d: 'M-9.6 -6.4V-5.6', stroke: OUT, sw: 0.5 },
          { r: [-11, -5.6, 2.8, 3.6, 0.9], fill: rad(-9.8, -4.2, 2.6, [0, '#FFFBE0'], [0.6, '#FFC24A'], [1, '#E0702A']), stroke: OUT, sw: 0.6, glow: 3 },
        ],
      },
    ],
  },
];
const ocean: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  // cool upper sky warming down to the horizon
  bg: lin(0, 0, 0, HZ, [0, '#1A1A4A'], [0.35, '#3A2066'], [0.65, '#9A3270'], [0.85, '#E85A5A'], [1, '#FFA45A']),
  nodes: [
    { c: [SUN[0], SUN[1], 110], fill: rad(SUN[0], SUN[1], 110, [0, '#FFD27AB0'], [0.3, '#FF8A5A55'], [1, '#FF5A6A00']) },
    ...dots(12, [190, 1, 170, 9], 9, '#E8E6FF', 0.5, 0.1),
    // high, cool cloud wisps catching pink on their bellies
    {
      a: [{ k: 'hover', a: 4, p: 16 }],
      g: [
        { d: 'M214 8.4C226 6.4 246 6.6 262 7.6C276 7 292 7.4 302 8.6C288 10 262 10.4 240 10C228 9.8 218 9.4 214 8.4Z', fill: lin(0, 6.4, 0, 10.4, [0, '#5A4A8A'], [1, '#D07AA8']), op: 0.8 },
        { d: 'M300 11.6C314 10.2 332 10.4 352 11.6C340 13 318 13.2 300 11.6Z', fill: lin(0, 10, 0, 13, [0, '#5A4A8A'], [1, '#E08AB0']), op: 0.75 },
      ],
    },
    // low scalloped cloud bank: dusky tops, hot sun-lit undersides
    {
      a: [{ k: 'hover', a: 3, p: 12 }],
      g: [
        { d: 'M226 20C226 17.4 229 16.2 232 17C233.6 14 238 13 241 15C243 11.6 249 11 252.4 13.8C255 11.4 261 11.6 263.4 14.6C266.6 13.2 271 14 272.6 16.6C277 15.6 281.6 17 282.6 20Z', fill: lin(0, 11, 0, 20, [0, '#4A2A6A'], [0.6, '#A8406E'], [1, '#FF8A7A']) },
        { d: 'M228 20H282', stroke: '#FFD6A0', sw: 1, cap: 'round' },
        { d: 'M241 15.4C244 14.6 247 15 249 16.4M253 14.4C256 13.6 259 14 261 15.6', stroke: '#E07A8A', sw: 0.6, op: 0.8 },
        { d: 'M318 25C318 23 320.6 21.8 323 22.6C325 20 329.6 19.6 332 21.8C334.6 20.4 339 20.8 340.6 23.2C343.6 22.4 347 23.4 347.6 25Z', fill: lin(0, 20, 0, 25, [0, '#6A2A66'], [1, '#FFA07A']) },
        { d: 'M319.6 25H346.4', stroke: '#FFE0B0', sw: 0.9, cap: 'round' },
      ],
    },
    // sun, sinking into the horizon
    { c: [SUN[0], SUN[1], 16], fill: '#FFE6A0', glow: 14, op: 0.5 },
    { clip: `M250 0H360V${HZ}H250Z`, g: [
      { c: [SUN[0], SUN[1], 14], fill: lin(0, 23, 0, HZ, [0, '#FFF6C8'], [0.5, '#FFD06A'], [1, '#FF8A3A']) },
      { d: 'M292 32H320M294 35H318', stroke: '#FF9A4A', sw: 0.9, op: 0.6 },
    ] },
    // the sea
    { r: [0, HZ, 360, 64 - HZ], fill: lin(0, HZ, 0, 64, [0, '#7A2E6A'], [0.4, '#4A1E5A'], [1, '#1A0C30']) },
    { d: `M120 ${HZ}H360`, stroke: lin(120, 0, 360, 0, [0, '#FFC49A00'], [0.6, '#FFC49A99'], [1, '#FFC49A55']), sw: 0.8 },
    // glitter column: a soft glow plus broken, shimmering dashes widening toward us
    { d: `M298 ${HZ}L314 ${HZ}L328 64H284Z`, fill: lin(0, HZ, 0, 64, [0, '#FFC27A80'], [1, '#FFC27A10']) },
    ...Array.from({ length: 9 }, (_, k) => waveRow(k)),
    ...Array.from({ length: 14 }, (_, i): Node => {
      const y = HZ + 1.6 + 24 * Math.pow(i / 13, 1.3);
      const spread = 3 + i * 1.5;
      let d = '';
      for (let j = 0; j < 3; j++) {
        if (rnd(i * 4.7 + j * 1.3) < 0.3) continue;
        const w = 0.8 + rnd(i * 2.3 + j) * (1.5 + i * 0.4);
        const x = SUN[0] + (rnd(i * 5.1 + j * 7.3) - 0.5) * spread * 2;
        d += `M${f2(x - w / 2)} ${f2(y)}h${f2(w)}`;
      }
      return { d, stroke: i % 3 ? '#FFE6A0' : '#FFFFFF', sw: 0.6 + i * 0.05, cap: 'round', a: [{ k: 'twinkle', p: 0.8 + rnd(i) * 0.9, ph: rnd(i + 4), min: 0.1 }] };
    }),
    ...boat,
    // seagulls catching the last light
    gull(330, 9, 1.05, 0),
    gull(346, 16, 0.75, 0.4),
    gull(296, 15, 0.55, 0.7),
    glint(342, 32, 1.6, 0.3, '#FFF3C0', 3),
    // calm the left side for the name: a smooth fade
    { r: [0, 0, 250, 64], fill: lin(0, 0, 250, 0, [0, '#120A26F2'], [0.4, '#120A26D0'], [0.75, '#120A2660'], [1, '#120A2600']) },
  ],
};

export const HD_PLATES2: Record<string, Illo> = {
  galaxy_whale: galaxyWhale,
  autumn_leaves: autumn,
  arcade_night: arcade,
  ocean_sunset: ocean,
};
