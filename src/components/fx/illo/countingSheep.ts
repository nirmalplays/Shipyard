// Counting Sheep bundle: a sleepy sheep in a nightcap, clouds, a crescent moon and stars on strings.
import { Illo, lin, mirror, Node, rad, rnd, sparkle, star } from './kit';

const INK = '#24163A';
const S = {
  night: '#1A1D4A', nightDeep: '#10122E', nightLight: '#2C3378',
  cloud: '#FFFFFF', cloudShade: '#D9D6FF', cloudDeep: '#B3ABF0',
  wool: '#FFF9F0', woolShade: '#EADCCB', woolDeep: '#CDB9A4',
  face: '#6E5C8C', faceLight: '#8F7DAE', faceShade: '#4F4068',
  cheek: '#FF9EC4',
  cap: '#6F7DFF', capLight: '#9AA6FF', capDeep: '#4A55D6',
  moon: '#FFE08A', moonShade: '#F2B94C', moonLight: '#FFF4C9',
  star: '#FFE27A', starDeep: '#F0B53C',
  lav: '#B9A8FF',
  fence: '#C99A6B', fenceShade: '#9C6E45', fenceLight: '#E6BE8F',
  grass: '#3B4C9A',
};

const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r), fill: col, glow: r * 0.9,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.08 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});

/** A puffy shape built from circles: one outline pass, a shade pass, then the lit fill, so only the outer edge is inked. */
export function fluff(circles: [number, number, number][], base: string, shade: string, light?: string, sw = 1.8): Node[] {
  return [
    ...circles.map(([x, y, r]): Node => ({ c: [x, y, r + sw / 2], fill: INK })),
    ...circles.map(([x, y, r]): Node => ({ c: [x, y, r - 0.2], fill: shade })),
    ...circles.map(([x, y, r]): Node => ({ c: [x - r * 0.12, y - r * 0.18, r * 0.84], fill: base })),
    ...(light ? circles.filter((_, i) => i % 2 === 0).map(([x, y, r]): Node => ({ e: [x - r * 0.35, y - r * 0.45, r * 0.32, r * 0.18], fill: light, op: 0.9 })) : []),
  ];
}

/** Sleepy sheep, ~44 wide, curled up, facing left. 0,0 = middle of the body. */
export function sheep(seed = 0, cap = true, awake = false, tucked = false): Node[] {
  const body = fluff(
    [[-8, -6, 8], [2, -9, 9], [12, -5, 8], [15, 4, 7], [6, 7, 8], [-5, 7, 8], [-13, 2, 7]],
    S.wool, S.woolShade, '#FFFFFF',
  );
  const head: Node[] = [
    // ears
    { d: 'M-20 -6C-27 -8 -30 -3 -27 0C-25 1 -22 0 -19 -2Z', fill: S.face, stroke: INK, sw: 1.4 },
    { d: 'M-26 -3C-27.5 -2 -27 -0.5 -25.5 -0.6', stroke: S.cheek, sw: 1.4 },
    // face
    { d: 'M-24 2C-26 -6 -20 -12 -13 -11C-6 -10 -4 -3 -6 3C-8 9 -21 10 -24 2Z', fill: S.face, stroke: INK, sw: 1.7, clip: 'M-24 2C-26 -6 -20 -12 -13 -11C-6 -10 -4 -3 -6 3C-8 9 -21 10 -24 2Z', g: [
      { d: 'M-13 -11C-6 -10 -4 -3 -6 3C-8 9 -15 9 -18 7C-12 5 -9 0 -10 -6Z', fill: S.faceShade },
      { e: [-19, -6, 2.6, 1.6], fill: S.faceLight },
    ] },
    // fluffy fringe on the forehead
    ...fluff([[-17, -10, 3.4], [-12.5, -11.5, 3.6], [-8.5, -9.5, 3]], S.wool, S.woolShade, undefined, 1.4),
    // closed sleepy eyes or open ones
    ...(awake
      ? [{ c: [-18.5, -2, 1.5], fill: INK } as Node, { c: [-12, -2, 1.5], fill: INK } as Node, { c: [-18.9, -2.5, 0.5], fill: '#FFFFFF' } as Node, { c: [-12.4, -2.5, 0.5], fill: '#FFFFFF' } as Node]
      : [{ d: 'M-21 -2Q-19 0 -17 -2', stroke: INK, sw: 1.2 } as Node, { d: 'M-14 -2Q-12 0 -10 -2', stroke: INK, sw: 1.2 } as Node]),
    { e: [-21.5, 2, 2, 1.2], fill: S.cheek, op: 0.9 },
    { e: [-9.5, 2, 2, 1.2], fill: S.cheek, op: 0.9 },
    { d: 'M-16.5 3.5Q-15.5 4.6 -14.5 3.5', stroke: INK, sw: 1 },
  ];
  const nightcap: Node[] = cap
    ? [
        {
          a: [{ k: 'sway', a: 6, p: 3.4, o: [-13, -13], ph: seed }],
          g: [
            {
              d: 'M-21 -11C-20 -18 -12 -21 -6 -18C-2 -22 4 -22 8 -18C3 -18 -1 -15 -4 -11Z', fill: S.cap, stroke: INK, sw: 1.6,
              clip: 'M-21 -11C-20 -18 -12 -21 -6 -18C-2 -22 4 -22 8 -18C3 -18 -1 -15 -4 -11Z',
              g: [{ d: 'M-6 -18C-2 -22 4 -22 8 -18C3 -18 -1 -15 -4 -11H-8Z', fill: S.capDeep }, { d: 'M-12 -20L-10 -12M-4 -20.5L-6 -12', stroke: S.capLight, sw: 1.6 }],
            },
            { d: 'M-22.5 -10.5C-16 -13 -9 -13 -3 -10.5L-3.5 -8C-9 -10 -16 -10 -22 -8Z', fill: '#FFFFFF', stroke: INK, sw: 1.3 },
            ...fluff([[9, -17.5, 3.2]], '#FFFFFF', S.cloudShade, undefined, 1.3),
          ],
        },
      ]
    : [];
  const legs: Node[] = tucked
    ? [
        // front legs tucked forward, back legs kicked out behind: a mid-air leap
        { d: 'M-8 10L-14 15', stroke: INK, sw: 4.6 }, { d: 'M-8 10L-14 15', stroke: S.face, sw: 2.8 },
        { d: 'M-2 12L-8 17', stroke: INK, sw: 4.6 }, { d: 'M-2 12L-8 17', stroke: S.face, sw: 2.8 },
        { d: 'M12 10L20 14', stroke: INK, sw: 4.6 }, { d: 'M12 10L20 14', stroke: S.faceShade, sw: 2.8 },
        { d: 'M7 12L14 17', stroke: INK, sw: 4.6 }, { d: 'M7 12L14 17', stroke: S.faceShade, sw: 2.8 },
      ]
    : [
        { r: [-4, 12, 4, 5, 2], fill: S.face, stroke: INK, sw: 1.3 },
        { r: [6, 12.5, 4, 4.5, 2], fill: S.faceShade, stroke: INK, sw: 1.3 },
      ];
  // tail tuft
  const tail = fluff([[21, 0, 3.2]], S.wool, S.woolShade, undefined, 1.4);
  return [...legs, ...tail, ...body, ...head, ...nightcap];
}

function zzz(x: number, y: number, s: number, i: number): Node {
  const z = (zx: number, zy: number, k: number) =>
    `M${zx} ${zy}H${zx + 6 * k}V${zy + 1.6 * k}L${zx + 2.3 * k} ${zy + 5 * k}H${zx + 6 * k}V${zy + 6.6 * k}H${zx - 0.3 * k}V${zy + 5 * k}L${zx + 3.5 * k} ${zy + 1.6 * k}H${zx}Z`;
  return {
    tf: [{ t: [x, y] }, { s: [s, s] }],
    g: [0, 1, 2].map((k): Node => ({
      a: [{ k: 'drift', dx: 8, dy: -16, p: 3.6, ph: k / 3 + rnd(i) }],
      g: [{ d: z(0, 0, 0.8 + k * 0.25), fill: '#FFFFFF', stroke: INK, sw: 0.9 }],
    })),
  };
}

/** A star hanging from a thread, swinging. */
function hangStar(x: number, y: number, len: number, r: number, i: number, sheepy = false): Node {
  return {
    a: [{ k: 'sway', a: 8, p: 2.6 + rnd(i), o: [x, y], ph: rnd(i + 3) }],
    g: [
      { d: `M${x} ${y}V${y + len}`, stroke: S.lav, sw: 0.9, op: 0.8 },
      { d: star(x, y + len + r * 0.9, r, r * 0.48), fill: S.star, stroke: INK, sw: 1.2, glow: sheepy ? 0 : r * 0.4, clip: star(x, y + len + r * 0.9, r, r * 0.48), g: [{ d: `M${x} ${y + len - r}L${x + r * 2} ${y + len + r * 2}V${y + len + r * 3}H${x}Z`, fill: S.starDeep }] },
      { c: [x - r * 0.3, y + len + r * 0.6, r * 0.18], fill: '#FFFFFF' },
    ],
  };
}

function moon(cx: number, cy: number, r: number, rot = -20): Node {
  // crescent: outer circle minus an offset inner circle, as one closed path through the two horn tips
  const a = (68 * Math.PI) / 180;
  const p1 = [cx + Math.cos(-a) * r, cy + Math.sin(-a) * r];
  const p2 = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const ri = r * 0.98;
  const d = `M${p1[0].toFixed(2)} ${p1[1].toFixed(2)}A${r} ${r} 0 1 0 ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}A${ri} ${ri} 0 0 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}Z`;
  return {
    tf: [{ r: rot, o: [cx, cy] }],
    g: [
      { c: [cx - r * 0.3, cy, r * 1.3], fill: rad(cx - r * 0.3, cy, r * 1.3, [0, '#FFE08A40'], [1, '#FFE08A00']) },
      { d, fill: S.moon, stroke: INK, sw: 1.8, clip: d, g: [
        { c: [cx + r * 0.15, cy + r * 0.25, r * 0.95], fill: S.moonShade },
        { c: [cx + r * 0.3, cy + r * 0.1, r * 0.95], fill: S.moon },
        { e: [cx - r * 0.7, cy - r * 0.2, r * 0.1, r * 0.25], fill: S.moonLight },
        { c: [cx - r * 0.62, cy + r * 0.38, r * 0.09], fill: S.moonShade },
        { c: [cx - r * 0.78, cy + r * 0.05, r * 0.06], fill: S.moonShade },
      ] },
    ],
  };
}

/** A cumulus cluster: varied puff sizes (big, medium, small) so it never reads as a row of beads. */
function cumulus(x: number, y: number, s: number, flip = 1): [number, number, number][] {
  return [
    [x, y, 9 * s], [x + 9 * s * flip, y + 3 * s, 6.5 * s], [x - 8 * s * flip, y + 4 * s, 5.5 * s], [x + 3 * s * flip, y - 6 * s, 6 * s], [x + 14 * s * flip, y + 6 * s, 3.5 * s],
  ];
}

/** A pillowy cloud band around a circle: overlapping puffs in three sizes. */
function cloudRing(cx: number, cy: number, R: number, a0: number, a1: number, step: number, seed: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let a = a0, i = 0; a <= a1; a += step, i++) {
    const r = [6.4, 5, 7.6, 5.6, 6.8][i % 5] * (0.92 + rnd(seed + i) * 0.16);
    const rr = R + (i % 3 === 0 ? 1.8 : 0);
    out.push([cx + Math.cos((a * Math.PI) / 180) * rr, cy + Math.sin((a * Math.PI) / 180) * rr, r]);
  }
  return out;
}
/** A solid fluffy cloud pillar from y0 to y1 at x: heavily overlapping puffs, so it reads as one column, not beads. */
function cloudPillar(x: number, y0: number, y1: number, seed: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let y = y0, i = 0; y <= y1 + 4; i++) { const r = [5.5, 8.5, 11.5, 7][i % 4]; out.push([x + (i % 2 ? 3 : -2.5) + (rnd(seed + i) - 0.5) * 2, y, r]); y += r * 0.9; }
  return out;
}

// ================================================================== AVATAR DECORATION
export function sheepDeco(): Illo {
  return {
    vb: [120, 120],
    nodes: [
      // chunky pillow-cloud ring (lavender shade, white tops) all the way round
      { a: [{ k: 'hover', a: 0.8, p: 5 }], g: fluff(cloudRing(60, 60, 42, 0, 359, 10, 1), '#F6F3FF', '#B9AEF0', '#FFFFFF', 1.9) },
      // crescent moon tucked into the clouds on the left
      moon(17, 62, 12.5, 10),
      // stars hanging from the cloud ring
      hangStar(84, 96, 5, 5, 1),
      hangStar(96, 88, 11, 4, 2),
      // HERO: a big sleepy sheep in a nightcap, curled on the top right of the ring
      { tf: [{ t: [92, 22] }, { s: [1.08, 1.08] }], a: [{ k: 'bob', a: 0.9, p: 3.6 }], g: sheep(0.2) },
      zzz(104, 12, 0.7, 3),
      tw(10, 24, 3, S.star, 1),
      tw(40, 6, 2.4, '#FFFFFF', 2),
      tw(112, 64, 2.4, S.star, 3),
    ],
  };
}

// ================================================================== NAMEPLATE (360 x 64)
export function sheepPlate(): Illo {
  const fence: Node[] = [
    ...[262, 292].map((x): Node => ({ r: [x, 28, 5, 32, 1.5], fill: S.fence, stroke: INK, sw: 1.3, clip: `M${x} 28H${x + 5}V60H${x}Z`, g: [{ r: [x + 3, 28, 2, 32], fill: S.fenceShade }] })),
    { r: [254, 36, 50, 5, 1.5], fill: S.fence, stroke: INK, sw: 1.3, clip: 'M254 36H304V41H254Z', g: [{ r: [254, 39, 50, 2], fill: S.fenceShade }, { r: [254, 36, 50, 1], fill: S.fenceLight }] },
    { r: [254, 47, 50, 5, 1.5], fill: S.fence, stroke: INK, sw: 1.3, clip: 'M254 47H304V52H254Z', g: [{ r: [254, 50, 50, 2], fill: S.fenceShade }] },
  ];
  return {
    vb: [360, 64],
    fit: 'slice',
    bg: lin(0, 0, 360, 0, [0, S.nightDeep], [0.55, S.night], [1, S.nightLight]),
    nodes: [
      // stars across the calm left side, very faint
      ...[[30, 10], [70, 52], [110, 14], [150, 48], [190, 9], [210, 40]].map(([x, y], i): Node => ({ c: [x, y, 0.9], fill: '#FFFFFF', op: 0.5, a: [{ k: 'twinkle', p: 2 + rnd(i), ph: rnd(i), min: 0.1 }] })),
      // moon peeking at the right edge
      moon(344, 16, 13, -30),
      // rolling hill
      { d: 'M200 64C240 50 300 46 362 52V66H200Z', fill: lin(200, 0, 270, 0, [0, '#3B4C9A00'], [1, S.grass]) },
      { d: 'M262 51C290 47 320 47 362 52', stroke: '#7F90E0', sw: 1.4, op: 0.8 },
      { d: 'M230 64C270 56 310 55 362 59V66H230Z', fill: lin(230, 0, 290, 0, [0, '#2E3C8000'], [1, '#2E3C80']) },
      ...fence,
      // a sheep mid-jump over the fence (hops), another sleeping on the hill
      { tf: [{ t: [338, 54] }, { s: [0.46, 0.46] }], g: sheep(0.6) },
      zzz(344, 36, 0.5, 4),
      // HERO: a big sheep mid-jump over the fence
      { e: [284, 50, 14, 2], fill: '#000000', op: 0.25 },
      // motion arc behind the leap
      { d: 'M244 44Q262 10 290 12', stroke: '#FFFFFF', sw: 1.2, op: 0.35 },
      { tf: [{ t: [284, 17] }, { r: -18 }, { s: [0.9, 0.9] }], a: [{ k: 'bob', a: 3, p: 1.4 }], g: sheep(0.1, false, true, true) },
      tw(240, 14, 2.6, S.star, 5),
      tw(318, 10, 2, '#FFFFFF', 6),
    ],
  };
}

// ================================================================== WHOLE-CARD FRAME
/** A satin ribbon running down a card edge from y0 to y1, gently waving, with little star charms. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- spare art helper, kept for upcoming pieces
function ribbon(x: number, y0: number, y1: number, seed: number): Node[] {
  let d = `M${x - 3} ${y0}`;
  let e = '';
  for (let y = y0; y <= y1; y += 10) d += `L${(x - 3 + Math.sin((y + seed) / 14) * 1.6).toFixed(1)} ${y}`;
  for (let y = y1; y >= y0; y -= 10) e += `L${(x + 3 + Math.sin((y + seed) / 14) * 1.6).toFixed(1)} ${y}`;
  const band = d + e + 'Z';
  const charms: Node[] = [];
  for (let y = y0 + 22; y < y1 - 8; y += 40) charms.push({ d: star(x, y, 3.6, 1.7), fill: S.star, stroke: INK, sw: 0.9, a: [{ k: 'twinkle', p: 2.4, ph: rnd(y + seed), min: 0.55 }] });
  return [{ d: band, fill: lin(x - 3, 0, x + 3, 0, [0, '#C9BCFF'], [0.5, '#9F8CF5'], [1, '#7C69D9']), stroke: INK, sw: 1.3 }, { d: `M${x - 1} ${y0}V${y1}`, stroke: '#FFFFFF', sw: 0.8, op: 0.55 }, ...charms];
}

const cloudBand = (y: number, x0: number, x1: number, seed: number, rMin = 6, rMax = 15): [number, number, number][] => {
  // big billows with small puffs tucked between them, at varied heights (1:2:3 sizes, never evenly spaced)
  const out: [number, number, number][] = [];
  let x = x0;
  let i = 0;
  while (x < x1) {
    const big = i % 3 !== 1;
    const r = big ? rMax * (0.75 + rnd(seed + i * 1.7) * 0.25) : rMin * (0.8 + rnd(seed + i) * 0.4);
    out.push([x, y - (big ? rnd(seed + i * 3.1) * 6 : -3), r]);
    if (big) out.push([x + r * 0.55, y + r * 0.35, r * 0.55]);
    x += r * (big ? 1.15 : 0.9);
    i++;
  }
  return out;
};

export function sheepFrameTop(): Illo {
  return {
    vb: [320, 230],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // soft cloud rails running down the sides (the side tiles continue them)
      { g: fluff([...cloudPillar(10, 72, 230, 1), ...cloudPillar(310, 72, 230, 5)], '#F3F0FF', '#B4A8EE', '#FFFFFF', 1.8) },
      { a: [{ k: 'hover', a: 1.2, p: 5.4 }], g: fluff([...cumulus(8, 150, 1.05), ...cumulus(312, 196, 1, -1)], S.cloud, S.cloudShade, '#FFFFFF', 1.8) },
      // stars on strings hanging from the cloud bank, at the sides away from the avatar
      hangStar(36, 74, 16, 5, 1),
      hangStar(56, 74, 30, 3.8, 2),
      hangStar(268, 74, 26, 4.4, 3),
      hangStar(290, 74, 12, 5.2, 4, true),
      // crescent moon tucked on the left of the cloud bank
      moon(52, 40, 22, -15),
      // cloud bank along the card's top edge
      { a: [{ k: 'hover', a: 1.5, p: 5 }], g: fluff(cloudBand(68, -2, 326, 3), '#F3F0FF', '#B4A8EE', '#FFFFFF', 1.9) },
      // a second, bigger cloud mound in the middle where the sheep sleeps
      { a: [{ k: 'hover', a: 1.2, p: 4.4, ph: 0.4 }], g: fluff([[150, 54, 15], [170, 50, 17], [190, 56, 14], [134, 62, 11], [206, 62, 11]], S.cloud, S.cloudShade, '#FFFFFF', 2) },
      // HERO: big sleeping sheep in a nightcap
      { tf: [{ t: [172, 33] }, { s: [1.35, 1.35] }], a: [{ k: 'bob', a: 1, p: 3.8 }], g: sheep(0.1) },
      zzz(196, 0, 1.2, 5),
      tw(110, 22, 3.2, S.star, 7),
      tw(238, 30, 2.6, '#FFFFFF', 8),
      tw(282, 14, 3, S.star, 9),
      tw(16, 20, 2.4, '#FFFFFF', 10),
    ],
  };
}

export function sheepFrameSide(): Illo {
  return {
    vb: [320, 80],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      { g: fluff([...cloudPillar(10, 0, 80, 9), ...cloudPillar(310, 0, 80, 13)], '#F3F0FF', '#B4A8EE', '#FFFFFF', 1.8) },
      tw(6, 66, 2.2, S.star, 1),
      tw(314, 16, 2.2, S.star, 2),
    ],
  };
}

export function sheepFrameBottom(): Illo {
  const post = (x: number): Node => ({ r: [x, 58, 6, 44, 1.5], fill: S.fence, stroke: INK, sw: 1.4, clip: `M${x} 58H${x + 6}V102H${x}Z`, g: [{ r: [x + 3.6, 58, 2.4, 44], fill: S.fenceShade }, { r: [x, 58, 6, 2], fill: S.fenceLight }] });
  return {
    vb: [320, 160],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      { g: fluff([...cloudPillar(10, 0, 96, 17), ...cloudPillar(310, 0, 96, 19)], '#F3F0FF', '#B4A8EE', '#FFFFFF', 1.8) },
      // a little fence at the bottom right with a sheep peeking over it
      post(236), post(262), post(288),
      ...[66, 80].map((y): Node => ({ r: [228, y, 70, 6, 1.5], fill: S.fence, stroke: INK, sw: 1.4, clip: `M228 ${y}H298V${y + 6}H228Z`, g: [{ r: [228, y + 3.5, 70, 2.5], fill: S.fenceShade }, { r: [228, y, 70, 1.2], fill: S.fenceLight }] })),
      // a sheep peeking over the fence, chin on the top rail
      { tf: [{ t: [264, 62] }, { s: [0.95, 0.95] }], a: [{ k: 'bob', a: 1.2, p: 2.8 }], g: sheep(0.5, false, true) },
      // fluffy cloud bank along the card's bottom edge
      { a: [{ k: 'hover', a: 1.5, p: 5.2, ph: 0.5 }], g: fluff(cloudBand(100, -2, 326, 11, 7, 11), '#F3F0FF', '#B4A8EE', '#FFFFFF', 1.9) },
      // a tiny lost star asleep in the clouds (second-look detail)
      { d: star(60, 98, 6, 2.9, 5, -80), fill: S.star, stroke: INK, sw: 1.2 },
      { d: 'M57.5 97.5Q58.5 98.5 59.5 97.5M61.5 97.5Q62.5 98.5 63.5 97.5', stroke: INK, sw: 0.8 },
      tw(40, 84, 2.6, S.star, 3),
      tw(140, 88, 2, '#FFFFFF', 4),
    ],
  };
}

// ================================================================== FULL-CARD EFFECT (300 x 560)
export function sheepEffect(): Illo {
  const glowStar = (x: number, y: number, r: number, i: number): Node => ({
    a: [{ k: 'twinkle', p: 1.8 + rnd(i) * 1.6, ph: rnd(i + 1), min: 0.25 }, { k: 'pulse', a: 0.2, p: 2.4, o: [x, y], ph: rnd(i) }],
    g: [
      { c: [x, y, r * 2], fill: rad(x, y, r * 2, [0, '#FFE27A55'], [1, '#FFE27A00']) },
      { d: star(x, y, r, r * 0.48), fill: S.star, stroke: INK, sw: 0.9 },
      { d: star(x, y, r * 0.62, r * 0.3), fill: '#FFFFFF' },
      { c: [x, y, r * 0.28], fill: '#FFFFFF' },
    ],
  });
  const floater = (x: number, s0: number, ph: number, i: number, flip = false): Node => ({
    a: [{ k: 'drift', dx: 0, dy: x < 150 ? -380 : -680, p: 18, ph }],
    g: [{ tf: [{ t: [x, 620] }, { s: [flip ? -s0 : s0, s0] }], a: [{ k: 'sway', a: 5, p: 3.4, o: [0, 10], ph: rnd(i) }], g: [...fluff([[-10, 12, 8], [3, 14, 10], [15, 12, 7], [-18, 15, 5]], S.cloud, S.cloudShade, '#FFFFFF'), { tf: [{ t: [2, 1] }, { s: [0.75, 0.75] }], g: sheep(i * 0.3) }] }],
  });
  return {
    vb: [300, 560],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // HERO: big fluffy sheep floating up the card edges on their clouds
      floater(22, 1.05, 0, 1),
      floater(252, 1.6, 0.5, 2, true),
      // star clusters (big, medium, small together) with glowing white cores
      ...([[46, 120], [258, 260], [40, 420], [250, 470], [150, 30]] as [number, number][]).flatMap(([x, y], k) => [glowStar(x, y, 6, k * 3), glowStar(x + 12, y - 9, 3.6, k * 3 + 1), glowStar(x - 7, y + 10, 2.4, k * 3 + 2)]),
      // shooting star now and then
      { a: [{ k: 'drift', dx: -220, dy: 120, p: 7, ph: 0.2 }], g: [{ tf: [{ t: [320, 40] }], g: [{ d: 'M0 0L40 -18', stroke: '#FFFFFF', sw: 1.6, op: 0.6 }, { d: star(0, 0, 4, 1.8), fill: '#FFFFFF', glow: 4 }] }] },
    ],
  };
}

// ================================================================== PROFILE COVER (320 x 120)
export function sheepCover(): Illo {
  return {
    vb: [320, 120],
    fit: 'slice',
    anchor: 'bottom',
    bg: lin(0, 0, 0, 120, [0, S.nightDeep], [0.6, S.night], [1, '#3A3F8F']),
    nodes: [
      ...Array.from({ length: 18 }, (_, i): Node => ({ c: [rnd(i * 3.3) * 320, rnd(i * 7.7) * 70, 0.6 + rnd(i) * 0.9], fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 2, ph: rnd(i + 3), min: 0.15 }] })),
      moon(258, 34, 24, -20),
      // rolling hills
      { d: 'M-4 92C40 72 100 74 150 86C200 98 250 80 324 84V124H-4Z', fill: lin(0, 74, 0, 124, [0, '#3A4AA0'], [1, '#1E2766']), stroke: INK, sw: 1.4, clip: 'M-4 92C40 72 100 74 150 86C200 98 250 80 324 84V124H-4Z', g: [{ d: 'M-4 92C40 72 100 74 150 86C200 98 250 80 324 84', stroke: '#8FA2F0', sw: 2.4, op: 0.8, tf: [{ t: [0, 1.4] }] }] },
      { d: 'M-4 104C60 92 120 96 180 104C230 110 280 100 324 102V124H-4Z', fill: lin(0, 92, 0, 124, [0, '#4A5CB8'], [1, '#2A3478']), stroke: INK, sw: 1.2, clip: 'M-4 104C60 92 120 96 180 104C230 110 280 100 324 102V124H-4Z', g: [{ d: 'M-4 104C60 92 120 96 180 104C230 110 280 100 324 102', stroke: '#A4B4FF', sw: 2, op: 0.7, tf: [{ t: [0, 1.2] }] }, { e: [200, 118, 70, 8], fill: '#1E2766', op: 0.5 }] },
      // fence along the hill with sheep queued up to jump it
      ...[100, 122, 144].map((x): Node => ({ r: [x, 80, 4, 22, 1.2], fill: S.fence, stroke: INK, sw: 1.1 })),
      { r: [96, 86, 54, 4, 1.2], fill: S.fence, stroke: INK, sw: 1.1 },
      { tf: [{ t: [124, 52] }, { r: -16 }, { s: [1.25, 1.25] }], a: [{ k: 'bob', a: 3, p: 1.4 }], g: sheep(0.1, false, true, true) },
      { tf: [{ t: [70, 92] }, { s: [0.5, 0.5] }], a: [{ k: 'bob', a: 1, p: 1.4, ph: 0.5 }], g: sheep(0.3, false, true) },
      { tf: [{ t: [40, 96] }, { s: [0.45, 0.45] }], a: [{ k: 'bob', a: 1, p: 1.4, ph: 0.2 }], g: sheep(0.4, false, true) },
      { tf: [{ t: [210, 98] }, { s: [0.55, 0.55] }], g: sheep(0.7) },
      zzz(218, 76, 0.7, 2),
      { a: [{ k: 'hover', a: 6, p: 8 }], g: fluff([[40, 30, 8], [52, 27, 10], [64, 31, 7]], S.cloud, S.cloudShade, '#FFFFFF') },
      { a: [{ k: 'hover', a: 5, p: 9, ph: 0.5 }], g: fluff([[168, 44, 6], [178, 41, 8], [188, 45, 6]], S.cloud, S.cloudShade, '#FFFFFF') },
    ],
  };
}

export { mirror };
