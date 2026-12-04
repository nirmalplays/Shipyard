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
const BACK: [string, string, string] = ['#C2563A', '#8E2A22', '#5A1214'];
/** A maple leaf with a little 3D curl: tilted and foreshortened about its centre. */
const leafG = (x: number, y: number, s: number, rot: number, col: [string, string, string], squash = 1, tilt = 0, sw = 1.6, a?: Node['a']): Node => ({
  a,
  g: [{ tf: [{ r: tilt, o: [x, y] }, { s: [1, squash], o: [x, y] }, { r: -tilt, o: [x, y] }], g: mapleNode(x, y, s, rot, col, sw) }],
});
const drifter = (x: number, y: number, s: number, rot: number, col: [string, string, string], dx: number, dy: number, ph: number, p = 6): Node => ({
  a: [{ k: 'drift', dx, dy, p, ph }],
  g: [leafG(x, y, s, rot, col, 0.7, 30, 1.2, [{ k: 'sway', a: 35, p: 2.2, o: [x, y], ph }, { k: 'flap', a: 0.5, p: 1.6, o: [x, y], ph }])],
});
/** A small carved maple-leaf inlay sunk into the wood (gold, with a dark carved edge). */
const inlay = (a: number, s: number, rot: number): Node => {
  const [x, y] = pt(39, a);
  const d = maple(x, y, s, rot);
  return { g: [
    { d, stroke: '#4A2410', sw: 1.4 },
    { d, fill: rad(x - s * 0.4, y - s * 0.5, s * 1.6, [0, '#FFF3B8'], [0.5, '#F2C14E'], [1, '#A86A16']) },
    { c: [x - s * 0.25, y - s * 0.3, s * 0.18], fill: '#FFFFFF' },
  ] };
};
const RABBIT = '#B06A26';
const moonMaple: Illo = {
  vb: V,
  nodes: [
    // full moon behind the ring, only outside it
    {
      clip: OUTSIDE(42.5),
      g: [
        { c: [25, 25, 28], fill: rad(25, 25, 28, [0.72, '#FFE9A800'], [0.86, '#FFE9A860'], [1, '#FFE9A800']), a: [{ k: 'pulse', a: 0.03, p: 4, o: [25, 25] }] },
        { c: [25, 25, 22], stroke: OUT, sw: 2.6 },
        {
          clip: 'M3 25A22 22 0 1 0 47 25A22 22 0 1 0 3 25Z',
          g: [
            { c: [25, 25, 22], fill: rad(17, 17, 30, [0, '#FFFCEB'], [0.5, '#FFEBB0'], [1, '#EDBF62']) },
            { d: 'M47 14C44 34 32 46 12 47H50V10Z', fill: '#E3AE52', op: 0.6 },
            // the moon rabbit pounding mochi
            { tf: [{ t: [1, 3] }], a: [{ k: 'bob', a: 0.5, p: 1.2 }], g: [
              { e: [11, 32, 3, 1.3], fill: RABBIT },
              { e: [13, 25.5, 4.3, 5.6], fill: RABBIT, tf: [{ r: -15, o: [13, 25.5] }] },
              { c: [9.2, 28.4, 1.7], fill: RABBIT },
              { c: [16.2, 17.8, 3.5], fill: RABBIT },
              { e: [13.4, 10.6, 1.4, 4.6], fill: RABBIT, tf: [{ r: -24, o: [13.4, 10.6] }] },
              { e: [16.8, 10, 1.4, 4.6], fill: RABBIT, tf: [{ r: 6, o: [16.8, 10] }] },
              { c: [17.6, 17.2, 0.7], fill: '#FFF6D8' },
              { d: 'M15 22L22.5 13', stroke: RABBIT, sw: 1.8, cap: 'round' },
              { r: [19.5, 9.6, 6, 3.4, 1], fill: RABBIT, tf: [{ r: 40, o: [22.5, 11.3] }] },
              { d: 'M19.5 22.5H29.5L28.3 27.2C27.1 28.6 21.9 28.6 20.7 27.2Z', fill: RABBIT },
              { e: [24.5, 22.4, 5.2, 1.4], fill: RABBIT },
              { e: [24.5, 21.4, 3.2, 1.6], fill: '#FFFBF0' },
            ] },
            { d: 'M5.5 30C5 24 6 19 8.5 15', stroke: '#FFFFFF', sw: 2, cap: 'round' },
          ],
        },
      ],
    },
    // the branch grows from behind the ring and sweeps outward along its curve
    { d: `M${pt(38, 60).join(' ')}L${pt(48, 52).join(' ')}`, stroke: OUT, sw: 4.4, cap: 'round' },
    { d: arc(C, C, 48, 8, 88), stroke: OUT, sw: 4.4, cap: 'round' },
    { d: `M${pt(38, 60).join(' ')}L${pt(48, 52).join(' ')}`, stroke: '#7A4420', sw: 2.2, cap: 'round' },
    { d: arc(C, C, 48, 8, 88), stroke: '#7A4420', sw: 2.2, cap: 'round' },
    { d: arc(C, C, 47.4, 20, 70), stroke: '#B07A48', sw: 0.8, cap: 'round' },
    // warm wood ring: two-tone band, grain, lacquer shine
    { c: [C, C, 39], stroke: OUT, sw: 8.8 },
    { c: [C, C, 40.3], stroke: lin(30, 20, 90, 100, [0, '#A86434'], [1, '#5E3014']), sw: 3 },
    { c: [C, C, 37.6], stroke: lin(30, 20, 90, 100, [0, '#E9AE72'], [1, '#9A5A2A']), sw: 2.8 },
    { d: arc(C, C, 39, -10, 120), stroke: '#4A2410', sw: 5, op: 0.4 },
    ...([[150, 200, 38.3], [212, 236, 40.4], [255, 300, 37.6], [315, 350, 40.2], [18, 52, 38], [95, 140, 40.6], [160, 178, 40.6]] as [number, number, number][]).map(([a0, a1, r]): Node => ({ d: arc(C, C, r, a0, a1), stroke: '#5A2C10', sw: 0.6, cap: 'round', op: 0.6 })),
    { c: [C, C, 36.3], stroke: '#F2C14E', sw: 1 },
    { d: arc(C, C, 38.2, 198, 244), stroke: '#FFF1D6', sw: 1.6, cap: 'round' },
    { d: arc(C, C, 38.2, 250, 258), stroke: '#FFF1D6', sw: 1.6, cap: 'round' },
    { d: arc(C, C, 41.2, 205, 230), stroke: '#FFFFFF55', sw: 0.8, cap: 'round' },
    inlay(205, 3.8, 205 + 90),
    inlay(300, 3.2, 300 + 90),
    // a carved knot
    { e: [...pt(39, 155), 2.2, 1.4], fill: '#5A2C10', stroke: '#3A1A08', sw: 0.7, tf: [{ r: 245, o: pt(39, 155) }] },
    { e: [...pt(39, 155), 1, 0.6], fill: '#8A4E24', tf: [{ r: 245, o: pt(39, 155) }] },
    // leaves along the branch, sizes 1:2:3, one showing its darker back
    leafG(...pt(50, 88), 8.5, 175, BACK, 0.7, 10, 1.4),
    leafG(...pt(49, 70), 11, 160, AMBER, 0.85, 70),
    leafG(...pt(52, 44), 15, 120, RED, 0.92, 20, 2, [{ k: 'sway', a: 3, p: 3.4, o: pt(48, 44) }]),
    leafG(...pt(49.5, 20), 10.5, 80, ORANGE, 0.8, -30, 1.6, [{ k: 'sway', a: 4, p: 3, o: pt(48, 18), ph: 0.4 }]),
    leafG(...pt(53, 60), 6.5, 200, ORANGE, 0.75, -40, 1.3),
    leafG(...pt(50, 2), 5, 70, RED, 0.7, 20, 1.2),
    // drifting leaves, two heading to the moon
    drifter(110, 30, 4.6, 20, ORANGE, -52, -16, 0, 6.5),
    drifter(96, 12, 4, -30, RED, -44, 4, 0.5, 6),
    drifter(10, 76, 3.6, 60, AMBER, 2, 18, 0.25, 5),
    glint(52, 10, 2.6, 0.2, '#FFF6C8'),
    glint(6, 52, 2, 0.6, '#FFF6C8'),
    glint(116, 104, 2.4, 0.45, '#FFE6A8'),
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
// Weighted daruma: narrow head, wide heavy bottom. Sits outside the face circle; only its back touches the ring.
const DAR = 'M99 76C106.5 76 111 80.5 111.5 87C116 91.5 117.6 99 116.2 106C114.4 113.5 107.5 118 99 118C90.5 118 83.6 113.5 81.8 106C80.4 99 82 91.5 86.5 87C87 80.5 91.5 76 99 76Z';
const FACE = 'M89 88.5C89 82.5 93.5 79.5 99 79.5C104.5 79.5 109 82.5 109 88.5C109 95 104.5 98.5 99 98.5C93.5 98.5 89 95 89 88.5Z';
const INK = '#2A1A30';
const daruma: Node = {
  tf: [{ r: 6, o: [99, 118] }],
  a: [{ k: 'sway', a: 4, p: 2.6, o: [99, 118] }],
  g: [
    { d: DAR, stroke: OUT, sw: 3.6 },
    {
      clip: DAR,
      g: [
        { d: DAR, fill: lin(82, 76, 116, 118, [0, '#FF6A5A'], [0.5, '#E2322E'], [1, '#A0142A']) },
        { d: 'M117 90C116 107 108 117 91 119H120V90Z', fill: '#7E0E20', op: 0.9 },
        { d: 'M82 102C81 94 84 88 88.5 85.5C86 91 85 96 85.6 103Z', fill: '#FF9C86' },
        { e: [91.5, 80.2, 3.2, 1.5], fill: '#FFFFFFE0', tf: [{ r: -35, o: [91.5, 80.2] }] },
        { d: 'M83.5 108C86 114 92 116.6 99 116.8', stroke: '#FFB4A0', sw: 1.2, cap: 'round', op: 0.8 },
        // gold scroll markings on the belly sides
        { d: 'M85.6 104.6C87 100.6 91.4 100.6 91.4 103.6C91.4 105.6 88.6 105.6 88.6 103.8', stroke: '#F2C14E', sw: 1.5, cap: 'round' },
        { d: 'M112.4 104.6C111 100.6 106.6 100.6 106.6 103.6C106.6 105.6 109.4 105.6 109.4 103.8', stroke: '#F2C14E', sw: 1.5, cap: 'round' },
      ],
    },
    // gold fuku plaque on the belly with painted brush strokes
    { e: [99, 108.6, 6.6, 5], fill: rad(97, 106.6, 8, [0, '#FFF6C8'], [0.5, '#F2C14E'], [1, '#B07A1E']), stroke: OUT, sw: 1.4 },
    { d: 'M95.6 106.4H102.4M99 104.4V112.4M96.4 109H101.6M97 111.6H101', stroke: '#8E1020', sw: 1.3, cap: 'round' },
    { e: [96, 105.6, 1.6, 0.7], fill: '#FFFFFF' },
    // white face panel with a gold border
    { d: FACE, stroke: '#F2C14E', sw: 4 },
    { d: FACE, stroke: OUT, sw: 1.6 },
    {
      clip: FACE,
      g: [
        { d: FACE, fill: rad(96, 86, 16, [0, '#FFFFFF'], [0.7, '#FFF6EA'], [1, '#F2D6BE']) },
        { d: 'M109 85C109 96 103 99 95 99H110Z', fill: '#E9C3A4', op: 0.7 },
      ],
    },
    // painted eyebrows
    { d: 'M90.8 84C92.2 81.6 95 81.2 96.8 82.6', stroke: INK, sw: 1.9, cap: 'round' },
    { d: 'M101.2 82.6C103 81.2 105.8 81.6 107.2 84', stroke: INK, sw: 1.9, cap: 'round' },
    // painted eye (left) and blank eye (right): a wish still in progress
    { c: [94.6, 88.2, 2.9], fill: '#FFFFFF', stroke: OUT, sw: 1.3 },
    { c: [94.8, 88.6, 1.6], fill: OUT },
    { c: [94, 87.6, 0.75], fill: '#FFFFFF' },
    { c: [103.4, 88.2, 2.9], fill: '#FFFFFF', stroke: OUT, sw: 1.3 },
    // nose, painted moustache curls and beard strokes
    { d: 'M98.3 90.8Q99 91.8 99.7 90.8', stroke: INK, sw: 0.9, cap: 'round' },
    { d: 'M98.2 92.6C96.6 94.2 94.2 94.2 93.2 92.6C92.6 91.6 93.6 90.8 94.2 91.6M99.8 92.6C101.4 94.2 103.8 94.2 104.8 92.6C105.4 91.6 104.4 90.8 103.8 91.6', stroke: '#5A4A60', sw: 1.1, cap: 'round' },
    { d: 'M95.6 96.6C97.6 98 100.4 98 102.4 96.6', stroke: '#5A4A60', sw: 0.9, cap: 'round', op: 0.7 },
    { d: 'M97.8 94.6Q99 95.6 100.2 94.6', stroke: '#C2283A', sw: 1, cap: 'round' },
    { e: [91.4, 93.4, 2, 1.1], fill: '#FF8FA0CC' },
    { e: [106.6, 93.4, 2, 1.1], fill: '#FF8FA0CC' },
  ],
};
// Classic auspicious cloud: three round spiral puffs and a swept tail, two-tone gold. Local +y points at the ring centre.
const PUFFS: [number, number, number][] = [[-4.6, -0.6, 3.6], [0.8, -2.6, 4.6], [5.8, -0.4, 3.3]];
const CLOUD_TAIL = 'M-8 1.6C-11 3.2 -14.5 3 -15.5 0.6C-16.2 -1.2 -14.4 -2.6 -13 -1.4';
const spiral = (x: number, y: number, r: number) =>
  `M${f1(x + r * 0.62)} ${f1(y + r * 0.1)}A${f1(r * 0.6)} ${f1(r * 0.6)} 0 1 0 ${f1(x - r * 0.05)} ${f1(y + r * 0.6)}A${f1(r * 0.42)} ${f1(r * 0.42)} 0 0 1 ${f1(x - r * 0.2)} ${f1(y - r * 0.2)}`;
function cloud(a: number, r: number, sc: number, anim?: Node['a']): Node {
  const [x, y] = pt(r, a);
  return {
    a: anim,
    g: [{
      tf: [{ t: [x, y] }, { r: a + 90, o: [0, 0] }, { s: [sc, sc], o: [0, 0] }],
      g: [
        { d: CLOUD_TAIL, stroke: OUT, sw: 3.6, cap: 'round' },
        { e: [0.6, 1, 8.6, 2.6], stroke: OUT, sw: 2.4 },
        ...PUFFS.map(([px, py, pr]): Node => ({ c: [px, py, pr], stroke: OUT, sw: 2.4 })),
        { e: [0.6, 1, 8.6, 2.6], fill: lin(0, -1.6, 0, 3.6, [0, '#F2C14E'], [1, '#C4861C']) },
        { d: CLOUD_TAIL, stroke: '#E8AE34', sw: 1.6, cap: 'round' },
        ...PUFFS.flatMap(([px, py, pr]): Node[] => [
          { c: [px, py, pr], fill: rad(px - pr * 0.4, py - pr * 0.5, pr * 1.7, [0, '#FFF6C8'], [0.45, '#F7CC5A'], [1, '#C4861C']) },
          { d: spiral(px, py, pr), stroke: '#A86A16', sw: 0.9, cap: 'round' },
        ]),
        { e: [-0.8, -5.4, 1.6, 0.8], fill: '#FFFFFF', tf: [{ r: -20, o: [-0.8, -5.4] }] },
      ],
    }],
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
    { d: 'M22.5 86.5L26 88L22.5 90.5ZM29.5 86.5L26 88L29.5 90.5Z', fill: '#E2322E', stroke: OUT, sw: 1 },
    { c: [26, 88, 1.8], fill: '#FF5A4E', stroke: OUT, sw: 1 },
  ],
};
const luckyDaruma: Illo = {
  vb: V,
  nodes: [
    { c: [C, C, 47], fill: rad(C, C, 50, [0.72, '#FFD36A00'], [0.84, '#FFD36A38'], [1, '#FFD36A00']) },
    // red lacquer ring: bevelled highlight, darker inner lip
    { c: [C, C, 39], stroke: OUT, sw: 8.8 },
    { c: [C, C, 39], stroke: lin(30, 25, 90, 95, [0, '#FF6A5A'], [0.45, '#D6202A'], [1, '#8E1020']), sw: 5.6 },
    { d: arc(C, C, 39.8, -10, 120), stroke: '#6E0816', sw: 4, cap: 'round', op: 0.6 },
    { c: [C, C, 36.3], stroke: '#5A0A1C', sw: 1.8 },
    { c: [C, C, 41.7], stroke: '#F2C14E', sw: 1 },
    { d: arc(C, C, 40.6, 185, 285), stroke: '#FFB4A0', sw: 1, cap: 'round' },
    { d: arc(C, C, 38.6, 200, 246), stroke: '#FFFFFFE0', sw: 1.6, cap: 'round' },
    { d: arc(C, C, 38.6, 252, 260), stroke: '#FFFFFFE0', sw: 1.6, cap: 'round' },
    // bold gold clouds wrapping the band, one bursting off the top left
    cloud(158, 40, 1.05),
    cloud(284, 40, 1.2),
    cloud(338, 40, 1),
    cloud(100, 40, 0.95),
    cloud(224, 43.5, 1.45, [{ k: 'pulse', a: 0.03, p: 3, o: pt(43.5, 224) }]),
    coin,
    daruma,
    glint(72, 112, 2.6, 0.1, '#FFE6A8'),
    glint(110, 24, 3, 0.55, '#FFE6A8'),
    glint(50, 8, 2, 0.3),
  ],
};

export const DECOS5: Record<string, Illo> = { oni_ring: oni, maple_moon: moonMaple, koi_lantern: koiLantern, lucky_daruma: luckyDaruma };
