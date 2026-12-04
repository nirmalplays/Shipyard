// High-detail card frames, set 2: a napping shiba, sparrows on a cherry branch and a cozy book nook.
// Same view box as cards.ts: 320 x 230, card spans x 10..310, card top edge at y 70.
// The avatar sits near x 24..95, y 119..190, so art below y 100 stays at the sides.
import { blossom, emitter, heart, Illo, leaf, lin, Node, rad, rnd, sparkle } from './kit';
import { CARD_VB } from './cards';

const card = (nodes: Node[]): Illo => ({ vb: CARD_VB, fit: 'meet', anchor: 'top', nodes });
const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.8,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.1 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});
/** A shape painted with cel shading clipped to its own silhouette. */
const cel = (d: string, fill: Node['fill'], ink: string, sw: number, g: Node[]): Node => ({ d, fill, stroke: ink, sw, clip: d, g });
const rectPath = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
/** A puffy outlined "Z". */
const zShape = (x: number, y: number, s: number) =>
  `M${x} ${y}H${x + 10 * s}V${y + 2.6 * s}L${x + 3.8 * s} ${y + 8.4 * s}H${x + 10 * s}V${y + 11 * s}H${x - 0.4 * s}V${y + 8.4 * s}L${x + 5.8 * s} ${y + 2.6 * s}H${x}Z`;

// ================================================================== shiba nap
const SH = {
  light: '#FFCB8E',
  base: '#F39A4B',
  shade: '#D7712D',
  deep: '#A64B1B',
  cream: '#FFF6E8',
  creamShade: '#EFD2B2',
  ink: '#3B1D10',
  blush: '#FF8FA3',
  rim: '#FFF1C4',
  teal: ['#8FEAEF', '#3FC0CF', '#1F8197'] as const,
  spark: '#FFF1B0',
};

const DOG_BODY = 'M102 66C98 46 116 30 148 27C180 24 222 26 240 40C254 52 254 70 245 79C228 86 182 88 150 87C125 86 106 80 102 66Z';
const DOG_HEAD = 'M90 36C92 22 106 14 122 14C138 14 152 22 154 36C162 42 166 54 160 64C152 76 138 81 122 81C106 81 92 76 84 64C78 54 82 42 90 36Z';
const DOG_MASK = 'M82 58C88 49 100 46 110 50C114 45 130 45 134 50C144 46 156 49 162 58C164 71 148 82 122 82C96 82 80 71 82 58Z';
const EAR_L = 'M91 37C86 25 86 11 92 1C102 5 111 12 117 20Z';
const EAR_R = 'M127 20C133 12 142 5 152 1C158 11 158 25 153 37Z';
const BANDANA = 'M92 69Q122 83 152 69L148 80Q136 100 125 105Q118 105 110 95Q99 84 92 69Z';

function shibaNap(): Illo {
  const C = SH;
  const head: Node = {
    tf: [{ r: -7, o: [122, 78] }],
    a: [{ k: 'bob', a: 0.7, p: 3.4, ph: 0.2 }],
    g: [
      {
        a: [{ k: 'sway', a: 5, p: 4.2, o: [104, 26] }],
        g: [
          cel(EAR_L, lin(0, 1, 0, 36, [0, C.base], [1, C.shade]), C.ink, 2.6, [{ d: 'M86 4L100 34', stroke: C.deep, sw: 6, op: 0.4 }]),
          { d: 'M95 30C93 22 93 14 95 8C100 12 105 16 109 21Z', fill: C.cream },
          { d: 'M96 26C96 20 96 15 97 12C99 15 101 18 103 21Z', fill: C.blush, op: 0.55 },
        ],
      },
      {
        a: [{ k: 'sway', a: 6, p: 3.6, o: [140, 26], ph: 0.5 }],
        g: [
          cel(EAR_R, lin(0, 1, 0, 36, [0, C.base], [1, C.shade]), C.ink, 2.6, [{ d: 'M158 4L148 36', stroke: C.deep, sw: 6, op: 0.4 }]),
          { d: 'M135 21C139 16 144 12 149 8C151 14 151 22 149 30Z', fill: C.cream },
          { d: 'M141 21C143 18 145 15 147 12C148 15 148 20 147 26Z', fill: C.blush, op: 0.55 },
        ],
      },
      cel(DOG_HEAD, lin(0, 14, 0, 70, [0, C.light], [0.45, C.base], [1, C.shade]), C.ink, 3.4, [
        { e: [104, 22, 16, 8], fill: C.light, op: 0.75 },
        { e: [160, 46, 10, 22], fill: C.shade, op: 0.6 },
        { d: DOG_MASK, fill: lin(0, 46, 0, 82, [0, C.cream], [1, C.creamShade]) },
        { e: [122, 84, 30, 8], fill: C.creamShade },
        // Cream "eyebrow" spots every shiba has.
        { e: [106, 33, 4.4, 2.8], fill: C.cream },
        { e: [138, 33, 4.4, 2.8], fill: C.cream },
        { d: 'M88 40C90 28 99 19 112 16', stroke: C.rim, sw: 2.4, op: 0.95 },
        { d: 'M118 18Q122 24 126 18', stroke: C.deep, sw: 1.4, op: 0.5 },
      ]),
      // Happy closed eyes.
      { d: 'M99 44Q105.5 50 112 44M132 44Q138.5 50 145 44', stroke: C.ink, sw: 2.8 },
      { d: 'M99 44l-3 -1.6M145 44l3 -1.6', stroke: C.ink, sw: 1.4 },
      { e: [96, 58, 7, 3.8], fill: C.blush, op: 0.8 },
      { e: [148, 58, 7, 3.8], fill: C.blush, op: 0.8 },
      { d: 'M93 57l2 -2M97 57l2 -2M145 57l2 -2M149 57l2 -2', stroke: '#FFFFFF', sw: 0.9, op: 0.85 },
      // Nose, mouth and a sleepy tongue blep.
      { d: 'M115.5 53Q122 50.5 128.5 53Q127.5 58.5 122 59.5Q116.5 58.5 115.5 53Z', fill: '#2A1410', stroke: C.ink, sw: 1 },
      { e: [119.6, 53.6, 2.2, 1.1], fill: '#FFFFFF', op: 0.8 },
      { d: 'M120 64.2Q120.3 69.6 123.6 69.2Q126.2 68.4 125.4 64.2Z', fill: '#FF7F96', stroke: C.ink, sw: 1.1 },
      { d: 'M122.8 65v2.6', stroke: '#D94F6C', sw: 0.8 },
      { d: 'M122 59.5Q122 64 116.5 65M122 59.5Q122 64 127.5 65', stroke: C.ink, sw: 1.5 },
      { c: [110, 61, 0.8], fill: C.deep, op: 0.6 },
      { c: [107, 64, 0.8], fill: C.deep, op: 0.6 },
      { c: [134, 61, 0.8], fill: C.deep, op: 0.6 },
      { c: [137, 64, 0.8], fill: C.deep, op: 0.6 },
    ],
  };

  const bandana: Node = {
    a: [{ k: 'sway', a: 3, p: 2.8, o: [122, 72] }],
    g: [
      { e: [124, 106, 9, 2.2], fill: '#000000', op: 0.25 },
      cel(BANDANA, lin(0, 70, 0, 105, [0, C.teal[1]], [1, C.teal[2]]), C.ink, 2.4, [
        { d: 'M96 72Q122 84 150 72L148 77Q122 88 98 77Z', fill: C.teal[0], op: 0.8 },
        { d: 'M128 86Q140 86 146 80L136 98Q128 104 124 104Z', fill: C.teal[2], op: 0.6 },
        ...([[108, 82, 2.2], [122, 86, 2.6], [136, 82, 2.2], [116, 94, 1.8], [129, 96, 2], [123, 101, 1.4], [100, 76, 1.4], [144, 76, 1.4]] as [number, number, number][]).map(
          ([x, y, r]) => ({ c: [x, y, r], fill: '#FFFFFF', op: 0.9 }) as Node,
        ),
      ]),
      // A little gold bone tag.
      {
        a: [{ k: 'sway', a: 8, p: 2.2, o: [123, 104] }],
        g: [
          { d: 'M123 104v3', stroke: C.ink, sw: 1.2 },
          { d: 'M118 108.5a2 2 0 1 1 1.5 -2.5h7a2 2 0 1 1 1.5 2.5a2 2 0 1 1 -1.5 2.5h-7a2 2 0 1 1 -1.5 -2.5Z', fill: lin(0, 106, 0, 111, [0, '#FFE58A'], [1, '#E0A22E']), stroke: C.ink, sw: 1.1 },
          { d: 'M120 107h5', stroke: '#FFFFFF', sw: 0.8, op: 0.8 },
        ],
      },
    ],
  };

  // Front paws: one tucked under the chin, one dangling over the card edge.
  const tuckedPaw: Node = {
    g: [
      cel('M74 76C72 69 80 65 90 66C100 67 106 71 106 78C106 85 98 88 89 87C79 86 75 82 74 76Z', lin(0, 66, 0, 88, [0, C.cream], [1, C.creamShade]), C.ink, 2.6, [
        { e: [96, 86, 16, 4], fill: C.creamShade },
        { d: 'M78 72Q86 67 96 68', stroke: '#FFFFFF', sw: 1.8, op: 0.8 },
      ]),
      { d: 'M88 80v6M95 80v6M101 79v5', stroke: C.deep, sw: 1.3, op: 0.8 },
    ],
  };
  const LEG = 'M146 70C160 66 172 68 177 75C182 84 181 98 177 106C173 114 160 114 157 106C155 98 160 90 155 82C150 81 147 79 146 76Z';
  const hangPaw: Node = {
    a: [{ k: 'sway', a: 2.5, p: 3.4, o: [160, 72] }],
    g: [
      { e: [168, 112, 10, 2.6], fill: '#000000', op: 0.3 },
      cel(LEG, lin(0, 66, 0, 112, [0, C.base], [0.42, C.base], [0.55, C.cream], [1, C.cream]), C.ink, 2.8, [
        { e: [178, 84, 7, 18], fill: C.shade, op: 0.5 },
        { e: [178, 102, 6, 10], fill: C.creamShade, op: 0.9 },
        { d: 'M150 72Q160 68 170 70', stroke: C.light, sw: 2.4, op: 0.8 },
      ]),
      // Toe beans facing out.
      { e: [167, 106, 4.6, 3.1], fill: C.blush, stroke: C.deep, sw: 0.9 },
      { c: [161, 101.6, 1.8], fill: C.blush, stroke: C.deep, sw: 0.6 },
      { c: [167, 99.6, 1.9], fill: C.blush, stroke: C.deep, sw: 0.6 },
      { c: [173, 101.6, 1.8], fill: C.blush, stroke: C.deep, sw: 0.6 },
      { c: [166, 105, 1], fill: '#FFFFFF', op: 0.7 },
    ],
  };

  // Fat sickle tail curled up over the rump; only the fluffy tip spills onto the card's top-right corner.
  const TAIL =
    'M218 44C215 27 225 13 243 8L246 3L252 7C260 5 268 7 274 11L280 8L281 15C288 21 294 29 296 39L302 41L298 47C300 55 298 62 294 68L297 75L289 73C283 71 278 64 280 56C281 46 274 36 264 32C252 28 240 34 236 46Z';
  const tail: Node = {
    a: [{ k: 'sway', a: 3, p: 3.8, o: [228, 44] }],
    g: [
      { e: [292, 74, 10, 2.4], fill: '#000000', op: 0.3 },
      cel(TAIL, lin(220, 6, 296, 70, [0, '#F6A65A'], [0.5, '#E8893A'], [1, C.shade]), C.ink, 3.2, [
        // Cream underside showing inside the curl.
        { d: 'M234 50C238 34 252 26 266 30C278 35 285 46 284 57C283 64 286 70 292 74', stroke: '#FFF1DC', sw: 11 },
        { d: 'M240 46C244 37 254 33 264 36', stroke: C.creamShade, sw: 2, op: 0.8 },
        { e: [300, 52, 9, 16], fill: C.shade, op: 0.55 },
        { d: 'M224 30C230 18 242 12 256 11', stroke: C.rim, sw: 3, op: 0.9 },
        { d: 'M262 14Q270 16 276 20M286 30Q290 34 292 40', stroke: C.light, sw: 2, op: 0.8 },
        { d: 'M291 66l3 3M287 68l1 4', stroke: C.creamShade, sw: 1.2 },
      ]),
      { d: 'M250 20q4 2 5 6M270 22q3 3 3 7', stroke: C.deep, sw: 1.2, op: 0.5 },
    ],
  };

  // Water bowl sitting on the card edge, with its own shadow.
  const BOWL = 'M18 54H66L61 67Q60 71 56 71H28Q24 71 23 67Z';
  const bowl: Node = {
    tf: [{ t: [14, 0] }, { s: [0.9, 0.9], o: [42, 71] }],
    g: [
      { e: [42, 71.5, 27, 3.6], fill: '#000000', op: 0.3 },
      cel(BOWL, lin(18, 0, 66, 0, [0, C.teal[0]], [0.35, C.teal[1]], [1, C.teal[2]]), C.ink, 2.6, [
        { r: [18, 54, 48, 5, 0], fill: C.teal[2], op: 0.45 },
        { d: 'M25 60Q24 65 27 69', stroke: '#FFFFFF', sw: 2.2, op: 0.75 },
        { e: [56, 66, 14, 6], fill: C.teal[2], op: 0.5 },
        // Paw print decal.
        { e: [43, 64.5, 3.4, 2.6], fill: '#FFFFFF', op: 0.9 },
        { c: [38.6, 60.6, 1.3], fill: '#FFFFFF', op: 0.9 },
        { c: [41.6, 59, 1.3], fill: '#FFFFFF', op: 0.9 },
        { c: [44.8, 59, 1.3], fill: '#FFFFFF', op: 0.9 },
        { c: [47.6, 60.6, 1.3], fill: '#FFFFFF', op: 0.9 },
      ]),
      { e: [42, 54, 24, 5.2], fill: C.teal[0], stroke: C.ink, sw: 2.4 },
      { e: [42, 54.6, 19.5, 3.4], fill: lin(0, 51, 0, 58, [0, '#BFEFFF'], [1, '#5CC4E0']) },
      { d: 'M28 53.5Q36 51.6 46 52', stroke: '#FFFFFF', sw: 1.4, op: 0.9 },
      tw(58, 49, 3.6, '#FFFFFF', 31),
    ],
  };

  // Dream bubble: one clean cloud, two trailing dots, a big bone, and a small "Zz" outside.
  const CLOUD = 'M170 26a7 7 0 0 1 3 -12a9 9 0 0 1 15 -7a10 10 0 0 1 17 3a7 7 0 0 1 5 13a6 6 0 0 1 -6 6h-28a6 6 0 0 1 -6 -3Z';
  const dream: Node = {
    a: [{ k: 'bob', a: 1.2, p: 3.4 }],
    g: [
      { c: [158, 32, 2], fill: '#FFFFFF', stroke: C.ink, sw: 1.3 },
      { c: [164.5, 27, 3], fill: '#FFFFFF', stroke: C.ink, sw: 1.5 },
      cel(CLOUD, lin(0, 3, 0, 29, [0, '#FFFFFF'], [1, '#EAF6FF']), C.ink, 2.2, [
        { e: [190, 31, 24, 5], fill: '#D2E8FF', op: 0.8 },
        { d: 'M176 14Q180 8 188 7', stroke: '#FFFFFF', sw: 2, op: 0.9 },
      ]),
      {
        tf: [{ r: -10, o: [190, 17] }, { s: [0.82, 0.82], o: [190, 17] }],
        a: [{ k: 'pulse', a: 0.07, p: 1.7, o: [190, 17] }],
        g: [
          { d: 'M177 17a3.6 3.6 0 1 1 3.2 -4h19.6a3.6 3.6 0 1 1 3.2 4a3.6 3.6 0 1 1 -3.2 4h-19.6a3.6 3.6 0 1 1 -3.2 -4Z', fill: lin(0, 10, 0, 24, [0, '#FFFFFF'], [1, '#F1DCBE']), stroke: C.ink, sw: 1.5 },
          { d: 'M181 14.6h17', stroke: '#FFFFFF', sw: 1.2, op: 0.9 },
          { d: 'M182 19.4h15', stroke: '#D9BC94', sw: 1, op: 0.8 },
        ],
      },
    ],
  };
  const zz: Node = {
    a: [{ k: 'bob', a: 1, p: 2.6, ph: 0.3 }],
    g: [
      { d: zShape(213, 2, 0.62), fill: C.cream, stroke: C.ink, sw: 1.2 },
      { d: zShape(222.5, 9, 0.44), fill: C.cream, stroke: C.ink, sw: 1 },
    ],
  };

  return card([
    tail,
    {
      a: [{ k: 'pulse', a: 0.014, p: 3.4, o: [176, 86] }],
      g: [
        { e: [176, 88, 78, 6], fill: '#000000', op: 0.3 },
        cel(DOG_BODY, lin(0, 25, 0, 80, [0, '#F6A65A'], [0.35, '#E8893A'], [1, '#E07A30']), C.ink, 3.4, [
          // Soft fur bands: orange top, cream belly.
          { d: 'M96 70C116 64 136 69 156 66C178 63 200 68 222 64C236 62 248 66 258 63V100H96Z', fill: '#FFF1DC' },
          { d: 'M96 70C116 64 136 69 156 66C178 63 200 68 222 64C236 62 248 66 258 63', stroke: C.creamShade, sw: 2, op: 0.8 },
          { e: [176, 90, 70, 6], fill: C.creamShade },
          // Urajiro chest.
          { e: [146, 70, 18, 12], fill: '#FFF1DC' },
          { d: 'M110 50C118 38 132 31 150 29', stroke: C.rim, sw: 2.6, op: 0.9 },
          { d: 'M160 30C182 27 210 28 226 34', stroke: C.rim, sw: 2, op: 0.6 },
          // Hind thigh.
          { d: 'M200 80C194 62 206 48 222 48C238 50 247 64 242 80Z', fill: lin(0, 48, 0, 80, [0, '#F6A65A'], [1, '#D9712A']), stroke: C.ink, sw: 1.6 },
          { d: 'M206 56C212 51 220 50 228 52', stroke: '#F6A65A', sw: 2.4, op: 0.9 },
        ]),
        // Hind leg tucked under: cream inner leg and a paw showing its toe beans.
        { d: 'M206 74C210 70 222 70 230 74C236 78 244 79 247 82C249 88 242 91 233 90C222 90 210 88 206 83Z', fill: lin(0, 70, 0, 91, [0, '#FFF1DC'], [1, C.creamShade]), stroke: C.ink, sw: 2.4 },
        { d: 'M212 78Q220 75 228 78', stroke: '#FFFFFF', sw: 1.4, op: 0.8 },
        { e: [240.5, 86.6, 3.6, 2.5], fill: C.blush, stroke: C.deep, sw: 0.8 },
        { c: [236, 82.6, 1.5], fill: C.blush, stroke: C.deep, sw: 0.6 },
        { c: [240.4, 81.4, 1.6], fill: C.blush, stroke: C.deep, sw: 0.6 },
        { c: [244.6, 82.6, 1.5], fill: C.blush, stroke: C.deep, sw: 0.6 },
        { d: 'M218 82v5M225 82.5v5', stroke: C.deep, sw: 1.1, op: 0.7 },
      ],
    },
    bowl,
    bandana,
    head,
    tuckedPaw,
    hangPaw,
    dream,
    zz,
    tw(76, 14, 5.5, C.spark, 1),
    tw(60, 30, 3, C.spark, 2),
    tw(122, 5, 2.6, C.spark, 3),
    tw(306, 18, 4, C.spark, 4),
    tw(14, 100, 3, C.spark, 5),
    { c: [44, 20, 1.3], fill: C.spark, a: [{ k: 'twinkle', p: 2.1, ph: 0.3 }] },
    { c: [304, 104, 1.2], fill: C.spark, a: [{ k: 'twinkle', p: 1.7, ph: 0.6 }] },
  ]);
}

// ================================================================== sakura sparrows
const SK = {
  ink: '#3A1F1C',
  bark: ['#8A5A44', '#5E3A2C', '#3E2420'] as const,
  petal: ['#FFF1F6', '#FFC3D8', '#FF86AE', '#D9487A'] as const,
  leaf: ['#C9F08C', '#7CCB5A', '#3F8F43'] as const,
  sp: { cap: '#A4532C', capLight: '#D47D45', base: '#C98A55', light: '#EBBD88', shade: '#94603A', belly: '#FBF1E2', bellyShade: '#E6D2BA', dark: '#2B1A14' },
  spark: '#FFE6F0',
};

function bloom(x: number, y: number, r: number, rot: number, i: number, back = false): Node {
  const P = SK.petal;
  const d = blossom(x, y, r, rot);
  const stamens = [0, 1, 2, 3, 4, 5, 6].map((k) => {
    const a = ((rot + k * 51 + 20) * Math.PI) / 180;
    return [x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42] as [number, number];
  });
  return {
    a: [{ k: 'sway', a: 4, p: 3 + rnd(i) * 1.5, o: [x, y], ph: rnd(i + 2) }],
    g: [
      {
        d,
        fill: rad(x, y, r, [0, P[2]], [0.3, P[1]], [1, back ? P[1] : P[0]]),
        stroke: SK.ink,
        sw: r > 7 ? 1.3 : 1,
        op: back ? 0.85 : 1,
      },
      { c: [x, y, r * 0.22], fill: P[3] },
      ...stamens.map(([sx, sy]) => ({ d: `M${x} ${y}L${sx} ${sy}`, stroke: P[3], sw: 0.7 }) as Node),
      ...stamens.map(([sx, sy]) => ({ c: [sx, sy, r * 0.07 + 0.35], fill: '#FFD45A' }) as Node),
      ...(back ? [{ d, fill: '#5E2A44', op: 0.2 } as Node] : [{ e: [x - r * 0.35, y - r * 0.55, r * 0.22, r * 0.12], fill: '#FFFFFF', op: 0.85 } as Node]),
    ],
  };
}
function bud(x: number, y: number, deg: number, i: number): Node {
  const d = leaf(x, y, 7, 3.2, deg);
  return {
    a: [{ k: 'sway', a: 5, p: 3.4 + rnd(i), o: [x, y], ph: rnd(i + 1) }],
    g: [
      { d, fill: lin(x, y, x + 6, y - 6, [0, SK.petal[3]], [1, SK.petal[1]]), stroke: SK.ink, sw: 1 },
      { d: leaf(x, y, 3, 2.4, deg), fill: SK.leaf[2] },
    ],
  };
}
function sLeaf(x: number, y: number, len: number, deg: number, i: number): Node {
  const d = leaf(x, y, len, len * 0.38, deg);
  return {
    a: [{ k: 'sway', a: 4, p: 3 + rnd(i), o: [x, y], ph: rnd(i + 3) }],
    g: [
      cel(d, lin(x, y, x + Math.cos((deg * Math.PI) / 180) * len, y + Math.sin((deg * Math.PI) / 180) * len, [0, SK.leaf[1]], [1, SK.leaf[0]]), SK.ink, 1, [
        { d: leaf(x, y, len * 0.9, len * 0.1, deg), stroke: SK.leaf[2], sw: 0.8 },
      ]),
    ],
  };
}

type Mood = 'alert' | 'sleepy';
/** Round fluffy sparrow facing the viewer, sitting at (x,y) (feet on the branch). `tilt` leans the head. */
function sparrow(x: number, y: number, s: number, mood: Mood, i: number): Node {
  const S = SK.sp;
  const ink = SK.ink;
  const BODY = 'M-20 -17C-20 -31 -10 -39 0 -39C10 -39 20 -31 20 -17C20 -3 11 2 0 2C-11 2 -20 -3 -20 -17Z';
  const CAP = 'M-22 -22C-20 -34 -10 -40 0 -40C10 -40 20 -34 22 -22C15 -28 7 -29 0 -26C-7 -29 -15 -28 -22 -22Z';
  const wing = (k: number): Node => {
    const d = 'M-19 -22C-25 -14 -24 -3 -15 -1C-14 -8 -14 -15 -19 -22Z';
    return {
      tf: [{ s: [k, 1] }],
      a: [{ k: 'sway', a: 4, p: 2.6, o: [-17, -20], ph: rnd(i + k) }],
      g: [
        cel(d, lin(-24, 0, -14, 0, [0, S.shade], [1, S.base]), ink, 1.8, [
          { d: 'M-21 -15Q-18 -13 -15 -14M-22 -9Q-19 -7 -15 -8', stroke: S.dark, sw: 1.4, op: 0.85 },
          { c: [-18.6, -11.6, 0.8], fill: '#FFFFFF' },
        ]),
      ],
    };
  };
  const eyes: Node[] =
    mood === 'alert'
      ? [
          { c: [-6.5, -23, 2.9], fill: S.dark },
          { c: [6.5, -23, 2.9], fill: S.dark },
          { c: [-7.4, -24.1, 1.1], fill: '#FFFFFF' },
          { c: [5.6, -24.1, 1.1], fill: '#FFFFFF' },
          { c: [-5.6, -21.9, 0.5], fill: '#FFFFFF' },
          { c: [7.4, -21.9, 0.5], fill: '#FFFFFF' },
          {
            a: [{ k: 'blink', p: 4.4, ph: rnd(i), duty: 0.06 }],
            g: [
              { c: [-6.5, -23, 3.2], fill: S.base },
              { c: [6.5, -23, 3.2], fill: S.base },
              { d: 'M-9.5 -22.5Q-6.5 -20.5 -3.5 -22.5M3.5 -22.5Q6.5 -20.5 9.5 -22.5', stroke: ink, sw: 1.3 },
            ],
          },
        ]
      : [{ d: 'M-10 -23Q-6.5 -19.6 -3 -23M3 -23Q6.5 -19.6 10 -23', stroke: ink, sw: 1.7 }];
  return {
    tf: [{ t: [x, y] }, { s: [s, s] }],
    a: [{ k: 'pulse', a: 0.03, p: 2.2 + rnd(i) * 0.6, o: [0, 0], ph: rnd(i + 1) }],
    g: [
      // Tail peeking out behind.
      { d: 'M8 -4L24 4L23 8L19 6.5L19 9.5L7 2Z', fill: lin(8, 0, 24, 0, [0, S.shade], [1, S.cap]), stroke: ink, sw: 1.6 },
      cel(BODY, lin(0, -39, 0, 2, [0, S.light], [0.5, S.base], [1, S.shade]), ink, 2.8, [
        { d: CAP, fill: lin(0, -40, 0, -22, [0, S.capLight], [1, S.cap]) },
        { d: 'M-12 -35C-7 -38 -2 -38.5 3 -38', stroke: '#F4B07A', sw: 2, op: 0.9 },
        // White cheeks with black spots, black bib.
        { e: [-12, -17, 8.5, 6.5], fill: '#FFFFFF' },
        { e: [12, -17, 8.5, 6.5], fill: '#FFFFFF' },
        { e: [-14, -16, 3, 2.5], fill: S.dark },
        { e: [14, -16, 3, 2.5], fill: S.dark },
        { e: [0, -2, 15, 9], fill: S.belly },
        { e: [0, 3, 20, 4], fill: S.bellyShade },
        { d: 'M-7 -5l2 2M-1 -6l2 2M5 -5l2 2M-3 -1l2 2M3 -1l2 2', stroke: S.bellyShade, sw: 1 },
        { e: [16, -16, 6, 16], fill: S.shade, op: 0.35 },
        { d: 'M-18 -24C-17 -31 -11 -36 -4 -37', stroke: '#FFE2C2', sw: 2, op: 0.8 },
      ]),
      wing(1),
      wing(-1),
      ...eyes,
      { e: [-10, -11.5, 3, 1.6], fill: '#FF9EB4', op: 0.85 },
      { e: [10, -11.5, 3, 1.6], fill: '#FF9EB4', op: 0.85 },
      // Beak.
      { d: 'M-3 -21H3L0 -16.4Z', fill: lin(0, -21, 0, -16, [0, '#8A6A56'], [1, S.dark]), stroke: ink, sw: 1 },
      { d: 'M-1.4 -20.2H1', stroke: '#E0C2AA', sw: 0.7 },
      // Little feet gripping the branch.
      { d: 'M-5 1v3.4M-7.4 4.4h4.8M5 1v3.4M2.6 4.4h4.8', stroke: '#8A4E3A', sw: 1.4 },
    ],
  };
}

function sakuraSparrows(): Illo {
  const B = SK.bark;
  const SEG: [string, number][] = [
    ['M2 78C30 72 60 74 92 67', 13],
    ['M92 67C124 61 150 65 186 61', 10.5],
    ['M186 61C220 57 250 51 280 42', 8],
    ['M280 42C294 37 304 31 314 23', 5.4],
  ];
  const TWIGS: [string, number][] = [
    ['M58 72C62 60 66 50 72 40', 4.4],
    ['M226 56C232 46 238 36 246 26', 4],
    ['M272 45C286 54 296 70 298 92', 4.6],
    ['M298 92C299 102 300 110 302 120', 3],
    ['M24 76C18 84 14 92 14 102', 4],
  ];
  const branch: Node = {
    g: [
      ...[...SEG, ...TWIGS].map(([d, w]) => ({ d, stroke: SK.ink, sw: w + 4.4 }) as Node),
      ...[...SEG, ...TWIGS].map(([d, w]) => ({ d, stroke: B[1], sw: w }) as Node),
      // Bark light along the top, shadow along the bottom.
      { d: 'M4 74C30 68 62 70 92 63C124 57 150 61 186 57C220 53 248 47 278 38', stroke: B[0], sw: 3.6, op: 0.9 },
      { d: 'M6 72C30 66 60 68 88 62', stroke: '#C08C70', sw: 1.4, op: 0.8 },
      { d: 'M6 82C34 77 62 78 92 71C124 65 150 69 186 65C220 61 250 55 280 46', stroke: B[2], sw: 3, op: 0.85 },
      // Knots and bark rings.
      { e: [44, 74, 4, 2.2], fill: B[2], stroke: '#C08C70', sw: 0.8 },
      { d: 'M110 61q2 4 0 9M206 55q2 4 0 8M76 66q2 4 0 9M256 47q2 3.5 0 7', stroke: B[2], sw: 1.2, op: 0.8 },
    ],
  };

  const petalPath = 'M0 -5C2.6 -5 3.2 -1 2.4 2.2C1.8 4.2 0.7 4.9 0 3.7C-0.7 4.9 -1.8 4.2 -2.4 2.2C-3.2 -1 -2.6 -5 0 -5Z';
  const petalSprite = (i: number): Node[] => [
    { d: petalPath, fill: lin(0, -4, 0, 4, [0, i % 3 ? SK.petal[1] : SK.petal[0]], [1, SK.petal[2]]), stroke: '#D9487A', sw: 0.6 },
    { d: 'M-1.2 -2.6Q0 -3.4 1.4 -2.8', stroke: '#FFFFFF', sw: 0.7, op: 0.8 },
  ];
  const fallingLeft = emitter({
    n: 5,
    box: [8, 0, 70, 20],
    dx: 18,
    dy: 70,
    p: 6.5,
    seed: 3,
    scale: [0.7, 1.2],
    sprite: petalSprite,
    extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
  });
  const fallingRight = emitter({
    n: 9,
    box: [140, -4, 170, 30],
    dx: 22,
    dy: 110,
    p: 7,
    seed: 7,
    scale: [0.7, 1.3],
    sprite: petalSprite,
    extra: (i) => [{ k: 'spin', p: 3 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
  });
  const restPetal = (x: number, y: number, deg: number, s: number): Node => ({ tf: [{ t: [x, y] }, { r: deg }, { s: [s, s * 0.7] }], g: petalSprite(1) });

  return card([
    { e: [160, 80, 150, 5], fill: '#000000', op: 0.25 },
    // Back blossoms (slightly dimmed) for depth.
    bloom(90, 50, 9, 30, 40, true),
    bloom(196, 38, 10, 10, 41, true),
    bloom(266, 30, 8, 50, 42, true),
    bloom(288, 104, 7, 20, 43, true),
    branch,
    sLeaf(72, 58, 15, -150, 1),
    sLeaf(36, 76, 13, 120, 2),
    sLeaf(236, 50, 14, -20, 3),
    sLeaf(292, 66, 12, 10, 4),
    sLeaf(186, 56, 12, -70, 5),
    // Left cluster (1:2:3 sizes).
    bloom(44, 56, 15, 8, 1),
    bloom(72, 40, 10, 40, 2),
    bloom(22, 68, 7, 20, 3),
    bloom(88, 70, 6, 60, 4),
    bud(78, 28, -70, 1),
    bud(56, 36, -110, 2),
    // Left drape.
    bloom(14, 94, 7, 12, 5),
    bud(14, 106, 100, 3),
    // Right cluster.
    bloom(218, 44, 16, 18, 6),
    bloom(244, 26, 10, 0, 7),
    bloom(256, 12, 6, 30, 8),
    bloom(196, 62, 7, 44, 9),
    bud(262, 22, -40, 4),
    bud(228, 18, -80, 5),
    // Right drape down the side of the card.
    bloom(284, 60, 12, 4, 10),
    bloom(300, 84, 9, 36, 11),
    bloom(294, 104, 6, 10, 12),
    bud(302, 122, 92, 6),
    bloom(310, 26, 6, 20, 13),
    // The sparrows: the big one keeps watch, the small one dozes against it with a petal on its head.
    { tf: [{ r: 5, o: [124, 62] }], g: [sparrow(124, 62, 1.5, 'alert', 1)] },
    {
      tf: [{ r: -11, o: [166, 62] }],
      g: [sparrow(166, 62, 1.15, 'sleepy', 2), { tf: [{ t: [170, 18] }, { r: 35 }, { s: [1.3, 1.1] }], g: petalSprite(0) }],
    },
    {
      a: [{ k: 'bob', a: 1.2, p: 2.4 }, { k: 'twinkle', p: 2.4, min: 0.35 }],
      g: [{ d: 'M148 12.5c-1.6-2.4-5-0.8-3.6 1.8l3.6 3.2l3.6-3.2c1.4-2.6-2-4.2-3.6-1.8Z', fill: SK.petal[2], stroke: SK.ink, sw: 0.9 }],
    },
    restPetal(98, 71, 20, 1),
    restPetal(204, 66, -30, 0.9),
    restPetal(236, 62, 60, 1.1),
    ...fallingLeft,
    ...fallingRight,
    tw(108, 8, 4.5, SK.spark, 1),
    tw(186, 12, 3, SK.spark, 2),
    tw(20, 30, 3.5, SK.spark, 3),
    tw(304, 140, 3, SK.spark, 4),
    { c: [130, 4, 1.3], fill: SK.spark, a: [{ k: 'twinkle', p: 2.1, ph: 0.3 }] },
    { c: [272, 8, 1.2], fill: SK.spark, a: [{ k: 'twinkle', p: 1.7, ph: 0.6 }] },
  ]);
}

// ================================================================== book nook
const BK = {
  ink: '#2E1A14',
  teal: ['#7FD3CF', '#3E9AA0', '#22626A'] as const,
  mustard: ['#FFE08A', '#E9B44C', '#B07A22'] as const,
  rose: ['#FFA9B8', '#D9607A', '#99344E'] as const,
  plum: ['#B99BE6', '#7A55B0', '#4A2F78'] as const,
  page: '#FFF4DC',
  pageShade: '#E8D3AE',
  gold: ['#FFF0A8', '#F2C45A', '#B9832A'] as const,
  owl: { light: '#DDAA7A', base: '#B07A4E', shade: '#86573A', deep: '#5E3A26', face: '#F7E6C9', faceShade: '#E2C29A', belly: '#EFD2AC' },
  glow: '#FFD98A',
};

type Tri = readonly [string, string, string];
/** A book lying flat with its spine to the viewer (pages visible on the left end). */
function flatBook(x: number, y: number, w: number, h: number, col: Tri, rot: number, deco: 'bands' | 'dots' | 'stripe'): Node {
  const spine = rectPath(x, y, w, h, 3);
  const bandX = [x + 10, x + w - 14];
  const decoNodes: Node[] =
    deco === 'bands'
      ? bandX.flatMap((bx) => [{ r: [bx, y, 3, h, 0], fill: BK.gold[1] } as Node, { r: [bx, y, 1, h, 0], fill: BK.gold[0] } as Node])
      : deco === 'dots'
        ? [0, 1, 2, 3, 4].map((k) => ({ c: [x + 16 + k * ((w - 32) / 4), y + h / 2, 1.3], fill: BK.gold[0] }) as Node)
        : [{ r: [x + 6, y + h / 2 - 1.6, w - 12, 3.2, 1.6], fill: col[0], op: 0.85 } as Node];
  return {
    tf: [{ r: rot, o: [x + w / 2, y + h] }],
    g: [
      cel(spine, lin(0, y, 0, y + h, [0, col[0]], [0.3, col[1]], [1, col[2]]), BK.ink, 2.4, [
        ...decoNodes,
        // A cream title label.
        { r: [x + w * 0.42, y + h * 0.25, w * 0.2, h * 0.5, 1.5], fill: BK.page, op: 0.95 },
        { d: `M${x + w * 0.45} ${y + h / 2}h${w * 0.14}`, stroke: col[2], sw: 0.9 },
        { r: [x, y, w, 2.2, 0], fill: '#FFFFFF', op: 0.35 },
        { r: [x, y + h - 3, w, 3, 0], fill: '#000000', op: 0.2 },
      ]),
    ],
  };
}

function bookNook(): Illo {
  const O = BK.owl;
  const ink = BK.ink;

  // Fairy lights draped along the top edge, hooked at uneven points so the swags differ.
  const hooks: [number, number][] = [[52, 70], [84, 72], [124, 69], [150, 72], [176, 68]];
  let wire = `M${hooks[0][0]} ${hooks[0][1]}`;
  const bulbs: [number, number, number][] = [];
  for (let k = 1; k < hooks.length; k++) {
    const [x0, y0] = hooks[k - 1];
    const [x1, y1] = hooks[k];
    const sag = 9 + (k % 2) * 5;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + sag * 2;
    wire += `Q${cx} ${cy} ${x1} ${y1}`;
    // Bulbs along each swag (quadratic bezier points).
    const ts = k % 2 ? [0.28, 0.66] : [0.2, 0.5, 0.8];
    for (const t of ts) {
      const bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const by = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
      bulbs.push([bx, by, (t - 0.5) * 30]);
    }
  }
  // Second strand climbs over the books.
  const wire2 = 'M176 68Q190 76 204 64Q230 74 258 60Q282 70 304 56';
  const w2: [number, number, number][] = [[190, 71, -10], [216, 68, 8], [244, 66, -6], [270, 64, 10], [292, 63, -8]];
  const bulbCols = [BK.glow, '#FFB0C8', '#FFF4C8', '#FFC07A', '#BDEBFF'];
  const bulb = ([x, y, deg]: [number, number, number], i: number): Node => {
    const col = bulbCols[i % bulbCols.length];
    const s = 0.85 + rnd(i * 3.3) * 0.45;
    return {
      tf: [{ t: [x, y] }, { r: deg }, { s: [s, s] }],
      g: [
        { c: [0, 6, 6], fill: col, op: 0.45, glow: 6, a: [{ k: 'twinkle', p: 1.8 + rnd(i) * 1.6, ph: rnd(i + 5), min: 0.15 }] },
        { r: [-1.8, 0, 3.6, 2.6, 0.6], fill: '#6A5A4A', stroke: ink, sw: 0.8 },
        {
          d: 'M0 2.4C3.2 2.4 3.6 7 2.6 9C1.8 10.6 -1.8 10.6 -2.6 9C-3.6 7 -3.2 2.4 0 2.4Z',
          fill: rad(-0.8, 6, 6, [0, '#FFFFFF'], [0.5, col], [1, col]),
          stroke: ink,
          sw: 1,
        },
        { e: [-1, 5, 0.7, 1.4], fill: '#FFFFFF', op: 0.9 },
        { c: [0, 6.4, 1.6], fill: '#FFFFFF', glow: 2, a: [{ k: 'twinkle', p: 1.8 + rnd(i) * 1.6, ph: rnd(i + 5), min: 0.2 }] },
      ],
    };
  };

  // Mug of tea with steam and a tea bag tag over the side.
  const MUG = 'M150 46H176V64Q176 71 169 71H157Q150 71 150 64Z';
  const steam = (x: number, ph: number): Node => ({
    a: [{ k: 'drift', dx: 0, dy: -10, p: 3.6, ph }, { k: 'twinkle', p: 3.6, ph, min: 0 }],
    g: [{ d: `M${x} 42C${x - 5} 36 ${x + 5} 31 ${x - 1} 24C${x - 4} 20 ${x + 2} 16 ${x} 12`, stroke: '#FFFFFFAA', sw: 2.6, glow: 2 }],
  });
  const mug: Node = {
    tf: [{ s: [1.25, 1.25], o: [163, 71] }],
    g: [
      steam(158, 0),
      steam(167, 0.5),
      { e: [163, 72, 18, 2.6], fill: '#000000', op: 0.35 },
      { d: 'M176 51C186 50 187 63 176 63', stroke: ink, sw: 6.4 },
      { d: 'M176 51C186 50 187 63 176 63', stroke: BK.rose[1], sw: 3.2 },
      cel(MUG, lin(150, 0, 176, 0, [0, BK.rose[0]], [0.4, BK.rose[1]], [1, BK.rose[2]]), ink, 2.6, [
        { r: [150, 58, 26, 4, 0], fill: BK.page, op: 0.9 },
        { d: 'M153 50Q152 58 155 66', stroke: '#FFFFFF', sw: 2, op: 0.7 },
        { e: [172, 66, 8, 8], fill: BK.rose[2], op: 0.4 },
      ]),
      { d: 'M163 58.4c-1.2-1.8-3.8-0.6-2.8 1.4l2.8 2.6l2.8-2.6c1-2-1.6-3.2-2.8-1.4Z', fill: BK.rose[1] },
      { e: [163, 46, 13, 2.8], fill: '#7A4A2A', stroke: ink, sw: 2 },
      { e: [161, 45.6, 6, 0.9], fill: '#B9814E' },
      // Tea bag string and tag hanging over the rim.
      { d: 'M155 45.5C152 48 151 52 150 56', stroke: '#F4ECD8', sw: 0.9 },
      { r: [146, 55, 7, 8, 1], fill: BK.mustard[1], stroke: ink, sw: 1.2, a: [{ k: 'sway', a: 6, p: 2.6, o: [150, 55] }] },
    ],
  };

  // Candle on the top book.
  const candle: Node = {
    g: [
      { c: [214, 14, 14], fill: BK.glow, op: 0.22, glow: 10, a: [{ k: 'pulse', a: 0.12, p: 1.4, o: [214, 14] }] },
      { e: [214, 35.5, 10, 2.6], fill: BK.gold[1], stroke: ink, sw: 1.6 },
      cel('M208 20H220V34H208Z', lin(208, 0, 220, 0, [0, '#FFFFFF'], [0.5, '#FFF1DC'], [1, '#E9CDAA']), ink, 1.8, [
        { d: 'M208 20H220V23Q218 26 216.6 23.6Q215 28 213 23.4Q211 25 208 23Z', fill: '#FFFFFF' },
      ]),
      { e: [214, 20, 6, 1.4], fill: '#FFF6E8', stroke: ink, sw: 1.2 },
      { d: 'M214 19.5v-3', stroke: ink, sw: 1 },
      {
        a: [{ k: 'sway', a: 6, p: 0.9, o: [214, 17] }, { k: 'pulse', a: 0.08, p: 0.6, o: [214, 17] }],
        g: [
          { d: 'M214 17C210.5 14 211 9 214 4C217 9 217.5 14 214 17Z', fill: lin(0, 4, 0, 17, [0, '#FFB347'], [1, '#FF6A3A']), glow: 4 },
          { d: 'M214 16.4C212.6 14.8 212.8 12 214 9.6C215.2 12 215.4 14.8 214 16.4Z', fill: '#FFF6C8' },
        ],
      },
    ],
  };

  // Owl in reading glasses, perched on top of the stack with a tiny open book.
  const OWL = 'M-15 0C-19 -8 -18 -20 -14 -26L-15 -35L-8 -30C-4 -32 4 -32 8 -30L15 -35L14 -26C18 -20 19 -8 15 0C9 4 -9 4 -15 0Z';
  const owl: Node = {
    tf: [{ t: [258, 45] }, { s: [1.32, 1.32] }],
    a: [{ k: 'sway', a: 2, p: 4, o: [0, 0] }],
    g: [
      cel(OWL, lin(0, -35, 0, 3, [0, O.light], [0.45, O.base], [1, O.shade]), ink, 2.4, [
        { e: [0, -6, 11, 9], fill: O.belly },
        { d: 'M-6 -9l1.6 1.6l1.6 -1.6M0 -11l1.6 1.6l1.6 -1.6M-3 -5l1.6 1.6l1.6 -1.6M3 -5l1.6 1.6l1.6 -1.6M-7 -2l1.6 1.6M5 -2l1.6 1.6', stroke: O.shade, sw: 0.9 },
        { e: [14, -12, 5, 14], fill: O.shade, op: 0.5 },
        { d: 'M-13 -24C-10 -29 -4 -31 2 -31', stroke: '#FFE7C6', sw: 1.6, op: 0.8 },
      ]),
      // Face disc.
      { d: 'M0 -16C-4 -22 -14 -23 -14 -17C-14 -11 -6 -10 0 -13C6 -10 14 -11 14 -17C14 -23 4 -22 0 -16Z', fill: lin(0, -23, 0, -10, [0, O.face], [1, O.faceShade]), stroke: O.deep, sw: 1 },
      // Eyes looking down at the book (half lidded).
      { c: [-6.5, -16.5, 3.4], fill: '#FFFFFF' },
      { c: [6.5, -16.5, 3.4], fill: '#FFFFFF' },
      { c: [-6.2, -15.4, 2.1], fill: '#2A1A12' },
      { c: [6.8, -15.4, 2.1], fill: '#2A1A12' },
      { c: [-5.6, -16, 0.7], fill: '#FFFFFF' },
      { c: [7.4, -16, 0.7], fill: '#FFFFFF' },
      { d: 'M-10 -17.6Q-6.5 -20.8 -3 -17.6L-3 -19.6Q-6.5 -21.4 -10 -19.6ZM3 -17.6Q6.5 -20.8 10 -17.6L10 -19.6Q6.5 -21.4 3 -19.6Z', fill: O.faceShade },
      {
        a: [{ k: 'blink', p: 5, ph: 0.3, duty: 0.06 }],
        g: [
          { c: [-6.5, -16.5, 3.6], fill: O.face },
          { c: [6.5, -16.5, 3.6], fill: O.face },
          { d: 'M-9.5 -16Q-6.5 -14 -3.5 -16M3.5 -16Q6.5 -14 9.5 -16', stroke: ink, sw: 1 },
        ],
      },
      // Round reading glasses.
      { c: [-6.5, -16.5, 4.8], fill: '#DFF4FF33', stroke: BK.gold[2], sw: 1.3 },
      { c: [6.5, -16.5, 4.8], fill: '#DFF4FF33', stroke: BK.gold[2], sw: 1.3 },
      { d: 'M-1.7 -17Q0 -18.4 1.7 -17M-11.3 -17.5L-14.5 -19M11.3 -17.5L14.5 -19', stroke: BK.gold[2], sw: 1.1 },
      { d: 'M-9.4 -18.8l2 -1.4M3.6 -18.8l2 -1.4', stroke: '#FFFFFF', sw: 1, op: 0.9 },
      // Beak.
      { d: 'M-1.8 -13.2L1.8 -13.2L0 -9.6Z', fill: BK.mustard[1], stroke: ink, sw: 0.9 },
      // Tiny open book held by the wings.
      { d: 'M-10 -6L0 -3.6L10 -6L10 1L0 3L-10 1Z', fill: BK.plum[1], stroke: ink, sw: 1.3 },
      { d: 'M-9 -6.6L0 -4.6L0 1.6L-9 -0.2ZM9 -6.6L0 -4.6L0 1.6L9 -0.2Z', fill: BK.page, stroke: ink, sw: 0.8 },
      { d: 'M-7.4 -4.4L-2 -3.2M-7.4 -2.4L-2 -1.2M2 -3.2L7.4 -4.4M2 -1.2L7.4 -2.4', stroke: BK.pageShade, sw: 0.7 },
      // Wing tips holding it.
      { d: 'M-15 -10C-14 -4 -12 -1 -9 -2C-10 -6 -12 -9 -15 -10Z', fill: O.shade, stroke: ink, sw: 1.2 },
      { d: 'M15 -10C14 -4 12 -1 9 -2C10 -6 12 -9 15 -10Z', fill: O.shade, stroke: ink, sw: 1.2 },
      // Feet.
      { d: 'M-6 1.5v2.4M-4 1.5v2.4M4 1.5v2.4M6 1.5v2.4', stroke: BK.mustard[2], sw: 1.4 },
    ],
  };

  // Upright book leaning on the stack and a bookmark ribbon hanging down the side.
  const upright: Node = {
    tf: [{ r: -9, o: [306, 70] }],
    g: [
      cel(rectPath(292, 22, 15, 48, 2.5), lin(292, 0, 307, 0, [0, BK.plum[0]], [0.35, BK.plum[1]], [1, BK.plum[2]]), ink, 2.4, [
        { r: [292, 30, 15, 2.4, 0], fill: BK.gold[1] },
        { r: [292, 60, 15, 2.4, 0], fill: BK.gold[1] },
        { d: sparkle(299.5, 45, 4), fill: BK.gold[0] },
        { r: [292, 22, 3, 48, 0], fill: '#FFFFFF', op: 0.25 },
      ]),
    ],
  };
  const ribbon: Node = {
    a: [{ k: 'sway', a: 3, p: 3.2, o: [298, 66] }],
    g: [
      { d: 'M298 64C302 80 296 92 302 108', stroke: ink, sw: 5.4 },
      { d: 'M298 64C302 80 296 92 302 108', stroke: BK.rose[1], sw: 3 },
      { d: 'M298 66C301 78 296 90 300 100', stroke: BK.rose[0], sw: 1, op: 0.8 },
      { d: 'M302 106L297 118L302 115L306 119Z', fill: BK.gold[1], stroke: ink, sw: 1.2 },
    ],
  };

  // Potted trailing plant on the left, its vines draping down the card's side.
  const G = ['#B8EE8A', '#5DBB63', '#2F7D4A'] as const;
  const pleaf = (x: number, y: number, len: number, deg: number, i: number): Node => {
    const d = leaf(x, y, len, len * 0.5, deg);
    return {
      a: [{ k: 'sway', a: 5, p: 3 + rnd(i) * 1.4, o: [x, y], ph: rnd(i + 2) }],
      g: [cel(d, lin(x, y, x + len * Math.cos((deg * Math.PI) / 180), y + len * Math.sin((deg * Math.PI) / 180), [0, G[2]], [0.5, G[1]], [1, G[0]]), ink, 1.3, [
        { d: leaf(x, y, len * 0.9, 0.01, deg), stroke: G[2], sw: 0.9 },
        { d: leaf(x, y, len * 0.7, len * 0.12, deg - 12), fill: '#FFFFFF', op: 0.3 },
      ])],
    };
  };
  const vine = (d: string, leaves: [number, number, number, number][], i: number, o: [number, number]): Node => ({
    a: [{ k: 'sway', a: 2.5, p: 3.6 + rnd(i), o, ph: rnd(i) }],
    g: [{ d, stroke: ink, sw: 3.6 }, { d, stroke: G[1], sw: 1.8 }, ...leaves.map(([x, y, l, deg], k) => pleaf(x, y, l, deg, i * 10 + k))],
  });
  const POT = 'M18 54H50L46 68Q45 71.5 41 71.5H27Q23 71.5 22 68Z';
  const plant: Node = {
    g: [
      vine('M24 54C12 62 8 76 10 92C11 102 8 108 10 116', [[16, 62, 11, 160], [11, 76, 12, 200], [10, 90, 10, -20], [10, 102, 11, 190], [10, 114, 9, 120]], 1, [24, 54]),
      vine('M42 56C52 62 58 70 56 82', [[50, 62, 10, -10], [56, 74, 11, 30], [56, 82, 8, 110]], 2, [42, 56]),
      pleaf(24, 51, 16, -165, 8),
      pleaf(30, 51, 22, -112, 3),
      pleaf(38, 51, 19, -62, 4),
      pleaf(26, 51, 16, -140, 5),
      pleaf(42, 51, 15, -25, 6),
      pleaf(34, 51, 15, -88, 7),
      pleaf(44, 52, 11, 5, 9),
      { e: [34, 72, 18, 2.6], fill: '#000000', op: 0.35 },
      cel(POT, lin(18, 0, 50, 0, [0, '#F4A27A'], [0.4, '#D9704A'], [1, '#9C4630']), ink, 2.4, [
        { d: 'M24 58Q23 64 26 69', stroke: '#FFFFFF', sw: 1.8, op: 0.6 },
        { e: [44, 66, 8, 8], fill: '#9C4630', op: 0.4 },
        { d: heart(34, 62.5, 3), fill: BK.page, op: 0.9 },
      ]),
      { r: [16, 49, 36, 6.5, 2.5], fill: lin(0, 49, 0, 56, [0, '#F8B48E'], [1, '#C25E3C']), stroke: ink, sw: 2.2 },
    ],
  };

  return card([
    { tf: [{ s: [1.3, 1.3], o: [34, 71] }], g: [plant] },
    { d: wire, stroke: '#3A2A22', sw: 1.4 },
    ...bulbs.map((b, i) => bulb(b, i)),
    mug,
    {
      // The stack sits a little forward so its bottom book overhangs the card edge.
      tf: [{ t: [0, 8] }, { s: [1.12, 1.12], o: [250, 70] }],
      g: [
        { e: [248, 70, 62, 4], fill: '#000000', op: 0.35 },
        upright,
        flatBook(194, 56, 108, 14, BK.teal, 0, 'bands'),
        flatBook(200, 45, 94, 11.5, BK.mustard, -1.5, 'dots'),
        { tf: [{ t: [-6, 9.5] }], g: [candle] },
        owl,
        ribbon,
        { d: wire2, stroke: '#3A2A22', sw: 1.4 },
        ...w2.map((b, i) => bulb(b, i + 20)),
      ],
    },
    tw(124, 20, 4.5, BK.glow, 1),
    tw(60, 40, 3, BK.glow, 2),
    tw(290, 12, 3.5, BK.glow, 3),
    tw(186, 26, 2.6, BK.glow, 4),
    { c: [30, 30, 1.3], fill: BK.glow, a: [{ k: 'twinkle', p: 2.1, ph: 0.3 }] },
    { c: [232, 8, 1.2], fill: BK.glow, a: [{ k: 'twinkle', p: 1.7, ph: 0.6 }] },
    { c: [100, 10, 1.4], fill: BK.glow, a: [{ k: 'twinkle', p: 2.5, ph: 0.1 }] },
  ]);
}

export const HD_CARDS2: Record<string, Illo> = {
  shiba_nap: shibaNap(),
  sakura_sparrows: sakuraSparrows(),
  book_nook: bookNook(),
};
