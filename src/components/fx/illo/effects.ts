// Illustrated profile effects: vector sprites flying over the profile card. View box 300 x 260, anchored to the top.
import { butterfly } from './decos';
import { emitter, heart, Illo, leaf, lin, Node, rad, rnd, sparkle } from './kit';

const W = 300;
const H = 260;
const fx = (nodes: Node[]): Illo => ({ vb: [W, H], fit: 'slice', anchor: 'top', nodes });

const butterflies = fx(
  emitter({
    n: 7,
    box: [0, H + 10, W, 4],
    dx: 30,
    dy: -H - 40,
    p: 13,
    seed: 2,
    scale: [0.75, 1.38],
    sprite: (i) => [{ tf: [{ r: -10 + rnd(i) * 20 }], g: butterfly(i % 2 ? '$1' : '$2', i % 3 ? '$2' : '#FFFFFF') }],
    extra: (i) => [{ k: 'hover', a: 14, p: 3 + rnd(i) * 2, ph: rnd(i + 1) }],
  }),
);

const coin = (): Node[] => [
  { c: [0, 0, 7], fill: lin(-7, -7, 7, 7, [0, '#FFF6C2'], [0.5, '#FFC83D'], [1, '#B86E00']), stroke: '#8A5300', sw: 0.8 },
  { c: [0, 0, 4.6], stroke: '#FFE9A0', sw: 0.9 },
  { d: 'M1.6 -2.2C0.6 -3 -2 -2.8 -2 -1.2C-2 0.6 2 0 2 1.8C2 3.2 -0.6 3.4 -1.8 2.4M0 -3.6V3.8', stroke: '#8A5300', sw: 0.9 },
];
const coins = fx(
  emitter({
    n: 11,
    box: [0, -12, W, 4],
    dx: 0,
    dy: H + 30,
    p: 5,
    seed: 4,
    scale: [0.88, 1.5],
    sprite: coin,
    extra: (i) => [{ k: 'flip', p: 1 + rnd(i) * 0.8, o: [0, 0], ph: rnd(i) }, { k: 'hover', a: 4, p: 2, ph: rnd(i + 3) }],
  }),
);

const lantern = (): Node[] => [
  { c: [0, 0, 11], fill: rad(0, 0, 11, [0, '#FFD27A88'], [1, '#FF8A3D00']) },
  { r: [-6, -8, 12, 16, 4.5], fill: lin(0, -8, 0, 8, [0, '#FFC46B'], [1, '#FF5E3A']), glow: 5 },
  { r: [-3, -6, 6, 11, 2.5], fill: '#FFF2B0', op: 0.55 },
  { r: [-6.5, -9.5, 13, 2.4, 1], fill: '#3A1A10' },
  { r: [-5, 7.5, 10, 2, 1], fill: '#3A1A10' },
  { d: 'M-3 -8V8M3 -8V8', stroke: '#C2410C', sw: 0.5, op: 0.7 },
];
const lanterns = fx(
  emitter({
    n: 8,
    box: [0, H + 12, W, 4],
    dx: 14,
    dy: -H - 40,
    p: 17,
    seed: 6,
    scale: [0.75, 1.5],
    sprite: lantern,
    extra: (i) => [{ k: 'sway', a: 6, p: 4, o: [0, -8], ph: rnd(i) }, { k: 'twinkle', p: 2.5, ph: rnd(i + 2), min: 0.7 }],
  }),
);

const LEAF_COL = [
  ['#FFD166', '#F77F00'],
  ['#F94144', '#9D0208'],
  ['#F8961E', '#C2410C'],
  ['#FFE066', '#B7791F'],
];
const leaves = fx(
  emitter({
    n: 12,
    box: [0, -12, W, 4],
    dx: 40,
    dy: H + 30,
    p: 9,
    seed: 8,
    scale: [1, 1.76],
    sprite: (i) => {
      const [a, b] = LEAF_COL[i % 4];
      return [
        { d: leaf(-7, 0, 14, 5, 0), fill: lin(-7, 0, 7, 0, [0, a], [1, b]) },
        { d: 'M-7 0H6', stroke: '#00000040', sw: 0.6 },
      ];
    },
    extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 3, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 16, p: 4, ph: rnd(i + 1) }],
  }),
);

const hearts = fx(
  emitter({
    n: 11,
    box: [0, H + 10, W, 4],
    dx: 0,
    dy: -H - 30,
    p: 7,
    seed: 10,
    scale: [0.75, 1.63],
    sprite: (i) => [
      { d: heart(0, 0, 7), fill: rad(-2, -3, 10, [0, '#FFFFFF'], [0.35, i % 2 ? '$1' : '$2'], [1, i % 2 ? '$2' : '$1']), glow: 3 },
      { e: [-2.6, -2.8, 1.6, 1], fill: '#FFFFFFAA' },
    ],
    extra: (i) => [{ k: 'hover', a: 10, p: 3, ph: rnd(i) }, { k: 'pulse', a: 0.12, p: 0.8, o: [0, 0], ph: rnd(i + 5) }],
  }),
);

const GLYPHS = [
  'M-4 -4L-8 0L-4 4M4 -4L8 0L4 4M1.6 -6L-1.6 6',
  'M-3 -7C-6 -7 -5 -2 -5 -1C-5 0 -7 0 -7 0C-7 0 -5 0 -5 1C-5 2 -6 7 -3 7M3 -7C6 -7 5 -2 5 -1C5 0 7 0 7 0C7 0 5 0 5 1C5 2 6 7 3 7',
  'M-5 -6L-1 0L-5 6M1 6H7',
  'M-3 -6L-5 6M3 -6L1 6M-6 -2H6M-6 2H6',
];
const code = fx(
  emitter({
    n: 14,
    box: [0, H + 10, W, 4],
    dx: 0,
    dy: -H - 30,
    p: 8,
    seed: 12,
    scale: [0.88, 1.63],
    sprite: (i) => [{ d: GLYPHS[i % GLYPHS.length], stroke: i % 3 ? '$1' : '$2', sw: 1.5, glow: 3 }],
    extra: (i) => [{ k: 'twinkle', p: 1.6, ph: rnd(i), min: 0.35 }, { k: 'hover', a: 5, p: 3, ph: rnd(i + 1) }],
  }),
);

const burst = (i: number): Node[] =>
  Array.from({ length: 12 }, (_, k): Node => {
    const a = (k / 12) * Math.PI * 2;
    return { d: `M${(Math.cos(a) * 6).toFixed(2)} ${(Math.sin(a) * 6).toFixed(2)}L${(Math.cos(a) * 22).toFixed(2)} ${(Math.sin(a) * 22).toFixed(2)}`, stroke: ['$1', '$2', '$3'][(k + i) % 3], sw: 1.6, glow: 3 };
  }).concat([{ c: [0, 0, 3], fill: '#FFFFFF', glow: 4 }]);
const fireworks = fx(
  Array.from({ length: 6 }, (_, i): Node => ({
    tf: [{ t: [30 + rnd(i * 3) * 240, 30 + rnd(i * 7) * 150] }, { s: [1 + rnd(i) * 0.6, 1 + rnd(i) * 0.6] }],
    a: [{ k: 'burst', p: 2.4 + rnd(i + 2) * 1.2, o: [0, 0], ph: rnd(i + 4) }],
    g: burst(i),
  })),
);

const flake = (): Node[] => {
  let d = '';
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    d += `M0 0L${(c * 8).toFixed(2)} ${(s * 8).toFixed(2)}`;
    for (const t of [4, 6]) {
      const bx = c * t;
      const by = s * t;
      for (const sg of [1, -1]) {
        const b = a + sg * 0.7;
        d += `M${bx.toFixed(2)} ${by.toFixed(2)}L${(bx + Math.cos(b) * 2.6).toFixed(2)} ${(by + Math.sin(b) * 2.6).toFixed(2)}`;
      }
    }
  }
  return [{ d, stroke: '#FFFFFF', sw: 1, glow: 2 }];
};
const snowflakes = fx(
  emitter({
    n: 14,
    box: [0, -12, W, 4],
    dx: 10,
    dy: H + 30,
    p: 10,
    seed: 14,
    scale: [0.63, 1.5],
    sprite: flake,
    extra: (i) => [{ k: 'spin', p: 6 + rnd(i) * 4, o: [0, 0] }, { k: 'hover', a: 10, p: 4, ph: rnd(i) }],
  }),
);

const rocket = (): Node[] => [
  { c: [0, 12, 5], fill: '#FFFFFF22', glow: 4 },
  { d: 'M0 -12C5.5 -7 5.5 3 3.6 7.5H-3.6C-5.5 3 -5.5 -7 0 -12Z', fill: lin(-5, 0, 5, 0, [0, '#FFFFFF'], [1, '#AEB9D0']), stroke: '#3A4260', sw: 0.6 },
  { c: [0, -3.5, 2], fill: '$1', stroke: '#3A4260', sw: 0.5 },
  { d: 'M-3.6 2.5L-8 9L-3.6 7.8ZM3.6 2.5L8 9L3.6 7.8Z', fill: '$2' },
  { a: [{ k: 'pulse', a: 0.3, p: 0.16, o: [0, 7.5] }], g: [{ d: 'M-2.6 8L0 17L2.6 8Z', fill: lin(0, 8, 0, 17, [0, '#FFF3B0'], [1, '#FF6A00']), glow: 3 }] },
];
const rockets = fx([
  ...emitter({ n: 6, box: [10, H + 20, W - 20, 4], dx: 0, dy: -H - 50, p: 6, seed: 16, scale: [1, 1.63], sprite: rocket, extra: (i) => [{ k: 'hover', a: 3, p: 1.2, ph: rnd(i) }] }),
  ...emitter({ n: 10, box: [0, 0, W, H], dx: 0, dy: 0, p: 3, seed: 18, scatter: true, sprite: (i) => [{ d: sparkle(0, 0, 3 + rnd(i) * 3), fill: '#FFFFFF', glow: 2 }], extra: (i) => [{ k: 'twinkle', p: 1.8, ph: rnd(i), min: 0 }] }),
]);

export const EFFECTS: Record<string, Illo> = { butterflies, coins, lanterns, leaves, hearts, code, fireworks, snowflakes, rockets };
