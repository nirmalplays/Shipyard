// Illustrated avatar decorations. View box 120 x 120; the avatar is the circle at (60, 60) with radius 35.
// Pieces sit on, around and over the avatar edge, like stickers. "$1".."$3" take the item's colours.
import { arc, blossom, emitter, Illo, leaf, lin, mirror, Node, pixels, rad, rnd, sparkle, star } from './kit';

const V: [number, number] = [120, 120];
const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.6,
  a: [{ k: 'twinkle', p: 2.2, ph, min: 0 }, { k: 'pulse', a: 0.25, p: 2.2, o: [x, y], ph }],
});
const GOLD = lin(0, -20, 0, 16, [0, '#FFF6C2'], [0.4, '#FFCC3D'], [1, '#B86E00']);
const gem = (x: number, y: number, r: number, light: string, mid: string, dark: string): Node[] => [
  { c: [x, y, r], fill: rad(x - r * 0.3, y - r * 0.3, r * 1.3, [0, light], [0.5, mid], [1, dark]), stroke: '#6B3E00', sw: 0.5 },
  { c: [x - r * 0.3, y - r * 0.35, r * 0.3], fill: '#FFFFFF' },
];

// ---------------------------------------------------------------- crown
const crown: Illo = {
  vb: V,
  nodes: [
    {
      tf: [{ t: [70, 21] }, { r: 12 }],
      a: [{ k: 'bob', a: 1.2, p: 3.2 }],
      g: [
        { e: [0, 16, 23, 3], fill: '#00000040' },
        { d: 'M-22 9L-26 -13L-12 -1L0 -21L12 -1L26 -13L22 9Z', fill: GOLD, stroke: '#7A4A00', sw: 1 },
        { d: 'M-17 6L-19 -4L-10 3L0 -11L10 3L19 -4L17 6Z', fill: '#FFFFFF1F' },
        { d: 'M-22.5 -8L-20 6', stroke: '#FFFFFFB0', sw: 1.4 },
        { d: 'M-1 -16L-1 -6', stroke: '#FFFFFF90', sw: 1.2 },
        { r: [-24, 6, 48, 10, 3], fill: lin(0, 6, 0, 16, [0, '#FFE27A'], [1, '#A85F00']), stroke: '#7A4A00', sw: 1 },
        { d: 'M-21 8.5H21', stroke: '#FFFFFF70', sw: 1 },
        ...gem(0, 11, 3.8, '#FFC2CF', '#FF2D55', '#7A0018'),
        ...gem(-13, 11, 2.7, '#C2E4FF', '#2D8CFF', '#0A2E7A'),
        ...gem(13, 11, 2.7, '#C9FFD9', '#1FCB6B', '#06552A'),
        { d: 'M0 -9L3 -4.5L0 0L-3 -4.5Z', fill: lin(0, -9, 0, 0, [0, '#E6FCFF'], [1, '#38BDF8']), stroke: '#0E5A86', sw: 0.5 },
        ...[-26, 0, 26].map((x): Node => ({ c: [x, x === 0 ? -21 : -13, x === 0 ? 3.4 : 2.9], fill: rad(x - 1, (x === 0 ? -21 : -13) - 1, 4, [0, '#FFFFFF'], [0.5, '#FFE07A'], [1, '#C98A00']), stroke: '#7A4A00', sw: 0.6 })),
      ],
    },
    glint(38, 14, 5, 0),
    glint(104, 34, 4, 0.35),
    glint(96, 6, 3, 0.6),
    glint(24, 34, 3, 0.8, '#FFE58A'),
  ],
};

// ---------------------------------------------------------------- cat ears
const ear = (ph: number): Node => ({
  a: [{ k: 'sway', a: 5, p: 3.1, o: [42, 36], ph }],
  g: [
    { d: 'M29 45C25 31 23 16 27 5C38 9 48 17 55 28C46 30 36 36 29 45Z', fill: lin(27, 5, 44, 42, [0, '$1'], [1, '$3']), stroke: '#00000066', sw: 0.8 },
    { d: 'M33 39C31 29 30 19 31.5 12C39 16 45 21 49 28C42 30 37 34 33 39Z', fill: lin(31, 12, 44, 38, [0, '$2'], [1, '#FFFFFF']) },
    { d: 'M35 31L32.5 24M39 29.5L37.5 22M42.5 29L42 23', stroke: '#FFFFFFB0', sw: 0.8 },
    { d: 'M28.5 8C27 16 27.5 26 30 36', stroke: '#FFFFFF55', sw: 1.2 },
  ],
});
const whiskers: Node = {
  a: [{ k: 'sway', a: 2, p: 2.6, o: [24, 72] }],
  g: [{ d: 'M24 67Q13 63 3 64M24 72Q13 71 2 74M24 77Q14 80 6 85', stroke: '#FFFFFFD9', sw: 1.1 }],
};
const cat: Illo = {
  vb: V,
  nodes: [
    ear(0),
    mirror(60, [ear(0.45)]),
    whiskers,
    mirror(60, [whiskers]),
    { d: arc(60, 60, 36.5, 52, 128), stroke: '$2', sw: 4 },
    {
      a: [{ k: 'sway', a: 10, p: 1.8, o: [60, 96] }],
      g: [
        { c: [60, 101, 5.2], fill: rad(58, 99, 6.5, [0, '#FFF6C2'], [0.6, '#FFC83D'], [1, '#A86A00']), stroke: '#7A4A00', sw: 0.6 },
        { d: 'M55.5 101H64.5', stroke: '#7A4A00', sw: 0.7 },
        { c: [60, 103.5, 1.1], fill: '#5A3400' },
        { c: [58.2, 99, 1], fill: '#FFFFFF' },
      ],
    },
  ],
};

// ---------------------------------------------------------------- angel
const wing = (ph: number): Node => ({
  a: [{ k: 'sway', a: 8, p: 1.9, o: [31, 62], ph }],
  g: [
    {
      d: 'M31 54C21 40 7 35 2 41C-1 47 3 51 8 54C1 56 -1 62 3 66C7 70 11 68 14 68C9 72 11 78 17 80C22 81 26 76 31 72Z',
      fill: lin(2, 40, 30, 80, [0, '#FFFFFF'], [1, '#C7DEFF']),
      stroke: '#8FB4E8',
      sw: 0.8,
      glow: 3,
    },
    { d: 'M27 56C19 50 11 46 5 46M27 62C19 60 11 58 6 60M28 68C23 68 18 70 15 72', stroke: '#9DBDE8', sw: 0.8 },
  ],
});
const angel: Illo = {
  vb: V,
  nodes: [
    wing(0),
    mirror(60, [wing(0)]),
    {
      a: [{ k: 'bob', a: 2, p: 3.4 }],
      g: [
        { e: [60, 13, 22, 6], stroke: lin(38, 0, 82, 0, [0, '#FFD54A'], [0.5, '#FFF7C2'], [1, '#FFB300']), sw: 3.4, glow: 5 },
        { e: [60, 12.2, 20, 4.6], stroke: '#FFFFFFAA', sw: 0.9 },
      ],
    },
    ...emitter({ n: 7, box: [26, 18, 68, 4], dx: 0, dy: 96, p: 4.5, seed: 3, sprite: () => [{ c: [0, 0, 0.9], fill: '#FFF7C2', glow: 1.5 }], extra: (i) => [{ k: 'hover', a: 3, p: 2.4, ph: rnd(i) }] }),
  ],
};

// ---------------------------------------------------------------- devil
const horn: Node = {
  g: [
    { d: 'M40 33C33 27 29 16 33 3C36 12 43 18 53 24C49 28 44 31 40 33Z', fill: lin(33, 3, 47, 31, [0, '#FF7A7A'], [0.55, '#D7263D'], [1, '#6A000E']), stroke: '#4A0008', sw: 0.9 },
    { d: 'M34.5 9C35 16 38.5 21 44 25', stroke: '#FFFFFF90', sw: 1 },
    { d: 'M37 21Q40 19 42 22M40 26Q43 24 45 27', stroke: '#4A000866', sw: 0.7 },
  ],
};
const devil: Illo = {
  vb: V,
  nodes: [
    horn,
    mirror(60, [horn]),
    {
      a: [{ k: 'sway', a: 9, p: 2.4, o: [90, 87] }],
      g: [
        { d: 'M89 87C101 97 109 93 107 83C105 75 112 70 116 75', stroke: '#4A0008', sw: 4.2 },
        { d: 'M89 87C101 97 109 93 107 83C105 75 112 70 116 75', stroke: lin(90, 90, 116, 75, [0, '#B0122B'], [1, '#FF4D5E']), sw: 2.6 },
        { d: 'M115 67C118 71 123 75 119 79L116 77L113 80C108 76 112 71 115 67Z', fill: lin(115, 67, 115, 80, [0, '#FF6B6B'], [1, '#8A0016']), stroke: '#4A0008', sw: 0.7 },
      ],
    },
    ...emitter({
      n: 8,
      box: [22, 20, 76, 10],
      dx: 0,
      dy: -26,
      p: 2.6,
      seed: 5,
      sprite: (i) => [{ c: [0, 0, 0.8 + rnd(i) * 0.8], fill: i % 2 ? '#FFB020' : '#FF4D2E', glow: 2 }],
      extra: (i) => [{ k: 'hover', a: 2, p: 1.3, ph: rnd(i + 2) }],
    }),
  ],
};

// ---------------------------------------------------------------- sakura branch
const PETAL = rad(0, 0, 9, [0, '#FFF4F8'], [0.55, '#FFBCD6'], [1, '#FF7FAE']);
const flower = (x: number, y: number, r: number, rot: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.05, p: 3, o: [x, y], ph }],
  g: [
    { d: blossom(x, y, r, rot), fill: rad(x, y, r, [0, '#FFF4F8'], [0.55, '#FFBCD6'], [1, '#FF7FAE']), stroke: '#E0578C', sw: 0.35 },
    { c: [x, y, r * 0.24], fill: '#FF4F8B' },
    ...Array.from({ length: 5 }, (_, k): Node => {
      const a = ((rot + k * 72 - 54) * Math.PI) / 180;
      return { c: [x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38, r * 0.07], fill: '#FFE066' };
    }),
  ],
});
const sakura: Illo = {
  vb: V,
  nodes: [
    { d: 'M2 108C18 104 28 94 31 84C24 79 18 69 18 57C16 49 18 41 24 35M31 84C42 93 56 101 76 106', stroke: lin(0, 40, 80, 106, [0, '#7A4A36'], [1, '#3E2419']), sw: 3 },
    { d: 'M24 80C18 82 12 84 5 82M18 60C12 56 8 50 7 44M52 98C54 92 58 89 63 88', stroke: '#5B3A29', sw: 1.6 },
    flower(18, 57, 8, 10, 0),
    flower(24, 35, 6.5, 40, 0.2),
    flower(31, 84, 9, 0, 0.4),
    flower(53, 98, 7, 25, 0.6),
    flower(76, 106, 8, 50, 0.8),
    flower(6, 82, 6, 15, 0.1),
    flower(7, 43, 5, 60, 0.3),
    flower(63, 88, 5, 5, 0.7),
    ...[
      [12, 102],
      [40, 92],
      [22, 46],
    ].map(([x, y]): Node => ({ e: [x, y, 2, 3], fill: '#FF8FB8', stroke: '#E0578C', sw: 0.3 })),
    ...emitter({
      n: 8,
      box: [0, -4, 120, 4],
      dx: 0,
      dy: 124,
      p: 7,
      seed: 7,
      scale: [0.7, 1.2],
      sprite: (i) => [{ d: leaf(-3, 0, 6, 2.4, rnd(i) * 180), fill: PETAL }],
      extra: (i) => [{ k: 'hover', a: 6, p: 3, ph: rnd(i + 4) }, { k: 'spin', p: 2.5 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
    }),
  ],
};

// ---------------------------------------------------------------- neon headphones
const cup: Node = {
  g: [
    { r: [7, 46, 17, 31, 8], fill: lin(7, 46, 24, 77, [0, '#33334A'], [1, '#0B0B14']), stroke: '$1', sw: 1.4, glow: 2.5 },
    { r: [20, 51, 7, 21, 3.5], fill: '#3B3B52' },
    { r: [10.5, 55, 3, 13, 1.5], fill: '$1', glow: 3, a: [{ k: 'twinkle', p: 1.1, min: 0.35 }] },
    { d: 'M10 49C12 47.5 15 47 18 47.5', stroke: '#FFFFFF66', sw: 1 },
  ],
};
const note = (i: number): Node[] =>
  i % 2
    ? [
        { d: 'M0 0V-9L6 -11V-2', stroke: '$2', sw: 1.2, cap: 'round', glow: 1.5 },
        { e: [-1.6, 0, 2.2, 1.7], fill: '$2' },
        { e: [4.4, -2, 2.2, 1.7], fill: '$2' },
      ]
    : [
        { d: 'M0 0V-10Q3 -8 4 -5', stroke: '$2', sw: 1.2, glow: 1.5 },
        { e: [-1.6, 0, 2.2, 1.7], fill: '$2' },
      ];
const headphones: Illo = {
  vb: V,
  nodes: [
    { d: 'M19 62C17 20 103 20 101 62', stroke: '#14141E', sw: 6.5 },
    { d: 'M19 62C17 20 103 20 101 62', stroke: '$1', sw: 1.8, glow: 3 },
    { d: 'M30 36C40 26 52 23 60 23', stroke: '#FFFFFF88', sw: 1 },
    cup,
    mirror(60, [cup]),
    ...emitter({ n: 4, box: [100, 34, 16, 6], dx: 10, dy: -34, p: 3.6, seed: 9, sprite: note, scale: [0.8, 1.1], extra: (i) => [{ k: 'sway', a: 12, p: 1.4, o: [0, 0], ph: rnd(i) }] }),
    ...emitter({ n: 3, box: [2, 34, 16, 6], dx: -8, dy: -34, p: 4, seed: 4, sprite: note, scale: [0.7, 1], extra: (i) => [{ k: 'sway', a: 12, p: 1.6, o: [0, 0], ph: rnd(i + 1) }] }),
  ],
};

// ---------------------------------------------------------------- </> code brackets
const brackets: Illo = {
  vb: V,
  nodes: [
    {
      a: [{ k: 'hover', a: 1.6, p: 2.6 }],
      g: [
        { d: 'M25 37L7 60L25 83', stroke: '$1', sw: 5, glow: 5 },
        { d: 'M25 37L7 60L25 83', stroke: '#FFFFFFD0', sw: 1.4 },
      ],
    },
    {
      a: [{ k: 'hover', a: 1.6, p: 2.6, ph: 0.5 }],
      g: [
        { d: 'M95 37L113 60L95 83', stroke: '$1', sw: 5, glow: 5 },
        { d: 'M95 37L113 60L95 83', stroke: '#FFFFFFD0', sw: 1.4 },
      ],
    },
    {
      a: [{ k: 'twinkle', p: 3, min: 0.55 }],
      g: [
        { d: 'M70 3L58 24', stroke: '$2', sw: 4.2, glow: 4 },
        { d: 'M70 3L58 24', stroke: '#FFFFFFC0', sw: 1.2 },
      ],
    },
    { r: [53, 99, 15, 5, 1.2], fill: '$1', glow: 4, a: [{ k: 'blink', p: 1.06, duty: 0.55 }] },
    ...[
      [16, 20, 0],
      [104, 22, 0.3],
      [12, 100, 0.6],
      [108, 98, 0.85],
    ].map(([x, y, ph]): Node => ({ r: [x - 1.5, y - 1.5, 3, 3, 0.5], fill: '$2', glow: 2, a: [{ k: 'twinkle', p: 1.8, ph, min: 0 }] })),
  ],
};

// ---------------------------------------------------------------- ringed planet + orbiting moon
const ring = lin(78, 22, 118, 22, [0, '#FFE7A8'], [0.5, '#FFFFFF'], [1, '#F5B04A']);
const planet: Illo = {
  vb: V,
  nodes: [
    { c: [60, 60, 49], stroke: '#FFFFFF33', sw: 0.8 },
    { e: [60, 60, 56, 17], tf: [{ r: -22, o: [60, 60] }], stroke: '$2', sw: 0.7, op: 0.55 },
    { a: [{ k: 'spin', p: 9, o: [60, 60] }], g: [{ c: [60, 11, 4], fill: rad(58.5, 9.5, 5, [0, '#FFFFFF'], [1, '#9DB4FF']), glow: 3 }] },
    { a: [{ k: 'spin', p: 6, o: [60, 60], dir: -1 }], tf: [{ r: -22, o: [60, 60] }], g: [{ c: [116, 60, 2.2], fill: '$2', glow: 2 }] },
    {
      a: [{ k: 'bob', a: 1.6, p: 4 }],
      g: [
        { tf: [{ r: -18, o: [98, 22] }], g: [{ e: [98, 22, 21, 5.2], stroke: ring, sw: 2.4 }] },
        { c: [98, 22, 12.5], fill: rad(94, 17, 16, [0, '$1'], [0.55, '$3'], [1, '#2A0F4A']) },
        { e: [98, 19, 11, 1.6], fill: '#FFFFFF2E' },
        { e: [98, 25, 11.5, 1.3], fill: '#00000030' },
        { c: [93.5, 17, 3.2], fill: '#FFFFFF3A' },
        { tf: [{ r: -18, o: [98, 22] }], g: [{ d: 'M77 22A21 5.2 0 0 0 119 22', stroke: ring, sw: 2.4 }] },
      ],
    },
    glint(20, 22, 3.5, 0.1),
    glint(108, 96, 3, 0.5),
    glint(14, 92, 2.5, 0.75),
  ],
};

// ---------------------------------------------------------------- 8-bit hearts
const HEART8 = [' ## ## ', '#######', '#######', ' ##### ', '  ###  ', '   #   '];
const heart8 = (x: number, y: number, ph: number): Node => ({
  a: [{ k: 'pulse', a: 0.14, p: 0.9, o: [x, y], ph }],
  g: [
    { d: pixels(HEART8, x - 7.7, y - 6.6, 2.2), fill: '$1', glow: 3 },
    { d: pixels(['#', ' #'], x - 5.5, y - 4.4, 2.2), fill: '#FFFFFFCC' },
  ],
});
const hearts8: Illo = {
  vb: V,
  nodes: [
    ...Array.from({ length: 24 }, (_, i): Node => {
      const a = (i / 24) * Math.PI * 2;
      const x = 60 + Math.cos(a) * 40.5;
      const y = 60 + Math.sin(a) * 40.5;
      return { r: [x - 1.3, y - 1.3, 2.6, 2.6], fill: i % 2 ? '$2' : '$1', a: [{ k: 'twinkle', p: 1.6, ph: i / 24, min: 0.2 }] };
    }),
    { a: [{ k: 'spin', p: 12, o: [60, 60] }], g: [heart8(60, 12, 0), heart8(108, 60, 0.25), heart8(60, 108, 0.5), heart8(12, 60, 0.75)] },
  ],
};

// ---------------------------------------------------------------- rubber duck (debugging companion)
const DUCK = rad(-4, 0, 20, [0, '#FFF68A'], [0.6, '#FFD21F'], [1, '#E09A00']);
const duck: Illo = {
  vb: V,
  nodes: [
    {
      tf: [{ t: [64, 17] }],
      a: [{ k: 'bob', a: 1.4, p: 2.2 }, { k: 'sway', a: 4, p: 4.4, o: [0, 12] }],
      g: [
        { e: [0, 16.5, 16, 2.5], fill: '#00000035' },
        { d: 'M12 3C18 -2 20 5 15 9Z', fill: DUCK, stroke: '#A86F00', sw: 0.8 },
        { e: [0, 7, 15.5, 10], fill: DUCK, stroke: '#A86F00', sw: 0.8 },
        { d: 'M-2 5C4 0 11 2 11 8C7 11 0 10 -2 5Z', fill: '#FFC400', stroke: '#A86F00', sw: 0.6 },
        { c: [-8, -7, 8.8], fill: DUCK, stroke: '#A86F00', sw: 0.8 },
        { d: 'M-16 -7.5C-23 -8.5 -24 -4 -17.5 -3C-15.5 -4 -15 -6 -16 -7.5Z', fill: '#FF8A1F', stroke: '#C45A00', sw: 0.6 },
        { c: [-10.5, -9.5, 1.7], fill: '#1A1A1A' },
        { c: [-10, -10.1, 0.55], fill: '#FFFFFF' },
        { c: [-6, -4.5, 1.8], fill: '#FF9EB5', op: 0.7 },
        { d: 'M-12 -14C-9 -16.5 -5 -16 -3 -13.5', stroke: '#FFFFFF99', sw: 1 },
      ],
    },
    {
      a: [{ k: 'blink', p: 4, duty: 0.6, ph: 0.2 }, { k: 'bob', a: 1, p: 2 }],
      g: [
        { d: 'M89 3H107A4 4 0 0 1 111 7V15A4 4 0 0 1 107 19H96L91 23L92 19H89A4 4 0 0 1 85 15V7A4 4 0 0 1 89 3Z', fill: '#FFFFFF', stroke: '#1A1A1A', sw: 0.8 },
        { d: 'M95.5 9C95.5 6.5 100.5 6.5 100.5 9C100.5 11 98 11 98 13.5', stroke: '#1A1A1A', sw: 1.4 },
        { c: [98, 16.2, 0.9], fill: '#1A1A1A' },
      ],
    },
  ],
};

// ---------------------------------------------------------------- storm cloud
const CLOUD = lin(0, 0, 0, 30, [0, '#B4BDD0'], [1, '#4A5368']);
const storm: Illo = {
  vb: V,
  nodes: [
    ...emitter({ n: 10, box: [38, 24, 46, 2], dx: -3, dy: 34, p: 1.1, seed: 2, sprite: () => [{ d: 'M0 0L-1 5', stroke: '#9CD3FF', sw: 1 }] }),
    {
      a: [{ k: 'blink', p: 2.3, duty: 0.08 }],
      g: [{ d: 'M54 25L47 40L55 40L49 56', stroke: '#FFF59A', sw: 2.4, glow: 5 }, { d: 'M54 25L47 40L55 40L49 56', stroke: '#FFFFFF', sw: 0.9 }],
    },
    {
      a: [{ k: 'blink', p: 3.1, duty: 0.07, ph: 0.45 }],
      g: [{ d: 'M74 25L69 36L75 36L70 47', stroke: '#C4B5FD', sw: 2, glow: 5 }, { d: 'M74 25L69 36L75 36L70 47', stroke: '#FFFFFF', sw: 0.8 }],
    },
    {
      a: [{ k: 'hover', a: 2, p: 6 }],
      g: [
        { c: [46, 17, 10], fill: CLOUD },
        { c: [62, 11, 13.5], fill: CLOUD },
        { c: [78, 17, 10], fill: CLOUD },
        { r: [37, 15, 50, 12, 6], fill: CLOUD },
        { c: [58, 7, 6], fill: '#FFFFFF33' },
        { c: [44, 13, 4], fill: '#FFFFFF26' },
      ],
    },
  ],
};

// ---------------------------------------------------------------- wizard hat
const wizard: Illo = {
  vb: V,
  nodes: [
    {
      tf: [{ t: [57, 24] }, { r: -12 }],
      a: [{ k: 'sway', a: 3, p: 4, o: [0, 6] }],
      g: [
        { e: [0, 6.5, 31, 6.8], fill: lin(-30, 0, 30, 12, [0, '$1'], [1, '$3']), stroke: '#120A2E', sw: 0.9 },
        { d: 'M-17 4C-14 -10 -8 -24 4 -34C10 -38 18 -38 25 -32C17 -32 12 -26 12 -18C12 -8 14 0 17 4Z', fill: lin(-17, -36, 17, 4, [0, '$2'], [1, '$1']), stroke: '#120A2E', sw: 0.9 },
        { d: 'M-13 -4C-10 -16 -5 -25 3 -31', stroke: '#FFFFFF55', sw: 1.2 },
        { d: 'M-16.5 -0.5C-6 2.5 6 2.5 16 -0.5L16.8 4C6 7 -6 7 -17 4Z', fill: lin(0, -1, 0, 6, [0, '#FFE27A'], [1, '#B8860B']), stroke: '#7A4A00', sw: 0.5 },
        { d: 'M-3 -15A6.5 6.5 0 1 0 6 -6A5.2 5.2 0 1 1 -3 -15Z', fill: '#FFE58A', glow: 2 },
        { d: star(5, -23, 2.5, 1.05), fill: '#FFE58A' },
        { d: star(-9, -7, 1.9, 0.8), fill: '#FFE58A' },
        { a: [{ k: 'twinkle', p: 1.6, min: 0.4 }], g: [{ d: star(25.5, -30, 3.4, 1.4), fill: '#FFF3B0', glow: 3 }] },
      ],
    },
    ...emitter({
      n: 9,
      box: [70, 0, 20, 6],
      dx: 12,
      dy: 30,
      p: 3.2,
      seed: 11,
      scatter: true,
      sprite: (i) => [{ d: sparkle(0, 0, 1.6 + rnd(i) * 1.6), fill: i % 2 ? '#C4B5FD' : '#FFE58A', glow: 1.5 }],
    }),
    glint(18, 30, 3, 0.2, '#C4B5FD'),
    glint(104, 70, 3.5, 0.6, '#C4B5FD'),
  ],
};

// ---------------------------------------------------------------- golden laurel
const LEAF = lin(0, 0, 120, 120, [0, '#FFF1A8'], [0.5, '#F5C542'], [1, '#B57A00']);
const laurelSide: Node[] = [
  { d: arc(60, 60, 42, 100, 248), stroke: '#9A6A00', sw: 1.6 },
  ...Array.from({ length: 12 }, (_, i): Node[] => {
    const a = 104 + i * 12.5;
    const r = (a * Math.PI) / 180;
    const x = 60 + Math.cos(r) * 42;
    const y = 60 + Math.sin(r) * 42;
    const len = 11 - i * 0.35;
    return [
      { d: leaf(x, y, len, 3.4, a + 62), fill: LEAF, stroke: '#8A5A00', sw: 0.4 },
      { d: leaf(x, y, len * 0.9, 3, a + 90 + 30), fill: LEAF, stroke: '#8A5A00', sw: 0.4 },
    ];
  }).flat(),
];
const laurel: Illo = {
  vb: V,
  nodes: [
    { g: laurelSide },
    mirror(60, laurelSide),
    { d: 'M55 101L48 114L52.5 112L55 116L59 104Z', fill: '$1', stroke: '#00000055', sw: 0.5 },
    { d: 'M65 101L72 114L67.5 112L65 116L61 104Z', fill: '$1', stroke: '#00000055', sw: 0.5 },
    { c: [60, 101.5, 3.6], fill: rad(59, 100.5, 4, [0, '#FFFFFF'], [0.4, '$1'], [1, '#00000080']) },
    glint(19, 52, 3.4, 0),
    glint(100, 40, 3, 0.33),
    glint(30, 92, 2.6, 0.66),
    glint(96, 88, 2.8, 0.15),
  ],
};

// ---------------------------------------------------------------- butterflies
export const butterfly = (c1: string, c2: string): Node[] => {
  const w: Node[] = [
    { d: 'M0 0C-4 -10 -14 -13 -14.5 -4.5C-15 1.5 -6 2 0 0Z', fill: lin(-14, -12, 0, 0, [0, c1], [1, c2]), stroke: '#1A0F2A88', sw: 0.5 },
    { d: 'M0 0C-8 2 -11.5 9 -6.5 10.5C-2 11 0 5 0 0Z', fill: lin(-10, 10, 0, 0, [0, c2], [1, c1]), stroke: '#1A0F2A88', sw: 0.5 },
    { c: [-8.5, -5, 1.7], fill: '#FFFFFFB0' },
    { c: [-5.5, 6, 1.1], fill: '#FFFFFF90' },
  ];
  return [
    { a: [{ k: 'flap', a: 0.75, p: 0.32, o: [0, 0] }], g: w },
    { tf: [{ s: [-1, 1] }], g: [{ a: [{ k: 'flap', a: 0.75, p: 0.32, o: [0, 0] }], g: w }] },
    { e: [0, 0.5, 1.1, 5.5], fill: '#2A1A3A' },
    { d: 'M-0.5 -5Q-2 -8 -3.5 -9M0.5 -5Q2 -8 3.5 -9', stroke: '#2A1A3A', sw: 0.5 },
  ];
};
const butterflies: Illo = {
  vb: V,
  nodes: [
    {
      a: [{ k: 'spin', p: 14, o: [60, 60] }],
      g: [
        { tf: [{ t: [60, 9] }, { r: 80 }, { s: [1.1, 1.1] }], a: [{ k: 'bob', a: 2, p: 1.3 }], g: butterfly('$1', '$2') },
        { tf: [{ t: [106, 82] }, { r: 200 }, { s: [0.95, 0.95] }], a: [{ k: 'bob', a: 2, p: 1.1, ph: 0.4 }], g: butterfly('$2', '$1') },
        { tf: [{ t: [15, 80] }, { r: 320 }, { s: [0.85, 0.85] }], a: [{ k: 'bob', a: 2, p: 1.5, ph: 0.7 }], g: butterfly('$1', '#FFFFFF') },
      ],
    },
    glint(98, 18, 2.6, 0.3),
    glint(20, 28, 2.2, 0.8),
  ],
};

export const DECOS: Record<string, Illo> = { crown, cat, angel, devil, sakura, headphones, brackets, planet, hearts8, duck, storm, wizard, laurel, butterflies };
