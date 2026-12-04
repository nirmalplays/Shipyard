// HD nameplates (v5). View box 360 x 64: a member-list / chat row with the avatar and name on the left.
// Style: the illustration lives on the right third and fades toward the left so white name text stays readable;
// bold dark linework on the focal objects, cel shading cut to each silhouette, lots of gentle motion. Original designs.
import { blossom, emitter, Illo, leaf, lin, Node, rad, rnd, sparkle, star } from './kit';

const V: [number, number] = [360, 64];
const OUT = '#24163A';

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
    a: [{ k: 'twinkle', p: 1.6 + rnd(i + 5) * 2.4, ph: rnd(i + seed), min: 0.1 }],
  }));

// ---------------------------------------------------------------- sakura night
const bloom = (x: number, y: number, r: number, rot: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.04, p: 3.2, o: [x, y], ph }],
  g: [
    { d: blossom(x, y, r, rot), stroke: OUT, sw: Math.max(1, r * 0.3) },
    { d: blossom(x, y, r, rot), fill: rad(x - r * 0.3, y - r * 0.3, r * 1.3, [0, '#FFFFFF'], [0.45, '#FFD3E6'], [1, '#F27BAE']) },
    { d: blossom(x + r * 0.08, y + r * 0.1, r * 0.5, rot + 20), fill: '#FF9CC6', op: 0.55 },
    { c: [x, y, r * 0.22], fill: '#D9326E' },
    ...[0, 72, 144, 216, 288].map((a): Node => {
      const t = ((a + rot - 54) * Math.PI) / 180;
      return { c: [x + Math.cos(t) * r * 0.36, y + Math.sin(t) * r * 0.36, Math.max(0.35, r * 0.07)], fill: '#FFE27A' };
    }),
    { e: [x - r * 0.42, y - r * 0.5, r * 0.22, r * 0.12], fill: '#FFFFFF', tf: [{ r: -30, o: [x - r * 0.42, y - r * 0.5] }] },
  ],
});
const bud = (x: number, y: number, r: number): Node => ({
  g: [
    { e: [x, y, r, r * 1.25], fill: lin(x, y - r, x, y + r, [0, '#FFC2DA'], [1, '#E0508C']), stroke: OUT, sw: 0.8 },
    { d: `M${x - r * 0.8} ${y + r * 0.7}Q${x} ${y + r * 1.9} ${x + r * 0.8} ${y + r * 0.7}`, fill: '#6B2E4E' },
  ],
});
const twig = (d: string, w: number): Node[] => [
  { d, stroke: OUT, sw: w + 2.2, cap: 'round' },
  { d, stroke: lin(360, 0, 240, 40, [0, '#5B3048'], [1, '#2E1A2E']), sw: w, cap: 'round' },
  { d, stroke: '#B57A98', sw: Math.max(0.5, w * 0.22), cap: 'round', tf: [{ t: [-0.3, -w * 0.28] }], op: 0.8 },
];
const BRANCH: [string, number][] = [
  ['M368 6C354 10 344 12 330 18', 9],
  ['M330 18C314 25 300 27 284 30', 6.2],
  ['M284 30C270 33 258 36 246 42', 3.8],
  ['M246 42C240 45 236 46 230 46', 2],
  ['M342 12C340 22 334 32 322 40', 4.2],
  ['M322 40C316 45 310 48 302 52', 2.4],
  ['M306 26C302 18 298 13 290 9', 2.6],
  ['M268 34C264 28 258 25 250 24', 1.8],
  ['M352 9C354 4 357 1 360 0', 2.4],
];
const BLOOMS: [number, number, number, number][] = [
  [330, 16, 9.5, 10], [314, 25, 7, 40], [346, 6, 6, 70], [298, 27, 8, -15], [290, 10, 6.4, 25], [284, 33, 5, 55],
  [270, 33, 6.6, 5], [256, 26, 4.6, 30], [248, 42, 5.4, -20], [326, 40, 7.4, 15], [310, 50, 5.6, 48], [340, 28, 4.4, 0],
  [354, 20, 6.4, -30], [300, 40, 3.6, 12], [234, 46, 3.4, 40], [278, 20, 3.4, 18], [318, 8, 4, 60],
];
const BACK: [number, number, number, number][] = [
  [322, 10, 6, 30], [306, 33, 5.6, 0], [340, 38, 5, 20], [276, 27, 5, 44], [352, 30, 5.4, 10], [262, 36, 4, 12], [294, 18, 4.4, 70],
];
const backBloom = (x: number, y: number, r: number, rot: number): Node => ({
  g: [
    { d: blossom(x, y, r, rot), stroke: OUT, sw: 1 },
    { d: blossom(x, y, r, rot), fill: rad(x, y, r, [0, '#F7A8CA'], [1, '#B8457E']) },
    { c: [x, y, r * 0.2], fill: '#8A1E4E' },
  ],
});
const lantern: Node = {
  tf: [{ t: [-12, 7] }],
  a: [{ k: 'sway', a: 6, p: 4.2, o: [276, 24] }],
  g: [
    { d: 'M276 24V33', stroke: '#1A0F22', sw: 0.8 },
    { c: [276, 40, 13], fill: rad(276, 40, 13, [0, '#FFB45E66'], [1, '#FFB45E00']), a: [{ k: 'twinkle', p: 2.2, min: 0.6 }] },
    { r: [273.6, 32.4, 4.8, 1.8, 0.6], fill: '#2A1630', stroke: OUT, sw: 0.6 },
    { e: [276, 39, 4.6, 5.6], fill: rad(275, 37.5, 6, [0, '#FFF2B8'], [0.55, '#FF9A3D'], [1, '#D9352A']), stroke: OUT, sw: 1, glow: 3 },
    { d: 'M273.4 34.6C272.4 37 272.4 41 273.4 43.4M278.6 34.6C279.6 37 279.6 41 278.6 43.4', stroke: '#B3261E', sw: 0.6, op: 0.8 },
    { r: [273.6, 44.2, 4.8, 1.6, 0.6], fill: '#2A1630', stroke: OUT, sw: 0.6 },
    { d: 'M276 45.8V49', stroke: '#FF7A5A', sw: 0.8 },
    { e: [274.6, 36.8, 1.1, 1.6], fill: '#FFFFFFAA' },
  ],
};
const petal = (i: number): Node[] => {
  const s = 1.8 + rnd(i * 2.2) * 2;
  return [
    { d: `M0 ${-s}C${s * 0.9} ${-s * 0.6} ${s * 0.8} ${s * 0.6} 0 ${s}C${-s * 0.8} ${s * 0.6} ${-s * 0.9} ${-s * 0.6} 0 ${-s}Z`, fill: lin(0, -s, 0, s, [0, '#FFFFFF'], [0.5, '#FFC4DC'], [1, '#F27BAE']), stroke: '#7A2A55', sw: 0.35 },
  ];
};
const sakura: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 64, [0, '#0B0A22'], [0.5, '#16113A'], [0.8, '#2A1852'], [1, '#3A1E5E']),
  nodes: [
    // moon glow + moon
    { c: [304, 26, 70], fill: rad(304, 26, 70, [0, '#B9A6FF55'], [0.4, '#8A6BE022'], [1, '#8A6BE000']) },
    ...dots(22, [150, 2, 200, 40], 3, '#FFF3FA'),
    glint(206, 12, 2.2, 0.1, '#FFE6F2', 3.2),
    glint(236, 50, 1.6, 0.6, '#FFFFFF', 2.8),
    {
      a: [{ k: 'pulse', a: 0.015, p: 6, o: [304, 26] }],
      g: [
        { c: [304, 26, 19], fill: '#FFF6E8', glow: 16, op: 0.5 },
        { c: [304, 26, 17], fill: rad(298, 20, 19, [0, '#FFFFFF'], [0.6, '#FFF3DE'], [1, '#F4D6E6']) },
        { c: [298, 30, 2.6], fill: '#EBCFE0', op: 0.7 },
        { c: [309, 20, 1.8], fill: '#EBCFE0', op: 0.6 },
        { c: [311, 31, 1.2], fill: '#EBCFE0', op: 0.6 },
      ],
    },
    // misty hills and a far pagoda
    { d: 'M150 64C190 54 220 52 250 50C280 48 310 44 360 46V64Z', fill: '#1E1540', op: 0.85 },
    { d: 'M240 50L243 50L243 46L239 46L244.5 42.5L244.5 40L241 40L246 37L251 40L247.5 40L247.5 42.5L253 46L249 46L249 50L252 50Z', fill: '#140D2E' },
    { d: 'M200 64C240 57 280 56 320 55C340 55 350 56 360 57V64Z', fill: '#110B28' },
    { r: [140, 44, 220, 20], fill: lin(140, 0, 360, 0, [0, '#C9B8FF00'], [1, '#C9B8FF18']) },
    // the branch, swaying from the top-right
    {
      a: [{ k: 'sway', a: 1.4, p: 6.4, o: [368, 6] }],
      g: [
        ...BRANCH.flatMap(([d, w]) => twig(d, w)),
        ...BACK.map(([x, y, r, rot]) => backBloom(x, y, r, rot)),
        lantern,
        bud(258, 17, 1.6),
        bud(282, 4, 1.4),
        bud(300, 46, 1.5),
        bud(346, 24, 1.4),
        ...BLOOMS.map(([x, y, r, rot], i) => bloom(x, y, r, rot, i * 0.13)),
      ],
    },
    // petals drifting left, fading out before they reach the name
    ...emitter({
      n: 20,
      box: [150, -4, 140, 56],
      dx: -120,
      dy: 22,
      p: 9,
      seed: 4,
      sprite: petal,
      extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 3, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'flip', p: 2.2 + rnd(i + 3) * 2, o: [0, 0] }],
    }).map((n, i): Node => ({ ...n, a: [...(n.a ?? []), { k: 'bob', a: 3, p: 2.6, ph: rnd(i + 7) }] })),
  ],
};

// ---------------------------------------------------------------- koi pond
const KOI = 'M14 0C14 -3 10.5 -4.8 4 -4.9C-3 -5 -8 -3 -12 0C-8 3 -3 5 4 4.9C10.5 4.8 14 3 14 0Z';
const TAIL = 'M-10.5 0C-14 -1.4 -17 -5 -21.5 -6.4C-19.4 -2.6 -19.4 2.6 -21.5 6.4C-17 5 -14 1.4 -10.5 0Z';
const koi = (body: string, shade: string, patches: Node[], fin: string, finEdge: string, spec: string): Node[] => [
  { a: [{ k: 'sway', a: 18, p: 1.1, o: [-11, 0] }], g: [
    { d: TAIL, fill: lin(-10, 0, -20, 0, [0, fin], [1, finEdge]), stroke: OUT, sw: 1 },
    { d: 'M-12 0L-20 -4M-12 0L-20.4 0M-12 0L-20 4', stroke: '#FFFFFF', sw: 0.4, op: 0.5 },
  ] },
  { a: [{ k: 'sway', a: 14, p: 1.1, o: [5, -4], ph: 0.25 }], g: [{ d: 'M5 -4.4C2 -8 -2 -9.6 -4.5 -9.2C-2.5 -7.2 0 -5 1 -4.4Z', fill: fin, stroke: OUT, sw: 0.8 }] },
  { a: [{ k: 'sway', a: -14, p: 1.1, o: [5, 4], ph: 0.25 }], g: [{ d: 'M5 4.4C2 8 -2 9.6 -4.5 9.2C-2.5 7.2 0 5 1 4.4Z', fill: fin, stroke: OUT, sw: 0.8 }] },
  { d: KOI, stroke: OUT, sw: 2.2 },
  {
    clip: KOI,
    g: [
      { d: KOI, fill: body },
      ...patches,
      { d: 'M-12 2.4C-6 5.4 4 6 13 2.4V7H-12Z', fill: shade, op: 0.55 },
      { d: 'M-8 -2.2C-3 -4.4 4 -4.6 9.5 -2.6', stroke: spec, sw: 1, cap: 'round', op: 0.9 },
    ],
  },
  { d: 'M6.5 0H-7', stroke: OUT, sw: 0.5, op: 0.35 },
  { c: [9, -2.6, 0.75], fill: OUT },
  { c: [9, 2.6, 0.75], fill: OUT },
];
const kohaku = koi(
  '#FFF8F0',
  '#9FB6C8',
  [
    { d: 'M12 -1C10 -4 6 -5 4 -3C3 -1 4 2 6 3C9 4 12 2 12 -1Z', fill: lin(4, -4, 12, 4, [0, '#FF7A3A'], [1, '#E0381E']) },
    { d: 'M2 -5.4C-2 -3 -4 1 -2 4C0 6 -1 6 -4 5.6L-6 -5Z', fill: lin(-6, -5, 2, 5, [0, '#FF8A44'], [1, '#D6331A']) },
    { e: [-8.4, 0.6, 2, 1.6], fill: '#F05A26' },
  ],
  '#FFFFFFE0',
  '#FFB48A',
  '#FFFFFF',
);
const ogon = koi(
  '#262046',
  '#0A0718',
  [
    { d: 'M12 0C11 -3 8 -5 4 -4.4C5 -1 5 2 4 4.6C8 5 11 3 12 0Z', fill: lin(4, -4, 12, 4, [0, '#FFE58A'], [1, '#F0A21E']) },
    { d: 'M-1 -5.6C-3 -2 -2 2 0 5.6L-5 5C-6 2 -6 -2 -5 -5Z', fill: lin(-6, -5, 0, 5, [0, '#FFD45C'], [1, '#D98A10']) },
    { e: [-9, -0.6, 1.4, 1.2], fill: '#FFD45C' },
    { c: [-2.6, -3, 0.6], fill: '#FFFFFF', op: 0.6 },
    { c: [1.4, 3, 0.5], fill: '#FFFFFF', op: 0.5 },
  ],
  '#4A4070',
  '#FFCB5A',
  '#B8A8FF',
);
const KC: [number, number] = [302, 31];
const KR = 13;
const swim = (fish: Node[], ph: number, shadow = false): Node => ({
  a: [{ k: 'spin', p: 14, o: shadow ? [KC[0] + 3, KC[1] + 4] : KC, ph }],
  g: [{ tf: [{ t: shadow ? [KC[0] + 3, KC[1] + 4 - KR] : [KC[0], KC[1] - KR] }, { r: 12 }, { s: [0.92, 0.92] }], g: shadow ? [{ d: KOI, fill: '#010B0D', op: 0.6, glow: 2 }, { d: TAIL, fill: '#010B0D', op: 0.45 }] : fish }],
});
// Lily pads drawn as a circle (radius r) at the origin, then squashed into perspective and tilted.
const padPath = (r: number, notch: number) => {
  const p = (a: number) => `${(Math.cos((a * Math.PI) / 180) * r).toFixed(2)} ${(Math.sin((a * Math.PI) / 180) * r).toFixed(2)}`;
  return `M0 0L${p(notch + 13)}A${r} ${r} 0 1 1 ${p(notch - 13)}Z`;
};
const curl = (r: number, a0: number, a1: number, rr: number) => {
  const p = (a: number, k: number) => `${(Math.cos((a * Math.PI) / 180) * r * k).toFixed(2)} ${(Math.sin((a * Math.PI) / 180) * r * k).toFixed(2)}`;
  return `M${p(a0, 1)}A${r} ${r} 0 0 1 ${p(a1, 1)}Q${p((a0 + a1) / 2, rr)} ${p(a0, 1)}Z`;
};
const lily = (x: number, y: number, r: number, notch: number, tilt: number, ph: number, extra: Node[] = []): Node => {
  const d = padPath(r, notch);
  const lip = notch + 180;
  return {
    a: [{ k: 'bob', a: 0.5, p: 4, ph }, { k: 'sway', a: 2, p: 6, o: [x, y], ph }],
    g: [
      // shadow on the water
      { e: [x + 1.6, y + 2.4, r * 1.04, r * 0.6], fill: '#01100F', op: 0.5, tf: [{ r: tilt, o: [x, y] }] },
      {
        tf: [{ t: [x, y] }, { r: tilt }, { s: [1, 0.6] }],
        g: [
          // the pad's thickness: a darker underside rim peeking out below
          { d, fill: '#14402A', stroke: OUT, sw: 2.4, tf: [{ t: [0, 1.6] }] },
          { d, stroke: OUT, sw: 2.2 },
          {
            clip: d,
            g: [
              { d, fill: rad(-r * 0.35, -r * 0.45, r * 1.6, [0, '#C6F59A'], [0.45, '#6CC85A'], [1, '#2A7A3C']) },
              ...Array.from({ length: 11 }, (_, i): Node => {
                const a = ((notch + 20 + i * 29) * Math.PI) / 180;
                return { d: `M0 0Q${(Math.cos(a + 0.12) * r * 0.5).toFixed(2)} ${(Math.sin(a + 0.12) * r * 0.5).toFixed(2)} ${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`, stroke: '#A8E888', sw: 0.5, op: 0.55 };
              }),
              { c: [0, 0, r * 0.12], fill: '#3E8E48' },
              { d: `M${-r} ${r * 0.55}Q0 ${r * 1.15} ${r} ${r * 0.55}V${r}H${-r}Z`, fill: '#1B5A30', op: 0.5 },
            ],
          },
          // curled, lifted lip on the far side showing the red underside
          { d: curl(r, lip - 40, lip + 40, 0.72), fill: lin(0, -r, 0, r, [0, '#C2566A'], [1, '#7A2A44']), stroke: OUT, sw: 1.2 },
          { d: curl(r * 0.98, lip - 34, lip + 34, 0.76).replace(/Q.*$/, ''), stroke: '#FFB0B8', sw: 0.6, op: 0.8 },
          // wet specular highlights
          { e: [-r * 0.38, -r * 0.42, r * 0.3, r * 0.1], fill: '#FFFFFF', op: 0.85, tf: [{ r: -20, o: [-r * 0.38, -r * 0.42] }] },
          { c: [r * 0.3, r * 0.2, r * 0.09], fill: '#DFFFF0', stroke: '#2A7A3C', sw: 0.3 },
          { c: [r * 0.28, r * 0.17, r * 0.035], fill: '#FFFFFF' },
        ],
      },
      ...extra,
    ],
  };
};
const lotus = (x: number, y: number): Node[] => [
  ...[-60, -30, 0, 30, 60].map((a, i): Node => ({ d: leaf(x, y + 1, i === 2 ? 7 : 6, 2.2, a - 90), fill: lin(x, y - 7, x, y + 1, [0, '#FFF0F6'], [0.6, '#FF9CC6'], [1, '#E0508C']), stroke: OUT, sw: 0.8 })),
  ...[-15, 15].map((a): Node => ({ d: leaf(x, y + 1, 5, 2, a - 90), fill: lin(x, y - 5, x, y + 1, [0, '#FFFFFF'], [1, '#FFB8D6']), stroke: OUT, sw: 0.6 })),
  { c: [x, y - 0.5, 1.2], fill: '#FFD54A' },
];
// Dragonfly hovering over the water: segmented body, four veined glassy wings, a soft shadow below.
const wing = (len: number, w: number, rot: number): Node => ({
  tf: [{ r: rot, o: [0, 0] }],
  a: [{ k: 'flap', a: 0.22, p: 0.16, o: [0, 0] }],
  g: [
    { e: [len / 2, 0, len / 2, w], fill: lin(0, -w, 0, w, [0, '#FFFFFFD0'], [1, '#C8F6FF80']), stroke: '#7FE6FF', sw: 0.45 },
    { d: `M0.5 0H${len - 0.8}M${len * 0.3} ${-w * 0.8}L${len * 0.35} ${w * 0.8}M${len * 0.55} ${-w * 0.9}L${len * 0.6} ${w * 0.9}M${len * 0.78} ${-w * 0.7}L${len * 0.82} ${w * 0.7}`, stroke: '#5FBFD8', sw: 0.25, op: 0.8 },
    { e: [len * 0.82, -w * 0.4, len * 0.1, w * 0.25], fill: '#FFFFFF' },
  ],
});
const DF = { x: 338, y: 33, rot: 205 };
const dragonfly: Node[] = [
  {
    a: [{ k: 'hover', a: 2, p: 5.2 }, { k: 'bob', a: 0.8, p: 2.6 }],
    g: [{ e: [DF.x + 4, DF.y + 7, 9, 2.2], fill: '#011012', op: 0.4, tf: [{ r: 25, o: [DF.x + 4, DF.y + 7] }] }],
  },
  {
    a: [{ k: 'hover', a: 2, p: 5.2 }, { k: 'bob', a: 1.4, p: 2.6 }],
    g: [{
      tf: [{ t: [DF.x, DF.y] }, { r: DF.rot }, { s: [1.15, 1.15] }],
      g: [
        wing(13, 2.3, -100), wing(13, 2.3, 100), wing(11.5, 2.6, -72), wing(11.5, 2.6, 72),
        { d: 'M2 0H-12', stroke: OUT, sw: 3, cap: 'round' },
        ...Array.from({ length: 6 }, (_, i): Node => ({ e: [0.5 - i * 2.2, 0, 1.2, 1.05 - i * 0.08], fill: i % 2 ? '#1E9FB8' : '#36D6E8', stroke: OUT, sw: 0.35 })),
        { e: [-13, 0, 0.9, 0.6], fill: '#1E9FB8', stroke: OUT, sw: 0.35 },
        { d: 'M-11 -0.3H1', stroke: '#BFFBFF', sw: 0.35, op: 0.8 },
        { e: [3.6, 0, 2.2, 1.7], fill: lin(2, -2, 5, 2, [0, '#5FF0FF'], [1, '#1A7FA8']), stroke: OUT, sw: 0.6 },
        { c: [6.4, -1.1, 1.15], fill: '#2A4FD8', stroke: OUT, sw: 0.5 },
        { c: [6.4, 1.1, 1.15], fill: '#2A4FD8', stroke: OUT, sw: 0.5 },
        { c: [6.7, -1.4, 0.4], fill: '#FFFFFF' },
        { c: [6.7, 0.8, 0.4], fill: '#FFFFFF' },
      ],
    }],
  },
];
// Raindrop ripple: two rings expanding one after the other, with a tiny splash dot.
const ripple = (x: number, y: number, r: number, ph: number, p = 3.4): Node => ({
  g: [
    { e: [x, y, r, r * 0.55], stroke: '#C8FFF6', sw: 0.8, a: [{ k: 'burst', p, o: [x, y], ph }] },
    { e: [x, y, r * 0.62, r * 0.34], stroke: '#E6FFFA', sw: 0.6, a: [{ k: 'burst', p, o: [x, y], ph: ph + 0.3 }] },
    { c: [x, y, 0.7], fill: '#E6FFFA', a: [{ k: 'blink', p, ph, duty: 0.2 }] },
  ],
});
// Caustics: a jittered net of light lines on the pond floor, fading out to the left and brightest around the koi.
const NET: [number, number][][] = Array.from({ length: 8 }, (_, j) => Array.from({ length: 18 }, (_, i): [number, number] => [150 + i * 12.5 + (rnd(i * 3.3 + j * 7.1) - 0.5) * 11 + (j % 2) * 6, -4 + j * 10 + (rnd(i * 5.9 + j * 2.7) - 0.5) * 8]));
const netPath = (g: number) => {
  let d = '';
  NET.forEach((row, j) => row.forEach(([x, y], i) => {
    if ((i + j) % 4 !== g) return;
    const r = row[i + 1];
    const dn = NET[j + 1]?.[i];
    if (r) d += `M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + r[0]) / 2).toFixed(1)} ${((y + r[1]) / 2 - 2.5).toFixed(1)} ${r[0].toFixed(1)} ${r[1].toFixed(1)}`;
    if (dn) d += `M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + dn[0]) / 2 + 2.5).toFixed(1)} ${((y + dn[1]) / 2).toFixed(1)} ${dn[0].toFixed(1)} ${dn[1].toFixed(1)}`;
  }));
  return d;
};
const caustics: Node[] = Array.from({ length: 4 }, (_, g): Node => ({
  a: [{ k: 'twinkle', p: 3 + g * 0.6, ph: g / 4, min: 0.35 }, { k: 'hover', a: 1.2, p: 5 + g, ph: g / 4 }],
  g: [
    { d: netPath(g), stroke: lin(150, 0, 360, 0, [0, '#8CF5E600'], [0.4, '#8CF5E600'], [0.7, '#8CF5E614'], [1, '#B8FFF230']), sw: 0.8, glow: 1 },
    { d: netPath(g), stroke: rad(302, 31, 34, [0, '#E0FFF890'], [0.6, '#B8FFF240'], [1, '#B8FFF200']), sw: 0.9 },
  ],
}));
const pond: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#03141A'], [0.4, '#04212A'], [0.62, '#07363D'], [0.82, '#0C5152'], [1, '#126A66']),
  nodes: [
    { c: [308, 30, 110], fill: rad(308, 30, 110, [0, '#3FE0C450'], [0.45, '#1FA59A1E'], [1, '#1FA59A00']) },
    ...caustics,
    swim([], 0, true),
    swim([], 0.5, true),
    swim(kohaku, 0),
    swim(ogon, 0.5),
    ripple(276, 14, 9, 0),
    ripple(330, 50, 10, 0.45, 3.8),
    ripple(244, 30, 7, 0.75, 3.6),
    lily(258, 48, 13, 200, -8, 0, lotus(256, 45)),
    lily(346, 12, 10, 120, 16, 0.4),
    lily(352, 56, 8, 250, -22, 0.7),
    lily(232, 13, 6, 60, 28, 0.2),
    ...emitter({
      n: 5,
      box: [290, 30, 20, 20],
      dx: 4,
      dy: -18,
      p: 4,
      seed: 2,
      sprite: (i) => [{ c: [0, 0, 0.6 + rnd(i) * 0.7], stroke: '#DFFFFA', sw: 0.4, fill: '#FFFFFF22' }],
    }),
    ...dragonfly,
    glint(320, 12, 2, 0.3, '#E6FFFA'),
    glint(270, 30, 1.6, 0.75, '#E6FFFA'),
  ],
};

// ---------------------------------------------------------------- rainy window
const GLASS = 'M262 6H346V48H262Z';
const CAT = 'M314 48C311 44 311 38 314 34C312 31 311.2 27.4 311.8 24.6L311.4 17L316.8 20.8C318.2 20.3 319.8 20.3 321.2 20.8L326.6 17L326.2 24.6C326.8 27.4 325.8 31 323.6 34C327 38 327.6 44 324 48Z';
const rainy: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 0, [0, '#120B14'], [0.5, '#1E121C'], [0.8, '#2E1B24'], [1, '#26161F']),
  nodes: [
    // warm lamp spill on the wall, reaching across the curtain and sill
    { c: [236, 32, 110], fill: rad(236, 32, 110, [0, '#FFB35A50'], [0.4, '#FF8A3D20'], [1, '#FF8A3D00']), a: [{ k: 'twinkle', p: 5, min: 0.8 }] },
    // the window, glass first
    {
      clip: GLASS,
      g: [
        { d: GLASS, fill: lin(0, 6, 0, 48, [0, '#081232'], [0.6, '#16307A'], [1, '#34408A']) },
        // far skyline and bokeh
        { d: 'M262 48V36H268V30H274V38H280V26H286V34H292V40H300V28H306V36H316V32H322V24H328V36H336V30H342V38H346V48Z', fill: '#0B1434' },
        // bokeh in two sizes: big soft discs, then small bright lights with white-hot cores
        ...Array.from({ length: 7 }, (_, i): Node => {
          const cols = ['#FF5FB0', '#2EC8FF', '#FF9A2E', '#B46BFF'];
          const x = 266 + rnd(i * 4.1) * 78;
          const y = 16 + rnd(i * 2.3) * 26;
          const r = 4.4 + rnd(i * 6.6) * 2;
          return { c: [x, y, r], fill: rad(x, y, r, [0, cols[i % 4] + '60'], [0.7, cols[i % 4] + '50'], [0.88, cols[i % 4] + '68'], [1, cols[i % 4] + '00']), a: [{ k: 'twinkle', p: 3 + rnd(i) * 3, ph: rnd(i + 1), min: 0.55 }] };
        }),
        ...Array.from({ length: 11 }, (_, i): Node => {
          const cols = ['#FFD36B', '#FF6AB0', '#5FE0FF', '#FFB02E'];
          const x = 265 + rnd(i * 5.3 + 4) * 80;
          const y = 18 + rnd(i * 3.7 + 1) * 26;
          const r = 1.3 + rnd(i * 2.2) * 0.9;
          const hot = i % 3 === 0;
          return {
            a: [{ k: 'twinkle', p: 1.8 + rnd(i + 3) * 2, ph: rnd(i + 6), min: 0.4 }],
            g: [
              { c: [x, y, r], fill: rad(x, y, r, [0, hot ? '#FFFFFF' : cols[i % 4]], [0.5, cols[i % 4] + 'E0'], [1, cols[i % 4] + '00']), glow: hot ? 2 : 0 },
              ...(hot ? [{ c: [x, y, r * 0.35], fill: '#FFFFFF' } as Node] : []),
            ],
          };
        }),
        // long, thin, slanted rain outside
        ...emitter({
          n: 22,
          box: [270, -10, 100, 6],
          dx: -16,
          dy: 66,
          p: 0.8,
          seed: 5,
          sprite: (i) => [{ d: `M0 0L${-2.4 - rnd(i) * 1.2} ${9 + rnd(i) * 4}`, stroke: '#D6E6FF', sw: 0.35, op: 0.8 }],
        }),
        // condensation at the bottom
        { r: [262, 36, 84, 12], fill: lin(0, 36, 0, 48, [0, '#C8D8FF00'], [1, '#C8D8FF2A']) },
        // a few drops sliding down the glass, leaving a trail
        ...Array.from({ length: 5 }, (_, i): Node => {
          const x = 268 + rnd(i * 9.1 + 2) * 74;
          const r = 1 + rnd(i * 3.3) * 0.7;
          return {
            a: [{ k: 'drift', dx: 0, dy: 36, p: 4 + rnd(i * 1.7) * 3, ph: rnd(i * 5.5) }],
            g: [
              { d: `M${x} -2V${4 + r * 3}`, stroke: lin(0, -2, 0, 4 + r * 3, [0, '#D8E6FF00'], [1, '#D8E6FF70']), sw: r * 0.8 },
              { c: [x, 5 + r * 3, r], fill: rad(x - r * 0.3, 5 + r * 2.6, r * 1.4, [0, '#FFFFFF'], [0.4, '#B8CCFF'], [1, '#5A74C8']), stroke: '#E6F0FF', sw: 0.35 },
              { c: [x - r * 0.35, 5 + r * 3 - r * 0.4, r * 0.32], fill: '#FFFFFF' },
            ],
          };
        }),
        // two long drips that always show, creeping down the pane
        ...[[268, 0.1, 9], [336, 0.6, 11]].map(([x, ph, p]): Node => ({
          a: [{ k: 'drift', dx: 0.6, dy: 22, p, ph }],
          g: [
            { d: `M${x} 6C${x + 0.6} 12 ${x - 0.4} 16 ${x + 0.3} 22`, stroke: lin(0, 6, 0, 22, [0, '#DDE8FF00'], [1, '#DDE8FFA0']), sw: 1.1 },
            { e: [x + 0.3, 23, 1.5, 1.8], fill: rad(x - 0.2, 22.4, 2.2, [0, '#FFFFFF'], [0.45, '#C8D8FF'], [1, '#5A74C8']), stroke: '#FFFFFF', sw: 0.35 },
            { c: [x - 0.3, 22.3, 0.5], fill: '#FFFFFF' },
          ],
        })),
        // static beads
        ...Array.from({ length: 12 }, (_, i): Node => {
          const x = 264 + rnd(i * 2.9 + 11) * 80;
          const y = 16 + rnd(i * 4.4 + 3) * 30;
          const r = 0.45 + rnd(i * 1.3) * 0.5;
          return { g: [{ c: [x, y, r], fill: '#B8CCF5', op: 0.7 }, { c: [x - r * 0.3, y - r * 0.3, r * 0.35], fill: '#FFFFFF' }] };
        }),
        // fairy lights strung across the top
        { d: 'M262 9Q283 15 304 9Q325 15 346 9', stroke: '#1A1220', sw: 0.6 },
        ...[[267, 10.5], [275, 12.6], [283, 13.2], [291, 12.6], [299, 10.6], [309, 10.5], [317, 12.6], [325, 13.2], [333, 12.6], [341, 10.6]].map(([x, y], i): Node => ({
          c: [x, y + 1.2, 1.1],
          fill: i % 3 === 0 ? '#FFD27A' : i % 3 === 1 ? '#FF9AC4' : '#FFF2C4',
          glow: 3,
          a: [{ k: 'twinkle', p: 1.8 + (i % 4) * 0.4, ph: i * 0.17, min: 0.45 }],
        })),
      ],
    },
    // frame and muntins
    { d: 'M258 2H350V52H258ZM262 6V48H346V6Z', fill: lin(0, 2, 0, 52, [0, '#6A4440'], [1, '#3A2228']), stroke: OUT, sw: 1.2 },
    { r: [302.6, 6, 2.8, 42], fill: '#4A2E32', stroke: OUT, sw: 0.8 },
    { r: [262, 25.6, 84, 2.4], fill: '#4A2E32', stroke: OUT, sw: 0.8 },
    { d: 'M259 3H349M259 3V51', stroke: '#FFC08A', sw: 0.7, op: 0.55 },
    // curtain on the left side, warm-lit
    {
      a: [{ k: 'sway', a: 1.4, p: 5, o: [256, 0] }],
      g: [
        { d: 'M246 0H262C261 14 257 26 260 40C262 48 258 56 254 64H242C246 52 244 40 246 28C247 18 245 8 246 0Z', fill: lin(242, 0, 262, 0, [0, '#E0706A'], [0.55, '#9E3448'], [1, '#5A1A2E']), stroke: OUT, sw: 1 },
        { d: 'M250 2C251 16 249 30 250 44C250 52 248 58 247 63', stroke: '#FFB08A', sw: 0.9, op: 0.8 },
        { d: 'M256 2C256 16 253 30 255 44', stroke: '#4A1226', sw: 0.8, op: 0.8 },
      ],
    },
    // sill, with a bright lit front edge
    { d: 'M252 48H356L354 54H254Z', fill: lin(0, 48, 0, 54, [0, '#B8806A'], [1, '#5A3230']), stroke: OUT, sw: 1.2 },
    { d: 'M253.4 48.8H354.6', stroke: '#FFE0B8', sw: 1, op: 0.9 },
    { r: [252, 48, 70, 6], fill: lin(252, 0, 322, 0, [0, '#FFC27A55'], [1, '#FFC27A00']) },
    // under the sill: an apron board, a soft cast shadow and a warm-lit radiator
    { d: 'M256 54H352V56.6H256Z', fill: lin(0, 54, 0, 56.6, [0, '#6A4038'], [1, '#3A2228']), stroke: OUT, sw: 0.8 },
    { d: 'M257 54.6H351', stroke: '#E8A880', sw: 0.5, op: 0.7 },
    { r: [254, 56.6, 102, 7.4], fill: lin(0, 56.6, 0, 64, [0, '#0E080C'], [0.5, '#22141C'], [1, '#2A1A22']) },
    { r: [264, 59, 76, 8, 1.6], fill: lin(264, 0, 340, 0, [0, '#8A5A50'], [0.4, '#5A3A3C'], [1, '#3A2630']), stroke: OUT, sw: 0.8 },
    ...Array.from({ length: 12 }, (_, i): Node => ({ d: `M${269 + i * 6} 60.4V64`, stroke: '#1E1218', sw: 0.6, op: 0.8 })),
    ...Array.from({ length: 12 }, (_, i): Node => ({ d: `M${267.6 + i * 6} 60.4V64`, stroke: '#FFC28A', sw: 0.4, op: 0.45 - i * 0.03 })),
    { r: [264, 56.6, 70, 7.4], fill: lin(264, 0, 334, 0, [0, '#FFB45A26'], [1, '#FFB45A00']) },
    // steam: soft tapering S-wisps that fade out as they rise
    ...[
      [284.6, 0, 1.4],
      [287.4, 0.4, 1.1],
      [282.6, 0.72, 0.9],
    ].map(([x, ph, w]): Node => ({
      a: [{ k: 'drift', dx: 1.2, dy: -6, p: 3.6, ph }, { k: 'sway', a: 6, p: 2.4, o: [x, 42], ph }],
      g: [
        { d: `M${x} 41.6C${x - 2.4} 39.4 ${x + 2.4} 37 ${x} 34.6C${x - 2} 32.4 ${x + 1.8} 30.4 ${x + 0.4} 28.4`, stroke: lin(0, 41.6, 0, 28.4, [0, '#FFFFFF00'], [0.2, '#FFFFFFB0'], [0.55, '#FFFFFF70'], [1, '#FFFFFF00']), sw: w, cap: 'round' },
        { d: `M${x} 41.6C${x - 2.4} 39.4 ${x + 2.4} 37 ${x} 34.6`, stroke: lin(0, 41.6, 0, 34.6, [0, '#FFFFFF00'], [0.4, '#FFFFFF40'], [1, '#FFFFFF00']), sw: w * 2.2, cap: 'round' },
      ],
    })),
    { d: 'M290.4 44.4C293 44.4 293 47.4 290.4 47.4', stroke: OUT, sw: 2.2 },
    { d: 'M290.4 44.4C293 44.4 293 47.4 290.4 47.4', stroke: '#F2E6D8', sw: 1 },
    { d: 'M281 42.6H291L290.4 48.4H281.6Z', fill: lin(281, 0, 291, 0, [0, '#FFF4E4'], [1, '#D9B8A0']), stroke: OUT, sw: 1 },
    { r: [281.6, 44.6, 8.8, 1.4], fill: '#E86A7A' },
    { e: [286, 42.7, 4.4, 0.6], fill: '#6A3A22' },
    // the cat, from behind, watching the rain; its tail curls along the sill
    {
      tf: [{ s: [1.22, 1.22], o: [319, 48] }],
      a: [{ k: 'bob', a: 0.25, p: 3.6 }],
      g: [
        {
          a: [{ k: 'sway', a: 3, p: 4.4, o: [323, 47.4] }],
          g: [
            { d: 'M322 47.4C327 48.4 333 48.4 336.4 47C339 45.8 338.6 43.2 336.4 43.6', stroke: OUT, sw: 4, cap: 'round' },
            { d: 'M322 47.4C327 48.4 333 48.4 336.4 47C339 45.8 338.6 43.2 336.4 43.6', stroke: '#1E1628', sw: 2.4, cap: 'round' },
            { d: 'M326 46.8C330 47.4 333.4 47.2 336 46', stroke: '#7FB2FF', sw: 0.6, op: 0.8 },
          ],
        },
        { d: CAT, fill: '#140E1C', stroke: OUT, sw: 1.4 },
        {
          clip: CAT,
          g: [
            { d: CAT, fill: lin(310, 0, 328, 0, [0, '#3E2E46'], [0.5, '#1C1426'], [1, '#18122A']) },
            // warm rim from the lamp on the left
            { d: 'M314 48C311 44 311 38 314 34C312 31 311.2 27.4 311.8 24.6L311.4 17L316.8 20.8', stroke: '#FFB45A', sw: 1.4 },
            // cool rim from the window on the right
            { d: 'M321.2 20.8L326.6 17L326.2 24.6C326.8 27.4 325.8 31 323.6 34C327 38 327.6 44 324 48', stroke: '#7FB2FF', sw: 1.2 },
            // mid-tone planes catching the cool window light: back of the right ear, shoulder and haunch
            { d: 'M321.2 20.8L326.6 17L326.2 24.6C325 23 323.4 21.6 321.2 20.8Z', fill: '#5A66B0', op: 0.9 },
            { d: 'M321 34.6C324.4 35 326.4 38 326.6 42C326.6 45 325.6 47 324 48H321.6C323.6 45 323.8 39 321 34.6Z', fill: '#4A5294', op: 0.9 },
            { d: 'M322.6 25.4C324.6 27.4 324.6 31 322.8 33.2C323.6 30.6 323.6 28 322.6 25.4Z', fill: '#4A5294', op: 0.75 },
            { d: 'M313 36C315.6 35 318 35.2 319.4 36.4C317.4 36.6 315.2 37.4 313.6 39Z', fill: '#4A3446', op: 0.8 },
          ],
        },
        // fur notches at the cheek and neck
        { d: 'M312 28.8L311.3 29.6L312.2 30', stroke: '#FFB45A', sw: 0.45, cap: 'round' },
        { d: 'M326.1 29L327 30L325.7 30.5', stroke: '#9CC4FF', sw: 0.5, cap: 'round' },
        // inner ears and bright ear tips
        { d: 'M312.2 18.8L315.4 21.2L312.4 22.6Z', fill: '#C86A7A' },
        { d: 'M325.8 18.8L322.6 21.2L325.6 22.6Z', fill: '#6A6AB8' },
        { c: [311.5, 17.4, 0.7], fill: '#FFE2A8' },
        { c: [326.5, 17.4, 0.7], fill: '#DDEBFF' },
      ],
    },
    // desk lamp, left of the window
    { c: [232, 30, 26], fill: rad(232, 30, 26, [0, '#FFD28A70'], [1, '#FFD28A00']), a: [{ k: 'twinkle', p: 3.4, min: 0.75 }] },
    { d: 'M232 34V60M226 60H238', stroke: OUT, sw: 2.4 },
    { d: 'M232 34V60M226 60H238', stroke: '#6A4A3A', sw: 1.2 },
    { d: 'M233 35V59', stroke: '#FFC27A', sw: 0.4, op: 0.7 },
    { d: 'M225 34L228 22H236L239 34Z', fill: lin(225, 0, 239, 0, [0, '#FFE2A8'], [0.6, '#F0A860'], [1, '#C0703A']), stroke: OUT, sw: 1.2 },
    { e: [232, 34, 7, 1.4], fill: '#FFF4C8', glow: 4 },
    { d: 'M229 24L227.4 31', stroke: '#FFF6DC', sw: 0.8, op: 0.8 },
  ],
};


// ---------------------------------------------------------------- chrome stars
// True chrome: bright sky band on top, a dark horizon band across the middle, pink ground bounce below.
const chrome = (x: number, y: number, r: number) =>
  lin(x - r * 0.25, y - r, x + r * 0.25, y + r, [0, '#FFFFFF'], [0.14, '#E2F8FF'], [0.34, '#86D4FF'], [0.44, '#3A3A8E'], [0.5, '#0E0830'], [0.55, '#2A1A5E'], [0.62, '#C86AD8'], [0.74, '#FFC2EA'], [0.86, '#FFF2FA'], [1, '#FF6AC0']);
const cstar = (x: number, y: number, r: number, rot: number, ph: number, anim: 'bob' | 'spin' = 'bob'): Node => {
  const d = star(x, y, r, r * 0.5, 5, -90 + rot);
  return {
    a: anim === 'spin' ? [{ k: 'sway', a: 14, p: 5, o: [x, y], ph }, { k: 'bob', a: 1, p: 3.4, ph }] : [{ k: 'bob', a: r * 0.06, p: 3.6, ph }, { k: 'sway', a: 4, p: 4.8, o: [x, y], ph }],
    g: [
      { d, stroke: '#1A0634', sw: r * 0.34 + 2.4 },
      { d, stroke: chrome(x, y, r), sw: r * 0.34, fill: chrome(x, y, r) },
      {
        clip: d,
        g: [
          // cyan environment on the left edge, pink on the right
          { e: [x - r * 0.95, y + r * 0.1, r * 0.35, r * 0.8], fill: '#5FF0FF', op: 0.55 },
          { e: [x + r * 0.95, y + r * 0.15, r * 0.35, r * 0.8], fill: '#FF5DB8', op: 0.55 },
          // rounded body shading: darker toward the lower right
          { c: [x + r * 0.5, y + r * 0.6, r * 0.7], fill: rad(x + r * 0.5, y + r * 0.6, r * 0.7, [0, '#6A2A9A55'], [1, '#6A2A9A00']) },
        ],
      },
      // sharp white specular streak and a dot
      { d: `M${x - r * 0.5} ${y - r * 0.28}L${x - r * 0.08} ${y - r * 0.72}L${x + r * 0.02} ${y - r * 0.62}L${x - r * 0.4} ${y - r * 0.16}Z`, fill: '#FFFFFF' },
      { c: [x + r * 0.16, y - r * 0.78, Math.max(0.5, r * 0.06)], fill: '#FFFFFF' },
      { e: [x + r * 0.3, y + r * 0.26, r * 0.18, r * 0.05], fill: '#FFFFFF', op: 0.9, tf: [{ r: -28, o: [x + r * 0.3, y + r * 0.26] }] },
    ],
  };
};
const csparkle = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.18, p: 2.4, o: [x, y], ph }, { k: 'sway', a: 10, p: 4, o: [x, y], ph }],
  g: [
    { d: sparkle(x, y, r), stroke: '#1A0634', sw: 2.2 },
    { d: sparkle(x, y, r), fill: chrome(x, y, r) },
    { d: sparkle(x - r * 0.1, y - r * 0.15, r * 0.45), fill: '#FFFFFF' },
  ],
});
// Falling chrome stars with a fading trail, diving from the top right toward the bottom left.
const faller = (x: number, y: number, r: number, ph: number, p: number, dx = -64, dy = 40): Node => ({
  a: [{ k: 'drift', dx, dy, p, ph }],
  g: [
    { d: `M${x} ${y}L${x + r * 7} ${y - r * 4.4}`, stroke: lin(x, y, x + r * 7, y - r * 4.4, [0, '#FFFFFFD0'], [0.4, '#FF9AE860'], [1, '#FF9AE800']), sw: r * 0.9, cap: 'round' },
    { d: `M${x} ${y}L${x + r * 3.6} ${y - r * 2.2}`, stroke: lin(x, y, x + r * 3.6, y - r * 2.2, [0, '#FFFFFF'], [1, '#9FF4FF00']), sw: r * 0.35, cap: 'round' },
    { tf: [{ r: -20, o: [x, y] }], a: [{ k: 'spin', p: 2.4, o: [x, y] }], g: [
      { d: star(x, y, r, r * 0.5), stroke: '#1A0634', sw: 1.6 },
      { d: star(x, y, r, r * 0.5), fill: chrome(x, y, r) },
    ] },
  ],
});
// Ring around the hero star: back half behind it, front half over it.
const RC: [number, number] = [306, 33];
const RING_BACK = 'M262 33A44 9.5 0 0 1 350 33';
const RING_FRONT = 'M262 33A44 9.5 0 0 0 350 33';
// Perspective floor grid, very faint, fading out to the left.
const FLOOR = (() => {
  let d = '';
  [43, 45.5, 49, 53.5, 59.5].forEach((y) => (d += `M150 ${y}H360`));
  for (let i = -14; i <= 14; i++) d += `M${306 + i * 3} 41L${306 + i * 26} 64`;
  return d;
})();
const chromeStars: Illo = {
  vb: V,
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, 360, 64, [0, '#0E0526'], [0.45, '#2A0A52'], [0.75, '#5A1478'], [1, '#B8338A']),
  nodes: [
    // soft nebula
    { e: [320, 20, 70, 26], fill: rad(320, 20, 70, [0, '#FF6AC850'], [0.5, '#A23CE020'], [1, '#A23CE000']) },
    { e: [262, 48, 50, 18], fill: rad(262, 48, 50, [0, '#4FD8FF28'], [1, '#4FD8FF00']), a: [{ k: 'twinkle', p: 6, min: 0.6 }] },
    { e: [350, 52, 40, 16], fill: rad(350, 52, 40, [0, '#FF9AE840'], [1, '#FF9AE800']) },
    // horizon glow + floor grid
    { e: [318, 41, 80, 4], fill: rad(318, 41, 80, [0, '#FFB0F040'], [1, '#FFB0F000']) },
    { d: FLOOR, stroke: lin(150, 0, 360, 0, [0, '#FFB0F000'], [0.5, '#FFB0F010'], [1, '#FFB0F02A']), sw: 0.5 },
    ...dots(18, [170, 2, 190, 40], 9, '#FFE6FA'),
    // soft glow under the hero star
    { e: [306, 50, 26, 6], fill: rad(306, 50, 26, [0, '#FFB8F080'], [1, '#FFB8F000']), a: [{ k: 'pulse', a: 0.06, p: 3.6, o: [306, 50] }] },
    cstar(254, 20, 9, 12, 0.2, 'spin'),
    cstar(346, 52, 7, -18, 0.6, 'spin'),
    // ring back half (behind the star)
    { tf: [{ r: -12, o: RC }], g: [
      { d: RING_BACK, stroke: '#1A0634', sw: 2.6, op: 0.5 },
      { d: RING_BACK, stroke: lin(262, 0, 350, 0, [0, '#C8B8FF'], [0.5, '#7A5ACF'], [1, '#FFB0E0']), sw: 1.6, op: 0.55 },
    ] },
    cstar(306, 31, 20, -8, 0),
    // ring front half (over the star), with its own highlight
    { tf: [{ r: -12, o: RC }], g: [
      { d: RING_FRONT, stroke: '#1A0634', sw: 3.8 },
      { d: RING_FRONT, stroke: lin(262, 0, 350, 0, [0, '#9FF4FF'], [0.3, '#FFFFFF'], [0.55, '#4A3A9A'], [0.75, '#FFFFFF'], [1, '#FF8AD0']), sw: 2.4 },
      { d: 'M276 39.4A44 9.5 0 0 0 300 42.4', stroke: '#FFFFFF', sw: 0.7 },
    ] },
    faller(304, -4, 3.4, 0, 4.6),
    faller(282, -6, 2.4, 0.5, 5.4, -56, 34),
    faller(364, 34, 2.4, 0.25, 4.2, -30, 26),
    csparkle(280, 52, 6.5, 0.1),
    csparkle(338, 12, 5.5, 0.5),
    csparkle(226, 38, 4, 0.8),
    // tiny chrome heart: a little Y2K wink
    { tf: [{ t: [0, 2.4] }], a: [{ k: 'bob', a: 1.2, p: 3, ph: 0.4 }], g: [
      { d: 'M268 9.8C264 7 263 3 266 2C267.6 1.6 268 3 268 3.6C268 3 268.4 1.6 270 2C273 3 272 7 268 9.8Z', stroke: '#1A0634', sw: 2 },
      { d: 'M268 9.8C264 7 263 3 266 2C267.6 1.6 268 3 268 3.6C268 3 268.4 1.6 270 2C273 3 272 7 268 9.8Z', fill: chrome(268, 6, 4) },
      { c: [266, 3.6, 0.7], fill: '#FFFFFF' },
    ] },
    glint(324, 18, 2.6, 0.2),
    glint(290, 22, 1.8, 0.7, '#FFE6FA'),
    glint(322, 54, 2, 0.45, '#FFE6FA'),
    glint(240, 8, 1.6, 0.9),
  ],
};


export const HD_PLATES: Record<string, Illo> = { sakura_night: sakura, koi_pond: pond, rainy_window: rainy, chrome_stars: chromeStars };
