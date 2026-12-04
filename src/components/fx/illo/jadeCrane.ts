// Jade Crane bundle: a red-crowned crane, lotus, bamboo and gold filigree on jade.
import { arc, emitter, Illo, leaf, lin, mirror, Node, rad, rnd, sparkle } from './kit';

const INK = '#24163A';
const J = {
  jade: '#3DBB8E', jadeLight: '#A6F0CB', jadeDeep: '#1F8463', jadeDark: '#0E4C3B', jadeNight: '#0A2E28',
  gold: '#EFC66B', goldLight: '#FFF1BE', goldDeep: '#B3873A',
  white: '#FFFFFF', whiteShade: '#D7E4EC', whiteDeep: '#AFC3D1',
  black: '#2A2140', crown: '#EE3B4E', beak: '#E9D7A6',
  pink: '#FFB7D2', pinkMid: '#FF7FAE', pinkDeep: '#D7457C',
  pad: '#4FB477', padDeep: '#2C7D52', padLight: '#9BE3A8',
  bamboo: '#86C95A', bambooLight: '#C8F09A', bambooDeep: '#4E8F3A',
  water: '#123B3A', waterLight: '#2E6B63',
};

const cel = (d: string, fill: Node['fill'], sw: number, g: Node[]): Node => ({ d, fill, stroke: INK, sw, clip: d, g });
const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r), fill: col, glow: r * 0.9,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.08 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});

// ------------------------------------------------------------------ crane in flight (faces right, ~70 wide, 0,0 = body)
export function crane(seed = 0, flap = true): Node[] {
  const wingBack = 'M0 -2C-3 -12 -12 -22 -24 -27C-21 -20 -18 -15 -14 -11C-17 -10 -19 -8 -21 -5C-13 -5 -6 -4 0 -2Z';
  const wingFront = 'M3 -2C1 -15 -8 -27 -22 -33C-19 -25 -16 -19 -12 -14C-15 -13 -18 -11 -20 -8C-11 -7 -3 -5 3 -2Z';
  const tips = (dx: number, dy: number) =>
    `M${-22 + dx} ${-33 + dy}C${-26 + dx} ${-31 + dy} ${-29 + dx} ${-27 + dy} ${-29 + dx} ${-23 + dy}C${-26 + dx} ${-24 + dy} ${-23 + dx} ${-25 + dy} ${-21 + dx} ${-26 + dy}C${-24 + dx} ${-22 + dy} ${-25 + dx} ${-18 + dy} ${-24 + dx} ${-15 + dy}C${-21 + dx} ${-17 + dy} ${-17 + dx} ${-20 + dy} ${-15 + dx} ${-22 + dy}Z`;
  const wing = (d: string, tipD: string, fill: string, shade: string, o: [number, number], ph: number): Node => ({
    a: flap ? [{ k: 'sway', a: 10, p: 1.9, o, ph: seed + ph }] : undefined,
    g: [
      cel(d, fill, 1.5, [{ d: 'M-6 -4C-10 -10 -16 -16 -24 -20L-24 -2Z', fill: shade }, { d: 'M-4 -8C-8 -14 -14 -20 -20 -24', stroke: J.whiteDeep, sw: 0.9 }]),
      { d: tipD, fill: J.black, stroke: INK, sw: 1.2 },
    ],
  });
  return [
    wing(wingBack, tips(4, 7), J.whiteShade, J.whiteDeep, [0, -2], 0.15),
    // trailing legs
    { d: 'M-6 2L-26 6M-5 3L-24 9', stroke: INK, sw: 2.2 },
    { d: 'M-6 2L-26 6M-5 3L-24 9', stroke: '#3A3050', sw: 1.1 },
    // black tail plume
    { d: 'M-8 -1C-14 -3 -18 -1 -20 2C-15 2 -11 3 -8 2Z', fill: J.black, stroke: INK, sw: 1.2 },
    // body
    cel('M-9 0C-6 -5 6 -6 12 -2C8 3 -4 4 -9 0Z', J.white, 1.6, [{ d: 'M-9 0C-4 2 6 1 12 -2L12 2C6 4 -4 4 -9 0Z', fill: J.whiteShade }]),
    // long neck (outlined stroke), black throat band, head with red crown, beak
    { d: 'M10 -2C16 -4 19 -9 24 -10C27 -10.5 29 -9.5 30 -8', stroke: INK, sw: 4.6 },
    { d: 'M10 -2C16 -4 19 -9 24 -10C27 -10.5 29 -9.5 30 -8', stroke: J.white, sw: 2.6 },
    { d: 'M19 -7.5C21 -9.4 23 -10.2 25 -10.4', stroke: J.black, sw: 2.6 },
    { c: [30.5, -8.6, 3], fill: J.white, stroke: INK, sw: 1.3 },
    { d: 'M28.6 -11C29.6 -12.6 32 -12.6 32.8 -10.8C31.4 -10.2 30 -10.2 28.6 -11Z', fill: J.crown, stroke: INK, sw: 0.9 },
    { d: 'M33 -8.6L40 -7.4L33.2 -6.8Z', fill: J.beak, stroke: INK, sw: 1 },
    { c: [31.4, -9.2, 0.75], fill: INK },
    wing(wingFront, tips(0, 0), J.white, J.whiteShade, [3, -2], 0),
  ];
}

// ------------------------------------------------------------------ crane perched (faces right, feet at 0,0, ~52 tall)
export function perchCrane(seed = 0): Node[] {
  const wing = 'M2 -28C-2 -36 -8 -46 -18 -52C-16 -44 -15 -39 -12 -34C-16 -36 -20 -37 -24 -36C-18 -30 -10 -26 -2 -24Z';
  const tips = 'M-18 -52C-23 -50 -26 -46 -26 -42C-23 -43 -21 -44 -19 -45C-22 -41 -24 -38 -24 -36C-20 -37 -16 -39 -14 -41Z';
  return [
    // legs and gripping toes
    { d: 'M-2 -17L-3 0M3 -17L4 0', stroke: INK, sw: 2.8 },
    { d: 'M-2 -17L-3 0M3 -17L4 0', stroke: '#3A3050', sw: 1.4 },
    { d: 'M-7 0.5H1M0 0.5H9', stroke: INK, sw: 2.2 },
    // far wing, raised
    { a: [{ k: 'sway', a: 6, p: 2.6, o: [0, -27], ph: seed + 0.2 }], g: [{ tf: [{ t: [3, 1] }], g: [cel(wing, J.whiteShade, 1.6, [{ d: 'M-12 -34C-16 -36 -20 -37 -24 -36L-24 -30Z', fill: J.whiteDeep }]), { d: tips, fill: J.black, stroke: INK, sw: 1.2, tf: [{ t: [0, 0] }] }] }] },
    // black tail plumes
    { d: 'M-10 -22C-17 -22 -21 -18 -22 -13C-17 -15 -13 -17 -9 -18Z', fill: J.black, stroke: INK, sw: 1.4 },
    // body
    cel('M-11 -21C-11 -29 -1 -32 7 -29C12 -26 11 -18 4 -16C-3 -14 -11 -15 -11 -21Z', J.white, 1.9, [
      { d: 'M-11 -21C-8 -16 0 -15 6 -17C10 -18 11 -21 11 -24L11 -14H-12Z', fill: J.whiteShade },
      { e: [-3, -28, 4, 1.6], fill: '#FFFFFF' },
    ]),
    // S-curved neck (outlined), black throat, head with red crown, beak
    { d: 'M6 -28C10 -32 7 -38 10 -43C11 -45 13 -46 15 -46', stroke: INK, sw: 5 },
    { d: 'M6 -28C10 -32 7 -38 10 -43C11 -45 13 -46 15 -46', stroke: J.white, sw: 2.8 },
    { d: 'M8 -35C7.6 -38.5 8.6 -41.5 10.4 -43.4', stroke: J.black, sw: 2.8 },
    { c: [15.5, -46.5, 3.4], fill: J.white, stroke: INK, sw: 1.5 },
    { d: 'M13.4 -49.4C14.4 -51.2 17.2 -51.2 18 -49.2C16.4 -48.6 14.8 -48.6 13.4 -49.4Z', fill: J.crown, stroke: INK, sw: 1 },
    { d: 'M18.4 -46.8L26 -45.6L18.6 -44.6Z', fill: J.beak, stroke: INK, sw: 1.1 },
    { c: [16.4, -47.2, 0.8], fill: INK },
    // near wing, raised higher, flapping gently
    { a: [{ k: 'sway', a: 8, p: 2.6, o: [2, -27], ph: seed }], g: [cel(wing, J.white, 1.8, [{ d: 'M-12 -34C-16 -36 -20 -37 -24 -36L-24 -30Z', fill: J.whiteShade }, { d: 'M-2 -32C-6 -38 -10 -44 -15 -48', stroke: J.whiteDeep, sw: 1 }]), { d: tips, fill: J.black, stroke: INK, sw: 1.3 }] },
  ];
}

// ------------------------------------------------------------------ lotus, pads, bamboo, filigree
export function lotus(x: number, y: number, s: number, i: number, bud = false): Node {
  const petals: Node[] = bud
    ? [cel('M0 0C-6 -4 -5 -14 0 -19C5 -14 6 -4 0 0Z', J.pink, 1.3, [{ d: 'M0 -19C5 -14 6 -4 0 0Z', fill: J.pinkMid }, { d: 'M-2 -6C-3 -10 -2 -14 0 -16', stroke: '#FFFFFF', sw: 1, op: 0.8 }])]
    : [
        ...[-62, 62].map((a): Node => cel(leaf(0, 0, 15, 5.2, -90 + a), J.pinkMid, 1.3, [{ d: leaf(0, 0, 15, 2.2, -90 + a + (a > 0 ? 8 : -8)), fill: J.pinkDeep }])),
        ...[-32, 32].map((a): Node => cel(leaf(0, 0, 18, 5.6, -90 + a), J.pink, 1.3, [{ d: leaf(0, 0, 18, 2.4, -90 + a + (a > 0 ? 8 : -8)), fill: J.pinkMid }])),
        cel(leaf(0, 0, 20, 6, -90), J.pink, 1.4, [{ d: leaf(0, 0, 20, 2.6, -84), fill: J.pinkMid }, { d: 'M-1.5 -5C-2 -10 -1.5 -14 -0.5 -17', stroke: '#FFFFFF', sw: 1, op: 0.85 }]),
        { e: [0, -2, 4, 2], fill: J.gold, stroke: INK, sw: 1 },
        ...[-2.4, 0, 2.4].map((dx): Node => ({ c: [dx, -2.6, 0.55], fill: J.goldDeep })),
      ];
  return { tf: [{ t: [x, y] }, { s: [s, s] }], a: [{ k: 'sway', a: 3, p: 3.4 + rnd(i), o: [0, 0], ph: rnd(i + 1) }], g: petals };
}

export function pad(cx: number, cy: number, rx: number, ry: number, i: number, dew = false): Node {
  const d = `M${cx} ${cy}L${cx + rx * 0.92} ${cy - ry * 0.4}A${rx} ${ry} 0 1 1 ${cx + rx * 0.6} ${cy - ry * 0.8}Z`;
  return {
    a: [{ k: 'bob', a: 0.6, p: 3 + rnd(i), ph: rnd(i) }],
    g: [
      cel(d, J.pad, 1.4, [{ e: [cx + rx * 0.2, cy + ry * 0.4, rx, ry * 0.7], fill: J.padDeep }, { e: [cx - rx * 0.4, cy - ry * 0.3, rx * 0.35, ry * 0.25], fill: J.padLight, op: 0.8 }]),
      { d: `M${cx} ${cy}L${cx - rx * 0.7} ${cy - ry * 0.3}M${cx} ${cy}L${cx - rx * 0.2} ${cy + ry * 0.8}M${cx} ${cy}L${cx + rx * 0.5} ${cy + ry * 0.6}`, stroke: J.padDeep, sw: 0.8 },
      ...(dew ? [{ c: [cx - rx * 0.3, cy + ry * 0.1, 1.6], fill: '#E9FFFB', stroke: INK, sw: 0.7 } as Node, { c: [cx - rx * 0.36, cy, 0.5], fill: '#FFFFFF' } as Node] : []),
    ],
  };
}

/** A vertical bamboo stalk from y0 to y1 at x, with nodes every `seg`. */
export function bamboo(x: number, y0: number, y1: number, w: number, seg: number, leaves: [number, number, number][] = []): Node[] {
  const out: Node[] = [cel(`M${x - w / 2} ${y0}H${x + w / 2}V${y1}H${x - w / 2}Z`, J.bamboo, 1.5, [
    { d: `M${x + w * 0.15} ${y0}H${x + w / 2}V${y1}H${x + w * 0.15}Z`, fill: J.bambooDeep },
    { d: `M${x - w * 0.3} ${y0}V${y1}`, stroke: J.bambooLight, sw: w * 0.16, op: 0.9 },
  ])];
  for (let y = y0 + seg * 0.6; y < y1; y += seg) out.push({ d: `M${x - w / 2 - 0.8} ${y}H${x + w / 2 + 0.8}`, stroke: INK, sw: 1.6 }, { d: `M${x - w / 2} ${y + 1.4}H${x + w / 2}`, stroke: J.bambooLight, sw: 0.9 });
  leaves.forEach(([ly, deg, len], i) => out.push({
    a: [{ k: 'sway', a: 5, p: 3 + rnd(i + ly), o: [x, ly], ph: rnd(ly) }],
    g: [cel(leaf(x, ly, len, len * 0.18, deg), J.bamboo, 1.2, [{ d: leaf(x, ly, len, len * 0.07, deg + 4), fill: J.bambooDeep }])],
  }));
  return out;
}

/** A gold filigree scroll: a spiral curl with a leaf tail. */
export function scroll(x: number, y: number, s: number, flip = 1, rot = 0): Node {
  const d = 'M0 0C6 -2 10 -8 8 -13C6 -17 0 -17 -1 -13C-2 -10 1 -8 3 -9.5M0 0C-8 2 -16 0 -22 -5C-16 -2 -10 -1 -4 -2';
  return {
    tf: [{ t: [x, y] }, { r: rot }, { s: [s * flip, s] }],
    g: [
      { d, stroke: INK, sw: 3, fill: 'none' },
      { d, stroke: J.gold, sw: 1.7, fill: 'none' },
      { d: 'M0 0C6 -2 10 -8 8 -13', stroke: J.goldLight, sw: 0.8, fill: 'none' },
      { c: [3, -9.5, 1.6], fill: J.gold, stroke: INK, sw: 0.9 },
    ],
  };
}

function pearl(x: number, y: number, r: number, i: number): Node {
  return { g: [{ c: [x, y, r], fill: rad(x - r * 0.3, y - r * 0.3, r * 1.4, [0, '#FFFFFF'], [0.5, '#E9F6FF'], [1, '#A9C3DA']), stroke: INK, sw: 1, glow: r * 0.6 }, { c: [x - r * 0.35, y - r * 0.35, r * 0.25], fill: '#FFFFFF' }], a: [{ k: 'twinkle', p: 3, ph: rnd(i), min: 0.75 }] };
}

// ================================================================== AVATAR DECORATION
export function jadeDeco(): Illo {
  return {
    vb: [120, 120],
    nodes: [
      // jade ring with gold rims
      { c: [60, 60, 39.5], stroke: INK, sw: 8, fill: 'none' },
      { c: [60, 60, 39.5], stroke: lin(20, 20, 100, 100, [0, J.jadeLight], [0.45, J.jade], [1, J.jadeDeep]), sw: 6, fill: 'none' },
      { d: arc(60, 60, 40.5, 195, 265), stroke: '#FFFFFF', sw: 1.4, op: 0.7 },
      { c: [60, 60, 43.2], stroke: J.gold, sw: 1.4, fill: 'none' },
      { c: [60, 60, 35.8], stroke: J.gold, sw: 1.2, fill: 'none' },
      // gold filigree crest on the upper left with a pearl
      scroll(30, 26, 0.9, -1, -40),
      scroll(22, 34, 0.7, 1, 220),
      pearl(26, 26, 4, 1),
      // lotus and pads hugging the lower left
      pad(28, 96, 13, 6, 1, true),
      pad(46, 104, 9, 4.4, 2),
      lotus(24, 92, 0.85, 3),
      lotus(40, 98, 0.65, 4, true),
      // HERO: crane flying past the top right, wings breaking out of the ring
      { tf: [{ t: [88, 30] }, { r: 34 }, { s: [0.62, 0.62] }], g: perchCrane(0) },
      tw(108, 64, 2.6, J.goldLight, 1),
      tw(70, 112, 2.2, J.goldLight, 2),
      tw(12, 58, 2.2, '#FFFFFF', 3),
    ],
  };
}

// ================================================================== NAMEPLATE (360 x 64)
export function jadePlate(): Illo {
  return {
    vb: [360, 64],
    fit: 'slice',
    bg: lin(0, 0, 360, 0, [0, J.jadeNight], [0.55, '#0F3D33'], [1, J.jadeDeep]),
    nodes: [
      // gilded edge lines along the right half (Pinterest gilded plates)
      { d: 'M206 4H352Q356 4 356 8V56Q356 60 352 60H206', stroke: J.gold, sw: 1.4, fill: 'none', op: 0.95 },
      scroll(206, 6, 0.55, 1, 180),
      { c: [206, 4, 1.8], fill: J.gold, stroke: INK, sw: 0.7 },
      scroll(352, 32, 0.7, -1, 90),
      // misty mountain silhouette
      { d: 'M210 64L238 34L256 48L284 22L318 52L340 38L362 52V64Z', fill: '#1A5C4A', op: 0.7 },
      // water with ripples
      { d: 'M200 52H362V64H200Z', fill: J.water },
      { d: 'M230 56H262M290 58H330', stroke: J.waterLight, sw: 1, op: 0.8 },
      // bamboo at the far right
      ...bamboo(346, -4, 64, 6, 18, [[12, 200, 16], [30, 215, 14]]),
      pad(258, 54, 11, 4.4, 5, true),
      lotus(250, 52, 0.75, 6),
      lotus(272, 54, 0.5, 7, true),
      // HERO: crane gliding across
      { tf: [{ t: [306, 58] }, { s: [0.98, 0.98] }], g: perchCrane(0.3) },
      // drifting petals
      ...emitter({
        n: 5, box: [230, -6, 120, 10], dx: -90, dy: 70, p: 6, seed: 3, scale: [0.6, 0.9],
        sprite: () => [{ d: leaf(0, 0, 6, 2.4, -30), fill: J.pink, stroke: INK, sw: 0.7 }],
        extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [3, 0] }],
      }),
      tw(226, 14, 2.4, J.goldLight, 4),
    ],
  };
}

// ================================================================== WHOLE-CARD FRAME
export function jadeFrameTop(): Illo {
  const crest = 'M100 70C110 56 130 50 160 50C190 50 210 56 220 70Z';
  return {
    vb: [320, 230],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // bamboo stalks down both card edges (continued by the side tiles)
      ...bamboo(17, 54, 230, 5, 21, [[66, 300, 13], [120, 240, 11]]),
      ...bamboo(9, 30, 230, 10, 27, [[40, 220, 22], [46, 245, 17], [52, 200, 13], [128, 300, 18], [134, 330, 13], [196, 285, 16], [200, 250, 11]]),
      ...bamboo(303, 60, 230, 5, 19, [[80, -120, 12]]),
      ...bamboo(311, 36, 230, 10, 27, [[46, -40, 22], [52, -65, 17], [58, -20, 13], [150, -120, 18], [156, -150, 13], [214, -100, 15]]),
      // jade pendant swinging from the top rail on a red cord
      { a: [{ k: 'sway', a: 6, p: 3, o: [262, 70] }], g: [
        { d: 'M262 70V92', stroke: INK, sw: 2.6 }, { d: 'M262 70V92', stroke: J.crown, sw: 1.4 },
        { d: 'M258 90L262 86L266 90', stroke: J.crown, sw: 1.6 },
        { c: [262, 100, 8.5], fill: lin(254, 92, 270, 108, [0, J.jadeLight], [0.5, J.jade], [1, J.jadeDeep]), stroke: INK, sw: 1.5 },
        { c: [262, 100, 3], fill: J.jadeNight, stroke: INK, sw: 1 },
        { d: arc(262, 100, 6.5, 200, 270), stroke: '#FFFFFF', sw: 1.1, op: 0.85 },
        { d: 'M259 108V122M262 108V124M265 108V122', stroke: J.crown, sw: 1.3 },
        { d: 'M258 109H266', stroke: J.gold, sw: 1.6 },
      ] },
      // gold rail along the card's top edge with scroll ends
      { d: 'M14 70H306', stroke: INK, sw: 5 },
      { d: 'M14 70H306', stroke: J.gold, sw: 3 },
      { d: 'M14 69H306', stroke: J.goldLight, sw: 0.8 },
      scroll(30, 66, 1.1, 1, 0),
      scroll(290, 66, 1.1, -1, 0),
      // jade crest in the middle with a gold rim and a jade disc
      cel(crest, lin(0, 50, 0, 70, [0, J.jade], [1, J.jadeDeep]), 1.8, [{ d: 'M108 66C118 56 136 53 160 53C184 53 202 56 212 66', stroke: J.jadeLight, sw: 1.2, fill: 'none' }]),
      { d: 'M100 70C110 56 130 50 160 50C190 50 210 56 220 70', stroke: J.gold, sw: 1.6, fill: 'none' },
      scroll(120, 62, 0.9, -1, -10),
      scroll(200, 62, 0.9, 1, 10),
      { c: [160, 61, 7.5], fill: J.jadeLight, stroke: INK, sw: 1.4 },
      { c: [160, 61, 3], fill: J.jadeDeep, stroke: INK, sw: 1 },
      { d: arc(160, 61, 5.6, 200, 280), stroke: '#FFFFFF', sw: 1, op: 0.8 },
      // lotus corners resting on the rail
      pad(46, 72, 14, 5, 1),
      lotus(44, 68, 1, 2),
      lotus(60, 70, 0.7, 3, true),
      pad(274, 72, 14, 5, 4, true),
      lotus(276, 68, 1, 5),
      // HERO: a big crane soaring over the crest
      { tf: [{ t: [160, 54] }, { s: [1.0, 1.0] }], g: perchCrane(0.1) },
      // a smaller companion further back
      { tf: [{ t: [236, 26] }, { r: -10 }, { s: [0.55, 0.55] }], a: [{ k: 'bob', a: 1.5, p: 3, ph: 0.5 }], g: crane(0.6) },
      tw(86, 34, 3, J.goldLight, 7),
      tw(258, 46, 2.6, J.goldLight, 8),
      tw(200, 10, 2.2, '#FFFFFF', 9),
    ],
  };
}

export function jadeFrameSide(): Illo {
  return {
    vb: [320, 80],
    fit: 'meet',
    anchor: 'top',
    nodes: [...bamboo(17, 0, 80, 5, 21, [[60, 320, 10]]), ...bamboo(9, 0, 80, 10, 27, [[34, 210, 18], [38, 236, 12]]), ...bamboo(303, 0, 80, 5, 19, [[12, -140, 10]]), ...bamboo(311, 0, 80, 10, 27, [[56, -30, 16], [60, -56, 11]])],
  };
}

export function jadeFrameBottom(): Illo {
  const koi: Node = {
    tf: [{ t: [232, 92] }],
    a: [{ k: 'bob', a: 5, p: 2.6 }],
    g: [
      cel('M-9 0C-6 -5 4 -6 8 -2C4 2 -6 3 -9 0Z', '#FFF6EC', 1.3, [{ d: 'M-2 -5C2 -5 5 -3 6 -1L-2 0Z', fill: '#FF7A3D' }, { d: 'M-7 -1C-5 1 -2 1 0 0', stroke: '#FF7A3D', sw: 1.6 }]),
      { d: 'M-9 0L-15 -5L-14 3Z', fill: '#FF7A3D', stroke: INK, sw: 1.1 },
      { c: [5, -2, 0.8], fill: INK },
      { d: 'M-1 2L1 6L3 2Z', fill: '#FF7A3D', stroke: INK, sw: 0.8 },
    ],
  };
  return {
    vb: [320, 160],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      ...bamboo(17, 0, 100, 5, 21, []),
      ...bamboo(9, 0, 104, 10, 27, [[30, 230, 18], [34, 200, 12]]),
      ...bamboo(303, 0, 100, 5, 19, []),
      ...bamboo(311, 0, 104, 10, 27, [[44, -50, 18], [48, -20, 12]]),
      // pond along the card's bottom edge
      cel('M0 90H320V112C260 116 60 116 0 112Z', lin(0, 90, 0, 114, [0, J.waterLight], [1, J.water]), 1.8, [
        { d: 'M30 98H70M110 102H170M210 97H250M270 104H300', stroke: J.jadeLight, sw: 1, op: 0.6 },
      ]),
      { d: 'M0 90H320', stroke: J.gold, sw: 2 },
      // ripple ring where the koi breaks the surface
      { tf: [{ t: [232, 98] }], a: [{ k: 'burst', p: 2.6, o: [0, 0] }], g: [{ e: [0, 0, 14, 4], stroke: J.jadeLight, sw: 1.2, fill: 'none' }] },
      koi,
      pad(40, 98, 16, 5, 1, true),
      pad(78, 102, 11, 4, 2),
      pad(280, 100, 15, 5, 3),
      lotus(36, 96, 1.1, 4),
      lotus(58, 98, 0.75, 5, true),
      lotus(286, 98, 0.95, 6),
      scroll(160, 96, 0.8, 1, 0),
      scroll(160, 96, 0.8, -1, 0),
      tw(120, 94, 2.4, J.goldLight, 7),
      tw(196, 100, 2, '#FFFFFF', 8),
    ],
  };
}

// ================================================================== FULL-CARD EFFECT (300 x 560)
export function jadeEffect(): Illo {
  return {
    vb: [300, 560],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // lotus petals drifting down
      ...emitter({
        n: 9, box: [40, 330, 240, 20], dx: 40, dy: 260, p: 8, seed: 8, scale: [1.2, 1.5],
        sprite: (i) => [{ d: leaf(0, 0, [7, 12, 17][i % 3], [2.8, 4.6, 6.4][i % 3], -40), fill: i % 2 ? J.pink : J.pinkMid, stroke: INK, sw: 0.9 }, { d: leaf(0, 0, [7, 12, 17][i % 3] * 0.8, 1.2, -36), fill: '#FFFFFF', op: 0.6 }],
        extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2.5, o: [4, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 8, p: 2.4 + rnd(i), ph: rnd(i) }],
      }),
      // jade light motes rising
      ...emitter({
        n: 14, box: [0, 540, 300, 30], dx: 0, dy: -380, p: 7, seed: 15, scale: [0.6, 1.3],
        sprite: (i) => [{ c: [0, 0, 1.8], fill: i % 2 ? J.jadeLight : J.goldLight, glow: 3.5 }],
        extra: (i) => [{ k: 'hover', a: 6, p: 2 + rnd(i), ph: rnd(i) }],
      }),
      ...[[40, 120], [260, 200], [30, 360], [270, 470]].map(([x, y], i) => tw(x, y, 3, J.goldLight, 20 + i)),
      // HERO: a crane gliding across the bottom margin, then a second one higher up later in the loop
      // cranes keep to the cover band and the empty lower third, never over the name or bio
      { a: [{ k: 'hover', a: 70, p: 14 }, { k: 'bob', a: 6, p: 5 }], g: [{ tf: [{ t: [150, 446] }, { s: [1.6, 1.6] }], g: crane(0.2) }] },
      { a: [{ k: 'hover', a: 40, p: 17, ph: 0.5 }, { k: 'bob', a: 5, p: 4.4 }], g: [{ tf: [{ t: [120, 64] }, { s: [-0.9, 0.9] }], g: crane(0.5) }] },
      ...emitter({
        n: 10, box: [-14, -20, 24, 30], dx: 6, dy: 600, p: 9, seed: 18, scale: [0.9, 1.4],
        sprite: (i) => [{ d: leaf(0, 0, [8, 13, 18][i % 3], [3, 5, 6.6][i % 3], -40), fill: i % 2 ? J.pink : J.pinkMid, stroke: INK, sw: 0.9 }],
        extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [4, 0] }],
      }),
      ...emitter({
        n: 10, box: [282, -20, 24, 30], dx: -6, dy: 600, p: 10, seed: 28, scale: [0.9, 1.4],
        sprite: (i) => [{ d: leaf(0, 0, [8, 13, 18][i % 3], [3, 5, 6.6][i % 3], -40), fill: i % 2 ? J.pink : J.pinkMid, stroke: INK, sw: 0.9 }],
        extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [4, 0], dir: -1 }],
      }),
    ],
  };
}

// ================================================================== PROFILE COVER (320 x 120)
export function jadeCover(): Illo {
  const cloud = (x: number, y: number, s: number): Node => ({
    tf: [{ t: [x, y] }, { s: [s, s] }],
    a: [{ k: 'hover', a: 4, p: 7 }],
    g: [
      { d: 'M-20 0C-20 -6 -12 -8 -8 -4C-6 -10 4 -10 6 -4C10 -8 18 -6 18 0Z', fill: J.goldLight, stroke: INK, sw: 1.3 },
      { d: 'M-6 -4C-6 -7 -2 -7 -2 -4M8 -2C8 -5 12 -5 12 -2', stroke: J.goldDeep, sw: 1, fill: 'none' },
    ],
  });
  return {
    vb: [320, 120],
    fit: 'slice',
    anchor: 'bottom',
    bg: lin(0, 0, 0, 120, [0, '#0E3B33'], [0.55, '#1F6B57'], [1, '#3FA884']),
    nodes: [
      { c: [236, 44, 44], fill: rad(236, 44, 44, [0, '#FFF3D670'], [1, '#FFF3D600']) },
      { c: [236, 44, 24], fill: rad(228, 36, 28, [0, '#FFFBEA'], [1, '#F6E2A8']), stroke: INK, sw: 1.4 },
      // layered misty mountains
      { d: 'M-4 82C10 70 22 50 34 46C44 50 50 62 60 64C72 50 84 32 94 30C106 38 118 64 132 70C146 62 154 52 164 54C178 62 190 76 202 78C214 70 228 52 240 50C254 54 266 70 280 74C294 66 310 56 324 56V124H-4Z', fill: lin(0, 30, 0, 100, [0, '#8FD9BB'], [1, '#2F8E6E00']) },
      { d: 'M-4 70H324V86H-4Z', fill: lin(0, 70, 0, 86, [0, '#E6FFF400'], [0.5, '#E6FFF455'], [1, '#E6FFF400']), a: [{ k: 'hover', a: 8, p: 9 }] },
      { d: 'M-4 96C14 86 28 74 40 72C56 76 66 88 80 90C94 82 108 68 120 66C138 72 154 90 170 94C186 88 204 76 220 74C238 80 254 94 270 96C290 88 306 80 324 78V124H-4Z', fill: lin(0, 66, 0, 118, [0, '#4FB590'], [1, '#1F6B5600']) },
      { d: 'M-4 90H324V104H-4Z', fill: lin(0, 90, 0, 104, [0, '#E6FFF400'], [0.5, '#E6FFF440'], [1, '#E6FFF400']), a: [{ k: 'hover', a: 10, p: 11, ph: 0.5 }] },
      { d: 'M-4 108C20 102 40 96 60 96C86 98 108 108 130 108C156 106 178 98 200 98C222 100 242 108 260 108C282 106 304 100 324 100V124H-4Z', fill: '#155E4A', stroke: INK, sw: 1.1 },
      { d: 'M-4 112H324', stroke: '#BFF5DD', sw: 0.8, op: 0.3 },
      cloud(70, 38, 1.1),
      cloud(178, 60, 0.9),
      // pair of cranes crossing the sun
      { tf: [{ t: [222, 46] }, { r: -6 }, { s: [0.8, 0.8] }], a: [{ k: 'bob', a: 2, p: 3.2 }], g: crane(0.2) },
      { tf: [{ t: [268, 28] }, { r: -10 }, { s: [0.55, 0.55] }], a: [{ k: 'bob', a: 1.6, p: 3, ph: 0.4 }], g: crane(0.7) },
      ...bamboo(14, 0, 124, 8, 24, [[30, 20, 18], [56, 40, 15]]),
      ...bamboo(30, 20, 124, 6, 22, [[48, -20, 14]]),
      lotus(300, 112, 1, 1),
      pad(290, 116, 14, 5, 2),
    ],
  };
}

export { mirror };
