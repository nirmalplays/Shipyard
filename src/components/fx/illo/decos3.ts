// Avatar decorations, set 3. View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// One chunky character per item breaking out of the ring, bold dark outline, cel shading cut to the
// silhouette, small story details. Original designs.
import { arc, blossom, heart, Illo, leaf, lin, Node, pixels, rad, sparkle, star } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.4, ph, min: 0.25 }, { k: 'pulse', a: 0.3, p: 2.4, o: [x, y], ph }],
});

// ================================================================ ghost buddy
const GHOST = 'M-15 1C-15 -11 -8 -18 0 -18C9 -18 15 -11 15 1V12C15 15.5 12 16.5 9.5 14.2C7.5 12.4 5.5 12.6 4.4 15.2C2.8 18.6 -1.4 18.6 -2.6 15.2C-3.8 12.4 -6.2 12.2 -8 14.4C-10.4 17.2 -15 16 -15 12Z';
// Bat with scalloped wings, wing bones, a lighter underside, fangs and bright eyes.
const BAT_WING = 'M-1 -1C-4 -6 -9 -8.4 -14.6 -6.6C-13.6 -4.2 -13.2 -2 -13.6 0.8Q-11.6 -1.4 -9.6 0.6Q-8.4 -1.8 -6.2 1.6Q-4.4 -0.6 -1.6 2.2Z';
const batWing = (): Node[] => [
  {
    clip: BAT_WING,
    g: [
      { d: BAT_WING, fill: '#4A3478' },
      { d: 'M-16 -2.6C-11 -3.4 -6 -1.6 -1 0.4V4H-16Z', fill: '#8E74E6' },
      { d: 'M-12 -6.4C-8 -7.4 -4.6 -5.6 -2.4 -3', stroke: '#7B5CC8', sw: 1, cap: 'round' },
    ],
  },
  { d: BAT_WING, stroke: OUT, sw: 1.4 },
  { d: 'M-1.6 -1L-13.6 0.6M-1.6 -1L-9.6 0.4M-1.6 -1L-6.2 1.4', stroke: '#2A1A4A', sw: 0.6, cap: 'round' },
];
const bat = (x: number, y: number, s: number, ph: number, rot = 0): Node => ({
  tf: [{ t: [x, y] }, { r: rot }, { s: [s, s] }],
  a: [{ k: 'bob', a: 1.4, p: 1.8, ph }, { k: 'hover', a: 1.2, p: 3.6, ph }],
  g: [
    {
      a: [{ k: 'flap', a: 0.5, p: 0.55, o: [0, 0], ph }],
      g: [...batWing(), { tf: [{ s: [-1, 1] }], g: batWing() }],
    },
    { d: 'M-2.8 -2.4L-2.8 -6.6L-0.8 -3.8H0.8L2.8 -6.6L2.8 -2.4', fill: '#3A2862', stroke: OUT, sw: 1.1 },
    { e: [0, 0.2, 3.4, 3.8], fill: rad(-1.2, -1.4, 4.6, [0, '#8A6AD6'], [1, '#33225A']), stroke: OUT, sw: 1.2 },
    { e: [-1.3, -0.6, 0.95, 1.05], fill: '#FFE14A', glow: 1.2 },
    { e: [1.3, -0.6, 0.95, 1.05], fill: '#FFE14A', glow: 1.2 },
    { c: [-1.1, -0.9, 0.3], fill: '#FFFFFF' },
    { c: [1.5, -0.9, 0.3], fill: '#FFFFFF' },
    { d: 'M-1 1.6L-0.6 2.8L-0.2 1.6ZM0.2 1.6L0.6 2.8L1 1.6Z', fill: '#FFFFFF', stroke: OUT, sw: 0.3 },
  ],
});
const tinyStar = (x: number, y: number, r: number, ph: number, col: string): Node => ({
  a: [{ k: 'twinkle', p: 2.8, ph, min: 0.55 }, { k: 'pulse', a: 0.12, p: 2.8, o: [x, y], ph }],
  g: [
    { d: star(x, y, r, r * 0.48), fill: col, stroke: OUT, sw: Math.max(0.8, r * 0.32) },
    { c: [x - r * 0.2, y - r * 0.25, r * 0.18], fill: '#FFFFFF' },
  ],
});
// Tapered, gently waving ribbon around the ring (degrees, clockwise from 3 o'clock).
const ribbonPts = (r: number, a0: number, a1: number, off: (t: number) => number, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const rr = r + Math.sin(t * Math.PI * 3.2) * 1.8 + off(t);
    return [60 + Math.cos(a) * rr, 60 + Math.sin(a) * rr] as [number, number];
  });
const polyD = (pts: [number, number][], close = false) => 'M' + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + (close ? 'Z' : '');
const ribbon = (r: number, a0: number, a1: number, w0: number, w1: number) => {
  const w = (t: number) => (w0 + (w1 - w0) * t) / 2;
  return polyD([...ribbonPts(r, a0, a1, w), ...ribbonPts(r, a0, a1, (t) => -w(t)).reverse()], true);
};
const TRAIL = ribbon(42.6, -42, 146, 7, 1);
const TRAIL_MID = polyD(ribbonPts(42.6, -38, 90, () => -0.6, 30));
const MOON = 'M23 76C13 74 4 81 4 90C4 99 12 104 22 103C15 100 12.6 95 12.6 89.5C12.6 84 15.6 79 23 76Z';
const ghost: Illo = {
  vb: V,
  nodes: [
    // soft purple haunt glow round the ring and behind the ghost
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#B07CFF00'], [0.72, '#B07CFF4D'], [1, '#B07CFF00']) },
    { c: [92, 28, 30], fill: rad(92, 28, 30, [0, '#D9B8FF55'], [1, '#D9B8FF00']), a: [{ k: 'pulse', a: 0.06, p: 3, o: [92, 28] }] },
    // the ghost's trail: leaves its tail, curls round the ring and ends at the moon
    {
      a: [{ k: 'twinkle', p: 3.4, min: 0.8 }],
      g: [
        { d: TRAIL, fill: '#CBB8FF', op: 0.35, glow: 3 },
        { d: TRAIL, fill: '#CBB8FFA6', stroke: '#F6F1FF', sw: 0.7 },
        { d: TRAIL_MID, stroke: '#FFFFFF', sw: 0.9, cap: 'round', op: 0.45 },
      ],
    },
    ...([[104.6, 70, 1.3, 0], [88, 96, 1, 0.4], [55, 104.4, 1.2, 0.7], [34, 96, 0.9, 0.2]] as [number, number, number, number][]).map(([x, y, r, ph]): Node => ({
      c: [x, y, r],
      fill: '#FFFFFF',
      glow: 1.5,
      a: [{ k: 'twinkle', p: 2.2, ph, min: 0.2 }],
    })),
    // crescent moon with a sleepy face and a star hanging on a string
    {
      a: [{ k: 'bob', a: 1, p: 4.2, ph: 0.3 }],
      g: [
        { d: MOON, fill: '#FFE27A', glow: 5 },
        {
          clip: MOON,
          g: [
            { d: MOON, fill: lin(4, 76, 20, 103, [0, '#FFF8E0'], [0.5, '#FFE38A'], [1, '#F2B843']) },
            { d: 'M2 96C6 101 12 104 20 104V108H2Z', fill: '#E8A23A' },
            { c: [7.4, 82.6, 1.5], fill: '#F0C468' },
            { d: 'M6.2 82A1.5 1.5 0 0 1 8.6 81.8', stroke: '#FFFBEA', sw: 0.5 },
            { c: [8.6, 98.4, 1.1], fill: '#EBB250' },
            { c: [5.4, 93.2, 0.8], fill: '#F0C468' },
          ],
        },
        { d: MOON, stroke: OUT, sw: 2.2 },
        { d: 'M18.6 77.6C12.4 79 8 83.6 7.4 89', stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
        // sleepy face looking right
        { d: 'M8.8 88.4Q10.3 90 11.8 88.4', stroke: OUT, sw: 0.9, cap: 'round' },
        { d: 'M9.2 88.6L8.6 87.8', stroke: OUT, sw: 0.6, cap: 'round' },
        { e: [10.2, 92, 1.5, 0.8], fill: '#FF9AB0' },
        { d: 'M11 94.6Q11.8 95.2 12.4 94.4', stroke: OUT, sw: 0.7, cap: 'round' },
        // star on a string
        {
          a: [{ k: 'sway', a: 8, p: 2.6, o: [21.6, 102.6] }],
          g: [{ d: 'M21.6 102.6V109.4', stroke: '#E9DDFF', sw: 0.7 }, tinyStar(21.6, 112.4, 3.4, 0.4, '#FFE27A')],
        },
      ],
    },
    // warm candle glow spilling onto the avatar edge
    { e: [73, 33, 13, 7], fill: rad(73, 33, 13, [0, '#FFB45A55'], [1, '#FFB45A00']), a: [{ k: 'pulse', a: 0.08, p: 0.9, o: [73, 33] }] },
    // the ghost
    {
      tf: [{ t: [93, 27] }, { r: 6 }],
      a: [{ k: 'bob', a: 1.6, p: 3.2 }, { k: 'sway', a: 3, p: 6.4, o: [0, 10] }],
      g: [
        // arm holding the candle (behind body)
        { e: [-15.5, 6.5, 4.4, 3.4], fill: '#E7DDFF', stroke: OUT, sw: 2.2, tf: [{ r: -30, o: [-15.5, 6.5] }] },
        {
          clip: GHOST,
          g: [
            { d: GHOST, fill: '#E7DDFF' },
            { e: [-5, -7, 13, 14], fill: '#FFFFFF' },
            // shadow on the lower right and under the arms
            { d: 'M7 -17C15 -12 17.4 -1 15.4 7C13 13 8 14.6 1 14C9 9.6 13 -1 7 -17Z', fill: '#B9A6F0' },
            { d: 'M-16 9.6C-8 13.6 6 13.6 16 8.6V20H-16Z', fill: '#B9A6F0' },
            { e: [-13.4, 9.6, 3.4, 2], fill: '#B9A6F0' },
            { e: [13, 5.4, 3, 2.2], fill: '#B9A6F0' },
            // warm rim light on the candle side
            { d: 'M-14.6 -5C-15.2 1 -14.8 7 -13.4 11.6', stroke: '#FFB45A', sw: 2.2, cap: 'round' },
            // specular
            { e: [-7, -11.4, 4.4, 2.2], fill: '#FFFFFF', tf: [{ r: -35, o: [-7, -11.4] }] },
            { c: [-1.4, -15, 1.1], fill: '#FFFFFF' },
          ],
        },
        { d: GHOST, stroke: OUT, sw: 3.2 },
        // face, tilted toward the candle
        {
          tf: [{ r: -10, o: [-1, 0] }],
          g: [
            { e: [-6, -2, 2.4, 3.2], fill: OUT },
            { e: [4, -2.4, 2.4, 3.2], fill: OUT },
            { c: [-6.8, -3.4, 1], fill: '#FFFFFF' },
            { c: [3.2, -3.8, 1], fill: '#FFFFFF' },
            { c: [-5.2, -0.6, 0.5], fill: '#FFFFFF' },
            { c: [4.8, -1, 0.5], fill: '#FFFFFF' },
            { e: [-10.4, 2.8, 2.8, 1.6], fill: '#FF8FC0C0' },
            { e: [8.8, 2.4, 2.8, 1.6], fill: '#FF8FC0C0' },
            { d: 'M-2.8 2.4Q-1.4 4.4 -0.6 2.6Q0.2 4.4 1.6 2.4', stroke: OUT, sw: 1.2, cap: 'round' },
          ],
        },
        // free hand, raised and waving hello
        {
          a: [{ k: 'sway', a: 22, p: 1.1, o: [13.6, 2] }],
          g: [
            { d: 'M12.6 3.4C15 1 17 -3 17.6 -6.6C18 -9 21 -9 21 -6.4C21 -2.4 18 2.4 15 5.4Z', fill: '#E7DDFF', stroke: OUT, sw: 2 },
            { d: 'M18.4 -6.8C18.8 -7.8 19.8 -7.8 20 -6.8', stroke: '#FFFFFF', sw: 1, cap: 'round' },
            { d: 'M22.6 -9.6L24 -10.8M23.4 -6.6L25.2 -6.8', stroke: '#E9DDFF', sw: 0.9, cap: 'round' },
          ],
        },
        // candle in the left hand
        {
          tf: [{ t: [-21, 2] }, { r: -14 }, { s: [1.3, 1.3] }],
          g: [
            { c: [0, -12, 8], fill: rad(0, -12, 8, [0, '#FFD36ECC'], [1, '#FFB34700']), a: [{ k: 'pulse', a: 0.12, p: 0.9, o: [0, -12] }] },
            { e: [0, 4.2, 5.6, 1.9], fill: lin(-5, 3, 5, 6, [0, '#FFE08A'], [1, '#C98A1C']), stroke: OUT, sw: 1.3 },
            { d: 'M-2.6 -5H2.6V3.4H-2.6Z', fill: lin(-2.6, 0, 2.6, 0, [0, '#FFFFFF'], [0.55, '#F3E8FF'], [1, '#C7B2EE']), stroke: OUT, sw: 1.3 },
            { d: 'M-2.6 -5H2.6V-3.4C2 -2.4 1.4 -3.2 1 -2C0.6 -0.6 -0.2 -0.8 -0.4 -2.2C-0.8 -3.6 -1.8 -2.8 -2.6 -3.6Z', fill: '#FFFFFF', stroke: OUT, sw: 0.9 },
            { d: 'M0 -5V-6.6', stroke: OUT, sw: 1, cap: 'round' },
            {
              a: [{ k: 'sway', a: 10, p: 0.7, o: [0, -6.4] }, { k: 'pulse', a: 0.08, p: 0.45, o: [0, -6.4] }],
              g: [
                { d: 'M0 -6.2C-2.8 -7 -3.4 -10.2 -1.4 -12.6C-0.8 -13.4 -0.2 -14.6 0 -15.8C1.6 -13.6 3.2 -11.4 2.8 -9C2.6 -7.4 1.6 -6.4 0 -6.2Z', fill: lin(0, -16, 0, -6, [0, '#FF7A3A'], [0.6, '#FFB43A'], [1, '#FFE27A']), stroke: OUT, sw: 1.1, glow: 3 },
                { d: 'M0 -7.2C-1.4 -7.6 -1.6 -9.4 -0.4 -10.8C0.2 -9.8 1.4 -9.2 1.2 -8.2C1 -7.6 0.6 -7.2 0 -7.2Z', fill: '#FFFBE0' },
              ],
            },
          ],
        },
      ],
    },
    // two bats banking down toward the moon
    bat(24, 21, 1.5, 0, -24),
    bat(50, 8, 1.05, 0.4, -14),
    tinyStar(110, 72, 2.8, 0, '#FFE27A'),
    tinyStar(100, 104, 2.2, 0.5, '#E7C9FF'),
    tinyStar(7, 54, 2, 0.3, '#FFE27A'),
    tinyStar(70, 6, 2.2, 0.75, '#E7C9FF'),
  ],
};

// ================================================================ frog prince
const FROG_BODY = 'M-17 5C-18 -7 -10 -12 0 -12C10 -12 18 -7 17 5C16 13 9 16.5 0 16.5C-9 16.5 -16 13 -17 5Z';
const frogEye = (x: number): Node[] => [
  {
    clip: `M${x - 6.2} -11A6.2 6.2 0 1 1 ${x + 6.2} -11A6.2 6.2 0 1 1 ${x - 6.2} -11Z`,
    g: [
      { c: [x, -11, 6.2], fill: '#5CC44A' },
      { c: [x - 1.4, -13, 5], fill: '#9BE76A' },
      { d: `M${x - 7} -8C${x - 3} -5 ${x + 3} -5 ${x + 7} -9V-3H${x - 7}Z`, fill: '#3C9A3A' },
    ],
  },
  { c: [x, -11.4, 4.1], fill: '#FFFFFF', stroke: OUT, sw: 1.2 },
  { c: [x + 1.2, -12.8, 2.5], fill: OUT },
  { c: [x + 0.4, -13.8, 0.95], fill: '#FFFFFF' },
  { c: [x + 2.1, -11.8, 0.45], fill: '#FFFFFF' },
];
type P2 = [number, number];
const bez = (p: P2[], t: number): P2 => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]) as P2;
};
const DF_BODY: P2[][] = [
  [[0, 5], [2.6, 9], [-2.6, 13], [0, 17]],
  [[0, 17], [2, 20.4], [0.8, 23], [0, 25]],
];
const dfRings: Node[] = DF_BODY.flatMap((seg) =>
  [0.25, 0.5, 0.75].map((t): Node => {
    const [x, y] = bez(seg, t);
    const [x2, y2] = bez(seg, t + 0.02);
    const dx = x2 - x;
    const dy = y2 - y;
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * 1.4;
    const ny = (dx / l) * 1.4;
    return { d: `M${(x - nx).toFixed(2)} ${(y - ny).toFixed(2)}L${(x + nx).toFixed(2)} ${(y + ny).toFixed(2)}`, stroke: '#173A7A', sw: 0.7 };
  }),
);
const dfWing = (x: number, y: number, len: number, w: number, deg: number): Node[] => {
  const a = (deg * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const at = (k: number, s: number): string => `${(x + ux * len * k - uy * w * s).toFixed(2)} ${(y + uy * len * k + ux * w * s).toFixed(2)}`;
  return [
    { d: leaf(x, y, len, w, deg), fill: lin(x, y, x + ux * len, y + uy * len, [0, '#FFFFFFB0'], [0.35, '#BFF4FF80'], [1, '#BFF4FF80']), stroke: lin(x, y, x + ux * len, y + uy * len, [0, '#FF9AD5'], [0.5, '#7FE8FF'], [1, '#FFE58A']), sw: 0.8 },
    { d: `M${at(0.05, 0)}L${at(0.92, 0)}M${at(0.3, 0)}L${at(0.5, 0.55)}M${at(0.5, 0)}L${at(0.72, -0.5)}M${at(0.62, 0)}L${at(0.8, 0.4)}`, stroke: '#FFFFFF', sw: 0.45, cap: 'round' },
  ];
};
const dfWings = (): Node[] => [...dfWing(-0.6, 2.4, 13, 2.8, 196), ...dfWing(0.6, 2.4, 13, 2.8, -16), ...dfWing(-0.6, 4, 11.4, 3, 162), ...dfWing(0.6, 4, 11.4, 3, 18)];
const dragonfly = (x: number, y: number, rot: number, s: number): Node => ({
  tf: [{ t: [x, y] }, { r: rot }, { s: [s, s] }],
  a: [{ k: 'sway', a: 3, p: 2.6, o: [0, 3] }],
  g: [
    // motion-blur ghost of the flap
    { op: 0.3, tf: [{ r: 12, o: [0, 3] }], a: [{ k: 'flap', a: 0.45, p: 0.24, o: [0, 0], ph: 0.5 }], g: dfWings() },
    { a: [{ k: 'flap', a: 0.35, p: 0.24, o: [0, 0] }], g: dfWings() },
    // tiny legs gripping the reed
    { d: 'M-1.6 5L-3.4 7.4M1.6 5L3.4 7.4M-1.4 6.6L-2.6 9.4', stroke: OUT, sw: 0.7, cap: 'round' },
    // S-curved abdomen
    { d: 'M0 5C2.6 9 -2.6 13 0 17C2 20.4 0.8 23 0 25', stroke: OUT, sw: 4, cap: 'round' },
    { d: 'M0 5C2.6 9 -2.6 13 0 17C2 20.4 0.8 23 0 25', stroke: lin(0, 5, 0, 25, [0, '#3FE0E0'], [0.5, '#2E8BE8'], [1, '#3A4FC8']), sw: 2.4, cap: 'round' },
    { d: 'M0.4 6.4C1.4 8.4 0.2 10 -0.6 11.4', stroke: '#C9FFFF', sw: 0.6, cap: 'round' },
    ...dfRings,
    { e: [0, 2.8, 2.6, 3.2], fill: lin(0, 0, 0, 6, [0, '#7FFFF0'], [1, '#1F9CC4']), stroke: OUT, sw: 1.2 },
    { e: [-0.8, 1.8, 0.8, 1.2], fill: '#FFFFFFB0' },
    // big shiny compound eyes
    { c: [-2.1, -1.2, 2.5], fill: rad(-2.8, -2, 3.2, [0, '#B8F4FF'], [0.5, '#2E8BE8'], [1, '#1B2F7A']), stroke: OUT, sw: 1 },
    { c: [2.1, -1.2, 2.5], fill: rad(1.4, -2, 3.2, [0, '#B8F4FF'], [0.5, '#2E8BE8'], [1, '#1B2F7A']), stroke: OUT, sw: 1 },
    { c: [-2.8, -2, 0.9], fill: '#FFFFFF' },
    { c: [1.4, -2, 0.9], fill: '#FFFFFF' },
    { c: [-1.4, -0.2, 0.4], fill: '#FFFFFF' },
    { c: [2.8, -0.2, 0.4], fill: '#FFFFFF' },
  ],
});
const ripple = (rx: number, ry: number, ph: number): Node => ({
  e: [27, 109.5, rx, ry],
  stroke: '#C4F6FF',
  sw: 1,
  a: [{ k: 'pulse', a: 0.05, p: 3, o: [27, 109.5], ph }, { k: 'twinkle', p: 3, ph, min: 0.6 }],
});
const PAD = 'M27 100.4C39 100.4 48.4 104 48.4 108.8C48.4 113.4 39 116.4 27 116.4C15 116.4 5.6 113.4 5.6 108.8C5.6 104.4 12 101 20.4 100.6L26.4 108Z';
const lotus = (x: number, y: number, s: number): Node => ({
  tf: [{ t: [x, y] }, { s: [s, s] }],
  a: [{ k: 'sway', a: 3, p: 4, o: [0, 2] }],
  g: [
    // back layer
    ...[195, 345, 228, 312].map((deg): Node => ({ d: leaf(0, 2, 8.8, 3.4, deg), fill: lin(0, 2, 0, -6, [0, '#E8467E'], [1, '#FF8DB8']), stroke: OUT, sw: 1 })),
    // front layer
    ...[248, 292].map((deg): Node => ({ d: leaf(0, 2.4, 8.4, 3, deg), fill: lin(0, 2, 0, -6, [0, '#FF6FA8'], [1, '#FFD0E2']), stroke: OUT, sw: 1 })),
    { d: leaf(0, 2.6, 9.4, 3.2, 270), fill: lin(0, 2, 0, -7, [0, '#FF8DB8'], [1, '#FFF0F6']), stroke: OUT, sw: 1 },
    { d: 'M0 0.8V-4', stroke: '#FFFFFF', sw: 0.8, cap: 'round' },
    { e: [0, 2.4, 3.6, 1.4], fill: '#3C9A3A', stroke: OUT, sw: 0.8 },
    { c: [0, 1.6, 1.4], fill: '#FFD84A', stroke: OUT, sw: 0.7 },
  ],
});
// Lily stem from the pad, curling round the right of the ring up to the dragonfly's perch.
const STEM = 'M40 109' + arc(60, 60, 45.5, 107, -38).replace(/^M/, 'L') + 'Q97.4 27 97 19';
const reedLeaf = (deg: number, len: number, side: number): Node[] => {
  const a = (deg * Math.PI) / 180;
  const x = 60 + Math.cos(a) * 45.5;
  const y = 60 + Math.sin(a) * 45.5;
  const dir = deg + side * 35;
  return [
    { d: leaf(x, y, len, 3.8, dir), fill: lin(x, y, x + Math.cos((dir * Math.PI) / 180) * len, y + Math.sin((dir * Math.PI) / 180) * len, [0, '#3C9A3A'], [1, '#9BE76A']), stroke: OUT, sw: 1.3 },
    { d: `M${x} ${y}L${(x + Math.cos((dir * Math.PI) / 180) * len * 0.8).toFixed(2)} ${(y + Math.sin((dir * Math.PI) / 180) * len * 0.8).toFixed(2)}`, stroke: '#D4FFA8', sw: 0.6, cap: 'round' },
  ];
};
const frog: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#7DFFB000'], [0.74, '#7DFFB03A'], [1, '#7DFFB000']) },
    // ripples round the lily pad
    ripple(27, 8.6, 0.5),
    ripple(23.4, 7, 0),
    // the stem and its leaves
    { d: STEM, stroke: OUT, sw: 3.8, cap: 'round' },
    { d: STEM, stroke: lin(40, 109, 97, 19, [0, '#3C9A3A'], [1, '#7AD657']), sw: 2, cap: 'round' },
    { a: [{ k: 'sway', a: 4, p: 3.4, o: [82, 101] }], g: reedLeaf(60, 13, 1) },
    { a: [{ k: 'sway', a: 4, p: 3.4, o: [104, 72], ph: 0.3 }], g: reedLeaf(15, 13, 1) },
    { a: [{ k: 'sway', a: 4, p: 3.4, o: [103, 45], ph: 0.6 }], g: reedLeaf(-16, 11, 1) },
    // lily pad
    {
      clip: PAD,
      g: [
        { d: PAD, fill: lin(0, 100, 0, 116, [0, '#7ED957'], [1, '#2E8B3E']) },
        { d: 'M4 111.6C14 117.6 38 117.6 50 111V119H4Z', fill: '#1F6B33' },
        { d: 'M26.4 108L9 104.6M26.4 108L43 103.4M26.4 108L46 109.6M26.4 108L37 115M26.4 108L16 115.4M26.4 108L7 110.4', stroke: '#B9F28C', sw: 0.8, cap: 'round' },
        { d: 'M7 106.6C10 102.6 16 101.2 20.4 100.9M32 100.8C40 101.2 46 103.6 47.6 107', stroke: '#D8FFB0', sw: 1.4, cap: 'round' },
      ],
    },
    { d: PAD, stroke: OUT, sw: 2 },
    // the frog
    {
      tf: [{ t: [24, 88] }, { r: -6 }],
      a: [{ k: 'pulse', a: 0.025, p: 2.4, o: [0, 16] }],
      g: [
        { d: FROG_BODY, stroke: OUT, sw: 6.4 },
        { c: [-8.6, -11, 6.2], stroke: OUT, sw: 6.4 },
        { c: [8.6, -11, 6.2], stroke: OUT, sw: 6.4 },
        { e: [-13, 14.5, 5.6, 2.8], stroke: OUT, sw: 6 },
        { e: [13, 14.5, 5.6, 2.8], stroke: OUT, sw: 6 },
        { e: [-13, 14.5, 5.6, 2.8], fill: '#3C9A3A' },
        { e: [13, 14.5, 5.6, 2.8], fill: '#3C9A3A' },
        ...frogEye(-8.6),
        ...frogEye(8.6),
        {
          clip: FROG_BODY,
          g: [
            { d: FROG_BODY, fill: '#5CC44A' },
            { e: [-4, -7, 15, 8], fill: '#8FE063' },
            // darker back and flanks
            { d: 'M-18 6C-12 16 12 16 18 4V18H-18Z', fill: '#3C9A3A' },
            { d: 'M17 -6C18 4 13 12 4 16H18Z', fill: '#3C9A3A', op: 0.85 },
            // crown shadow on the head
            { e: [0.6, -11.8, 6.4, 1.8], fill: '#3C9A3A', op: 0.7 },
            // belly
            { e: [0, 9, 9.5, 6.4], fill: lin(0, 3, 0, 15, [0, '#F6FFD6'], [1, '#E9F7B8']) },
            { e: [-3, 6.2, 3.8, 1.5], fill: '#FFFFFF' },
            { c: [3.4, 7, 0.8], fill: '#FFFFFF' },
            // royal sash
            { d: 'M-18 2.6L-17 0.2L18 13L17 15.6Z', fill: lin(-16, 0, 16, 14, [0, '#FF5A72'], [1, '#B8102E']) },
            { d: 'M-17.6 1.4L17.6 14.4', stroke: '#FFD24A', sw: 0.6 },
            // spots
            { c: [12, -3, 1.6], fill: '#3C9A3A' },
            { c: [14, 2, 1.1], fill: '#3C9A3A' },
            { c: [-13.6, -2, 1.3], fill: '#3C9A3A' },
            // glossy head specular
            { e: [-8, -7.6, 5, 2.2], fill: '#E4FFC0', tf: [{ r: -15, o: [-8, -7.6] }] },
            { c: [-2.4, -9.2, 0.9], fill: '#FFFFFF' },
          ],
        },
        // sash medal
        { c: [5.6, 9.2, 2.2], fill: rad(5, 8, 2.6, [0, '#FFF2A8'], [1, '#D88A12']), stroke: OUT, sw: 0.9 },
        { d: star(5.6, 9.2, 1.3, 0.6), fill: '#FFFBE0' },
        // smile and blush
        { d: 'M-7.2 -1.4Q0 5.2 7.2 -1.4', stroke: OUT, sw: 1.5, cap: 'round' },
        { d: 'M-1.6 1.8Q0 3.4 1.6 1.8', fill: '#FF7A9A' },
        { e: [-10.4, 0.2, 2.8, 1.5], fill: '#FF7FA8D0' },
        { e: [10.4, 0.2, 2.8, 1.5], fill: '#FF7FA8D0' },
        // front feet
        { e: [-6, 15.4, 3.6, 2], fill: '#7AD657', stroke: OUT, sw: 1.5 },
        { e: [6, 15.4, 3.6, 2], fill: '#7AD657', stroke: OUT, sw: 1.5 },
        { d: 'M-7 15.4V17M-5 15.4V17M5 15.4V17M7 15.4V17', stroke: '#2E8A3A', sw: 0.8 },
        // 3-point gold crown
        {
          tf: [{ t: [0.4, -17.6] }, { r: 10 }],
          a: [{ k: 'sway', a: 3, p: 2.4, o: [0, 3] }],
          g: [
            { d: 'M-6.6 3L-7.4 -5.6L-3 -1.4L0 -7.8L3 -1.4L7.4 -5.6L6.6 3Z', fill: lin(-6, -7, 6, 3, [0, '#FFF2A8'], [0.5, '#FFC93A'], [1, '#D88A12']), stroke: OUT, sw: 1.5 },
            { d: 'M-6.4 1H6.4', stroke: '#B86F0A', sw: 1 },
            { d: 'M-6 -3.4L-3.2 -0.4L-0.4 -6', stroke: '#FFFBE0', sw: 0.9, cap: 'round' },
            { c: [0, -0.6, 1.5], fill: '#FF4F7A', stroke: OUT, sw: 0.7 },
            { c: [-0.5, -1.1, 0.5], fill: '#FFFFFF' },
            { c: [-4.2, 1.6, 0.8], fill: '#4FD8FF', stroke: OUT, sw: 0.4 },
            { c: [4.2, 1.6, 0.8], fill: '#4FD8FF', stroke: OUT, sw: 0.4 },
            { c: [-7.4, -5.8, 1.1], fill: '#FFE97A', stroke: OUT, sw: 0.6 },
            { c: [0, -8, 1.2], fill: '#FFE97A', stroke: OUT, sw: 0.6 },
            { c: [7.4, -5.8, 1.1], fill: '#FFE97A', stroke: OUT, sw: 0.6 },
            { c: [-0.3, -8.3, 0.4], fill: '#FFFFFF' },
          ],
        },
      ],
    },
    // pink lotus on the pad's rim, where the stem rises
    lotus(49, 106, 1.4),
    dragonfly(97.6, 18.4, -18, 1.15),
    // a little heart floating up: the prince is waiting for his kiss
    { a: [{ k: 'drift', dx: 2, dy: -14, p: 4 }, { k: 'sway', a: 12, p: 2, o: [12, 66] }], g: [{ d: heart(12, 66, 3.4), fill: lin(9, 62, 15, 70, [0, '#FFB3CC'], [1, '#FF4F7A']), stroke: OUT, sw: 1.2 }, { c: [10.6, 64.4, 0.8], fill: '#FFFFFF' }] },
    glint(80, 8, 2.6, 0.1, '#E9FFD6'),
    glint(20, 44, 2.4, 0.6, '#FFFFFF'),
    glint(62, 112, 1.8, 0.8, '#C9F4FF'),
  ],
};

// ================================================================ pixel cat
// The cat is built on a pixel grid (2 units a pixel, origin at 28,4) so its chest and belly follow the ring's arc.
// Each sprite gets an automatic 1-pixel outline.
const PX = 2;
const GX = 28;
const GY = 4;
const GW = 42;
const GH = 28;
type Layer = [string, string];
type Grid = string[][];
type Cell = [number, number];
const sprite = (rows: string[], x: number, y: number, px: number, pal: Layer[]): Node[] => pal.map(([ch, col]): Node => ({ d: pixels(rows, x, y, px, ch), fill: col }));
const blank = (): Grid => Array.from({ length: GH }, () => Array<string>(GW).fill('.'));
const put = (g: Grid, c: number, r: number, ch: string) => {
  if (c >= 0 && r >= 0 && c < GW && r < GH) g[r][c] = ch;
};
const solidAt = (g: Grid, c: number, r: number) => c >= 0 && r >= 0 && c < GW && r < GH && g[r][c] !== '.' && g[r][c] !== 'O' && g[r][c] !== 'k';
const outlined = (g: Grid, under?: Grid): string[] => {
  const o = g.map((row) => [...row]);
  for (let r = 0; r < GH; r++)
    for (let c = 0; c < GW; c++) {
      if (g[r][c] !== '.' || (under && solidAt(under, c, r))) continue;
      if (solidAt(g, c - 1, r) || solidAt(g, c + 1, r) || solidAt(g, c, r - 1) || solidAt(g, c, r + 1)) o[r][c] = 'O';
    }
  return o.map((row) => row.join(''));
};
const ringRow = (c: number) => (60 - Math.sqrt(Math.max(0, 35 * 35 - (GX + PX * c + 1 - 60) ** 2)) - GY) / PX;
// Lowest filled row in a column: one row above the ring, so the outline sits right on it.
const restRow = (c: number) => Math.round(ringRow(c)) - 1;
const bodyTop = (c: number) => (c === 29 ? 6 : c === 28 ? 5 : 4);
// Head: two closed-eye dashes, one pink nose pixel on a cream muzzle, no stripes.
const CAT_HEAD = [
  '.O.......O.',
  'OpO.....OpO',
  'OppOOOOOppO',
  'OwwoooooooO',
  'OoooooooooO',
  'OoOOoooOOoO',
  'ObocccccobO',
  'OocccpcccoO',
  'OcccccccccO',
];
const HX = 4;
const HY = 1;
const TAIL: Cell[] = [[30, 9], [31, 10], [31, 11], [32, 12], [32, 13], [33, 14], [33, 15], [34, 16], [34, 17]];
const TIP_A: Cell[] = [[35, 18], [35, 19], [35, 20], [36, 21], [36, 22]];
const TIP_B: Cell[] = [[35, 18], [36, 18], [37, 19], [37, 20], [38, 20]];
const paintTail = (g: Grid, cells: Cell[], start: number, total: number) =>
  cells.forEach(([c, r], i) => {
    const k = start + i;
    const ch = k >= total - 2 ? 'c' : k % 3 === 2 ? 'D' : k % 3 === 1 ? 'd' : 'o';
    put(g, c, r, ch);
    put(g, c + 1, r, ch === 'o' ? 'd' : ch);
  });
const CAT_MAIN = (() => {
  const g = blank();
  // body loaf, its belly following the ring
  for (let c = 13; c <= 29; c++) {
    const top = bodyTop(c);
    const bot = restRow(c);
    for (let r = top; r <= bot; r++) {
      let ch = 'o';
      if (c >= 25) ch = 'd';
      if (c >= 28 && r >= bot - 2) ch = 'D';
      if (r >= bot - 1 && c <= 24) ch = r === bot ? 's' : 'c';
      if (r === bot && c > 24) ch = 'D';
      if (r === top && c >= 15 && c <= 22) ch = 'w';
      if ([17, 21, 25].includes(c) && r <= top + 2 && r < bot - 1) ch = 'D';
      if ([18, 22].includes(c) && r === top + 1) ch = 'D';
      g[r][c] = ch;
    }
  }
  // cream chest under the head, resting on the ring
  for (let c = HX + 1; c <= HX + 9; c++) for (let r = HY + 8; r <= restRow(c); r++) g[r][c] = r === restRow(c) ? 's' : 'c';
  // front paw hanging over the ring edge: ginger leg, cream toes
  for (let c = 6; c <= 8; c++) {
    const r0 = restRow(c);
    put(g, c, r0 + 1, 'o');
    put(g, c, r0 + 2, 'd');
    put(g, c, r0 + 3, 'c');
  }
  paintTail(g, TAIL, 0, TAIL.length + TIP_A.length);
  const rows = outlined(g).map((row) => row.split(''));
  CAT_HEAD.forEach((row, r) => row.split('').forEach((ch, c) => ch !== '.' && put(rows, c + HX, r + HY, ch)));
  // toe split and a 1-pixel contact shadow where the cat rests on the ring
  put(rows, 7, restRow(7) + 3, 'O');
  for (let c = HX; c <= 30; c++) if (rows[restRow(c) + 2]?.[c] === '.') put(rows, c, restRow(c) + 2, 'k');
  return { rows: rows.map((r) => r.join('')), grid: g };
})();
const tipRows = (cells: Cell[]) => {
  const g = blank();
  paintTail(g, cells, TAIL.length, TAIL.length + cells.length);
  return outlined(g, CAT_MAIN.grid);
};
const BREATH = (() => {
  const g = blank();
  for (let c = 15; c <= 28; c++) put(g, c, 3, c <= 22 ? 'w' : 'd');
  for (const c of [17, 21, 25]) put(g, c, 3, 'D');
  return outlined(g, CAT_MAIN.grid);
})();
const CAT_PAL: Layer[] = [
  ['k', '#2A1C66'],
  ['O', OUT],
  ['o', '#F7A04B'],
  ['d', '#E07A2E'],
  ['D', '#B5541F'],
  ['w', '#FFC87E'],
  ['c', '#FFF6E6'],
  ['s', '#F2CFA6'],
  ['p', '#FF8FB1'],
  ['b', '#FF5C8A'],
];
const HEART_A = ['.OO.OO.', 'OwpOrrO', 'OprrrrO', 'OrrrrrO', '.OrrrO.', '..OrO..', '...O...'];
const HEART_B = ['.OOO.OOO.', 'OwppOrrrO', 'OpprrrrrO', 'OprrrrrrO', '.OrrrrrO.', '..OrrrO..', '...OrO...', '....O....'];
const HEART_PAL: Layer[] = [['O', OUT], ['r', '#FF4F7A'], ['p', '#FF9EBB'], ['w', '#FFFFFF']];
const ZROWS = ['.......', '.zzzzz.', '....z..', '...y...', '..y....', '.yyyyy.', '.......'];
const Z_OUT = (() => {
  const g: string[][] = ZROWS.map((r) => r.split(''));
  return g.map((row, r) => row.map((ch, c) => (ch !== '.' ? ch : [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dc, dr]) => /[zy]/.test(g[r + dr]?.[c + dc] ?? '')) ? 'O' : '.')).join(''));
})();
const zzz = (x: number, y: number, px: number, ph: number): Node => ({
  a: [{ k: 'drift', dx: -3, dy: -5, p: 3, ph }],
  g: sprite(Z_OUT, x, y, px, [['O', OUT], ['z', '#FFFFFF'], ['y', '#C9B5FF']]),
});
const pxStar = (x: number, y: number, px: number, ph: number, col: string, big = false): Node => {
  const rows = big ? ['..#..', '.#w#.', '#www#', '.#w#.', '..#..'] : ['.#.', '#w#', '.#.'];
  const c = (big ? 2.5 : 1.5) * px;
  return {
    a: [{ k: 'twinkle', p: 2.2, ph, min: 0.6 }, { k: 'pulse', a: 0.15, p: 2.2, o: [x + c, y + c], ph }],
    g: [
      { d: pixels(rows, x, y, px), fill: col },
      { d: pixels(rows, x, y, px, 'w'), fill: '#FFFFFF' },
    ],
  };
};
// Stepped, dithered pixel halo round the ring (2-unit pixels).
const HALO = (() => {
  const rows: string[] = [];
  for (let j = 0; j < 60; j++) {
    let row = '';
    for (let i = 0; i < 60; i++) {
      const d = Math.hypot(i * 2 + 1 - 60, j * 2 + 1 - 60);
      row += d >= 36 && d < 39 ? 'a' : d >= 39 && d < 42 && (i + j) % 2 === 0 ? 'b' : d >= 42 && d < 46 && i % 2 === 0 && j % 2 === 0 ? 'c' : '.';
    }
    rows.push(row);
  }
  return rows;
})();
// Loose pixel string from the yarn ball up to the tail tip.
const YARN_PATH = (() => {
  const p: P2[] = [[99, 92], [111, 82], [97, 68], [101.6, 52]];
  const seen = new Set<string>();
  const cells: Cell[] = [];
  for (let i = 0; i <= 80; i++) {
    const [x, y] = bez(p, i / 80);
    const c = Math.round(x / 1.6);
    const r = Math.round(y / 1.6);
    if (!seen.has(`${c},${r}`)) {
      seen.add(`${c},${r}`);
      cells.push([c, r]);
    }
  }
  return (dx: number, dy: number) => cells.map(([c, r]) => `M${(c * 1.6 + dx).toFixed(2)} ${(r * 1.6 + dy).toFixed(2)}h1.6v1.6h-1.6Z`).join('');
})();
const YARN = ['..OOOOO..', '.OPPpwwO.', 'OppPPpwwO', 'OPppPPppO', 'OpPppPPpO', 'OppPppPPO', '.OppPppO.', '..OOOOO..'];
const cat: Illo = {
  vb: V,
  nodes: [
    { a: [{ k: 'twinkle', p: 3.2, min: 0.75 }], g: sprite(HALO, 0, 0, 2, [['a', '#B48CFF85'], ['b', '#B48CFF5C'], ['c', '#C9A8FF45']]) },
    // string first, so the ball and the tail sit on top of its ends
    { d: YARN_PATH(0.8, 0.8), fill: '#8A2452' },
    { d: YARN_PATH(0, 0), fill: '#FF8FB1' },
    // the cat
    {
      tf: [{ t: [GX, GY] }],
      g: [
        ...sprite(CAT_MAIN.rows, 0, 0, PX, CAT_PAL),
        // 2-frame breathing: the back rises one pixel
        { a: [{ k: 'blink', p: 2.4, duty: 0.5 }], g: sprite(BREATH, 0, 0, PX, CAT_PAL) },
        // 2-frame tail flick
        { a: [{ k: 'blink', p: 1.8, duty: 0.6 }], g: sprite(tipRows(TIP_A), 0, 0, PX, CAT_PAL) },
        { a: [{ k: 'blink', p: 1.8, duty: 0.4, ph: 0.4 }], g: sprite(tipRows(TIP_B), 0, 0, PX, CAT_PAL) },
      ],
    },
    // Zzz rising just above the head, three sizes
    zzz(26, 4, 0.8, 0),
    zzz(17, 1, 1.1, 0.33),
    zzz(6, 4, 1.5, 0.66),
    // pixel heart, 2-frame pulse
    { a: [{ k: 'bob', a: 1.4, p: 2.8 }], g: [
      { a: [{ k: 'blink', p: 1.2, duty: 0.5 }], g: sprite(HEART_A, 98, 10, 2, HEART_PAL) },
      { a: [{ k: 'blink', p: 1.2, duty: 0.5, ph: 0.5 }], g: sprite(HEART_B, 96, 9, 2, HEART_PAL) },
    ] },
    {
      a: [{ k: 'bob', a: 0.8, p: 3 }],
      g: sprite(YARN, 88, 92, 2, [['O', OUT], ['p', '#FF8FB1'], ['P', '#D94E7E'], ['w', '#FFFFFF']]),
    },
    pxStar(110, 40, 1.6, 0, '#FFE066', true),
    pxStar(4, 50, 1.6, 0.3, '#7FE8FF', true),
    pxStar(12, 86, 1.6, 0.6, '#FF9EBB', true),
    pxStar(70, 110, 1.4, 0.8, '#7FE8FF'),
    pxStar(30, 106, 1.6, 0.15, '#FFE066', true),
    pxStar(84, 4, 1.4, 0.45, '#7FE8FF'),
  ],
};

// ================================================================ kitsune mask
const MASK = 'M-15.5 -4C-16.5 3 -13 10 -6 15.5L0 20L6 15.5C13 10 16.5 3 15.5 -4C15 -10 9 -13.5 0 -13.5C-9 -13.5 -15 -10 -15.5 -4Z';
const EAR_L = 'M-15 -5L-13.5 -25L-3 -12.5Z';
const EAR_R = 'M15 -5L13.5 -25L3 -12.5Z';
const FLUFF_L = 'M-15.2 -2L-21 5L-15 6L-17.5 10.5L-11 10Z';
const FLUFF_R = 'M15.2 -2L21 5L15 6L17.5 10.5L11 10Z';
const sakura = (x: number, y: number, r: number, rot: number, ph: number): Node => ({
  a: [{ k: 'sway', a: 6, p: 4.4, o: [x, y], ph }],
  g: [
    { d: blossom(x, y, r, rot), fill: OUT, stroke: OUT, sw: 2 },
    { d: blossom(x, y, r, rot), fill: rad(x, y, r, [0, '#FF6FA0'], [0.45, '#FFB3CF'], [1, '#FFF0F6']) },
    { c: [x, y, r * 0.22], fill: '#FFE066', stroke: '#E0457A', sw: 0.6 },
    ...[0, 72, 144, 216, 288].map((a): Node => {
      const t = ((a + rot - 90) * Math.PI) / 180;
      return { c: [x + Math.cos(t) * r * 0.42, y + Math.sin(t) * r * 0.42, r * 0.07], fill: '#C2185B' };
    }),
  ],
});
const petal = (i: number): Node[] => [{ d: leaf(0, 0, 4.4, 1.8, 30 + i * 47), fill: i % 2 ? '#FFC2DA' : '#FF9EC4', stroke: '#E0457A', sw: 0.6 }];
// cord along the left of the ring, from the mask down to the tassel
const CORD = arc(60, 60, 39.5, 205, 128);
const cordTwists: Node[] = Array.from({ length: 14 }, (_, i): Node => {
  const a = ((200 - i * 5.4) * Math.PI) / 180;
  const x = 60 + Math.cos(a) * 39.5;
  const y = 60 + Math.sin(a) * 39.5;
  const nx = Math.cos(a);
  const ny = Math.sin(a);
  return { d: `M${x - nx * 1.6 - ny * 1} ${y - ny * 1.6 + nx * 1}L${x + nx * 1.6 + ny * 1} ${y + ny * 1.6 - nx * 1}`, stroke: '#FFD24A', sw: 0.9, cap: 'round' };
});
const TASSEL = 'M-3.6 0C-4.6 6 -5.4 12 -4.8 17C-2 18.4 2 18.4 4.8 17C5.4 12 4.6 6 3.6 0Z';
const kitsune: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#FF8FB800'], [0.74, '#FF8FB840'], [1, '#FF8FB800']) },
    // the cord: dark line, red rope, gold twists
    { d: CORD, stroke: OUT, sw: 5.2, cap: 'round' },
    { d: CORD, stroke: lin(20, 40, 40, 100, [0, '#FF4A5E'], [1, '#C8102E']), sw: 3, cap: 'round' },
    ...cordTwists,
    // decorative knot + bell + tassel at the bottom-left end
    {
      tf: [{ t: [35, 91] }],
      g: [
        { a: [{ k: 'sway', a: 8, p: 3, o: [0, 0] }], g: [
          { d: TASSEL, tf: [{ t: [-1, 4] }], fill: lin(-4, 4, 4, 22, [0, '#FF4A5E'], [1, '#A30D25']), stroke: OUT, sw: 1.6 },
          { d: 'M-3.6 9V19M-1.2 9V20.4M1.2 9V20.4M3.6 9V19', tf: [{ t: [-1, 0] }], stroke: '#7E0A1D', sw: 0.7 },
          { r: [-6, 5.4, 10, 3, 1.2], fill: lin(0, 5, 0, 8, [0, '#FFE97A'], [1, '#D68A10']), stroke: OUT, sw: 1.2 },
          { d: 'M-4.6 6.4H2.6', stroke: '#FFFBE0', sw: 0.6 },
        ] },
        // knot
        { d: 'M0 0C-4 -6 -9 -2 -6 1C-4 3 -2 1 0 0C2 1 4 3 6 1C9 -2 4 -6 0 0Z', fill: '#E8283C', stroke: OUT, sw: 1.4 },
        { c: [0, 0.4, 2], fill: '#FF6B7E', stroke: OUT, sw: 1.2 },
      ],
    },
    // little suzu bell partway up the cord
    {
      tf: [{ t: [20.4, 74] }],
      a: [{ k: 'sway', a: 14, p: 1.4, o: [0, -3] }],
      g: [
        { c: [0, 0, 3.4], fill: rad(-1.2, -1.2, 4.6, [0, '#FFF6C2'], [0.5, '#FFC93A'], [1, '#B8740A']), stroke: OUT, sw: 1.3 },
        { d: 'M-3.2 0.2H3.2', stroke: '#8A5506', sw: 0.8 },
        { d: 'M0 0.2V3.2', stroke: '#8A5506', sw: 0.9 },
        { e: [-1.2, -1.5, 1.2, 0.7], fill: '#FFFFFF' },
      ],
    },
    // the mask, worn tilted
    {
      tf: [{ t: [26.5, 27.5] }, { r: -22 }],
      a: [{ k: 'sway', a: 2.5, p: 4, o: [0, -4] }],
      g: [
        // silhouette outline
        ...[MASK, EAR_L, EAR_R, FLUFF_L, FLUFF_R].map((d): Node => ({ d, stroke: OUT, sw: 6.2 })),
        // ears: white with red inner
        { d: EAR_L, fill: '#FFFFFF' },
        { d: EAR_R, fill: '#F1ECF8' },
        { d: 'M-13.2 -7.5L-12.6 -20.6L-6.4 -12.6Z', fill: lin(-13, -21, -8, -8, [0, '#FF3D55'], [1, '#B80F2A']) },
        { d: 'M13.2 -7.5L12.6 -20.6L6.4 -12.6Z', fill: lin(13, -21, 8, -8, [0, '#E8283C'], [1, '#9A0B22']) },
        { d: FLUFF_L, fill: '#FFFFFF' },
        { d: FLUFF_R, fill: '#E3DBF0' },
        {
          clip: MASK,
          g: [
            { d: MASK, fill: '#FFFFFF' },
            // cool shadow on the right side and chin
            { d: 'M4 -14C14 -10 18 0 12 10C9 14 4 18 0 21H20V-14Z', fill: '#E6DEF2' },
            { d: 'M-8 12C-3 16 3 16 8 12L0 22Z', fill: '#D6CBEA' },
            // forehead flame mark
            { d: 'M0 -2C-3 -5 -2.6 -9 0 -12.6C2.6 -9 3 -5 0 -2Z', fill: '#E8283C' },
            { d: 'M0 -4.6C-1 -6 -0.8 -8 0 -9.4C0.8 -8 1 -6 0 -4.6Z', fill: '#FFC93A' },
            // red swoosh round the eyes
            { d: 'M-14 -3C-11 -6.5 -6 -6.5 -3.4 -2.2C-6.6 -4 -10.6 -3.4 -12.4 0Z', fill: '#E8283C' },
            { d: 'M14 -3C11 -6.5 6 -6.5 3.4 -2.2C6.6 -4 10.6 -3.4 12.4 0Z', fill: '#E8283C' },
            // cheek stripes
            { d: 'M-14.8 4.4L-9.4 5.4M-14 8L-9 7.8', stroke: '#E8283C', sw: 1.4, cap: 'round' },
            { d: 'M14.8 4.4L9.4 5.4M14 8L9 7.8', stroke: '#E8283C', sw: 1.4, cap: 'round' },
            // gold edge accent
            { d: 'M-15.4 -4C-15 -10 -9 -13.4 0 -13.4', stroke: '#FFD24A', sw: 1.2, cap: 'round' },
            // specular
            { e: [-8, -9, 4, 1.6], fill: '#FFFFFF', tf: [{ r: -20, o: [-8, -9] }] },
            { d: 'M-11 4C-10.6 8 -7.8 12 -4.6 14.6', stroke: '#FFFFFF', sw: 1.4, cap: 'round' },
          ],
        },
        // eye slits
        { d: 'M-10.6 -1.2C-8.6 -3.4 -5.6 -3.4 -4.2 -0.4C-6.4 -1.6 -8.6 -1.4 -10.6 -1.2Z', fill: OUT, stroke: OUT, sw: 0.8 },
        { d: 'M10.6 -1.2C8.6 -3.4 5.6 -3.4 4.2 -0.4C6.4 -1.6 8.6 -1.4 10.6 -1.2Z', fill: OUT, stroke: OUT, sw: 0.8 },
        // nose and smile
        { e: [0, 13.6, 2.2, 1.5], fill: OUT },
        { e: [-0.6, 13.1, 0.7, 0.4], fill: '#FFFFFF' },
        { d: 'M-3 16.4Q0 18.6 3 16.4', stroke: OUT, sw: 1, cap: 'round' },
      ],
    },
    // sakura clusters: one by the mask, one balancing at the bottom-right
    sakura(48, 10, 5.6, 10, 0),
    sakura(56, 4.8, 3.2, 30, 0.3),
    sakura(9, 50, 3.6, 40, 0.6),
    { d: 'M112 72C108 84 102 94 92 102', stroke: OUT, sw: 3.4, cap: 'round' },
    { d: 'M112 72C108 84 102 94 92 102', stroke: '#6B3A2A', sw: 1.8, cap: 'round' },
    { d: 'M104 90L111 93', stroke: OUT, sw: 2.6, cap: 'round' },
    { d: 'M104 90L111 93', stroke: '#6B3A2A', sw: 1.2, cap: 'round' },
    { d: leaf(102, 94, 6, 2.2, 160), fill: '#7ED957', stroke: OUT, sw: 1 },
    sakura(98, 98, 7, 0, 0.2),
    sakura(110, 84, 4.6, 25, 0.5),
    sakura(88, 108, 3.4, 50, 0.8),
    { c: [112, 96, 1.8], fill: '#FF8FB8', stroke: OUT, sw: 0.9 },
    // falling petals
    ...[[72, 6, 0], [92, 14, 0.3], [108, 24, 0.6], [80, 30, 0.85], [104, 46, 0.15]].map(([x, y, ph], i): Node => ({
      a: [{ k: 'drift', dx: -10, dy: 20, p: 5, ph }, { k: 'sway', a: 30, p: 1.6, o: [x, y], ph }],
      g: [{ tf: [{ t: [x, y] }], g: petal(i) }],
    })),
    glint(12, 18, 2.6, 0.3, '#FFE6F0'),
    glint(70, 112, 2.2, 0.7, '#FFF3C2'),
  ],
};

export const DECOS3: Record<string, Illo> = { ghost_buddy: ghost, frog_prince: frog, pixel_cat: cat, kitsune_mask: kitsune };
