// Redesigned avatar decorations (v5). View box 120 x 120; the avatar is the circle at (60, 60), radius 35.
// Style: one chunky object per item that breaks out of the avatar ring, bold dark outline, 3-tone cel shading
// cut to the silhouette with `clip`, glossy specular highlights, a little motion. Original designs.
import { Illo, lin, Node, rad, sparkle } from './kit';

const V: [number, number] = [120, 120];
const OUT = '#24163A';

const glint = (x: number, y: number, r: number, ph: number, col = '#FFFFFF'): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.7,
  a: [{ k: 'twinkle', p: 2.4, ph, min: 0 }, { k: 'pulse', a: 0.3, p: 2.4, o: [x, y], ph }],
});

// ---------------------------------------------------------------- midnight ramen
const BOWL = 'M18 88C18 104 36 117 60 117C84 117 102 104 102 88Z';
const steam = (x: number, ph: number): Node => ({
  a: [{ k: 'drift', dx: 0, dy: -10, p: 3.6, ph }, { k: 'twinkle', p: 3.6, ph, min: 0 }],
  g: [{ d: `M${x} 84C${x - 7} 76 ${x + 6} 70 ${x - 1} 61C${x - 6} 55 ${x + 3} 50 ${x} 45`, stroke: '#FFFFFFCC', sw: 3.2, cap: 'round', glow: 2 }],
});
const ramen: Illo = {
  vb: V,
  nodes: [{ tf: [{ s: [0.8, 0.8], o: [84, 118] }], g: [
    steam(24, 0),
    steam(14, 0.45),
    // chopsticks behind the bowl
    {
      g: [
        { d: 'M76 86L113 34', stroke: OUT, sw: 6, cap: 'round' },
        { d: 'M76 86L113 34', stroke: lin(76, 86, 113, 34, [0, '#B5713A'], [1, '#E9B47A']), sw: 3.6, cap: 'round' },
        { d: 'M84 88L118 44', stroke: OUT, sw: 6, cap: 'round' },
        { d: 'M84 88L118 44', stroke: lin(84, 88, 118, 44, [0, '#A5622F'], [1, '#DDA56B']), sw: 3.6, cap: 'round' },
        { d: 'M106 43L111 36M111 52L116 46', stroke: '#C2463F', sw: 3.6, cap: 'round' },
      ],
    },
    // broth + toppings, sitting in the rim
    { e: [60, 88, 42, 9.5], fill: OUT },
    { e: [60, 88, 39.5, 7.8], fill: rad(60, 86, 40, [0, '#FFD58A'], [0.6, '#F0A64B'], [1, '#C46A1E']) },
    { d: 'M30 89C36 85 41 92 47 88S58 84 63 89S74 92 80 87S88 85 92 88', stroke: '#FFF1C9', sw: 2.2, cap: 'round' },
    { d: 'M34 92C40 89 45 94 51 91S62 88 68 92', stroke: '#FFE7A8', sw: 1.8, cap: 'round' },
    // nori sheet sticking up
    { d: 'M73 88L80 66L93 70L88 89Z', fill: lin(73, 66, 93, 89, [0, '#3B5A3A'], [1, '#14281A']), stroke: OUT, sw: 1.6 },
    { d: 'M80 69L77.5 79', stroke: '#6E9A6A', sw: 1.2, cap: 'round' },
    // soft-boiled egg
    { e: [43, 86, 9.5, 6.5], fill: '#FFFDF6', stroke: OUT, sw: 1.6 },
    { e: [43.5, 86.5, 5, 3.6], fill: rad(42.5, 85.5, 6, [0, '#FFD34D'], [0.6, '#FF9A1F'], [1, '#E0640A']) },
    { e: [41.5, 85, 1.6, 1], fill: '#FFFFFFD0' },
    // naruto
    { c: [62, 89, 5.6], fill: '#FFFFFF', stroke: OUT, sw: 1.4 },
    { d: 'M62 89m-1 0a1.5 1.5 0 1 1 2.6 1.3a3 3 0 1 1 -5 -2.6', stroke: '#FF5C8A', sw: 1.4, cap: 'round' },
    // spring onions
    ...[[52, 92], [70, 93], [56, 86], [34, 91]].map(([x, y]): Node => ({ c: [x, y, 1.9], fill: '#7FD36B', stroke: '#2E6B28', sw: 0.8 })),
    // bowl body
    {
      clip: BOWL,
      g: [
        { d: BOWL, fill: lin(0, 88, 0, 117, [0, '#E8384F'], [1, '#A0142F']) },
        { d: 'M74 88C88 100 92 110 80 117H104V88Z', fill: '#00000033' },
        { d: 'M20 96C30 99 36 94 44 97S56 101 64 97S78 94 86 97S96 100 101 96V101C95 104 90 102 84 100S72 99 64 102S50 104 42 101S28 99 20 101Z', fill: '#FFF4E6' },
        { d: 'M26 91C30 100 38 107 48 111', stroke: '#FFFFFF66', sw: 3, cap: 'round' },
      ],
    },
    { d: BOWL, stroke: OUT, sw: 2 },
    { e: [60, 88, 42, 9.5], stroke: OUT, sw: 2 },
    { d: 'M24 86.5C30 82.5 44 80.5 60 80.5', stroke: '#FFFFFF80', sw: 1.4, cap: 'round' },
    glint(98, 98, 4, 0.2),
    glint(28, 108, 3, 0.7, '#FFE6A8'),
  ] }],
};

// ---------------------------------------------------------------- debug duck (with a graduation cap)
const DUCK_BODY = 'M70 32C70 22 80 17 92 18C104 19 113 25 113 33C113 41 104 46 90 46C78 46 70 41 70 32Z';
const DUCK_HEAD = 'M84 18C84 9 90 3 98 3C106 3 111 9 111 16C111 23 105 27 98 27C90 27 84 24 84 18Z';
const duck: Illo = {
  vb: V,
  nodes: [
    {
      a: [{ k: 'bob', a: 1.4, p: 2.8 }, { k: 'sway', a: 3, p: 5.6, o: [92, 44] }],
      g: [
        { e: [91, 46, 21, 3.2], fill: '#00000040' },
        // body
        {
          clip: DUCK_BODY,
          g: [
            { d: DUCK_BODY, fill: lin(70, 18, 113, 46, [0, '#FFE45C'], [1, '#FFB700']) },
            { d: 'M70 36C80 46 100 48 113 38V48H70Z', fill: '#E08A00' },
            { e: [84, 25, 9, 4], fill: '#FFFFFF90' },
          ],
        },
        { d: DUCK_BODY, stroke: OUT, sw: 1.8 },
        // tail flick
        { d: 'M70 30C66 27 64 22 66 18C70 21 73 25 74 29Z', fill: '#FFC21A', stroke: OUT, sw: 1.6 },
        // wing
        { d: 'M86 34C90 28 100 28 104 33C100 39 92 40 86 34Z', fill: lin(86, 28, 104, 40, [0, '#FFC929'], [1, '#F29A00']), stroke: OUT, sw: 1.4 },
        { d: 'M90 34C94 32 98 32 101 34', stroke: '#FFE58A', sw: 1, cap: 'round' },
        // head
        {
          clip: DUCK_HEAD,
          g: [
            { d: DUCK_HEAD, fill: lin(84, 3, 111, 27, [0, '#FFE95E'], [1, '#FFBE0B']) },
            { d: 'M84 20C90 28 104 28 111 18V30H84Z', fill: '#E8920099' },
            { e: [93, 8, 5, 2.6], fill: '#FFFFFFA0' },
          ],
        },
        { d: DUCK_HEAD, stroke: OUT, sw: 1.8 },
        // beak
        { d: 'M108 15C113 13 119 14 119 17C119 20 113 21 108 19Z', fill: lin(108, 13, 119, 21, [0, '#FF9A3D'], [1, '#E2560A']), stroke: OUT, sw: 1.5 },
        { d: 'M109 17H117', stroke: '#9C3A05', sw: 0.9, cap: 'round' },
        // eye
        { c: [101, 13, 2.9], fill: OUT },
        { c: [102, 12, 1.1], fill: '#FFFFFF' },
        { e: [97, 18.5, 2.6, 1.5], fill: '#FF8FA380' },
        // mortarboard
        {
          a: [{ k: 'sway', a: 4, p: 3.4, o: [97, 4] }],
          g: [
            { d: 'M89 4L97 -1L106 4L97 8Z', fill: lin(89, -1, 106, 8, [0, '#3A2D6B'], [1, '#18113A']), stroke: OUT, sw: 1.2 },
            { d: 'M91 4.5V7.5C94 9.5 100 9.5 103 7.5V4.5L97 8Z', fill: '#241A4D', stroke: OUT, sw: 1 },
            { c: [97, 3.5, 1.1], fill: '#FFD447' },
            { d: 'M97 3.5L105.5 4.5L106 11', stroke: '#FFD447', sw: 1, cap: 'round' },
            { d: 'M104.6 10.5L107.4 10.5L107 14.5L105 14.5Z', fill: '#FFD447' },
          ],
        },
      ],
    },
    // bubbles drifting off the left
    ...[[34, 30, 3.2, 0], [26, 44, 2.2, 0.4], [40, 18, 1.8, 0.7]].map(([x, y, r, ph]): Node => ({
      a: [{ k: 'drift', dx: -4, dy: -12, p: 3.2, ph }, { k: 'twinkle', p: 3.2, ph, min: 0 }],
      g: [
        { c: [x, y, r], fill: '#8FD8FF33', stroke: '#BDEBFF', sw: 0.9 },
        { c: [x - r * 0.35, y - r * 0.35, r * 0.3], fill: '#FFFFFF' },
      ],
    })),
    glint(64, 12, 3.6, 0.3, '#FFE58A'),
  ],
};

// ---------------------------------------------------------------- lo-fi headphones
const CUP_L = 'M8 56C8 49 13 45 19 45H24C27 45 29 47 29 50V78C29 81 27 83 24 83H19C13 83 8 79 8 72Z';
const CUP_R = 'M112 56C112 49 107 45 101 45H96C93 45 91 47 91 50V78C91 81 93 83 96 83H101C107 83 112 79 112 72Z';
const note = (x: number, y: number, ph: number, col: string): Node => ({
  a: [{ k: 'drift', dx: 6, dy: -16, p: 3.4, ph }, { k: 'twinkle', p: 3.4, ph, min: 0 }],
  g: [
    { e: [x, y, 3.4, 2.6], fill: col, stroke: OUT, sw: 1.1, tf: [{ r: -20, o: [x, y] }] },
    { d: `M${x + 3} ${y - 1}V${y - 12}L${x + 9} ${y - 10}`, stroke: OUT, sw: 2.6, cap: 'round' },
    { d: `M${x + 3} ${y - 1}V${y - 12}L${x + 9} ${y - 10}`, stroke: col, sw: 1.2, cap: 'round' },
  ],
});
const cup = (d: string, x0: number, x1: number, pad: number, ledX: number): Node[] => [
  {
    clip: d,
    g: [
      { d, fill: lin(x0, 45, x1, 83, [0, '#FFB3D9'], [1, '#C94FA0']) },
      { r: [x0 < 60 ? 8 : 102, 45, 10, 38], fill: '#FFFFFF33' },
      { d: x0 < 60 ? 'M8 70C14 78 22 82 29 80V84H8Z' : 'M112 70C106 78 98 82 91 80V84H112Z', fill: '#00000030' },
    ],
  },
  { d, stroke: OUT, sw: 1.8 },
  { r: [pad, 49, 6, 30, 3], fill: lin(0, 49, 0, 79, [0, '#4A3A78'], [1, '#2A1F4D']), stroke: OUT, sw: 1.2 },
  { r: [ledX, 54, 2.6, 20, 1.3], fill: '#7CF5FF', glow: 3, a: [{ k: 'twinkle', p: 1.6, min: 0.45 }] },
];
const phones: Illo = {
  vb: V,
  nodes: [
    // headband
    { d: 'M18 50C18 22 38 8 60 8C82 8 102 22 102 50', stroke: OUT, sw: 11, cap: 'round' },
    { d: 'M18 50C18 22 38 8 60 8C82 8 102 22 102 50', stroke: lin(0, 8, 0, 50, [0, '#FFD1EA'], [1, '#E070B5']), sw: 7.4, cap: 'round' },
    { d: 'M26 34C32 20 44 13 58 12', stroke: '#FFFFFFB0', sw: 2, cap: 'round' },
    { d: 'M40 14.5L44 12.5M50 11L54 10.2M64 10.2L68 11M76 12.5L80 14.5', stroke: '#FFFFFF66', sw: 1.4, cap: 'round' },
    ...cup(CUP_L, 8, 29, 25, 12),
    ...cup(CUP_R, 91, 112, 89, 105.4),
    { c: [18.5, 49.5, 1.3], fill: '#FFFFFF' },
    { c: [101.5, 49.5, 1.3], fill: '#FFFFFF' },
    note(100, 34, 0, '#FF8AD0'),
    note(108, 22, 0.5, '#FFE066'),
    note(14, 30, 0.25, '#9EE7FF'),
    glint(86, 100, 3.4, 0.6),
  ],
};

export const HD_DECOS: Record<string, Illo> = { ramen, duck, phones };
