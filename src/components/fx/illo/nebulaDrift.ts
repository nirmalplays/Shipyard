// Nebula Drift bundle: an astronaut kitty in a bubble helmet drifting through swirling nebulae, ringed planets,
// spiral galaxies and shooting stars. Purples, magentas, teals and deep navy.
import { arc, emitter, Illo, lin, Node, rad, rnd, sparkle, star } from './kit';

const INK = '#1E1440';
const N = {
  navy: '#0B0A2A', navyMid: '#17135070', deep: '#120E3A', violet: '#6B3FD8', violetLight: '#A98BFF', magenta: '#FF4FB0', magentaDeep: '#C2287F',
  teal: '#3FE0D0', tealDeep: '#1E9E9E', tealLight: '#A8FFF4', pink: '#FFB3E0',
  gold: '#FFD66B', goldShade: '#E9A93A', goldLight: '#FFF4C2',
  suit: '#F7F5FF', suitShade: '#D3CAF5', suitDeep: '#A99BE6',
  fur: '#FFB062', furShade: '#E8863A', furLight: '#FFD9A8', earIn: '#FF9EC4', cheek: '#FF8FB8', nose: '#FF7AA8',
  glass: '#BFF4FF',
};

const cel = (d: string, fill: Node['fill'], sw: number, g: Node[]): Node => ({ d, fill, stroke: INK, sw, clip: d, g });
const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r), fill: col, glow: r * 0.9,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.08 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});

function starDots(n: number, box: [number, number, number, number], seed: number, size = 1): Node[] {
  const [x, y, w, h] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const r = (0.4 + rnd(i * 1.3 + seed) * 0.8) * size;
    return { c: [x + rnd(i * 3.1 + seed) * w, y + rnd(i * 7.7 + seed * 2) * h, r], fill: i % 5 ? '#FFFFFF' : N.tealLight, a: [{ k: 'twinkle', p: 1.4 + rnd(i + seed) * 2.4, ph: rnd(i * 2 + seed), min: 0.2 }] };
  });
}

/** Soft nebula cloud: overlapping radial glows, drifting a little. */
function nebula(blobs: [number, number, number, string][], drift = 6, p = 10, ph = 0): Node {
  return { a: [{ k: 'hover', a: drift, p, ph }], g: blobs.map(([x, y, r, c]): Node => ({ c: [x, y, r], fill: rad(x, y, r, [0, c + '99'], [0.5, c + '44'], [1, c + '00']) })) };
}

/** Spiral galaxy: two glowing arms and a bright core, slowly turning. */
function galaxy(cx: number, cy: number, r: number, tilt: number, cols: [string, string], p = 30): Node {
  const arm = (off: number) => {
    let d = '';
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const a = off + t * Math.PI * 2.2;
      const rr = r * (0.12 + t * 0.88);
      d += `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(2)} ${(Math.sin(a) * rr).toFixed(2)}`;
    }
    return d;
  };
  return {
    tf: [{ t: [cx, cy] }, { r: tilt }, { s: [1, 0.45] }],
    g: [
      { c: [0, 0, r], fill: rad(0, 0, r, [0, cols[0] + '66'], [1, cols[0] + '00']) },
      {
        a: [{ k: 'spin', p, o: [0, 0] }],
        g: [
          { d: arm(0), stroke: cols[0], sw: r * 0.16, glow: r * 0.12, op: 0.8 },
          { d: arm(Math.PI), stroke: cols[1], sw: r * 0.16, glow: r * 0.12, op: 0.8 },
          { d: arm(0), stroke: '#FFFFFF', sw: r * 0.04, op: 0.7 },
          { d: arm(Math.PI), stroke: '#FFFFFF', sw: r * 0.04, op: 0.7 },
        ],
      },
      { c: [0, 0, r * 0.18], fill: '#FFFFFF', glow: r * 0.25 },
    ],
  };
}

/** Ringed planet: the ring's far half behind the sphere, near half in front. */
function planet(cx: number, cy: number, r: number, tilt: number, body: [string, string, string], ringCols: [string, string], spin = true): Node {
  const rx = r * 1.85;
  const ry = r * 0.46;
  const back = `M${-rx} 0A${rx} ${ry} 0 0 1 ${rx} 0`;
  const front = `M${rx} 0A${rx} ${ry} 0 0 1 ${-rx} 0`;
  const sphere = `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0Z`;
  const ring = (d: string): Node[] => [
    { d, stroke: INK, sw: r * 0.34, fill: 'none' },
    { d, stroke: lin(-rx, 0, rx, 0, [0, ringCols[0]], [0.5, ringCols[1]], [1, ringCols[0]]), sw: r * 0.24, fill: 'none' },
    { d, stroke: '#FFFFFF', sw: r * 0.04, fill: 'none', op: 0.75 },
  ];
  // the ring's front half passes in front of the sphere: draw it unclipped after the sphere
  return {
    tf: [{ t: [cx, cy] }, { r: tilt }],
    a: [{ k: 'bob', a: r * 0.05, p: 5 }],
    g: [
      ...ring(back),
      cel(sphere, lin(-r, -r, r, r, [0, body[0]], [0.55, body[1]], [1, body[2]]), Math.max(1.2, r * 0.07), [
        // drifting cloud bands
        { a: spin ? [{ k: 'hover', a: r * 0.3, p: 8 }] : undefined, g: [
          { d: `M${-r * 1.6} ${-r * 0.35}Q${0} ${-r * 0.55} ${r * 1.6} ${-r * 0.3}V${-r * 0.12}Q0 ${-r * 0.32} ${-r * 1.6} ${-r * 0.15}Z`, fill: '#FFFFFF', op: 0.28 },
          { d: `M${-r * 1.6} ${r * 0.15}Q0 ${-r * 0.02} ${r * 1.6} ${r * 0.2}V${r * 0.42}Q0 ${r * 0.24} ${-r * 1.6} ${r * 0.38}Z`, fill: body[2], op: 0.5 },
        ] },
        // terminator shade and a rim light
        { c: [r * 0.5, r * 0.55, r * 1.15], fill: '#1A0B4A', op: 0.35 },
        { e: [-r * 0.42, -r * 0.45, r * 0.32, r * 0.18], fill: '#FFFFFF', op: 0.75, tf: [{ r: -35, o: [-r * 0.42, -r * 0.45] }] },
      ]),
      ...ring(front),
    ],
  };
}

// ------------------------------------------------------------------ astronaut kitty (helmet centred at 0,0, r 20; ~60 tall)
export function astroCat(seed = 0, o: { wave?: boolean; tether?: boolean } = {}): Node[] {
  const wave = o.wave ?? true;
  const blinkP = 3.6 + rnd(seed) * 1.4;
  const blinkPh = 0.4 - 7.3 / blinkP; // eyes open at the still frame (IlloSvg STILL_T)
  const head = 'M-13 3C-14 -7 -8 -12 0 -12C8 -12 14 -7 13 3C12 11 6 14 0 14C-6 14 -12 11 -13 3Z';
  const earL = 'M-12.8 -3L-12.6 -15.2L-3.6 -10.8Z';
  const earR = 'M12.8 -3L12.6 -15.2L3.6 -10.8Z';
  const sphere = 'M-20 0A20 20 0 1 1 20 0A20 20 0 1 1 -20 0Z';
  return [
    // tail out the back of the suit, swishing
    { a: [{ k: 'sway', a: 14, p: 1.8, o: [8, 34], ph: seed }], g: [
      { d: 'M8 34C18 38 26 32 24 22C23 17 27 14 30 16', stroke: INK, sw: 6.6, fill: 'none' },
      { d: 'M8 34C18 38 26 32 24 22C23 17 27 14 30 16', stroke: N.fur, sw: 4.2, fill: 'none' },
      { d: 'M21 33.6L23.4 30.4M24.6 25L27.4 23.4', stroke: N.furShade, sw: 1.6 },
    ] },
    // backpack
    { r: [-15, 22, 30, 16, 5], fill: N.suitDeep, stroke: INK, sw: 1.6 },
    // waving arm (far side, behind body) or resting
    { a: wave ? [{ k: 'sway', a: 18, p: 1.2, o: [11, 26], ph: seed }] : undefined, g: [
      { d: wave ? 'M11 26L21 14' : 'M11 26L18 34', stroke: INK, sw: 8.2 },
      { d: wave ? 'M11 26L21 14' : 'M11 26L18 34', stroke: N.suit, sw: 5.6 },
      { c: wave ? [22, 12.6, 3.8] : [18.6, 35, 3.8], fill: N.teal, stroke: INK, sw: 1.4 },
    ] },
    // boots
    { r: [-11, 40, 9, 8, 3.4], fill: N.suit, stroke: INK, sw: 1.5 },
    { r: [2, 40, 9, 8, 3.4], fill: N.suit, stroke: INK, sw: 1.5 },
    { d: 'M-10.4 45.6H-2.6M2.6 45.6H10.4', stroke: N.teal, sw: 2 },
    // suit body with chest panel
    cel('M-13 18C-15 28 -14 38 -11 43H11C14 38 15 28 13 18Z', N.suit, 1.7, [
      { d: 'M4 18C9 24 10 34 8 44H16V18Z', fill: N.suitShade },
      { d: 'M-12 32H12', stroke: N.suitShade, sw: 1.2 },
    ]),
    { r: [-6, 24, 12, 7, 2], fill: N.deep, stroke: INK, sw: 1.1 },
    { c: [-3, 27.5, 1.4], fill: N.magenta, glow: 1.6, a: [{ k: 'blink', p: 1.2, duty: 0.6 }] },
    { c: [0.6, 27.5, 1.4], fill: N.teal, glow: 1.6, a: [{ k: 'blink', p: 1.2, duty: 0.6, ph: 0.4 }] },
    { c: [4, 27.5, 1.2], fill: N.gold },
    // near arm resting, holding the tether
    { d: 'M-11 26L-18 34', stroke: INK, sw: 8.2 },
    { d: 'M-11 26L-18 34', stroke: N.suit, sw: 5.6 },
    { c: [-18.6, 35, 3.8], fill: N.teal, stroke: INK, sw: 1.4 },
    // helmet collar
    { e: [0, 18.6, 14.6, 4.2], fill: N.suitShade, stroke: INK, sw: 1.5 },
    { d: 'M-12 19.6Q0 23.4 12 19.6', stroke: N.gold, sw: 1.4 },
    // the cat
    cel(earL, N.fur, 1.5, [{ d: 'M-11.4 -5L-11.4 -12.6L-6 -10Z', fill: N.earIn }]),
    cel(earR, N.fur, 1.5, [{ d: 'M11.4 -5L11.4 -12.6L6 -10Z', fill: N.earIn }]),
    cel(head, N.fur, 1.6, [
      { d: 'M6 -12C12 -8 14 0 12 8C10 12 6 14 2 14C8 8 10 0 6 -12Z', fill: N.furShade, op: 0.7 },
      { d: 'M-3 -11.6L-2.4 -7.4M0 -12L0 -7M3 -11.6L2.4 -7.4', stroke: N.furShade, sw: 1.4 },
      { e: [0, 8.4, 6.4, 4.6], fill: '#FFF6EA' },
    ]),
    { a: [{ k: 'blink', p: blinkP, duty: 0.94, ph: blinkPh }], g: [
      { e: [-5.6, 2.4, 2.5, 3.2], fill: INK },
      { e: [5.6, 2.4, 2.5, 3.2], fill: INK },
      { c: [-6.4, 1.2, 1.05], fill: '#FFFFFF' },
      { c: [4.8, 1.2, 1.05], fill: '#FFFFFF' },
      { c: [-4.8, 3.9, 0.5], fill: '#FFFFFF' },
      { c: [6.4, 3.9, 0.5], fill: '#FFFFFF' },
    ] },
    { a: [{ k: 'blink', p: blinkP, duty: 0.06, ph: blinkPh + 0.06 }], g: [{ d: 'M-8 2.6Q-5.6 4.6 -3.2 2.6M3.2 2.6Q5.6 4.6 8 2.6', stroke: INK, sw: 1.2 }] },
    { e: [-9, 7.4, 2.4, 1.4], fill: N.cheek, op: 0.8 },
    { e: [9, 7.4, 2.4, 1.4], fill: N.cheek, op: 0.8 },
    { d: 'M-1.2 6.2H1.2L0 7.4Z', fill: N.nose, stroke: N.nose, sw: 0.6 },
    { d: 'M-2.6 8.6Q-1.3 10.2 0 8.4Q1.3 10.2 2.6 8.6', stroke: INK, sw: 0.9 },
    { d: 'M-8 9L-14 8M-8 10.4L-13.6 11.4M8 9L14 8M8 10.4L13.6 11.4', stroke: INK, sw: 0.5, op: 0.6 },
    // bubble helmet: tinted glass, rim, shines
    { d: sphere, fill: N.glass, op: 0.16 },
    { d: sphere, stroke: INK, sw: 2, fill: 'none' },
    { d: arc(0, 0, 18.4, 20, 160), stroke: N.tealLight, sw: 1, fill: 'none', op: 0.6 },
    { d: arc(0, 0, 16.6, 200, 250), stroke: '#FFFFFF', sw: 2.6, fill: 'none', op: 0.9 },
    { c: [-6, -15, 1.2], fill: '#FFFFFF', op: 0.9 },
    // antenna with a blinking star
    { d: 'M12.6 -15.4L17 -25', stroke: INK, sw: 2.4 },
    { d: 'M12.6 -15.4L17 -25', stroke: N.suitShade, sw: 1 },
    { tf: [{ t: [17.4, -27.6] }], a: [{ k: 'spin', p: 4, o: [0, 0] }], g: [{ d: star(0, 0, 4, 1.9), fill: N.gold, stroke: INK, sw: 0.9, glow: 2.4 }] },
  ];
}

function shootingStar(x: number, y: number, dx: number, dy: number, p: number, ph: number, len = 30, col = N.tealLight): Node {
  const m = Math.hypot(dx, dy);
  const ux = dx / m;
  const uy = dy / m;
  return {
    a: [{ k: 'drift', dx, dy, p, ph }],
    g: [
      { d: `M${x} ${y}L${x - ux * len} ${y - uy * len}`, stroke: lin(x, y, x - ux * len, y - uy * len, [0, '#FFFFFFEE'], [1, col + '00']), sw: 2.6, glow: 2.4 },
      { d: star(x, y, 3.4, 1.6), fill: '#FFFFFF', glow: 3 },
    ],
  };
}

function minimoon(x: number, y: number, r: number, col: string, shade: string, i: number): Node {
  const d = `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
  return {
    a: [{ k: 'bob', a: r * 0.25, p: 3 + rnd(i), ph: rnd(i) }],
    g: [cel(d, col, Math.max(1, r * 0.14), [
      { c: [x + r * 0.45, y + r * 0.5, r * 1.05], fill: shade, op: 0.7 },
      { c: [x - r * 0.3, y + r * 0.2, r * 0.22], fill: shade, op: 0.8 },
      { c: [x + r * 0.25, y - r * 0.35, r * 0.16], fill: shade, op: 0.8 },
      { e: [x - r * 0.4, y - r * 0.45, r * 0.25, r * 0.15], fill: '#FFFFFF', op: 0.8 },
    ])],
  };
}

// ================================================================== AVATAR DECORATION
export function nebulaDeco(): Illo {
  return {
    vb: [120, 120],
    nodes: [
      // nebula halo behind the ring
      nebula([[22, 30, 22, N.magenta], [100, 92, 22, N.teal], [96, 24, 16, N.violet]], 2, 8),
      // swirling nebula ring: two-tone band that turns, with star dust
      { c: [60, 60, 39.5], stroke: INK, sw: 8.4, fill: 'none' },
      { a: [{ k: 'spin', p: 14, o: [60, 60] }], g: [
        { c: [60, 60, 39.5], stroke: lin(20, 20, 100, 100, [0, N.magenta], [0.35, N.violet], [0.65, N.deep], [1, N.teal]), sw: 6.4, fill: 'none' },
        { d: arc(60, 60, 39.5, 30, 110), stroke: N.pink, sw: 1.6, op: 0.8, fill: 'none' },
        { d: arc(60, 60, 39.5, 210, 290), stroke: N.tealLight, sw: 1.6, op: 0.8, fill: 'none' },
      ] },
      ...Array.from({ length: 16 }, (_, i): Node => {
        const a = (i / 16) * Math.PI * 2;
        return { c: [60 + Math.cos(a) * 39.5, 60 + Math.sin(a) * 39.5, 0.6 + (i % 3) * 0.3], fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 1.6, ph: rnd(i + 5), min: 0.15 }] };
      }),
      { c: [60, 60, 44], stroke: N.tealLight, sw: 0.8, fill: 'none', op: 0.7 },
      { c: [60, 60, 35.6], stroke: N.violetLight, sw: 0.8, fill: 'none', op: 0.8 },
      // a ringed planet on the lower left and a tiny moon orbiting the ring
      planet(23, 98, 10, -18, [N.pink, N.magenta, N.violet], [N.tealLight, N.teal]),
      { a: [{ k: 'spin', p: 12, o: [60, 60], dir: -1 }], g: [minimoon(60, 15.5, 4, N.tealLight, N.tealDeep, 1)] },
      // HERO: the kitty floating off the top right on a tether
      { a: [{ k: 'bob', a: 2.2, p: 3.2 }, { k: 'sway', a: 5, p: 4.4, o: [100, 24] }], g: [{ tf: [{ t: [99, 19] }, { r: 14 }, { s: [0.6, 0.6] }], g: astroCat(0.2) }] },
      shootingStar(30, 6, 30, 12, 2.6, 0.2, 20),
      tw(112, 60, 2.6, N.goldLight, 1),
      tw(46, 112, 2.4, N.tealLight, 2),
      tw(8, 56, 2, '#FFFFFF', 3),
    ],
  };
}

// ================================================================== NAMEPLATE (360 x 64)
export function nebulaPlate(): Illo {
  return {
    vb: [360, 64],
    fit: 'slice',
    bg: lin(0, 0, 360, 0, [0, N.navy], [0.45, N.deep], [1, '#3A1670']),
    nodes: [
      nebula([[220, 30, 50, N.magenta], [290, 50, 44, N.teal], [330, 10, 36, N.violet], [160, 40, 34, N.violet]], 8, 12),
      ...starDots(34, [120, 2, 240, 60], 5),
      galaxy(190, 22, 18, -20, [N.pink, N.tealLight], 26),
      // HERO: a big ringed planet with the kitty riding its ring
      planet(318, 40, 22, -14, [N.tealLight, N.teal, N.violet], [N.pink, N.magenta]),
      minimoon(262, 14, 5, N.pink, N.magentaDeep, 2),
      { a: [{ k: 'bob', a: 2, p: 3 }], g: [{ tf: [{ t: [288, 26] }, { r: -10 }, { s: [0.55, 0.55] }], g: astroCat(0.4) }] },
      shootingStar(150, 6, 70, 26, 3, 0.1),
      shootingStar(250, 2, 60, 22, 3.8, 0.6, 22, N.pink),
      tw(140, 16, 2.4, N.tealLight, 4),
      tw(236, 52, 2.6, '#FFFFFF', 5),
      tw(350, 8, 2.2, N.goldLight, 6),
    ],
  };
}

// ================================================================== WHOLE-CARD FRAME
/**
 * A glowing nebula rail down a card edge: a thick violet beam with a dark outline and an inner highlight, beads every
 * 40 (teal and gold). `base` is where a side tile would start in this piece so beads line up across pieces; beads: false
 * draws the plain beam (the bottom piece, whose join with the last tile varies with card height).
 */
function rail(x: number, y0: number, y1: number, base = 0, beads = true): Node[] {
  const out: Node[] = [
    { d: `M${x} ${y0}V${y1}`, stroke: INK, sw: 10.4 },
    { d: `M${x} ${y0}V${y1}`, stroke: lin(x - 4, 0, x + 4, 0, [0, N.magenta], [0.55, N.violet], [1, N.deep]), sw: 7.6 },
    { d: `M${x - 1.6} ${y0}V${y1}`, stroke: N.pink, sw: 1.6, op: 0.85 },
  ];
  if (beads)
    for (let y = y0; y <= y1; y++) {
      const k = (((y - base - 20) % 40) + 40) % 40;
      if (k !== 0) continue;
      const i = Math.round((y - base - 20) / 40);
      out.push(
        { c: [x, y, 4.6], fill: i % 2 ? N.teal : N.gold, stroke: INK, sw: 1.3, glow: 3, a: [{ k: 'twinkle', p: 1.8, ph: (((i % 2) + 2) % 2) * 0.5, min: 0.55 }] },
        { c: [x - 1.3, y - 1.3, 1.1], fill: '#FFFFFF' },
      );
    }
  return out;
}

/** A small comet sliding down a rail from y0 to y1. */
function railComet(x: number, y0: number, y1: number, p: number, ph: number, col: string): Node {
  return {
    a: [{ k: 'drift', dx: 0, dy: y1 - y0, p, ph }],
    g: [
      { d: `M${x - 3.4} ${y0}L${x} ${y0 - 22}L${x + 3.4} ${y0}Z`, fill: lin(x, y0, x, y0 - 22, [0, '#FFFFFFDD'], [1, col + '00']), glow: 2 },
      { c: [x, y0, 3.8], fill: '#FFFFFF', stroke: INK, sw: 1, glow: 4 },
      { c: [x, y0, 1.8], fill: col },
    ],
  };
}

export function nebulaFrameTop(): Illo {
  return {
    vb: [320, 230],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      nebula([[60, 46, 46, N.magenta], [150, 30, 50, N.violet], [260, 44, 46, N.teal]], 6, 12),
      ...starDots(26, [16, 2, 288, 64], 7),
      galaxy(64, 34, 22, -16, [N.pink, N.violetLight], 30),
      // rails down both card edges (continued by the side tiles)
      ...rail(10, 56, 230, 230),
      ...rail(310, 56, 230, 230),
      railComet(10, 60, 230, 3.4, 0, N.tealLight),
      railComet(310, 60, 230, 3.4, 0.5, N.pink),
      // nebula ribbon along the card's top edge
      { d: 'M6 70C60 62 100 76 160 68C220 60 260 76 314 68', stroke: INK, sw: 8, fill: 'none' },
      { d: 'M6 70C60 62 100 76 160 68C220 60 260 76 314 68', stroke: lin(0, 0, 320, 0, [0, N.teal], [0.5, N.magenta], [1, N.violet]), sw: 5.4, fill: 'none' },
      { d: 'M6 69C60 61 100 75 160 67C220 59 260 75 314 67', stroke: '#FFFFFF', sw: 1, fill: 'none', op: 0.6 },
      // HERO: a big ringed planet over the top edge with the kitty sitting on its ring, waving
      planet(206, 40, 26, -12, [N.pink, N.magenta, N.violet], [N.tealLight, N.teal]),
      { a: [{ k: 'bob', a: 1.6, p: 3.2 }], g: [{ tf: [{ t: [266, 30] }, { s: [0.8, 0.8] }], g: astroCat(0.1) }] },
      minimoon(128, 40, 8, N.tealLight, N.tealDeep, 3),
      minimoon(300, 30, 5, N.goldLight, N.goldShade, 4),
      { tf: [{ t: [10, 52] }], a: [{ k: 'spin', p: 8, o: [0, 0] }], g: [{ d: star(0, 0, 7.6, 3.6), fill: N.gold, stroke: INK, sw: 1.3, glow: 3 }] },
      { tf: [{ t: [310, 52] }], a: [{ k: 'spin', p: 8, o: [0, 0], dir: -1 }], g: [{ d: star(0, 0, 7.6, 3.6), fill: N.gold, stroke: INK, sw: 1.3, glow: 3 }] },
      shootingStar(110, 8, 70, 28, 3.4, 0.2),
      shootingStar(20, 30, 50, 24, 4.2, 0.7, 24, N.pink),
      tw(30, 20, 2.8, N.tealLight, 7),
      tw(170, 12, 2.6, '#FFFFFF', 8),
      tw(94, 56, 2.2, N.goldLight, 9),
    ],
  };
}

export function nebulaFrameSide(): Illo {
  return { vb: [320, 80], fit: 'meet', anchor: 'top', nodes: [...rail(10, 0, 80), ...rail(310, 0, 80)] };
}

export function nebulaFrameBottom(): Illo {
  const rock = (x: number, y: number, r: number, i: number): Node => {
    const d = `M${x - r} ${y}C${x - r} ${y - r * 0.8} ${x - r * 0.3} ${y - r} ${x + r * 0.2} ${y - r * 0.9}C${x + r} ${y - r * 0.7} ${x + r * 1.1} ${y + r * 0.2} ${x + r * 0.6} ${y + r * 0.7}C${x} ${y + r * 1.1} ${x - r} ${y + r * 0.7} ${x - r} ${y}Z`;
    return { a: [{ k: 'bob', a: 2, p: 3 + rnd(i), ph: rnd(i) }, { k: 'sway', a: 8, p: 4 + rnd(i), o: [x, y], ph: rnd(i + 1) }], g: [cel(d, '#8C7BC8', 1.3, [{ c: [x + r * 0.5, y + r * 0.5, r], fill: '#5E4E9E' }, { c: [x - r * 0.3, y - r * 0.2, r * 0.22], fill: '#5E4E9E' }, { e: [x - r * 0.4, y - r * 0.5, r * 0.3, r * 0.15], fill: '#FFFFFF', op: 0.6 }])] };
  };
  return {
    vb: [320, 160],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      nebula([[80, 104, 40, N.teal], [240, 108, 44, N.magenta]], 6, 12),
      ...rail(10, 0, 92, 0, false),
      ...rail(310, 0, 92, 0, false),
      railComet(10, 0, 86, 2.2, 0.2, N.tealLight),
      railComet(310, 0, 86, 2.2, 0.7, N.pink),
      // nebula ribbon along the card's bottom edge
      { d: 'M6 90C60 98 100 84 160 92C220 100 260 84 314 92', stroke: INK, sw: 8, fill: 'none' },
      { d: 'M6 90C60 98 100 84 160 92C220 100 260 84 314 92', stroke: lin(0, 0, 320, 0, [0, N.violet], [0.5, N.magenta], [1, N.teal]), sw: 5.4, fill: 'none' },
      { d: 'M6 89C60 97 100 83 160 91C220 99 260 83 314 91', stroke: '#FFFFFF', sw: 1, fill: 'none', op: 0.6 },
      ...starDots(14, [20, 96, 280, 40], 17),
      // asteroid belt drifting under the card, a little rocket zipping by
      minimoon(54, 98, 11, N.tealLight, N.tealDeep, 7),
      planet(262, 96, 14, -14, [N.pink, N.magenta, N.violet], [N.tealLight, N.teal]),
      rock(92, 128, 6, 1),
      rock(116, 112, 4, 2),
      rock(212, 128, 5.6, 3),
      rock(298, 140, 4, 4),
      { a: [{ k: 'hover', a: 60, p: 9 }, { k: 'bob', a: 3, p: 2 }], g: [{ tf: [{ t: [160, 96] }, { r: 80 }, { s: [1.4, 1.4] }], g: [
        // flame and a long glowing exhaust trail with puffs
        { d: 'M-5 8L0 44L5 8Z', fill: lin(0, 8, 0, 44, [0, '#FFF4C2'], [0.35, '#FF9A4FCC'], [1, '#FF4FB000']), glow: 3 },
        { d: 'M-4 8L0 20L4 8Z', fill: N.gold, stroke: INK, sw: 0.9, glow: 3, a: [{ k: 'pulse', a: 0.25, p: 0.4, o: [0, 8] }] },
        ...[0, 1, 2].map((k): Node => ({ a: [{ k: 'drift', dx: 0, dy: 26, p: 0.9, ph: k / 3 }], g: [{ c: [0, 22, 3.2], fill: '#FFFFFF', stroke: INK, sw: 0.7, op: 0.8 }] })),
        cel('M0 -14C6 -8 6 2 5 8H-5C-6 2 -6 -8 0 -14Z', N.suit, 1.4, [{ d: 'M2 -10C5 -4 5 2 5 8H8V-12Z', fill: N.suitShade }]),
        { c: [0, -3, 2.6], fill: N.teal, stroke: INK, sw: 1 },
        { d: 'M-5 2L-9 9H-5ZM5 2L9 9H5Z', fill: N.magenta, stroke: INK, sw: 1.1 },
      ] }] },
      { tf: [{ t: [10, 96] }], a: [{ k: 'spin', p: 8, o: [0, 0] }], g: [{ d: star(0, 0, 7.6, 3.6), fill: N.gold, stroke: INK, sw: 1.3, glow: 3 }] },
      { tf: [{ t: [310, 96] }], a: [{ k: 'spin', p: 8, o: [0, 0], dir: -1 }], g: [{ d: star(0, 0, 7.6, 3.6), fill: N.gold, stroke: INK, sw: 1.3, glow: 3 }] },
      tw(120, 106, 2.6, N.tealLight, 3),
      tw(206, 120, 2.2, '#FFFFFF', 4),
    ],
  };
}

// ================================================================== FULL-CARD EFFECT (300 x 560)
/** A bright meteor: a glowing head and a tapered trail at ~70% opacity, streaking along (dx, dy). */
function meteor(x: number, y: number, dx: number, dy: number, p: number, ph: number, col: string, len = 46): Node {
  const m = Math.hypot(dx, dy);
  const ux = dx / m;
  const uy = dy / m;
  const w = 3.2;
  const tx = x - ux * len;
  const ty = y - uy * len;
  return {
    a: [{ k: 'drift', dx, dy, p, ph }],
    g: [
      { d: `M${x - uy * w} ${y + ux * w}L${tx} ${ty}L${x + uy * w} ${y - ux * w}Z`, fill: lin(x, y, tx, ty, [0, '#FFFFFF'], [0.3, col], [1, col + '00']), op: 0.7, glow: 2 },
      { c: [x, y, 3.6], fill: '#FFFFFF', glow: 4 },
      { d: sparkle(x, y, 7), fill: '#FFFFFF', op: 0.9 },
    ],
  };
}

/** A four-point twinkle that scales in and out. */
function twinkle(x: number, y: number, r: number, col: string, i: number): Node {
  return { a: [{ k: 'twinkle', p: 2 + rnd(i) * 1.6, ph: rnd(i + 2), min: 0 }, { k: 'pulse', a: 0.7, p: 2 + rnd(i) * 1.6, o: [x, y], ph: rnd(i + 2) - 0.25 }], g: [{ d: sparkle(x, y, r), fill: col, glow: r * 0.8 }, { c: [x, y, r * 0.18], fill: '#FFFFFF' }] };
}

export function nebulaEffect(): Illo {
  return {
    vb: [300, 560],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // meteor shower streaking down-right across the card
      ...Array.from({ length: 9 }, (_, i) => meteor(-40 + rnd(i * 3) * 300, -30 + rnd(i * 5 + 1) * 320, 200, 280, 3 + (i % 3) * 0.8, i / 9 + rnd(i) * 0.1, i % 2 ? N.pink : N.tealLight)),
      // a few twinkles scaling in and out
      ...[[24, 90], [276, 150], [30, 300], [270, 360], [150, 24], [244, 70], [40, 500], [266, 520], [96, 400], [200, 270]].map(([x, y], i) => twinkle(x, y, 5 + (i % 3) * 1.4, [N.tealLight, '#FFFFFF', N.pink, N.goldLight][i % 4], 50 + i)),
      // little planets and moons drifting slowly down the sides, kept 12 units clear of the edges
      ...emitter({
        n: 4, box: [30, -40, 8, 10], dx: 8, dy: 640, p: 16, seed: 3, scale: [0.9, 1.15],
        sprite: (i) => [i % 2 ? minimoon(0, 0, 7, N.tealLight, N.tealDeep, i) : planet(0, 0, 7, -15, [N.pink, N.magenta, N.violet], [N.tealLight, N.teal], false)],
      }),
      ...emitter({
        n: 4, box: [262, -40, 8, 10], dx: -8, dy: 640, p: 18, seed: 13, scale: [0.9, 1.15],
        sprite: (i) => [i % 2 ? planet(0, 0, 7, 15, [N.tealLight, N.teal, N.violet], [N.pink, N.magenta], false) : minimoon(0, 0, 6, N.pink, N.magentaDeep, i)],
      }),
      // HERO: the kitty drifts across the lower card on jetpack puffs, trailing stardust
      { a: [{ k: 'hover', a: 76, p: 16 }, { k: 'bob', a: 10, p: 5 }], g: [{ tf: [{ t: [150, 470] }], a: [{ k: 'sway', a: 14, p: 6, o: [0, 10] }], g: [{ tf: [{ s: [1.15, 1.15] }], g: [
        ...[0, 1, 2, 3].map((k): Node => ({ a: [{ k: 'drift', dx: -14, dy: 30, p: 1.4, ph: k / 4 }], g: [{ c: [-8 + (k % 2) * 16, 40, 3.6], fill: '#FFFFFF', stroke: INK, sw: 0.9 }, { c: [-9 + (k % 2) * 16, 39, 1.2], fill: N.tealLight }] })),
        ...[0, 1, 2].map((k): Node => ({ a: [{ k: 'drift', dx: -40, dy: 18, p: 2, ph: k / 3 }], g: [{ d: sparkle(-12, 30, 3), fill: [N.tealLight, N.pink, N.goldLight][k], glow: 2 }] })),
        ...astroCat(0.3),
      ] }] }] },
    ],
  };
}

// ================================================================== PROFILE COVER (320 x 120)
export function nebulaCover(): Illo {
  return {
    vb: [320, 120],
    fit: 'slice',
    anchor: 'bottom',
    bg: lin(0, 0, 320, 120, [0, N.navy], [0.5, N.deep], [1, '#2A0F58']),
    nodes: [
      nebula([[60, 60, 70, N.magenta], [150, 30, 60, N.violet], [250, 80, 70, N.teal], [320, 20, 50, N.magenta]], 10, 14),
      nebula([[110, 90, 40, N.teal], [200, 20, 40, N.pink]], 8, 10, 0.5),
      ...starDots(60, [0, 0, 320, 120], 41, 1.1),
      galaxy(70, 40, 34, -22, [N.pink, N.violetLight], 36),
      // HERO: a huge ringed planet, the kitty floating beside it on a tether to a little moon
      planet(220, 66, 38, -14, [N.pink, N.magenta, N.violet], [N.tealLight, N.teal]),
      minimoon(122, 88, 10, N.tealLight, N.tealDeep, 5),
      minimoon(296, 18, 6, N.goldLight, N.goldShade, 6),
      { d: 'M128 80C140 64 140 50 150 42', stroke: INK, sw: 2.4, fill: 'none' },
      { d: 'M128 80C140 64 140 50 150 42', stroke: N.gold, sw: 1.1, fill: 'none' },
      { a: [{ k: 'bob', a: 3, p: 3.6 }, { k: 'sway', a: 6, p: 5, o: [150, 40] }], g: [{ tf: [{ t: [154, 34] }, { r: 10 }, { s: [0.85, 0.85] }], g: astroCat(0.5) }] },
      shootingStar(40, 8, 90, 34, 3.6, 0.1, 34),
      shootingStar(250, 4, 70, 30, 4.4, 0.6, 28, N.pink),
      tw(20, 96, 3, N.tealLight, 1),
      tw(300, 100, 2.6, '#FFFFFF', 2),
      tw(180, 12, 2.4, N.goldLight, 3),
    ],
  };
}
