// Redesigned avatar decorations (v5). View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// Style: one chunky object per item that breaks out of the avatar ring, bold dark outline, 3-tone cel shading
// cut to the silhouette with `clip`, glossy specular highlights, a little motion. Original designs.
import { Illo, lin, Node, rad, sparkle, Tf } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.4, ph, min: 0 }, { k: 'pulse', a: 0.3, p: 2.4, o: [x, y], ph }],
});

// ---------------------------------------------------------------- midnight ramen
const BOWL = 'M18 88C18 104 36 117 60 117C84 117 102 104 102 88Z';
const steam = (x: number, ph: number): Node => ({
  a: [{ k: 'drift', dx: 0, dy: -10, p: 3.6, ph }, { k: 'twinkle', p: 3.6, ph, min: 0 }],
  g: [{ d: `M${x} 84C${x - 7} 76 ${x + 6} 70 ${x - 1} 61C${x - 6} 55 ${x + 3} 50 ${x} 45`, stroke: '#FFFFFFCC', sw: 3.2, cap: 'round', glow: 2 }],
});
const ramen: Illo = {
  vb: V,
  nodes: [{ tf: [{ s: [0.8, 0.8], o: [84, 118] }], g: [
    steam(24, 0),
    steam(14, 0.45),
    // chopsticks behind the bowl
    {
      g: [
        { d: 'M76 86L113 34', stroke: OUT, sw: 6, cap: 'round' },
        { d: 'M76 86L113 34', stroke: lin(76, 86, 113, 34, [0, '#B5713A'], [1, '#E9B47A']), sw: 3.6, cap: 'round' },
        { d: 'M84 88L118 44', stroke: OUT, sw: 6, cap: 'round' },
        { d: 'M84 88L118 44', stroke: lin(84, 88, 118, 44, [0, '#A5622F'], [1, '#DDA56B']), sw: 3.6, cap: 'round' },
        { d: 'M106 43L111 36M111 52L116 46', stroke: '#C2463F', sw: 3.6, cap: 'round' },
      ],
    },
    // broth + toppings, sitting in the rim
    { e: [60, 88, 42, 9.5], fill: OUT },
    { e: [60, 88, 39.5, 7.8], fill: rad(60, 86, 40, [0, '#FFD58A'], [0.6, '#F0A64B'], [1, '#C46A1E']) },
    { d: 'M30 89C36 85 41 92 47 88S58 84 63 89S74 92 80 87S88 85 92 88', stroke: '#FFF1C9', sw: 2.2, cap: 'round' },
    { d: 'M34 92C40 89 45 94 51 91S62 88 68 92', stroke: '#FFE7A8', sw: 1.8, cap: 'round' },
    // nori sheet sticking up
    { d: 'M73 88L80 66L93 70L88 89Z', fill: lin(73, 66, 93, 89, [0, '#3B5A3A'], [1, '#14281A']), stroke: OUT, sw: 1.6 },
    { d: 'M80 69L77.5 79', stroke: '#6E9A6A', sw: 1.2, cap: 'round' },
    // soft-boiled egg
    { e: [43, 86, 9.5, 6.5], fill: '#FFFDF6', stroke: OUT, sw: 1.6 },
    { e: [43.5, 86.5, 5, 3.6], fill: rad(42.5, 85.5, 6, [0, '#FFD34D'], [0.6, '#FF9A1F'], [1, '#E0640A']) },
    { e: [41.5, 85, 1.6, 1], fill: '#FFFFFFD0' },
    // naruto
    { c: [62, 89, 5.6], fill: '#FFFFFF', stroke: OUT, sw: 1.4 },
    { d: 'M62 89m-1 0a1.5 1.5 0 1 1 2.6 1.3a3 3 0 1 1 -5 -2.6', stroke: '#FF5C8A', sw: 1.4, cap: 'round' },
    // spring onions
    ...[[52, 92], [70, 93], [56, 86], [34, 91]].map(([x, y]): Node => ({ c: [x, y, 1.9], fill: '#7FD36B', stroke: '#2E6B28', sw: 0.8 })),
    // bowl body
    {
      clip: BOWL,
      g: [
        { d: BOWL, fill: lin(0, 88, 0, 117, [0, '#E8384F'], [1, '#A0142F']) },
        { d: 'M74 88C88 100 92 110 80 117H104V88Z', fill: '#00000033' },
        { d: 'M20 96C30 99 36 94 44 97S56 101 64 97S78 94 86 97S96 100 101 96V101C95 104 90 102 84 100S72 99 64 102S50 104 42 101S28 99 20 101Z', fill: '#FFF4E6' },
        { d: 'M26 91C30 100 38 107 48 111', stroke: '#FFFFFF66', sw: 3, cap: 'round' },
      ],
    },
    { d: BOWL, stroke: OUT, sw: 2 },
    { e: [60, 88, 42, 9.5], stroke: OUT, sw: 2 },
    { d: 'M24 86.5C30 82.5 44 80.5 60 80.5', stroke: '#FFFFFF80', sw: 1.4, cap: 'round' },
    glint(98, 98, 4, 0.2),
    glint(28, 108, 3, 0.7, '#FFE6A8'),
  ] }],
};

// ---------------------------------------------------------------- debug duck (rubber duck in a bubble-bath ring, with a graduation cap)
type Blob = [number, number, number];
const hash = (i: number) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;
const FOAM_FILL = (x: number, y: number, r: number) => rad(x - r * 0.4, y - r * 0.45, r * 1.6, [0, '#FFFFFF'], [0.5, '#EEF4FF'], [1, '#B9C8EE']);
// Foam: one dark outline round the whole cluster (all outlines first), then each bubble lit from the top-left,
// drawn back to front with a thin light-blue line where it overlaps the one behind.
const foam = (bs: Blob[], ink = 2.2, seed = 0): Node[] => {
  const sorted = [...bs].sort((p, q) => p[1] - q[1]);
  return [
    ...sorted.map(([x, y, r]): Node => ({ c: [x, y, r], stroke: OUT, sw: ink })),
    ...sorted.flatMap(([x, y, r], i): Node[] => {
      const h = hash(i + seed);
      const out: Node[] = [{ c: [x, y, r], fill: FOAM_FILL(x, y, r), ...(r > 1.6 ? { stroke: '#9FD3F0', sw: 0.6 } : {}) }];
      if (r > 3 && i % 6 === 2) {
        const tint = h > 0.5 ? '#F7A8E0' : '#8FEBD2';
        out.push({ d: `M${x + r * 0.85} ${y - r * 0.2}A${r * 0.86} ${r * 0.86} 0 0 1 ${x - r * 0.2} ${y + r * 0.85}`, stroke: tint, sw: r * 0.24, cap: 'round', op: 0.5 });
      }
      if (r > 2.6) out.push({ e: [x - r * 0.36, y - r * 0.4, r * (0.22 + h * 0.18), r * (0.12 + h * 0.08)], fill: '#FFFFFF', tf: [{ r: -20 - h * 40, o: [x - r * 0.36, y - r * 0.4] }] });
      return out;
    }),
  ];
};
// Six puffy clumps joined by thinner necks of small bubbles.
const CLUMPS = [0.75, 1.9, 2.75, 3.6, 4.55, 5.5];
const clumpy = (a: number) => Math.max(...CLUMPS.map((c) => Math.exp(-((Math.atan2(Math.sin(a - c), Math.cos(a - c)) / 0.28) ** 2))));
const MIX = [1, 1.6, 2.3];
const RING_FOAM: Blob[] = Array.from({ length: 60 }, (_, i): Blob[] => {
  const a = (i / 60) * Math.PI * 2;
  const k = clumpy(a);
  const m = (j: number) => MIX[Math.floor(hash(i * 7 + j) * 3)];
  const out: Blob[] = [
    [60 + Math.cos(a) * (39.6 + hash(i) * 0.8), 60 + Math.sin(a) * (39.6 + hash(i) * 0.8), (1.9 + k * 1.3) * m(1)],
    [60 + Math.cos(a + 0.05) * (42.6 + k * 3.2 + hash(i + 2)), 60 + Math.sin(a + 0.05) * (42.6 + k * 3.2 + hash(i + 2)), (1.7 + k * 1.8) * m(2)],
  ];
  if (k > 0.8 && i % 3 === 0) out.push([60 + Math.cos(a) * 49.5, 60 + Math.sin(a) * 49.5, 3.2 + hash(i + 3) * 1.6]);
  return out;
}).flat();
// Front foam in three sizes, wrapping up over the belly and the front of the wing.
const PILE: Blob[] = [[92, 108, 6], [105, 106, 5.6], [83, 104, 4.2], [114, 100, 4], [98, 101, 3.8], [101, 96, 3], [94.5, 98, 2.6], [88, 99.5, 2.2], [108, 99, 2.4], [78, 100, 2], [118, 95, 2]];
const soap = (x: number, y: number, r: number, ph: number, p = 4): Node => ({
  a: [{ k: 'drift', dx: 3, dy: -9, p, ph }, { k: 'twinkle', p, ph, min: 0.75 }],
  g: [
    { c: [x, y, r], fill: rad(x, y, r, [0, '#FFFFFF00'], [0.6, '#E6FAFF18'], [1, '#FFFFFF44']) },
    { c: [x, y, r], stroke: lin(x - r, y - r, x + r, y + r, [0, '#FF9AD5'], [0.5, '#7FE8FF'], [1, '#FFE58A']), sw: Math.max(1.4, r * 0.33) },
    { d: `M${x - r * 0.62} ${y - r * 0.12}A${r * 0.64} ${r * 0.64} 0 0 1 ${x - r * 0.12} ${y - r * 0.62}`, stroke: '#FFFFFF', sw: Math.max(0.9, r * 0.22), cap: 'round' },
    { d: `M${x + r * 0.55} ${y + r * 0.12}A${r * 0.56} ${r * 0.56} 0 0 1 ${x + r * 0.15} ${y + r * 0.52}`, stroke: '#FFFFFFB0', sw: Math.max(0.6, r * 0.12), cap: 'round' },
  ],
});
// A little bug bath toy: it's a debug duck after all.
const bugToy: Node = {
  a: [{ k: 'bob', a: 1, p: 3.2, ph: 0.3 }, { k: 'sway', a: 5, p: 3.2, o: [18, 88] }],
  g: [
    ...([[12, 97, 2], [27, 96, 1.7], [7, 92, 1.4]] as Blob[]).map(([x, y, r]): Node => ({ c: [x, y, r], fill: FOAM_FILL(x, y, r), stroke: OUT, sw: 1 })),
    {
      tf: [{ r: -20, o: [18, 88] }],
      g: [
        { d: 'M15 94L13.5 96.5M19.5 94.6L19.5 97.4M24 93.8L25.5 96.2', stroke: OUT, sw: 1.6, cap: 'round' },
        { d: 'M9.5 85.5C8 82.5 7 81 5 80.5M10.5 84.2C10.5 81 10 79 8.6 77.6', stroke: OUT, sw: 1.1, cap: 'round' },
        { c: [5, 80.5, 1.3], fill: '#FFE58A', stroke: OUT, sw: 0.7 },
        { c: [8.6, 77.6, 1.3], fill: '#FFE58A', stroke: OUT, sw: 0.7 },
        { c: [11, 88, 4], fill: '#2A1F55', stroke: OUT, sw: 1.4 },
        { c: [9.6, 86.6, 1], fill: '#FFFFFF' },
        { c: [9.8, 89.2, 0.9], fill: '#FFFFFF' },
        { e: [20, 88, 9, 7.4], fill: rad(17, 84, 11, [0, '#B6FF9E'], [0.55, '#4CD26A'], [1, '#1B8A45']), stroke: OUT, sw: 1.6 },
        { d: 'M12.5 88H28.6', stroke: OUT, sw: 1.2, cap: 'round' },
        ...([[17, 84.4, 1.5], [23.5, 84, 1.3], [17.5, 91.6, 1.4], [24, 92, 1.3], [27, 88.6, 0.9]] as Blob[]).map(([x, y, r]): Node => ({ c: [x, y, r], fill: '#167A3A' })),
        { e: [17, 82.6, 3.6, 1.4], fill: '#FFFFFFCC', tf: [{ r: -12, o: [17, 82.6] }] },
      ],
    },
  ],
};
const DUCK_BODY = 'M66 34C66 22 78 15 92 16C107 17 116 25 116 35C116 45 105 51 90 51C75 51 66 45 66 34Z';
const DUCK_HEAD = 'M81 17C81 7 88 0 98 0C108 0 114 7 114 15C114 24 107 29 98 29C88 29 81 25 81 17Z';
const WING = 'M80 33C82 25 94 22 104 28C102 31 99 31 98 30C98 34 95 35 93 34C91 38 84 39 80 33Z';
const DUCK_TF: Tf[] = [{ t: [3.7, 55.6] }, { s: [0.7, 0.7], o: [91, 51] }];
const duck: Illo = {
  vb: V,
  nodes: [
    // soft sky glow behind the foam
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.62, '#7FDBFF00'], [0.78, '#7FDBFF55'], [1, '#7FDBFF00']) },
    // the pile is part of the ring's foam, so it reads as one bath; the front half is redrawn over the duck
    // the avatar sits sunk into the bath
    { c: [60, 60, 36.2], stroke: '#2A2F6B', sw: 3, op: 0.4 },
    { g: foam([...RING_FOAM, ...PILE]) },
    bugToy,
    // the duck
    {
      tf: DUCK_TF,
      a: [{ k: 'bob', a: 1.3, p: 2.8 }, { k: 'sway', a: 3, p: 5.6, o: [91, 50] }],
      g: [
        { d: 'M70 36C63 35 59 30 59.5 23C63 25.5 67 26.5 72 27Z', fill: lin(59, 23, 72, 36, [0, '#FFE45C'], [1, '#F5B000']), stroke: OUT, sw: 3 },
        {
          clip: DUCK_BODY,
          g: [
            { d: DUCK_BODY, fill: '#FFD43B' },
            { d: 'M68 28C74 21 86 18 100 19C90 19 80 22 72 30Z', fill: '#FFF3B0' },
            // shadow under the head on the chest
            { d: 'M98 18C95 24 98 30 106 31C111 32 115 31 117 33V14Z', fill: '#E58A00', op: 0.75 },
            { e: [80, 23, 8, 3.4], fill: '#FFFBE0' },
            { d: 'M66 40C76 50 102 51 116 40V54H66Z', fill: '#E58A00' },
            { d: 'M82 36C88 40 98 40 104 33L106 40C98 44 86 43 82 36Z', fill: '#E58A00' },
            // cool rim light from the foam
            { d: 'M68 40C72 47 81 50.5 92 50.5C102 50.5 110 47 114 41', stroke: '#F2FBFF', sw: 2.6, cap: 'round' },
          ],
        },
        { d: DUCK_BODY, stroke: OUT, sw: 3.4 },
        { d: WING, fill: '#F5A623', stroke: OUT, sw: 1.8 },
        { d: 'M85 30C89 27 95 26 100 28', stroke: '#FFE08A', sw: 1.4, cap: 'round' },
        {
          clip: DUCK_HEAD,
          g: [
            { d: DUCK_HEAD, fill: '#FFD43B' },
            { d: 'M81 14C83 5 92 0 101 1C93 3 87 8 85 16Z', fill: '#FFF3B0' },
            { e: [106, 25, 5, 2.4], fill: '#FF8A2A66' },
            { e: [92, 6, 6, 3.4], fill: '#FFFFFF' },
            { d: 'M81 20C88 31 106 31 114 20V32H81Z', fill: '#E58A00' },
          ],
        },
        { d: DUCK_HEAD, stroke: OUT, sw: 3.4 },
        { d: 'M110 13C115 10 121 12 121 16C121 20 115 21 110 19Z', fill: lin(110, 10, 121, 21, [0, '#FFB05C'], [1, '#E25A0A']), stroke: OUT, sw: 1.8 },
        { d: 'M111 16.3H119', stroke: '#8E3304', sw: 1.1, cap: 'round' },
        { e: [114.5, 13.2, 2.6, 1.1], fill: '#FFE6C7' },
        { c: [102, 11, 4], fill: OUT },
        { c: [103.4, 9.6, 1.5], fill: '#FFFFFF' },
        { c: [100.9, 12.9, 0.7], fill: '#FFFFFF' },
        { e: [99, 19, 3.6, 2.1], fill: '#FF6F8EAA' },
        {
          tf: [{ r: -10, o: [97, 2] }],
          g: [
            { d: 'M89 3V7C92 10 102 10 105 7V3Z', fill: lin(89, 3, 105, 9, [0, '#3A2D6B'], [1, '#160F33']), stroke: OUT, sw: 1.4 },
            { d: 'M85 1L97 -5L109 1L97 7Z', fill: '#2A1F55', stroke: OUT, sw: 1.5 },
            { d: 'M85 1L97 7L109 1V3L97 9L85 3Z', fill: '#140C30', stroke: OUT, sw: 1 },
            { d: 'M89 0.8L97 -3.4L104 0.1L96 4Z', fill: '#4B3C93', op: 0.8 },
            { d: 'M88 0.6L97 -3.8L101 -1.8', stroke: '#9C8CF0', sw: 1.2, cap: 'round' },
            { c: [97, 1, 1.7], fill: '#FFD447', stroke: OUT, sw: 0.8 },
          ],
        },
      ],
    },
    // foam pile in front of the duck's belly
    { a: [{ k: 'pulse', a: 0.03, p: 2.8, o: [98, 107] }], g: foam(PILE, 2.2, 3) },
    glint(102, 16, 2.8, 0, '#E6FCFF'),
    glint(10, 62, 2.4, 0.5, '#BFF4FF'),
    glint(66, 114, 2.2, 0.25, '#E6FCFF'),
    soap(22, 20, 6.5, 0),
    soap(40, 8, 4, 0.4),
    soap(116, 54, 3.4, 0.2, 3.6),
    soap(80, 94, 1.8, 0.6, 3),
  ],
};

// ---------------------------------------------------------------- lo-fi headphones
const CUP_L = 'M8 56C8 49 13 45 19 45H24C27 45 29 47 29 50V78C29 81 27 83 24 83H19C13 83 8 79 8 72Z';
const CUP_R = 'M112 56C112 49 107 45 101 45H96C93 45 91 47 91 50V78C91 81 93 83 96 83H101C107 83 112 79 112 72Z';
const note = (x: number, y: number, ph: number, col: string): Node => ({
  a: [{ k: 'drift', dx: 6, dy: -16, p: 3.4, ph }, { k: 'twinkle', p: 3.4, ph, min: 0 }],
  g: [
    { e: [x, y, 3.4, 2.6], fill: col, stroke: OUT, sw: 1.1, tf: [{ r: -20, o: [x, y] }] },
    { d: `M${x + 3} ${y - 1}V${y - 12}L${x + 9} ${y - 10}`, stroke: OUT, sw: 2.6, cap: 'round' },
    { d: `M${x + 3} ${y - 1}V${y - 12}L${x + 9} ${y - 10}`, stroke: col, sw: 1.2, cap: 'round' },
  ],
});
const cup = (d: string, x0: number, x1: number, pad: number, ledX: number): Node[] => [
  {
    clip: d,
    g: [
      { d, fill: lin(x0, 45, x1, 83, [0, '#FFB3D9'], [1, '#C94FA0']) },
      { r: [x0 < 60 ? 8 : 102, 45, 10, 38], fill: '#FFFFFF33' },
      { d: x0 < 60 ? 'M8 70C14 78 22 82 29 80V84H8Z' : 'M112 70C106 78 98 82 91 80V84H112Z', fill: '#00000030' },
    ],
  },
  { d, stroke: OUT, sw: 1.8 },
  { r: [pad, 49, 6, 30, 3], fill: lin(0, 49, 0, 79, [0, '#4A3A78'], [1, '#2A1F4D']), stroke: OUT, sw: 1.2 },
  { r: [ledX, 54, 2.6, 20, 1.3], fill: '#7CF5FF', glow: 3, a: [{ k: 'twinkle', p: 1.6, min: 0.45 }] },
];
const phones: Illo = {
  vb: V,
  nodes: [
    // headband
    { d: 'M18 50C18 22 38 8 60 8C82 8 102 22 102 50', stroke: OUT, sw: 11, cap: 'round' },
    { d: 'M18 50C18 22 38 8 60 8C82 8 102 22 102 50', stroke: lin(0, 8, 0, 50, [0, '#FFD1EA'], [1, '#E070B5']), sw: 7.4, cap: 'round' },
    { d: 'M26 34C32 20 44 13 58 12', stroke: '#FFFFFFB0', sw: 2, cap: 'round' },
    { d: 'M40 14.5L44 12.5M50 11L54 10.2M64 10.2L68 11M76 12.5L80 14.5', stroke: '#FFFFFF66', sw: 1.4, cap: 'round' },
    ...cup(CUP_L, 8, 29, 25, 12),
    ...cup(CUP_R, 91, 112, 89, 105.4),
    { c: [18.5, 49.5, 1.3], fill: '#FFFFFF' },
    { c: [101.5, 49.5, 1.3], fill: '#FFFFFF' },
    note(100, 34, 0, '#FF8AD0'),
    note(108, 22, 0.5, '#FFE066'),
    note(14, 30, 0.25, '#9EE7FF'),
    glint(86, 100, 3.4, 0.6),
  ],
};

export const HD_DECOS: Record<string, Illo> = { ramen, debug_duck: duck, phones };
