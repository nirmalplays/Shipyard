// Japanese-festival avatar frames. View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// Each one: a lacquer / wood ring hugging the avatar (r 36 to 42) with gold trim and a glossy highlight,
// plus ONE chunky hero object breaking out of the ring at one side and a cord or tassel. Original designs.
import { arc, Illo, lin, Node, rad, sparkle } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';
const C = 60;
const f1 = (n: number) => Math.round(n * 100) / 100;
const pt = (r: number, deg: number): [number, number] => [C + Math.cos((deg * Math.PI) / 180) * r, C + Math.sin((deg * Math.PI) / 180) * r];
// Everything outside the ring's outer edge (a rect with a hole cut, opposite winding).
const OUTSIDE = (r: number) => `M-10 -10H130V130H-10Z M${C - r} ${C}A${r} ${r} 0 0 0 ${C + r} ${C}A${r} ${r} 0 0 0 ${C - r} ${C}Z`;

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.6, ph, min: 0.1 }, { k: 'pulse', a: 0.3, p: 2.6, o: [x, y], ph }],
});

const stud = (x: number, y: number, r: number): Node => ({ c: [x, y, r], fill: rad(x - r * 0.4, y - r * 0.4, r * 1.6, [0, '#FFF6C8'], [0.5, '#F2C14E'], [1, '#9A6514']), stroke: OUT, sw: 0.9 });
const GOLD = (x0: number, y0: number, x1: number, y1: number) => lin(x0, y0, x1, y1, [0, '#FFF2B0'], [0.45, '#F2C14E'], [1, '#B07A1E']);

/** A lacquer ring: outline, body gradient, cel shadow (bottom right), light (top left), gold trims, specular. */
function ring(o: { light: string; mid: string; dark: string; trim?: boolean; inner?: string; outer?: string; spec?: string }): Node[] {
  const inner = o.inner ?? '#F2C14E';
  const outer = o.outer ?? '#F2C14E';
  return [
    { c: [C, C, 39], stroke: OUT, sw: 8.8 },
    { c: [C, C, 39], stroke: lin(30, 30, 90, 90, [0, o.light], [0.45, o.mid], [1, o.dark]), sw: 5.6 },
    // shadow band on the lower right
    { d: arc(C, C, 39.6, -10, 120), stroke: o.dark, sw: 4, cap: 'round', op: 0.7 },
    // light band on the upper left
    { d: arc(C, C, 39, 170, 280), stroke: o.light, sw: 2.6, cap: 'round', op: 0.8 },
    ...(o.trim === false
      ? []
      : ([
          { c: [C, C, 36.4], stroke: inner, sw: 1.1 },
          { c: [C, C, 41.6], stroke: outer, sw: 1.1 },
          { d: arc(C, C, 41.6, 190, 250), stroke: '#FFF8D8', sw: 1.1, cap: 'round' },
        ] as Node[])),
    // specular streaks
    { d: arc(C, C, 39, 200, 240), stroke: o.spec ?? '#FFFFFFD8', sw: 1.5, cap: 'round' },
    { d: arc(C, C, 39, 247, 256), stroke: o.spec ?? '#FFFFFFD8', sw: 1.5, cap: 'round' },
    { d: arc(C, C, 39.4, 20, 40), stroke: '#FFFFFF55', sw: 1, cap: 'round' },
  ];
}

/** A short silk tassel hanging from (x, y): knot, gold cap, fringe. Sways. */
function tassel(x: number, y: number, len: number, col: [string, string, string], ph = 0, cord = 6): Node {
  const top = y + cord;
  const body = `M${x - 3} ${top + 4}C${x - 5} ${top + len * 0.5} ${x - 5.6} ${top + len} ${x - 4.6} ${top + len + 1}L${x + 4.6} ${top + len + 1}C${x + 5.6} ${top + len} ${x + 5} ${top + len * 0.5} ${x + 3} ${top + 4}Z`;
  return {
    a: [{ k: 'sway', a: 7, p: 3.2, o: [x, y], ph }],
    g: [
      { d: `M${x} ${y}V${top + 2}`, stroke: OUT, sw: 3.2, cap: 'round' },
      { d: `M${x} ${y}V${top + 2}`, stroke: col[1], sw: 1.6, cap: 'round' },
      { d: body, stroke: OUT, sw: 2.6 },
      {
        clip: body,
        g: [
          { d: body, fill: lin(x - 5, 0, x + 5, 0, [0, col[0]], [0.5, col[1]], [1, col[2]]) },
          ...[-3, -1.5, 0, 1.5, 3].map((dx): Node => ({ d: `M${x + dx} ${top + 8}L${x + dx * 1.3} ${top + len + 1}`, stroke: col[2], sw: 0.6, op: 0.8 })),
          { d: `M${x - 2.2} ${top + 6}C${x - 3} ${top + len * 0.5} ${x - 3.3} ${top + len * 0.8} ${x - 3} ${top + len}`, stroke: '#FFFFFF90', sw: 1, cap: 'round' },
        ],
      },
      // gold cap + knot
      { e: [x, top + 4.5, 4.4, 2.6], fill: GOLD(x - 4, top + 2, x + 4, top + 7), stroke: OUT, sw: 1.4 },
      { c: [x, top + 0.5, 2.4], fill: col[1], stroke: OUT, sw: 1.3 },
      { c: [x - 0.7, top - 0.2, 0.7], fill: '#FFFFFFC0' },
      { e: [x - 1.5, top + 3.8, 1.4, 0.6], fill: '#FFFFFFD0' },
    ],
  };
}

// ================================================================ 1. oni ring
const HORN_L = 'M86 21C83 15 82 9 84 3C87 8 90 12 93 16Z';
const HORN_R = 'M103 19C107 14 110 9 110 3C113 9 112 16 109 22Z';
const ONI_FACE = 'M82 27C81 17 89 12 98 12C108 12 114 18 113 28C112 37 106 43 97 43C88 43 83 36 82 27Z';
const oniMask: Node = {
  tf: [{ t: [-1.5, 6] }, { r: 12, o: [97, 28] }, { s: [1.12, 1.12], o: [97, 30] }],
  a: [{ k: 'sway', a: 2.5, p: 4, o: [97, 40] }],
  g: [
    // horns (behind face)
    ...[HORN_L, HORN_R].flatMap((h, i): Node[] => [
      { d: h, stroke: OUT, sw: 3.2 },
      {
        clip: h,
        g: [
          { d: h, fill: lin(0, 3, 0, 22, [0, '#FFF6DE'], [0.6, '#F1DDB0'], [1, '#C9A36A']) },
          { d: i ? 'M109 3L114 3L114 24L109 22C111 15 112 9 109 3Z' : 'M84 3L80 3V20L86 21C84 15 83 9 84 3Z', fill: '#B38A52', op: 0.8 },
          { d: i ? 'M101 18L104 14L110 14L110 18Z' : 'M84 14L94 14L94 18L86 18Z', fill: '#E8A23A' },
          { d: i ? 'M102 13.5L105 10L111 10L111 13Z' : 'M83 9.5L91 9.5L91 13L84 13Z', fill: '#FFFFFF60' },
        ],
      },
    ]),
    { d: ONI_FACE, stroke: OUT, sw: 3.6 },
    {
      clip: ONI_FACE,
      g: [
        { d: ONI_FACE, fill: lin(84, 12, 110, 43, [0, '#FF6A5A'], [0.5, '#E2322E'], [1, '#9C1424']) },
        // cel shadow lower right
        { d: 'M114 22C112 36 104 42 94 44H116Z', fill: '#7E0E20', op: 0.85 },
        // light top-left
        { d: 'M83 24C83 16 90 13 97 13C91 15 87 19 86 26Z', fill: '#FF9C86' },
        { e: [90, 17.5, 3.6, 1.8], fill: '#FFFFFFD0', tf: [{ r: -25, o: [90, 17.5] }] },
        // gold forehead mark
        { d: 'M95 15.5L97.5 20L100 15.5Z', fill: '#F2C14E', stroke: '#8A5A10', sw: 0.6 },
      ],
    },
    // angry brows
    { d: 'M86 22.5L94 25.5', stroke: OUT, sw: 2.6, cap: 'round' },
    { d: 'M109 21.5L101 25', stroke: OUT, sw: 2.6, cap: 'round' },
    // big gold eyes
    ...[[90.5, 28.5], [104.5, 28]].flatMap(([x, y]): Node[] => [
      { e: [x, y, 3.8, 3.4], fill: '#FFE58A', stroke: OUT, sw: 1.5 },
      { c: [x + 0.3, y + 0.4, 1.9], fill: OUT },
      { c: [x - 1.1, y - 1.1, 1], fill: '#FFFFFF' },
    ]),
    // blush
    { e: [87.5, 34.5, 2.6, 1.4], fill: '#FFB0C0AA' },
    { e: [108, 34, 2.6, 1.4], fill: '#FFB0C0AA' },
    // grin with two fangs
    { d: 'M91 35.5C94 39.5 101 39.5 104 35', fill: '#5A0A1C', stroke: OUT, sw: 1.6, cap: 'round' },
    { d: 'M92.6 36.3L94 39.6L95.6 37.5Z', fill: '#FFFFFF', stroke: OUT, sw: 0.9 },
    { d: 'M99.7 37.6L101.4 39.4L102.6 36Z', fill: '#FFFFFF', stroke: OUT, sw: 0.9 },
  ],
};
const oni: Illo = {
  vb: V,
  nodes: [
    { c: [C, C, 47], fill: rad(C, C, 50, [0.72, '#FF3B3B00'], [0.84, '#FF3B3B30'], [1, '#FF3B3B00']) },
    ...ring({ light: '#4A3A5E', mid: '#1E1528', dark: '#0A0610', inner: '#E8B43F', outer: '#E8B43F' }),
    // red lacquer bands with gold studs
    ...[[100, 160], [190, 214], [292, 318]].flatMap(([a0, a1]): Node[] => [
      { d: arc(C, C, 39, a0, a1), stroke: '#B3142A', sw: 5.2 },
      { d: arc(C, C, 38.6, a0 + 2, a1 - 2), stroke: '#FF5A4E', sw: 1.4, cap: 'round' },
      { d: arc(C, C, 40.6, a0, a1), stroke: '#6E0816', sw: 1.4 },
      stud(...pt(39, a0), 1.9),
      stud(...pt(39, a1), 1.9),
    ]),
    // small gold ume (plum) studs on the black lacquer, three sizes
    ...([[250, 2.4], [55, 1.6], [70, 2.2], [176, 1.5]] as [number, number][]).map(([a, r]): Node => (stud(...pt(39, a), r))),
    { d: arc(C, C, 39, 200, 240), stroke: '#FFFFFFE0', sw: 1.4, cap: 'round' },
    // cord + tassel lower left
    { c: [...pt(41, 132), 2.6], fill: '#E2322E', stroke: OUT, sw: 1.4 },
    { d: `M${pt(42, 132).join(' ')}C24 92 20 92 21 96`, stroke: OUT, sw: 3.2, cap: 'round' },
    { d: `M${pt(42, 132).join(' ')}C24 92 20 92 21 96`, stroke: '#E2322E', sw: 1.6, cap: 'round' },
    tassel(21, 96, 13, ['#FF7A6A', '#E2322E', '#8E1020'], 0, 4),
    // little gold bell on the cord (story detail: the oni's charm)
    { a: [{ k: 'sway', a: 10, p: 3.2, o: [30, 89], ph: 0.2 }], g: [
      { d: 'M30 89V92', stroke: OUT, sw: 1 },
      { c: [30, 94.5, 2.8], fill: GOLD(27, 92, 33, 97), stroke: OUT, sw: 1.2 },
      { d: 'M28.2 95.4H31.8', stroke: '#8A5A10', sw: 0.7 },
      { c: [29.1, 93.5, 0.7], fill: '#FFFFFF' },
    ] },
    oniMask,
    glint(76, 12, 3.2, 0, '#FFE6A8'),
    glint(18, 40, 2.4, 0.5),
    glint(100, 92, 2.2, 0.3, '#FFE6A8'),
  ],
};

// ================================================================ 2. maple moon
/** Maple leaf around (cx, cy) with size s, rotated `rot` degrees (0 = tip up). */
function maple(cx: number, cy: number, s: number, rot: number): string {
  // Five fat lobes with pointed tips, joined by curved valleys. [tip angle from up, tip r, half width deg]
  const lobes: [number, number, number][] = [[-108, 0.62, 16], [-54, 0.9, 15], [0, 1, 14], [54, 0.9, 15], [108, 0.62, 16]];
  const P = (deg: number, r: number) => {
    const t = ((deg + rot - 90) * Math.PI) / 180;
    return `${f1(cx + Math.cos(t) * r * s)} ${f1(cy + Math.sin(t) * r * s)}`;
  };
  let d = `M${P(180, 0.16)}L${P(-150, 0.22)}`;
  lobes.forEach(([a, r, hw], i) => {
    const next = i < lobes.length - 1 ? (a + lobes[i + 1][0]) / 2 : 150;
    const vr = i < lobes.length - 1 ? 0.34 : 0.22;
    d += `Q${P(a - hw * 1.3, r * 0.8)} ${P(a - 4, r * 0.88)}L${P(a, r)}L${P(a + 4, r * 0.88)}Q${P(a + hw * 1.3, r * 0.8)} ${P(next, vr)}`;
  });
  return d + 'Z';
}
function mapleNode(cx: number, cy: number, s: number, rot: number, col: [string, string, string], sw = 1.6): Node[] {
  const d = maple(cx, cy, s, rot);
  const tip = (deg: number, r: number) => {
    const t = ((deg + rot - 90) * Math.PI) / 180;
    return `${f1(cx + Math.cos(t) * r * s)} ${f1(cy + Math.sin(t) * r * s)}`;
  };
  const stemT = ((180 + rot - 90) * Math.PI) / 180;
  return [
    { d: `M${f1(cx)} ${f1(cy)}L${f1(cx + Math.cos(stemT) * s * 0.55)} ${f1(cy + Math.sin(stemT) * s * 0.55)}`, stroke: OUT, sw: sw + 1, cap: 'round' },
    { d, stroke: OUT, sw, cap: 'round' },
    {
      clip: d,
      g: [
        { d, fill: lin(cx - s, cy - s, cx + s, cy + s, [0, col[0]], [0.5, col[1]], [1, col[2]]) },
        // shadow half (one side of the midrib)
        { d: `M${f1(cx)} ${f1(cy)}L${tip(0, 1.2)}L${tip(90, 1.4)}L${tip(180, 1.2)}Z`, fill: col[2], op: 0.45 },
        { d: `M${f1(cx)} ${f1(cy)}L${tip(0, 0.9)}M${f1(cx)} ${f1(cy)}L${tip(48, 0.75)}M${f1(cx)} ${f1(cy)}L${tip(-48, 0.75)}M${f1(cx)} ${f1(cy)}L${tip(100, 0.5)}M${f1(cx)} ${f1(cy)}L${tip(-100, 0.5)}`, stroke: '#FFE0A0', sw: 0.6, op: 0.85 },
      ],
    },
  ];
}
const RED: [string, string, string] = ['#FF7A4A', '#E2322E', '#9C1424'];
const ORANGE: [string, string, string] = ['#FFD36A', '#FF8C2A', '#C4501A'];
const AMBER: [string, string, string] = ['#FFE79A', '#F5B03A', '#C27A14'];
const drifter = (x: number, y: number, s: number, rot: number, col: [string, string, string], ph: number): Node => ({
  a: [{ k: 'drift', dx: -10, dy: 16, p: 5, ph }, { k: 'sway', a: 30, p: 2.5, o: [x, y], ph }],
  g: mapleNode(x, y, s, rot, col, 1.2),
});
const moonMaple: Illo = {
  vb: V,
  nodes: [
    // full moon behind the ring, only outside it
    {
      clip: OUTSIDE(42),
      g: [
        { c: [27, 27, 26], fill: rad(27, 27, 26, [0.75, '#FFE9A800'], [0.9, '#FFE9A855'], [1, '#FFE9A800']) },
        { c: [27, 27, 21], fill: rad(20, 20, 26, [0, '#FFFBE6'], [0.55, '#FFE6A0'], [1, '#E8B85A']), stroke: OUT, sw: 2.4, a: [{ k: 'pulse', a: 0.012, p: 5, o: [27, 27] }] },
        { c: [19, 25, 3.2], fill: '#E9C77A', op: 0.55 },
        { c: [27, 16, 2], fill: '#E9C77A', op: 0.5 },
        { c: [14, 34, 1.6], fill: '#E9C77A', op: 0.5 },
        // the moon rabbit, if you look closely
        { g: [
          { e: [21, 32, 4.4, 3.2], fill: '#D9AE5C', op: 0.6 },
          { c: [25.6, 28.6, 2.5], fill: '#D9AE5C', op: 0.6 },
          { d: 'M25 26.6C24 23 24.6 20.6 25.8 20.4C26.8 21.6 26.6 24 26.4 26.6ZM26.6 26.8C27.2 23.4 28.6 21.6 29.6 21.8C30 23.4 28.8 25.4 27.6 27.2Z', fill: '#D9AE5C', op: 0.6 },
          { c: [16.8, 31.4, 1.4], fill: '#D9AE5C', op: 0.6 },
        ] },
        { d: 'M12 22C13 14 19 9 26 8', stroke: '#FFFFFF', sw: 1.8, cap: 'round' },
      ],
    },
    // wood ring with gold edges
    ...ring({ light: '#E0A066', mid: '#A8622E', dark: '#5E3014', inner: '#F2C14E', outer: '#F2C14E' }),
    // wood grain
    ...([[150, 205, 38.2], [240, 300, 39.8], [320, 350, 38.4], [20, 60, 38.6], [95, 130, 40]] as [number, number, number][]).map(([a0, a1, r]): Node => ({ d: arc(C, C, r, a0, a1), stroke: '#6B3A18', sw: 0.7, cap: 'round', op: 0.7 })),
    { d: arc(C, C, 39, 200, 240), stroke: '#FFF3D6', sw: 1.5, cap: 'round' },
    ...([[200, 1.8], [250, 1.3], [290, 2], [340, 1.4], [150, 1.4]] as [number, number][]).map(([a, r]): Node => (stud(...pt(39, a), r))),
    // twig
    { d: 'M70 98C82 100 96 102 112 92', stroke: OUT, sw: 4, cap: 'round' },
    { d: 'M70 98C82 100 96 102 112 92', stroke: '#7A4420', sw: 2, cap: 'round' },
    // leaf cluster, lower right, sizes 1:2:3
    ...mapleNode(112, 82, 9, 40, ORANGE),
    ...mapleNode(80, 108, 9.5, 200, AMBER),
    ...mapleNode(100, 107, 14, 150, RED),
    ...mapleNode(98, 88, 13, 60, RED, 2),
    ...mapleNode(88, 100, 7, -40, ORANGE),
    // little acorn-like red berry pair (story detail)
    { c: [108, 96, 2.4], fill: rad(107, 95, 3, [0, '#FF9A8A'], [1, '#B3142A']), stroke: OUT, sw: 1 },
    { c: [112, 98.5, 2], fill: rad(111, 97.6, 2.6, [0, '#FF9A8A'], [1, '#B3142A']), stroke: OUT, sw: 1 },
    { c: [107.3, 95.2, 0.7], fill: '#FFFFFF' },
    // drifting leaves
    drifter(104, 46, 5, 20, ORANGE, 0),
    drifter(46, 6, 4, -30, RED, 0.35),
    drifter(14, 70, 3.6, 60, AMBER, 0.7),
    glint(42, 18, 2.6, 0.2, '#FFF6C8'),
    glint(8, 46, 2, 0.6, '#FFF6C8'),
    glint(114, 64, 2.4, 0.45, '#FFE6A8'),
  ],
};

// ================================================================ 3. koi lantern
/** Top-view koi drawn heading +x around (0, 0), body bent so both ends curl toward +y (it swims a clockwise curve). */
function koiShape(W: number) {
  const k = 0.011;
  const cy = (x: number) => k * x * x;
  const top: string[] = [];
  const bot: string[] = [];
  for (let i = 0; i <= 12; i++) {
    const x = 11 - i * 2.2;
    const t = i / 12;
    const w = W * (t < 0.3 ? 0.62 + 0.38 * Math.sin((t / 0.3) * (Math.PI / 2)) : 1 - ((t - 0.3) / 0.7) * 0.78);
    top.push(`${f1(x)} ${f1(cy(x) - w)}`);
    bot.push(`${f1(x)} ${f1(cy(x) + w)}`);
  }
  const nose = `${f1(15)} ${f1(cy(15))}`;
  const body = `M${nose}Q15 ${f1(cy(13) - W * 0.7)} ${top[0]}L${top.slice(1).join('L')}L${bot.slice().reverse().join('L')}Q15 ${f1(cy(13) + W * 0.7)} ${nose}Z`;
  const tx = -15.4;
  const ty = cy(tx);
  const tail = `M${f1(tx + 1)} ${f1(ty)}Q${f1(tx - 4)} ${f1(ty - W * 1.6)} ${f1(tx - 10)} ${f1(ty - W * 1.5)}Q${f1(tx - 6)} ${f1(ty + 0.6)} ${f1(tx - 9)} ${f1(ty + W * 1.9)}Q${f1(tx - 3)} ${f1(ty + W * 1.5)} ${f1(tx + 1)} ${f1(ty)}Z`;
  const finT = `M4 ${f1(cy(4) - W * 0.8)}Q1 ${f1(cy(4) - W * 2.3)} -4 ${f1(cy(4) - W * 2.1)}Q-2 ${f1(cy(4) - W * 1.2)} 0 ${f1(cy(0) - W * 0.8)}Z`;
  const finB = `M4 ${f1(cy(4) + W * 0.8)}Q1 ${f1(cy(4) + W * 2.3)} -4 ${f1(cy(4) + W * 2.1)}Q-2 ${f1(cy(4) + W * 1.2)} 0 ${f1(cy(0) + W * 0.8)}Z`;
  return { body, tail, finT, finB, cy, tx, ty };
}
/** A koi on the ring at angle `at` (radius r), swimming clockwise. `cap` is a head spot (tancho), `spots` body patches. */
function koi(at: number, r: number, sc: number, W: number, base: [string, string, string], spots: string, cap: string | null, ph: number): Node {
  const s = koiShape(W);
  const [x, y] = pt(r, at);
  const fin = (d: string): Node[] => [
    { d, fill: lin(0, -10, 0, 10, [0, '#FFFFFF'], [1, '#FFE9D6']), stroke: OUT, sw: 1.3 },
    { d, fill: base[1], op: 0.2 },
  ];
  return {
    a: [{ k: 'sway', a: 3, p: 3.4, o: [C, C], ph }],
    g: [{
    tf: [{ t: [x, y] }, { r: at + 90, o: [0, 0] }, { s: [sc, sc], o: [0, 0] }],
    g: [
      {
        a: [{ k: 'sway', a: 14, p: 1.3, o: [s.tx, s.ty], ph }],
        g: [
          { d: s.tail, fill: lin(s.tx - 10, 0, s.tx, 0, [0, '#FFFFFFE8'], [1, base[1]]), stroke: OUT, sw: 1.4 },
          { d: `M${f1(s.tx - 1)} ${f1(s.ty)}L${f1(s.tx - 7)} ${f1(s.ty - W)}M${f1(s.tx - 1)} ${f1(s.ty)}L${f1(s.tx - 7)} ${f1(s.ty + W * 1.1)}`, stroke: base[2], sw: 0.6, op: 0.7 },
        ],
      },
      { a: [{ k: 'flap', a: 0.35, p: 0.9, o: [4, 0], ph }], g: [...fin(s.finT), ...fin(s.finB)] },
      { d: s.body, stroke: OUT, sw: 2.6 },
      {
        clip: s.body,
        g: [
          { d: s.body, fill: base[0] },
          // shadow on the side facing away from the light, then light along the spine
          { d: `M-20 ${f1(s.cy(0) + W * 0.2)}H20V20H-20Z`, fill: base[1] },
          ...(spots ? ([
            { e: [-3, s.cy(-3) - W * 0.4, 4.2, 3], fill: spots },
            { e: [-11, s.cy(-11) + W * 0.3, 3, 2.2], fill: spots },
            { e: [5, s.cy(5) + W * 0.7, 2.4, 1.8], fill: spots },
          ] as Node[]) : []),
          ...(cap ? ([{ c: [11.5, s.cy(11.5), W * 0.7], fill: cap }] as Node[]) : []),
          { d: `M13 ${f1(s.cy(13) - W * 0.45)}Q4 ${f1(s.cy(4) - W * 0.75)} -6 ${f1(s.cy(-6) - W * 0.45)}`, stroke: '#FFFFFFD0', sw: 1, cap: 'round' },
          { d: `M10 ${f1(s.cy(10) + W * 0.9)}Q0 ${f1(s.cy(0) + W * 1.05)} -10 ${f1(s.cy(-10) + W * 0.6)}`, stroke: base[2], sw: 1.2, cap: 'round', op: 0.6 },
        ],
      },
      { c: [12, s.cy(12) - W * 0.55, 0.9], fill: OUT },
      { c: [12, s.cy(12) + W * 0.55, 0.9], fill: OUT },
      { d: `M14.6 ${f1(s.cy(14.6) - 1)}L16.6 ${f1(s.cy(15) - 2.4)}M14.6 ${f1(s.cy(14.6) + 1)}L16.6 ${f1(s.cy(15) + 2.4)}`, stroke: OUT, sw: 0.7, cap: 'round' },
    ] }],
  };
}
const LANT = 'M8 30C8 22 13 17 21 17C29 17 34 22 34 30C34 39 29 44 21 44C13 44 8 39 8 30Z';
const lantern: Node = {
  a: [{ k: 'sway', a: 4, p: 3.6, o: [21, 2] }],
  g: [
    { d: 'M21 0V14', stroke: OUT, sw: 2.4 },
    { d: 'M21 0V14', stroke: '#F2C14E', sw: 1 },
    // glow
    { c: [21, 30, 18], fill: rad(21, 30, 18, [0.55, '#FFC86A40'], [1, '#FFC86A00']), a: [{ k: 'twinkle', p: 2.2, min: 0.6 }] },
    { d: LANT, stroke: OUT, sw: 3 },
    {
      clip: LANT,
      g: [
        { d: LANT, fill: rad(17, 26, 20, [0, '#FFF9E0'], [0.55, '#FFE2A8'], [1, '#F5A84A']) },
        // ribs
        ...[-9, -4.5, 0, 4.5, 9].map((dx): Node => ({ d: `M${21 + dx} 17C${21 + dx * 1.5} 26 ${21 + dx * 1.5} 35 ${21 + dx} 44`, stroke: '#D88A3A', sw: 0.7, op: 0.8 })),
        // shadow right
        { d: 'M28 17C35 24 35 38 28 44H36V17Z', fill: '#E0782E', op: 0.55 },
        // painted koi (red and white)
        { d: 'M14 33C16 28 22 26 27 28C24 29 22 31 22 33C20 34.5 17 35 14 33Z', fill: '#E2322E', stroke: '#7E0E20', sw: 0.6 },
        { d: 'M14 33L10.5 30.5L11 35.5Z', fill: '#E2322E', stroke: '#7E0E20', sw: 0.6 },
        { c: [25, 28.8, 0.6], fill: OUT },
        { c: [19, 30.6, 1.3], fill: '#FFF9E0' },
        // ripples
        { d: 'M12 39C15 37.5 18 37.5 21 39M23 39C26 37.5 28 37.5 30 39', stroke: '#3AA6A0', sw: 0.8, cap: 'round' },
        { e: [14, 23, 3, 2], fill: '#FFFFFFD0' },
      ],
    },
    // dark wood caps
    { r: [13, 14, 16, 4.4, 1.6], fill: lin(0, 14, 0, 18, [0, '#3E4E5C'], [1, '#14202A']), stroke: OUT, sw: 1.8 },
    { r: [13, 42, 16, 4.4, 1.6], fill: lin(0, 42, 0, 46, [0, '#3E4E5C'], [1, '#14202A']), stroke: OUT, sw: 1.8 },
    { d: 'M15 15.4H24', stroke: '#F2C14E', sw: 0.9, cap: 'round' },
    { d: 'M15 43.4H24', stroke: '#F2C14E', sw: 0.9, cap: 'round' },
    // tiny tassel below
    tassel(21, 46.4, 7, ['#FFD36A', '#F2C14E', '#B07A1E'], 0.3, 1.6),
  ],
};
const koiLantern: Illo = {
  vb: V,
  nodes: [
    { c: [C, C, 47], fill: rad(C, C, 50, [0.72, '#3AE0D000'], [0.84, '#3AE0D030'], [1, '#3AE0D000']) },
    ...ring({ light: '#3FA6A0', mid: '#0E5E64', dark: '#062E36' }),
    // gold wave crests (seigaiha-like scallops), varied sizes
    ...([[200, 3], [225, 2.2], [250, 3.2], [280, 2.4], [305, 3], [335, 2.2], [150, 2.6], [175, 3.2], [8, 2.4], [125, 2.2]] as [number, number][]).flatMap(([a, s]): Node[] => {
      const [x, y] = pt(39.3, a);
      const rot = a + 90;
      return [
        {
          tf: [{ r: rot, o: [x, y] }],
          g: [
            { d: `M${f1(x - s * 1.3)} ${f1(y + s * 0.5)}C${f1(x - s * 1.2)} ${f1(y - s * 0.9)} ${f1(x + s * 0.6)} ${f1(y - s * 1.1)} ${f1(x + s * 0.9)} ${f1(y + s * 0.1)}C${f1(x + s * 0.4)} ${f1(y - s * 0.4)} ${f1(x - s * 0.3)} ${f1(y - s * 0.2)} ${f1(x - s * 0.1)} ${f1(y + s * 0.5)}`, stroke: '#F2C14E', sw: 0.95, cap: 'round' },
          ],
        },
      ];
    }),
    { d: arc(C, C, 39, 200, 240), stroke: '#FFFFFFD8', sw: 1.4, cap: 'round' },
    // little water splash where the koi break the surface
    // two koi round the lower right, heads chasing each other
    koi(34, 46.5, 1.08, 4.6, ['#FFFFFF', '#E2E8F0', '#9AA6B8'], '#FF5A2E', '#E2322E', 0),
    koi(98, 47.5, 0.94, 4.6, ['#FFC062', '#F08A24', '#B0500E'], '#FFF4DC', null, 0.5),
    // bubbles from the koi
    ...([[86, 111, 1.8, 0], [92, 106, 1.2, 0.3], [28, 108, 1.4, 0.6]] as [number, number, number, number][]).map(([x, y, r, ph]): Node => ({
      a: [{ k: 'drift', dx: 1, dy: -8, p: 3, ph }],
      g: [
        { c: [x, y, r], fill: '#E6FFFC80', stroke: '#FFFFFF', sw: 0.7 },
        { c: [x - r * 0.35, y - r * 0.35, r * 0.3], fill: '#FFFFFF' },
      ],
    })),
    lantern,
    glint(40, 6, 2.6, 0.1, '#FFE6A8'),
    glint(114, 30, 2.4, 0.55),
    glint(6, 84, 2, 0.35, '#BFF4FF'),
  ],
};

// ================================================================ 4. lucky daruma
const DAR = 'M80 104C76 96 77 86 84 81C88 78 93 77 97 77C102 77 106 78 110 81C117 86 118 96 114 104C110 112 104 116 97 116C90 116 84 112 80 104Z';
const FACE = 'M86 92C86 86 91 83 97 83C103 83 108 86 108 92C108 98 103 101 97 101C91 101 86 98 86 92Z';
const daruma: Node = {
  a: [{ k: 'sway', a: 4, p: 2.6, o: [97, 116] }],
  g: [
    { e: [97, 116.5, 15, 2.6], fill: '#24163A40' },
    { d: DAR, stroke: OUT, sw: 3.6 },
    {
      clip: DAR,
      g: [
        { d: DAR, fill: lin(80, 77, 114, 116, [0, '#FF6A5A'], [0.5, '#E2322E'], [1, '#9C1424']) },
        { d: 'M118 88C116 104 108 114 92 117H120Z', fill: '#7E0E20', op: 0.9 },
        { d: 'M79 98C78 88 84 80 94 78C88 82 84 88 83 98Z', fill: '#FF9C86' },
        { e: [86, 84, 3.6, 2], fill: '#FFFFFFE0', tf: [{ r: -35, o: [86, 84] }] },
        // gold belly scrolls
        { d: 'M88 108C90 104 95 104 95 107C95 109 92 109 92 107', stroke: '#F2C14E', sw: 1.4, cap: 'round' },
        { d: 'M106 108C104 104 99 104 99 107C99 109 102 109 102 107', stroke: '#F2C14E', sw: 1.4, cap: 'round' },
        { d: 'M97 104.5L98.2 107L97 109.5L95.8 107Z', fill: '#FFE58A', stroke: '#8A5A10', sw: 0.5 },
      ],
    },
    { d: FACE, stroke: OUT, sw: 1.8 },
    {
      clip: FACE,
      g: [
        { d: FACE, fill: rad(94, 88, 16, [0, '#FFFFFF'], [0.7, '#FFF4E6'], [1, '#F0D2B8']) },
        { d: 'M108 88C108 98 102 101 94 101H110Z', fill: '#E9C3A4', op: 0.7 },
      ],
    },
    // bold brows (painted like cranes' wings) and gold whisker swirls
    { d: 'M88.5 86.5C90 84.5 93 84 95 86', stroke: OUT, sw: 2, cap: 'round' },
    { d: 'M99 86C101 84 104 84.5 105.5 86.5', stroke: OUT, sw: 2, cap: 'round' },
    // painted eye (left) and blank eye (right): a wish still to come true
    { c: [91.5, 90.5, 3], fill: '#FFFFFF', stroke: OUT, sw: 1.3 },
    { c: [91.6, 90.7, 1.9], fill: OUT },
    { c: [90.9, 90, 0.7], fill: '#FFFFFF' },
    { c: [102.5, 90.5, 3], fill: '#FFFFFF', stroke: OUT, sw: 1.3 },
    // cheeks + smile + whiskers
    { e: [89, 95.6, 2, 1.1], fill: '#FF8FA0AA' },
    { e: [105, 95.6, 2, 1.1], fill: '#FF8FA0AA' },
    { d: 'M95 96.5C96 98 98 98 99 96.5', stroke: OUT, sw: 1.2, cap: 'round' },
    { d: 'M93 94.5C91.5 96.5 90 97 88.2 97.8M101 94.5C102.5 96.5 104 97 105.8 97.8', stroke: '#24163A99', sw: 0.9, cap: 'round' },
    { e: [98, 85, 2.6, 0.9], fill: '#FFFFFF' },
  ],
};
// Gold cloud scroll (a double curl) at (x, y), size s, rotated with the ring.
function cloud(x: number, y: number, s: number, rot: number): Node {
  return {
    tf: [{ r: rot, o: [x, y] }],
    g: [
      { d: `M${f1(x - s * 2)} ${f1(y + s * 0.5)}C${f1(x - s * 2)} ${f1(y - s * 0.8)} ${f1(x - s * 0.4)} ${f1(y - s * 0.8)} ${f1(x - s * 0.5)} ${f1(y + 0.1 * s)}C${f1(x - s * 0.6)} ${f1(y + s * 0.6)} ${f1(x - s * 1.3)} ${f1(y + s * 0.4)} ${f1(x - s * 1.1)} ${f1(y - s * 0.05)}M${f1(x - s * 0.5)} ${f1(y + 0.1 * s)}C${f1(x - s * 0.2)} ${f1(y - s * 1.1)} ${f1(x + s * 1.8)} ${f1(y - s * 1.1)} ${f1(x + s * 1.6)} ${f1(y + s * 0.3)}C${f1(x + s * 1.4)} ${f1(y + s * 0.9)} ${f1(x + s * 0.5)} ${f1(y + s * 0.6)} ${f1(x + s * 0.7)} ${f1(y)}`, stroke: '#5A0A1C', sw: 2, cap: 'round' },
      { d: `M${f1(x - s * 2)} ${f1(y + s * 0.5)}C${f1(x - s * 2)} ${f1(y - s * 0.8)} ${f1(x - s * 0.4)} ${f1(y - s * 0.8)} ${f1(x - s * 0.5)} ${f1(y + 0.1 * s)}C${f1(x - s * 0.6)} ${f1(y + s * 0.6)} ${f1(x - s * 1.3)} ${f1(y + s * 0.4)} ${f1(x - s * 1.1)} ${f1(y - s * 0.05)}M${f1(x - s * 0.5)} ${f1(y + 0.1 * s)}C${f1(x - s * 0.2)} ${f1(y - s * 1.1)} ${f1(x + s * 1.8)} ${f1(y - s * 1.1)} ${f1(x + s * 1.6)} ${f1(y + s * 0.3)}C${f1(x + s * 1.4)} ${f1(y + s * 0.9)} ${f1(x + s * 0.5)} ${f1(y + s * 0.6)} ${f1(x + s * 0.7)} ${f1(y)}`, stroke: '#FFD966', sw: 1, cap: 'round' },
    ],
  };
}
const coin: Node = {
  a: [{ k: 'sway', a: 9, p: 3, o: [26, 88] }],
  g: [
    { d: 'M26 88C24 94 25 98 24 102', stroke: OUT, sw: 3, cap: 'round' },
    { d: 'M26 88C24 94 25 98 24 102', stroke: '#E2322E', sw: 1.5, cap: 'round' },
    {
      a: [{ k: 'sway', a: 6, p: 1.8, o: [24, 102] }],
      g: [
        { c: [24, 109, 7.4], fill: GOLD(18, 102, 30, 116), stroke: OUT, sw: 2.2 },
        { c: [24, 109, 5.2], stroke: '#B07A1E', sw: 0.9 },
        { r: [21.6, 106.6, 4.8, 4.8, 0.6], fill: '#7E0E20', stroke: OUT, sw: 1.2 },
        { d: 'M18.8 106C19.8 103.8 21.6 102.6 23.6 102.4', stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
        { d: 'M29 111.5L27.6 113.4', stroke: '#8A5A10', sw: 0.8, cap: 'round' },
      ],
    },
    // red knot at the top
    { d: 'M22.5 86.5L26 88L22.5 90.5ZM29.5 86.5L26 88L29.5 90.5Z', fill: '#E2322E', stroke: OUT, sw: 1 },
    { c: [26, 88, 1.8], fill: '#FF5A4E', stroke: OUT, sw: 1 },
  ],
};
const luckyDaruma: Illo = {
  vb: V,
  nodes: [
    { c: [C, C, 47], fill: rad(C, C, 50, [0.72, '#FFD36A00'], [0.84, '#FFD36A38'], [1, '#FFD36A00']) },
    ...ring({ light: '#FF6A5A', mid: '#D6202A', dark: '#7E0E20' }),
    // gold cloud scrolls on the lacquer, three sizes, uneven spacing
    cloud(...pt(39, 205), 2.1, 205 + 90),
    cloud(...pt(39, 262), 1.5, 262 + 90),
    cloud(...pt(39, 300), 2.1, 300 + 90),
    cloud(...pt(39, 345), 1.4, 345 + 90),
    cloud(...pt(39, 165), 1.6, 165 + 90),
    { d: arc(C, C, 39, 222, 246), stroke: '#FFFFFFE0', sw: 1.4, cap: 'round' },
    // a little puffy gold cloud breaking out at the top left
    { a: [{ k: 'hover', a: 1.5, p: 4 }], g: [
      { d: 'M10 28C8 24 12 20 16 22C17 17 24 16 26 21C30 19 34 23 31 27Z', fill: lin(10, 17, 30, 28, [0, '#FFF6C8'], [1, '#F2C14E']), stroke: OUT, sw: 1.8 },
      { d: 'M14 25C15 23 17 23 18 24', stroke: '#B07A1E', sw: 0.9, cap: 'round' },
      { d: 'M14 21.5C16 19.8 18 19.8 19 20.5', stroke: '#FFFFFF', sw: 1, cap: 'round' },
    ] },
    coin,
    daruma,
    glint(72, 110, 2.6, 0.1, '#FFE6A8'),
    glint(108, 22, 3, 0.55, '#FFE6A8'),
    glint(36, 6, 2, 0.3),
  ],
};

export const DECOS5: Record<string, Illo> = { oni_ring: oni, maple_moon: moonMaple, koi_lantern: koiLantern, lucky_daruma: luckyDaruma };
