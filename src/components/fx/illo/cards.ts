// Card frames: illustrated art that hangs over the top edge of the profile card.
// View box 320 x 230. The card spans x 10..310 with its top edge at y 70; art above y 70 overhangs the card,
// art below it should stay near the sides so the avatar and name stay clear.
import { Anim, blossom, Illo, lin, Node, rad, rnd, sparkle, star } from './kit';

export const CARD_VB: [number, number] = [320, 230];
export const CARD_EDGE = { left: 10, right: 310, top: 70 };

const card = (nodes: Node[]): Illo => ({ vb: CARD_VB, fit: 'meet', anchor: 'top', nodes });
const g = (nodes: Node[], tf?: Node['tf'], a?: Anim[]): Node => ({ g: nodes, tf, a });
const at = (x: number, y: number, s = 1, nodes: Node[], a?: Anim[]): Node => ({ tf: [{ t: [x, y] }, { s: [s, s] }], a, g: nodes });
const twinkleStar = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  a: [{ k: 'twinkle', p: 1.8 + rnd(i) * 1.6, ph: rnd(i + 9), min: 0.2 }, { k: 'pulse', a: 0.25, p: 2.2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});

// The card outline (top part) for glowing rims.
const RIM = 'M10 230V90Q10 70 30 70H290Q310 70 310 90V230';

// ================================================================== fire + skulls
function flame(x: number, base: number, h: number, w: number, lean: number, cols: [string, string, string], i: number): Node {
  const tip = (k: number) => `${x + lean * k} ${base - h * k}`;
  const path = (s: number) => {
    const ww = w * s;
    const hh = h * s;
    return `M${x - ww} ${base}C${x - ww * 1.1} ${base - hh * 0.45} ${x - ww * 0.3 + lean * 0.4} ${base - hh * 0.55} ${x + lean * 0.2} ${base - hh * 0.72}Q${x + lean * 0.6 - ww * 0.15} ${base - hh * 0.85} ${tip(s)}C${x + ww * 0.55 + lean * 0.5} ${base - hh * 0.7} ${x + ww * 1.15} ${base - hh * 0.4} ${x + ww} ${base}Z`;
  };
  return {
    a: [
      { k: 'sway', a: 5, p: 1.1 + rnd(i) * 0.6, o: [x, base], ph: rnd(i + 2) },
      { k: 'pulse', a: 0.07, p: 0.7 + rnd(i + 5) * 0.4, o: [x, base], ph: rnd(i + 7) },
    ],
    g: [
      { d: path(1), fill: lin(x, base - h, x, base, [0, cols[0] + '00'], [0.25, cols[0]], [1, cols[0]]), glow: 6 },
      { d: path(0.72), fill: lin(x, base - h * 0.72, x, base, [0, cols[1] + '00'], [0.3, cols[1]], [1, cols[1]]) },
      { d: path(0.42), fill: lin(x, base - h * 0.42, x, base, [0, cols[2] + '00'], [0.4, cols[2]], [1, cols[2]]) },
    ],
  };
}

const INK_RED = '#2A0E10';
function skull(horned: boolean, eye: string, i: number): Node[] {
  const bone = lin(0, -16, 0, 13, [0, '#F4EFE6'], [0.55, '#C9C2B6'], [1, '#7D766C']);
  const horn = (sx: number): Node => ({
    tf: [{ s: [sx, 1] }],
    g: [
      {
        d: 'M-8 -11C-15 -14 -20 -21 -18 -31C-16 -26 -13 -21 -9 -19C-11 -24 -11 -28 -9 -32C-6 -24 -3 -18 -2 -14Z',
        fill: lin(-18, -31, -4, -12, [0, '#1A0F12'], [0.6, '#4A3A3C'], [1, '#B8B0A4']),
        stroke: INK_RED,
        sw: 1.3,
      },
      { d: 'M-14 -24C-12 -21 -10 -19 -7 -17', stroke: '#FFFFFF', sw: 0.8, op: 0.3 },
    ],
  });
  return [
    ...(horned ? [horn(1), horn(-1)] : []),
    { d: 'M-13 2C-14 -10 -7 -16 0 -16C7 -16 14 -10 13 2C13 6 10 8 8 9L8 13Q0 15 -8 13L-8 9C-10 8 -13 6 -13 2Z', fill: bone, stroke: INK_RED, sw: 1.6 },
    { e: [-4.5, -10, 5, 2.6], fill: '#FFFFFF', op: 0.45 },
    { e: [-5.5, 0, 4.2, 4.6], fill: '#140708' },
    { e: [5.5, 0, 4.2, 4.6], fill: '#140708' },
    { e: [-5.5, 0.6, 3, 3.2], fill: rad(-5.5, 0.6, 3.6, [0, eye], [1, eye + '00']), glow: 4, a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 1.2, ph: rnd(i + 1), min: 0.45 }] },
    { e: [5.5, 0.6, 3, 3.2], fill: rad(5.5, 0.6, 3.6, [0, eye], [1, eye + '00']), glow: 4, a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 1.2, ph: rnd(i + 1), min: 0.45 }] },
    { c: [-5.5, 0.6, 1.2], fill: '#FFE3D6', a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 1.2, ph: rnd(i + 1), min: 0.45 }] },
    { c: [5.5, 0.6, 1.2], fill: '#FFE3D6', a: [{ k: 'twinkle', p: 1.4 + rnd(i) * 1.2, ph: rnd(i + 1), min: 0.45 }] },
    { d: 'M0 4L-1.8 7.4H1.8Z', fill: '#140708' },
    { d: 'M-4.5 9.5V13M-1.5 9.8V13.6M1.5 9.8V13.6M4.5 9.5V13', stroke: INK_RED, sw: 0.9 },
    { d: 'M-8 9.2Q0 11 8 9.2', stroke: INK_RED, sw: 1 },
    { d: i % 2 ? 'M4 -15.5L5.5 -11L3.5 -8.5L5 -5' : 'M-6 -14.5L-7.5 -10.5L-5.5 -8', stroke: INK_RED, sw: 0.8 },
  ];
}

function skullCrown(fire: [string, string, string], eye: string, rim: string, tint: [string, string]): Illo {
  const flames: Node[] = [];
  // Big flames behind the skull row.
  const back: [string, string, string] = [fire[0], fire[0], fire[1]];
  for (let i = 0; i < 12; i++) {
    const x = 10 + i * 27 + (rnd(i + 130) - 0.5) * 8;
    flames.push({ op: 0.75, g: [flame(x, 76, 56 + rnd(i + 131) * 14, 17 + rnd(i + 132) * 4, (rnd(i + 133) - 0.5) * 22, back, i + 100)] });
  }
  for (let i = 0; i < 17; i++) {
    const x = 8 + i * 19 + (rnd(i + 30) - 0.5) * 6;
    const mid = 1 - Math.abs(x - 160) / 200;
    flames.push(flame(x, 74, 30 + mid * 30 + rnd(i + 3) * 12, 12 + rnd(i) * 4, (rnd(i + 8) - 0.5) * 18, fire, i));
  }
  // Licks of fire climbing both sides of the card.
  for (let i = 0; i < 7; i++) {
    const y = 96 + i * 17;
    const h = 30 - i * 2.4;
    flames.push(flame(8 - (i % 2) * 2, y, h, 6 - i * 0.3, -8, fire, i + 40));
    flames.push(flame(312 + (i % 2) * 2, y, h, 6 - i * 0.3, 8, fire, i + 60));
  }
  const row = [
    [36, 1.2, false],
    [78, 1.32, false],
    [119, 1.45, true],
    [160, 1.85, false],
    [201, 1.45, true],
    [242, 1.32, false],
    [284, 1.2, false],
  ] as const;
  // Draw outer skulls first so the bigger centre ones overlap them.
  const order = [0, 6, 1, 5, 2, 4, 3];
  return card([
    { e: [160, 44, 175, 40], fill: rad(160, 44, 175, [0, fire[0] + '66'], [0.6, fire[0] + '22'], [1, fire[0] + '00']) },
    { d: RIM, stroke: lin(0, 70, 0, 230, [0, rim], [0.65, rim], [1, rim + '00']), sw: 2.2, glow: 8, op: 0.9 },
    { d: RIM, stroke: lin(0, 70, 0, 230, [0, rim], [0.65, rim], [1, rim + '00']), sw: 1.1 },
    ...flames,
    // Bone rail the skulls sit on.
    { r: [16, 63, 288, 10, 5], fill: lin(0, 63, 0, 73, [0, tint[0]], [1, tint[1]]), stroke: INK_RED, sw: 1.4 },
    { d: 'M24 66H296', stroke: '#FFFFFF', sw: 1, op: 0.35 },
    ...order.map((k) => {
      const [x, s, horned] = row[k];
      return at(x, 66 - 13 * s, s, skull(horned, eye, k), [{ k: 'bob', a: 0.6, p: 2.6, ph: k * 0.13 }]);
    }),
    // A cracked crown on the centre skull.
    at(160, 12, 1.25, [
      { d: 'M-15 6L-17 -8L-9 -2L-4 -13L0 -4L4 -13L9 -2L17 -8L15 6Z', fill: lin(0, -13, 0, 6, [0, '#FFE8A3'], [0.5, '#E3A82B'], [1, '#8C5A0B']), stroke: INK_RED, sw: 1.3 },
      { d: 'M-1 -4L1 1L-1 5', stroke: INK_RED, sw: 0.8 },
      { c: [0, 2, 2.2], fill: eye, glow: 3, a: [{ k: 'twinkle', p: 1.6, min: 0.5 }] },
      { c: [-10, 3, 1.4], fill: '#7CE3FF' },
      { c: [10, 3, 1.4], fill: '#7CE3FF' },
    ]),
    ...Array.from({ length: 9 }, (_, i): Node => ({
      c: [20 + rnd(i + 90) * 280, 70, 1 + rnd(i + 91) * 1.4],
      fill: fire[2],
      glow: 2,
      a: [{ k: 'drift', dx: (rnd(i + 92) - 0.5) * 20, dy: -60 - rnd(i + 93) * 20, p: 2.2 + rnd(i + 94) * 1.6, ph: rnd(i + 95) }],
    })),
  ]);
}

// ================================================================== sleeping fox
const FOX_INK = '#4A2412';
function sleepyFox(fur: [string, string], tip: string, ink: string): Illo {
  const furG = lin(0, 18, 0, 80, [0, fur[0]], [1, fur[1]]);
  const zed = (x: number, y: number, s: number, i: number): Node => ({
    a: [{ k: 'drift', dx: 14, dy: -26, p: 3.6, ph: i / 3 }],
    g: [at(x, y, s, [{ d: 'M-3 -3.5H3L-3 3.5H3', stroke: '#FFFFFF', sw: 1.6 }, { d: 'M-3 -3.5H3L-3 3.5H3', stroke: ink, sw: 0.6, op: 0.4 }])],
  });
  return card([
    // Tail curling down the right side (behind the body).
    {
      a: [{ k: 'sway', a: 3.5, p: 3.2, o: [292, 56] }],
      g: [
        { d: 'M286 44C326 52 334 118 318 176C312 196 294 196 296 180C306 136 306 96 280 70Z', fill: lin(280, 50, 320, 190, [0, fur[0]], [1, fur[1]]), stroke: ink, sw: 2.2 },
        { d: 'M300 158C302 172 300 186 296 180C299 196 314 194 318 176C322 160 322 150 320 140C312 150 306 156 300 158Z', fill: tip, stroke: ink, sw: 1.6 },
        { d: 'M300 74C312 90 316 112 314 132', stroke: '#FFFFFF', sw: 2, op: 0.35 },
      ],
    },
    // Body: a long sleepy loaf across the top edge. Breathes.
    {
      a: [{ k: 'pulse', a: 0.012, p: 3.4, o: [160, 80] }],
      g: [
        { d: 'M14 80C8 46 40 26 92 26H228C280 26 312 46 306 80Z', fill: furG, stroke: ink, sw: 2.4 },
        { d: 'M40 40C60 32 80 31 100 31', stroke: '#FFFFFF', sw: 3, op: 0.3 },
        { d: 'M222 31C246 31 266 34 282 42', stroke: '#FFFFFF', sw: 3, op: 0.22 },
        { d: 'M58 60Q70 50 82 60M238 60Q250 50 262 60', stroke: ink, sw: 1.4, op: 0.35 },
        // Front paws hanging over the card edge.
        { d: 'M98 64C96 82 100 92 112 92C124 92 128 82 126 64Z', fill: tip, stroke: ink, sw: 2 },
        { d: 'M108 84V91M116 84V91', stroke: ink, sw: 1.2 },
        { d: 'M194 64C192 82 196 92 208 92C220 92 224 82 222 64Z', fill: tip, stroke: ink, sw: 2 },
        { d: 'M204 84V91M212 84V91', stroke: ink, sw: 1.2 },
        // Head.
        g([
          // Ears with dark tips and pink insides.
          { d: 'M118 30L116 -4C130 0 140 10 146 20Z', fill: furG, stroke: ink, sw: 2.2 },
          { d: 'M121 22L120 4C128 8 134 14 138 20Z', fill: '#FFB3A3' },
          { d: 'M116 -4L117 8C121 4 125 2 129 1C125 -2 121 -3 116 -4Z', fill: '#3A1D10' },
          { d: 'M202 30L204 -4C190 0 180 10 174 20Z', fill: furG, stroke: ink, sw: 2.2 },
          { d: 'M199 22L200 4C192 8 186 14 182 20Z', fill: '#FFB3A3' },
          { d: 'M204 -4L203 8C199 4 195 2 191 1C195 -2 199 -3 204 -4Z', fill: '#3A1D10' },
          { d: 'M110 42C110 20 132 10 160 10C188 10 210 20 210 42C210 62 188 72 160 72C132 72 110 62 110 42Z', fill: furG, stroke: ink, sw: 2.4 },
          // White cheeks and muzzle.
          { d: 'M112 46C120 60 138 70 160 70C182 70 200 60 208 46C198 54 182 52 172 46C168 52 152 52 148 46C138 52 122 54 112 46Z', fill: tip },
          { d: 'M126 18Q140 12 154 14', stroke: '#FFFFFF', sw: 2.4, op: 0.4 },
          // Sleeping eyes.
          { d: 'M132 38Q139 44 146 38', stroke: ink, sw: 2.2 },
          { d: 'M174 38Q181 44 188 38', stroke: ink, sw: 2.2 },
          { d: 'M131 36L128 34M188 36L191 34', stroke: ink, sw: 1.2 },
          { e: [130, 48, 7, 3.4], fill: '#FF7A7A', op: 0.55 },
          { e: [190, 48, 7, 3.4], fill: '#FF7A7A', op: 0.55 },
          { d: 'M156 47Q160 44 164 47Q162 51 160 51Q158 51 156 47Z', fill: '#2B140B' },
          { d: 'M154 55Q157 58 160 55Q163 58 166 55', stroke: ink, sw: 1.3 },
        ], undefined, [{ k: 'sway', a: 1.2, p: 3.4, o: [160, 70] }]),
      ],
    },
    zed(208, 6, 1, 0),
    zed(214, 0, 0.8, 1),
    zed(220, -6, 1.2, 2),
    twinkleStar(30, 16, 6, '#FFF3C4', 1),
    twinkleStar(48, 4, 3.5, '#FFF3C4', 2),
    twinkleStar(292, 12, 5, '#FFF3C4', 3),
  ]);
}

// ================================================================== mushroom grove
function toadstool(cap: [string, string], h: number, w: number, i: number): Node[] {
  const capD = `M${-w} 0C${-w} ${-w * 0.95} ${w} ${-w * 0.95} ${w} 0C${w * 0.6} ${w * 0.16} ${-w * 0.6} ${w * 0.16} ${-w} 0Z`;
  const spots: Node[] = [];
  for (let k = 0; k < 5; k++) {
    const x = -w * 0.62 + k * w * 0.31;
    const y = -w * (0.2 + 0.4 * Math.sin(((k + 0.5) / 5) * Math.PI)) + (k % 2) * w * 0.12;
    spots.push({ e: [x, y, w * (0.1 + rnd(i * 10 + k) * 0.06), w * (0.08 + rnd(i * 10 + k + 1) * 0.04)], fill: '#FFF8EC' });
  }
  return [
    { d: `M${-w * 0.28} ${h}C${-w * 0.3} ${h * 0.4} ${-w * 0.22} 0 ${-w * 0.18} 0H${w * 0.18}C${w * 0.22} 0 ${w * 0.3} ${h * 0.4} ${w * 0.28} ${h}Z`, fill: lin(-w * 0.3, 0, w * 0.3, 0, [0, '#FFF6E6'], [1, '#D8C3A3']), stroke: '#3B2418', sw: 1.8 },
    { d: `M${-w * 0.12} ${h * 0.3}V${h * 0.8}`, stroke: '#FFFFFF', sw: 1.4, op: 0.5 },
    { e: [0, w * 0.02, w * 0.8, w * 0.12], fill: '#E9D2B0', stroke: '#3B2418', sw: 1.2 },
    { d: capD, fill: lin(0, -w * 0.8, 0, w * 0.1, [0, cap[0]], [1, cap[1]]), stroke: '#3B2418', sw: 2 },
    ...spots,
    { d: `M${-w * 0.72} ${-w * 0.28}C${-w * 0.6} ${-w * 0.6} ${-w * 0.3} ${-w * 0.72} ${-w * 0.05} ${-w * 0.74}`, stroke: '#FFFFFF', sw: 2, op: 0.45 },
  ];
}

function frog(): Node[] {
  const skin = lin(0, -18, 0, 12, [0, '#B6F27A'], [1, '#55B03A']);
  return [
    { d: 'M-17 10C-20 -6 -12 -14 0 -14C12 -14 20 -6 17 10Z', fill: skin, stroke: '#1F3D14', sw: 1.8 },
    { c: [-8, -14, 6.5], fill: skin, stroke: '#1F3D14', sw: 1.8 },
    { c: [8, -14, 6.5], fill: skin, stroke: '#1F3D14', sw: 1.8 },
    { d: 'M-11 -14Q-8 -11 -5 -14M5 -14Q8 -11 11 -14', stroke: '#1F3D14', sw: 1.6 },
    { e: [-12, -3, 4, 2.2], fill: '#FF8A9A', op: 0.7 },
    { e: [12, -3, 4, 2.2], fill: '#FF8A9A', op: 0.7 },
    { d: 'M-4 -2Q0 2 4 -2', stroke: '#1F3D14', sw: 1.4 },
    { e: [0, 6, 9, 4], fill: '#E9FFC9', op: 0.8 },
    { e: [-7, -18, 2.4, 1.2], fill: '#FFFFFF', op: 0.6 },
    { d: 'M-17 10C-21 12 -22 8 -18 6M17 10C21 12 22 8 18 6', stroke: '#1F3D14', sw: 1.4, fill: '#7CCB4C' },
  ];
}

function snail(): Node[] {
  return [
    { d: 'M-14 6C-14 2 -10 2 -6 2H10C14 2 16 -4 16 -8C18 -8 20 -4 18 2C17 6 12 8 8 8H-12C-14 8 -14 7 -14 6Z', fill: lin(0, -8, 0, 8, [0, '#FFE2C2'], [1, '#D9A37A']), stroke: '#4A2A14', sw: 1.5 },
    { d: 'M16 -8L18 -15M18 -8L22 -13', stroke: '#4A2A14', sw: 1.2 },
    { c: [18, -15, 1.4], fill: '#4A2A14' },
    { c: [22, -13, 1.4], fill: '#4A2A14' },
    { c: [0, -4, 9], fill: lin(-9, -13, 9, 5, [0, '#FFC6E0'], [1, '#C0558C']), stroke: '#4A2A14', sw: 1.6 },
    { d: 'M0 -4m-5 0a5 5 0 1 0 5 -5a3 3 0 1 0 3 3', stroke: '#4A2A14', sw: 1.1 },
    { e: [-3, -10, 3, 1.4], fill: '#FFFFFF', op: 0.6 },
  ];
}

function vineSide(x: number, dir: 1 | -1, len: number, leafCol: [string, string], seed: number): Node {
  let d = `M${x} 70`;
  const leaves: Node[] = [];
  for (let k = 1; k <= 6; k++) {
    const y = 70 + (len / 6) * k;
    const xx = x + dir * Math.sin(k * 1.3) * 4;
    d += `S${xx + dir * 5} ${y - len / 12} ${xx} ${y}`;
    const ang = dir > 0 ? (k % 2 ? 20 : 150) : k % 2 ? 160 : 30;
    const a = (ang * Math.PI) / 180;
    const lx = xx + Math.cos(a) * 14;
    const ly = y + Math.sin(a) * 14;
    leaves.push({
      d: `M${xx} ${y}Q${(xx + lx) / 2 - Math.sin(a) * 7} ${(y + ly) / 2 + Math.cos(a) * 7} ${lx} ${ly}Q${(xx + lx) / 2 + Math.sin(a) * 7} ${(y + ly) / 2 - Math.cos(a) * 7} ${xx} ${y}Z`,
      fill: lin(xx, y, lx, ly, [0, leafCol[1]], [1, leafCol[0]]),
      stroke: '#1F3D14',
      sw: 1,
    });
  }
  return { a: [{ k: 'sway', a: 1.6, p: 4 + rnd(seed), o: [x, 70], ph: rnd(seed + 1) }], g: [{ d, stroke: '#1F3D14', sw: 4.2 }, { d, stroke: '#4E9A34', sw: 2.6 }, ...leaves] };
}

function mushroomGrove(cap: [string, string], leafCol: [string, string], glow: string): Illo {
  const grass: Node[] = [];
  for (let i = 0; i < 22; i++) {
    const x = 14 + i * 13.6;
    const h = 8 + rnd(i + 70) * 8;
    grass.push({ d: `M${x - 4} 74Q${x - 2} ${74 - h} ${x - 1} ${74 - h - 2}Q${x + 1} ${74 - h * 0.6} ${x + 4} 74Z`, fill: lin(x, 74 - h, x, 74, [0, leafCol[0]], [1, leafCol[1]]), stroke: '#1F3D14', sw: 0.9 });
  }
  return card([
    vineSide(14, 1, 140, leafCol, 3),
    vineSide(306, -1, 120, leafCol, 5),
    // Mossy log along the top edge.
    { d: 'M8 78C6 66 12 62 24 62H296C308 62 314 66 312 78Z', fill: lin(0, 62, 0, 78, [0, '#8A5A3A'], [1, '#4E2F1C']), stroke: '#2B180E', sw: 1.8 },
    { d: 'M12 64C40 56 90 60 130 58C170 56 230 60 308 64', stroke: leafCol[0], sw: 5 },
    { d: 'M40 70H80M150 72H210M240 68H280', stroke: '#2B180E', sw: 1, op: 0.5 },
    ...grass,
    at(64, 22, 1, toadstool(cap, 42, 34, 1), [{ k: 'sway', a: 1.5, p: 3.5, o: [0, 34] }]),
    at(256, 34, 1, toadstool(cap, 30, 26, 2), [{ k: 'sway', a: 1.5, p: 3.1, o: [0, 24], ph: 0.4 }]),
    at(294, 46, 1, toadstool(cap, 18, 15, 3)),
    at(26, 46, 1, toadstool(cap, 18, 13, 4)),
    at(160, 48, 1.75, frog(), [{ k: 'pulse', a: 0.02, p: 2.6, o: [0, 10] }]),
    at(212, 54, 1.35, snail(), [{ k: 'hover', a: 3, p: 6 }]),
    // Small flowers.
    ...[100, 124, 186, 236].map((x, i): Node => at(x, 56, 1.4, [
      { d: 'M0 4V12', stroke: '#3F7A2A', sw: 1.4 },
      ...[0, 72, 144, 216, 288].map((r): Node => ({ e: [0, -3.6, 2.4, 3.6], fill: i % 2 ? '#FFE07A' : '#FFFFFF', stroke: '#3B2418', sw: 0.6, tf: [{ r, o: [0, 0] }] })),
      { c: [0, 0, 2], fill: '#FFB020' },
    ], [{ k: 'sway', a: 6, p: 2.4 + i * 0.3, o: [0, 12] }])),
    ...Array.from({ length: 10 }, (_, i): Node => ({
      c: [20 + rnd(i + 200) * 280, 10 + rnd(i + 201) * 70, 1.6],
      fill: glow,
      glow: 4,
      a: [{ k: 'twinkle', p: 1.6 + rnd(i + 202) * 1.8, ph: rnd(i + 203), min: 0 }, { k: 'hover', a: 6, p: 3 + rnd(i + 204) * 2, ph: rnd(i + 205) }],
    })),
  ]);
}


// ================================================================== stained-glass cathedral
function cathedral(glass: string[], metal: [string, string], leafCol: [string, string]): Illo {
  const LEAD = '#22140A';
  const panes: Node[] = [];
  const cols = 16;
  for (let i = 0; i < cols; i++) {
    const x0 = 14 + i * (292 / cols);
    const w = 292 / cols;
    for (let row = 0; row < 2; row++) {
      const y0 = row ? 50 : 30;
      const h = row ? 22 : 20;
      const cx = x0 + w / 2;
      if (Math.abs(cx - 160) < 28) continue;
      const c = glass[(i * 3 + row * 5) % glass.length];
      panes.push({ r: [x0, y0, w, h], fill: lin(x0, y0, x0 + w, y0 + h, [0, c + 'FF'], [0.5, c + 'CC'], [1, c + '88']), stroke: LEAD, sw: 1.4 });
      // Small diamond lead lines inside each pane.
      panes.push({ d: `M${cx} ${y0}L${x0 + w} ${y0 + h / 2}L${cx} ${y0 + h}L${x0} ${y0 + h / 2}Z`, stroke: LEAD, sw: 0.7, op: 0.8 });
      panes.push({ e: [x0 + w * 0.35, y0 + h * 0.3, w * 0.18, h * 0.12], fill: '#FFFFFF', op: 0.35 });
    }
  }
  const rose: Node[] = [];
  for (let k = 0; k < 8; k++) {
    rose.push({ e: [0, -11, 4.4, 8.5], fill: lin(0, -20, 0, 0, [0, glass[k % glass.length]], [1, glass[(k + 2) % glass.length] + 'AA']), stroke: LEAD, sw: 1.1, tf: [{ r: k * 45, o: [0, 0] }] });
  }
  const lantern = (x: number, len: number, ph: number): Node => ({
    a: [{ k: 'sway', a: 5, p: 3.4, o: [x, 74], ph }],
    g: [
      { d: `M${x} 74V${74 + len}`, stroke: metal[1], sw: 1.4 },
      ...Array.from({ length: Math.floor(len / 6) }, (_, k): Node => ({ e: [x, 77 + k * 6, 1.4, 2.4], stroke: metal[0], sw: 0.8 })),
      { c: [x, 74 + len + 14, 16], fill: rad(x, 74 + len + 14, 16, [0, '#FFC46B88'], [1, '#FF8A3D00']), a: [{ k: 'twinkle', p: 1.3, ph, min: 0.6 }] },
      { d: `M${x - 7} ${74 + len + 4}H${x + 7}L${x + 9} ${74 + len + 8}V${74 + len + 20}L${x + 6} ${74 + len + 25}H${x - 6}L${x - 9} ${74 + len + 20}V${74 + len + 8}Z`, fill: lin(x, 74 + len, x, 74 + len + 25, [0, '#FFF2B0'], [1, '#FF9A3C']), stroke: LEAD, sw: 1.4, glow: 5 },
      { d: `M${x - 9} ${74 + len + 8}H${x + 9}M${x - 9} ${74 + len + 20}H${x + 9}M${x} ${74 + len + 4}V${74 + len + 25}`, stroke: LEAD, sw: 1.2 },
      { d: `M${x - 5} ${74 + len + 4}L${x} ${74 + len - 1}L${x + 5} ${74 + len + 4}Z`, fill: metal[0], stroke: LEAD, sw: 1 },
    ],
  });
  const falling = Array.from({ length: 7 }, (_, i): Node => {
    const x = i % 2 ? 4 + rnd(i + 300) * 16 : 300 + rnd(i + 300) * 16;
    return {
      a: [{ k: 'drift', dx: (i % 2 ? 1 : -1) * 10, dy: 150, p: 6 + rnd(i + 301) * 3, ph: rnd(i + 302) }],
      g: [{ tf: [{ t: [x, 70] }], a: [{ k: 'sway', a: 40, p: 2 + rnd(i) * 1.4, o: [0, 0] }], g: [{ d: 'M0 -6C4 -4 6 0 0 6C-6 0 -4 -4 0 -6Z', fill: leafCol[i % 2], stroke: '#4A1E08', sw: 0.7 }, { d: 'M0 -5V5', stroke: '#4A1E08', sw: 0.5 }] }],
    };
  });
  return card([
    { e: [160, 46, 160, 34], fill: rad(160, 46, 160, [0, '#FFB45A55'], [1, '#FFB45A00']) },
    ...panes,
    // Rose window.
    at(160, 44, 1, [
      { c: [0, 0, 23], fill: '#1A0F08', stroke: LEAD, sw: 1.5 },
      ...rose,
      { c: [0, 0, 5], fill: glass[0], stroke: LEAD, sw: 1.1, glow: 4 },
      { c: [0, 0, 23], stroke: lin(-23, -23, 23, 23, [0, metal[0]], [1, metal[1]]), sw: 3.4 },
    ], [{ k: 'spin', p: 40, o: [0, 0] }]),
    // Gilded frame: outer arch, mullions and base.
    {
      d: 'M10 74V38Q10 24 24 24H126Q146 24 160 2Q174 24 194 24H296Q310 24 310 38V74',
      stroke: LEAD,
      sw: 7,
    },
    {
      d: 'M10 74V38Q10 24 24 24H126Q146 24 160 2Q174 24 194 24H296Q310 24 310 38V74',
      stroke: lin(0, 0, 320, 74, [0, metal[0]], [0.5, metal[1]], [1, metal[0]]),
      sw: 4.4,
    },
    { d: 'M14 37Q14 28 24 28H126', stroke: '#FFFFFF', sw: 1, op: 0.5 },
    { r: [8, 70, 304, 8, 3], fill: lin(0, 70, 0, 78, [0, metal[0]], [1, metal[1]]), stroke: LEAD, sw: 1.4 },
    ...[60, 106, 214, 260].map((x): Node => ({ c: [x, 74, 3], fill: '#B8F0FF', stroke: LEAD, sw: 0.9, glow: 2 })),
    { d: star(160, -2, 5, 2.2), fill: metal[0], stroke: LEAD, sw: 1, glow: 3, a: [{ k: 'pulse', a: 0.15, p: 2.4, o: [160, -2] }] },
    lantern(26, 14, 0),
    lantern(294, 22, 0.5),
    ...falling,
    ...Array.from({ length: 6 }, (_, i) => twinkleStar(24 + rnd(i + 330) * 272, 30 + rnd(i + 331) * 40, 3 + rnd(i + 332) * 2.5, '#FFFFFF', i + 340)),
  ]);
}

// ================================================================== sakura bough + bird
function sakura(petal: [string, string], bark: [string, string], bird: [string, string]): Illo {
  const BARK_INK = '#2A1610';
  const main = 'M-6 46C30 40 60 58 100 50C140 42 170 30 210 36C250 42 280 30 326 22';
  const twigs = ['M60 52C66 40 62 30 70 20', 'M150 40C156 28 166 22 176 18', 'M240 38C246 52 260 60 272 62', 'M100 50C98 62 92 70 86 78', 'M296 28C300 18 308 12 316 8'];
  const down = 'M8 44C2 70 16 100 8 140C4 160 10 176 6 190';
  const flower = (x: number, y: number, r: number, i: number): Node => ({
    a: [{ k: 'sway', a: 4, p: 3 + rnd(i) * 2, o: [x, y], ph: rnd(i + 1) }],
    g: [
      { d: blossom(x, y, r, rnd(i + 2) * 72), fill: rad(x, y, r, [0, petal[1]], [0.45, petal[0]], [1, '#FFFFFF']), stroke: '#B8485E', sw: 0.8 },
      { c: [x, y, r * 0.22], fill: '#FFE08A', stroke: '#B8485E', sw: 0.5 },
      ...[0, 1, 2, 3, 4].map((k): Node => {
        const a = ((k * 72 + rnd(i + 2) * 72 - 90) * Math.PI) / 180;
        return { c: [x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, 0.7], fill: '#B8485E' };
      }),
    ],
  });
  const spots: [number, number, number][] = [
    [22, 42, 9], [44, 48, 7], [70, 20, 10], [64, 34, 7], [96, 46, 8], [86, 76, 8], [124, 44, 9], [176, 18, 10], [162, 28, 7],
    [196, 34, 8], [226, 36, 7], [272, 62, 9], [258, 54, 7], [290, 26, 8], [314, 10, 9], [306, 22, 6], [8, 96, 8], [12, 140, 7], [4, 186, 6],
  ];
  return card([
    { d: main, stroke: BARK_INK, sw: 9 },
    { d: main, stroke: lin(0, 20, 0, 60, [0, bark[0]], [1, bark[1]]), sw: 6 },
    { d: down, stroke: BARK_INK, sw: 6.5 },
    { d: down, stroke: bark[1], sw: 4 },
    ...twigs.map((d): Node => ({ g: [{ d, stroke: BARK_INK, sw: 5 }, { d, stroke: bark[0], sw: 2.6 }] })),
    { d: 'M20 42C50 38 70 52 100 46', stroke: '#FFFFFF', sw: 1.2, op: 0.25 },
    ...spots.map(([x, y, r], i) => flower(x, y, r, i)),
    // Chubby little bird on the branch.
    at(214, 22, 1, [
      { d: 'M14 4L24 0L22 8Z', fill: bird[1], stroke: BARK_INK, sw: 1.2 },
      { e: [0, 0, 15, 13], fill: lin(0, -13, 0, 13, [0, bird[0]], [1, bird[1]]), stroke: BARK_INK, sw: 1.8 },
      { e: [-2, 5, 9, 6.5], fill: '#FFFFFF', op: 0.85 },
      { d: 'M2 -2C8 -6 14 -2 12 4C8 2 4 2 2 -2Z', fill: bird[1], stroke: BARK_INK, sw: 1.2, a: [{ k: 'flap', a: 0.4, p: 0.8, o: [2, 0] }] },
      { c: [-7, -3, 2], fill: BARK_INK, a: [{ k: 'blink', p: 3.6, duty: 0.93 }] },
      { c: [-7.6, -3.7, 0.7], fill: '#FFFFFF' },
      { d: 'M-15 -1L-20 1L-15 3Z', fill: '#FFB020', stroke: BARK_INK, sw: 0.9 },
      { e: [-9, 2, 3, 1.8], fill: '#FF7A9A', op: 0.6 },
      { d: 'M-4 12V16M2 12V16', stroke: BARK_INK, sw: 1.3 },
    ], [{ k: 'bob', a: 1, p: 1.6 }]),
    ...Array.from({ length: 12 }, (_, i): Node => {
      const x = rnd(i + 400) * 320;
      return {
        a: [{ k: 'drift', dx: 40, dy: 170, p: 7 + rnd(i + 401) * 4, ph: rnd(i + 402) }],
        g: [{ tf: [{ t: [x, 30 + rnd(i + 403) * 30] }], a: [{ k: 'spin', p: 2.4 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }], g: [{ d: 'M0 -4C3 -4 4 -1 3 2L0 4L-3 2C-4 -1 -3 -4 0 -4Z', fill: i % 3 ? petal[0] : '#FFFFFF', stroke: '#D06A80', sw: 0.5 }] }],
      };
    }),
  ]);
}

// ================================================================== neon HUD
function neonHud(a: string, b: string): Illo {
  const bracket = (flip: boolean): Node => ({
    tf: flip ? [{ s: [-1, 1], o: [160, 0] }] : undefined,
    g: [
      { d: 'M6 120V60L26 40H96L106 30H140', stroke: a, sw: 2.4, glow: 6 },
      { d: 'M6 120V60L26 40H96L106 30H140', stroke: '#FFFFFF', sw: 0.8 },
      { d: 'M2 132V66L22 46', stroke: b, sw: 1.4, glow: 4, op: 0.9 },
      { d: 'M30 46H90', stroke: a, sw: 4, op: 0.35 },
      ...[0, 1, 2, 3, 4].map((k): Node => ({ r: [32 + k * 11, 52, 7, 3], fill: k < 3 ? a : b, a: [{ k: 'blink', p: 1.6, duty: 0.6, ph: k * 0.17 }] })),
      ...[0, 1, 2, 3, 4, 5].map((k): Node => ({ d: `M6 ${130 + k * 14}V${138 + k * 14}`, stroke: a, sw: 2, op: 0.6, a: [{ k: 'twinkle', p: 1.8, ph: k * 0.15, min: 0.15 }] })),
      { d: 'M14 62H40L46 56', stroke: b, sw: 1, op: 0.8 },
    ],
  });
  return card([
    { r: [0, 66, 320, 10], fill: lin(0, 0, 320, 0, [0, a + '00'], [0.5, a + '55'], [1, a + '00']) },
    { d: RIM, stroke: a, sw: 1.4, glow: 6, op: 0.8 },
    bracket(false),
    bracket(true),
    // Centre plate.
    { d: 'M110 8H210L226 26L210 44H110L94 26Z', fill: lin(0, 8, 0, 44, [0, '#0B0F1E'], [1, '#141A33']), stroke: a, sw: 2, glow: 6 },
    { d: 'M110 8H210L226 26L210 44H110L94 26Z', stroke: '#FFFFFF', sw: 0.6 },
    ...[14, 20, 26, 32, 38].map((y): Node => ({ d: `M104 ${y}H216`, stroke: a, sw: 0.5, op: 0.25 })),
    // Equaliser bars.
    ...Array.from({ length: 13 }, (_, k): Node => ({
      r: [112 + k * 7.4, 18, 4, 18],
      fill: lin(0, 18, 0, 36, [0, b], [1, a]),
      a: [{ k: 'pulse', a: 0.45, p: 0.5 + rnd(k + 500) * 0.6, o: [114 + k * 7.4, 36], ph: rnd(k + 501) }],
    })),
    { d: 'M94 26H70M226 26H250', stroke: a, sw: 1.2, glow: 3 },
    { c: [66, 26, 3], fill: b, glow: 4, a: [{ k: 'blink', p: 1, duty: 0.5 }] },
    { c: [254, 26, 3], fill: b, glow: 4, a: [{ k: 'blink', p: 1, duty: 0.5, ph: 0.5 }] },
    // Glitch slices.
    { r: [140, 50, 60, 3], fill: b, op: 0.9, a: [{ k: 'blink', p: 2.3, duty: 0.08 }, { k: 'hover', a: 20, p: 0.3 }] },
    { r: [60, 34, 30, 2], fill: a, op: 0.9, a: [{ k: 'blink', p: 3.1, duty: 0.06, ph: 0.4 }] },
    // Scanning line along the top edge.
    { r: [10, 69, 40, 2.4, 1.2], fill: '#FFFFFF', glow: 4, a: [{ k: 'drift', dx: 260, dy: 0, p: 2.6 }] },
  ]);
}

// ================================================================== frost + penguin
function frostCap(snow: [string, string], ice: string): Illo {
  const INK = '#24405E';
  let cap = 'M6 78C2 64 10 56 20 58';
  const bumps = [[20, 58], [44, 50], [70, 56], [96, 48], [124, 54], [150, 46], [178, 52], [206, 46], [234, 54], [262, 48], [290, 54], [312, 62]];
  for (let i = 1; i < bumps.length; i++) {
    const [x0, y0] = bumps[i - 1];
    const [x1, y1] = bumps[i];
    cap += `C${x0 + 4} ${Math.min(y0, y1) - 12} ${x1 - 4} ${Math.min(y0, y1) - 12} ${x1} ${y1}`;
  }
  cap += 'C318 66 316 76 314 80Z';
  const icicles: Node[] = [];
  for (let i = 0; i < 18; i++) {
    const x = 18 + i * 16.5 + (rnd(i + 600) - 0.5) * 6;
    const len = 10 + rnd(i + 601) * (Math.abs(x - 60) < 40 ? 10 : 26);
    icicles.push({ d: `M${x - 4} 76L${x} ${76 + len}L${x + 4} 76Z`, fill: lin(x, 76, x, 76 + len, [0, '#FFFFFF'], [1, ice]), stroke: INK, sw: 1 });
    icicles.push({ d: `M${x - 1.6} 78L${x - 0.4} ${76 + len * 0.7}`, stroke: '#FFFFFF', sw: 0.8, op: 0.8 });
    if (i % 3 === 0) icicles.push({ c: [x, 78 + len, 1.6], fill: ice, a: [{ k: 'drift', dx: 0, dy: 40, p: 2.4 + rnd(i) * 2, ph: rnd(i + 3) }] });
  }
  const penguin: Node[] = [
    { e: [0, 4, 16, 19], fill: lin(-16, 0, 16, 0, [0, '#2A3550'], [1, '#121829']), stroke: '#0A0F1C', sw: 1.8 },
    { e: [0, 8, 10.5, 13.5], fill: '#FFFFFF' },
    { c: [-5, -4, 2.3], fill: '#0A0F1C', a: [{ k: 'blink', p: 3, duty: 0.92 }] },
    { c: [5, -4, 2.3], fill: '#0A0F1C', a: [{ k: 'blink', p: 3, duty: 0.92 }] },
    { c: [-4.3, -4.8, 0.8], fill: '#FFFFFF' },
    { c: [5.7, -4.8, 0.8], fill: '#FFFFFF' },
    { d: 'M-3.5 0L0 4L3.5 0Z', fill: '#FFA62B', stroke: '#8A4A00', sw: 0.8 },
    { e: [-8.5, 2, 2.6, 1.6], fill: '#FF8AA8', op: 0.7 },
    { e: [8.5, 2, 2.6, 1.6], fill: '#FF8AA8', op: 0.7 },
    { d: 'M-15 2C-22 8 -22 14 -17 16', stroke: '#0A0F1C', sw: 3.4, a: [{ k: 'sway', a: 14, p: 1.4, o: [-15, 2] }] },
    { d: 'M15 2C22 8 22 14 17 16', stroke: '#0A0F1C', sw: 3.4 },
    { e: [-6, 22, 5, 2.4], fill: '#FFA62B', stroke: '#8A4A00', sw: 0.8 },
    { e: [6, 22, 5, 2.4], fill: '#FFA62B', stroke: '#8A4A00', sw: 0.8 },
    // Little scarf.
    { d: 'M-12 -10Q0 -5 12 -10L12 -6Q0 -1 -12 -6Z', fill: '#FF4D6D', stroke: '#7A1028', sw: 0.9 },
    { d: 'M7 -6L10 6L5 5Z', fill: '#FF4D6D', stroke: '#7A1028', sw: 0.9 },
    { e: [-5, -12, 5, 2.4], fill: '#FFFFFF', op: 0.2 },
  ];
  return card([
    ...icicles,
    { d: cap, fill: lin(0, 36, 0, 80, [0, snow[0]], [1, snow[1]]), stroke: INK, sw: 2 },
    { d: 'M24 56C34 46 44 46 52 50M100 46C110 40 120 42 128 50M206 44C216 38 226 40 234 50', stroke: '#FFFFFF', sw: 2.4 },
    ...[40, 110, 190, 270].map((x, i): Node => ({ e: [x, 68, 14, 3], fill: ice, op: 0.35 + (i % 2) * 0.1 })),
    at(246, 28, 1.1, penguin, [{ k: 'sway', a: 3, p: 2.2, o: [0, 22] }]),
    // Tiny snowman.
    at(72, 38, 1, [
      { c: [0, 6, 9], fill: '#FFFFFF', stroke: INK, sw: 1.4 },
      { c: [0, -7, 6.5], fill: '#FFFFFF', stroke: INK, sw: 1.4 },
      { c: [-2.2, -8, 1], fill: INK },
      { c: [2.2, -8, 1], fill: INK },
      { d: 'M0 -6L5 -5L0 -4.4Z', fill: '#FF8A2B' },
      { d: 'M-6 -13H6L4 -21H-4Z', fill: '#2A3550', stroke: '#0A0F1C', sw: 1 },
      { d: 'M-8 -13H8', stroke: '#0A0F1C', sw: 1.8 },
      { c: [0, 3, 1], fill: INK },
      { c: [0, 7, 1], fill: INK },
    ]),
    ...Array.from({ length: 16 }, (_, i): Node => ({
      a: [{ k: 'drift', dx: 10, dy: 200, p: 6 + rnd(i + 700) * 5, ph: rnd(i + 701) }],
      g: [{ tf: [{ t: [rnd(i + 702) * 320, -6] }], g: [{ c: [0, 0, 1 + rnd(i + 703) * 1.8], fill: '#FFFFFF', op: 0.9 }] }],
    })),
    ...Array.from({ length: 4 }, (_, i) => twinkleStar(30 + i * 84 + rnd(i + 710) * 30, 12 + rnd(i + 711) * 20, 4, '#DFF4FF', i + 720)),
  ]);
}

// ================================================================== cloud bunnies
function cloudBunnies(cloud: [string, string], fur: string, moon: string): Illo {
  const INK = '#5A4A7A';
  const puffs: [number, number, number][] = [[18, 62, 16], [42, 52, 20], [72, 58, 18], [98, 50, 22], [128, 58, 18], [156, 48, 24], [186, 56, 18], [214, 50, 22], [244, 58, 18], [270, 50, 20], [298, 60, 18]];
  const bunny = (x: number, y: number, flip: boolean, i: number): Node => ({
    tf: [{ t: [x, y] }, ...(flip ? [{ s: [-1, 1] as [number, number] }] : [])],
    a: [{ k: 'bob', a: 1.5, p: 2.6, ph: i * 0.4 }],
    g: [
      { g: [{ e: [-6, -24, 4.5, 13], fill: fur, stroke: INK, sw: 1.6 }, { e: [-6, -24, 2, 9], fill: '#FFC2D6' }], a: [{ k: 'sway', a: 6, p: 2.2, o: [-6, -12], ph: i * 0.3 }] },
      { g: [{ e: [6, -26, 4.5, 13], fill: fur, stroke: INK, sw: 1.6, tf: [{ r: 18, o: [6, -14] }] }, { e: [6, -26, 2, 9], fill: '#FFC2D6', tf: [{ r: 18, o: [6, -14] }] }] },
      { e: [0, 0, 14, 12], fill: fur, stroke: INK, sw: 1.8 },
      { c: [-5, -1, 1.9], fill: INK, a: [{ k: 'blink', p: 3.2, duty: 0.92, ph: i * 0.3 }] },
      { c: [5, -1, 1.9], fill: INK, a: [{ k: 'blink', p: 3.2, duty: 0.92, ph: i * 0.3 }] },
      { c: [-4.4, -1.7, 0.7], fill: '#FFFFFF' },
      { c: [5.6, -1.7, 0.7], fill: '#FFFFFF' },
      { d: 'M-1.4 2.4H1.4L0 3.8Z', fill: '#FF7AA8' },
      { d: 'M-2.4 5Q0 6.8 0 4.6Q0 6.8 2.4 5', stroke: INK, sw: 0.9 },
      { e: [-9, 4, 3, 1.8], fill: '#FF9AC0', op: 0.7 },
      { e: [9, 4, 3, 1.8], fill: '#FF9AC0', op: 0.7 },
      // Paws over the cloud.
      { e: [-7, 11, 4, 3], fill: fur, stroke: INK, sw: 1.2 },
      { e: [7, 11, 4, 3], fill: fur, stroke: INK, sw: 1.2 },
    ],
  });
  return card([
    // Moon and stars behind.
    at(282, 20, 1, [
      { c: [0, 0, 22], fill: rad(0, 0, 22, [0, moon + '55'], [1, moon + '00']) },
      { d: 'M6 -14A14 14 0 1 0 6 14A16 16 0 0 1 6 -14Z', fill: lin(-14, -14, 14, 14, [0, '#FFFFFF'], [1, moon]), stroke: INK, sw: 1.4 },
      { c: [-5, 3, 1.6], fill: moon, op: 0.6 },
    ], [{ k: 'sway', a: 4, p: 5, o: [0, 0] }]),
    // Hanging star garland on the left.
    { d: 'M14 64Q50 84 92 68', stroke: INK, sw: 0.9, op: 0.7 },
    ...[[30, 74], [52, 78], [74, 74]].map(([x, y], i): Node => ({ a: [{ k: 'sway', a: 10, p: 2 + i * 0.3, o: [x, y - 6] }], g: [{ d: `M${x} ${y - 6}V${y - 2}`, stroke: INK, sw: 0.6 }, { d: star(x, y + 3, 5, 2.2), fill: '#FFE07A', stroke: INK, sw: 0.8 }] })),
    
    ...puffs.map(([x, y, r]): Node => ({ c: [x, y, r], fill: lin(0, y - r, 0, y + r, [0, cloud[0]], [1, cloud[1]]), stroke: INK, sw: 1.6 })),
    ...puffs.map(([x, y, r]): Node => ({ c: [x, y + 1, r - 1.4], fill: lin(0, y - r, 0, y + r, [0, cloud[0]], [1, cloud[1]]) })),
    { r: [6, 62, 308, 16, 8], fill: cloud[1] },
    bunny(98, 22, false, 0),
    bunny(214, 20, true, 1),
    ...puffs.map(([x, y, r]): Node => ({ d: `M${x - r * 0.6} ${y - r * 0.4}Q${x - r * 0.2} ${y - r * 0.8} ${x + r * 0.3} ${y - r * 0.7}`, stroke: '#FFFFFF', sw: 2, op: 0.8 })),
    ...Array.from({ length: 8 }, (_, i) => twinkleStar(14 + rnd(i + 800) * 250, 4 + rnd(i + 801) * 26, 3 + rnd(i + 802) * 3, i % 2 ? '#FFE07A' : '#FFFFFF', i + 810)),
  ]);
}

// ================================================================== black cat + coffee
function deskCat(fur: [string, string], eye: string, mug: string): Illo {
  const INK = '#07070C';
  const furG = lin(0, 20, 0, 80, [0, fur[0]], [1, fur[1]]);
  const eyeOpen = (x: number): Node[] => [
    { e: [x, 36, 6.4, 6.8], fill: rad(x, 36, 7, [0, '#FFFFFF'], [0.3, eye], [1, eye]), stroke: INK, sw: 1 },
    { e: [x, 36.5, 1.7, 5.4], fill: INK },
    { c: [x - 2.2, 33.6, 1.5], fill: '#FFFFFF' },
  ];
  return card([
    // Tail hanging down the left side.
    { a: [{ k: 'sway', a: 6, p: 3, o: [22, 66] }], g: [
      { d: 'M28 62C10 80 4 110 8 140C10 156 22 160 26 150C22 146 16 146 16 136C14 110 20 90 38 70Z', fill: furG, stroke: INK, sw: 2 },
      { d: 'M14 120C14 104 18 90 26 80', stroke: '#FFFFFF', sw: 1.4, op: 0.18 },
    ] },
    // Body loaf.
    { a: [{ k: 'pulse', a: 0.012, p: 3.6, o: [150, 80] }], g: [
      { d: 'M20 80C16 54 40 40 76 40H200C226 40 238 56 236 80Z', fill: furG, stroke: INK, sw: 2.4 },
      { d: 'M23 70C21 54 42 43 76 43H170', stroke: fur[0] === '#2A2A38' ? '#7A7AA8' : '#FFFFFF', sw: 1.6, op: 0.7 },
      { d: 'M50 48C70 44 100 44 120 45', stroke: '#FFFFFF', sw: 2.4, op: 0.14 },
      // Paws over the edge.
      { d: 'M176 66C174 82 178 90 188 90C198 90 202 82 200 66Z', fill: furG, stroke: INK, sw: 2 },
      { d: 'M184 83V89M192 83V89', stroke: '#3A3A4A', sw: 1.1 },
      { d: 'M206 66C204 82 208 90 218 90C228 90 232 82 230 66Z', fill: furG, stroke: INK, sw: 2 },
      { d: 'M214 83V89M222 83V89', stroke: '#3A3A4A', sw: 1.1 },
    ] },
    // Head (right side, looking at you). Ears twitch.
    { g: [
      { d: 'M170 22L164 -6C176 -2 186 6 190 14Z', fill: furG, stroke: INK, sw: 2.2, a: [{ k: 'sway', a: 6, p: 4.2, o: [178, 18] }] },
      { d: 'M170 16L168 2C175 5 180 9 183 14Z', fill: '#FF9AB4', op: 0.8, a: [{ k: 'sway', a: 6, p: 4.2, o: [178, 18] }] },
      { d: 'M238 22L244 -6C232 -2 222 6 218 14Z', fill: furG, stroke: INK, sw: 2.2 },
      { d: 'M238 16L240 2C233 5 228 9 225 14Z', fill: '#FF9AB4', op: 0.8 },
      { d: 'M160 40C160 18 180 8 204 8C228 8 248 18 248 40C248 60 228 70 204 70C180 70 160 60 160 40Z', fill: furG, stroke: INK, sw: 2.4 },
      { d: 'M163 34C166 20 182 11 204 11C226 11 242 20 245 34', stroke: fur[0] === '#2A2A38' ? '#7A7AA8' : '#FFFFFF', sw: 1.6, op: 0.7 },
      { a: [{ k: 'blink', p: 4, duty: 0.94 }], g: [...eyeOpen(188), ...eyeOpen(220)] },
      { a: [{ k: 'blink', p: 4, duty: 0.06, ph: 0.06 }], g: [{ d: 'M182 37Q188 41 194 37M214 37Q220 41 226 37', stroke: eye, sw: 2 }] },
      { d: 'M201 48H207L204 51Z', fill: '#FF9AB4', stroke: INK, sw: 0.7 },
      { d: 'M199 54Q201.5 57 204 54Q206.5 57 209 54', stroke: '#9A9AB0', sw: 1.1 },
      { d: 'M174 50L156 47M174 54L156 56M234 50L252 47M234 54L252 56', stroke: '#C8C8DA', sw: 0.8, op: 0.8 },
      { e: [180, 52, 5, 2.6], fill: '#FF7AA8', op: 0.35 },
      { e: [228, 52, 5, 2.6], fill: '#FF7AA8', op: 0.35 },
      // Collar with a tag.
      { d: 'M176 66Q204 76 232 66', stroke: '#E23A5A', sw: 3.4 },
      { c: [204, 75, 4], fill: '#FFD54A', stroke: INK, sw: 1, a: [{ k: 'sway', a: 12, p: 2, o: [204, 71] }] },
    ] },
    // Coffee mug on the right corner, steam rising.
    at(282, 52, 1, [
      { d: 'M14 -6C24 -6 24 10 12 10', stroke: INK, sw: 5 },
      { d: 'M14 -6C24 -6 24 10 12 10', stroke: mug, sw: 2.6 },
      { d: 'M-14 -14H14L12 18Q12 22 8 22H-8Q-12 22 -12 18Z', fill: lin(-14, 0, 14, 0, [0, '#FFFFFF'], [1, mug]), stroke: INK, sw: 2 },
      { e: [0, -14, 14, 3.4], fill: '#5A3218', stroke: INK, sw: 1.4 },
      { d: 'M-6 0L-2 4L-6 8M0 8H6', stroke: INK, sw: 1.6 },
      { d: 'M-10 -8V14', stroke: '#FFFFFF', sw: 1.6, op: 0.6 },
    ]),
    ...[0, 1, 2].map((i): Node => ({
      a: [{ k: 'drift', dx: 0, dy: -30, p: 2.6, ph: i / 3 }],
      g: [{ d: `M${276 + i * 6} 34C${272 + i * 6} 28 ${282 + i * 6} 24 ${278 + i * 6} 18`, stroke: '#FFFFFF', sw: 2, op: 0.7, a: [{ k: 'sway', a: 10, p: 1.4, o: [278 + i * 6, 34] }] }],
    })),
    // Floating code glyphs.
    ...['M-4 -4L-8 0L-4 4M4 -4L8 0L4 4', 'M-3 -5L3 5', 'M-4 -5Q-7 0 -4 5M4 -5Q7 0 4 5'].map((d, i): Node => ({
      a: [{ k: 'drift', dx: 6, dy: -24, p: 4, ph: i / 3 }],
      g: [{ tf: [{ t: [96 + i * 26, 30] }], g: [{ d, stroke: eye, sw: 1.6, glow: 3 }] }],
    })),
  ]);
}

export const CARDS: Record<string, Illo> = {
  bone_throne: skullCrown(['#FF2A2A', '#FF7A1A', '#FFE27A'], '#FF2B2B', '#FF5A6E', ['#E9E2D6', '#8E867A']),
  bone_throne_soul: skullCrown(['#1FA7FF', '#4FE3FF', '#E6FFFF'], '#39E6FF', '#5ADFFF', ['#DCE6EE', '#6E7C88']),
  bone_throne_venom: skullCrown(['#46C21A', '#9BFF3A', '#F2FFB0'], '#9BFF3A', '#7CFF6A', ['#E2E8D6', '#78806A']),
  nap_fox: sleepyFox(['#FFB46A', '#EE7F2C'], '#FFF4E6', FOX_INK),
  nap_fox_arctic: sleepyFox(['#FFFFFF', '#C9D6E6'], '#F4F8FF', '#33425A'),
  nap_fox_midnight: sleepyFox(['#5A4A8A', '#2C2350'], '#C9BDFF', '#140E2A'),
  mushroom_grove: mushroomGrove(['#FF5A4E', '#B3121F'], ['#8EDB5A', '#3F8F2A'], '#E8FF7A'),
  mushroom_grove_glow: mushroomGrove(['#6AE3FF', '#1F5FD0'], ['#5AD8B0', '#1F7A66'], '#7AF7FF'),
  cathedral: cathedral(['#FF9A2B', '#E2362F', '#2FB5A8', '#7A4FE0', '#FFD54A'], ['#FFE9A8', '#B07A1E'], ['#F08A24', '#C2401A']),
  cathedral_moon: cathedral(['#5AA8FF', '#8B7CFF', '#2FD5C8', '#D7E6FF', '#3A5BD9'], ['#F2F6FF', '#8A96B0'], ['#B8C8FF', '#7A8AD0']),
  sakura_bough: sakura(['#FFC2D4', '#FF7AA2'], ['#7A4A36', '#4A2A1E'], ['#FFE0EA', '#FF9AB8']),
  sakura_night: sakura(['#E8D2FF', '#B07AFF'], ['#3E3550', '#241E33'], ['#D8F0FF', '#7AB8FF']),
  neon_hud: neonHud('#22E6FF', '#FF3DB8'),
  neon_hud_toxic: neonHud('#9BFF3A', '#FFE03A'),
  frost_cap: frostCap(['#FFFFFF', '#CFE6FF'], '#8FD3FF'),
  cloud_bunnies: cloudBunnies(['#FFFFFF', '#E6DBFF'], '#FFFFFF', '#FFE79A'),
  cloud_bunnies_peach: cloudBunnies(['#FFF6EE', '#FFD8C2'], '#FFF3E6', '#FFD07A'),
  desk_cat: deskCat(['#2A2A38', '#111118'], '#7CFF8A', '#FF6A5A'),
  desk_cat_ginger: deskCat(['#FFB46A', '#D86A1E'], '#4ADFFF', '#5A8CFF'),
};
