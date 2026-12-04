// Avatar decorations, round 4. View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// Same house style as decosHd: one chunky focal object breaking out of the ring, bold dark outline,
// 3-tone cel shading clipped to each silhouette, a connecting ribbon round the ring, light motion. Original designs.
import { arc, heart, Illo, leaf, lin, Node, pixels, rad, sparkle, star } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';
const f = (n: number) => Math.round(n * 100) / 100;
/** Point on a circle round the avatar centre (degrees, 0 = right, clockwise). */
const P = (a: number, r: number, cx = 60, cy = 60): [number, number] => [f(cx + Math.cos((a * Math.PI) / 180) * r), f(cy + Math.sin((a * Math.PI) / 180) * r)];
/** A wavy line following the ring from angle a0 to a1. */
const wavy = (a0: number, a1: number, r: number, amp: number, waves: number, ph = 0) => {
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 2.5));
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + (a1 - a0) * t;
    const [x, y] = P(a, r + Math.sin(t * Math.PI * 2 * waves + ph) * amp);
    d += `${i ? 'L' : 'M'}${x} ${y}`;
  }
  return d;
};
/** Ring band between radii r and R (a donut), for clipping. */
const annulus = (R: number, r: number, cx = 60, cy = 60) =>
  `M${cx + R} ${cy}A${R} ${R} 0 1 1 ${cx - R} ${cy}A${R} ${R} 0 1 1 ${cx + R} ${cy}ZM${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}Z`;

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.4, ph, min: 0.25 }, { k: 'pulse', a: 0.3, p: 2.4, o: [x, y], ph }],
});

// ================================================================ latte cat
// A foam cat peeking out of a pink mug, paws on the rim. Steam rises round the ring and ends in a heart.
const MUG_BODY = 'M-16 0A16 5 0 0 0 16 0L14.5 17C14 23 8 26 0 26C-8 26 -14 23 -14.5 17Z';
const CAT_HEAD =
  'M-12 1C-13.2 -5 -12.6 -9.5 -10.6 -12.4L-10.6 -19.6Q-10.4 -21.4 -8.8 -20.4L-4.2 -15.4C-1.6 -16.2 1.6 -16.2 4.2 -15.4L8.8 -20.4Q10.4 -21.4 10.6 -19.6L10.6 -12.4C12.6 -9.5 13.2 -5 12 1Z';
const SAUCER = 'M-24 25C-24 21.5 -13 19.5 0 19.5C13 19.5 24 21.5 24 25C24 29 13 31.5 0 31.5C-13 31.5 -24 29 -24 25Z';
const mug: Node = {
  tf: [{ t: [94, 90] }, { s: [0.84, 0.84] }],
  g: [
    // saucer
    { d: SAUCER, stroke: OUT, sw: 3.4 },
    { clip: SAUCER, g: [
      { d: SAUCER, fill: '#FFF4E6' },
      { d: 'M-24 25C-20 30 20 30 24 25V33H-24Z', fill: '#E7CBA8' },
      { e: [0, 24.2, 15, 3], fill: '#E9D2B4' },
      { d: 'M-20 23C-14 21 -6 20.4 2 20.4', stroke: '#FFFFFF', sw: 1.4, cap: 'round' },
    ] },
    // handle
    { d: 'M14.5 4C26 2 27 18 13.4 18.6', stroke: OUT, sw: 7.6, cap: 'round' },
    { d: 'M14.5 4C26 2 27 18 13.4 18.6', stroke: lin(14, 2, 24, 18, [0, '#FF9DB6'], [1, '#C9456E']), sw: 4, cap: 'round' },
    { d: 'M17 4.6C21 4.6 23 7.4 23.2 10', stroke: '#FFD3DF', sw: 1.2, cap: 'round' },
    // rim back + coffee
    { e: [0, 0, 16, 5], fill: '#FFE3EA', stroke: OUT, sw: 3 },
    { e: [0, 0.4, 13.4, 3.6], fill: rad(0, 0, 14, [0, '#D99A5E'], [0.7, '#A5622F'], [1, '#6E3A18']) },
    // the foam cat
    { a: [{ k: 'bob', a: 0.6, p: 3.2 }], g: [
      { d: CAT_HEAD, stroke: OUT, sw: 3.2 },
      { clip: CAT_HEAD, g: [
        { d: CAT_HEAD, fill: '#FFF7EC' },
        { d: 'M4 -16C11 -13 14 -6 13 2H16V-22Z', fill: '#EDD9C1' },
        { d: 'M-13 -2C-6 2 6 2 13 -2V3H-13Z', fill: '#E2C6A2' },
        { e: [-6.4, -11.4, 3.6, 1.6], fill: '#FFFFFF', tf: [{ r: -24, o: [-6.4, -11.4] }] },
        // cinnamon tabby stripes dusted on the forehead
        { d: 'M0 -15.6V-12.4M-2.6 -15.2L-2 -12.8M2.6 -15.2L2 -12.8', stroke: '#C27A45', sw: 1.2, cap: 'round' },
        { d: 'M-12 -6C-11 -9 -10 -10.5 -8.6 -11.6', stroke: '#FFFFFF', sw: 1.1, cap: 'round' },
      ] },
      // inner ears
      { d: 'M-9.4 -13.6L-9.3 -18.4L-5.9 -14.9Z', fill: '#FF9DB6' },
      { d: 'M9.4 -13.6L9.3 -18.4L5.9 -14.9Z', fill: '#F07FA0' },
      // happy closed eyes
      { d: 'M-7.6 -6.6Q-5.4 -9.4 -3.2 -6.6M3.2 -6.6Q5.4 -9.4 7.6 -6.6', stroke: OUT, sw: 1.3, cap: 'round' },
      { e: [-7.8, -3.6, 2, 1.1], fill: '#FF9DB699' },
      { e: [7.8, -3.6, 2, 1.1], fill: '#FF9DB699' },
      { d: 'M-1.1 -5.2H1.1L0 -4Z', fill: '#E8577E', stroke: '#E8577E', sw: 0.6 },
      { d: 'M-2.2 -3.1Q-1.1 -1.9 0 -3.2Q1.1 -1.9 2.2 -3.1', stroke: OUT, sw: 0.9, cap: 'round' },
      // whiskers poke out past the head
      { d: 'M-10.6 -4.6L-15.6 -5.8M-10.6 -3L-15.4 -2.4M10.6 -4.6L15.6 -5.8M10.6 -3L15.4 -2.4', stroke: OUT, sw: 0.8, cap: 'round' },
    ] },
    // mug body
    { d: MUG_BODY, stroke: OUT, sw: 3.4 },
    { clip: MUG_BODY, g: [
      { d: MUG_BODY, fill: lin(-16, 0, 16, 0, [0, '#FFB4C8'], [0.45, '#FF8AAA'], [1, '#D9577E']) },
      { d: 'M7 0C11 10 10 20 4 27H18V0Z', fill: '#B8406A', op: 0.55 },
      { d: 'M-16 0A16 5 0 0 0 16 0V3.6A16 5 0 0 1 -16 3.6Z', fill: '#C9456E', op: 0.55 },
      { d: 'M-11.6 7C-11.4 13 -10.4 18 -8 21.6', stroke: '#FFE3EA', sw: 2.2, cap: 'round' },
      // little paw-print decal
      { e: [-0.6, 15.6, 2.8, 2.2], fill: '#FFF4F7' },
      { c: [-3.6, 12.4, 1.1], fill: '#FFF4F7' },
      { c: [-1.4, 11.3, 1.15], fill: '#FFF4F7' },
      { c: [1, 11.5, 1.1], fill: '#FFF4F7' },
      { c: [2.8, 13, 1], fill: '#FFF4F7' },
    ] },
    // front lip of the rim
    { d: 'M-16 0A16 5 0 0 0 16 0', stroke: OUT, sw: 3 },
    { d: 'M-13 2.6A16 5 0 0 0 4 4.8', stroke: '#FFE3EA', sw: 1.1, cap: 'round' },
    // paws on the rim
    ...[-7.4, 6.6].map((x): Node => ({ g: [
      { e: [x, 2.6, 3.4, 2.5], fill: '#FFF7EC', stroke: OUT, sw: 1.6 },
      { d: `M${x - 1.1} 3.4V4.8M${x + 1.1} 3.4V4.8`, stroke: '#D2B48F', sw: 0.8, cap: 'round' },
    ] })),
  ],
};
const COOKIE_R = 9;
const cookiePath = (() => {
  const [x1, y1] = P(-15, COOKIE_R, 0, 0);
  const [x2, y2] = P(-75, COOKIE_R, 0, 0);
  const [mx, my] = P(-45, 5.4, 0, 0);
  return `M${x1} ${y1}A${COOKIE_R} ${COOKIE_R} 0 1 1 ${x2} ${y2}A2.9 2.9 0 0 0 ${mx} ${my}A2.9 2.9 0 0 0 ${x1} ${y1}Z`;
})();
const cookie: Node = {
  tf: [{ t: [64, 108] }, { r: -18 }],
  g: [
    { d: cookiePath, stroke: OUT, sw: 3 },
    { clip: cookiePath, g: [
      { d: cookiePath, fill: rad(-3, -3, 13, [0, '#FFD98E'], [0.55, '#E9A94F'], [1, '#B8732C']) },
      { d: 'M-9 3C-5 9 5 10 9 3V12H-9Z', fill: '#A9632388' },
      { e: [-4, -4.6, 3, 1.3], fill: '#FFF0C8', tf: [{ r: -30, o: [-4, -4.6] }] },
    ] },
    ...([[-3.4, -0.4, 1.9, 1.5, 20], [2.6, 3.4, 1.5, 1.2, -30], [-3, 5, 1.2, 1, 10], [-6.2, -3.2, 1, 0.8, 40], [4.6, -1.6, 0.9, 0.75, 0], [0.4, -5.6, 1, 0.8, 60]] as const).map(
      ([x, y, rx, ry, r]): Node => ({ e: [x, y, rx, ry], fill: '#4A2414', tf: [{ r, o: [x, y] }] }),
    ),
  ],
};
const bean = (x: number, y: number, s: number, rot: number): Node => ({
  tf: [{ r: rot, o: [x, y] }],
  g: [
    { e: [x, y, 3.6 * s, 2.6 * s], fill: rad(x - s, y - s, 4.5 * s, [0, '#B87745'], [0.6, '#7A4220'], [1, '#43210E']), stroke: OUT, sw: 1.3 },
    { d: `M${f(x - 2.8 * s)} ${y}C${f(x - 1 * s)} ${f(y - 1.3 * s)} ${f(x + 1 * s)} ${f(y + 1.3 * s)} ${f(x + 2.8 * s)} ${y}`, stroke: '#2A1206', sw: 0.9 * s, cap: 'round' },
    { e: [f(x - 1.4 * s), f(y - 1.3 * s), 1.2 * s, 0.5 * s], fill: '#E8B48A' },
  ],
});
const STEAM_A = wavy(6, -124, 47.5, 2.4, 2.5);
const STEAM_B = wavy(2, -118, 47.5, 2.6, 2.5, Math.PI);
const steamHeart = P(-131, 47.5);
const latteCat: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#FFB38A00'], [0.76, '#FFB38A44'], [1, '#FFB38A00']) },
    // the steam ribbon, two curling strands round the top of the ring
    { a: [{ k: 'twinkle', p: 3, min: 0.88 }], g: [
      { d: STEAM_B, stroke: lin(104, 70, 40, 12, [0, '#FFC7D900'], [0.3, '#FFC7D9CC'], [1, '#FFC7D9']), sw: 1.6, cap: 'round' },
      { d: STEAM_A, stroke: lin(106, 72, 30, 22, [0, '#FFFFFF00'], [0.25, '#FFFFFFDD'], [1, '#FFFFFF']), sw: 2.6, cap: 'round' },
    ] },
    // short curls of steam rising off the cup
    ...([[110, 76, 0], [114, 64, 0.5]] as const).map(([x, y, ph]): Node => ({
      a: [{ k: 'drift', dx: 0, dy: -6, p: 3.2, ph }, { k: 'twinkle', p: 3.2, ph, min: 0 }],
      g: [{ d: `M${x} ${y}C${x - 3} ${y - 3} ${x + 3} ${y - 6} ${x} ${y - 9}C${x - 2} ${y - 11} ${x + 1} ${y - 13} ${x} ${y - 14}`, stroke: '#FFFFFFCC', sw: 1.8, cap: 'round' }],
    })),
    // the heart the steam curls into
    { a: [{ k: 'pulse', a: 0.08, p: 1.6, o: steamHeart }], g: [
      { d: heart(steamHeart[0], steamHeart[1], 7), fill: rad(steamHeart[0] - 3, steamHeart[1] - 3, 10, [0, '#FFC2D6'], [0.55, '#FF6F9A'], [1, '#D93A6E']), stroke: OUT, sw: 2.4 },
      { e: [steamHeart[0] - 3.2, steamHeart[1] - 2.6, 2.2, 1.2], fill: '#FFFFFF', tf: [{ r: -35, o: [steamHeart[0] - 3.2, steamHeart[1] - 2.6] }] },
    ] },
    { d: heart(46, 6, 2.6), fill: '#FF9DB6', stroke: OUT, sw: 1.2, a: [{ k: 'bob', a: 1.2, p: 2.6, ph: 0.3 }] },
    bean(46, 113, 1, 20),
    bean(37, 106, 0.7, -40),
    bean(28, 98, 0.6, 70),
    cookie,
    mug,
    // crumbs
    { c: [52, 104, 0.9], fill: '#E9A94F', stroke: OUT, sw: 0.6 },
    { c: [55, 99.6, 0.6], fill: '#E9A94F', stroke: OUT, sw: 0.5 },
    glint(12, 76, 2.8, 0.1, '#FFE6EE'),
    glint(84, 6, 2.2, 0.6),
    glint(10, 66, 2, 0.35, '#FFF3C2'),
  ],
};

// ================================================================ astro helmet
const SHELL = annulus(46, 36);
const COLLAR = `M${P(38, 55).join(' ')}A55 55 0 0 1 ${P(142, 55).join(' ')}L${P(142, 42).join(' ')}A42 42 0 0 0 ${P(38, 42).join(' ')}Z`;
const BUBBLE = 10.5;
const bear: Node = {
  tf: [{ t: [19, 23] }, { r: -16 }],
  a: [{ k: 'sway', a: 5, p: 4.2, o: [-3.4, 22] }],
  g: [
    // arm reaching down for the tether
    { d: 'M-4 13C-8 15 -9.6 18 -9.4 20.6', stroke: OUT, sw: 5.6, cap: 'round' },
    { d: 'M-4 13C-8 15 -9.6 18 -9.4 20.6', stroke: '#EEF0FA', sw: 3.2, cap: 'round' },
    // suit
    { r: [-6.5, 7.5, 13, 12, 5.5], fill: lin(-6, 8, 6, 20, [0, '#FFFFFF'], [0.6, '#E6E9F8'], [1, '#AEB4DA']), stroke: OUT, sw: 2.2 },
    { r: [-3.4, 11, 6.8, 4, 1.4], fill: '#FF8A2A', stroke: OUT, sw: 1 },
    { c: [-1.4, 13, 0.8], fill: '#7CF5FF' },
    { c: [1.4, 13, 0.8], fill: '#FFE066' },
    // legs
    { d: 'M-3 19L-4 22.6M3 19L4.6 22.2', stroke: OUT, sw: 4.6, cap: 'round' },
    { d: 'M-3 19L-4 22.6M3 19L4.6 22.2', stroke: '#FF8A2A', sw: 2.4, cap: 'round' },
    // other arm waving
    { d: 'M5.6 11C9 10 10.6 7.6 11 5', stroke: OUT, sw: 5.6, cap: 'round' },
    { d: 'M5.6 11C9 10 10.6 7.6 11 5', stroke: '#EEF0FA', sw: 3.2, cap: 'round' },
    // head
    { c: [-6, -5.8, 3.4], fill: '#B9773F', stroke: OUT, sw: 1.6 },
    { c: [6, -5.8, 3.4], fill: '#A7672F', stroke: OUT, sw: 1.6 },
    { c: [-6, -5.8, 1.6], fill: '#FFB3C8' },
    { c: [6, -5.8, 1.6], fill: '#FFB3C8' },
    { c: [0, 0, 7.6], fill: rad(-2.6, -2.6, 10, [0, '#E0A266'], [0.6, '#B9773F'], [1, '#86501F']), stroke: OUT, sw: 2 },
    { e: [0, 2.6, 4, 3], fill: '#FFE6C4' },
    { e: [0, 1.4, 1.6, 1.1], fill: OUT },
    { d: 'M-1.4 3.6Q0 4.8 1.4 3.6', stroke: OUT, sw: 0.8, cap: 'round' },
    { c: [-3.2, -1.2, 1.15], fill: OUT },
    { c: [3.2, -1.2, 1.15], fill: OUT },
    { c: [-2.8, -1.6, 0.45], fill: '#FFFFFF' },
    { c: [3.6, -1.6, 0.45], fill: '#FFFFFF' },
    { e: [-5, 1.6, 1.4, 0.8], fill: '#FF8FB0AA' },
    { e: [5, 1.6, 1.4, 0.8], fill: '#FF8FB0AA' },
    // glass bubble helmet
    { c: [0, -1, BUBBLE], fill: rad(-3, -4, 13, [0, '#FFFFFF30'], [0.7, '#CFF2FF18'], [1, '#BFE9FF55']), stroke: OUT, sw: 2.2 },
    { c: [0, -1, BUBBLE - 1.1], stroke: '#DFF7FF', sw: 0.9, op: 0.9 },
    { d: arc(0, -1, BUBBLE - 2.4, 200, 250), stroke: '#FFFFFF', sw: 1.8, cap: 'round' },
    { c: [5.4, -6.4, 0.9], fill: '#FFFFFF' },
    { r: [-5, 8.4, 10, 2.6, 1.3], fill: '#FF8A2A', stroke: OUT, sw: 1.2 },
  ],
};
const TETHER = 'M20 91C11 90 6 82 7 74C8 67 13 66 12.4 61C11.8 56 5.6 56 6 60.4C6.4 64.6 12.6 62 11.8 55C11.2 50 11 48 12.4 46.6C13.4 45.6 14.6 45.4 15.4 45.4';
const planet: Node = {
  a: [{ k: 'sway', a: 5, p: 6, o: [60, 60] }],
  g: [
    { d: arc(60, 60, 57, -86, -52), stroke: lin(64, 3, 98, 16, [0, '#B98CFF00'], [1, '#B98CFF99']), sw: 2.6, cap: 'round' },
    { tf: [{ t: [101, 21] }], g: [
      { d: 'M-13 1.6A13 3.8 -20 0 1 13 -1.6', tf: [{ r: -20 }], stroke: OUT, sw: 3.6, cap: 'round' },
      { d: 'M-13 1.6A13 3.8 -20 0 1 13 -1.6', tf: [{ r: -20 }], stroke: '#FFC16B', sw: 1.8, cap: 'round' },
      { c: [0, 0, 7.4], fill: rad(-2.6, -2.6, 11, [0, '#FFC6E6'], [0.5, '#D07CE8'], [1, '#6A2FA8']), stroke: OUT, sw: 2.2 },
      { d: 'M-6.6 -1.6C-3 -0.4 3 -0.4 7 -2.4', stroke: '#F7A6D8', sw: 1.2, cap: 'round' },
      { d: 'M-5.8 3.4C-2 4.6 3 4.4 5.8 3', stroke: '#8E45C4', sw: 1, cap: 'round' },
      { e: [-3.2, -3.8, 2, 1], fill: '#FFFFFF', tf: [{ r: -35, o: [-3.2, -3.8] }] },
      { d: 'M-13 1.6A13 3.8 -20 0 0 13 -1.6', tf: [{ r: -20 }], stroke: OUT, sw: 3.6, cap: 'round' },
      { d: 'M-13 1.6A13 3.8 -20 0 0 13 -1.6', tf: [{ r: -20 }], stroke: lin(-13, 0, 13, 0, [0, '#FFE29A'], [1, '#FF8A2A']), sw: 1.8, cap: 'round' },
      { c: [-12, -9, 1.8], fill: '#E6E9F8', stroke: OUT, sw: 1 },
    ] },
  ],
};
const ystar = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.12, p: 2.2, o: [x, y], ph }],
  g: [{ d: star(x, y, r, r * 0.48), fill: lin(x, y - r, x, y + r, [0, '#FFF3A8'], [1, '#FFB627']), stroke: OUT, sw: Math.max(1, r * 0.34) }],
});
const astroHelmet: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 57], fill: rad(60, 60, 57, [0.62, '#7FB5FF00'], [0.8, '#7FB5FF40'], [1, '#7FB5FF00']) },
    // glass visor: a cool rim and reflection arcs hugging the edge, clear of the face
    { c: [60, 60, 35.4], stroke: '#BDEBFF', sw: 1.4, op: 0.85 },
    { d: arc(60, 60, 31.2, 198, 244), stroke: '#FFFFFF', sw: 3.2, cap: 'round', op: 0.75 },
    { d: arc(60, 60, 31.2, 251, 262), stroke: '#FFFFFF', sw: 3.2, cap: 'round', op: 0.75 },
    { d: arc(60, 60, 31, 22, 48), stroke: '#DFF4FF', sw: 1.6, cap: 'round', op: 0.45 },
    // tether, behind the shell
    { d: TETHER, stroke: OUT, sw: 4.4, cap: 'round' },
    { d: TETHER, stroke: '#EEF0FA', sw: 2.2, cap: 'round' },
    // helmet shell
    { d: SHELL, stroke: OUT, sw: 3.2 },
    { clip: SHELL, g: [
      { d: SHELL, fill: '#AEB4DA' },
      { c: [58, 58, 45.2], fill: '#E6E9F8' },
      { d: arc(60, 60, 42.5, 186, 272), stroke: '#FFFFFF', sw: 5, cap: 'round' },
      { c: [60, 60, 37.4], stroke: '#8C93C6', sw: 2.6, op: 0.7 },
      { c: [60, 60, 41.6], stroke: lin(20, 20, 100, 100, [0, '#FFB347'], [1, '#E8620C']), sw: 2.2 },
      { d: arc(60, 60, 44, 205, 225), stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
    ] },
    // orange neck collar
    { d: COLLAR, stroke: OUT, sw: 3.4 },
    { clip: COLLAR, g: [
      { d: COLLAR, fill: '#FF8A2A' },
      { d: arc(60, 60, 44.5, 30, 150), stroke: '#FFC27A', sw: 4 },
      { d: arc(60, 60, 54, 30, 150), stroke: '#C2500C', sw: 5 },
      { d: arc(60, 60, 49.4, 70, 110), stroke: '#FFE2B8', sw: 1.2, cap: 'round' },
      ...[46, 58, 122, 134].map((a): Node => ({ d: `M${P(a, 42).join(' ')}L${P(a, 56).join(' ')}`, stroke: '#C2500C', sw: 1.4 })),
      ...[47, 59, 123, 135].map((a): Node => ({ d: `M${P(a, 44).join(' ')}L${P(a, 53).join(' ')}`, stroke: '#FFC27A', sw: 0.8 })),
    ] },
    // control panel on the chest of the collar
    { r: [52, 101, 16, 7.4, 2.4], fill: lin(0, 101, 0, 108, [0, '#3B3F7A'], [1, '#1E2150']), stroke: OUT, sw: 1.6 },
    { c: [56.4, 104.7, 1.6], fill: '#FF4F6E', a: [{ k: 'twinkle', p: 1.2, min: 0.5 }] },
    { c: [61.2, 104.7, 1.2], fill: '#7CF5FF' },
    { r: [64, 103.6, 4.6, 2.2, 1.1], fill: '#FFE066' },
    // mission patch
    { c: [...P(124, 48.4), 4.8], fill: '#2A2F6B', stroke: OUT, sw: 1.4 },
    { d: star(...P(124, 48.4), 2.8, 1.2), fill: '#FFE066' },
    { c: [...P(56, 48.4), 1.9], fill: '#E6E9F8', stroke: OUT, sw: 1 },
    planet,
    bear,
    ystar(112, 66, 3.8, 0),
    ystar(8, 104, 3, 0.4),
    ystar(112, 104, 2.6, 0.7),
    ystar(70, 4, 2.2, 0.15),
    glint(46, 5, 2.6, 0.2),
    glint(32, 113, 2.2, 0.55, '#BFE9FF'),
    glint(78, 116, 1.8, 0.8),
  ],
};

// ================================================================ game controller
// A pastel gamepad hanging off the bottom left of the ring. Its cable loops up round the ring into a tiny console,
// which has just spat out a +1 coin next to a HUD plate of lives.
const PAD =
  'M-14 -10H14C22 -10 26 -6 27 0L29 10C30 16 26 19 22 17L16 12H-16L-22 17C-26 19 -30 16 -29 10L-27 0C-26 -6 -22 -10 -14 -10Z';
const glossBtn = (x: number, y: number, r: number, hi: string, mid: string, lo: string): Node[] => [
  { c: [x, y + 0.9, r], fill: lo, stroke: OUT, sw: 1.4 },
  { c: [x, y, r], fill: rad(x - r * 0.4, y - r * 0.4, r * 1.5, [0, hi], [0.6, mid], [1, lo]), stroke: OUT, sw: 1.4 },
  { e: [x - r * 0.35, y - r * 0.38, r * 0.4, r * 0.24], fill: '#FFFFFF', tf: [{ r: -35, o: [x - r * 0.35, y - r * 0.38] }] },
];
const controller: Node = {
  tf: [{ t: [26.5, 97.5] }, { r: 26 }, { s: [0.66, 0.66] }],
  a: [{ k: 'sway', a: 2.5, p: 3.2, o: [0, -10] }],
  g: [
    // shoulder buttons
    { r: [-23, -14, 13, 6, 3], fill: lin(0, -14, 0, -8, [0, '#FFC2DA'], [1, '#E5649A']), stroke: OUT, sw: 2.4 },
    { r: [10, -14, 13, 6, 3], fill: lin(0, -14, 0, -8, [0, '#FFC2DA'], [1, '#E5649A']), stroke: OUT, sw: 2.4 },
    // underside plane: the pad's thickness
    { d: PAD, tf: [{ t: [0, 3.4] }], fill: '#6F57C2', stroke: OUT, sw: 4.2 },
    { d: PAD, stroke: OUT, sw: 4.2 },
    { clip: PAD, g: [
      { d: PAD, fill: '#C3B1FF' },
      // lower face and grips in shade
      { d: 'M-30 2C-22 8 -10 9 0 9C10 9 22 8 30 2V20H-30Z', fill: '#9F89EE' },
      { e: [-23.5, 12, 6, 7], fill: '#8A72E0', tf: [{ r: 20, o: [-23.5, 12] }] },
      { e: [23.5, 12, 6, 7], fill: '#7F66D8', tf: [{ r: -20, o: [23.5, 12] }] },
      { d: 'M-27.6 6C-27 11 -25.6 14.6 -23.6 16', stroke: '#D9CCFF', sw: 1.4, cap: 'round' },
      { d: 'M27.6 4C28.4 9 28.2 13 26.4 15.6', stroke: '#B9A6FF', sw: 1, cap: 'round' },
      // top-left light plane and rim light on the top edge
      { d: 'M-27 -2C-25 -7 -20 -8.6 -14 -8.6H8C-4 -8 -14 -6 -22 -1Z', fill: '#E4DAFF' },
      { d: 'M-24.6 -5.6C-22 -8.4 -18 -9 -14 -9H14C18 -9 21.6 -8.2 24 -6', stroke: '#FFFFFF', sw: 1.4, cap: 'round' },
      { e: [-18, -6.4, 4.4, 1.2], fill: '#FFFFFF' },
    ] },
    // recessed well round the d-pad
    { c: [-15, -1, 7.6], fill: '#8D77E0', stroke: OUT, sw: 1.1 },
    { d: arc(-15, -1, 6.4, 190, 330), stroke: '#6A52C0', sw: 1.6, cap: 'round' },
    { d: arc(-15, -1, 6.6, 20, 160), stroke: '#E2D8FF', sw: 0.9, cap: 'round' },
    { d: 'M-17 -6.5h4v3.5h3.5v4h-3.5v3.5h-4v-3.5h-3.5v-4h3.5Z', tf: [{ t: [0, 0.9] }], fill: '#2E2452' },
    { d: 'M-17 -6.5h4v3.5h3.5v4h-3.5v3.5h-4v-3.5h-3.5v-4h3.5Z', fill: lin(0, -6.5, 0, 4.5, [0, '#7564B8'], [1, '#4A3B85']), stroke: OUT, sw: 1.3 },
    { d: 'M-16.4 -5.6h2.8M-19.8 -2.2h2.6', stroke: '#A898E6', sw: 0.9, cap: 'round' },
    // start / select and a heart logo
    { r: [-5.4, -4.4, 4.2, 1.9, 0.95], fill: '#7C6BC0', stroke: OUT, sw: 0.9 },
    { r: [1.2, -4.4, 4.2, 1.9, 0.95], fill: '#7C6BC0', stroke: OUT, sw: 0.9 },
    { d: heart(0, 3, 2.4), fill: '#FF7AA8', stroke: OUT, sw: 0.8 },
    // recessed capsule well under the A / B buttons
    { r: [7, -3, 18, 8.8, 4.4], tf: [{ r: -38, o: [15.7, 1.4] }], fill: '#8D77E0', stroke: OUT, sw: 1.1 },
    { r: [7.8, -2.2, 16.4, 7.2, 3.6], tf: [{ r: -38, o: [15.7, 1.4] }], stroke: '#6A52C0', sw: 1.2 },
    ...glossBtn(19.4, -3.4, 3.8, '#FFD1E3', '#FF6F9F', '#C93A6C'),
    ...glossBtn(12, 2.6, 3.8, '#D2FFF1', '#5BE0B5', '#25A07C'),
  ],
};
// Cable: out of the top of the pad, a little coil, then up the left of the ring and into the console.
const CABLE_RING = wavy(170, 272, 49, 2.4, 2);
const [cx0, cy0] = P(170, 49);
const CABLE = `M29.4 91.6C27 86 20 82.6 19.4 79C18.8 75.6 23.6 74.4 24 77.4C24.4 80 19.4 80.6 16.6 78C14 75.6 12.4 72.6 ${cx0} ${cy0}` + CABLE_RING.replace(/^M/, 'L') + 'L64 9.6';
const CONSOLE = 'M65 6C65 4.3 66.3 3 68 3H82C83.7 3 85 4.3 85 6V13C85 14.7 83.7 16 82 16H68C66.3 16 65 14.7 65 13Z';
const consoleBox: Node = {
  g: [
    { d: CONSOLE, tf: [{ t: [0, 2] }], fill: '#6F57C2', stroke: OUT, sw: 2.2 },
    { d: CONSOLE, stroke: OUT, sw: 2.2 },
    { clip: CONSOLE, g: [
      { d: CONSOLE, fill: '#C3B1FF' },
      { r: [65, 11, 20, 6], fill: '#9F89EE' },
      { d: 'M66.4 5C67 4.2 68 4 69 4H81', stroke: '#FFFFFF', sw: 1, cap: 'round' },
    ] },
    // cartridge slot + power light
    { r: [69, 6.4, 9, 2.4, 1.2], fill: '#2E2452' },
    { c: [81.6, 12.6, 1.1], fill: '#7CF5FF', glow: 2, a: [{ k: 'twinkle', p: 1.4, min: 0.5 }] },
    { r: [68.6, 11.6, 3.4, 1.6, 0.8], fill: '#FF9DC4', stroke: OUT, sw: 0.6 },
    // port where the cable plugs in
    { r: [62.6, 7.6, 3.4, 4, 1], fill: '#E6E9F8', stroke: OUT, sw: 1.1 },
  ],
};
const lifeHeart = (x: number, y: number, s: number, half: boolean, ph: number): Node => {
  const d = heart(x, y, s);
  return {
    a: [{ k: 'pulse', a: 0.07, p: 1.6, o: [x, y], ph }],
    g: [
      { d, stroke: OUT, sw: 2.2 },
      { d, fill: '#4A3A78' },
      { clip: half ? `M${x - 6} ${y - 6}H${x}V${y + 6}H${x - 6}Z` : `M${x - 6} ${y - 6}h12v12h-12Z`, g: [
        { d, fill: rad(x - s * 0.5, y - s * 0.5, s * 2, [0, '#FFB3C8'], [0.5, '#FF4F7B'], [1, '#C42456']) },
      ] },
      { e: [x - s * 0.5, y - s * 0.25, s * 0.32, s * 0.2], fill: '#FFFFFF', tf: [{ r: -35, o: [x - s * 0.5, y - s * 0.25] }] },
    ],
  };
};
// HUD plate with three lives: two full, one half.
const hud: Node = {
  g: [
    { r: [85, 23.6, 33, 13, 4.8], fill: '#1E1840E6', stroke: OUT, sw: 1.8 },
    { r: [86.3, 24.9, 30.4, 10.4, 3.8], stroke: '#C3B1FF', sw: 0.9, op: 0.9 },
    lifeHeart(91.6, 30, 3.7, false, 0),
    lifeHeart(101.5, 30, 3.7, false, 0.2),
    lifeHeart(111.4, 30, 3.7, true, 0.4),
  ],
};
const coin: Node = {
  tf: [{ t: [93, 11] }],
  a: [{ k: 'bob', a: 1.4, p: 1.8 }],
  g: [
    { a: [{ k: 'flip', p: 2.4, o: [0, 0] }], g: [
      { c: [0, 0, 6], fill: '#E89A2A', stroke: OUT, sw: 1.8 },
      { c: [0, 0, 4.7], fill: rad(-1.6, -1.6, 7, [0, '#FFF3A8'], [0.6, '#FFC83A'], [1, '#E08A12']) },
      { r: [-1, -3, 2, 6, 0.6], fill: '#E08A12' },
      { r: [-1.6, -3.4, 1.4, 4.8, 0.6], fill: '#FFF7C8' },
    ] },
  ],
};
const PLUS1 = 'M101.6 9.4H106.4M104 7V11.8M108.8 6.6L110.8 5V13M108.6 13H112.8';
const plus1: Node = {
  a: [{ k: 'bob', a: 1.2, p: 1.8, ph: 0.25 }],
  g: [
    { d: PLUS1, stroke: OUT, sw: 3.6, cap: 'round' },
    { d: PLUS1, stroke: '#FFE066', sw: 1.7, cap: 'round' },
  ],
};
const gameController: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#B79CFF00'], [0.78, '#B79CFF44'], [1, '#B79CFF00']) },
    // cable
    { d: CABLE, stroke: OUT, sw: 5, cap: 'round' },
    { d: CABLE, stroke: lin(10, 90, 70, 6, [0, '#FF9DC4'], [1, '#C3B1FF']), sw: 2.8, cap: 'round' },
    { d: CABLE_RING, stroke: '#FFFFFF88', sw: 0.8, cap: 'round', tf: [{ t: [-0.6, -0.6] }] },
    consoleBox,
    hud,
    coin,
    plus1,
    glint(114, 18, 3, 0, '#FFF3B0'),
    glint(84, 19, 1.8, 0.5, '#FFFFFF'),
    controller,
    glint(48, 112, 2.2, 0.7, '#E6DEFF'),
    glint(8, 60, 1.8, 0.3, '#FFC2DA'),
  ],
};

// ================================================================ mushroom grove
const STEM = 'M-4.6 0C-5.2 -5 -4.2 -10 -3.6 -14H3.6C4.2 -10 5.2 -5 4.6 0C2 1.4 -2 1.4 -4.6 0Z';
const CAP = 'M-17 -12C-16.5 -25 -7 -31 0 -31C7 -31 16.5 -25 17 -12C11 -9 -11 -9 -17 -12Z';
const SPOTS: [number, number, number, number, number][] = [
  [-8, -21.5, 3.6, 2.7, -20],
  [1.4, -26.6, 2.5, 1.8, 0],
  [9.4, -19.6, 3, 2.3, 25],
  [-13, -15, 1.7, 1.3, -40],
  [3.6, -16.6, 1.5, 1.1, 10],
  [13.8, -14.2, 1.3, 1, 40],
  [-2.8, -14.4, 1.1, 0.9, 0],
];
const toadstool = (x: number, y: number, s: number, rot: number, ph: number): Node => ({
  tf: [{ t: [x, y] }, { r: rot }, { s: [s, s] }],
  a: [{ k: 'sway', a: 2, p: 4, o: [0, 0], ph }],
  g: [
    // stem
    { d: STEM, stroke: OUT, sw: 3.4 / Math.sqrt(s) },
    { clip: STEM, g: [
      { d: STEM, fill: '#FFF4E2' },
      { d: 'M1.6 -14C3 -9 3.4 -4 2.6 1H6V-14Z', fill: '#E3C8A4' },
      { d: 'M-2.8 -12C-3.4 -8 -3.4 -4 -2.8 -1', stroke: '#FFFFFF', sw: 1.2, cap: 'round' },
    ] },
    // gills + cap
    { e: [0, -11, 14.6, 3.2], fill: '#F3D6B6', stroke: OUT, sw: 2.6 / Math.sqrt(s) },
    { d: 'M-10 -10.6L-8 -8.6M-5 -10.2L-4 -8M0 -10V-7.8M5 -10.2L4 -8M10 -10.6L8 -8.6', stroke: '#D7AE84', sw: 0.8, cap: 'round' },
    { d: CAP, stroke: OUT, sw: 3.6 / Math.sqrt(s) },
    { clip: CAP, g: [
      { d: CAP, fill: '#E43A4E' },
      { d: 'M-17 -12C-16.5 -25 -7 -31 0 -31C-7 -28 -12 -21 -12.6 -10Z', fill: '#FF6B7A' },
      { d: 'M17 -12C16.5 -24 9 -30 3 -30.8C10 -26.4 13 -19 12.4 -9Z', fill: '#A9172E' },
      { d: 'M-17 -12C-11 -9 11 -9 17 -12V-8H-17Z', fill: '#B01E36' },
      ...SPOTS.map(([sx, sy, rx, ry, r]): Node => ({ e: [sx, sy, rx, ry], fill: sx > 6 ? '#F4D9E0' : '#FFFFFF', tf: [{ r, o: [sx, sy] }] })),
      { e: [-9.6, -25, 3.8, 1.3], fill: '#FFFFFFCC', tf: [{ r: -34, o: [-9.6, -25] }] },
    ] },
  ],
});
// Moss cushion: smooth underside, top edge made of lumps of different widths and heights (no even scallops).
const LUMPS: [number, number, number][] = [[33, 6, 2], [43, 8, 3.6], [55, 6, 2.2], [68, 10, 4.2], [84, 7, 2.6], [98, 11, 4.6], [114, 6.5, 2.4], [126, 9, 3.8], [139, 6, 1.6]];
const mossIn = (a: number) => 40 - Math.max(0, ...LUMPS.map(([c, w, h]) => h * Math.sqrt(Math.max(0, 1 - ((a - c) / w) ** 2))));
const mossOut = (a: number) => 45.5 + 7 * Math.sin(((a - 27) / 126) * Math.PI);
const MOSS_TOP = (() => {
  let d = '';
  for (let a = 27; a <= 153; a += 1.5) {
    const [x, y] = P(a, mossIn(a));
    d += `${d ? 'L' : 'M'}${x} ${y}`;
  }
  return d;
})();
const MOSS = (() => {
  let d = MOSS_TOP;
  const e1 = P(153, mossOut(153));
  d += `A2.8 2.8 0 0 0 ${e1[0]} ${e1[1]}`;
  for (let a = 150; a >= 27; a -= 3) {
    const [x, y] = P(a, mossOut(a));
    d += `L${x} ${y}`;
  }
  const s0 = P(27, mossIn(27));
  return d + `A2.8 2.8 0 0 0 ${s0[0]} ${s0[1]}Z`;
})();
const SPROUT = 'M24 86C16 80 10 70 11 60C12 50 16 44 19.6 38C22 34 26 33 27 36C28 39 24.4 40.6 23 38.6C22 37 23.6 35.6 24.6 36.4';
const firefly = (x: number, y: number, r: number, ph: number): Node => ({
  a: [{ k: 'hover', a: 1.6, p: 3.6, ph }, { k: 'bob', a: 1.2, p: 2.6, ph }, { k: 'twinkle', p: 2.4, ph, min: 0.35 }],
  g: [
    { c: [x, y, r * 3.6], fill: rad(x, y, r * 3.6, [0, '#FFF27ACC'], [0.4, '#FFF27A55'], [1, '#FFF27A00']) },
    { c: [x, y, r], fill: '#FFFDE0', stroke: '#FFE14A', sw: r * 0.5, glow: r * 2 },
  ],
});
const bigFly: Node = {
  tf: [{ t: [100, 27] }, { r: 20 }, { s: [1.3, 1.3] }],
  a: [{ k: 'bob', a: 1.6, p: 3 }, { k: 'hover', a: 1.2, p: 4.2 }],
  g: [
    { c: [0, 3.4, 7], fill: rad(0, 3.4, 7, [0, '#FFF27A99'], [1, '#FFF27A00']), a: [{ k: 'twinkle', p: 1.8, min: 0.4 }] },
    { a: [{ k: 'flap', a: 0.5, p: 0.3, o: [0, -1] }], g: [
      { e: [-3, -3, 3, 1.8], fill: '#FFFFFFBB', stroke: OUT, sw: 0.9, tf: [{ r: 30, o: [-3, -3] }] },
      { e: [3, -3, 3, 1.8], fill: '#E6F6FFBB', stroke: OUT, sw: 0.9, tf: [{ r: -30, o: [3, -3] }] },
    ] },
    { e: [0, 3.6, 2.5, 3.2], fill: rad(0, 3.6, 3.4, [0, '#FFFFFF'], [0.5, '#FFF27A'], [1, '#E8C220']), stroke: OUT, sw: 1.2, glow: 3 },
    { e: [0, -1, 2.3, 2.1], fill: '#3B2A5A', stroke: OUT, sw: 1.2 },
    { d: 'M-0.8 -2.8L-2.2 -5.4M0.8 -2.8L2.2 -5.4', stroke: OUT, sw: 0.8, cap: 'round' },
    { c: [-0.8, -1.4, 0.5], fill: '#FFFFFF' },
  ],
};
const snail: Node = {
  tf: [{ t: [24.6, 92.6] }, { r: 36 }, { s: [0.88, 0.88] }],
  a: [{ k: 'hover', a: 0.8, p: 4 }],
  g: [
    // body
    { d: 'M-10 3.6C-10 1 -7 0 -3 0H5C7 0 7.6 -3 7.8 -6C8 -8.6 10.4 -9.6 11.6 -7.6C12.8 -5.6 12.4 -1 10.6 1.8C9.4 3.6 7.6 4.4 5 4.4H-8C-9.4 4.4 -10 4.2 -10 3.6Z', fill: lin(0, -8, 0, 4, [0, '#FFE9C4'], [1, '#D9AF78']), stroke: OUT, sw: 1.6 },
    { d: 'M-8 2.6H5', stroke: '#FFF6E0', sw: 0.9, cap: 'round' },
    // eye stalks
    { d: 'M9 -7.6L8 -12.6M10.8 -8L12.6 -12.2', stroke: OUT, sw: 2.2, cap: 'round' },
    { d: 'M9 -7.6L8 -12.6M10.8 -8L12.6 -12.2', stroke: '#E8C690', sw: 0.9, cap: 'round' },
    { c: [8, -12.8, 1.3], fill: OUT },
    { c: [12.6, -12.4, 1.3], fill: OUT },
    { c: [8.3, -13.1, 0.45], fill: '#FFFFFF' },
    { c: [12.9, -12.7, 0.45], fill: '#FFFFFF' },
    { d: 'M9.4 -4.4Q10.4 -3.4 11.4 -4.6', stroke: OUT, sw: 0.7, cap: 'round' },
    { e: [11.6, -5.4, 0.9, 0.5], fill: '#FF8FB0' },
    // shell
    { c: [-1.4, -4.6, 5.6], fill: rad(-3, -6.6, 8, [0, '#FFD3A6'], [0.55, '#F08A5A'], [1, '#A8432A']), stroke: OUT, sw: 1.8 },
    { d: 'M-1 -4.4C-1 -5.6 0.6 -5.6 0.8 -4.2C1 -2.6 -1.4 -1.8 -2.6 -3.4C-4 -5.4 -2.4 -8 0.2 -7.8C3.2 -7.4 4 -3.6 2.4 -1.6', stroke: '#7A2E1A', sw: 1, cap: 'round' },
    { e: [-4, -7.6, 1.6, 0.8], fill: '#FFFFFFCC', tf: [{ r: -35, o: [-4, -7.6] }] },
  ],
};
const mushroomGrove: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 56], fill: rad(60, 60, 56, [0.6, '#9CFF8A00'], [0.78, '#9CFF8A33'], [1, '#9CFF8A00']) },
    // sprout curling up the left side
    { a: [{ k: 'sway', a: 2.5, p: 4.6, o: [24, 86] }], g: [
      { d: SPROUT, stroke: OUT, sw: 3.6, cap: 'round' },
      { d: SPROUT, stroke: lin(0, 86, 0, 34, [0, '#3FA34D'], [1, '#9BE36B']), sw: 1.8, cap: 'round' },
      { d: leaf(11.4, 64, 12, 4.6, 205), fill: lin(2, 60, 11, 64, [0, '#B9F28A'], [1, '#4CB35A']), stroke: OUT, sw: 1.4 },
      { d: 'M11.4 64L2.4 59.6', stroke: '#2E7A3A', sw: 0.8, cap: 'round' },
      { d: leaf(14.6, 49, 9, 3.4, -25), fill: lin(14, 47, 20, 47, [0, '#9BE36B'], [1, '#3FA34D']), stroke: OUT, sw: 1.2 },
      { d: leaf(12.4, 75, 6.5, 2.6, 165), fill: '#7ED957', stroke: OUT, sw: 1.2 },
    ] },
    // moss cushion
    { d: MOSS, stroke: OUT, sw: 3 },
    { clip: MOSS, g: [
      { d: MOSS, fill: '#4CB35A' },
      { d: arc(60, 60, 54, 15, 165), stroke: '#2B7A3E', sw: 9 },
      { d: MOSS_TOP, stroke: '#8FDB62', sw: 6, tf: [{ t: [0, 0.6] }] },
      { d: MOSS_TOP, stroke: '#C6F59A', sw: 1.8, tf: [{ t: [0.4, 1.4] }] },
      ...([[34, 99, 1.4], [47, 106, 0.9], [73, 106.5, 1.2], [92, 101, 0.8], [103, 92, 1.1], [58, 109, 0.7], [28, 92, 0.8]] as const).map(
        ([x, y, r]): Node => ({ c: [x, y, r], fill: '#B9F28A', op: 0.75 }),
      ),
    ] },
    // toadstools: tiny, small, medium, big
    toadstool(44, 106.6, 0.32, -14, 0.6),
    toadstool(101.4, 84, 0.42, 18, 0.3),
    toadstool(58, 110, 0.6, -6, 0.15),
    toadstool(80, 106, 0.95, 8, 0),
    // grass tufts over the stem bases
    { d: 'M52.6 110.6L51 106.4M55.4 111L55.6 106.6M61.6 110.8L63.6 106.8M75.4 107L74 102.6M78.6 107.6L79.4 103.4M85.6 106.4L88 103M99 84.6L97.8 81.4M103.4 84L105 81', stroke: OUT, sw: 2.2, cap: 'round' },
    { d: 'M52.6 110.6L51 106.4M55.4 111L55.6 106.6M61.6 110.8L63.6 106.8M75.4 107L74 102.6M78.6 107.6L79.4 103.4M85.6 106.4L88 103M99 84.6L97.8 81.4M103.4 84L105 81', stroke: '#9BE36B', sw: 0.9, cap: 'round' },
    // shiny slime trail behind the snail
    { d: 'M16.4 80.6C17.2 83.4 18.4 85.6 20 87', stroke: '#D8FAFF', sw: 1.2, cap: 'round', op: 0.7 },
    snail,
    bigFly,
    firefly(112, 50, 1.6, 0.2),
    firefly(82, 10, 1, 0.5),
    firefly(36, 12, 1.5, 0.75),
    firefly(8, 30, 0.9, 0.35),
    firefly(114, 86, 1, 0.6),
    glint(70, 4, 2, 0.4, '#FFF8C8'),
  ],
};

export const DECOS4: Record<string, Illo> = {
  latte_cat: latteCat,
  astro_helmet: astroHelmet,
  game_controller: gameController,
  mushroom_grove: mushroomGrove,
};
