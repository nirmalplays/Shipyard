// Full-wrap avatar decorations: dense art all the way around the avatar (fire rings, circuit halos, thorn wreaths,
// galaxies...), the premium tier above the sticker-style decorations in decos.ts.
// View box 120 x 120; the avatar is the circle at (60, 60) with radius 35. Art lives in the ring r = 31..59 and may
// overlap the avatar edge a little, like a real frame. Each design is a factory so colour variants are one line.
import { arc, Illo, lin, Node, rad, rnd, sparkle, star } from './kit';

const V: [number, number] = [120, 120];
const C = 60;
const f1 = (n: number) => Math.round(n * 100) / 100;
const polar = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [f1(C + Math.cos(a) * r), f1(C + Math.sin(a) * r)];
};
/** n copies around the circle; `deg` is the copy's angle (0 = right, clockwise), starting at the top. */
const around = (n: number, f: (i: number, deg: number) => Node, offset = 0): Node[] => Array.from({ length: n }, (_, i) => f(i, offset - 90 + (i * 360) / n));
/** Place a shape drawn pointing up from (0,0) at radius r, angle deg, pointing outward. */
const outward = (r: number, deg: number): Node['tf'] => [{ t: polar(r, deg) }, { r: deg + 90 }];
const ring = (r: number, stroke: Node['stroke'], sw: number, extra: Partial<Node> = {}): Node => ({ c: [C, C, r], stroke, sw, ...extra });
const spinAll = (p: number, g: Node[], dir = 1): Node => ({ a: [{ k: 'spin', p, o: [C, C], dir }], g });

// ================================================================ INFERNO: a roaring ring of fire
const flame = (h: number, w: number) => `M${-w} 0C${f1(-w * 1.25)} ${f1(-h * 0.32)} ${f1(-w * 0.25)} ${f1(-h * 0.62)} 0 ${-h}C${f1(w * 0.3)} ${f1(-h * 0.58)} ${f1(w * 1.25)} ${f1(-h * 0.3)} ${w} 0Z`;
type FirePal = { deep: string; mid: string; hot: string; core: string; glow: string };
const inferno = (P: FirePal): Illo => ({
  vb: V,
  nodes: [
    { c: [C, C, 58], fill: rad(C, C, 59, [0, P.glow + '00'], [0.55, P.glow + '00'], [0.66, P.glow + '66'], [0.85, P.glow + '22'], [1, P.glow + '00']) },
    spinAll(38, around(16, (i, deg) => ({
      tf: outward(31, deg),
      a: [{ k: 'sway', a: 9, p: 1.1 + rnd(i) * 0.7, o: [0, 0], ph: rnd(i + 2) }, { k: 'pulse', a: 0.14, p: 0.8 + rnd(i + 5) * 0.5, o: [0, 0], ph: rnd(i + 7) }],
      g: [{ d: flame(22 + rnd(i * 3) * 7, 6.5), fill: lin(0, 0, 0, -28, [0, P.deep], [0.55, P.mid], [1, P.hot]), op: 0.95 }],
    }))),
    spinAll(26, around(16, (i, deg) => ({
      tf: outward(32.5, deg),
      a: [{ k: 'sway', a: 11, p: 0.9 + rnd(i + 11) * 0.5, o: [0, 0], ph: rnd(i + 13) }, { k: 'pulse', a: 0.18, p: 0.6 + rnd(i + 17) * 0.4, o: [0, 0], ph: rnd(i + 19) }],
      g: [{ d: flame(14 + rnd(i * 5) * 6, 4.6), fill: lin(0, 0, 0, -20, [0, P.mid], [0.6, P.hot], [1, P.core]) }],
    }), 11), -1),
    ...around(24, (i, deg) => ({
      tf: outward(34, deg),
      a: [{ k: 'pulse', a: 0.25, p: 0.5 + rnd(i + 23) * 0.4, o: [0, 0], ph: rnd(i + 29) }],
      g: [{ d: flame(7 + rnd(i) * 3, 2.6), fill: lin(0, 0, 0, -9, [0, P.hot], [1, P.core]), glow: 2 }],
    })),
    ring(35.6, P.hot, 1.6, { glow: 3 }),
    ring(36.8, P.deep, 1),
    ...around(9, (i, deg) => {
      const [x, y] = polar(46 + rnd(i) * 8, deg + rnd(i + 3) * 30);
      return { c: [x, y, 0.9 + rnd(i + 1) * 0.8], fill: P.core, glow: 2, a: [{ k: 'drift', dx: (rnd(i + 4) - 0.5) * 10, dy: -16 - rnd(i + 5) * 10, p: 1.4 + rnd(i + 6) * 1.2, ph: rnd(i + 8) }] };
    }),
  ],
});

// ================================================================ CIRCUIT: a PCB halo with signals racing round
type CircuitPal = { board: string; edge: string; trace: string; signal: string };
const circuit = (P: CircuitPal): Illo => {
  const traces: Node[] = around(20, (i, deg) => {
    const r0 = 37;
    const len = 6 + (i % 3) * 4;
    const [x0, y0] = polar(r0, deg);
    const [x1, y1] = polar(r0 + len, deg);
    const bend = i % 2 ? 7 : -7;
    const [x2, y2] = polar(r0 + len + 3, deg + bend);
    return {
      g: [
        { d: `M${x0} ${y0}L${x1} ${y1}L${x2} ${y2}`, stroke: P.trace, sw: 1.1, cap: 'round' },
        { c: [x2, y2, 1.7], fill: P.board, stroke: P.trace, sw: 0.9 },
      ],
    };
  });
  const chips: Node[] = around(4, (i, deg) => ({
    tf: outward(48, deg),
    g: [
      { r: [-6, -4, 12, 8, 1.2], fill: '#0D1117', stroke: P.edge, sw: 0.8 },
      ...[-4, -1.3, 1.3, 4].map((x): Node => ({ d: `M${x} -4V-6M${x} 4V6`, stroke: P.trace, sw: 0.7 })),
      { c: [-3.6, -1.6, 0.7], fill: P.signal, a: [{ k: 'blink', p: 1.2 + i * 0.3, duty: 0.5, ph: i * 0.2 }] },
    ],
  }), 45);
  const pulses = (r: number, n: number, p: number, dir: number): Node =>
    spinAll(p, around(n, (i, deg) => ({ c: [...polar(r, deg), 1.6] as [number, number, number], fill: '#FFFFFF', glow: 4, a: [{ k: 'twinkle', p: 0.9, ph: i / n, min: 0.5 }] })), dir);
  return {
    vb: V,
    nodes: [
      { c: [C, C, 57], fill: rad(C, C, 58, [0, P.signal + '00'], [0.6, P.signal + '00'], [0.75, P.signal + '30'], [1, P.signal + '00']) },
      ring(40.5, lin(0, 20, 120, 100, [0, P.board], [1, '#05070B']), 11),
      ring(35.4, P.edge, 1.2),
      ring(46, P.edge, 0.8, { op: 0.8 }),
      ...traces,
      ...chips,
      { d: arc(C, C, 40.5, -80, 40), stroke: P.signal, sw: 1.6, cap: 'round', glow: 3, a: [{ k: 'spin', p: 3.2, o: [C, C] }] },
      { d: arc(C, C, 40.5, 100, 160), stroke: P.signal, sw: 1.6, cap: 'round', glow: 3, a: [{ k: 'spin', p: 4.4, o: [C, C], dir: -1 }] },
      pulses(38, 3, 5, 1),
      pulses(43, 2, 7, -1),
    ],
  };
};

// ================================================================ THORNS: a noir rose wreath
type RosePal = { vine: string; thorn: string; petal: string; petalDark: string; petalLight: string };
const rose = (P: RosePal, s: number): Node[] => {
  const petals: Node[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k * 72 * Math.PI) / 180;
    petals.push({ e: [f1(Math.cos(a) * 3.6 * s), f1(Math.sin(a) * 3.6 * s), 4.4 * s, 3.4 * s], tf: [{ r: k * 72 + 90, o: [f1(Math.cos(a) * 3.6 * s), f1(Math.sin(a) * 3.6 * s)] }], fill: rad(0, 0, 8 * s, [0, P.petalLight], [0.6, P.petal], [1, P.petalDark]), stroke: P.petalDark, sw: 0.5 });
  }
  return [
    ...petals,
    { c: [0, 0, 3.6 * s], fill: rad(-1 * s, -1 * s, 4 * s, [0, P.petalLight], [1, P.petal]), stroke: P.petalDark, sw: 0.5 },
    { d: `M${-1.8 * s} ${-0.4 * s}C${-1 * s} ${-2.2 * s} ${1.6 * s} ${-2 * s} ${1.6 * s} 0C${1.6 * s} ${1.6 * s} ${-0.6 * s} ${2 * s} ${-0.8 * s} ${0.4 * s}`, stroke: P.petalDark, sw: 0.7 },
  ];
};
const thorns = (P: RosePal): Illo => {
  const vine = (r: number, a0: number, a1: number, w: number, k: string): Node[] => {
    const nodes: Node[] = [{ d: arc(C, C, r, a0, a1), stroke: P.vine, sw: w, cap: 'round' }];
    for (let a = a0 + 8; a < a1 - 4; a += 13) {
      const [x, y] = polar(r, a);
      const out = (a + (k === 'in' ? 180 : 0)) % 360;
      nodes.push({ tf: [{ t: [x, y] }, { r: out + 90 + 25 }], d: 'M-1.4 0L0 -4.6L1.4 0Z', fill: P.thorn });
    }
    return nodes;
  };
  const leafN = (deg: number, r: number, flip: number): Node => ({ tf: [{ t: polar(r, deg) }, { r: deg + 90 + 60 * flip }], d: 'M0 0C3 -2 4 -6 0 -10C-4 -6 -3 -2 0 0Z', fill: lin(0, 0, 0, -10, [0, '#0F2A14'], [1, '#2F6B35']), stroke: '#0A1A0C', sw: 0.4 });
  return {
    vb: V,
    nodes: [
      { c: [C, C, 56], fill: rad(C, C, 57, [0, '#00000000'], [0.6, '#00000000'], [0.72, P.petal + '30'], [1, '#00000000']) },
      ...vine(39, -200, 20, 2.4, 'out'),
      ...vine(42, -20, 175, 2, 'out'),
      ...vine(37.5, 30, 200, 1.4, 'in'),
      ...[-150, -110, -40, 10, 70, 120, 165].map((d, i) => leafN(d, 40 + (i % 2) * 2, i % 2 ? 1 : -1)),
      { tf: [{ t: polar(41, -135) }], a: [{ k: 'sway', a: 4, p: 4, o: [0, 0] }], g: rose(P, 1.5) },
      { tf: [{ t: polar(43, 55) }], a: [{ k: 'sway', a: 4, p: 4.6, o: [0, 0], ph: 0.4 }], g: rose(P, 1.25) },
      { tf: [{ t: polar(40, 0) }], a: [{ k: 'sway', a: 3, p: 3.6, o: [0, 0], ph: 0.7 }], g: rose(P, 0.85) },
      // a falling petal
      { a: [{ k: 'drift', dx: 8, dy: 26, p: 5.5 }], g: [{ tf: [{ t: polar(44, 60) }], e: [0, 0, 2.4, 1.4], fill: P.petal, a: [{ k: 'spin', p: 2.2, o: [0, 0] }] }] },
    ],
  };
};

// ================================================================ VORTEX: a spiral galaxy turning around you
type GalaxyPal = { arm1: string; arm2: string; core: string; star: string };
const vortex = (P: GalaxyPal): Illo => {
  const arm = (start: number, col: string, w: number): Node => {
    let d = '';
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const [x, y] = polar(36 + t * 21, start + t * 150);
      d += `${k ? 'L' : 'M'}${x} ${y}`;
    }
    return { d, stroke: lin(0, 0, 120, 120, [0, col], [1, col + '00']), sw: w, cap: 'round', glow: 3 };
  };
  return {
    vb: V,
    nodes: [
      { c: [C, C, 58], fill: rad(C, C, 58, [0, P.core + '00'], [0.58, P.core + '00'], [0.66, P.core + '70'], [0.85, P.arm1 + '25'], [1, P.arm1 + '00']) },
      spinAll(30, [arm(-90, P.arm1, 5), arm(30, P.arm2, 4.4), arm(150, P.arm1, 3.6), arm(-30, P.arm2, 1.6), arm(90, P.arm1, 1.6), arm(210, P.arm2, 1.6)]),
      spinAll(18, around(26, (i, deg) => {
        const [x, y] = polar(38 + rnd(i * 2) * 19, deg + rnd(i) * 12);
        return { c: [x, y, 0.5 + rnd(i + 3) * 0.9], fill: P.star, a: [{ k: 'twinkle', p: 1.2 + rnd(i + 4) * 1.5, ph: rnd(i + 5), min: 0.2 }] };
      })),
      ring(35.8, P.core, 1.2, { glow: 4 }),
      ...[[-60, 3.4], [100, 2.6], [200, 2.2]].map(([d, r], i): Node => {
        const [x, y] = polar(52, d);
        return { d: sparkle(x, y, r), fill: '#FFFFFF', glow: 2, a: [{ k: 'twinkle', p: 2.4, ph: i * 0.33, min: 0 }] };
      }),
    ],
  };
};

// ================================================================ FROST: an ice-crystal crown all the way round
type IcePal = { ice: string; deep: string; glow: string };
const shard = (h: number, w: number) => `M0 0L${-w} ${f1(-h * 0.35)}L0 ${-h}L${w} ${f1(-h * 0.35)}Z`;
const frost = (P: IcePal): Illo => ({
  vb: V,
  nodes: [
    { c: [C, C, 58], fill: rad(C, C, 58, [0, P.glow + '00'], [0.6, P.glow + '00'], [0.7, P.glow + '55'], [1, P.glow + '00']) },
    ...around(14, (i, deg) => ({
      tf: outward(34, deg),
      g: [
        { d: shard(15 + (i % 2 ? 0 : 8) + rnd(i) * 4, 4.2), fill: lin(0, 0, 0, -24, [0, P.deep], [0.5, P.ice], [1, '#FFFFFF']), stroke: '#FFFFFF99', sw: 0.5 },
        { d: `M0 0L0 ${-(12 + (i % 2 ? 0 : 7))}`, stroke: '#FFFFFFAA', sw: 0.6 },
      ],
    })),
    ...around(14, (i, deg) => ({ tf: outward(35, deg), d: shard(8 + rnd(i + 2) * 3, 2.6), fill: lin(0, 0, 0, -10, [0, P.ice], [1, '#FFFFFF']), op: 0.9 }), 360 / 28),
    ring(35.5, '#FFFFFF', 1.2, { glow: 3 }),
    ...around(6, (i, deg) => {
      const [x, y] = polar(52, deg + 20);
      return { d: sparkle(x, y, 2.4 + (i % 2) * 1.4), fill: '#FFFFFF', glow: 2, a: [{ k: 'twinkle', p: 2 + rnd(i) * 1.5, ph: rnd(i + 9), min: 0 }] };
    }),
    { a: [{ k: 'drift', dx: -6, dy: 30, p: 4 }], g: [{ d: star(30, 20, 1.6, 0.6, 6), fill: '#FFFFFF', op: 0.9 }] },
    { a: [{ k: 'drift', dx: 5, dy: 28, p: 5, ph: 0.5 }], g: [{ d: star(92, 16, 1.3, 0.5, 6), fill: '#FFFFFF', op: 0.8 }] },
  ],
});

// ================================================================ GLITCH: an RGB-split ring that tears and jitters
const glitch = (): Illo => {
  const seg = (a0: number, a1: number, r: number, col: string, dx: number, ph: number, w = 3): Node => ({
    a: [{ k: 'hover', a: dx, p: 0.35, ph }, { k: 'blink', p: 1.7, duty: 0.85, ph }],
    g: [{ d: arc(C, C, r, a0, a1), stroke: col, sw: w, cap: 'butt' }],
  });
  const bars: Node[] = Array.from({ length: 7 }, (_, i) => {
    const y = 14 + rnd(i * 7) * 92;
    const w = 10 + rnd(i * 3) * 18;
    const x = rnd(i + 1) > 0.5 ? 92 + rnd(i) * 8 : 4 + rnd(i) * 10;
    return { r: [f1(x), f1(y), f1(w), 2.2], fill: i % 2 ? '#FF2D6F' : '#2DE2FF', op: 0.85, a: [{ k: 'blink', p: 0.9 + rnd(i) * 1.3, duty: 0.25, ph: rnd(i + 3) }, { k: 'hover', a: 4, p: 0.25, ph: rnd(i) }] };
  });
  return {
    vb: V,
    nodes: [
      ring(39, '#0A0A0F', 9),
      seg(-100, 40, 39, '#FF2D6F', 1.6, 0),
      seg(60, 200, 39, '#2DE2FF', -1.6, 0.3),
      seg(-60, 120, 41.5, '#FFFFFF', 1, 0.6, 1.2),
      seg(150, 330, 36.5, '#B8FF3D', -1.2, 0.15, 1.4),
      ...around(28, (i, deg) => ({ tf: outward(44, deg), r: [-0.6, -3 - (i % 4), 1.2, 3 + (i % 4)], fill: i % 3 ? '#FFFFFF' : '#2DE2FF', op: 0.7, a: [{ k: 'blink', p: 1 + rnd(i) * 0.8, duty: 0.6, ph: rnd(i + 1) }] })),
      ...bars,
      ring(35.4, '#FFFFFF', 0.8, { op: 0.9 }),
    ],
  };
};

// ================================================================ KOI: two koi circling in a pond ring
type KoiPal = { a: string; b: string; water: string };
const koiFish = (body: string, spot: string): Node[] => [
  { d: 'M0 -9C4 -8 6 -3 5 2C4 7 1 10 0 14C-1 10 -4 7 -5 2C-6 -3 -4 -8 0 -9Z', fill: lin(-5, 0, 5, 0, [0, body], [0.5, '#FFFFFF'], [1, body]), stroke: '#00000040', sw: 0.5 },
  { d: 'M0 13C-4 16 -6 20 -3 22C-1 19 0 17 0 15C0 17 1 19 3 22C6 20 4 16 0 13Z', fill: body, op: 0.85, a: [{ k: 'sway', a: 18, p: 0.7, o: [0, 13] }] },
  { d: 'M-5 0C-9 0 -10 4 -9 6C-7 4 -6 3 -5 3ZM5 0C9 0 10 4 9 6C7 4 6 3 5 3Z', fill: body, op: 0.8 },
  { e: [1.6, -1, 2.4, 3.2], fill: spot, op: 0.95 },
  { e: [-1.8, 5, 1.8, 2.2], fill: spot, op: 0.9 },
  { c: [-2, -6, 0.8], fill: '#111111' },
  { c: [2, -6, 0.8], fill: '#111111' },
];
const koi = (P: KoiPal): Illo => ({
  vb: V,
  nodes: [
    ring(45, lin(0, 0, 120, 120, [0, P.water], [1, '#06243A']), 18, { op: 0.85 }),
    ...[0, 1, 2].map((k): Node => ({ c: [C, C, 40 + k * 6], stroke: '#FFFFFF', sw: 0.5, op: 0.18, a: [{ k: 'pulse', a: 0.03, p: 3 + k, o: [C, C], ph: k * 0.3 }] })),
    spinAll(12, [
      { tf: [{ t: polar(45, -90) }, { r: 0 }], g: [{ tf: [{ r: 90 }], g: koiFish(P.a, '#FF5A1F') }] },
      { tf: [{ t: polar(45, 90) }, { r: 180 }], g: [{ tf: [{ r: 90 }], g: koiFish(P.b, '#111111') }] },
    ]),
    ...[[-30, 52], [140, 50], [220, 53]].map(([d, r], i): Node => ({ tf: [{ t: polar(r, d) }], g: [{ e: [0, 0, 5, 3.2], fill: '#2F8F4E', stroke: '#1B5E31', sw: 0.5 }, { d: 'M0 0L5 -1', stroke: '#1B5E31', sw: 0.5 }], a: [{ k: 'bob', a: 0.6, p: 3 + i, ph: i * 0.3 }] })),
    ring(35.6, '#FFFFFF', 1, { op: 0.7 }),
    ring(54, '#FFFFFF', 0.8, { op: 0.35 }),
  ],
});

// ================================================================ ECLIPSE: a solar corona behind you
type EclipsePal = { corona: string; flare: string };
const eclipse = (P: EclipsePal): Illo => ({
  vb: V,
  nodes: [
    { c: [C, C, 59], fill: rad(C, C, 59, [0, P.corona + '00'], [0.58, P.corona + '00'], [0.61, P.corona + 'CC'], [0.72, P.corona + '55'], [1, P.corona + '00']), a: [{ k: 'pulse', a: 0.03, p: 3, o: [C, C] }] },
    spinAll(60, around(36, (i, deg) => {
      const len = 8 + rnd(i * 5) * 14;
      const [x0, y0] = polar(36, deg);
      const [x1, y1] = polar(36 + len, deg + (rnd(i) - 0.5) * 6);
      return { d: `M${x0} ${y0}L${x1} ${y1}`, stroke: lin(x0, y0, x1, y1, [0, '#FFFFFF'], [1, P.flare + '00']), sw: 0.8 + rnd(i + 2) * 1.2, cap: 'round', a: [{ k: 'twinkle', p: 1.5 + rnd(i + 3) * 2, ph: rnd(i + 4), min: 0.4 }] };
    })),
    ring(35.8, '#FFFFFF', 2.2, { glow: 6 }),
    { tf: [{ t: polar(36, -40) }], a: [{ k: 'pulse', a: 0.35, p: 2.4, o: [0, 0] }], g: [{ d: sparkle(0, 0, 9), fill: '#FFFFFF', glow: 5 }, { c: [0, 0, 2.2], fill: '#FFFFFF', glow: 4 }] },
    { d: arc(C, C, 38.5, 120, 160), stroke: P.flare, sw: 1.8, cap: 'round', glow: 3, a: [{ k: 'twinkle', p: 3, min: 0.3 }] },
  ],
});

export const WRAPS: Record<string, Illo> = {
  inferno: inferno({ deep: '#5A0700', mid: '#E0360A', hot: '#FF9A1F', core: '#FFF3B0', glow: '#FF4A1A' }),
  inferno_blue: inferno({ deep: '#04124A', mid: '#1D5BFF', hot: '#4FD6FF', core: '#E8FDFF', glow: '#2A7BFF' }),
  inferno_void: inferno({ deep: '#12001F', mid: '#6B21A8', hot: '#C084FC', core: '#FBE8FF', glow: '#9333EA' }),
  circuit: circuit({ board: '#0E2A1C', edge: '#2BD67B', trace: '#1F9E5C', signal: '#7CFFB2' }),
  circuit_cyan: circuit({ board: '#0B1E2E', edge: '#22D3EE', trace: '#0E8FB0', signal: '#A5F3FC' }),
  circuit_gold: circuit({ board: '#22160A', edge: '#F5B940', trace: '#B7791F', signal: '#FFE7A1' }),
  thorns: thorns({ vine: '#1A1A1F', thorn: '#2A2A31', petal: '#C0122C', petalDark: '#4A0010', petalLight: '#FF5A6E' }),
  thorns_white: thorns({ vine: '#1A1A1F', thorn: '#2A2A31', petal: '#E8E8EE', petalDark: '#6B6B78', petalLight: '#FFFFFF' }),
  vortex: vortex({ arm1: '#8B5CF6', arm2: '#F472B6', core: '#C4B5FD', star: '#FFFFFF' }),
  vortex_teal: vortex({ arm1: '#14B8A6', arm2: '#38BDF8', core: '#99F6E4', star: '#FFFFFF' }),
  frost: frost({ ice: '#9BDCFF', deep: '#1E4E8C', glow: '#7CC8FF' }),
  glitch: glitch(),
  koi: koi({ a: '#FF8A3D', b: '#F4F4F4', water: '#0E5A7A' }),
  eclipse: eclipse({ corona: '#FFB547', flare: '#FF6A3D' }),
  eclipse_cold: eclipse({ corona: '#7DD3FC', flare: '#A78BFA' }),
};
