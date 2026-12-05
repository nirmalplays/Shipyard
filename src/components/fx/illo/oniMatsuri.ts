// Oni Matsuri bundle: a festival-night oni. Lacquer red, black lacquer, gold leaf, bone.
// Deco 120 x 120 (avatar circle at 60,60 r 35) · nameplate 360 x 64 · whole-card frame (top 320x230, side 320x80, bottom 320x160)
// · full-card effect 300 x 560 · cover 320 x 120.
import { arc, emitter, lin, mirror, Node, rad, rnd, sparkle, star, Illo } from './kit';

export const INK = '#24163A';
const O = {
  red: '#E23B4A', redLight: '#FF7A7A', redDeep: '#A51D3A', redDark: '#6E1030',
  lac: '#1E1530', lacLight: '#3A2C55', lacRim: '#5B4A82',
  gold: '#F2BE4E', goldLight: '#FFE9A6', goldDeep: '#B9822A',
  bone: '#FFF3DA', boneShade: '#E2C796',
  eye: '#FFE45C', eyeGlow: '#FFB23D',
  hair: '#2B1C45', hairLight: '#4A3570',
  paper: '#FFFDF6', paperShade: '#E9E1CF',
  rope: '#E8C98A', ropeShade: '#B8955A',
  maple: ['#FF8A3D', '#E8452C', '#B52A2A'] as const,
  ember: '#FFC86B',
};

const cel = (d: string, fill: Node['fill'], sw: number, g: Node[], ink = INK): Node => ({ d, fill, stroke: ink, sw, clip: d, g });
const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r), fill: col, glow: r * 0.9,
  a: [{ k: 'twinkle', p: 1.5 + rnd(i) * 1.6, ph: rnd(i + 9), min: 0.05 }, { k: 'pulse', a: 0.35, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});
const T = (x: number, y: number, s = 1, r = 0): Node['tf'] => [{ t: [x, y] }, ...(r ? [{ r }] : []), ...(s !== 1 ? [{ s: [s, s] as [number, number] }] : [])];

// ------------------------------------------------------------------ the oni mask (local coords, ~46 wide, 0,0 = face centre)
const FACE = 'M-17 -8C-17 -17 -10 -22 0 -22C10 -22 17 -17 17 -8C19.5 -4 20.5 1 18.5 5.5C17 13.5 10 20 0 20C-10 20 -17 13.5 -18.5 5.5C-20.5 1 -19.5 -4 -17 -8Z';
const HORN_L = 'M-12 -16C-17 -22 -21 -30 -19 -39C-13 -33 -8 -26 -5.5 -20Z';
/** Spiky wild mane: alternating long and short spikes from angle a0 to a1 (degrees). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- spare art helper, kept for upcoming pieces
function manePath(r1: number, r2: number, a0: number, a1: number, n: number, cy = -4) {
  let d = '';
  for (let i = 0; i <= n * 2; i++) {
    const a = ((a0 + ((a1 - a0) * i) / (n * 2)) * Math.PI) / 180;
    const r = i % 2 ? r2 + ((i * 37) % 5) : r1;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  }
  return d + 'L0 8Z';
}
/** Flame-tongue mane: each tongue curves and flicks to one side like fire. */
function flameMane(r1: number, r2: number, a0: number, a1: number, n: number, cy = -4) {
  const P = (a: number, r: number) => [Math.cos((a * Math.PI) / 180) * r, cy + Math.sin((a * Math.PI) / 180) * r];
  let d = '';
  const step = (a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const a = a0 + i * step;
    const [bx, by] = P(a, r1);
    const len = r2 + ((i * 53) % 7) - 3;
    const [tx, ty] = P(a + step * 0.75, len);
    const [cx, cy2] = P(a + step * 0.1, (r1 + len) * 0.62);
    const [ex, ey] = P(a + step, r1);
    const [c2x, c2y] = P(a + step * 0.95, (r1 + len) * 0.55);
    d += `${i ? 'L' : 'M'}${bx.toFixed(1)} ${by.toFixed(1)}Q${cx.toFixed(1)} ${cy2.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}Q${c2x.toFixed(1)} ${c2y.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }
  return d + 'L0 8Z';
}
const MANE = flameMane(17, 30, 150, 390, 9);
const MANE_HI = flameMane(15, 24, 175, 365, 7);

export function oniMask(seed = 0, glow = true, cords = false): Node[] {
  const horn = (flip: boolean): Node => {
    const n: Node = {
      g: [
        cel(HORN_L, O.bone, 1.7, [
          { d: 'M-19 -39C-15 -31 -11 -25 -7 -19L-5 -20C-8 -26 -13 -33 -19 -39Z', fill: O.boneShade },
          { d: 'M-16.5 -33C-15.5 -30 -13.5 -27 -11.5 -24.5', stroke: '#FFFFFF', sw: 1.3, op: 0.95 },
          { d: 'M-17.5 -31L-13 -32M-15.5 -27L-11 -28.5', stroke: O.boneShade, sw: 0.9 },
        ]),
        { d: 'M-15 -24C-13 -22 -9 -21 -6.5 -22.5L-8.5 -19C-11 -18 -14 -19 -15.5 -21Z', fill: O.gold, stroke: INK, sw: 1.1 },
      ],
    };
    return flip ? mirror(0, [n]) : n;
  };
  const cord = (flip: boolean): Node => {
    const n: Node = {
      a: [{ k: 'sway', a: 7, p: 2.6, o: [-17, 2], ph: seed + (flip ? 0.5 : 0) }],
      g: [
        { d: 'M-17 2C-23 6 -24 13 -21 20', stroke: INK, sw: 3.4 },
        { d: 'M-17 2C-23 6 -24 13 -21 20', stroke: O.red, sw: 2 },
        cel('M-21 19C-24 19 -25 22 -23.5 24H-18.5C-17 22 -18 19 -21 19Z', O.gold, 1, []),
        { d: 'M-23 24V30M-21 24V31M-19 24V30', stroke: O.red, sw: 1.1 },
      ],
    };
    return flip ? mirror(0, [n]) : n;
  };
  return [
    ...(cords ? [cord(false), cord(true)] : []),
    // wild spiky mane behind the mask, with lighter strands
    cel(MANE, O.hair, 1.7, [{ d: MANE_HI, fill: O.hairLight }, { d: flameMane(12, 19, 200, 340, 5), fill: O.hair }, { d: MANE, fill: 'none', stroke: O.eyeGlow, sw: 1.6, op: 0.55, tf: [{ t: [-1, -1] }] }]),
    horn(false),
    horn(true),
    // face, 3-tone cel shading, light from the top left
    cel(FACE, O.red, 2, [
      { d: 'M3 -22C13 -20 18 -13 18 -7C21 -2 21 3 19 7C17 15 10 20 0 20C8 15 11 8 11 -1C11 -10 8 -17 3 -22Z', fill: O.redDeep },
      { d: 'M-16 -9C-15 -17 -9 -20.5 -3 -21.5C-8 -18 -11 -14 -12.5 -8Z', fill: O.redLight },
      { e: [-9.5, -15.5, 2.4, 1.3], fill: '#FFFFFF', op: 0.9, tf: [{ r: -25, o: [-9.5, -15.5] }] },
      // cheek bulges catch the light
      { e: [-13.5, 3, 2.2, 1.4], fill: O.redLight, op: 0.8 },
    ]),
    // carved brow ridge
    cel('M-16 -9C-12 -14 -5 -13 -2 -7.5H2C5 -13 12 -14 16 -9C13 -7.5 8.5 -6.5 4.5 -3.5H-4.5C-8.5 -6.5 -13 -7.5 -16 -9Z', O.redDeep, 1.4, [
      { d: 'M-16 -9C-12 -14 -5 -13 -2 -7.5L-3 -7C-6 -11 -11 -11.5 -15 -8.5Z', fill: O.red },
    ]),
    { d: 'M-5 -16Q0 -18.5 5 -16M-3.5 -13Q0 -14.5 3.5 -13', stroke: O.redDark, sw: 1.1 },
    // eyes: bone white with glowing gold irises
    cel('M-12.5 -4Q-8 -8.5 -3.5 -3.8Q-8 -1 -12.5 -4Z', O.bone, 1.2, [{ d: 'M-12.5 -4Q-8 -8.5 -3.5 -3.8L-4 -5Q-8 -7.5 -12 -4.5Z', fill: O.boneShade }]),
    cel('M12.5 -4Q8 -8.5 3.5 -3.8Q8 -1 12.5 -4Z', O.bone, 1.2, [{ d: 'M12.5 -4Q8 -8.5 3.5 -3.8L4 -5Q8 -7.5 12 -4.5Z', fill: O.boneShade }]),
    {
      g: [
        { c: [-7.8, -4.3, 2], fill: O.eye, glow: glow ? 2.4 : 0 },
        { c: [7.8, -4.3, 2], fill: O.eye, glow: glow ? 2.4 : 0 },
        { e: [-7.8, -4.3, 0.7, 1.6], fill: INK },
        { e: [7.8, -4.3, 0.7, 1.6], fill: INK },
        { c: [-8.5, -5.2, 0.55], fill: '#FFFFFF' },
        { c: [7.1, -5.2, 0.55], fill: '#FFFFFF' },
      ],
      a: [{ k: 'twinkle', p: 3.2, ph: seed, min: 0.6 }],
    },
    // flared nose
    cel('M-2.5 -3C-3 0 -6.5 1.5 -5 4C-3.5 5.5 -1.5 4.5 0 3.8C1.5 4.5 3.5 5.5 5 4C6.5 1.5 3 0 2.5 -3Z', O.red, 1.2, [
      { d: 'M1 -3C3 0 6.5 1.5 5 4C3.5 5.5 1.5 4.5 0 3.8Z', fill: O.redDeep },
    ]),
    { e: [-2.6, 3.2, 1, 0.6], fill: INK },
    { e: [2.6, 3.2, 1, 0.6], fill: INK },
    // smile creases
    { d: 'M-6 2.5Q-10 4.5 -11.5 8M6 2.5Q10 4.5 11.5 8', stroke: O.redDark, sw: 1.1 },
    // wide open roaring mouth
    cel('M-12 7.5C-7 5.5 7 5.5 12 7.5C10.5 15 5.5 18.5 0 18.5C-5.5 18.5 -10.5 15 -12 7.5Z', O.redDark, 1.5, [
      { e: [0, 17, 6, 3.4], fill: '#C8384A' },
      { d: 'M-12 7.5C-7 5.5 7 5.5 12 7.5L11 9.5C6 8.6 -6 8.6 -11 9.5Z', fill: O.bone },
      { d: 'M-8 8.6V10M-4 8.3V9.7M0 8.2V9.6M4 8.3V9.7M8 8.6V10', stroke: O.boneShade, sw: 0.7 },
    ]),
    // tusks rising from the lower jaw, fangs dropping from the top
    { d: 'M-9.5 15.5L-8.2 6.5L-6 14.5Z', fill: O.bone, stroke: INK, sw: 1.1 },
    { d: 'M9.5 15.5L8.2 6.5L6 14.5Z', fill: O.bone, stroke: INK, sw: 1.1 },
    { d: 'M-5.5 8.8L-4.5 12.6L-3.3 8.8Z', fill: O.bone, stroke: INK, sw: 0.9 },
    { d: 'M5.5 8.8L4.5 12.6L3.3 8.8Z', fill: O.bone, stroke: INK, sw: 0.9 },
    // gold war paint
    { d: 'M-16 0.5L-11.5 2.2M-16.5 3.2L-12 4.6', stroke: O.gold, sw: 1.3 },
    { d: 'M16 0.5L11.5 2.2M16.5 3.2L12 4.6', stroke: O.gold, sw: 1.3 },
  ];
}

// ------------------------------------------------------------------ shared props
function lantern(x: number, y: number, s: number, i: number, cord = 10, paper = false): Node {
  const body = 'M-7 -9C-11 -6 -11 6 -7 9H7C11 6 11 -6 7 -9Z';
  const C = paper ? { b: '#FFF4D6', d: '#F2C979', l: '#FFFFFF', k: '#D9A24A', halo: '#FFD27A' } : { b: O.red, d: O.redDeep, l: O.redLight, k: O.redDark, halo: O.eyeGlow };
  return {
    tf: T(x, y, s),
    a: [{ k: 'sway', a: 5, p: 3 + rnd(i) * 1.5, o: [0, -9 - cord], ph: rnd(i + 2) }],
    g: [
      { d: `M0 ${-9 - cord}V-10`, stroke: INK, sw: 1.2 },
      ...(paper ? [{ c: [0, 0, 26], fill: rad(0, 0, 26, [0, '#FFD27A88'], [0.5, '#FFB23D33'], [1, '#FFB23D00']), a: [{ k: 'pulse', a: 0.08, p: 2.2, o: [0, 0] }] } as Node] : []),
      { c: [0, 0, 13], fill: C.halo, op: paper ? 0.45 : 0.22, glow: 6, a: [{ k: 'twinkle', p: 2.4, ph: rnd(i), min: 0.5 }] },
      cel(body, C.b, 1.5, [
        { d: 'M3 -9C7 -6 7 6 3 9H8C11 6 11 -6 8 -9Z', fill: C.d },
        { d: 'M-6 -7C-8 -3 -8 3 -6 7H-3C-5 3 -5 -3 -3 -7Z', fill: C.l, op: 0.9 },
        { d: 'M-10 -3H10M-10.5 3H10.5', stroke: C.k, sw: 0.9 },
      ]),
      { r: [-6, -12, 12, 3.5, 1.2], fill: paper ? O.gold : O.lac, stroke: INK, sw: 1.1 },
      { r: [-6, 8.5, 12, 3.5, 1.2], fill: paper ? O.gold : O.lac, stroke: INK, sw: 1.1 },
      { d: 'M-2 12V17M0 12V19M2 12V17', stroke: O.gold, sw: 1.1 },
      // kanji-ish mark, abstract
      { d: 'M-2.5 -3H2.5M0 -5V4M-2.5 2L2.5 2', stroke: paper ? O.red : O.goldLight, sw: 1, op: 0.95 },
    ],
  };
}

function mapleLeaf(i: number, s = 1): Node[] {
  const c = O.maple[i % 3];
  const d =
    'M0 -7L1.6 -3.2L4.6 -5L3.8 -1.3L7.2 -1.6L4.6 1.2L5.8 2.6L1.8 2.4L1 6.4L0 4.6L-1 6.4L-1.8 2.4L-5.8 2.6L-4.6 1.2L-7.2 -1.6L-3.8 -1.3L-4.6 -5L-1.6 -3.2Z';
  return [{ tf: s !== 1 ? [{ s: [s, s] }] : undefined, g: [{ d, fill: c, stroke: INK, sw: 0.8 }, { d: 'M0 6V-3', stroke: '#7A1E1E', sw: 0.6, op: 0.8 }] }];
}

function shide(x: number, y: number, s: number, i: number): Node {
  // zig-zag paper streamer
  const d = 'M-2.5 0H2.5V4L5 4V9L2 9V14L4.5 14V19L-0.5 19V14L-3 14V9L0 9V4H-2.5Z';
  return {
    tf: T(x, y, s),
    a: [{ k: 'sway', a: 6, p: 2.6 + rnd(i) * 1.2, o: [0, 0], ph: rnd(i + 5) }],
    g: [cel(d, O.paper, 0.9, [{ d: 'M0 4H5V9H2V14H4.5V19H2Z', fill: O.paperShade }])],
  };
}

/** A sagging twisted straw rope (shimenawa) from (x0,y0) to (x1,y1) with sag. */
function rope(x0: number, y0: number, x1: number, y1: number, sag: number, w = 5): Node[] {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 + sag;
  const d = `M${x0} ${y0}Q${mx} ${my + sag} ${x1} ${y1}`;
  const twists: Node[] = [];
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (my + sag) + t * t * y1;
    twists.push({ d: `M${x - 1.6} ${y - w / 2 + 0.4}L${x + 1.6} ${y + w / 2 - 0.4}`, stroke: O.ropeShade, sw: 1.1 });
  }
  return [
    { d, stroke: INK, sw: w + 2.4, fill: 'none' },
    { d, stroke: O.rope, sw: w, fill: 'none' },
    { d, stroke: '#FFF6D8', sw: w * 0.25, fill: 'none', op: 0.7, tf: [{ t: [0, -w * 0.2] }] },
    ...twists,
  ];
}

/** Festival taiko drum on its side: lacquer barrel, gold tacks, a drum head with the three-comma tomoe swirl. */
function taiko(x: number, y: number, s: number): Node {
  const tomoe = (rot: number): Node => ({ tf: [{ r: rot, o: [0, 0] }], g: [{ d: 'M0 -9.5C5 -9.5 7 -5 4.6 -2.2C2.8 -0.2 -0.4 -0.6 -1.2 -3C-2 -5.5 0.2 -7.2 2 -6.6C-0.5 -8 -3.4 -7.4 -5 -5.6C-3.4 -8.4 -1.6 -9.5 0 -9.5Z', fill: O.redDark }] });
  return {
    tf: [{ t: [x, y] }, { s: [s, s] }],
    g: [
      { e: [0, 19, 24, 3.5], fill: '#000000', op: 0.3 },
      // barrel
      cel('M-22 -16C-26 -6 -26 6 -22 16H22C26 6 26 -6 22 -16Z', lin(-24, 0, 24, 0, [0, O.redDeep], [0.35, O.red], [0.65, O.redLight], [1, O.redDeep]), 1.8, [
        { d: 'M-22 -16C-26 -6 -26 6 -22 16H-16C-19 6 -19 -6 -16 -16Z', fill: O.redDark, op: 0.6 },
        { d: 'M6 -16C9 -6 9 6 6 16', stroke: '#FFFFFF', sw: 1.4, op: 0.35 },
      ]),
      ...[-15, 15].map((yy): Node => ({ d: `M-23 ${yy}H23`, stroke: O.lac, sw: 3.2 })),
      ...[-18, -9, 0, 9, 18].flatMap((xx): Node[] => [{ c: [xx, -15, 1.3], fill: O.gold, stroke: INK, sw: 0.6 }, { c: [xx, 15, 1.3], fill: O.gold, stroke: INK, sw: 0.6 }]),
      // drum head facing us, with the tomoe swirl
      // crossed bachi drumsticks behind the head
      ...[-32, 32].map((r): Node => ({ tf: [{ r, o: [0, -2] }], g: [cel('M-1.6 -26H1.6V6H-1.6Z', '#D9A56A', 1.2, [{ d: 'M0.4 -26H1.6V6H0.4Z', fill: '#A8763E' }]), { c: [0, -27, 3], fill: '#D9A56A', stroke: INK, sw: 1.2 }] })),
      cel('M0 -11.5A11.5 11.5 0 1 1 0 11.5A11.5 11.5 0 1 1 0 -11.5Z', O.bone, 1.6, [
        { c: [3.5, 3.5, 11], fill: O.boneShade },
        { c: [1.2, 1.2, 10.2], fill: O.bone },
        { e: [-5, -6, 3.4, 1.8], fill: '#FFFFFF', tf: [{ r: -35, o: [-5, -6] }] },
      ]),
      { c: [0, 0, 9.6], fill: 'none', stroke: O.boneShade, sw: 1 },
      { g: [tomoe(0), tomoe(120), tomoe(240)], a: [{ k: 'spin', p: 12, o: [0, 0] }] },
      { e: [-4, -5, 2.2, 1.2], fill: '#FFFFFF', op: 0.8 },
      // lacquer stand
      cel('M-20 16L-26 26H-18L-14 18ZM20 16L26 26H18L14 18Z', O.lac, 1.4, []),
      { d: 'M-24 25H24', stroke: INK, sw: 3 },
      { d: 'M-24 25H24', stroke: O.gold, sw: 1.4 },
    ],
  };
}

/** Kitsune-bi: a blue-white foxfire wisp. */
function foxfire(): Node[] {
  // three flickering tongues, so it reads as fire, not a water drop
  const d = 'M0 7C-6 7 -8 2 -6 -3C-5 -5 -4 -6 -4.5 -10C-2 -8 -1.5 -7 -1 -6C-0.5 -9 1 -12 0.5 -15C3 -11 4 -9 3.6 -6.5C4.6 -7.5 5.4 -8.5 5.6 -10.5C7.6 -6 8 -2 6.4 2C5.4 5 3 7 0 7Z';
  return [
    { c: [0, 0, 9], fill: rad(0, 0, 9, [0, '#9FE7FF66'], [1, '#9FE7FF00']) },
    { d, fill: '#BFF2FF', stroke: '#3F8FE0', sw: 1.2, glow: 4, a: [{ k: 'flap', a: 0.18, p: 0.5, o: [0, 7] }] },
    { d: 'M0 4C-2.4 4 -3 1 -2 -1C-1 -3 0 -4 0 -6C1.4 -4 2.6 -2.6 2.4 0C2.4 2.4 1.4 4 0 4Z', fill: '#FFFFFF' },
  ];
}

// ================================================================== AVATAR DECORATION
export function oniDeco(): Illo {
  const embers = emitter({
    n: 6, box: [96, 70, 18, 30], dx: -4, dy: -40, p: 3.4, seed: 3, scale: [0.6, 1.3],
    sprite: (i) => [{ c: [0, 0, 1.4], fill: i % 3 ? O.ember : O.eyeGlow, glow: 2.4 }],
    extra: (i) => [{ k: 'hover', a: 3, p: 1.6 + rnd(i), ph: rnd(i + 1) }],
  });
  return {
    vb: [120, 120],
    nodes: [
      // lacquer ring with gold rims
      // Drawn as a thick stroke (not a filled ring with a hole) so the avatar always shows through, in Skia and SVG.
      { c: [60, 60, 39], stroke: INK, sw: 7.6, fill: 'none' },
      { c: [60, 60, 39], stroke: lin(20, 20, 100, 100, [0, O.lacLight], [0.5, O.lac], [1, '#120C1E']), sw: 4.8, fill: 'none' },
      { d: arc(60, 60, 39, -100, 105), stroke: INK, sw: 7.6 },
      { d: arc(60, 60, 39, -100, 105), stroke: O.redDeep, sw: 5.4 },
      { d: arc(60, 60, 39.8, -60, 60), stroke: O.red, sw: 2, op: 0.9 },
      { c: [60, 60, 42.6], stroke: O.gold, sw: 1.5, fill: 'none' },
      { c: [60, 60, 35.6], stroke: O.gold, sw: 1.3, fill: 'none' },
      { d: arc(60, 60, 40.5, 200, 330), stroke: O.goldLight, sw: 1.2, op: 0.9 },
      { c: [60, 60, 36.2], stroke: O.goldDeep, sw: 1, fill: 'none' },
      // gold studs around the ring
      ...[30, 75, 120, 165, 255].map((deg, i): Node => {
        const a = (deg * Math.PI) / 180;
        return { c: [60 + Math.cos(a) * 39, 60 + Math.sin(a) * 39, 2], fill: O.gold, stroke: INK, sw: 0.8, a: [{ k: 'twinkle', p: 2.8, ph: i * 0.2, min: 0.7 }] };
      }),
      // red cord binding, lower left
      { d: arc(60, 60, 39, 118, 168), stroke: INK, sw: 7.4 },
      { d: arc(60, 60, 39, 118, 168), stroke: O.red, sw: 5 },
      ...[124, 132, 140, 148, 156, 163].map((deg): Node => {
        const a = (deg * Math.PI) / 180;
        const x = 60 + Math.cos(a) * 39;
        const y = 60 + Math.sin(a) * 39;
        return { d: `M${x - 1.8} ${y - 1.8}L${x + 1.8} ${y + 1.8}`, stroke: O.redDeep, sw: 1.1 };
      }),
      // hanging tassel with a gold bell (sways)
      {
        a: [{ k: 'sway', a: 9, p: 2.4, o: [27, 86] }],
        g: [
          { d: 'M27 86C25 92 25 97 26 101', stroke: INK, sw: 3 },
          { d: 'M27 86C25 92 25 97 26 101', stroke: O.red, sw: 1.8 },
          cel('M26 100C22 100 21 104 22 107H30C31 104 30 100 26 100Z', O.gold, 1.2, [{ d: 'M27 100C30 101 31 104 30 107H27Z', fill: O.goldDeep }, { c: [24, 102.5, 0.9], fill: '#FFFFFF' }]),
          { d: 'M23 107V114M25 107V116M27 107V116M29 107V114', stroke: O.red, sw: 1.2 },
          { d: 'M22 108H30', stroke: INK, sw: 1 },
        ],
      },
      // little maple sprig, lower right
      { tf: [{ t: [97, 92] }, { r: 20 }], a: [{ k: 'sway', a: 6, p: 3.1, o: [0, 0] }], g: [...mapleLeaf(1, 0.9)] },
      { tf: [{ t: [104, 84] }, { r: -15 }], a: [{ k: 'sway', a: 7, p: 2.7, o: [0, 0], ph: 0.3 }], g: [...mapleLeaf(0, 0.7)] },
      // embers rising behind the mask
      ...embers,
      // HERO: the oni mask, top right, horns breaking out of the ring
      { tf: [{ t: [97, 30] }, { r: 18 }, { s: [0.76, 0.76] }], a: [{ k: 'bob', a: 1.2, p: 3 }], g: oniMask(0.1) },
      tw(16, 24, 3, O.goldLight, 1),
      tw(108, 60, 2.4, O.goldLight, 2),
    ],
  };
}

// ================================================================== NAMEPLATE (360 x 64)
export function oniPlate(): Illo {
  return {
    vb: [360, 64],
    fit: 'slice',
    anchor: 'mid',
    bg: lin(0, 0, 360, 0, [0, '#140E22'], [0.55, '#1E1430'], [0.8, '#4A1530'], [1, '#7A1830']),
    nodes: [
      // faint seigaiha waves on the calm left side
      ...[0, 1, 2, 3, 4, 5, 6].map((i): Node => ({ d: arc(30 + i * 34, 70, 18, 180, 360), stroke: '#FFFFFF', sw: 1, op: 0.05 })),
      ...[0, 1, 2, 3, 4, 5].map((i): Node => ({ d: arc(47 + i * 34, 76, 18, 180, 360), stroke: '#FFFFFF', sw: 1, op: 0.04 })),
      // red glow behind the hero
      { c: [312, 32, 46], fill: rad(312, 32, 46, [0, '#FF6A4D66'], [1, '#FF6A4D00']) },
      // shimenawa across the top right with paper streamers
      // short lacquer post the rope is tied to
      cel('M219 -2H227V66H219Z', lin(219, 0, 227, 0, [0, O.red], [1, O.redDeep]), 1.4, [{ d: 'M219 46H227V66H219Z', fill: O.lac }]),
      { d: 'M218 4H228', stroke: O.gold, sw: 2 },
      ...rope(223, 6, 362, 6, 4, 4.4),
      // cords holding the mask up on the rope
      { d: 'M296 10L300 20M318 11L314 21', stroke: INK, sw: 2.6 },
      { d: 'M296 10L300 20M318 11L314 21', stroke: O.red, sw: 1.4 },
      shide(262, 6, 0.75, 1),
      shide(345, 8, 0.7, 2),
      // lantern hanging at the far right edge
      lantern(244, 34, 0.9, 3, 16),
      // the hero mask, big and tilted
      { tf: [{ t: [307, 40] }, { r: -6 }, { s: [0.9, 0.9] }], a: [{ k: 'sway', a: 3, p: 3.2, o: [0, -26] }], g: oniMask(0.4) },
      // maple leaves drifting across
      ...emitter({
        n: 6, box: [200, -6, 140, 20], dx: -70, dy: 60, p: 4.6, seed: 5, scale: [0.55, 0.9],
        sprite: (i) => mapleLeaf(i),
        extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
      }),
      tw(276, 50, 2.4, O.goldLight, 4),
      tw(352, 44, 2, O.goldLight, 5),
    ],
  };
}

// ================================================================== WHOLE-CARD FRAME
// top piece: a torii lintel across the card's top edge, the oni crowning the centre, rope and streamers.
export function oniFrameTop(): Illo {
  const kasagi = 'M-4 56C40 62 110 64 160 64C210 64 280 62 324 56L320 66C280 71 210 73 160 73C110 73 40 71 0 66Z';
  const nuki = 'M6 70H314V80H6Z';
  return {
    vb: [320, 230],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // lantern glow halos behind
      { c: [24, 104, 20], fill: rad(24, 104, 20, [0, '#FFB23D55'], [1, '#FFB23D00']) },
      { c: [296, 104, 20], fill: rad(296, 104, 20, [0, '#FFB23D55'], [1, '#FFB23D00']) },
      // pillars running down the card edges from the beam (the side tiles continue them)
      ...[10, 310].map((x): Node => cel(`M${x - 8} 76H${x + 8}V230H${x - 8}Z`, lin(x - 8, 0, x + 8, 0, [0, O.redLight], [0.4, O.red], [1, O.redDeep]), 1.9, [{ d: `M${x + 3} 76H${x + 8}V230H${x + 3}Z`, fill: O.redDark, op: 0.5 }, { d: `M${x - 5} 80V230`, stroke: '#FFB0A8', sw: 1.4, op: 0.7 }])),
      // black lacquer lintel (kasagi) with upturned ends, gold edge
      cel(kasagi, lin(0, 56, 0, 73, [0, O.lacLight], [1, O.lac]), 2, [
        { d: 'M-4 56C40 62 110 64 160 64C210 64 280 62 324 56L323 59C280 65 210 67 160 67C110 67 40 65 -3 59Z', fill: O.lacRim },
      ]),
      { d: 'M0 66C40 71 110 73 160 73C210 73 280 71 320 66', stroke: O.gold, sw: 1.6 },
      // red tie beam (nuki) sitting on the card edge
      cel(nuki, O.red, 1.8, [{ d: 'M6 76H314V80H6Z', fill: O.redDeep }, { d: 'M6 70H314V72H6Z', fill: O.redLight, op: 0.8 }]),
      // gold caps where the beam meets the card corners
      ...[10, 310].map((x): Node => cel(`M${x - 7} 68H${x + 7}V82H${x - 7}Z`, O.gold, 1.4, [{ d: `M${x} 68H${x + 7}V82H${x}Z`, fill: O.goldDeep }])),
      // sagging ropes with paper streamers, from the corners to the centre
      ...rope(14, 82, 128, 80, 6),
      ...rope(192, 80, 306, 82, 6),
      shide(46, 90, 0.85, 1),
      shide(84, 92, 0.85, 2),
      shide(236, 92, 0.85, 3),
      shide(274, 90, 0.85, 4),
      // breakout details mid-rail: a rope loop with paper streamers wrapped round the left pillar, a lantern off the right
      ...rope(1, 150, 21, 158, 2, 4),
      ...rope(1, 158, 21, 150, -2, 4),
      shide(12, 158, 0.8, 21),
      cel('M300 172H320V184H300Z', O.lac, 1.4, []),
      { d: 'M300 173H320M300 183H320', stroke: O.gold, sw: 1.2 },
      lantern(318, 206, 1.2, 22, 10),
      // corner lanterns hanging off the beam ends, below the beam at the sides (away from the avatar)
      lantern(24, 106, 1.15, 5, 14),
      lantern(296, 106, 1.15, 6, 14),
      // HERO: a festival taiko drum sitting on the lintel, the tomoe swirl turning slowly
      taiko(160, 27, 1.48),
      // maple sprigs flanking the mask
      { tf: [{ t: [124, 50] }, { r: -30 }], a: [{ k: 'sway', a: 6, p: 3, o: [0, 6] }], g: mapleLeaf(0, 1.4) },
      { tf: [{ t: [112, 56] }, { r: -60 }], a: [{ k: 'sway', a: 6, p: 3.4, o: [0, 6], ph: 0.4 }], g: mapleLeaf(1, 1.1) },
      { tf: [{ t: [196, 50] }, { r: 30 }], a: [{ k: 'sway', a: 6, p: 3.2, o: [0, 6], ph: 0.2 }], g: mapleLeaf(2, 1.4) },
      { tf: [{ t: [208, 56] }, { r: 60 }], a: [{ k: 'sway', a: 6, p: 2.9, o: [0, 6], ph: 0.7 }], g: mapleLeaf(0, 1.1) },
      tw(98, 30, 3.2, O.goldLight, 7),
      tw(226, 24, 2.6, O.goldLight, 8),
      tw(148, 8, 2.2, O.goldLight, 9),
    ],
  };
}

// side rail tile: black lacquer pillars on both card edges with gold bands and a red cord wrap.
export function oniFrameSide(): Illo {
  const pillar = (x: number): Node[] => [
    cel(`M${x - 8} 0H${x + 8}V80H${x - 8}Z`, lin(x - 8, 0, x + 8, 0, [0, O.redLight], [0.4, O.red], [1, O.redDeep]), 1.9, [
      { d: `M${x + 3} 0H${x + 8}V80H${x + 3}Z`, fill: O.redDark, op: 0.5 },
      { d: `M${x - 5} 0V80`, stroke: '#FFB0A8', sw: 1.4, op: 0.7 },
    ]),
    // gold-capped lacquer band with a red cord wrap
    cel(`M${x - 9} 30H${x + 9}V50H${x - 9}Z`, O.lac, 1.6, [{ d: `M${x + 3} 30H${x + 9}V50H${x + 3}Z`, fill: '#0E0918' }]),
    { d: `M${x - 9} 31H${x + 9}M${x - 9} 49H${x + 9}`, stroke: O.gold, sw: 1.4 },
    ...[35, 40, 45].map((y): Node => ({ d: `M${x - 9} ${y}L${x + 9} ${y + 2.5}`, stroke: O.red, sw: 1.6 })),
  ];
  return { vb: [320, 80], fit: 'meet', anchor: 'top', nodes: [...pillar(10), ...pillar(310)] };
}

// bottom piece: pillars land in gold-capped stone bases, fallen maple leaves, a tiny daruma for a second look.
export function oniFrameBottom(): Illo {
  const base = (x: number): Node[] => [
    cel(`M${x - 8} 0H${x + 8}V96H${x - 8}Z`, lin(x - 8, 0, x + 8, 0, [0, O.redLight], [0.4, O.red], [1, O.redDeep]), 1.9, [{ d: `M${x + 3} 0H${x + 8}V96H${x + 3}Z`, fill: O.redDark, op: 0.5 }, { d: `M${x - 9} 70H${x + 9}V92H${x - 9}Z`, fill: O.lac }]),
    cel(`M${x - 11} 92H${x + 11}L${x + 13} 106H${x - 13}Z`, O.gold, 1.6, [{ d: `M${x + 2} 92H${x + 11}L${x + 13} 106H${x + 2}Z`, fill: O.goldDeep }, { d: `M${x - 10} 94H${x + 10}`, stroke: O.goldLight, sw: 1 }]),
    cel(`M${x - 15} 104H${x + 15}V112H${x - 15}Z`, '#4A3A5E', 1.6, [{ d: `M${x + 3} 104H${x + 15}V112H${x + 3}Z`, fill: '#33264A' }]),
  ];
  const daruma: Node = {
    tf: [{ t: [286, 100] }],
    a: [{ k: 'sway', a: 8, p: 2.2, o: [0, 9] }],
    g: [
      cel('M0 -11C7 -11 10 -5 10 1C10 7 6 10 0 10C-6 10 -10 7 -10 1C-10 -5 -7 -11 0 -11Z', O.red, 1.5, [
        { d: 'M4 -10C9 -7 11 -1 10 4C9 8 5 10 0 10C5 7 7 2 6 -3C5 -6 4 -8 4 -10Z', fill: O.redDeep },
        { e: [-4, -6, 2, 1.2], fill: '#FFFFFF', op: 0.7 },
      ]),
      { d: 'M-6 -4C-6 -8 6 -8 6 -4C6 1 -6 1 -6 -4Z', fill: O.bone, stroke: INK, sw: 1 },
      { c: [-2.5, -4, 1.6], fill: INK },
      // one eye left blank: the wish is not granted yet
      { c: [2.5, -4, 1.6], fill: 'none', stroke: INK, sw: 0.8 },
      { d: 'M-5 4Q0 7 5 4', stroke: O.gold, sw: 1.4 },
    ],
  };
  return {
    vb: [320, 160],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // bottom beam along the card's bottom edge (y 90)
      cel('M2 86H318V96H2Z', O.red, 1.8, [{ d: 'M2 92H318V96H2Z', fill: O.redDeep }, { d: 'M2 86H318V88H2Z', fill: O.redLight, op: 0.8 }]),
      { d: 'M2 96H318', stroke: O.gold, sw: 1.4 },
      ...base(10),
      ...base(310),
      // fallen leaves heaped at the corners
      ...[
        [28, 100, 0, 30], [40, 104, 1, -20], [52, 100, 2, 60], [34, 108, 2, -50], [264, 104, 0, 15], [252, 100, 1, -40], [272, 110, 2, 70],
      ].map(([x, y, c, r], i): Node => ({ tf: [{ t: [x, y] }, { r }], a: [{ k: 'sway', a: 4, p: 3 + rnd(i), o: [0, 0], ph: rnd(i) }], g: mapleLeaf(c, 1) })),
      daruma,
      // a gold coin tucked in the leaves
      { tf: [{ t: [64, 106] }], a: [{ k: 'flip', p: 3.6, o: [0, 0] }], g: [cel('M0 -4.5A4.5 4.5 0 1 1 0 4.5A4.5 4.5 0 1 1 0 -4.5Z', O.gold, 1.2, [{ d: 'M-1.5 -1.5H1.5V1.5H-1.5Z', fill: O.goldDeep }])] },
      tw(80, 98, 2.4, O.goldLight, 11),
      tw(232, 102, 2.2, O.goldLight, 12),
    ],
  };
}

// ================================================================== FULL-CARD EFFECT (300 x 560)
export function oniEffect(): Illo {
  const bigLantern = (x: number, s0: number, ph: number, i: number, y0 = -50, dy = 640): Node => ({
    a: [{ k: 'drift', dx: 0, dy, p: 14, ph }],
    g: [{ tf: [{ t: [x, y0] }], a: [{ k: 'sway', a: 6, p: 3.2, o: [0, -20], ph: rnd(i) }], g: [{ tf: [{ s: [s0, s0] }], g: [lantern(0, 0, 1, i, 8, true)] }] }],
  });
  return {
    vb: [300, 560],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // HERO: big glowing paper lanterns floating down the side margins (away from the name and bio)
      bigLantern(250, 2.8, 0, 1, -50, 540),
      bigLantern(70, 1.25, 0.5, 2, 340, 260),
      // foxfire wisps orbiting the hero lantern as it drifts
      { a: [{ k: 'drift', dx: 0, dy: 540, p: 14 }], g: [{ tf: [{ t: [250, -50] }], g: [0, 1, 2, 3].map((k): Node => ({ a: [{ k: 'spin', p: 5, o: [0, 0], ph: k / 4 }], g: [{ tf: [{ t: [34, 0] }, { s: [0.9 + k * 0.15, 0.9 + k * 0.15] }], a: [{ k: 'spin', p: 5, o: [0, 0], dir: -1, ph: k / 4 }], g: foxfire() }] })) }] },
      // kitsune-bi foxfire wisps weaving up the edges
      ...emitter({
        n: 4, box: [268, 560, 20, 20], dx: 0, dy: -560, p: 10, seed: 31, scale: [0.9, 1.5],
        sprite: () => foxfire(), extra: (i) => [{ k: 'hover', a: 10, p: 2.6 + rnd(i), ph: rnd(i) }],
      }),
      // maple leaves in three sizes tumbling across
      ...emitter({
        n: 8, box: [30, 330, 250, 20], dx: 30, dy: 260, p: 8, seed: 11, scale: [0.9, 1.2],
        sprite: (i) => mapleLeaf(i, [1, 1.7, 2.5][i % 3]),
        extra: (i) => [{ k: 'spin', p: 2.6 + rnd(i) * 2.4, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 10, p: 2.2 + rnd(i + 4), ph: rnd(i) }],
      }),
      // leaves streaming down the very edges past the name and bio
      ...emitter({
        n: 6, box: [-12, -20, 22, 30], dx: 6, dy: 600, p: 9, seed: 13, scale: [0.9, 1.2],
        sprite: (i) => mapleLeaf(i, [1, 1.6, 2.2][i % 3]),
        extra: (i) => [{ k: 'spin', p: 2.6 + rnd(i) * 2.4, o: [0, 0], dir: i % 2 ? 1 : -1 }],
      }),
      ...emitter({
        n: 10, box: [0, 540, 300, 30], dx: 0, dy: -220, p: 6, seed: 21, scale: [0.7, 1.4],
        sprite: (i) => [{ c: [0, 0, 1.6], fill: i % 2 ? O.ember : O.eyeGlow, glow: 3 }],
        extra: (i) => [{ k: 'hover', a: 6, p: 1.8 + rnd(i), ph: rnd(i + 2) }],
      }),
    ],
  };
}

// ================================================================== PROFILE COVER (320 x 120)
export function oniCover(): Illo {
  const tori = 'M58 34C80 38 120 39 140 39C160 39 200 38 222 34L220 42C200 45 160 46 140 46C120 46 80 45 60 42Z';
  return {
    vb: [320, 120],
    fit: 'slice',
    anchor: 'bottom',
    bg: lin(0, 0, 0, 120, [0, '#1A1030'], [0.55, '#3A1840'], [1, '#7A2238']),
    nodes: [
      // big moon
      { c: [244, 40, 34], fill: rad(244, 40, 50, [0, '#FFE9B8'], [0.62, '#FFD27A'], [0.63, '#FFD27A00'], [1, '#FFD27A00']) },
      { c: [244, 40, 30], fill: '#FFE3A1', stroke: INK, sw: 1.4 },
      { c: [234, 32, 5], fill: '#F5C66F', op: 0.7 },
      { c: [254, 50, 3.5], fill: '#F5C66F', op: 0.7 },
      { c: [244, 40, 46], fill: rad(244, 40, 60, [0, '#FFD27A33'], [1, '#FFD27A00']) },
      // distant mountains
      { d: 'M0 92L40 70L70 84L110 58L150 80L190 66L230 84L270 64L320 80V120H0Z', fill: '#2A1438', stroke: INK, sw: 1.2 },
      { d: 'M0 100L50 86L90 96L140 82L190 94L240 84L290 96L320 90V120H0Z', fill: '#3E1A44' },
      // torii silhouette, offset left
      cel(tori, O.red, 2.4, [{ d: 'M58 34C80 38 120 39 140 39C160 39 200 38 222 34L221 37C200 41 160 42 140 42C120 42 80 41 59 37Z', fill: O.redLight, op: 0.7 }]),
      cel('M70 49H210V57H70Z', O.red, 2, [{ d: 'M72 54H208V56H72Z', fill: O.redDeep }]),
      cel('M82 44H96V120H82Z', O.red, 2, [{ d: 'M90 44H96V120H90Z', fill: O.redDeep }, { d: 'M82 100H96V120H82Z', fill: O.lac }]),
      cel('M184 44H198V120H184Z', O.red, 2, [{ d: 'M192 44H198V120H192Z', fill: O.redDeep }, { d: 'M184 100H198V120H184Z', fill: O.lac }]),
      // string of festival lanterns across the scene
      ...rope(-4, 66, 324, 62, 10, 2.4),
      ...([[22, 0.7], [44, 0.45], [104, 0.6], [150, 0.5], [214, 0.75], [252, 0.5]] as [number, number][]).map(([x, sc], i) => lantern(x, 76 + Math.sin((x / 324) * Math.PI) * 10, sc, 40 + i, 6)),
      // big lantern right up front
      lantern(292, 74, 1.45, 47, 8),
      // a black cat sitting on the torii beam (story detail), tail swishing
      { tf: [{ t: [176, 34] }, { s: [2, 2] }], g: [
        { d: 'M-5 0C-6 -6 -4 -11 0 -11C4 -11 6 -6 5 0Z', fill: '#140C20', stroke: INK, sw: 1 },
        { d: 'M-3.6 -10L-3 -14.5L-0.6 -11ZM3.6 -10L3 -14.5L0.6 -11Z', fill: '#140C20' },
        { c: [-1.6, -8, 0.9], fill: O.eye, glow: 1.6 }, { c: [1.6, -8, 0.9], fill: O.eye, glow: 1.6 },
        { a: [{ k: 'sway', a: 14, p: 2.2, o: [4, -1] }], g: [{ d: 'M4 -1C9 -1 10 -6 8 -9', stroke: '#140C20', sw: 1.8 }] },
      ] },
      // fireflies / embers
      ...emitter({
        n: 10, box: [0, 70, 320, 50], dx: 0, dy: -60, p: 5, seed: 7, scale: [0.6, 1.1],
        sprite: () => [{ c: [0, 0, 1.4], fill: O.ember, glow: 2.6 }],
        extra: (i) => [{ k: 'hover', a: 5, p: 2 + rnd(i), ph: rnd(i) }],
      }),
      tw(40, 20, 2.4, '#FFFFFF', 50),
      tw(120, 12, 1.8, '#FFFFFF', 51),
      tw(300, 18, 2, '#FFFFFF', 52),
      { d: star(170, 22, 1.6, 0.7), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 2.2 }] },
    ],
  };
}
