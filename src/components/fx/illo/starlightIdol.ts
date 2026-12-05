// Starlight Idol bundle: an original adult space idol (long layered midnight-violet hair with a side part and silver
// shine, a small gold crown clip, gold drop earrings, galaxy eyes, white stage coat with violet lapels and gold epaulettes, satin gloves,
// a silver star mic) with stage lights, glowsticks, a star companion and shooting stars.
import { arc, emitter, heart, Illo, lin, Node, rad, rnd, sparkle, star } from './kit';

const INK = '#150B30';
const P = {
  skin: '#FFEDE4', skinShade: '#F2BBAE', skinDeep: '#D98C86', blush: '#FF8FA8',
  // hair: violet crown to midnight ends, silver-lavender shine
  hairTop: '#7A5CE6', hair: '#4B3AB8', hairMid: '#33298C', hairEnd: '#1A1A5C', hairShade: '#241E6E', hairDeep: '#140F45', shine: '#DCD4FF',
  irisTop: '#2A1260', iris: '#6E3FD6', irisLow: '#D45BD8', irisGlow: '#FFC2F0',
  lip: '#D4506F', lipDeep: '#8E2443',
  coat: '#F6F3FF', coatShade: '#D2C9F2', coatDeep: '#A99CE0',
  lapel: '#3B2C9C', lapelDeep: '#21186A', inner: '#1C1650',
  glove: '#2A2170', gloveLight: '#5A4CC4',
  silver: '#E9E6F5', silverShade: '#A9A3C6',
  gold: '#FFD66B', goldShade: '#E2A23A', goldLight: '#FFF4C2',
  pink: '#FF5FB8', night: '#100A30', nightMid: '#2A1A66', violet: '#6A3FD0', cyan: '#7DE8FF',
};

const cel = (d: string, fill: Node['fill'], sw: number, g: Node[]): Node => ({ d, fill, stroke: INK, sw, clip: d, g });
export const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r), fill: col, glow: r * 0.9,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.08 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});
const HAIR = lin(0, -66, 0, 150, [0, P.hairTop], [0.25, P.hair], [0.6, P.hairMid], [1, P.hairEnd]);

function starClip(x: number, y: number, r: number, rot = -90, fill = P.gold, shade = P.goldShade): Node {
  const d = star(x, y, r, r * 0.5, 5, rot);
  return {
    g: [
      { d, fill, stroke: INK, sw: Math.max(0.6, r * 0.2), glow: r * 0.5, clip: d, g: [{ d: `M${x} ${y}L${x + r * 2} ${y - r}V${y + r * 2}H${x - r}Z`, fill: shade }] },
      { c: [x - r * 0.25, y - r * 0.3, r * 0.18], fill: '#FFFFFF' },
    ],
  };
}

// ------------------------------------------------------------------ eyes
/** An almond, half-lidded eye at (x, y); side mirrors it. Small highlights, defined lashes. */
function eye(x: number, y: number, side: 1 | -1): Node {
  const sclera = 'M-10 1C-6 -2.6 6 -3.2 10.4 -0.8C10.6 4 7 8.4 0 8.8C-6 8.4 -10 5.4 -10 1Z';
  return {
    tf: [{ t: [x, y] }, { s: [side * 0.94, 0.94] }],
    g: [
      cel(sclera, P.coat, 0.7, [
        { d: 'M-12 -6H13V2.6C6 -0.4 -6 0 -12 3.4Z', fill: P.coatShade },
        { e: [0.8, 3.6, 6.2, 7.4], fill: lin(0, -4, 0, 11, [0, P.irisTop], [0.42, P.iris], [0.8, P.irisLow], [1, P.irisGlow]), stroke: INK, sw: 0.8 },
        { e: [0.8, 3.8, 4.2, 5], stroke: '#200C50', sw: 0.5, fill: 'none', op: 0.7 },
        { e: [0.8, 7.2, 4.4, 2.6], fill: P.irisGlow, op: 0.5 },
        { e: [0.8, 2.8, 2.3, 3.4], fill: '#150838' },
        { d: 'M-12 -6H13V3.2C6 0.8 -6 1 -12 4.6Z', fill: '#1E0C48', op: 0.6 },
        { d: 'M-3.6 7.4C-2.2 9.6 3.8 9.6 5.2 7.4', stroke: '#FFE0F7', sw: 0.6, op: 0.85 },
      ]),
      // heavy upper lash line with three defined outer lashes and a wing
      { d: 'M-11.6 1.8C-8 -5 4 -6.8 11.4 -2.4L15.6 -5.4L13.6 -0.2C13.8 0.8 13.4 1.8 12.8 2.4C7 -1.8 -4 -2.8 -10.4 3Z', fill: INK },
      { d: 'M8.6 -4.4L10.6 -8.2M11.6 -3L14.6 -6.6M5.4 -5.2L6.4 -8.6', stroke: INK, sw: 0.9 },
      { d: 'M-8.6 -6.2Q1 -10 10.6 -5.6', stroke: INK, sw: 0.7, op: 0.6 },
      { d: 'M2.6 9Q8 8 10.8 3.6', stroke: INK, sw: 1 },
      { d: 'M9.6 6.4L11.8 7.8M7.6 8L9.2 9.8', stroke: INK, sw: 0.7 },
      // small highlights (kept in the eye's frame so both eyes catch light from the same side)
      { tf: [{ s: [side, 1] }], g: [
        { e: [-2.4 * side, 0.8, 1.9, 2.2], fill: '#FFFFFF' },
        { c: [3.6 * side, 6.8, 1], fill: '#FFFFFF' },
      ] },
    ],
  };
}

/** A confident wink: a smooth downturned lash line with a flick. */
function wink(x: number, y: number, side: 1 | -1): Node {
  return {
    tf: [{ t: [x, y] }, { s: [side * 0.94, 0.94] }],
    g: [
      { d: 'M-11 2.6Q0 7.4 11.6 1.4', stroke: INK, sw: 2.4 },
      { d: 'M11.6 1.4L15 -1M8.8 4.2L10.6 7M4.6 5.6L5.4 8.4', stroke: INK, sw: 1 },
      { d: 'M-8.6 -3.6Q1 -7 10.4 -3.2', stroke: INK, sw: 0.7, op: 0.6 },
    ],
  };
}

// ------------------------------------------------------------------ hair
// Bangs: five curved locks of different lengths sweeping from a part on her left (viewer right).
const BANGS =
  'M-36 -16C-40 -48 -18 -64 2 -63C24 -62 42 -48 38 -16' +
  'C38 -2 35 8 31 11C29 12.4 27 11 27 8C26 -1 24 -10 20 -17' + // long lock at the viewer-right temple
  'C19 -10 18 -6 15 -4C13 -3 11 -4 10 -6C7 -10 5 -16 5 -22' +
  'C5 -12 4 -5 1 -1C-0.5 0.5 -3 0 -4 -2C-6 -7 -8 -14 -8 -21' +
  'C-9 -14 -12 -10 -14 -7C-15.5 -5.5 -18 -6 -18.5 -8C-19.5 -12 -20.5 -17 -20 -21' +
  'C-22 -10 -25 -2 -28 3C-29.5 5.5 -32 5 -32.6 2C-34 -4 -35.4 -10 -36 -16Z';
const BACK =
  'M-38 -16C-46 -56 -18 -70 4 -68C30 -68 48 -52 40 -16C46 20 52 60 58 104C60 122 56 138 50 148C44 138 42 128 40 120C38 134 32 144 26 150' +
  'L-26 150C-32 144 -38 134 -40 120C-42 128 -44 138 -50 148C-56 138 -60 122 -58 104C-52 60 -46 20 -38 -16Z';

function frontLock(side: 1 | -1, seed: number, len = 1): Node {
  const L = len;
  const d = `M22 -30C33 -20 36 0 34 24C33 ${50 * L} 38 ${82 * L} 46 ${120 * L}C38 ${114 * L} 31 ${98 * L} 28 ${78 * L}C25 ${54 * L} 26 24 22 0Z`;
  return {
    tf: [{ s: [side, 1] }],
    a: [{ k: 'sway', a: 2.5, p: 3.6, o: [28, -24], ph: seed + (side > 0 ? 0 : 0.5) }],
    g: [cel(d, HAIR, 1.6, [
      { d: `M31 -24C36 0 36 30 35 ${52 * L}C36 ${80 * L} 40 ${104 * L} 46 ${120 * L}H56V-30Z`, fill: P.hairShade, op: 0.85 },
      { d: `M28 -8C30 20 29 ${50 * L} 32 ${86 * L}`, stroke: P.hairDeep, sw: 0.8 },
      { d: 'M25 -24C28 -18 30 -10 31 -2', stroke: P.shine, sw: 1.8, op: 0.85 },
      { d: `M30 ${30 * L}C30 ${40 * L} 31 ${48 * L} 32 ${56 * L}`, stroke: P.shine, sw: 1.2, op: 0.5 },
    ])],
  };
}

function earring(side: 1 | -1, seed: number): Node {
  const x = side * 25.5;
  return {
    a: [{ k: 'sway', a: 10, p: 2.2, o: [x, 20], ph: seed + (side > 0 ? 0.3 : 0) }],
    g: [
      { c: [x, 23, 2.6], stroke: INK, sw: 0.95, fill: 'none' },
      { c: [x, 23, 2.6], stroke: P.gold, sw: 0.6, fill: 'none' },
      { d: `M${x} 25.6C${x - 2.2} 28.4 ${x - 2.2} 31 ${x} 31.6C${x + 2.2} 31 ${x + 2.2} 28.4 ${x} 25.6Z`, fill: P.gold, stroke: INK, sw: 0.7 },
      { c: [x - 0.8, 31, 0.6], fill: '#FFFFFF' },
    ],
  };
}

// ------------------------------------------------------------------ mic and arms
/** Silver mic in a satin-gloved fist; the fist sits at (0,0), the mic points up (-y). */
function micHand(): Node[] {
  return [
    // handle and grille
    cel('M-3.2 -30H3.2L2.4 8H-2.4Z', lin(-3, 0, 3, 0, [0, '#FFFFFF'], [0.5, P.silver], [1, P.silverShade]), 1.2, []),
    cel('M-8 -34A8 8.6 0 1 1 8 -34A8 8.6 0 1 1 -8 -34Z', lin(-8, -42, 8, -26, [0, '#FFFFFF'], [0.5, P.silver], [1, P.silverShade]), 1.4, [
      { d: 'M-8 -38H8M-8 -34H8M-8 -30H8M-4 -44V-24M0 -44V-24M4 -44V-24', stroke: P.silverShade, sw: 0.6 },
      { e: [-3, -38, 2.4, 1.6], fill: '#FFFFFF', op: 0.9 },
    ]),
    { d: 'M-3.4 -26.4H3.4', stroke: P.gold, sw: 2 },
    // gloved hand: palm behind, three curled finger segments wrapped round the handle, thumb over the top
    cel('M2 -14C8 -14 10 -8 10 -2C10 4 7 7 2 7Z', P.glove, 1.3, []),
    ...[-11.6, -6.6, -1.6].map((y, i): Node => cel(`M${-7 + i * 0.4} ${y}H${4 - i * 0.4}A2.5 2.5 0 0 1 ${4 - i * 0.4} ${y + 5}H${-7 + i * 0.4}A2.5 2.5 0 0 1 ${-7 + i * 0.4} ${y}Z`, lin(0, y, 0, y + 5, [0, P.gloveLight], [1, P.glove]), 1.1, [{ d: `M${-6 + i * 0.4} ${y + 1.2}H${1 - i * 0.4}`, stroke: '#9A8EF0', sw: 0.8, op: 0.8 }])),
    { d: 'M8.4 -4C9.4 -10 6.4 -14.6 0.6 -14.4', stroke: INK, sw: 5.4 },
    { d: 'M8.4 -4C9.4 -10 6.4 -14.6 0.6 -14.4', stroke: P.glove, sw: 3.2 },
    { d: 'M7.4 -8C7.6 -11 6 -13 3.4 -13.6', stroke: '#9A8EF0', sw: 0.8, op: 0.8 },
    { d: 'M-7.6 4.4H5', stroke: P.gold, sw: 1.4 },
  ];
}

/** A white coat sleeve from a to b to c (shoulder, elbow, wrist) with a gold cuff and a gloved wrist. */
function sleeve(pts: [number, number][]): Node[] {
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
  const [wx, wy] = pts[pts.length - 1];
  const [px, py] = pts[pts.length - 2];
  const m = Math.hypot(wx - px, wy - py);
  const cx = wx - ((wx - px) / m) * 5;
  const cy = wy - ((wy - py) / m) * 5;
  return [
    { d, stroke: INK, sw: 15.6 },
    { d, stroke: P.coat, sw: 12.4 },
    { d, stroke: P.coatShade, sw: 4, op: 0.8, tf: [{ t: [2.4, 1.4] }] },
    { d: `M${cx} ${cy}L${wx} ${wy}`, stroke: INK, sw: 14 },
    { d: `M${cx} ${cy}L${wx} ${wy}`, stroke: P.gold, sw: 11 },
    { d: `M${cx} ${cy}L${wx} ${wy}`, stroke: P.goldLight, sw: 3, op: 0.8, tf: [{ t: [-2, -1] }] },
  ];
}

// ------------------------------------------------------------------ the idol
export interface IdolOpts {
  seed?: number;
  /** Wink with her left eye (viewer right) instead of blinking both. */
  wink?: boolean;
  /** Pose: bust only, a mic held up by the chin (her right hand), or a mic raised high toward the crowd. */
  pose?: 'bust' | 'mic' | 'cheer';
  /** Length of the long hair (1 = to y 150). */
  hair?: number;
  /** A time (s) at which both eyes are mid-blink (for previews); eyes are always open at the 7.3 s still frame. */
  blinkAt?: number;
  /** Horizontal spread of the long hair (1 = full). */
  hairW?: number;
}

/** The idol, head centred at 0,0 (face ~54 wide, chin at y 51). The coat ends at y 140. */
export function idol(o: IdolOpts = {}): Node[] {
  const seed = o.seed ?? 0;
  const pose = o.pose ?? 'bust';
  const face = 'M-27 -14C-29 -40 -16 -50 0 -50C16 -50 29 -40 27 -14C27 6 24 20 17 33C11 43 5 50 0 51C-5 50 -11 43 -17 33C-24 20 -27 6 -27 -14Z';
  const blinkP = 4.4 + rnd(seed) * 1.2;
  // eyes open mid-cycle at t = 7.3 s, the still frame lists and feeds draw (IlloSvg STILL_T)
  const blinkPh = o.blinkAt !== undefined ? 0.975 - o.blinkAt / blinkP : 0.4 - 7.3 / blinkP;

  const torso: Node[] = [
    cel('M-7 36L-8 80H8L7 36Z', P.skin, 1.5, [{ d: 'M-12 28Q0 62 12 28V52H-12Z', fill: P.skinShade }, { d: 'M2 36L8 36V80H4Z', fill: P.skinShade }]),
    // choker with a star charm
    { r: [-8.2, 55, 16.4, 4.6, 1.6], fill: P.inner, stroke: INK, sw: 1.1 },
    { d: 'M-7.6 56.2H7.6', stroke: P.gloveLight, sw: 0.8 },
    { a: [{ k: 'sway', a: 8, p: 2.6, o: [0, 59], ph: seed }], g: [{ d: 'M0 59V61', stroke: P.gold, sw: 0.8 }, { d: 'M0 61L2.6 64.6L0 68.4L-2.6 64.6Z', fill: P.violet, stroke: INK, sw: 0.7 }, { d: 'M-0.8 63L0 62L0.8 63', stroke: '#FFFFFF', sw: 0.5 }] },
    // fitted white stage coat with sculpted shoulders
    cel('M-9 74C-26 76 -46 80 -56 94L-60 142H60L56 94C46 80 26 76 9 74Z', lin(0, 74, 0, 142, [0, P.coat], [1, P.coatShade]), 1.8, [
      { d: 'M-60 142L-54 96C-50 88 -42 84 -34 82C-42 94 -44 118 -42 142Z', fill: P.coatDeep, op: 0.6 },
      { d: 'M60 142L54 96C50 88 42 84 34 82C42 94 44 118 42 142Z', fill: P.coatDeep, op: 0.35 },
      { d: 'M-26 80C-38 84 -46 88 -50 96', stroke: '#FFFFFF', sw: 1.4, op: 0.9 },
    ]),
    // midnight inner top in the coat's V, violet lapels trimmed gold
    cel('M-10 74L0 116L10 74Z', P.inner, 1.2, [{ d: 'M0 74V116L10 74Z', fill: '#0E0A30' }]),
    ...([-1, 1] as const).map((s): Node => ({ tf: [{ s: [s, 1] }], g: [
      cel('M10 74C16 76 22 78 27 82L19 94L23 98L0 122L12 96Z', lin(0, 74, 0, 122, [0, P.lapel], [1, P.lapelDeep]), 1.4, [{ d: 'M19 94L23 98L0 122Z', fill: P.lapelDeep }]),
      { d: 'M10.6 75.4L13 96L1.6 119', stroke: P.gold, sw: 1.2, fill: 'none' },
      { tf: [{ r: 14, o: [46, 84] }], g: [
        cel('M35 79H57Q60 79 60 82V87Q60 90 57 90H35Q32 90 32 87V82Q32 79 35 79Z', lin(0, 79, 0, 90, [0, P.goldLight], [0.5, P.gold], [1, P.goldShade]), 1.3, [{ d: 'M32 86H60V91H32Z', fill: P.goldShade }]),
        { d: 'M35 90.4V97M39 90.4V97.6M43 90.4V98M47 90.4V98M51 90.4V97.6M55 90.4V97M58.6 90.4V96', stroke: INK, sw: 2.2 },
        { d: 'M35 90.4V97M39 90.4V97.6M43 90.4V98M47 90.4V98M51 90.4V97.6M55 90.4V97M58.6 90.4V96', stroke: P.gold, sw: 1.1 },
      ] },
    ] })),
    // star brooch on her lapel
    starClip(-17, 100, 5),
    { c: [-17, 100, 1.6], fill: P.violet, stroke: INK, sw: 0.5 },
  ];

  const eyes: Node[] = [
    { a: [{ k: 'blink', p: blinkP, duty: 0.95, ph: blinkPh }], g: [eye(-15.5, 6, -1), ...(o.wink ? [] : [eye(15.5, 6, 1)])] },
    { a: [{ k: 'blink', p: blinkP, duty: 0.05, ph: blinkPh + 0.05 }], g: [wink(-15.5, 6, -1), ...(o.wink ? [] : [wink(15.5, 6, 1)])] },
    ...(o.wink ? [wink(15.5, 6, 1)] : []),
  ];

  const head: Node[] = [
    // darker inner hair layer behind the face
    { d: 'M-34 -16C-36 10 -34 40 -30 62H30C34 40 36 10 34 -16Z', fill: P.hairDeep, op: 0.9 },
    // face, the cel shadow the bangs cast, and a shaded jaw side
    cel(face, P.skin, 1.6, [
      { d: BANGS, fill: P.skinShade, tf: [{ t: [1.5, 6] }] },
      { d: BANGS, fill: P.skinDeep, op: 0.35, tf: [{ t: [1, 3] }] },
      { d: 'M27 -14C27 6 24 20 17 33C11 43 5 50 0 51C8 40 17 26 20 4Z', fill: P.skinShade, op: 0.55 },
      { d: 'M-6 49C-2 52 2 52 6 49', stroke: P.skinDeep, sw: 0.8, op: 0.6 },
    ]),
    { e: [-17, 17, 5.6, 2.4], fill: P.blush, op: 0.2 },
    { e: [17, 17, 5.6, 2.4], fill: P.blush, op: 0.2 },
    ...eyes,
    // slim nose, a closed confident smirk with colour on the lips
    { d: 'M1.4 20L0.2 26.6L2 27', stroke: P.skinDeep, sw: 0.9 },
    { d: 'M-4.6 36.6Q-0.6 37.8 3 36.8Q5.4 36 7 34.2', stroke: P.lipDeep, sw: 1.2 },
    { d: 'M-3.4 37.6Q0 40.6 3.6 37.4Q0 38.6 -3.4 37.6Z', fill: P.lip, op: 0.9 },
    { e: [0.4, 38.7, 1.7, 0.55], fill: '#FFFFFF', op: 0.95 },
    { d: 'M7 34.2L7.6 33.4', stroke: P.lipDeep, sw: 0.9 },
    // slender brows, arched, showing through the bangs
    { d: 'M-25 -8Q-17 -12.4 -8 -10', stroke: INK, sw: 1.2, op: 0.85 },
    { d: 'M25 -9Q17 -13 8 -10.6', stroke: INK, sw: 1.2, op: 0.85 },
  ];

  const hairFront: Node[] = [
    { tf: [{ s: [o.hairW ?? 1, 1] }], g: [frontLock(-1, seed, o.hair ?? 1), frontLock(1, seed + 0.2, (o.hair ?? 1) * 1.06)] },
    earring(-1, seed),
    earring(1, seed),
    cel(BANGS, HAIR, 1.8, [
      // shade through the locks, one clean shine band across the crown, a few strands
      { d: 'M-40 -26C-26 -32 -12 -34 0 -34C14 -34 28 -32 40 -26V14H-40Z', fill: P.hairShade, op: 0.6 },
      { d: 'M14 -4C9 -9 5 -15 5 -22L20 -17C25 -8 28 2 29 12Z', fill: P.hairDeep, op: 0.5 },
      { d: 'M-30 -36Q0 -54 32 -34L30 -29Q0 -47 -28 -31Z', fill: P.shine, op: 0.9 },
      { d: 'M12 -60C6 -48 4 -34 5 -22M-6 -58C-8 -44 -8 -32 -8 -21M-22 -50C-22 -38 -21 -28 -20 -21M24 -54C24 -40 22 -28 20 -17', stroke: P.hairDeep, sw: 0.8, op: 0.7 },
    ]),
    // small gold crown clip on the part side
    { tf: [{ t: [23, -40] }, { r: 18 }], g: [
      cel('M-7 3L-8 -5L-4 -1.4L0 -7L4 -1.4L8 -5L7 3Z', lin(0, -7, 0, 3, [0, P.goldLight], [1, P.gold]), 1.1, [{ d: 'M0 -8L9 -6V4H0Z', fill: P.goldShade, op: 0.6 }]),
      { r: [-7.4, 2, 14.8, 2.8, 1.2], fill: P.goldShade, stroke: INK, sw: 0.9 },
      { c: [0, -2, 1.3], fill: P.violet, stroke: INK, sw: 0.4 },
      { c: [-8, -5.4, 0.9], fill: P.goldLight, stroke: INK, sw: 0.4 },
      { c: [8, -5.4, 0.9], fill: P.goldLight, stroke: INK, sw: 0.4 },
      { c: [0, -7.4, 1], fill: P.goldLight, stroke: INK, sw: 0.4 },
    ] },
  ];

  const arm: Node[] =
    pose === 'mic'
      ? [...sleeve([[-46, 150], [-31, 92]]), { tf: [{ t: [-30, 86] }, { r: 6 }], a: [{ k: 'sway', a: 4, p: 2.4, o: [0, 0] }], g: micHand() }]
      : pose === 'cheer'
        ? [...sleeve([[48, 84], [74, 56], [80, 20]]), { tf: [{ t: [80.4, 15] }, { r: 18 }], a: [{ k: 'sway', a: 6, p: 1.4, o: [0, 8] }], g: micHand() }]
        : [];

  return [
    { tf: [{ s: [o.hairW ?? 1, 1] }], a: [{ k: 'sway', a: 2, p: 5, o: [0, 40], ph: seed }], g: [{ d: BACK, fill: P.hairMid, stroke: INK, sw: 1.8, clip: BACK, g: [
      { d: 'M-60 20C-30 36 30 36 60 20V160H-60Z', fill: P.hairDeep, op: 0.6 },
      { d: 'M-44 -10C-50 30 -54 70 -52 110M44 -10C50 30 54 70 52 110', stroke: P.hairTop, sw: 1.4, op: 0.5 },
    ] }] },
    { tf: [{ t: [0, -6] }], g: torso },
    { a: [{ k: 'bob', a: 1, p: 4.4, ph: seed }, { k: 'sway', a: 1.6, p: 5.2, o: [0, 40], ph: seed + 0.3 }], g: [...head, ...hairFront] },
    { tf: [{ t: [0, -6] }], g: arm },
  ];
}

// ------------------------------------------------------------------ helpers
/** Thicken outlines (strokes 1 and up) so the art holds its line weight when drawn small. */
export function heavy(ns: Node[], k: number): Node[] {
  return ns.map((n) => ({ ...n, sw: n.sw && n.sw >= 1 ? n.sw * k : n.sw, g: n.g ? heavy(n.g, k) : n.g }));
}

function starDots(n: number, box: [number, number, number, number], seed: number, size = 1): Node[] {
  const [x, y, w, h] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const r = (0.4 + rnd(i * 1.3 + seed) * 0.8) * size;
    return { c: [x + rnd(i * 3.1 + seed) * w, y + rnd(i * 7.7 + seed * 2) * h, r], fill: i % 4 ? '#FFFFFF' : P.goldLight, a: [{ k: 'twinkle', p: 1.4 + rnd(i + seed) * 2.4, ph: rnd(i * 2 + seed), min: 0.2 }] };
  });
}

/** A spotlight cone from (x, y) pointing at `deg`, sweeping ±a degrees. */
function spotlight(x: number, y: number, deg: number, len: number, w: number, col: string, a: number, ph: number): Node {
  const r = (deg * Math.PI) / 180;
  const ex = x + Math.cos(r) * len;
  const ey = y + Math.sin(r) * len;
  const px = -Math.sin(r) * w;
  const py = Math.cos(r) * w;
  return { a: [{ k: 'sway', a, p: 6, o: [x, y], ph }], g: [{ d: `M${x} ${y}L${ex + px} ${ey + py}L${ex - px} ${ey - py}Z`, fill: lin(x, y, ex, ey, [0, col + 'AA'], [1, col + '00']) }] };
}

const PEN = ['#FF5FB8', '#7DE8FF', '#FFD66B', '#B58CFF', '#FF8FB0'];
/** Glowstick (penlight) held up from (x, y), waving. */
function penlight(x: number, y: number, len: number, i: number, k = 1): Node {
  const col = PEN[i % PEN.length];
  return {
    a: [{ k: 'sway', a: 16, p: 1.3 + (i % 3) * 0.12, o: [x, y], ph: (i % 2) * 0.5 + rnd(i) * 0.1 }],
    g: [
      { d: `M${x} ${y}L${x} ${y - len * 0.3}`, stroke: INK, sw: 3.4 * k },
      { d: `M${x} ${y}L${x} ${y - len * 0.3}`, stroke: '#4A4370', sw: 1.8 * k },
      { d: `M${x} ${y - len * 0.3}L${x} ${y - len}`, stroke: INK, sw: 4.8 * k },
      { d: `M${x} ${y - len * 0.3}L${x} ${y - len}`, stroke: col, sw: 3.2 * k, glow: 4 * k },
      { d: `M${x - 0.5 * k} ${y - len * 0.35}L${x - 0.5 * k} ${y - len * 0.9}`, stroke: '#FFFFFF', sw: 1 * k, op: 0.85 },
    ],
  };
}

/** A filled eighth (or beamed sixteenth) note at (x, y), ~14 tall, outlined with a highlight. */
function note(x: number, y: number, col: string, double = false): Node[] {
  const head = (hx: number, hy: number): Node[] => [
    { e: [hx, hy, 3.6, 2.7], fill: col, stroke: INK, sw: 1.4, tf: [{ r: -22, o: [hx, hy] }] },
    { e: [hx - 1.2, hy - 0.9, 1.2, 0.6], fill: '#FFFFFF', op: 0.9, tf: [{ r: -22, o: [hx - 1.2, hy - 0.9] }] },
  ];
  const stem = (sx: number, y0: number, y1: number): Node[] => [
    { d: `M${sx} ${y0}V${y1}`, stroke: INK, sw: 3.4 },
    { d: `M${sx} ${y0}V${y1}`, stroke: col, sw: 1.6 },
  ];
  if (double) {
    const beam = `M${x + 2.6} ${y - 14}L${x + 12.6} ${y - 16.4}V${y - 12.4}L${x + 2.6} ${y - 10}Z`;
    return [...stem(x + 2.8, y, y - 13), ...stem(x + 12.6, y - 2.4, y - 15.4), { d: beam, fill: col, stroke: INK, sw: 1.3 }, ...head(x, y), ...head(x + 9.8, y - 2.4)];
  }
  const flag = `M${x + 2.8} ${y - 14}C${x + 5} ${y - 10} ${x + 10} ${y - 10} ${x + 8.6} ${y - 4}C${x + 8} ${y - 7.4} ${x + 5.6} ${y - 8.6} ${x + 2.8} ${y - 9}Z`;
  return [...stem(x + 2.8, y, y - 14), { d: flag, fill: col, stroke: INK, sw: 1.2 }, ...head(x, y)];
}

function shootingStar(x: number, y: number, dx: number, dy: number, p: number, ph: number, len = 26): Node {
  const m = Math.hypot(dx, dy);
  const ux = dx / m;
  const uy = dy / m;
  return {
    a: [{ k: 'drift', dx, dy, p, ph }],
    g: [
      { d: `M${x} ${y}L${x - ux * len} ${y - uy * len}`, stroke: lin(x, y, x - ux * len, y - uy * len, [0, '#FFFFFFEE'], [1, '#B58CFF00']), sw: 2.6, glow: 2 },
      { d: star(x, y, 3.4, 1.6), fill: P.goldLight, glow: 3 },
    ],
  };
}

/** Chasing marquee bulbs: three phases of pink and gold. */
function bulb(x: number, y: number, r: number, i: number): Node {
  const col = i % 2 ? P.gold : '#FF6FC0';
  return { g: [{ c: [x, y, r + 0.7], fill: INK }, { c: [x, y, r], fill: col, glow: r * 1.6, a: [{ k: 'twinkle', p: 1.2, ph: (i % 3) / 3, min: 0.45 }] }, { c: [x - r * 0.3, y - r * 0.3, r * 0.3], fill: '#FFFFFF' }] };
}

// ================================================================== AVATAR DECORATION
export function idolDeco(): Illo {
  return {
    vb: [120, 120],
    nodes: [
      // galaxy ring with gold rims and star dust
      { c: [60, 60, 39.5], stroke: INK, sw: 8, fill: 'none' },
      { c: [60, 60, 39.5], stroke: lin(20, 20, 100, 100, [0, '#B58CFF'], [0.5, P.violet], [1, P.lapelDeep]), sw: 6, fill: 'none' },
      { d: arc(60, 60, 40.5, 195, 265), stroke: '#FFFFFF', sw: 1.4, op: 0.7 },
      { c: [60, 60, 43.2], stroke: P.gold, sw: 1.4, fill: 'none' },
      { c: [60, 60, 35.8], stroke: P.gold, sw: 1.2, fill: 'none' },
      ...Array.from({ length: 14 }, (_, i): Node => {
        const a = (i / 14) * Math.PI * 2 + 0.2;
        return { c: [60 + Math.cos(a) * 39.5, 60 + Math.sin(a) * 39.5, 0.7 + (i % 3) * 0.25], fill: '#FFFFFF', a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.4, ph: rnd(i + 2), min: 0.2 }] };
      }),
      { a: [{ k: 'spin', p: 16, o: [60, 60] }], g: [starClip(60, 13, 3.4), starClip(13.5, 66, 2.6), starClip(30, 96, 2.2)] },
      // spotlight glow behind her
      { c: [94, 92, 34], fill: rad(94, 92, 34, [0, '#FF9AD866'], [1, '#FF9AD800']) },
      // HERO: the idol from mid-chest up at the lower right with her mic, tucked behind the ring's inner rim so the
      // photo stays clear (the clip is the canvas with the photo circle cut out)
      { clip: 'M0 0H120V120H0ZM95.8 60A35.8 35.8 0 0 0 24.2 60A35.8 35.8 0 0 0 95.8 60Z', g: [
        { tf: [{ t: [99, 81] }, { s: [0.42, 0.42] }], g: heavy(idol({ seed: 0.1, pose: 'mic', hair: 0.72, hairW: 0.82, blinkAt: 3.9 }), 2.3) },
      ] },
      { d: arc(60, 60, 35.8, -20, 110), stroke: P.gold, sw: 1.2, fill: 'none' },
      { a: [{ k: 'drift', dx: -6, dy: -22, p: 3.6 }], g: note(14, 30, '#FF8FD0') },
      { a: [{ k: 'drift', dx: -4, dy: -12, p: 4.2, ph: 0.5 }], g: note(88, 30, P.cyan, true) },
      tw(110, 42, 3, P.goldLight, 1),
      tw(10, 92, 2.4, '#FFFFFF', 2),
      tw(24, 14, 2.4, P.goldLight, 3),
    ],
  };
}

// ================================================================== NAMEPLATE (360 x 64)
export function idolPlate(): Illo {
  return {
    vb: [360, 64],
    fit: 'slice',
    bg: lin(0, 0, 360, 64, [0, '#2A0F4E'], [0.5, P.nightMid], [1, '#4A2A8E']),
    nodes: [
      // pink stage haze and a spotlight over the name side
      { c: [70, 50, 90], fill: rad(70, 50, 90, [0, '#FF6FC055'], [0.6, '#B58CFF22'], [1, '#B58CFF00']), a: [{ k: 'hover', a: 10, p: 8 }] },
      { op: 0.6, g: [spotlight(40, -6, 70, 80, 22, '#FFB8E6', 8, 0.3)] },
      ...starDots(30, [0, 2, 360, 58], 3),
      spotlight(250, -6, 100, 80, 14, '#FFB8E6', 8, 0),
      spotlight(360, -6, 130, 90, 14, '#9FE8FF', 8, 0.5),
      { c: [312, 34, 36], fill: rad(312, 34, 36, [0, '#FF9AD870'], [1, '#FF9AD800']) },
      // fans' glowsticks along the bottom
      ...[176, 192, 208, 224, 240, 256].map((x, i) => penlight(x, 72, 24 + (i % 3) * 4, i, 0.8)),
      // HERO: head and shoulders
      { tf: [{ t: [312, 34] }, { s: [0.48, 0.48] }], g: heavy(idol({ seed: 0.3, hair: 0.7 }), 1.9) },
      { a: [{ k: 'drift', dx: -10, dy: -22, p: 3.4 }], g: [{ tf: [{ t: [228, 40] }, { s: [0.65, 0.65] }], g: note(0, 0, '#FF8FD0') }] },
      { a: [{ k: 'drift', dx: -8, dy: -20, p: 4, ph: 0.4 }], g: [{ tf: [{ t: [212, 54] }, { s: [0.65, 0.65] }], g: note(0, 0, P.cyan, true) }] },
      shootingStar(170, 6, 70, 30, 3.2, 0.1),
      tw(150, 12, 2.4, P.goldLight, 4),
      tw(276, 10, 2.6, '#FFFFFF', 5),
      tw(14, 12, 2.2, '#FFFFFF', 6),
    ],
  };
}

// ================================================================== WHOLE-CARD FRAME
/**
 * Marquee pillar down a card edge: bulbs every 10 with a gold star plaque every fourth (period 40 tiles cleanly).
 * `base` is where a side tile would start in this piece, so the pattern lines up across the top piece and the tiles.
 */
function pillar(x: number, y0: number, y1: number, base = 0, lights = true): Node[] {
  // body and edges are drawn as vertical runs only (no outline across the top or bottom), so tiles join seamlessly
  const out: Node[] = [
    { d: `M${x - 7} ${y0}H${x + 7}V${y1}H${x - 7}Z`, fill: lin(x - 7, 0, x + 7, 0, [0, '#5A5FD0'], [1, P.lapelDeep]) },
    { d: `M${x - 4.6} ${y0}V${y1}`, stroke: '#8E96FF', sw: 1.2, op: 0.7, cap: 'butt' },
    { d: `M${x - 7.8} ${y0}V${y1}M${x + 7.8} ${y0}V${y1}`, stroke: INK, sw: 1.6, cap: 'butt' },
    { d: `M${x - 6.4} ${y0}V${y1}M${x + 6.4} ${y0}V${y1}`, stroke: P.gold, sw: 1.2, cap: 'butt' },
  ];
  if (!lights) return out;
  for (let y = y0 + 5; y < y1 + 5; y += 10) {
    const i = (((Math.round((y - base - 5) / 10)) % 4) + 4) % 4;
    out.push(i === 3 ? starClip(x, y, 5.4) : bulb(x, y, 2.4, i));
  }
  return out;
}

export function idolFrameTop(): Illo {
  const M: [number, number] = [244, 58];
  return {
    vb: [320, 230],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      spotlight(120, 70, -80, 80, 16, '#FFB8E6', 6, 0),
      spotlight(300, 70, -110, 80, 16, '#9FE8FF', 6, 0.5),
      ...starDots(18, [24, 4, 280, 56], 11),
      // star garland draped across the left
      { d: 'M24 30Q68 58 116 30', stroke: INK, sw: 2.8, fill: 'none' },
      { d: 'M24 30Q68 58 116 30', stroke: P.gold, sw: 1.4, fill: 'none' },
      ...[[36, 37], [52, 42], [69, 44], [86, 42], [102, 37]].map(([x, y], i): Node => ({ a: [{ k: 'sway', a: 10, p: 2.2 + i * 0.2, o: [x, y], ph: i * 0.2 }], g: [{ d: `M${x} ${y}V${y + 4}`, stroke: P.goldShade, sw: 0.9 }, starClip(x, y + 8.6, 4.6, -90, i % 2 ? P.gold : '#FF8FD0', i % 2 ? P.goldShade : '#E0559C')] })),
      // pillars down the card edges (continued by the side tiles)
      ...pillar(10, 40, 230, 230),
      ...pillar(310, 40, 230, 230),
      starClip(10, 40, 8),
      starClip(310, 40, 8),
      // stage rail with chasing bulbs along the card's top edge
      cel('M4 63H316V77H4Z', lin(0, 63, 0, 77, [0, '#5A5FD0'], [1, P.lapelDeep]), 1.8, []),
      { d: 'M4 64H316M4 76H316', stroke: P.gold, sw: 1.2 },
      ...Array.from({ length: 29 }, (_, i) => bulb(20 + i * 10, 70, 2.4, i)),
      // centre crest star
      { tf: [{ t: [160, 56] }], a: [{ k: 'pulse', a: 0.06, p: 2, o: [0, 0] }], g: [{ c: [0, 0, 20], fill: rad(0, 0, 20, [0, '#FFE9A880'], [1, '#FFE9A800']) }, starClip(0, 0, 14)] },
      // HERO: the idol in a round spotlight medallion hanging over the card's top right
      { c: [M[0], M[1], 46], fill: rad(M[0], M[1], 46, [0, '#FF9AD866'], [1, '#FF9AD800']) },
      { c: [M[0], M[1], 40], fill: lin(0, 18, 0, 98, [0, '#3A1E86'], [1, '#7A3FB8']), stroke: INK, sw: 2 },
      { clip: `M${M[0] - 40} ${M[1]}A40 40 0 1 1 ${M[0] + 40} ${M[1]}A40 40 0 1 1 ${M[0] - 40} ${M[1]}Z`, g: [
        { d: `M${M[0] - 6} 14L${M[0] - 40} 100H${M[0] + 40}L${M[0] + 6} 14Z`, fill: lin(0, 14, 0, 100, [0, '#FFE9F855'], [1, '#FFE9F800']) },
        ...starDots(8, [M[0] - 36, 24, 72, 40], 4),
        { tf: [{ t: [M[0], M[1] - 4] }, { s: [0.5, 0.5] }], g: heavy(idol({ seed: 0.6, hair: 0.8 }), 1.5) },
      ] },
      { c: [M[0], M[1], 40], stroke: INK, sw: 6.4, fill: 'none' },
      { c: [M[0], M[1], 40], stroke: lin(0, 18, 0, 98, [0, P.goldLight], [0.5, P.gold], [1, P.goldShade]), sw: 4, fill: 'none' },
      ...Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return bulb(M[0] + Math.cos(a) * 40, M[1] + Math.sin(a) * 40, 1.8, i);
      }),
      starClip(M[0], M[1] - 44, 7),
      { a: [{ k: 'drift', dx: -12, dy: -30, p: 3.6 }], g: note(190, 46, '#FF8FD0') },
      { a: [{ k: 'drift', dx: 10, dy: -24, p: 4.2, ph: 0.5 }], g: note(292, 30, P.cyan, true) },
      shootingStar(150, 8, 50, 20, 3.6, 0.2),
      tw(130, 30, 3, P.goldLight, 7),
      tw(196, 14, 2.6, '#FFFFFF', 8),
      tw(36, 22, 2.4, '#FFFFFF', 9),
    ],
  };
}

export function idolFrameSide(): Illo {
  return { vb: [320, 80], fit: 'meet', anchor: 'top', nodes: [...pillar(10, 0, 80), ...pillar(310, 0, 80)] };
}

export function idolFrameBottom(): Illo {
  return {
    vb: [320, 160],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      ...pillar(10, 0, 96, 0, false),
      ...pillar(310, 0, 96, 0, false),
      // stage floor along the card's bottom edge with footlights
      ...[40, 100, 160, 220, 280].map((x, i): Node => ({ d: `M${x - 9} 86L${x - 22} 52H${x + 22}L${x + 9} 86Z`, fill: lin(0, 86, 0, 52, [0, (i % 2 ? '#9FE8FF' : '#FFB8E6') + '88'], [1, '#FFFFFF00']), a: [{ k: 'twinkle', p: 2.4, ph: i * 0.3, min: 0.4 }] })),
      cel('M0 86H320V104C250 110 70 110 0 104Z', lin(0, 86, 0, 108, [0, '#5A5FD0'], [1, P.lapelDeep]), 2, [{ d: 'M0 88.4H320', stroke: '#8E96FF', sw: 1, op: 0.7 }]),
      { d: 'M0 86H320', stroke: P.gold, sw: 2 },
      ...[40, 100, 160, 220, 280].map((x): Node => ({ d: `M${x - 7} 90A7 5 0 0 1 ${x + 7} 90Z`, fill: P.goldLight, stroke: INK, sw: 1.2, glow: 3 })),
      ...Array.from({ length: 15 }, (_, i) => bulb(30 + i * 18.6, 99, 2, i)),
      // the crowd's glowsticks raised up over the stage edge
      ...[26, 48, 70, 94, 118, 142, 178, 202, 226, 250, 274, 296].map((x, i) => penlight(x, 128, 36 + (i % 3) * 5, i)),
      starClip(10, 100, 8),
      starClip(310, 100, 8),
      tw(130, 70, 2.6, P.goldLight, 3),
      tw(196, 64, 2.2, '#FFFFFF', 4),
    ],
  };
}

// ================================================================== FULL-CARD EFFECT (300 x 560)
/** A cute gold star with a face, squashing and stretching, with a ribbon-of-light tail ending in a twinkle burst. */
function starBuddy(): Node[] {
  const body = star(0, 0, 20, 10.5, 5, -90);
  const tail = 'M-12 6C-26 14 -40 6 -54 12C-62 15 -68 22 -74 20';
  return [
    { d: tail, stroke: lin(-12, 6, -74, 20, [0, '#FF7FC8'], [0.5, '#B58CFF'], [1, '#7DE8FF00']), sw: 7, glow: 4 },
    { d: tail, stroke: '#FFFFFF', sw: 1.6, op: 0.8 },
    // a little gold star popping at the end of the trail
    { tf: [{ t: [-72, 20] }], a: [{ k: 'burst', p: 1.4, o: [0, 0] }], g: [{ d: star(0, 0, 7, 3.2), fill: P.goldLight, glow: 4 }] },
    ...[[-34, 12], [-52, 22]].map(([x, y], i): Node => tw(x, y, 3, i % 2 ? '#FFFFFF' : P.goldLight, 60 + i)),
    { c: [0, 0, 22], fill: rad(0, 0, 22, [0, '#FFE9A866'], [1, '#FFE9A800']) },
    // squash and stretch: x and y scale out of phase
    { a: [{ k: 'flap', a: 0.16, p: 0.9, o: [0, 14] }], g: [{ tf: [{ s: [1, 1] }], a: [{ k: 'pulse', a: 0.08, p: 0.9, o: [0, 14], ph: 0.25 }], g: [
      cel(body, lin(-10, -18, 10, 18, [0, P.goldLight], [0.5, P.gold], [1, P.goldShade]), 2.2, [
        { d: 'M2 -20L22 -4L22 24L-4 24Z', fill: P.goldShade, op: 0.55 },
        { e: [-6, -8, 3.4, 1.8], fill: '#FFFFFF', op: 0.85, tf: [{ r: -30, o: [-6, -8] }] },
      ]),
      { a: [{ k: 'blink', p: 3.8, duty: 0.94, ph: 0.4 - 7.3 / 3.8 }], g: [
        { e: [-4.6, 1.4, 1.9, 2.5], fill: INK }, { e: [4.6, 1.4, 1.9, 2.5], fill: INK },
        { c: [-5.2, 0.4, 0.8], fill: '#FFFFFF' }, { c: [4, 0.4, 0.8], fill: '#FFFFFF' },
      ] },
      { e: [-8.4, 5.4, 2.2, 1.3], fill: P.blush, op: 0.8 },
      { e: [8.4, 5.4, 2.2, 1.3], fill: P.blush, op: 0.8 },
      { d: 'M-2 5.4Q0 7.6 2 5.4', stroke: INK, sw: 1 },
    ] }] },
  ];
}

export function idolEffect(): Illo {
  const conf = (i: number): Node[] => {
    const col = [P.gold, '#FF7FC8', P.cyan, '#B58CFF'][i % 4];
    return i % 3 === 2
      ? [{ d: heart(0, 0, 4.4), fill: '#FF7FC8', stroke: INK, sw: 1.2 }, { c: [-1.6, -1.6, 0.8], fill: '#FFFFFF' }]
      : [{ d: star(0, 0, 5.4, 2.5), fill: col, stroke: INK, sw: 1.2, glow: 2 }, { c: [-1.2, -1.4, 0.8], fill: '#FFFFFF' }];
  };
  const fall = (box: [number, number, number, number], seed: number, n: number, dx: number) =>
    emitter({
      n, box, dx, dy: 600, p: 9, seed, scale: [0.8, 1.3], sprite: conf,
      extra: (i) => [{ k: 'spin', p: 2.4 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 5, p: 2 + rnd(i), ph: rnd(i) }],
    });
  const rise = (box: [number, number, number, number], seed: number, dx: number) =>
    emitter({
      n: 6, box, dx, dy: -560, p: 8, seed, scale: [1, 1.3],
      sprite: (i) => note(0, 0, ['#FF8FD0', P.cyan, P.gold][(i + seed) % 3], i % 2 === 1),
      extra: (i) => [{ k: 'sway', a: 14, p: 2 + rnd(i), o: [0, 0] }],
    });
  return {
    vb: [300, 560],
    fit: 'meet',
    anchor: 'top',
    nodes: [
      // faint spotlight wash from the top corners
      { op: 0.1, g: [spotlight(0, -10, 62, 320, 46, '#FFB8E6', 10, 0), spotlight(300, -10, 118, 320, 46, '#9FE8FF', 10, 0.5)] },
      // star and heart confetti falling down both edges; notes rising; the text column stays clear
      // left edge: confetti only over the cover band, notes only up the lower card, so the text column stays clear
      ...emitter({
        n: 5, box: [4, -20, 16, 10], dx: 4, dy: 150, p: 4, seed: 4, scale: [0.8, 1.1], sprite: conf,
        extra: (i) => [{ k: 'spin', p: 2.4 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
      }),
      ...emitter({
        n: 4, box: [12, 560, 4, 10], dx: 2, dy: -290, p: 5, seed: 9, scale: [1, 1.2],
        sprite: (i) => note(0, 0, ['#FF8FD0', P.cyan, P.gold][i % 3], i % 2 === 1),
        extra: (i) => [{ k: 'sway', a: 10, p: 2 + rnd(i), o: [0, 0] }],
      }),
      ...fall([272, -20, 12, 20], 14, 10, 0),
      ...fall([40, 290, 220, 10], 24, 6, 14),
      ...rise([268, 560, 4, 10], 19, -2),
      // a few big hearts and sparkles drifting slowly up through the lower middle
      ...[[90, 400, '#FF7FC8'], [196, 360, P.goldLight], [140, 330, '#B58CFF'], [236, 410, '#FF7FC8']].map(([x, y, c], i): Node => ({
        a: [{ k: 'drift', dx: (i % 2 ? -1 : 1) * 10, dy: -90, p: 7 + i, ph: i / 4 }, { k: 'hover', a: 6, p: 3 + i * 0.4 }],
        g: i % 2
          ? [{ d: sparkle(x as number, y as number, 9), fill: c as string, glow: 5 }, { c: [x as number, y as number, 1.6], fill: '#FFFFFF' }]
          : [{ d: heart(x as number, y as number, 8), fill: c as string, stroke: INK, sw: 1.6, glow: 3 }, { e: [(x as number) - 3, (y as number) - 2.4, 1.8, 1.1], fill: '#FFFFFF', op: 0.9 }],
      })),
      shootingStar(40, 30, 200, 60, 5, 0),
      shootingStar(260, 300, -180, 70, 6.4, 0.5),
      // HERO: her star companion swooping across the lower card on a ribbon of light
      { a: [{ k: 'hover', a: 70, p: 14 }, { k: 'bob', a: 14, p: 4.6 }], g: [{ tf: [{ t: [150, 470] }], a: [{ k: 'sway', a: 12, p: 2.4, o: [0, 0] }], g: starBuddy() }] },
      ...[[16, 120], [284, 200], [18, 330], [282, 420], [150, 20], [40, 520], [266, 60]].map(([x, y], i) => tw(x, y, 3.6, i % 2 ? '#FFFFFF' : P.goldLight, 30 + i)),
    ],
  };
}

// ================================================================== PROFILE COVER (320 x 120)
/** A box truss: two rails with a zigzag lattice between, from (x0,y0) to (x1,y1), width w. */
function truss(x0: number, y0: number, x1: number, y1: number, w: number): Node[] {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const px = -uy * (w / 2);
  const py = ux * (w / 2);
  let z = '';
  const n = Math.max(2, Math.round(len / w));
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * len;
    const s = i % 2 ? 1 : -1;
    z += `${i ? 'L' : 'M'}${(x0 + ux * t + px * s).toFixed(1)} ${(y0 + uy * t + py * s).toFixed(1)}`;
  }
  const r1 = `M${x0 + px} ${y0 + py}L${x1 + px} ${y1 + py}`;
  const r2 = `M${x0 - px} ${y0 - py}L${x1 - px} ${y1 - py}`;
  return [
    { d: z, stroke: INK, sw: 2.2, fill: 'none' },
    { d: z, stroke: P.silverShade, sw: 1, fill: 'none' },
    { d: r1 + r2, stroke: INK, sw: 3.4 },
    { d: r1 + r2, stroke: P.silver, sw: 1.8 },
  ];
}

export function idolCover(): Illo {
  const head = (x: number, y: number, r: number): Node => ({ e: [x, y, r, r * 1.1], fill: '#1A1040' });
  return {
    vb: [320, 120],
    fit: 'slice',
    anchor: 'bottom',
    bg: lin(0, 0, 0, 120, [0, P.night], [0.6, P.nightMid], [1, '#4A2280']),
    nodes: [
      ...starDots(40, [0, 0, 320, 90], 21),
      { c: [212, 56, 64], fill: rad(212, 56, 64, [0, '#FF9AD880'], [0.6, '#B58CFF30'], [1, '#B58CFF00']) },
      // stage truss behind her: two towers and a top beam with hanging spot cans and chasing bulbs
      ...truss(122, 12, 122, 124, 8),
      ...truss(304, 12, 304, 124, 8),
      ...truss(116, 12, 310, 12, 8),
      ...[150, 182, 244, 276].map((x, i): Node => ({ g: [
        spotlight(x, 22, 90 + (i < 2 ? -14 : 14), 110, 14, i % 2 ? '#9FE8FF' : '#FFB8E6', 8, i * 0.25),
        { r: [x - 4, 15, 8, 8, 2], fill: '#2E2A58', stroke: INK, sw: 1.1 },
        { e: [x, 23.4, 3.6, 1.6], fill: P.goldLight, glow: 3 },
      ] })),
      ...Array.from({ length: 12 }, (_, i) => bulb(134 + i * 14.6, 18.4, 1.6, i)),
      spotlight(30, -8, 50, 150, 26, '#FFB8E6', 10, 0),
      // the crowd's glowsticks, behind her torso
      ...[96, 122, 148, 176, 204, 232, 260, 288, 314, 6, 34, 62].map((x, i) => penlight(x + 6, 116, 26 + (i % 3) * 4, i)),
      // HERO: the idol, waist up, mic raised to the crowd
      { tf: [{ t: [212, 46] }, { s: [0.56, 0.56] }], g: heavy(idol({ seed: 0.8, pose: 'cheer', hair: 0.9 }), 1.5) },
      { a: [{ k: 'drift', dx: -16, dy: -30, p: 3.6 }], g: note(160, 62, '#FF8FD0') },
      { a: [{ k: 'drift', dx: 14, dy: -30, p: 4.2, ph: 0.5 }], g: note(278, 70, P.cyan, true) },
      shootingStar(40, 14, 80, 30, 4, 0.3),
      // the crowd in silhouette in front of the stage
      ...[[0, 114, 10], [22, 118, 11], [44, 113, 10], [70, 117, 11], [96, 112, 10], [120, 118, 11], [146, 113, 10], [172, 118, 11], [200, 113, 10], [226, 118, 11], [252, 113, 10], [278, 118, 11], [304, 113, 10], [326, 118, 11]].map(([x, y, r]) => head(x, y, r)),
      tw(40, 40, 3, P.goldLight, 1),
      tw(94, 24, 2.6, '#FFFFFF', 2),
      tw(70, 70, 2.2, '#FFFFFF', 3),
    ],
  };
}
