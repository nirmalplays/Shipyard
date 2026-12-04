// HD profile covers. View box 320 x 120, sliced to the banner and kept at the bottom.
// The avatar overlaps the bottom-left corner, so each scene keeps that corner calm and puts the focus centre-right.
// Style: layered painted scenes (far, mid, near, atmosphere), cel-shaded focal objects with a dark outline, lots of cheap motion.
import { Illo, leaf, lin, Node, rad, rnd, sparkle } from './kit';

const W = 320;
const H = 120;
const f1 = (n: number) => Math.round(n * 100) / 100;

// ------------------------------------------------------------------ shared helpers
/** Circle as a closed sub-path, so several can be unioned into one silhouette or clip. */
const circ = (x: number, y: number, r: number) => `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(r * 2)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-r * 2)} 0Z`;

/** Point on a quadratic curve. */
const qpt = (p0: number[], p1: number[], p2: number[], t: number) => [
  (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
  (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
];

const starField = (n: number, box: [number, number, number, number], seed: number, col = '#FFFFFF'): Node[] =>
  Array.from({ length: n }, (_, i): Node => {
    const x = box[0] + rnd(i * 3.1 + seed) * box[2];
    const y = box[1] + rnd(i * 7.7 + seed) * box[3];
    const k = rnd(i * 1.9 + seed * 9);
    const tw = { k: 'twinkle' as const, p: 1.6 + rnd(i) * 2.4, ph: rnd(i + 2), min: 0.25 };
    if (k > 0.9) return { d: sparkle(x, y, 2.4), fill: col, glow: 1.6, a: [tw] };
    return { c: [x, y, k > 0.6 ? 0.75 : 0.45], fill: col, a: [tw] };
  });

/** Pine silhouette: drooping tiers, slightly ragged, on a short trunk. */
function pine(x: number, base: number, h: number, w: number, seed: number) {
  const n = 6;
  const R: string[] = [];
  const L: string[] = [];
  for (let t = 0; t < n; t++) {
    const yb = base - h * 0.1 - h * 0.9 * (1 - (t + 1) / n);
    const hw = (w / 2) * (0.25 + 0.75 * ((t + 1) / n)) * (0.88 + 0.24 * rnd(t * 3.3 + seed));
    const hl = (w / 2) * (0.25 + 0.75 * ((t + 1) / n)) * (0.88 + 0.24 * rnd(t * 4.1 + seed + 1));
    const notch = h * 0.045;
    R.push(`L${f1(x + hw * 0.55)} ${f1(yb - notch * 1.6)}L${f1(x + hw)} ${f1(yb + notch * 0.4)}L${f1(x + hw * 0.35)} ${f1(yb - notch * 0.2)}`);
    L.unshift(`L${f1(x - hl * 0.35)} ${f1(yb - notch * 0.2)}L${f1(x - hl)} ${f1(yb + notch * 0.4)}L${f1(x - hl * 0.55)} ${f1(yb - notch * 1.6)}`);
  }
  const tw = Math.max(0.8, w * 0.05);
  return `M${f1(x)} ${f1(base - h)}${R.join('')}L${f1(x + tw)} ${f1(base - h * 0.1)}L${f1(x + tw)} ${f1(base)}L${f1(x - tw)} ${f1(base)}L${f1(x - tw)} ${f1(base - h * 0.1)}${L.join('')}Z`;
}

/** Rows of rectangular buildings along a base line, plus lit window spots. */
function blocks(x0: number, x1: number, base: number, minH: number, maxH: number, minW: number, maxW: number, seed: number, gap = 1) {
  let d = '';
  const wins: [number, number][] = [];
  const tops: [number, number, number][] = [];
  for (let x = x0, i = 0; x < x1; i++) {
    const w = minW + rnd(i * 2.3 + seed) * (maxW - minW);
    const h = minH + rnd(i * 5.1 + seed) * (maxH - minH);
    const top = base - h;
    d += `M${f1(x)} ${base}V${f1(top)}H${f1(x + w)}V${base}Z`;
    if (rnd(i + seed * 3) > 0.7) d += `M${f1(x + w * 0.3)} ${f1(top)}v-2.4h${f1(w * 0.3)}v2.4Z`;
    tops.push([x, top, w]);
    for (let wy = top + 3; wy < base - 2; wy += 3.6) for (let wx = x + 1.8; wx < x + w - 2.4; wx += 3.2) if (rnd(wx * 1.7 + wy * 3.1 + seed) > 0.62) wins.push([wx, wy]);
    x += w + gap * rnd(i + seed);
  }
  return { d, wins, tops };
}

const zee = (x: number, y: number, s: number) => `M${f1(x)} ${f1(y)}h${f1(s)}l${f1(-s)} ${f1(s)}h${f1(s)}`;

// ================================================================== 1. LOFI ROOM
const INK = '#1A1030';
const WIN = { x: 112, y: 6, w: 196, h: 76 };
const cityFar = blocks(WIN.x - 4, WIN.x + WIN.w + 4, 80, 12, 34, 7, 14, 21, 0.6);
const cityNear = blocks(WIN.x - 4, WIN.x + WIN.w + 4, 80, 6, 24, 9, 18, 34, 1.4);
const lightCols = ['#FFD27A', '#FFB4D6', '#8FE6FF', '#FFE9A8'];
const fairyA = [100, 7];
const fairyB = [160, 30];
const fairyC = [214, 10];
const fairyD = [268, 30];
const fairyE = [318, 8];
const fairyBulbs: Node[] = [];
[[fairyA, fairyB, fairyC], [fairyC, fairyD, fairyE]].forEach(([p0, p1, p2], s) => {
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const [x, y] = qpt(p0, p1, p2, t);
    const col = lightCols[(i + s * 2) % 4];
    fairyBulbs.push({
      a: [{ k: 'twinkle', p: 2.2 + rnd(i * 3 + s) * 1.8, ph: rnd(i * 7 + s * 3), min: 0.45 }],
      g: [
        { c: [x, y + 2.4, 4.2], fill: rad(x, y + 2.4, 4.2, [0, col + '88'], [1, col + '00']) },
        { d: `M${f1(x)} ${f1(y)}v1`, stroke: '#3A2F5C', sw: 1.2 },
        { e: [x, y + 2.4, 1.3, 1.7], fill: col, glow: 2.5 },
        { c: [x - 0.4, y + 1.9, 0.45], fill: '#FFFFFF' },
      ],
    });
  }
});

const codeCols = ['#FF7EB6', '#7FE3FF', '#C3A6FF', '#FFD27A', '#8FF0B0'];
const codeLines: Node[] = [];
for (let i = 0; i < 7; i++) {
  const y = 53.5 + i * 3.6;
  const indent = [0, 1, 2, 2, 1, 2, 0][i];
  let x = 181 + indent * 4.5;
  codeLines.push({ r: [175.5, y, 2.6, 1.4, 0.5], fill: '#4C5A8F' });
  const segs = 1 + Math.floor(rnd(i * 4.4 + 2) * 3);
  for (let s = 0; s < segs; s++) {
    const w = 4 + rnd(i * 9.1 + s * 2.2) * 12;
    if (x + w > 234) break;
    codeLines.push({ r: [x, y, w, 1.5, 0.75], fill: codeCols[Math.floor(rnd(i * 3.7 + s * 5.9) * 5)] });
    x += w + 1.8;
  }
}

const CAT_BODY = 'M112 90C109 80 117 71.5 131 71.5C145 71.5 152 79 152 90Z';
const CAT_HEAD = 'M141 90C137 89 136 83 138.5 79.5L139.2 73.2L143.8 77C146.2 76.3 148.8 76.3 151.2 77L155.6 73.2L156.4 79.5C159 83 158 89 154 90Z';
const PLANT_POT = 'M285 77H307L304.5 90.5H287.5Z';
const MUG = 'M252 77.5H267V87.5C267 89.7 265.4 90.8 263.4 90.8H255.6C253.6 90.8 252 89.7 252 87.5Z';

const steam = (x: number, ph: number): Node => ({
  a: [{ k: 'drift', dx: 1, dy: -11, p: 3.4, ph }, { k: 'twinkle', p: 3.4, ph, min: 0 }],
  g: [{ d: `M${x} 75C${x - 3} 71 ${x + 3} 68 ${x} 64C${x - 2.5} 61 ${x + 1.5} 58.5 ${x} 56.5`, stroke: '#FFFFFFAA', sw: 1.5, cap: 'round', glow: 1.5 }],
});

const lofi_room: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#221C46'], [1, '#17122F']),
  nodes: [
    // ---------------- back wall: dim, calm left side with a shelf and a little print
    { r: [0, 0, 112, 92], fill: rad(40, 20, 110, [0, '#3A2D6400'], [0.2, '#00000000'], [1, '#0A061833']) },
    { r: [24, 16, 30, 22, 1.5], fill: '#2E2658', stroke: '#140E2A', sw: 1.2 },
    { r: [27, 19, 24, 16, 1], fill: lin(0, 19, 0, 35, [0, '#3C3A7A'], [1, '#7A4F8F']) },
    { c: [43, 24, 3], fill: '#FFE3B0', op: 0.8 },
    { d: 'M27 35L34 27L38 31L43 25L51 35Z', fill: '#241C4A' },
    { r: [12, 52, 72, 2.6, 1], fill: '#3A2C5E' },
    { r: [12, 54.6, 72, 1.2], fill: '#120C26' },
    { r: [18, 40, 4, 12, 0.6], fill: '#5B4A9A' },
    { r: [22.5, 42, 3.4, 10, 0.6], fill: '#8A5A8F' },
    { r: [26.4, 43.5, 4.2, 8.5, 0.6], fill: '#3F6A8A' },
    { d: 'M31 52L33.5 43L37 43.8L34.6 52Z', fill: '#6E5AA0' },
    { d: 'M64 52H74L73 47H65Z', fill: '#7A5A8A' },
    { d: leaf(69, 47, 7, 2.2, -110), fill: '#4E8A72' },
    { d: leaf(69, 47, 6, 2, -60), fill: '#5FA383' },
    { d: leaf(69, 47, 5, 1.8, -150), fill: '#3E7A66' },

    // ---------------- window: night city
    { r: [WIN.x, WIN.y, WIN.w, WIN.h], fill: lin(0, WIN.y, 0, WIN.y + WIN.h, [0, '#0F1640'], [0.55, '#2E2766'], [1, '#7A4C8E']) },
    ...starField(26, [WIN.x, WIN.y + 2, WIN.w, 34], 5, '#E8E6FF'),
    { c: [282, 22, 16], fill: rad(282, 22, 16, [0, '#FFF1C988'], [1, '#FFF1C900']) },
    { c: [282, 22, 6.5], fill: rad(280, 20, 7, [0, '#FFFBEA'], [1, '#FFE2A6']), glow: 6 },
    { c: [279.5, 21, 1.3], fill: '#F0D59A', op: 0.7 },
    { c: [284, 24.5, 0.9], fill: '#F0D59A', op: 0.7 },
    {
      a: [{ k: 'drift', dx: -60, dy: 20, p: 9, ph: 0.6 }],
      g: [{ d: 'M250 10l8 -2.6', stroke: '#FFFFFF', sw: 0.9, cap: 'round', glow: 1.5 }],
    },
    { d: cityFar.d, fill: lin(0, 46, 0, 80, [0, '#3C3478'], [1, '#4A3A82']) },
    { r: [WIN.x, 56, WIN.w, 24], fill: lin(0, 56, 0, 80, [0, '#FF8FC800'], [1, '#FF8FC833']) },
    { d: cityNear.d, fill: '#1E1840' },
    ...Array.from({ length: 5 }, (_, gI): Node => ({
      a: [{ k: 'twinkle', p: 2.6 + gI * 0.9, ph: gI / 5, min: 0.4 }],
      g: cityNear.wins.filter((_, i) => i % 5 === gI).map(([x, y], i): Node => ({ r: [x, y, 1.3, 1.7], fill: lightCols[Math.floor(rnd(i * 3 + gI) * 4)] })),
    })),
    ...cityFar.wins.filter((_, i) => i % 3 === 0).map(([x, y]): Node => ({ r: [x, y, 1, 1.2], fill: '#B9A8FF', op: 0.5 })),
    { c: [cityFar.tops[9][0] + 2, cityFar.tops[9][1] - 3, 0.9], fill: '#FF5577', glow: 2, a: [{ k: 'blink', p: 1.6, duty: 0.5 }] },
    // glass sheen
    { d: 'M130 6L150 6L120 82L112 82L112 50Z', fill: '#FFFFFF', op: 0.04 },
    { d: 'M232 6L240 6L212 82L204 82Z', fill: '#FFFFFF', op: 0.035 },
    // frame + mullions
    { r: [WIN.x, WIN.y, WIN.w, WIN.h], stroke: '#3B3168', sw: 4 },
    { r: [WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4], stroke: '#140E2A', sw: 1 },
    { d: `M210 ${WIN.y}V${WIN.y + WIN.h}`, stroke: '#3B3168', sw: 3 },
    { d: `M${WIN.x} 44H${WIN.x + WIN.w}`, stroke: '#3B3168', sw: 2.4 },
    { d: `M${WIN.x + 2} ${WIN.y + 2.2}H${WIN.x + WIN.w - 2}`, stroke: '#5A4C94', sw: 0.8 },
    // sill
    { r: [WIN.x - 6, 81, WIN.w + 12, 4, 1], fill: '#43386F' },
    { r: [WIN.x - 6, 81, WIN.w + 12, 1], fill: '#6A5BA6' },

    // ---------------- curtains
    {
      a: [{ k: 'sway', a: 0.8, p: 7, o: [104, 0] }],
      g: [
        { d: 'M94 0H116C114 20 112 36 108 50C112 62 114 74 113 84H98C100 70 101 60 99 50C96 34 95 18 94 0Z', fill: lin(94, 0, 116, 0, [0, '#2E2458'], [0.5, '#4A3A82'], [1, '#3A2E6A']) },
        { d: 'M101 0C102 16 103 34 103 50M108 0C108 18 107 36 106 50M103 52C104 64 104 74 104 84M108 52C109 64 109 74 109 84', stroke: '#251C48', sw: 1 },
        { d: 'M98 48C102 51 106 51 111 48V52C106 55 102 55 98 52Z', fill: '#FFB4D6' },
        { d: 'M115 0C113 20 111 36 108 50C111 62 113 74 113 84', stroke: '#8E7BD8', sw: 0.7, op: 0.8 },
      ],
    },
    { d: 'M308 0H320V84H312C314 70 314 60 312 50C310 34 309 18 308 0Z', fill: lin(308, 0, 320, 0, [0, '#4A3A82'], [1, '#2A2050']) },
    { d: 'M308.5 0C309.5 18 310.5 34 312 50C314 60 314 70 312 84', stroke: '#8E7BD8', sw: 0.7, op: 0.8 },
    // fairy lights over the window
    { d: `M${fairyA[0]} ${fairyA[1]}Q${fairyB[0]} ${fairyB[1]} ${fairyC[0]} ${fairyC[1]}Q${fairyD[0]} ${fairyD[1]} ${fairyE[0]} ${fairyE[1]}`, stroke: '#3A2F5C', sw: 0.8 },
    ...fairyBulbs,

    // ---------------- monitor glow on the wall and desk
    { tf: [{ s: [1.8, 1], o: [206, 66] }], g: [{ c: [206, 66, 42], fill: rad(206, 66, 42, [0, '#7FB8FF48'], [0.6, '#7FB8FF18'], [1, '#7FB8FF00']) }] },

    // ---------------- desk
    { d: 'M62 88H320V93H58Z', fill: lin(0, 88, 0, 93, [0, '#6E4F7E'], [1, '#4A3460']) },
    { r: [58, 93, 262, 27], fill: lin(0, 93, 0, H, [0, '#2C1F46'], [1, '#160F2A']) },
    { d: 'M58 93H320', stroke: '#8A6CB0', sw: 0.6 },
    { tf: [{ s: [12, 1], o: [206, 91] }], g: [{ c: [206, 91, 5], fill: rad(206, 91, 5, [0, '#8FD0FF55'], [1, '#8FD0FF00']) }] },
    // LED strip under the desk lip
    { r: [58, 93, 262, 14], fill: lin(0, 93, 0, 107, [0, '#FF6FCF55'], [1, '#FF6FCF00']), a: [{ k: 'twinkle', p: 5, min: 0.6 }] },
    { d: 'M60 93.6H320', stroke: '#FFB4EC', sw: 0.8, glow: 2, a: [{ k: 'twinkle', p: 5, min: 0.6 }] },
    // headphones hanging off the desk
    {
      a: [{ k: 'sway', a: 3, p: 4.6, o: [272, 94] }],
      g: [
        { d: 'M264 106C264 97 280 97 280 106', stroke: INK, sw: 3 },
        { d: 'M264 106C264 97 280 97 280 106', stroke: '#C3A6FF', sw: 1.6 },
        { r: [261.5, 104, 5, 8, 2.2], fill: '#7A5CC8', stroke: INK, sw: 1 },
        { r: [277.5, 104, 5, 8, 2.2], fill: '#7A5CC8', stroke: INK, sw: 1 },
        { r: [262.6, 105, 1.4, 5.6, 0.7], fill: '#D8C8FF' },
        { r: [278.6, 105, 1.4, 5.6, 0.7], fill: '#D8C8FF' },
        { c: [272, 95, 1.2], fill: '#8A7AB8', stroke: INK, sw: 0.6 },
      ],
    },
    { r: [64, 98, 48, 18, 2], fill: '#22183A', stroke: '#120A22', sw: 0.8 },
    { r: [84, 105, 8, 1.6, 0.8], fill: '#4A3A6E' },

    // books stacked behind the cat
    { r: [94, 82.5, 22, 5.5, 1], fill: '#5A3E8C', stroke: INK, sw: 1 },
    { r: [96, 77.5, 18, 5, 1], fill: '#C2607E', stroke: INK, sw: 1 },
    { r: [96, 79.2, 18, 1, 0], fill: '#FFC9DA', op: 0.7 },
    { r: [93, 85.5, 22, 1, 0], fill: '#A98BE0', op: 0.6 },

    // ---------------- monitor
    { d: 'M202 82H210L211.5 89H200.5Z', fill: '#2A2246', stroke: INK, sw: 1 },
    { e: [206, 89.3, 11, 1.6], fill: '#2A2246', stroke: INK, sw: 1 },
    { r: [170, 45, 72, 39, 3], fill: '#2A2246', stroke: INK, sw: 1.6 },
    { r: [173, 47.5, 66, 33, 1.5], fill: lin(173, 47, 239, 80, [0, '#1C2A5E'], [1, '#2A1E58']) },
    { r: [173, 47.5, 66, 3.6, 1.5], fill: '#2E3C78' },
    { c: [176, 49.3, 0.8], fill: '#FF7EB6' },
    { c: [178.6, 49.3, 0.8], fill: '#FFD27A' },
    { c: [181.2, 49.3, 0.8], fill: '#8FF0B0' },
    ...codeLines,
    { r: [215, 75, 2, 2.4], fill: '#E8F4FF', glow: 1.5, a: [{ k: 'blink', p: 1.1, duty: 0.55 }] },
    { d: 'M214 48L226 48L208 80L196 80Z', fill: '#FFFFFF', op: 0.05 },
    { r: [170, 45, 72, 39, 3], stroke: '#8FA8FF', sw: 0.5, op: 0.5 },
    // sticky note on the bezel (the story detail)
    { tf: [{ r: 8, o: [238, 46] }], g: [{ r: [234, 42, 8, 8, 0.6], fill: '#FFE07A', stroke: INK, sw: 0.7 }, { d: 'M235.5 45h5M235.5 47h4', stroke: '#C2607E', sw: 0.6 }] },
    // keyboard + mouse
    { d: 'M182 91H232L235 95H179Z', fill: '#3A2F5C', stroke: INK, sw: 1 },
    ...Array.from({ length: 2 }, (_, j): Node => ({ d: Array.from({ length: 12 }, (_, i) => `M${f1(183.5 + j * -1.2 + i * 4.1)} ${f1(92.2 + j * 1.5)}h2.6`).join(''), stroke: '#B4A6E8', sw: 0.9, op: 0.8 })),
    { d: 'M190 94.6H222', stroke: '#B4A6E8', sw: 0.9, op: 0.8 },
    { e: [243, 93, 3, 1.8], fill: '#3A2F5C', stroke: INK, sw: 0.9 },

    // ---------------- mug + steam
    steam(257, 0),
    steam(262, 0.5),
    {
      clip: MUG,
      g: [
        { d: MUG, fill: '#F49BB8' },
        { r: [262, 77, 6, 14], fill: '#D06A90' },
        { r: [252, 81, 15, 2.2], fill: '#FFFFFF', op: 0.85 },
        { r: [254, 79, 1.6, 10, 0.8], fill: '#FFD6E4' },
      ],
    },
    { d: MUG, stroke: INK, sw: 1.3 },
    { d: 'M267 79.5C272.5 79.5 272.5 87 267 87', stroke: INK, sw: 3.4 },
    { d: 'M267 79.5C272.5 79.5 272.5 87 267 87', stroke: '#F49BB8', sw: 1.6 },
    { e: [259.5, 77.6, 7.5, 1.4], fill: '#5A2F2A', stroke: INK, sw: 0.9 },
    { d: 'M260 83.5l1.3 -1.3a0.9 0.9 0 0 1 1.3 1.3l-2.6 2.6l-2.6 -2.6a0.9 0.9 0 0 1 1.3 -1.3Z', fill: '#FFFFFF' },

    // ---------------- plant
    {
      a: [{ k: 'sway', a: 2.5, p: 5, o: [296, 77] }],
      g: [
        { d: leaf(296, 77, 26, 6, -100), fill: '#3E8A6A', stroke: INK, sw: 0.9 },
        { d: leaf(296, 77, 22, 5.5, -128), fill: '#4FA57E', stroke: INK, sw: 0.9 },
        { d: leaf(296, 77, 20, 5, -66), fill: '#5FB98C', stroke: INK, sw: 0.9 },
        { d: leaf(296, 77, 15, 4.4, -150), fill: '#3E8A6A', stroke: INK, sw: 0.9 },
        { d: leaf(296, 77, 16, 4.4, -35), fill: '#4FA57E', stroke: INK, sw: 0.9 },
        { d: 'M296 77L294 55M296 77L284 62M296 77L304 60', stroke: '#2C6A50', sw: 0.6, op: 0.8 },
        { d: 'M294.5 64C293.5 60 294 57 295 54', stroke: '#BDF5D0', sw: 0.8, op: 0.7 },
      ],
    },
    { a: [{ k: 'sway', a: 4, p: 4.2, o: [306, 80] }], g: [{ d: 'M306 80C312 84 311 92 314 98', stroke: '#3E8A6A', sw: 1.2 }, { d: leaf(310, 86, 5, 2, 70), fill: '#5FB98C', stroke: INK, sw: 0.6 }, { d: leaf(313, 95, 4.4, 1.8, 100), fill: '#4FA57E', stroke: INK, sw: 0.6 }] },
    {
      clip: PLANT_POT,
      g: [{ d: PLANT_POT, fill: '#E9A37A' }, { r: [298, 76, 10, 16], fill: '#B9704E' }, { r: [284, 77, 24, 2.8], fill: '#FFD2B0' }],
    },
    { d: PLANT_POT, stroke: INK, sw: 1.3 },

    // ---------------- sleeping cat (curled on the desk, breathing)
    {
      a: [{ k: 'pulse', a: 0.025, p: 3.2, o: [132, 90] }],
      g: [
        {
          clip: CAT_BODY,
          g: [
            { d: CAT_BODY, fill: '#F2A35E' },
            { d: 'M108 72C116 74 124 80 126 92H108Z', fill: '#C8743E' },
            { e: [128, 75, 14, 3.4], fill: '#FFD39A' },
            { d: 'M124 72C122 77 122 80 124 84M131 71.5C130 76 130 79 131.5 83M138 72.5C139 76 139 79 137.6 82', stroke: '#C8743E', sw: 1.6, cap: 'round' },
            { d: 'M146 75C150 79 152 84 152 90', stroke: '#9FE6FF', sw: 1.4, op: 0.9 },
          ],
        },
        { d: CAT_BODY, stroke: INK, sw: 1.5 },
        // tail wrapping round the front
        { d: 'M113 88C118 93.5 132 93.5 141 89.5', stroke: INK, sw: 5 },
        { d: 'M113 88C118 93.5 132 93.5 141 89.5', stroke: '#F2A35E', sw: 2.8 },
        { d: 'M118 91.5l1.5 -2.4M124 92.4l1 -2.6M130 92.2l0.6 -2.6', stroke: '#C8743E', sw: 1 },
        {
          clip: CAT_HEAD,
          g: [
            { d: CAT_HEAD, fill: '#F7AE6A' },
            { d: 'M136 82C140 88 148 91 160 88V92H136Z', fill: '#C8743E' },
            { e: [145, 79.5, 4, 1.4], fill: '#FFD9A8' },
            { d: 'M146.5 76.6L148 79.5M149.6 76.6L149.6 79.5', stroke: '#C8743E', sw: 0.9 },
            { d: 'M156.5 80C157.5 83 157.2 86 155.5 88.5', stroke: '#9FE6FF', sw: 1.2 },
          ],
        },
        { d: CAT_HEAD, stroke: INK, sw: 1.5 },
        { d: 'M140.4 75.5L141.2 78.2L142.6 77.2ZM154.4 75.5L153.6 78.2L152.2 77.2Z', fill: '#FF9DB8' },
        { d: 'M141.8 84C143 85.3 144.6 85.3 145.8 84M150.2 84C151.4 85.3 153 85.3 154.2 84', stroke: INK, sw: 0.9, cap: 'round' },
        { e: [148, 86.2, 0.9, 0.6], fill: '#E0607E' },
        { e: [142, 86.8, 1.6, 0.8], fill: '#FF7E9E', op: 0.55 },
        { e: [154, 86.8, 1.6, 0.8], fill: '#FF7E9E', op: 0.55 },
        // front paws tucked under the chin
        { e: [144.5, 89.6, 2.6, 1.3], fill: '#FFE3C2', stroke: INK, sw: 0.9 },
        { e: [151, 89.6, 2.6, 1.3], fill: '#FFE3C2', stroke: INK, sw: 0.9 },
      ],
    },
    ...[0, 0.33, 0.66].map((ph, i): Node => ({
      a: [{ k: 'drift', dx: 8, dy: -14, p: 4.5, ph }, { k: 'twinkle', p: 4.5, ph, min: 0 }],
      g: [{ d: zee(158 + i * 0.5, 72 - i * 0.5, 2.6 + i * 0.6), stroke: '#E8E0FF', sw: 0.9, cap: 'round', glow: 1 }],
    })),
    // floating dust in the monitor light
    ...Array.from({ length: 8 }, (_, i): Node => ({
      a: [{ k: 'bob', a: 2, p: 4 + rnd(i) * 3, ph: rnd(i + 3) }, { k: 'twinkle', p: 2 + rnd(i + 1) * 2, ph: rnd(i + 5), min: 0.1 }],
      g: [{ c: [170 + rnd(i * 2.2) * 80, 50 + rnd(i * 4.4) * 32, 0.5], fill: '#CDEBFF' }],
    })),
  ],
};

// ================================================================== 2. CLOUD CASTLE
const CC = '#4A3670';
const GOLD = '#FFC861';
type Bump = [number, number, number];
const arcPt = (x: number, y: number, r: number, deg: number) => `${f1(x + Math.cos((deg * Math.PI) / 180) * r)} ${f1(y + Math.sin((deg * Math.PI) / 180) * r)}`;
/** Crescent highlight on the top-left of a bump. */
const crescent = (x: number, y: number, r: number) => `M${arcPt(x, y, r * 0.8, 195)}A${f1(r * 0.8)} ${f1(r * 0.8)} 0 0 1 ${arcPt(x, y, r * 0.8, 280)}A${f1(r * 1.15)} ${f1(r * 1.15)} 0 0 0 ${arcPt(x, y, r * 0.8, 195)}Z`;
/**
 * Cloud mass: varied bumps over a flat base. Shadow tone shows at the bottom-right, one or two crescent highlights sit
 * on the top-left bumps only, and an optional gold rim lights the bumps that face the sun (upper right).
 */
function mass(cx: number, base: number, w: number, h: number, seed: number, pal: { base: string; shade: string; hi: string }, rim?: string, rimFrom = -Infinity): Node {
  const n = 3 + Math.round(rnd(seed * 1.7) * 2);
  const bumps: Bump[] = [];
  for (let i = 0; i < n; i++) {
    const t = 0.14 + 0.72 * ((i + 0.5) / n) + (rnd(i * 3.3 + seed) - 0.5) * 0.1;
    const dome = Math.sin(Math.PI * t);
    const r = h * (0.5 + 0.5 * dome) * (0.7 + 0.55 * rnd(i * 2.7 + seed));
    bumps.push([cx - w / 2 + w * t, base - r * 0.5, Math.max(r, h * 0.55)]);
  }
  const floor = `M${f1(cx - w / 2 - h * 0.2)} ${f1(base + h * 0.6)}C${f1(cx - w / 2 - h * 0.4)} ${f1(base)} ${f1(cx - w / 2)} ${f1(base - h * 0.3)} ${f1(cx)} ${f1(base - h * 0.3)}C${f1(cx + w / 2)} ${f1(base - h * 0.3)} ${f1(cx + w / 2 + h * 0.4)} ${f1(base)} ${f1(cx + w / 2 + h * 0.2)} ${f1(base + h * 0.6)}Z`;
  const sil = bumps.map(([x, y, r]) => circ(x, y, r)).join('') + floor;
  const lit = bumps.map(([x, y, r]) => circ(x - r * 0.1, y - r * 0.07, r)).join('') + floor;
  const left = bumps.slice(0, Math.ceil(n / 2)).sort((p, q) => q[2] - p[2]);
  const g: Node[] = [
    { d: sil, fill: pal.shade },
    { d: lit, fill: pal.base },
    { r: [cx - w, base - h * 0.1, w * 2, h], fill: pal.shade, op: 0.55 },
    { e: [cx + w * 0.3, base + h * 0.2, w * 0.32, h * 0.38], fill: pal.shade, op: 0.5 },
    ...left.slice(0, 2).map(([x, y, r], i): Node => ({ d: crescent(x - r * 0.1, y - r * 0.14, r * (i ? 0.8 : 1.05)), fill: pal.hi, op: i ? 0.7 : 1 })),
  ];
  if (rim) g.push(...bumps.filter(([x]) => x > rimFrom).map(([x, y, r]): Node => ({ d: `M${arcPt(x - r * 0.1, y - r * 0.14, r * 0.93, -100)}A${f1(r * 0.93)} ${f1(r * 0.93)} 0 0 1 ${arcPt(x - r * 0.1, y - r * 0.14, r * 0.93, -30)}`, stroke: rim, sw: Math.min(1, Math.max(0.6, r * 0.06)), cap: 'round', op: 0.85 })));
  return { clip: `M${f1(cx - w)} -20H${f1(cx + w)}V${f1(base + h * 0.12)}H${f1(cx - w)}Z`, g: [{ clip: sil, g }] };
}
const FAR = { base: '#D9C8F2', shade: '#CDBAEB', hi: '#E6DAF8' };
const MIDP = { base: '#F6CFE6', shade: '#E2B4D8', hi: '#FFE8F4' };
const NEAR = { base: '#FFF8FC', shade: '#DCC8F0', hi: '#FFFFFF' };
const DUSK = { base: '#CDB8EC', shade: '#B49EDC', hi: '#DCCBF4' };

const ROCK = 'M166 54C170 60 176 64 180 72C186 80 194 86 200 96C204 102 208 106 210 112C213 104 216 98 222 90C228 82 236 72 240 62C243 58 245 56 246 54Z';
const GRASS = 'M164 55C164 50 176 47 205 47C232 47 247 50 247 55C247 58 243 59 240 58.5C238 61.5 234 60 232 58.8C226 60 220 59 214 59.5C210 62 205 61 202 59.6C195 60.4 188 60.4 182 59.2C179 61.4 174 61 172 58.6C168 59 164 58 164 55Z';
const slit = (x: number, y: number, ph: number): Node => ({ r: [x - 0.7, y, 1.4, 4.4, 0.7], fill: '#FFB347', glow: 2, a: [{ k: 'twinkle', p: 3.2, ph, min: 0.75 }] });
const tower = (x: number, top: number, w: number, roofH: number, flagPh: number, base = 52): Node[] => {
  const body = `M${x} ${base}V${top}H${x + w}V${base}Z`;
  const roof = `M${x - 2.4} ${top + 0.5}L${x + w / 2} ${top - roofH}L${x + w + 2.4} ${top + 0.5}Z`;
  const cx = x + w / 2;
  const fy = top - roofH - 6;
  const band = (k: number) => {
    const y = top - roofH + roofH * k;
    const hw = ((w / 2 + 2.4) * k);
    return `M${f1(cx - hw)} ${f1(y)}H${f1(cx + hw)}`;
  };
  return [
    { d: `M${cx} ${top - roofH}V${fy - 0.4}`, stroke: CC, sw: 0.9 },
    { a: [{ k: 'flap', a: 0.35, p: 0.45, o: [cx, fy], ph: flagPh }, { k: 'sway', a: 6, p: 1.7, o: [cx, fy], ph: flagPh }], g: [{ d: `M${cx} ${fy}C${cx + 3} ${fy - 0.6} ${cx + 4.5} ${fy + 1.6} ${cx + 7.5} ${fy + 1.2}C${cx + 5} ${fy + 2.4} ${cx + 3} ${fy + 3.8} ${cx} ${fy + 3.4}Z`, fill: '#FF5C93', stroke: CC, sw: 0.7 }] },
    { clip: body, g: [{ d: body, fill: '#FFF7F2' }, { r: [x + w * 0.62, top, w, 60], fill: '#DCC6EE' }, { r: [x, top, w, 2.6], fill: '#B69BDA' }, { d: `M${x + w - 0.6} ${top + 2}V${base}`, stroke: GOLD, sw: 1.3 }] },
    { d: body, stroke: CC, sw: 1.3 },
    {
      clip: roof,
      g: [
        { d: roof, fill: '#FF8FB8' },
        { d: band(0.42) + band(0.72), stroke: '#E4588E', sw: 1.4 },
        { d: `M${cx} ${top - roofH}L${x + w + 3} ${top + 1}H${cx + 0.6}Z`, fill: '#C94B82', op: 0.55 },
        { d: `M${cx + 0.4} ${top - roofH + 1}L${x + w + 2.2} ${top + 0.2}`, stroke: GOLD, sw: 1.1 },
        { d: `M${cx - 0.6} ${top - roofH + 2}L${x + 0.4} ${top - 0.4}`, stroke: '#FFD3E4', sw: 1 },
      ],
    },
    { d: roof, stroke: CC, sw: 1.3 },
    { r: [x - 2.4, top + 0.5, w + 4.8, 1.8, 0.6], fill: '#8A2E62', stroke: CC, sw: 0.6 },
    slit(cx, top + 5, flagPh),
    ...(base - top > 18 ? [slit(cx, top + 13, flagPh + 0.4)] : []),
  ];
};
const FALL = 'M236 58C238.5 68 238.5 84 237 100L249 100C248 84 247.5 68 245 57Z';
const birds = (pts: [number, number, number, number][]): Node[] =>
  pts.map(([x, y, s, ph]): Node => ({
    a: [{ k: 'hover', a: 12, p: 16, ph }, { k: 'bob', a: 2.4, p: 5.5, ph }],
    g: [{ tf: [{ t: [x, y] }, { s: [s, s] }], a: [{ k: 'sway', a: 5, p: 5.5, o: [0, 0], ph }], g: [
      { a: [{ k: 'sway', a: 9, p: 2.2, o: [0, 0], ph }], g: [{ d: 'M0 0C-2.4 -1.8 -5 -2 -8 -0.8C-5 -0.8 -2.6 0 0 1Z', fill: '#FFFFFF', stroke: '#5A4A90', sw: 0.6 }] },
      { a: [{ k: 'sway', a: -9, p: 2.2, o: [0, 0], ph }], g: [{ d: 'M0 0C2.4 -1.8 5 -2 8 -0.8C5 -0.8 2.6 0 0 1Z', fill: '#F2ECFF', stroke: '#5A4A90', sw: 0.6 }] },
      { e: [0, 0.4, 1.7, 1], fill: '#FFFFFF', stroke: '#5A4A90', sw: 0.5 },
    ] }],
  }));
const vine = (x: number, y: number, len: number, ph: number, flower: string): Node => ({
  a: [{ k: 'sway', a: 5, p: 3.4 + ph * 2, o: [x, y], ph }],
  g: [
    { d: `M${x} ${y}C${x - 2} ${y + len * 0.3} ${x + 2.4} ${y + len * 0.6} ${x} ${y + len}`, stroke: '#4E9A68', sw: 1.1 },
    { d: leaf(x, y + len * 0.3, 3.2, 1.2, 160), fill: '#7FCB8F' },
    { d: leaf(x + 0.8, y + len * 0.62, 3.2, 1.2, 20), fill: '#7FCB8F' },
    { c: [x, y + len + 0.6, 1.3], fill: flower, stroke: '#B0507E', sw: 0.4 },
  ],
});

const cloud_castle: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#7C6CE0'], [0.3, '#B79CF0'], [0.62, '#EFB0D8'], [1, '#F9CFE0']),
  nodes: [
    // sun: the only pale values in the sky live around it
    { c: [262, 30, 80], fill: rad(262, 30, 80, [0, '#FFF6D8FF'], [0.14, '#FFEDB8CC'], [0.4, '#FFD9B855'], [1, '#FFD9B800']) },
    { a: [{ k: 'spin', p: 80, o: [262, 30] }], g: Array.from({ length: 10 }, (_, i): Node => ({ d: `M262 30L${arcPt(262, 30, 90, i * 36)}L${arcPt(262, 30, 90, i * 36 + 8)}Z`, fill: '#FFF2C8', op: 0.1 })) },
    { c: [262, 30, 11], fill: rad(260, 28, 11, [0, '#FFFFFF'], [1, '#FFEFB0']), glow: 12 },
    ...starField(12, [8, 6, 180, 26], 41, '#FFFFFF'),
    // far layer: small, flat lavender, low contrast
    {
      a: [{ k: 'hover', a: 4, p: 40 }],
      g: [mass(46, 32, 46, 9, 11, FAR), mass(132, 20, 32, 7, 17, FAR), mass(80, 76, 170, 14, 3, FAR), mass(300, 70, 90, 13, 5, FAR, GOLD, 250)],
    },
    // mid layer: pink band
    { r: [0, 88, W, 32], fill: MIDP.shade },
    {
      a: [{ k: 'hover', a: 7, p: 28, ph: 0.3 }],
      g: [mass(60, 94, 150, 18, 21, MIDP), mass(290, 92, 120, 20, 27, MIDP, GOLD, 240)],
    },
    // small floating islands, each on its own rhythm
    ...[
      [146, 70, 1, 0.1, 3.2],
      [266, 52, 0.8, 0.6, 4.6],
      [282, 80, 0.6, 0.3, 5.8],
    ].map(([x, y, s, ph, p]): Node => ({
      a: [{ k: 'bob', a: 2.4, p, ph }],
      g: [{ tf: [{ t: [x, y] }, { s: [s, s] }], g: [
        { d: 'M-8 0L8 0L3 9L0 12L-4 7Z', fill: lin(-8, 0, 8, 10, [0, '#A98CC8'], [1, '#5E4888']), stroke: CC, sw: 1 },
        { d: 'M2 0L8 0L3 9L0 12Z', fill: '#5E4690', op: 0.6 },
        { d: 'M-9 0.5C-9 -2.5 9 -2.5 9 0.5C6 2 -6 2 -9 0.5Z', fill: '#9BE0A6', stroke: CC, sw: 1 },
        { d: 'M-6 -1C-3 -2 2 -2 5 -1.4', stroke: '#E2FFD9', sw: 0.8 },
        { d: 'M5 -1.6C6.8 -1.2 8 -0.6 8.6 0.4', stroke: GOLD, sw: 0.8 },
      ] }],
    })),
    // ---------------- the island
    {
      tf: [{ t: [0, 12] }],
      a: [{ k: 'bob', a: 1.6, p: 6 }],
      g: [
        // waterfall: wide, bright, streaming
        { d: FALL, fill: '#FFFFFF', glow: 4, op: 0.6 },
        {
          clip: FALL,
          g: [
            { d: FALL, fill: lin(0, 58, 0, 100, [0, '#9FE2FF'], [0.5, '#D8F5FF'], [1, '#FFFFFF']) },
            { r: [236, 56, 2.4, 46], fill: '#7FCFF5', op: 0.7 },
            ...[0, 0.2, 0.4, 0.6, 0.8].map((ph, i): Node => ({ a: [{ k: 'drift', dx: 0, dy: 44, p: 1.2, ph }], g: [{ d: `M${239 + (i % 3) * 3} 44v${7 + (i % 2) * 4}`, stroke: '#FFFFFF', sw: 1.1, cap: 'round' }] })),
          ],
        },
        { d: FALL, stroke: '#6EB8E8', sw: 0.8 },
        // rock underside, cel shaded
        {
          clip: ROCK,
          g: [
            { d: ROCK, fill: lin(166, 54, 246, 110, [0, '#B79AD6'], [1, '#7A5EA8']) },
            { d: 'M206 54L214 70L212 90L210 112L250 54Z', fill: '#5E4690' },
            { d: 'M166 54L180 64L186 76L196 82L178 70Z', fill: '#D4BEEA' },
            { d: 'M188 66L198 72L204 66M220 64L226 74L234 66M196 84L206 88L212 82', stroke: '#4A3670', sw: 0.8, op: 0.6 },
            { d: 'M242 58L234 74L226 86', stroke: GOLD, sw: 1, op: 0.7 },
          ],
        },
        { d: ROCK, stroke: CC, sw: 1.5 },
        // stairs cut into the rock face, down from the castle
        ...Array.from({ length: 7 }, (_, i): Node => ({ d: `M${f1(186 - i * 2.4)} ${f1(58 + i * 2.6)}h4.6v1.4h-4.6Z`, fill: '#F4E6FF', stroke: CC, sw: 0.6 })),
        { d: 'M190.6 57.4L176 75', stroke: CC, sw: 0.6, op: 0.6 },
        // long hanging vines
        vine(184, 60, 22, 0.1, '#FF9EC4'),
        vine(198, 60, 30, 0.5, '#FFE08A'),
        vine(214, 60, 26, 0.3, '#FF9EC4'),
        vine(228, 60, 18, 0.7, '#C9A8FF'),
        vine(172, 58, 14, 0.9, '#FFE08A'),
        // grass top
        { clip: GRASS, g: [{ d: GRASS, fill: '#86D69A' }, { d: 'M164 55C164 50 176 47 205 47C232 47 247 50 247 55C230 52 190 52 164 55Z', fill: '#C8F5BE' }, { d: 'M164 56C180 59 220 60 247 56V62H164Z', fill: '#5FAE7A' }, { d: 'M232 48C240 49 246 51 247 55', stroke: GOLD, sw: 1.2 }] },
        { d: GRASS, stroke: CC, sw: 1.4 },
        // stream to the falls
        { d: 'M220 54C228 53 234 55 242 56.5', stroke: '#9FE4FF', sw: 2.6, cap: 'round' },
        { d: 'M223 53.6C228 53 232 54 237 55', stroke: '#FFFFFF', sw: 0.7, cap: 'round' },
        // round trees
        { d: 'M174 52V46', stroke: '#7A5236', sw: 1.4 },
        { c: [174, 42, 5.2], fill: '#6CC48A', stroke: CC, sw: 1.1 },
        { d: leaf(173, 40, 4, 1.4, 200), fill: '#A8EBB0' },
        { d: 'M236 52V48', stroke: '#7A5236', sw: 1.2 },
        { c: [236, 45, 4], fill: '#6CC48A', stroke: CC, sw: 1 },
        { d: 'M237 41.6C239.4 42.4 240.4 44.4 240 46.4', stroke: GOLD, sw: 0.9 },
        // the castle: three tower heights, a keep with a gate
        ...tower(182, 32, 9, 10, 0.2),
        ...tower(221, 26, 9, 12, 0.6),
        { clip: 'M191 52V36H221V52Z', g: [{ r: [191, 36, 30, 16], fill: '#FFF7F2' }, { r: [211, 36, 10, 16], fill: '#DCC6EE' }, { r: [191, 36, 30, 2], fill: '#B69BDA' }] },
        { d: 'M191 52V36H221V52Z', stroke: CC, sw: 1.3 },
        { d: 'M191 36v-3h3v3h3v-3h3v3h3v-3h3v3h3v-3h3v3h3v-3h3v3h3v-3h2v3', fill: '#FFF7F2', stroke: CC, sw: 1 },
        ...tower(200, 16, 11, 14, 0.9, 36),
        // gate with a warm glow and portcullis
        { d: 'M201 52V45.5C201 41 211 41 211 45.5V52Z', fill: rad(206, 50, 7, [0, '#FFE6A0'], [1, '#FFB347']), stroke: CC, sw: 1.1, glow: 2 },
        { d: 'M203.5 43.2V52M206 42.4V52M208.5 43.2V52M201.4 46.5H210.6M201 49.5H211', stroke: '#7A4A3A', sw: 0.6 },
        { d: 'M200 52.6H212', stroke: CC, sw: 1.2 },
        slit(195, 40, 0.3),
        slit(216.5, 40, 0.7),
        { c: [199, 44, 0.9], fill: '#FFD86B', glow: 2, a: [{ k: 'twinkle', p: 1.6, min: 0.5 }] },
        { c: [213, 44, 0.9], fill: '#FFD86B', glow: 2, a: [{ k: 'twinkle', p: 1.9, min: 0.5 }] },
      ],
    },
    // near layer: dusky lavender in the avatar corner, the brightest white bank on the right
    {
      a: [{ k: 'hover', a: 10, p: 22, ph: 0.6 }],
      g: [mass(50, 118, 150, 24, 29, DUSK)],
    },
    // mist where the falls meet the clouds
    ...[0, 0.25, 0.5, 0.75].map((ph, i): Node => ({ a: [{ k: 'burst', p: 2.2, o: [243, 110], ph }], g: [{ c: [243 + (i - 1.5) * 4, 110, 5 + (i % 2) * 2], fill: '#FFFFFF', op: 0.85 }] })),
    {
      a: [{ k: 'hover', a: 8, p: 20, ph: 0.1 }],
      g: [mass(306, 120, 140, 28, 23, NEAR, GOLD, 250)],
    },
    { c: [243, 108, 9], fill: rad(243, 108, 9, [0, '#FFFFFFCC'], [1, '#FFFFFF00']), a: [{ k: 'pulse', a: 0.15, p: 2.2, o: [243, 108] }] },
    // birds gliding
    ...birds([
      [132, 30, 1, 0.1],
      [146, 24, 0.75, 0.5],
      [292, 50, 0.9, 0.3],
      [306, 44, 0.6, 0.8],
    ]),
    // sparkles
    ...[
      [166, 30, 2.4, 0.1],
      [256, 66, 2, 0.5],
      [120, 54, 1.6, 0.8],
      [290, 20, 1.8, 0.3],
    ].map(([x, y, r, ph]): Node => ({ d: sparkle(x, y, r), fill: '#FFFFFF', glow: 2, a: [{ k: 'twinkle', p: 2.4, ph, min: 0 }] })),
    // soft dark fade along the bottom so the cover meets the card
    { r: [0, 102, W, 18], fill: lin(0, 102, 0, H, [0, '#3A2A6000'], [1, '#3A2A6070']) },
  ],
};

// ================================================================== 3. AURORA LAKE
const SHORE = 82;
function curtain(x0: number, x1: number, yb: (x: number) => number, hh: (x: number) => number, c0: string, c1: string, seed: number): Node[] {
  const bot: string[] = [];
  const top: string[] = [];
  let maxY = 0;
  let minY = H;
  for (let x = x0; x <= x1 + 0.1; x += 4) {
    const b = yb(x);
    const t = b - hh(x) * Math.max(0.05, Math.min(1, (x - x0) / 30, (x1 - x) / 30));
    bot.push(`${f1(x)} ${f1(b)}`);
    top.unshift(`${f1(x)} ${f1(t)}`);
    maxY = Math.max(maxY, b);
    minY = Math.min(minY, t);
  }
  const d = `M${bot.join('L')}L${top.join('L')}Z`;
  const rays: Node[] = [];
  for (let x = x0 + 3, i = 0; x < x1 - 2; x += 3 + rnd(i * 2.2 + seed) * 4, i++) {
    const b = yb(x);
    const len = hh(x) * Math.min(1, (x - x0) / 30, (x1 - x) / 30) * (0.4 + rnd(i * 3.7 + seed) * 0.6);
    rays.push({ d: `M${f1(x)} ${f1(b)}V${f1(b - len)}`, stroke: lin(0, b, 0, b - len, [0, c0 + 'CC'], [1, c0 + '00']), sw: 0.8 + rnd(i + seed) * 1.6, a: [{ k: 'twinkle', p: 1.4 + rnd(i * 5 + seed) * 2.2, ph: rnd(i * 9 + seed), min: 0.2 }] });
  }
  return [
    { d, fill: lin(0, maxY, 0, minY, [0, c0 + 'B0'], [0.25, c0 + '66'], [0.65, c1 + '40'], [1, c1 + '00']) },
    { clip: d, g: rays },
    { d: `M${bot.join('L')}`, stroke: c0, sw: 1.2, glow: 3, op: 0.9 },
  ];
}
const auroraNodes = (): Node[] => [
  {
    a: [{ k: 'sway', a: 2, p: 9, o: [160, 70] }, { k: 'twinkle', p: 6, min: 0.7 }],
    g: curtain(70, 330, (x) => 40 + Math.sin(x / 34) * 8 - (x - 70) * 0.06, (x) => 26 + Math.sin(x / 20 + 1) * 8, '#5CFFB4', '#7A6BFF', 3),
  },
  {
    a: [{ k: 'sway', a: 2.6, p: 11, o: [200, 60], ph: 0.4 }, { k: 'hover', a: 3, p: 8 }, { k: 'twinkle', p: 7, ph: 0.3, min: 0.6 }],
    g: curtain(150, 330, (x) => 30 + Math.sin(x / 26 + 2) * 6, (x) => 22 + Math.sin(x / 15) * 6, '#7DF7FF', '#D46BFF', 8),
  },
  {
    a: [{ k: 'sway', a: 1.6, p: 13, o: [100, 50], ph: 0.7 }, { k: 'twinkle', p: 8, ph: 0.6, min: 0.5 }],
    g: curtain(-10, 170, (x) => 26 + Math.sin(x / 30) * 5 + x * 0.04, (x) => 14 + Math.sin(x / 12) * 4, '#A0FF8A', '#5CB8FF', 13),
  },
];

type Peak = { x: number; y: number; wl: number; wr: number; s: number };
function mountains(peaks: Peak[], base: number, pal: { body: string; shade: string; snow: string; snowShade: string }): Node[] {
  return peaks.flatMap((p): Node[] => {
    const N = 8;
    const left: number[][] = [];
    const right: number[][] = [];
    for (let k = 0; k <= N; k++) {
      const j = k === 0 || k === N ? 0 : (rnd(k * 3.1 + p.s) - 0.5) * 3;
      left.push([p.x - (p.wl * k) / N + j * 0.6, p.y + ((base - p.y) * k) / N + j]);
      const j2 = k === 0 || k === N ? 0 : (rnd(k * 4.7 + p.s) - 0.5) * 3;
      right.push([p.x + (p.wr * k) / N + j2 * 0.6, p.y + ((base - p.y) * k) / N + j2]);
    }
    const P = (q: number[]) => `${f1(q[0])} ${f1(q[1])}`;
    const body = `M${left.slice().reverse().map(P).join('L')}L${right.slice(1).map(P).join('L')}Z`;
    // shadow side: right of a zig-zag spine
    const spine: number[][] = [];
    for (let k = 0; k <= N; k++) spine.push([p.x + p.wr * 0.15 * (k / N) + (rnd(k * 6.1 + p.s) - 0.5) * 4 * (k / N), p.y + ((base - p.y) * k) / N]);
    const shade = `M${spine.map(P).join('L')}L${right.slice().reverse().map(P).join('L')}Z`;
    const sk = 3;
    const snowL = left.slice(0, sk + 1);
    const snowR = right.slice(0, sk + 1);
    let jag = '';
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const x = snowR[sk][0] + ((snowL[sk][0] - snowR[sk][0]) * i) / steps;
      const y = snowR[sk][1] + ((snowL[sk][1] - snowR[sk][1]) * i) / steps + (i % 2 ? -4 : 2) * (0.6 + rnd(i + p.s) * 0.8);
      jag += `L${f1(x)} ${f1(y)}`;
    }
    const snow = `M${snowL.map(P).join('L')}L${P(snowL[0])}M${P(snowR[0])}L${snowR.slice(1).map(P).join('L')}${jag}L${P(snowL[sk])}L${snowL.slice(0, sk).reverse().map(P).join('L')}Z`;
    return [
      { d: body, fill: pal.body },
      { clip: body, g: [{ d: shade, fill: pal.shade }, { d: snow, fill: pal.snow }, { clip: shade, g: [{ d: snow, fill: pal.snowShade }] }] },
    ];
  });
}
const farPeaks: Peak[] = [
  { x: 40, y: 54, wl: 50, wr: 40, s: 1 },
  { x: 108, y: 48, wl: 40, wr: 44, s: 2 },
  { x: 290, y: 46, wl: 40, wr: 50, s: 3 },
];
const nearPeaks: Peak[] = [
  { x: 180, y: 40, wl: 56, wr: 34, s: 5 },
  { x: 236, y: 30, wl: 40, wr: 52, s: 6 },
  { x: 76, y: 60, wl: 40, wr: 44, s: 7 },
];
const shorePines = (seed: number, x0: number, x1: number, n: number, base: number, hMin: number, hMax: number) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + rnd(i * 2 + seed) * 0.6)) / n;
    const h = hMin + rnd(i * 4.4 + seed) * (hMax - hMin);
    d += pine(x, base + rnd(i + seed) * 1.2, h, h * 0.42, seed + i);
  }
  return d;
};
const landscape = (): Node[] => [
  ...mountains(farPeaks, SHORE, { body: '#2B4775', shade: '#1E3360', snow: '#9DC4E6', snowShade: '#6E93C4' }),
  { r: [0, 50, W, SHORE - 50], fill: lin(0, 50, 0, SHORE, [0, '#5CFFB400'], [1, '#5CFFB422']) },
  ...mountains(nearPeaks, SHORE, { body: '#233A66', shade: '#15264A', snow: '#E6F4FF', snowShade: '#8EB0DA' }),
  // aurora light on the lit faces
  { d: 'M236 30L196 82H236Z', fill: '#5CFFB4', op: 0.08 },
  { d: shorePines(51, 120, 270, 22, SHORE, 5, 10), fill: '#0B1B33' },
];

const CABIN = 'M276 102V95L282 90L288 95V102Z';
const aurora_lake: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, SHORE, [0, '#040A1E'], [0.55, '#0B2042'], [1, '#155063']),
  nodes: [
    ...starField(60, [0, 4, W, 60], 77, '#EAF6FF'),
    ...auroraNodes(),
    { a: [{ k: 'drift', dx: -50, dy: 18, p: 7, ph: 0.2 }], g: [{ d: 'M120 12l10 -3.6', stroke: '#FFFFFF', sw: 0.9, cap: 'round', glow: 1.5 }] },
    ...landscape(),
    // the still lake with the whole sky mirrored in it
    { r: [0, SHORE, W, H - SHORE], fill: lin(0, SHORE, 0, H, [0, '#0E3550'], [1, '#06142A']) },
    {
      clip: `M0 ${SHORE}H${W}V${H}H0Z`,
      g: [
        { tf: [{ s: [1, -0.62], o: [0, SHORE] }], op: 0.45, g: [...auroraNodes(), ...landscape()] },
        { r: [0, SHORE, W, 20], fill: lin(0, SHORE, 0, SHORE + 20, [0, '#5CFFB400'], [0.5, '#5CFFB41C'], [1, '#5CFFB400']) },
        ...Array.from({ length: 9 }, (_, i): Node => ({
          a: [{ k: 'hover', a: 4 + i * 0.5, p: 5 + i * 0.6, ph: i / 9 }],
          g: [{ d: `M${f1(20 + rnd(i * 3) * 260)} ${f1(SHORE + 3 + i * 2.2)}h${f1(14 + rnd(i * 5) * 30)}`, stroke: '#BFFFEA', sw: 0.5, op: 0.35 }],
        })),
      ],
    },
    { d: `M0 ${SHORE}H${W}`, stroke: '#9FFFE0', sw: 0.5, op: 0.4 },
    // cabin on the far right shore, the story detail
    { e: [282, 103.5, 12, 1.6], fill: '#FFC66B', op: 0.25 },
    { d: 'M281 104.5h2v6h-2Z', fill: '#FFC66B', op: 0.35, a: [{ k: 'twinkle', p: 2, min: 0.4 }] },
    // foreground snow banks
    { d: 'M0 106C40 100 70 104 110 108C150 112 190 106 230 104C260 102 290 100 320 99V120H0Z', fill: lin(0, 99, 0, H, [0, '#D6E8FA'], [1, '#8AA8D4']) },
    { d: 'M0 106C40 100 70 104 110 108C150 112 190 106 230 104C260 102 290 100 320 99', stroke: '#FFFFFF', sw: 1 },
    { d: 'M150 114C180 111 210 112 240 110', stroke: '#A8C2E6', sw: 1.2 },
    { d: 'M30 112C50 110 70 111 90 113', stroke: '#B4CBEA', sw: 1 },
    // cabin
    { clip: CABIN, g: [{ d: CABIN, fill: '#3A2A3E' }, { r: [282, 88, 8, 16], fill: '#2A1C30' }] },
    { d: 'M274 95.5L282 89L290 95.5', stroke: '#E8F4FF', sw: 2.2 },
    { r: [278.5, 96.5, 3, 2.6, 0.4], fill: '#FFC66B', glow: 2.5, a: [{ k: 'twinkle', p: 3, min: 0.7 }] },
    { d: 'M285 91V87h2v5', fill: '#3A2A3E' },
    ...[0, 0.5].map((ph): Node => ({ a: [{ k: 'drift', dx: 6, dy: -12, p: 4, ph }, { k: 'twinkle', p: 4, ph, min: 0 }], g: [{ c: [286, 85, 1.6], fill: '#DDEBFF', op: 0.6 }] })),
    // foreground pines: a tall group on the right, small ones far left
    { d: pine(304, 104, 62, 24, 61) + pine(318, 106, 46, 20, 62) + pine(262, 101, 30, 13, 63) + pine(292, 102, 36, 15, 64), fill: '#071427' },
    { d: pine(304, 104, 62, 24, 61), stroke: '#5CFFB4', sw: 0.5, op: 0.35 },
    ...[
      [300, 56],
      [306, 70],
      [298, 82],
      [310, 92],
      [316, 74],
      [289, 78],
    ].map(([x, y]): Node => ({ d: `M${x - 3} ${y}q3 -1.5 6 0`, stroke: '#E6F2FF', sw: 1.1, cap: 'round' })),
    { d: pine(6, 106, 40, 16, 71) + pine(18, 108, 26, 11, 72), fill: '#081629' },
    // falling snow flecks
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Node => ({
      a: [{ k: 'drift', dx: -6, dy: 30, p: 7 + rnd(i) * 4, ph: rnd(i + 1) }, { k: 'hover', a: 2, p: 2.6, ph: rnd(i + 3) }],
      g: [{ c: [130 + rnd(i * 2.1) * 180, 40 + rnd(i * 3.4) * 30, 0.7], fill: '#FFFFFF' }],
    })),
  ],
};

// ================================================================== 4. SUNSET ROOFTOPS
const SUN: [number, number] = [236, 57];
const farCity = blocks(-4, 324, 86, 8, 26, 6, 14, 81, 0.4);
const midCity = blocks(-4, 324, 92, 8, 24, 10, 22, 92, 1.2);
const RO = '#2A1838';
const wire = (x0: number, y0: number, x1: number, y1: number, sag: number) => `M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag} ${x1} ${y1}`;
const TANK = 'M272 58C272 54 288 54 288 58V78C288 80 272 80 272 78Z';
const TANKROOF = 'M270.5 58L280 50.5L289.5 58Z';
const sunset_rooftops: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, 92, [0, '#3A3486'], [0.32, '#B4609E'], [0.62, '#FF8F6B'], [0.85, '#FFC27A'], [1, '#FFE2A0']),
  nodes: [
    // sun + god rays
    { c: [SUN[0], SUN[1], 90], fill: rad(SUN[0], SUN[1], 90, [0, '#FFF4C8CC'], [0.2, '#FFD58A88'], [0.55, '#FF9E6B22'], [1, '#FF9E6B00']) },
    {
      a: [{ k: 'sway', a: 3, p: 14, o: SUN }],
      g: [-160, -140, -118, -96, -70, -40, -20, 200].map((deg, i): Node => {
        const a0 = (deg * Math.PI) / 180;
        const a1 = ((deg + 5 + (i % 3) * 2) * Math.PI) / 180;
        return { d: `M${SUN[0]} ${SUN[1]}L${f1(SUN[0] + Math.cos(a0) * 200)} ${f1(SUN[1] + Math.sin(a0) * 200)}L${f1(SUN[0] + Math.cos(a1) * 200)} ${f1(SUN[1] + Math.sin(a1) * 200)}Z`, fill: '#FFF2C0', op: 0.09, a: [{ k: 'twinkle', p: 4 + i, ph: i / 8, min: 0.3 }] };
      }),
    },
    { c: [SUN[0], SUN[1], 15], fill: rad(SUN[0] - 3, SUN[1] - 3, 15, [0, '#FFFFFF'], [0.6, '#FFF4C8'], [1, '#FFD36B']), glow: 14 },
    // lit clouds: long streaks with gold undersides
    ...[
      [70, 30, 120, 7, 0.1],
      [190, 22, 150, 6, 0.5],
      [290, 40, 90, 5, 0.3],
      [120, 52, 110, 4, 0.7],
    ].map(([x, y, w, h, ph]): Node => ({
      a: [{ k: 'hover', a: 6, p: 16 + w / 20, ph }],
      g: [
        { d: `M${x - w / 2} ${y + h * 0.4}C${x - w * 0.3} ${y - h} ${x - w * 0.1} ${y - h * 1.3} ${x + w * 0.05} ${y - h * 0.6}C${x + w * 0.2} ${y - h * 1.4} ${x + w * 0.4} ${y - h * 0.9} ${x + w / 2} ${y + h * 0.4}Z`, fill: y < 35 ? '#C2679E' : '#E8829A' },
        { d: `M${x - w / 2 + 6} ${y + h * 0.4}C${x - w * 0.2} ${y + h * 0.1} ${x + w * 0.2} ${y + h * 0.1} ${x + w / 2 - 4} ${y + h * 0.4}`, stroke: '#FFD08A', sw: 1.4, cap: 'round' },
        { d: `M${x - w * 0.25} ${y - h * 0.6}C${x - w * 0.12} ${y - h * 1.1} ${x} ${y - h * 1.1} ${x + w * 0.05} ${y - h * 0.6}`, stroke: '#F4A0C0', sw: 1, cap: 'round' },
      ],
    })),
    // far hazy city
    { d: farCity.d, fill: lin(0, 60, 0, 86, [0, '#E68A92'], [1, '#C8708E']) },
    { r: [0, 66, W, 22], fill: lin(0, 66, 0, 88, [0, '#FFC27A00'], [1, '#FFC27A55']) },
    // mid city with sun-facing rim light
    { d: midCity.d, fill: lin(0, 58, 0, 92, [0, '#8A4E8E'], [1, '#6A3A7E']) },
    ...midCity.tops.filter(([x]) => x < SUN[0] - 6).map(([x, top, w]): Node => ({ d: `M${f1(x + w)} ${f1(top)}V92`, stroke: '#FFB37A', sw: 0.9, op: 0.75 })),
    ...midCity.tops.filter(([x]) => x > SUN[0] + 6).map(([x, top]): Node => ({ d: `M${f1(x)} ${f1(top)}V92`, stroke: '#FFB37A', sw: 0.9, op: 0.75 })),
    ...midCity.tops.map(([x, top, w]): Node => ({ d: `M${f1(x)} ${f1(top)}H${f1(x + w)}`, stroke: '#FFC992', sw: 0.8, op: 0.8 })),
    ...Array.from({ length: 4 }, (_, gI): Node => ({
      a: [{ k: 'twinkle', p: 3 + gI, ph: gI / 4, min: 0.5 }],
      g: midCity.wins.filter((_, i) => i % 4 === gI && i % 3 === 0).map(([x, y]): Node => ({ r: [x, y, 1.4, 1.6], fill: '#FFD98A' })),
    })),
    // birds heading home
    ...[
      [150, 40, 1, 0.1],
      [162, 34, 0.8, 0.4],
      [172, 42, 0.7, 0.7],
      [186, 30, 0.6, 0.2],
      [140, 30, 0.5, 0.9],
    ].map(([x, y, s, ph]): Node => ({
      a: [{ k: 'hover', a: 5, p: 10, ph }, { k: 'bob', a: 1.5, p: 3, ph }],
      g: [{ tf: [{ t: [x, y] }, { s: [s, s] }], g: [{ a: [{ k: 'pulse', a: 0.25, p: 0.6, o: [0, 0], ph }], g: [{ d: 'M-6 -1.6Q-3 -3.6 0 0Q3 -3.6 6 -1.6Q3 -1.6 0 1.4Q-3 -1.6 -6 -1.6Z', fill: '#3A1E46' }] }] }],
    })),
    // ---------------- near rooftops (cool shadow, warm rims, rooftop clutter)
    { d: 'M96 120V84H150V78H176V84H214V120Z', fill: lin(0, 78, 0, 120, [0, '#5E3474'], [1, '#24142E']) },
    { d: 'M150 78H176M96 84H150M176 84H214', stroke: '#FFB37A', sw: 1 },
    { d: 'M96 86.5H150M176 86.5H214M150 80.5H176', stroke: '#2A1838', sw: 0.8, op: 0.6 },
    { d: 'M214 120V92H232V88H262V120Z', fill: lin(0, 88, 0, 120, [0, '#52306A'], [1, '#22122C']) },
    { d: 'M214 92H232V88H262', stroke: '#FFC992', sw: 1 },
    { d: 'M262 120V82H320V120Z', fill: lin(0, 82, 0, 120, [0, '#48285E'], [1, '#1C0F26']) },
    { d: 'M262 82H320', stroke: '#FFC992', sw: 1.2 },
    { d: 'M262 82V120', stroke: '#FFB37A', sw: 0.9 },
    { r: [262, 82, 6, 38], fill: lin(262, 0, 268, 0, [0, '#FFB37A44'], [1, '#FFB37A00']) },
    // TV antenna, AC units, satellite dish
    { d: 'M112 84V64M105 68h14M107 72.5h10M109 76.5h6', stroke: RO, sw: 0.9 },
    { d: 'M112 64v-0.5', stroke: '#FFC992', sw: 1.2 },
    ...[
      [154, 71, 10, 7],
      [166, 73, 7, 5],
      [124, 78, 9, 6],
    ].map(([x, y, w, h]): Node => ({
      g: [
        { r: [x, y, w, h, 0.8], fill: '#4A2A5E', stroke: RO, sw: 0.8 },
        { r: [x, y, w, 1.2, 0.6], fill: '#FFB37A', op: 0.8 },
        { c: [x + w / 2, y + h / 2 + 0.5, h * 0.3], stroke: RO, sw: 0.6 },
        { a: [{ k: 'spin', p: 1.2, o: [x + w / 2, y + h / 2 + 0.5] }], g: [{ d: `M${x + w / 2 - h * 0.25} ${y + h / 2 + 0.5}h${h * 0.5}`, stroke: RO, sw: 0.6 }] },
      ],
    })),
    { d: 'M240 88V84M235 80C236 84 241 86 245 84', stroke: RO, sw: 1 },
    { d: 'M234.5 79.5C235 84.5 241 87 246 84.5Z', fill: '#E8D2E0', stroke: RO, sw: 0.8 },
    { d: 'M240.5 82.5L244 79', stroke: RO, sw: 0.6 },
    // lit windows in the near blocks, a few warm
    ...[
      [104, 92],
      [126, 98],
      [140, 92],
      [188, 96],
      [224, 100],
      [244, 96],
      [180, 106],
      [104, 106],
      [140, 108],
      [158, 94],
      [200, 108],
      [294, 104],
      [306, 92],
      [276, 110],
      [236, 110],
    ].map(([x, y], i): Node => ({ r: [x, y, 5, 4, 0.6], fill: i % 3 === 0 ? '#FFD98A' : '#3A2250', stroke: '#22122C', sw: 0.6, glow: i % 3 === 0 ? 2 : undefined, a: i % 3 === 0 ? [{ k: 'twinkle', p: 4 + i, min: 0.7 }] : undefined })),
    // water tank on stilts with the cat on top (the story detail)
    { tf: [{ t: [0, -15] }, { s: [1.15, 1.15], o: [280, 99] }], g: [
    { d: 'M274 79L272 96M286 79L288 96M274 84L288 92M286 84L272 92', stroke: RO, sw: 1.3 },
    { d: 'M266 96H294V99H266Z', fill: RO },
    { clip: TANK, g: [{ d: TANK, fill: '#6A4A6E' }, { r: [272, 52, 6, 30], fill: '#FFB37A' }, { r: [276.5, 52, 2, 30], fill: '#C27870' }, { d: 'M272 63H288M272 70H288', stroke: '#3A2448', sw: 0.8 }] },
    { d: TANK, stroke: RO, sw: 1.2 },
    { clip: TANKROOF, g: [{ d: TANKROOF, fill: '#4A2E58' }, { d: 'M270 58L280 50.5V58Z', fill: '#FFB37A' }] },
    { d: TANKROOF, stroke: RO, sw: 1.2 },
    { d: 'M290 80V99M293 80V99M290 84h3M290 89h3M290 94h3', stroke: RO, sw: 0.8 },
    {
      g: [
        { d: 'M280.4 50.6C279 47.5 279.6 44 281.4 42.6L281 39.6L283 41.4C284 41.2 285 41.2 285.8 41.4L287.6 39.6L287.4 42.6C288.6 44 288.6 46 287.6 47.4C289 48.4 289.6 50 289.2 51.4Z', fill: RO },
        { d: 'M286 41.6C287.4 42.4 288 44 287.8 45.4', stroke: '#FFC992', sw: 0.6 },
        { a: [{ k: 'sway', a: 12, p: 2.6, o: [281, 50] }], g: [{ d: 'M281 50.5C277 51.5 276 56 277.6 59', stroke: RO, sw: 1.4 }] },
      ],
    },
    ] },
    // power pole + wires (the wires cross the sky)
    { d: 'M196 120V8', stroke: RO, sw: 2.6 },
    { d: 'M184 16H208M186 24H206', stroke: RO, sw: 1.8 },
    { d: 'M196 120V8', stroke: '#FFB37A', sw: 0.6, tf: [{ t: [1, 0] }] },
    { d: 'M186 14.6v-2M193 14.6v-2M200 14.6v-2M207 14.6v-2M188 22.6v-2M204 22.6v-2', stroke: '#4A3060', sw: 1.6 },
    { d: wire(-4, 30, 186, 13, 12) + wire(-4, 40, 193, 13, 14) + wire(-4, 50, 188, 21, 16), stroke: '#2A1838', sw: 0.6 },
    { d: wire(207, 13, 324, 36, 10) + wire(200, 13, 324, 26, 8) + wire(204, 21, 324, 46, 9), stroke: '#2A1838', sw: 0.6 },
    { d: 'M207 13C230 60 240 80 260 82', stroke: '#2A1838', sw: 0.5 },
    // sparrows perched on a wire
    ...[
      [236, 25.2, 0],
      [244, 26.4, 0.4],
      [252, 27.9, 0.8],
    ].map(([x, y, ph]): Node => ({
      a: [{ k: 'bob', a: 0.4, p: 2, ph }],
      g: [
        { e: [x, y - 1.6, 1.9, 1.5], fill: '#3A1E46' },
        { c: [x + 1.4, y - 3.2, 1.1], fill: '#3A1E46' },
        { d: `M${x + 2.3} ${y - 3.3}l1 0.4l-1 0.3Z`, fill: '#3A1E46' },
        { d: `M${x - 1.8} ${y - 1.5}l-2 1.4`, stroke: '#3A1E46', sw: 0.8 },
      ],
    })),
    // drifting dust motes in the light
    ...Array.from({ length: 10 }, (_, i): Node => ({
      a: [{ k: 'drift', dx: -20, dy: -8, p: 8 + rnd(i) * 6, ph: rnd(i + 3) }],
      g: [{ c: [150 + rnd(i * 2.3) * 160, 50 + rnd(i * 4.1) * 50, 0.6 + rnd(i) * 0.5], fill: '#FFF2C0', glow: 1 }],
    })),
    // foreground rooftop corner: calm and dark on the left
    { d: 'M0 120V89C30 88 60 89 100 91V120Z', fill: lin(0, 88, 0, 120, [0, '#3A2148'], [1, '#160B1C']) },
    { d: 'M0 89C30 88 60 89 100 91', stroke: '#D98A8A', sw: 0.8 },
    { r: [0, 104, 96, 16], fill: lin(0, 104, 0, 120, [0, '#24142E00'], [1, '#160B1C']) },
  ],
};

const clipped = (s: Illo): Illo => ({ ...s, nodes: [{ clip: `M0 0H${W}V${H}H0Z`, g: s.nodes }] });
export const HD_COVERS: Record<string, Illo> = { lofi_room: clipped(lofi_room), cloud_castle: clipped(cloud_castle), aurora_lake: clipped(aurora_lake), sunset_rooftops: clipped(sunset_rooftops) };
