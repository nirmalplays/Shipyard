// Namecards: gacha-style slanted name cards with an original grown-up anime heroine (not chibi) reaching toward the
// name, a painterly background and a thin white border, over a soft out-of-focus copy of the scene.
// One shared figure (three-quarter view, facing the name on the left) dressed three ways:
//   shutter_rush  silver hair, red glasses, frilled headband, aiming a twin-lens retro camera
//   golden_stroke pink twin-tails with red bows, sweeping a gold paint arc with a calligraphy brush
//   neon_tag      blonde braids, pink cat-ear cap and hoodie, tagging teal paint with a spray can
import { Illo, lin, Node, rad, rnd, sparkle } from './kit';

const INK = '#2A1424';

interface Look {
  hair: [string, string, string]; // light, mid, deep
  hairTip?: string; // ends fade to this
  shine: string;
  iris: [string, string]; // top, low
  skin?: [string, string, string]; // base, shade, deep
  lip: string;
  coat: [string, string]; // main, shade
  trim: string;
  collar: string;
  glasses?: string;
  head: 'frill' | 'bows' | 'catcap';
  tails: 'pony' | 'twin' | 'braids';
  prop: 'camera' | 'brush' | 'spray';
  smile?: boolean;
}

const cel = (d: string, fill: Node['fill'], sw: number, g: Node[] = []): Node => ({ d, fill, stroke: INK, sw, clip: d, g });

// ------------------------------------------------------------------ face parts (local units; head ~100 tall)
/** Almond eye, outer corner to the right (+x). The figure faces left, so the near eye uses side 1, the far eye -1. */
function eye(L: Look, x: number, y: number, sx: number, sy: number): Node {
  const sclera = 'M-11 1C-6 -7 7 -8 12 -2C9 5 2 8 -3 8C-7 7 -10 4 -11 1Z';
  return {
    tf: [{ t: [x, y] }, { s: [sx, sy] }],
    g: [
      cel(sclera, '#FFF8FB', 0.6, [
        { e: [-1.6, 1.2, 6.4, 7.6], fill: lin(0, -6, 0, 9, [0, L.iris[0]], [0.55, L.iris[1]], [1, '#FFE3EE']), stroke: INK, sw: 0.7 },
        { e: [-1.8, 1.6, 2.6, 3.8], fill: '#1A0A14' },
        { e: [-1.6, 6, 3.6, 1.6], fill: '#FFFFFF', op: 0.35 },
        { d: 'M-12 -8H14V1.2C6 -2 -4 -2 -12 2.4Z', fill: '#3A1830', op: 0.3 },
        { c: [0.6, -1.6, 1.9], fill: '#FFFFFF' },
        { c: [-4.2, 4.4, 0.9], fill: '#FFFFFF', op: 0.9 },
      ]),
      // sharp upper liner with a wing, a soft lower lash
      { d: 'M-12.4 1.8C-7.5 -8.8 8 -9.8 13.2 -2.6L17.6 -7.2L14.8 -0.2C9 -5.6 -5 -6.2 -10.6 3.2Z', fill: INK },
      { d: 'M-6 7.6Q3 8.8 10.4 3.4', stroke: INK, sw: 0.9, op: 0.8 },
      { d: 'M10.4 3.4L13 4.6', stroke: INK, sw: 0.7, op: 0.7 },
      { d: 'M-2 -11Q5 -13 11 -9.6', stroke: INK, sw: 0.5, op: 0.3 },
    ],
  };
}

/** Strands from the crown down to the given tips (listed right to left), as one closed path. */
function bangs(left: [number, number], right: [number, number], crown: number, tips: [number, number][], notch: number) {
  let d = `M${left[0]} ${left[1]}C${left[0] - 6} ${crown + 26} -22 ${crown} 2 ${crown}C26 ${crown} ${right[0] + 8} ${crown + 22} ${right[0]} ${right[1]}`;
  let p: [number, number] = right;
  for (let i = 0; i < tips.length; i++) {
    const t = tips[i];
    d += `Q${p[0] - 1} ${t[1] - 6} ${t[0]} ${t[1]}`;
    const n: [number, number] = i < tips.length - 1 ? [(t[0] + tips[i + 1][0]) / 2, notch + rnd(i + 3) * 6] : left;
    d += `Q${t[0] - 1} ${n[1] + 4} ${n[0]} ${n[1]}`;
    p = n;
  }
  return d + 'Z';
}

const FACE = 'M-25 -38C-32 -24 -34 -8 -30.5 6C-27.5 18 -16 32 -6 41.5C-4 43.2 -1.6 43.2 0.6 41.4C10 33 17 25 21 17C26.5 9 29 -6 28.4 -24C27.6 -42 12 -51 -5 -50.4C-15 -50 -22 -45.6 -25 -38Z';

function backHair(L: Look): Node[] {
  const hairFill = lin(0, -70, 0, 60, [0, L.hair[0]], [0.45, L.hair[1]], [1, L.hairTip ?? L.hair[2]]);
  return [
    // back hair mass
    cel('M-40 -24C-48 -62 -16 -80 6 -78C36 -76 52 -52 45 -20C48 8 50 40 48 70L40 62L42 84L32 70L26 92L18 74L-24 74L-30 90L-34 70L-42 80C-46 40 -45 2 -40 -24Z', hairFill, 1.6, [
      { d: 'M-50 10C-20 22 20 22 50 6V100H-50Z', fill: L.hair[2], op: 0.55 },
      { d: 'M-50 44C-20 54 20 54 50 40V100H-50Z', fill: L.hairTip ?? L.hair[2], op: 0.5 },
      { d: 'M40 -40C46 -10 46 30 42 60', stroke: L.shine, sw: 1.4, op: 0.5 },
    ]),
  ];
}

function head(L: Look, seed: number): Node[] {
  const sk = L.skin ?? ['#FFEDE6', '#F4C2B6', '#DE958C'];
  const hairFill = lin(0, -70, 0, 60, [0, L.hair[0]], [0.45, L.hair[1]], [1, L.hairTip ?? L.hair[2]]);
  const tipsFront: [number, number][] = [[33, 6], [24, -12], [15, -14], [6, -19], [-3, -12], [-12, -21], [-21, -12], [-33, 4]];
  const BANG = bangs([-38, -2], [37, 10], -66, tipsFront, -34);
  const blinkP = 4.2 + rnd(seed) * 1.4;
  const out: Node[] = [
    // neck
    cel('M-5 30C-5 42 -8 52 -15 60H19C12 52 10 42 11 24Z', sk[0], 1.3, [
      { d: 'M-14 26Q2 48 16 22V44H-14Z', fill: sk[1] },
      { d: 'M-14 30C-4 44 4 44 16 24V36C6 46 -6 46 -14 38Z', fill: sk[2], op: 0.55 },
    ]),
    // face with cel shade on the near side and under the bangs
    cel(FACE, sk[0], 1.8, [
      { d: BANG, fill: sk[1], tf: [{ t: [-2, 7] }] },
      { d: BANG, fill: sk[2], op: 0.4, tf: [{ t: [-1, 3.5] }] },
      { d: 'M28.4 -24C29 -6 26.5 9 21 18C13 31 4 39 -2 40C9 30 18 18 21 2C23 -10 23 -18 21 -26Z', fill: sk[1], op: 0.7 },
      { d: 'M-8 38C-3 39.6 2 39 6 36', stroke: sk[2], sw: 0.7, op: 0.5 },
    ]),
    { e: [-20, 15, 4.4, 2], fill: '#FF8FA8', op: 0.3 },
    { e: [11, 15, 5, 2.2], fill: '#FF8FA8', op: 0.3 },
    // eyes (blink now and then)
    {
      a: [{ k: 'blink', p: blinkP, duty: 0.96, ph: 0.4 - 7.3 / blinkP }],
      g: [eye(L, -21, 2, -0.84, 1.02), eye(L, 9, 1, 1.02, 1.04)],
    },
    {
      a: [{ k: 'blink', p: blinkP, duty: 0.04, ph: 0.4 - 7.3 / blinkP + 0.96 }],
      g: [
        { d: 'M-27 4Q-20 8 -14 4', stroke: INK, sw: 1.6 },
        { d: 'M-3 4Q9 9 21 2', stroke: INK, sw: 2 },
      ],
    },
    // brows, nose, mouth
    { d: 'M-28 -13Q-22 -16.6 -15 -15', stroke: L.hair[2], sw: 1.1 },
    { d: 'M-1 -15.6Q9 -19 20 -14', stroke: L.hair[2], sw: 1.2 },
    { d: 'M-9.4 12L-11.8 17.4L-8.8 17.8Z', fill: sk[1], op: 0.6 },
    { d: 'M-10 11L-13 18L-9.4 18.6', stroke: sk[2], sw: 1 },
    L.smile
      ? { d: 'M-17 26Q-10 33 -2 26Q-9 28 -17 26Z', fill: '#B8344F', stroke: INK, sw: 0.9 }
      : { d: 'M-16 27.4Q-10 29.6 -3.4 26.8Q-2 26 -1.2 24.8', stroke: '#9E2E48', sw: 1.2 },
    L.smile ? { d: 'M-14.4 27Q-9.6 28.6 -4.6 27.2L-5.4 28.4Q-10 29.6 -13.6 28.2Z', fill: '#FFFFFF' } : { d: 'M-13 28.8Q-10 30.6 -6.4 28.8', stroke: L.lip, sw: 1.4, op: 0.8 },
  ];
  if (L.glasses)
    out.push(
      { d: 'M-30 -4H-12Q-10 -4 -10.6 -2L-12 8Q-12.6 10 -15 10H-27Q-30 10 -30.4 7Z', stroke: L.glasses, sw: 1.4, fill: 'none' },
      { d: 'M-30 -4H-12Q-10 -4 -10.6 -2L-12 8Q-12.6 10 -15 10H-27Q-30 10 -30.4 7Z', fill: '#FFFFFF', op: 0.08 },
      { d: 'M-3 -4H21Q23 -4 22.6 -2L21 9Q20.6 11 18 11H2Q-1 11 -1.4 8Z', stroke: L.glasses, sw: 1.6, fill: 'none' },
      { d: 'M-10.6 -2L-1.6 -2M22.6 -3L28 -6', stroke: L.glasses, sw: 1.3 },
      { d: 'M2 -2L8 -2M4 0L12 -2', stroke: '#FFFFFF', sw: 0.8, op: 0.7 },
    );
  // front hair: bangs, a long lock down each side
  out.push(
    cel('M-36 -10C-46 8 -46 30 -40 50L-38 40L-34 60C-32 44 -29 30 -27 16C-26 4 -30 -4 -36 -10Z', hairFill, 1.4, [{ d: 'M-36 -6C-38 12 -37 30 -35 48', stroke: L.shine, sw: 1.2, op: 0.6 }]),
    cel('M34 -12C46 8 46 34 42 56L38 46L36 66C33 50 31 34 30 18C29 6 30 -4 34 -12Z', hairFill, 1.4, [{ d: 'M38 -6C42 14 42 34 40 50', stroke: L.hair[2], sw: 1, op: 0.5 }]),
    cel(BANG, hairFill, 1.7, [
      { d: 'M-50 -36C-26 -44 20 -46 50 -34V20H-50Z', fill: L.hair[2], op: 0.38 },
      { d: 'M-30 -50Q0 -66 32 -48L30 -42Q0 -58 -28 -44Z', fill: L.shine, op: 0.9 },
      { d: 'M-40 -40Q-20 -70 20 -70', stroke: L.shine, sw: 2.4, op: 0.7 },
      ...(L.head === 'catcap' ? [{ d: 'M-50 -40C-30 -46 30 -46 52 -40V-27C30 -33 -30 -33 -50 -27Z', fill: '#000000', op: 0.3 } as Node] : []),
      { d: 'M8 -60Q10 -40 11 -14M-6 -60Q-4 -40 -1 -20M22 -54Q24 -36 21 -18M-20 -52Q-22 -36 -20 -19', stroke: L.hair[2], sw: 0.7, op: 0.45 },
    ]),
  );
  out.push(
    { a: [{ k: 'sway', a: 6, p: 2.4, o: [4, -34], ph: seed }], g: [cel('M4 -34C8 -24 6 -12 -2 -4C2 -14 2 -24 0 -32Z', hairFill, 1.1)] },
    { a: [{ k: 'sway', a: 8, p: 2.9, o: [-28, -30], ph: seed + 0.5 }], g: [cel('M-28 -30C-36 -18 -38 -2 -34 10C-32 -2 -30 -16 -24 -28Z', hairFill, 1.1)] },
  );
  // headwear
  if (L.head === 'frill')
    out.push(
      cel('M-34 -52C-18 -70 18 -72 38 -54L34 -46C16 -62 -16 -62 -30 -44Z', '#FFFFFF', 1.4, [{ d: 'M-40 -48C-20 -60 20 -62 42 -50V-40H-40Z', fill: '#E4DDE8' }]),
      ...[-28, -16, -3, 10, 23, 33].map((x, i): Node => ({ c: [x, -58 - Math.sin((i / 5) * Math.PI) * 8, 4.6], fill: '#FFFFFF', stroke: INK, sw: 1.1 })),
      cel('M-6 -64L2 -60L10 -64L8 -54L2 -56L-4 -54Z', '#D63A55', 1.1),
    );
  if (L.head === 'bows')
    out.push(
      ...([[-34, -40, -18], [36, -44, 20]] as const).map(([x, y, r]): Node => ({
        tf: [{ t: [x, y] }, { r }],
        a: [{ k: 'sway', a: 4, p: 2.6, o: [0, 0], ph: rnd(x) }],
        g: [
          cel('M0 0C-8 -12 -18 -10 -16 0C-18 10 -8 12 0 0Z', '#E0304E', 1.2, [{ d: 'M-16 2C-10 4 -4 3 0 0V8H-16Z', fill: '#A81E3A' }]),
          cel('M0 0C8 -12 18 -10 16 0C18 10 8 12 0 0Z', '#E0304E', 1.2, [{ d: 'M16 2C10 4 4 3 0 0V8H16Z', fill: '#A81E3A' }]),
          { c: [0, 0, 3.2], fill: '#F8C044', stroke: INK, sw: 1 },
        ],
      })),
    );
  if (L.head === 'catcap')
    out.push(
      cel('M-40 -40C-40 -74 40 -78 42 -42C30 -50 -28 -50 -40 -40Z', lin(0, -76, 0, -40, [0, '#FFB3D6'], [1, '#FF6FB0']), 1.6, [{ d: 'M-30 -66Q2 -78 34 -64', stroke: '#FFFFFF', sw: 2, op: 0.6 }]),
      cel('M-46 -37C-30 -50 30 -50 48 -41L48 -35C30 -44 -30 -44 -47 -31Z', '#FFFFFF', 1.3, [{ d: 'M-56 -32C-32 -41 30 -41 56 -36V-26H-56Z', fill: '#D8CFE4' }]),
      cel('M-30 -64L-36 -88L-14 -72Z', '#FF6FB0', 1.4, [{ d: 'M-30 -70L-33 -82L-21 -73Z', fill: '#FFE1EF' }]),
      cel('M20 -74L36 -92L38 -66Z', '#FF6FB0', 1.4, [{ d: 'M25 -74L34 -85L35 -70Z', fill: '#FFE1EF' }]),
      { d: heartPath(6, -62, 4), fill: '#FFFFFF', stroke: INK, sw: 0.9 },
    );
  return out;
}

function heartPath(cx: number, cy: number, s: number) {
  return `M${cx} ${cy + s}C${cx - s * 2} ${cy - s * 0.4} ${cx - s * 0.9} ${cy - s * 1.8} ${cx} ${cy - s * 0.6}C${cx + s * 0.9} ${cy - s * 1.8} ${cx + s * 2} ${cy - s * 0.4} ${cx} ${cy + s}Z`;
}

/** Long hair behind: a ponytail flowing back, twin-tails, or two braids. Swaying. */
function tails(L: Look, seed: number): Node[] {
  const f = lin(0, -40, 0, 120, [0, L.hair[0]], [0.5, L.hair[1]], [1, L.hairTip ?? L.hair[2]]);
  if (L.tails === 'pony')
    return [{
      a: [{ k: 'sway', a: 5, p: 3.2, o: [36, -40], ph: seed }],
      g: [cel('M30 -50C60 -62 96 -46 112 -10C124 18 120 50 132 76C112 66 100 42 94 20C88 -2 72 -24 44 -30Z', f, 1.6, [
        { d: 'M48 -44C76 -40 96 -14 104 18C108 38 116 58 126 70', stroke: L.shine, sw: 1.6, op: 0.6 },
        { d: 'M40 -30C66 -18 84 10 92 40', stroke: L.hair[2], sw: 1, op: 0.5 },
        { d: 'M40 -24C62 -12 82 14 90 42C96 60 108 72 126 74L134 92H30Z', fill: L.hair[2], op: 0.45 },
        { d: 'M58 -40C80 -30 98 -4 106 26', stroke: L.hair[2], sw: 1, op: 0.55 },
      ])],
    }];
  if (L.tails === 'twin') return [twinTail(L, -1, seed)];
  // braids: segmented, over the shoulders
  return ([-1, 1] as const).map((s): Node => ({
    a: [{ k: 'sway', a: 3, p: 3, o: [s * 34, 20], ph: seed + (s > 0 ? 0.3 : 0) }],
    g: [0, 1, 2, 3, 4].map((i): Node => cel(`M${s * 34 - 8 + s * i * 2} ${22 + i * 13}C${s * 34 - 10 + s * i * 2} ${30 + i * 13} ${s * 34 + 8 + s * i * 2} ${33 + i * 13} ${s * 34 + 9 + s * i * 2} ${22 + i * 13}C${s * 34 + 6 + s * i * 2} ${16 + i * 13} ${s * 34 - 6 + s * i * 2} ${16 + i * 13} ${s * 34 - 8 + s * i * 2} ${22 + i * 13}Z`, f, 1.3, [{ d: `M${s * 34 - 4 + s * i * 2} ${20 + i * 13}Q${s * 34 + s * i * 2} ${18 + i * 13} ${s * 34 + 5 + s * i * 2} ${21 + i * 13}`, stroke: L.shine, sw: 1, op: 0.7 }])),
  }));
}

/** One wide, wavy twin-tail with a curled tip. s=-1 hangs behind the near side, s=1 falls in front of the far shoulder. */
function twinTail(L: Look, s: -1 | 1, seed: number): Node {
  const f = lin(0, -40, 0, 120, [0, L.hair[0]], [0.5, L.hair[1]], [1, L.hairTip ?? L.hair[2]]);
  const d = s > 0
    ? 'M32 -48C70 -50 90 -16 84 18C80 40 88 52 84 66C80 80 92 92 102 96C110 100 104 112 94 108C100 106 100 98 92 96C72 92 60 76 62 58C64 40 56 24 58 4C58 -14 48 -26 28 -30Z'
    : 'M-34 -42C-66 -32 -80 0 -76 30C-74 46 -82 58 -80 72C-78 84 -88 94 -96 98C-104 104 -96 114 -88 108C-94 106 -92 98 -84 96C-64 88 -54 74 -56 58C-58 42 -48 26 -46 6C-44 -12 -38 -20 -26 -28Z';
  const shine = s > 0 ? 'M44 -42C66 -30 74 -6 72 18C70 40 74 60 82 80' : 'M-46 -34C-62 -20 -68 6 -66 30C-64 50 -70 66 -78 84';
  const shade = s > 0 ? 'M30 -20C56 -10 66 20 64 50C62 72 74 88 96 100L120 120H20Z' : 'M-30 -20C-50 -6 -58 20 -60 50C-62 72 -70 90 -92 104L-120 120H-20Z';
  return {
    a: [{ k: 'sway', a: 6, p: 2.8, o: [s * 36, -42], ph: seed + (s > 0 ? 0.4 : 0) }],
    g: [cel(d, f, 1.6, [
      { d: shade, fill: L.hair[2], op: 0.45 },
      { d: shine, stroke: L.shine, sw: 2.2, op: 0.65 },
      { d: s > 0 ? 'M52 -30C62 -6 64 30 70 60' : 'M-52 -26C-64 0 -64 30 -68 60', stroke: L.hair[2], sw: 1, op: 0.6 },
    ])],
  };
}

/** Hair that falls in front of the shoulders (drawn over the body, under the head). */
function frontTails(L: Look, seed: number): Node[] {
  return L.tails === 'twin' ? [twinTail(L, 1, seed)] : [];
}

/** Shoulders, outfit and the arm reaching left toward the viewer, ending in a gloved hand at (-112, 52). */
function body(L: Look): Node[] {
  const coat = lin(0, 56, 0, 140, [0, L.coat[0]], [1, L.coat[1]]);
    return [
    cel('M-56 74C-40 62 -18 58 2 58C24 58 48 62 66 76L74 140H-62Z', coat, 1.7, [
      { d: 'M30 60C46 64 60 70 66 76L74 140H40C44 110 42 80 30 60Z', fill: '#000000', op: 0.25 },
    ]),
    // collar and a ribbon tie
    cel('M-14 58L4 82L22 56L16 52L4 70L-8 52Z', L.collar, 1.3),
    cel('M4 76L-6 92L4 88L14 92Z', L.trim, 1.2),
    cel('M4 76C-6 68 -12 74 -10 80C-8 86 0 82 4 76C8 82 16 86 18 80C20 74 14 68 4 76Z', L.trim, 1.2, [{ c: [4, 77, 2.4], fill: '#F8C044' }]),
    { d: 'M-56 74C-40 64 -18 60 2 60', stroke: L.trim, sw: 2.4 },
    // the reaching arm: upper arm, a bent elbow, forearm, trim cuff with a white frill, a gloved palm (fingers wrap the prop)
    cel('M-37 62C-55 57 -72 54 -88 53C-97 55 -99 67 -92 72C-74 74 -58 80 -43 86Z', L.coat[0], 1.5, [
      { d: 'M-92 72C-74 74 -58 80 -43 86L-46 77C-60 71 -76 67 -96 65Z', fill: '#000000', op: 0.24 },
      { d: 'M-50 61C-62 58 -74 56 -86 56', stroke: '#FFFFFF', sw: 2, op: 0.25 },
      { d: 'M-70 60Q-66 66 -60 66M-78 58Q-74 63 -70 63', stroke: INK, sw: 0.9, op: 0.5 },
    ]),
    cel('M-83 58C-90 46 -96 36 -100 25L-112 31C-108 42 -102 56 -97 67C-91 69 -85 65 -83 58Z', L.coat[0], 1.5, [
      { d: 'M-97 67C-102 56 -108 42 -112 31L-106 29C-102 42 -97 54 -92 64Z', fill: '#000000', op: 0.24 },
      { d: 'M-88 52Q-92 44 -95 36', stroke: '#FFFFFF', sw: 1.6, op: 0.25 },
    ]),
    { d: 'M-92 64Q-88 68 -84 63', stroke: INK, sw: 1.1, op: 0.7 },
    cel('M-98 29L-95.5 34.5L-108.5 40.5L-110.8 35Z', L.trim, 1.2),
    ...([[-99.6, 25.4], [-103.6, 27.4], [-107.6, 29.4], [-111.6, 31.4]] as const).map(([x, y]): Node => ({ c: [x, y, 2.9], fill: '#FFFFFF', stroke: INK, sw: 0.9 })),
    cel('M-100 28C-101 16 -108 8 -118 8C-126 10 -128 30 -120 34C-112 37 -101 36 -100 28Z', '#2B2433', 1.4, [{ d: 'M-104 14Q-110 12 -116 14', stroke: '#5E5470', sw: 1.4 }]),
  ];
}

/** Four gloved fingers and a thumb wrapping the prop's right edge (prop-local coordinates, grip at about (-120, 52)). */
function fingers(): Node[] {
  return [
    cel('M-108 44C-116 41 -124 42 -127 45C-131 46 -131 51 -128 52.5C-132 54 -132 58.5 -128 59.5C-132 61 -132 65.5 -128 66.5C-130 70.5 -124 72 -118 71C-112 71 -108 68 -107 64Z', '#2B2433', 1.5, [
      { d: 'M-128 52.5H-118M-128 59.5H-118M-128 66.5H-119', stroke: '#5E5470', sw: 1.1 },
      { d: 'M-126 46Q-120 44 -113 45', stroke: '#7A7090', sw: 1.4, op: 0.8 },
    ]),
    cel('M-108 42C-112 35 -122 33 -127 37C-130 41 -124 45 -114 47Z', '#3A3244', 1.3, [{ d: 'M-124 37.6Q-118 36.4 -112 39', stroke: '#7A7090', sw: 1, op: 0.8 }]),
  ];
}

function prop(L: Look): Node[] {
  if (L.prop === 'camera')
    return [
      // strap dangling under the camera
      { d: 'M-190 66C-186 112 -150 118 -124 92', stroke: '#1A141F', sw: 3.4 },
      { d: 'M-190 66C-186 112 -150 118 -124 92', stroke: '#D6304E', sw: 1.4, op: 0.8 },
      // twin-lens retro camera, bigger and angled across the card, lenses at the viewer, red glints
      { tf: [{ r: 17, o: [-120, 52] }, { s: [1.35, 1.35], o: [-120, 52] }], g: [
        // body: silver top plate, viewfinder bump, one big lens, white rim light
        cel('M-196 26L-186 16H-112L-120 26Z', lin(0, 16, 0, 26, [0, '#7A7288'], [1, '#4A4452']), 1.4),
        cel('M-120 26L-112 16V58L-120 68Z', '#141018', 1.4),
        cel('M-160 6H-136L-132 16H-164Z', '#C9C2D3', 1.3, [{ c: [-148, 11, 2.6], fill: '#3A3440' }]),
        cel('M-190 26H-126Q-120 26 -120 32V62Q-120 68 -126 68H-190Q-196 68 -196 62V32Q-196 26 -190 26Z', lin(0, 26, 0, 68, [0, '#3A3440'], [1, '#18141E']), 1.6, [
          { d: 'M-196 26H-120V35H-196Z', fill: lin(0, 26, 0, 35, [0, '#F4F1F8'], [1, '#A9A2B4']) },
          { d: 'M-196 58H-120V68H-196Z', fill: '#000000', op: 0.3 },
          { d: 'M-130 40H-124V54H-130Z', fill: '#D6304E' },
        ]),
        { d: 'M-195 62V32Q-195 27 -190 27H-128', stroke: '#FFFFFF', sw: 1.4, op: 0.85 },
        { c: [-184, 20, 3], fill: '#D6304E', stroke: INK, sw: 1 },
        { c: [-161, 49, 22], fill: '#0E0A12', stroke: INK, sw: 1.4 },
        { c: [-164, 48, 20], fill: lin(-184, 28, -144, 68, [0, '#F4F1F8'], [1, '#7E7790']), stroke: INK, sw: 1.5 },
        { c: [-164, 48, 15], fill: '#1A0E16', stroke: INK, sw: 1 },
        { c: [-164, 48, 11], fill: rad(-164, 48, 11, [0, '#FF6A7E'], [0.5, '#C81E3A'], [1, '#3A0A16']) },
        { c: [-164, 48, 4], fill: '#FFC7CF', op: 0.9, a: [{ k: 'twinkle', p: 1.8, min: 0.4 }] },
        { c: [-169, 43, 3], fill: '#FFFFFF' },
        // lens flare and light streaks
        { d: sparkle(-170, 42, 12), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 2.2, min: 0.3 }] },
        { d: 'M-176 40L-240 26M-176 46L-236 50', stroke: lin(-176, 0, -240, 0, [0, '#FFFFFFC0'], [1, '#FFFFFF00']), sw: 1.6 },
        { c: [-164, 48, 30], fill: rad(-164, 48, 30, [0, '#FF4D6A40'], [1, '#FF4D6A00']), glow: 6, a: [{ k: 'pulse', a: 0.12, p: 1.6, o: [-164, 48] }] },
      ] },
      ...fingers(),
    ];
  if (L.prop === 'brush')
    return [
      { tf: [{ r: 24, o: [-114, 56] }], g: [
        cel('M-112 50H-200Q-205 56 -200 62H-112Q-108 56 -112 50Z', lin(0, 50, 0, 62, [0, '#A65A36'], [1, '#4E2614']), 1.5, [
          { d: 'M-196 53H-116', stroke: '#E0A274', sw: 1.4, op: 0.8 },
          { d: 'M-150 50V62M-156 50V62', stroke: '#F8C044', sw: 1.4 },
        ]),
        cel('M-200 49H-213L-215 63H-200Z', lin(0, 49, 0, 63, [0, '#FFE08A'], [1, '#B07A1E']), 1.3),
        cel('M-213 48C-228 45 -244 51 -258 58C-244 63 -228 68 -213 64Z', lin(-258, 0, -213, 0, [0, '#FFB23E'], [0.35, '#F0A030'], [0.6, '#3A1E24'], [1, '#2A1424']), 1.4, [
          { d: 'M-226 52Q-240 54 -252 58', stroke: '#FFFFFF', sw: 1, op: 0.5 },
        ]),
      ] },
      ...fingers(),
    ];
  // spray can, tilted toward the wall, a mist cone from the nozzle
  return [
    { d: 'M-160 42L-262 14L-254 78Z', fill: lin(-160, 0, -262, 0, [0, '#9FF7ECB0'], [1, '#9FF7EC00']), op: 0.55, a: [{ k: 'pulse', a: 0.06, p: 0.9, o: [-160, 42] }] },
    { tf: [{ t: [2, -10] }, { r: -28, o: [-114, 66] }], g: [
      cel('M-152 34H-116Q-112 34 -112 38V68Q-112 72 -116 72H-152Q-156 72 -156 68V38Q-156 34 -152 34Z', lin(-154, 0, -114, 0, [0, '#2CD5C4'], [0.5, '#9FF7EC'], [1, '#1E9C93']), 1.5, [
        { d: 'M-156 46H-112V60H-156Z', fill: '#FFFFFF' },
        { d: 'M-156 46H-112V48H-156ZM-156 58H-112V60H-156Z', fill: '#FF6FB0' },
        { d: heartPath(-134, 53, 3.6), fill: '#FF6FB0' },
        { d: 'M-148 36V70', stroke: '#FFFFFF', sw: 2.4, op: 0.6 },
      ]),
      cel('M-146 26H-122L-118 34H-150Z', '#D9D4E0', 1.3),
      cel('M-140 18H-128V26H-140Z', '#2A2433', 1.2),
      { d: 'M-140 21H-150', stroke: INK, sw: 2.4 },
    ] },
    ...fingers(),
  ];
}

/** The whole figure, head centred at 0,0, facing left. */
function heroine(L: Look, seed: number): Node[] {
  return [
    ...tails(L, seed),
    { a: [{ k: 'bob', a: 0.8, p: 4.6, ph: seed }], g: [{ tf: [{ r: -7, o: [0, 34] }], g: backHair(L) }, ...body(L), ...frontTails(L, seed), { tf: [{ r: -7, o: [0, 34] }], g: head(L, seed) }] },
    { tf: [{ t: [-2, -36] }], a: [{ k: 'sway', a: 1.4, p: 3.4, o: [-114, 56], ph: seed }], g: prop(L) },
  ];
}

// ------------------------------------------------------------------ cards
/** Slanted card: [x0 top-left, x1 top-right, skew]. White border, painterly fill clipped inside. */
const CARD = 'M18 5H354L344 59H8Z';

function card(o: { bgOut: Node['fill']; bgIn: Node['fill']; paint: Node[]; L: Look; seed: number; extra?: Node[]; outGlow: string }): Illo {
  return {
    vb: [360, 64],
    fit: 'slice',
    bg: o.bgOut,
    nodes: [
      // soft, out-of-focus wash of the scene behind the card
      { c: [300, 30, 120], fill: rad(300, 30, 120, [0, o.outGlow], [1, '#00000000']) },
      { r: [0, 0, 360, 64], fill: '#000000', op: 0.22 },
      // the card: painterly fill, the scene, the white border
      { d: CARD, fill: o.bgIn, clip: CARD, g: [...o.paint] },
      { d: CARD, stroke: '#FFFFFF', sw: 1.6, fill: 'none' },
      { d: 'M18 5H354L344 59H8Z', stroke: '#FFFFFF', sw: 4, op: 0.12, fill: 'none' },
      // the heroine leans out over the top edge, reaching toward the name
      { tf: [{ t: [302, 37] }, { s: [0.46, 0.46] }, { r: -11 }], g: heroine(o.L, o.seed) },
      ...(o.extra ?? []),
    ],
  };
}

/** A soft painted blob: layered translucent copies, like wet brush strokes. */
const wash = (d: string, col: string, op: number, ph = 0): Node => ({
  a: [{ k: 'hover', a: 3, p: 7, ph }],
  g: [
    { d, fill: col, op: op * 0.45, tf: [{ t: [-3, 2] }] },
    { d, fill: col, op: op * 0.6 },
    { d, fill: '#FFFFFF', op: op * 0.25, tf: [{ t: [3, -2] }, { s: [0.96, 0.9] }] },
  ],
});
const bokeh = (x: number, y: number, r: number, col: string, i: number): Node => ({ c: [x, y, r], fill: rad(x, y, r, [0, col], [0.7, col], [1, '#FFFFFF00']), op: 0.5, a: [{ k: 'twinkle', p: 3 + rnd(i) * 3, ph: rnd(i + 1), min: 0.25 }] });
const rays = (x: number, y: number, col: string, op: number): Node => ({
  tf: [{ t: [x, y] }], a: [{ k: 'sway', a: 4, p: 9, o: [0, 0] }],
  g: [-40, -24, -8, 8].map((r, i): Node => ({ d: 'M0 0L-160 -16L-160 16Z', fill: lin(0, 0, -160, 0, [0, col], [1, '#FFFFFF00']), op: op * (1 - i * 0.15), tf: [{ r }] })),
});
const swoosh = (d: string, col: Node['stroke'], w: number, op: number, ph = 0): Node => ({ d, stroke: col, sw: w, op, cap: 'round', a: [{ k: 'hover', a: 4, p: 6, ph }] });
const ember = (x: number, y: number, col: string, i: number): Node => ({
  a: [{ k: 'drift', dx: -30 - rnd(i) * 30, dy: -10 - rnd(i + 2) * 14, p: 4 + rnd(i + 4) * 3, ph: rnd(i + 6) }],
  g: [{ c: [x, y, 0.9 + rnd(i + 8)], fill: col, glow: 2 }],
});

const SILVER: Look = {
  hair: ['#FFFFFF', '#E6E1EE', '#B9AFCB'], hairTip: '#F29BB1', shine: '#FFFFFF', iris: ['#7A0E26', '#E0435C'], lip: '#E06A80',
  coat: ['#2A2530', '#141018'], trim: '#D6304E', collar: '#FFFFFF', glasses: '#C8233F', head: 'frill', tails: 'pony', prop: 'camera',
};
const PINK: Look = {
  hair: ['#FFC2CF', '#F77C9A', '#B8405E'], hairTip: '#7A2A44', shine: '#FFF0F4', iris: ['#5A1838', '#F0709A'], lip: '#E8607C',
  coat: ['#FFFFFF', '#E9DEE6'], trim: '#D72E4C', collar: '#FFFFFF', head: 'bows', tails: 'twin', prop: 'brush',
};
const BLONDE: Look = {
  hair: ['#FFF4C4', '#F2C64E', '#B8771C'], hairTip: '#D9822E', shine: '#FFFBE6', iris: ['#0E5A66', '#3FD0C8'], lip: '#F2708E',
  coat: ['#FF9CCB', '#E1559A'], trim: '#FFFFFF', collar: '#FFE1EF', head: 'catcap', tails: 'braids', prop: 'spray',
};

export function shutterRush(): Illo {
  return card({
    L: SILVER, seed: 0.2, outGlow: '#F7B9C860',
    bgOut: lin(0, 0, 360, 64, [0, '#C88E9C'], [1, '#E9C3CC']),
    bgIn: lin(0, 0, 360, 64, [0, '#F7E6EA'], [0.6, '#F2CFD8'], [1, '#E8B2C0']),
    paint: [
      rays(330, 4, '#FFFFFF', 0.5),
      wash('M-10 44C40 30 90 50 150 36C200 24 240 40 300 22C330 14 360 20 380 14V70H-10Z', '#FFFFFF', 0.5),
      wash('M30 64C80 46 130 58 180 48C220 40 250 52 290 44V70H30Z', '#E9A3B5', 0.45, 0.4),
      wash('M60 4C110 -2 150 16 200 8C230 4 250 12 270 6V-4H60Z', '#E6A0B2', 0.4, 0.2),
      ...[[60, 20, 10], [110, 48, 7], [236, 16, 8], [160, 12, 5]].map(([x, y, r], i) => bokeh(x, y, r, '#FFFFFF', i)),
      { c: [196, 30, 30], fill: rad(196, 30, 30, [0, '#FF6A7E40'], [1, '#FF6A7E00']) },
      // big translucent swooshes sweeping from the camera toward the name, fading out before it
      swoosh('M236 18C200 6 170 14 140 26', lin(236, 0, 140, 0, [0, '#FFFFFF'], [1, '#FFFFFF00']), 12, 0.6),
      swoosh('M230 46C196 58 168 52 146 42', lin(230, 0, 146, 0, [0, '#FFFFFF'], [1, '#FFFFFF00']), 8, 0.55, 0.3),
      swoosh('M244 32C210 30 180 34 156 36', lin(244, 0, 156, 0, [0, '#FF8FA6'], [1, '#FF8FA600']), 3, 0.6, 0.6),
      wash('M150 54L230 4L262 4L182 64Z', '#FF9EB4', 0.45, 0.1),
      // depth: muted rose shadows in the corners
      { c: [10, 62, 50], fill: rad(10, 62, 50, [0, '#9C5A6E70'], [1, '#9C5A6E00']) },
      { c: [360, 64, 60], fill: rad(360, 64, 60, [0, '#9C5A6E80'], [1, '#9C5A6E00']) },
      { c: [170, 0, 40], fill: rad(170, 0, 40, [0, '#B0687C50'], [1, '#B0687C00']) },
      ...Array.from({ length: 10 }, (_, i) => ember(180 + rnd(i) * 170, 10 + rnd(i + 1) * 46, '#FF4D6A', i)),
    ],
  });
}

export function goldenStroke(): Illo {
  return card({
    L: PINK, seed: 0.5, outGlow: '#FFD59060',
    bgOut: lin(0, 0, 360, 64, [0, '#7A5AA8'], [1, '#D98AB8']),
    bgIn: lin(0, 0, 360, 64, [0, '#FFF5DE'], [0.5, '#FFE2B0'], [1, '#FFC98E']),
    paint: [
      // sunburst behind her
      { tf: [{ t: [226, 26] }], a: [{ k: 'spin', p: 40, o: [0, 0] }], g: Array.from({ length: 16 }, (_, i): Node => ({ d: i % 2 ? 'M0 0L-3 -60L3 -60Z' : 'M0 0L-6 -64L6 -64Z', fill: '#FFFFFF', op: i % 2 ? 0.12 : 0.28, tf: [{ r: i * 22.5 }] })) },
      { c: [226, 26, 12], fill: '#FFFFFF', op: 0.4 },
      wash('M-10 52C40 40 80 56 130 46C170 38 200 50 240 44V70H-10Z', '#FFB36B', 0.45),
      wash('M150 6C190 0 230 10 270 6V-4H150Z', '#FF9EBE', 0.3, 0.3),
      ...[[40, 24, 8], [120, 50, 6], [180, 12, 7]].map(([x, y, r], i) => bokeh(x, y, r, '#FFFFFF', i)),
      // the wet trail her brush just painted: one curved stroke, gold into pink, fading before the name
      { d: 'M199 20C190 54 160 62 134 46C160 54 180 46 189 36Z', fill: lin(199, 0, 134, 0, [0, '#F2A41C'], [0.45, '#FF4F7E'], [1, '#FF4F7E00']) },
      { d: 'M199 20C190 54 160 62 134 46', stroke: lin(199, 0, 140, 0, [0, '#FFF4C0'], [1, '#FFFFFF00']), sw: 1.2, op: 0.9 },
      { d: 'M194 29C183 48 164 53 148 47', stroke: lin(194, 0, 148, 0, [0, '#FFF4C0'], [1, '#FFF0B000']), sw: 1.4 },
      { c: [194, 29, 7], fill: rad(194, 29, 7, [0, '#FFE08AE0'], [1, '#FFE08A00']), a: [{ k: 'pulse', a: 0.15, p: 1.4, o: [194, 29] }] },
      ...([[178, 52, 1.6, '#F2B43C'], [186, 46, 1.1, '#FF7FA6'], [168, 56, 1.3, '#FF7FA6'], [200, 40, 1.2, '#F2B43C'], [158, 58, 0.9, '#F2B43C']] as const).map(([x, y, r, col]): Node => ({ c: [x, y, r], fill: col })),
      // soft paint splashes along the bottom, deeper corners
      wash('M150 66C160 56 176 60 182 54C190 58 206 56 214 62C232 58 250 62 262 66Z', '#FF9A6A', 0.55, 0.2),
      wash('M196 66C210 58 228 62 240 56C250 60 270 58 286 66Z', '#FF7FA6', 0.45, 0.5),
      { c: [0, 64, 60], fill: rad(0, 64, 60, [0, '#C8602E50'], [1, '#C8602E00']) },
      { c: [360, 64, 50], fill: rad(360, 64, 50, [0, '#C8602E50'], [1, '#C8602E00']) },
      // warm vignette on the left and bottom edges
      { r: [0, 0, 360, 64], fill: lin(0, 0, 360, 0, [0, '#E0884040'], [0.3, '#E0884000']) },
      { r: [0, 0, 360, 64], fill: lin(0, 40, 0, 64, [0, '#D9783A00'], [1, '#D9783A40']) },
      ...Array.from({ length: 8 }, (_, i): Node => ({ d: sparkle(150 + i * 12, 10 + rnd(i) * 40, 2.2), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.6, ph: rnd(i + 3), min: 0.1 }] })),
    ],
  });
}

export function neonTag(): Illo {
  return card({
    L: BLONDE, seed: 0.8, outGlow: '#C59BFF60',
    bgOut: lin(0, 0, 360, 64, [0, '#5B4A9E'], [1, '#B78AE0']),
    bgIn: lin(0, 0, 360, 64, [0, '#2E2350'], [0.55, '#3C2E66'], [1, '#5A3F8A']),
    paint: [
      rays(330, 2, '#C9A6FF', 0.45),
      // a layered city skyline with lit windows over a violet glow and a neon horizon
      ...([[0, 18, 10], [16, 14, 14], [34, 20, 9], [56, 12, 15], [70, 22, 11], [96, 16, 13], [114, 20, 22], [136, 14, 32], [152, 18, 26], [172, 22, 18]] as const).map(([x, w, h], i): Node => ({
        g: [
          { r: [x, 64 - h, w, h], fill: '#3A2C6A', op: 0.85 },
          { d: `M${x} ${64 - h}H${x + w}`, stroke: i % 2 ? '#47B8AE' : '#E0609E', sw: 0.8, op: 0.8 },
          ...[0, 1, 2].filter((k) => 4 + k * 6 < h - 2).map((k): Node => ({ r: [x + 3 + (k % 2) * 6, 64 - h + 4 + k * 6, 2, 2], fill: '#FFE45E', op: 0.55 })),
        ],
      })),
      { r: [0, 44, 200, 20], fill: lin(0, 44, 0, 64, [0, '#7C5CC400'], [1, '#7C5CC480']) },
      ...([[0, 14, 10], [14, 10, 6], [24, 12, 13], [36, 16, 8], [52, 10, 11], [62, 14, 5], [76, 12, 9], [88, 18, 12], [106, 10, 7], [116, 14, 10], [130, 12, 6]] as const).map(([x, w, h], i): Node => ({
        g: [
          { r: [x, 64 - h, w, h], fill: i % 2 ? '#241A44' : '#2B2050' },
          ...(h > 7 ? [{ r: [x + 3, 64 - h + 3, 2, 2], fill: '#FFE45E', op: 1, a: [{ k: 'twinkle' as const, p: 2 + rnd(i) * 3, ph: rnd(i + 2), min: 0.2 }] } as Node] : []),
        ],
      })),
      ...[[40, 18, 9], [96, 46, 6], [250, 54, 7]].map(([x, y, r], i) => bokeh(x, y, r, '#FF9CCB', i)),
      // graffiti splashes: teal tag, pink drips, yellow outline
      { c: [196, 31, 26], fill: rad(196, 31, 26, [0, '#5FF2DC50'], [1, '#5FF2DC00']), glow: 4 },
      // a bubble star tag: dark offset shadow, thick outline, mint fill, pink highlight, drips
      { tf: [{ r: -12, o: [196, 31] }], g: [
        { d: 'M196.0 14.0L200.4 24.9L212.2 25.7L203.1 33.3L206.0 44.8L196.0 38.5L186.0 44.8L188.9 33.3L179.8 25.7L191.6 24.9Z', fill: '#0E0A1E', tf: [{ t: [2.4, 2.4] }] },
        { d: 'M196.0 14.0L200.4 24.9L212.2 25.7L203.1 33.3L206.0 44.8L196.0 38.5L186.0 44.8L188.9 33.3L179.8 25.7L191.6 24.9Z', fill: lin(0, 14, 0, 48, [0, '#8CFFE8'], [1, '#2CD5C4']), stroke: '#1A1232', sw: 2.4 },
        { e: [191, 24, 3, 1.6], fill: '#FF9CCB', op: 0.9 },
        { d: sparkle(199, 30, 4), fill: '#FFFFFF', op: 0.85, a: [{ k: 'twinkle', p: 2, min: 0.4 }] },
      ] },
      { d: 'M190 42V50M203 40V47', stroke: '#2CD5C4', sw: 1.6, cap: 'round' },
      { d: 'M140 14C156 8 176 8 188 14', stroke: '#E0609E', sw: 5, cap: 'round', op: 0.75 },
      { d: 'M152 14V24M168 10V18M182 14V26', stroke: '#E0609E', sw: 1.8, cap: 'round', op: 0.8 },
      { d: 'M0 55H200', stroke: lin(0, 0, 200, 0, [0, '#FF6FB0'], [1, '#FF6FB000']), sw: 0.8, glow: 2 },
      { r: [0, 0, 360, 64], fill: lin(0, 0, 0, 64, [0, '#FFFFFF00'], [1, '#FFFFFF14']) },
      bokeh(244, 12, 12, '#FF9CCB', 7), bokeh(156, 52, 9, '#5FF2DC', 8),
      // spray mist drifting from the can
      ...Array.from({ length: 32 }, (_, i): Node => ({
        a: [{ k: 'drift', dx: -20 - rnd(i) * 40, dy: -12 + rnd(i + 1) * 12, p: 1.6 + rnd(i + 2) * 1.4, ph: rnd(i + 5) }],
        g: [{ c: [226, 34 + rnd(i + 7) * 10, 0.3 + rnd(i + 9) * 0.7], fill: '#9FF7EC', op: 0.5 }],
      })),
    ],
  });
}

// neon_tag is still below the bar (judge 6); not registered until it passes.
export const NAMECARDS: Record<string, Illo> = { shutter_rush: shutterRush(), golden_stroke: goldenStroke() };

/** Preview only (scripts/_render.mjs nczoom): each heroine large. Not used by the app. */
export const ZOOM: Record<string, Illo> = Object.fromEntries(
  ([['a', SILVER], ['b', PINK], ['c', BLONDE]] as const).map(([k, L]) => [k, { vb: [300, 300], nodes: [{ tf: [{ t: [190, 150] }, { s: [1.6, 1.6] }], g: heroine(L, 0) }] } as Illo]),
);
