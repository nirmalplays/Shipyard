// High-detail card frames: hero characters painted with cel shading (base, shadow and light tones clipped to each
// silhouette), warm outlines thicker outside than inside, rim light and small hand-placed details.
// Same view box as cards.ts: 320 x 230, card spans x 10..310, card top edge at y 70.
import { blossom, Illo, leaf, lin, Node, rad, rnd, sparkle } from './kit';
import { CARD_VB } from './cards';

const card = (nodes: Node[]): Illo => ({ vb: CARD_VB, fit: 'meet', anchor: 'top', nodes });
const tw = (x: number, y: number, r: number, col: string, i: number): Node => ({
  d: sparkle(x, y, r),
  fill: col,
  glow: r * 0.8,
  a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 1.8, ph: rnd(i + 9), min: 0.1 }, { k: 'pulse', a: 0.3, p: 2 + rnd(i + 3), o: [x, y], ph: rnd(i + 4) }],
});

// ================================================================== loaf cat
interface CatLook {
  light: string;
  base: string;
  shade: string;
  deep: string;
  stripe: string;
  cream: string;
  ink: string;
  blush: string;
  rim: string;
  yarn: [string, string];
  spark: string;
}


/** A tapered tabby stripe: thick at the spine, curling round the body to a point. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- spare art helper, kept for upcoming pieces
const stripe = (x: number, top: number, len: number, w: number, bend: number) =>
  `M${x - w} ${top}Q${x + bend} ${top + len * 0.55} ${x + bend * 0.4} ${top + len}Q${x + bend * 0.6 + w * 0.3} ${top + len * 0.5} ${x + w} ${top}Z`;
/** A puffy outlined "Z" (filled, not a font glyph). */
const zShape = (x: number, y: number, s: number) =>
  `M${x} ${y}H${x + 10 * s}V${y + 2.6 * s}L${x + 3.8 * s} ${y + 8.4 * s}H${x + 10 * s}V${y + 11 * s}H${x - 0.4 * s}V${y + 8.4 * s}L${x + 5.8 * s} ${y + 2.6 * s}H${x}Z`;

// The cat lies across the top with its belly squashing over the card edge (y 70) and its front legs hanging down.
const BODY = 'M70 70C60 54 70 30 98 22C126 14 176 12 206 22C232 30 248 46 250 62C251 72 246 78 238 80C222 86 210 96 178 96C150 98 118 96 100 88C88 84 76 78 70 70Z';
// Light fur on the back: the lower edge is a row of tufts, so it reads as fur, not plastic.
const BACK_LIGHT = 'M74 46C96 22 160 12 214 22C234 27 244 38 248 50L240 46L236 53L228 45L222 52L214 44L206 51L198 43L189 50L180 42L170 49L160 41L150 48L140 40L130 47L120 40L110 48L100 42L92 52L84 46L78 56Z';
const HEAD = 'M180 28C186 16 198 11 210 11C224 11 236 17 241 29C246 37 248 47 244 55L252 58L243 62L246 66L238 66C233 74 223 79 210 79C196 79 186 74 181 66L173 66L176 62L167 58L176 55C172 47 174 36 180 28Z';
const EAR_L = 'M183 29C179 19 178 9 181 2C189 4 197 9 203 15Z';
const EAR_R = 'M218 15C224 9 232 4 240 2C243 9 242 19 238 29Z';
const RUFF = 'M166 58Q168 72 178 69Q180 80 190 75Q194 84 203 78Q210 86 217 78Q226 84 230 75Q240 80 242 69Q252 72 254 58Z';

function loafCat(L: CatLook): Illo {
  const forearm = (d: string, px: number, py: number, ph: number): Node => ({
    tf: [{ t: [0, 9] }],
    a: [{ k: 'sway', a: 0.6, p: 3.2, o: [px - 8, 70], ph }],
    g: [
      { e: [px + 1, py + 10, 11, 3], fill: '#000000', op: 0.3 },
      {
        d,
        fill: lin(0, 58, 0, py + 8, [0, L.light], [0.5, L.base], [1, L.base]),
        stroke: L.ink,
        sw: 3,
        clip: d,
        g: [
          { e: [px - 14, py - 6, 14, 22], fill: L.shade, op: 0.55 },
          { d: 'M' + (px - 40) + ' 66Q' + (px - 34) + ' 74 ' + (px - 36) + ' 80M' + (px - 22) + ' 64Q' + (px - 16) + ' 72 ' + (px - 19) + ' 79', stroke: L.stripe, sw: 3.2 },
          { d: 'M' + (px - 6) + ' 80Q' + (px + 2) + ' 82 ' + (px + 12) + ' 79', stroke: L.stripe, sw: 3, op: 0.9 },
          { e: [px, py + 2, 12, 7], fill: L.cream },
          { d: 'M' + (px - 44) + ' 62Q' + (px - 20) + ' 58 ' + (px - 2) + ' 62', stroke: L.light, sw: 3, op: 0.8 },
        ],
      },
      // Paw pads facing out as the paw curls down.
      { e: [px, py + 3.5, 4.4, 3], fill: L.blush, stroke: L.deep, sw: 0.9 },
      { c: [px - 5.8, py - 0.6, 1.8], fill: L.blush, stroke: L.deep, sw: 0.6 },
      { c: [px, py - 2.4, 1.9], fill: L.blush, stroke: L.deep, sw: 0.6 },
      { c: [px + 5.8, py - 0.6, 1.8], fill: L.blush, stroke: L.deep, sw: 0.6 },
      { d: 'M' + (px - 9) + ' ' + (py + 6) + 'l2 2.5M' + (px + 9) + ' ' + (py + 6) + 'l-2 2.5', stroke: L.ink, sw: 1.2 },
    ],
  });

  const SEG: [string, number][] = [
    ['M244 66C266 60 288 66 296 84', 18],
    ['M296 84C304 102 290 116 290 130', 15],
    ['M290 130C290 146 302 152 298 164', 12],
  ];
  const TUFT = 'M288 157C284 168 288 178 297 178C305 178 310 168 307 156Z';
  const tail: Node = {
    a: [{ k: 'sway', a: 4, p: 3.6, o: [246, 66] }],
    g: [
      ...SEG.map(([d, w]) => ({ d, stroke: L.ink, sw: w + 5.5 }) as Node),
      { d: TUFT, fill: L.base, stroke: L.ink, sw: 2.6 },
      ...SEG.map(([d, w]) => ({ d, stroke: L.base, sw: w }) as Node),
      { d: TUFT, fill: lin(0, 156, 0, 178, [0, L.base], [1, L.light]) },
      { d: 'M250 72C268 68 284 74 290 86C296 100 286 114 285 130', stroke: L.shade, sw: 5, op: 0.75 },
      { d: 'M250 60C270 55 292 62 301 80', stroke: L.light, sw: 3.6, op: 0.9 },
      { d: 'M266 59Q270 66 266 73M296 104Q303 110 300 118', stroke: L.stripe, sw: 4.2 },
      { d: 'M287 141Q292 145 297 143', stroke: L.stripe, sw: 3.4 },
      { d: 'M294 168q1 5 -1 8M300 167q2 4 1 8', stroke: L.deep, sw: 1, op: 0.7 },
      { d: 'M287 100C292 116 283 128 286 146', stroke: '#A9B8FF', sw: 2.2, op: 0.6 },
    ],
  };

  const yarn: Node = {
    a: [{ k: 'sway', a: 3, p: 3, o: [44, 50] }],
    g: [
      { d: 'M40 66C30 78 44 90 32 102C22 112 30 124 40 118C48 112 38 104 30 112', stroke: L.yarn[1], sw: 1.8 },
      {
        c: [44, 54, 14],
        fill: rad(40, 48, 18, [0, L.yarn[0]], [1, L.yarn[1]]),
        stroke: L.ink,
        sw: 2.2,
        clip: 'M30 54a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z',
        g: [
          { d: 'M32 46C40 52 46 62 44 70M37 42C46 49 52 57 53 66M31 56C40 57 48 63 51 69M40 40C50 42 56 50 58 58', stroke: L.yarn[1], sw: 1.5 },
          { d: 'M34 44C42 41 51 44 56 51', stroke: '#FFFFFF', sw: 1.3, op: 0.55 },
          { e: [48, 63, 12, 7], fill: '#000000', op: 0.2 },
        ],
      },
      { d: 'M56 50C64 46 70 50 66 56', stroke: L.yarn[1], sw: 1.8 },
    ],
  };

  const head: Node = {
    tf: [{ t: [-20, 2] }, { r: -13, o: [210, 70] }, { s: [1.14, 1.08], o: [210, 76] }],
    a: [{ k: 'bob', a: 0.8, p: 3.2, ph: 0.15 }],
    g: [
      {
        a: [{ k: 'sway', a: 6, p: 4.4, o: [190, 24] }],
        g: [
          { d: EAR_L, fill: L.base, stroke: L.ink, sw: 2.4, clip: EAR_L, g: [{ d: 'M180 2L192 24', stroke: L.shade, sw: 7, op: 0.6 }] },
          { d: 'M185 24C183 18 183 12 184.5 8C189 11 193 15 196 18Z', fill: L.blush },
          { d: 'M186 20l-2 -5M189 21l1 -5', stroke: L.cream, sw: 1, op: 0.9 },
        ],
      },
      {
        a: [{ k: 'sway', a: 7, p: 3.1, o: [230, 22], ph: 0.5 }],
        g: [
          { d: EAR_R, fill: L.base, stroke: L.ink, sw: 2.4 },
          { d: 'M225 18C229 14 233 11 237 8C238.5 12 238 18 236 24Z', fill: L.blush },
          { d: 'M234 20l2 -5M231 21l-1 -5', stroke: L.cream, sw: 1, op: 0.9 },
        ],
      },
      { d: RUFF, fill: L.cream, stroke: L.ink, sw: 1.6, clip: RUFF, g: [{ e: [210, 86, 46, 9], fill: L.shade, op: 0.35 }] },
      {
        d: HEAD,
        fill: lin(0, 11, 0, 79, [0, L.light], [0.5, L.base], [1, L.base]),
        stroke: L.ink,
        sw: 3.2,
        clip: HEAD,
        g: [
          // Tabby "M" and cheek stripes.
          { d: 'M201 26L204 18L208 25L212 17L216 25L219 18L222 26', stroke: L.stripe, sw: 2.6 },
          { d: 'M208 12L210 20M212 11V19', stroke: L.stripe, sw: 2.4 },
          { d: 'M168 44Q176 44 182 47M168 51Q176 50 181 52M252 44Q244 44 238 47M252 51Q244 50 239 52', stroke: L.stripe, sw: 3 },
          { e: [210, 88, 42, 20], fill: L.shade, op: 0.85 },
          { d: 'M194 70C192 60 200 54 210 54C220 54 228 60 226 70C222 77 198 77 194 70Z', fill: L.cream },
          { d: 'M180 34C186 22 196 15 208 13', stroke: L.rim, sw: 2.2, op: 0.95 },
        ],
      },
      // Content closed eyes.
      { d: 'M188 46Q195.5 52.5 203 46M217 46Q224.5 52.5 232 46', stroke: L.ink, sw: 2.6 },
      { d: 'M188 46l-3.4 -1.6M232 46l3.4 -1.6M189.5 47.5l-3 0.6M230.5 47.5l3 0.6', stroke: L.ink, sw: 1.4 },
      { e: [187, 57, 7, 3.8], fill: L.blush, op: 0.75 },
      { e: [233, 57, 7, 3.8], fill: L.blush, op: 0.75 },
      { d: 'M184 56l2 -2M188 56l2 -2M230 56l2 -2M234 56l2 -2', stroke: '#FFFFFF', sw: 0.9, op: 0.8 },
      { d: 'M206.5 56H213.5Q214 57 210 60Q206 57 206.5 56Z', fill: L.blush, stroke: L.ink, sw: 1.1 },
      { d: 'M210 60Q210 64 205.5 64.5M210 60Q210 64 214.5 64.5', stroke: L.ink, sw: 1.4 },
      { d: 'M190 62L171 59M190 65.5L172 68M230 62L249 59M230 65.5L248 68', stroke: L.ink, sw: 0.8, op: 0.5 },
      // Iridescent snot bubble that swells with each breath.
      {
        a: [{ k: 'pulse', a: 0.4, p: 3.2, o: [214, 61] }],
        g: [
          { c: [219, 63, 7], fill: lin(212, 56, 226, 70, [0, '#FFC2EC99'], [0.35, '#C2F4FF66'], [0.7, '#FFF6B066'], [1, '#B8C8FFAA']), stroke: '#FFFFFF', sw: 1.1 },
          { d: 'M215 59.5Q216.5 57.5 219 57.3', stroke: '#FFFFFF', sw: 1.4 },
          { c: [222.5, 66, 0.9], fill: '#FFFFFF', op: 0.8 },
        ],
      },
    ],
  };

  return card([
    { e: [150, 92, 88, 7], fill: '#000000', op: 0.35 },
    tail,
    // Front legs sit behind the belly and head, so they hang out from under the cat instead of sitting on top.
    forearm('M150 64C172 59 196 59 210 63C221 67 225 80 223 92C221 101 211 103 205 97C201 92 203 83 199 77C184 76 164 78 152 76Z', 212, 92, 0),
    forearm('M182 68C204 63 228 63 240 67C251 71 255 84 253 96C251 105 241 107 235 101C231 96 233 87 229 81C214 80 196 82 184 80Z', 242, 96, 0.35),
    {
      a: [{ k: 'pulse', a: 0.014, p: 3.2, o: [160, 86] }],
      g: [
        {
          d: BODY,
          fill: lin(0, 14, 0, 90, [0, L.light], [0.45, L.base], [1, L.base]),
          stroke: L.ink,
          sw: 3.2,
          clip: BODY,
          g: [
            { d: BACK_LIGHT, fill: L.light, op: 0.85 },
            // Bands that wrap round the barrel of the body: start a little below the outline, thick then thin.
            ...(
              [
                ['M100 28Q93 42 99 58', 5.5],
                ['M119 21Q110 38 117 56', 7],
                ['M117 56Q120 64 116 70', 3],
                ['M141 18Q134 32 140 46', 4.5],
                ['M160 17Q151 36 159 56', 7.5],
                ['M159 56Q162 64 158 71', 3.2],
                ['M182 19Q175 32 181 46', 5],
                ['M203 24Q194 40 202 58', 6.5],
                ['M224 33Q218 44 223 56', 4.5],
                ['M84 40Q79 50 83 60', 3.6],
              ] as [string, number][]
            ).map(([d, w]) => ({ d, stroke: L.stripe, sw: w, op: 0.92 }) as Node),
            // Hind leg haunch.
            { d: 'M78 74C74 56 88 46 104 50C118 54 122 70 114 80', fill: L.shade, op: 0.55 },
            { d: 'M86 56C92 50 102 49 110 53', stroke: L.light, sw: 2.6, op: 0.8 },
            // The belly folds over the card edge: deep shadow below the fold, a bright crease on it.
            { e: [164, 100, 96, 24], fill: L.shade },
            { e: [170, 101, 66, 14], fill: L.deep, op: 0.5 },
            { d: 'M78 72C110 76 206 76 246 70', stroke: L.deep, sw: 1.6, op: 0.7 },
            { d: 'M100 89C130 97 196 98 232 84', stroke: '#A9B8FF', sw: 3.2, op: 0.75 },
            { d: 'M68 52C72 40 82 30 96 24', stroke: L.rim, sw: 2.6, op: 0.95 },
          ],
        },
        // Hind paw tucked under.
        { d: 'M74 80C68 81 67 89 74 91C84 93 98 93 103 89C106 85 101 80 94 80Z', fill: lin(0, 80, 0, 92, [0, L.light], [1, L.cream]), stroke: L.ink, sw: 2.4 },
        { d: 'M80 85v5M87 85.5v5M94 85v5', stroke: L.deep, sw: 1.2 },
      ],
    },
    head,
    { a: [{ k: 'drift', dx: 10, dy: -22, p: 3.2 }], g: [{ d: zShape(250, 24, 1), fill: L.cream, stroke: L.ink, sw: 1.6, glow: 3 }] },
    { a: [{ k: 'drift', dx: 10, dy: -22, p: 3.2, ph: 0.5 }], g: [{ d: zShape(262, 10, 0.7), fill: L.cream, stroke: L.ink, sw: 1.4, glow: 3 }] },
    yarn,
    tw(84, 8, 6, L.spark, 1),
    tw(66, 20, 3, L.spark, 2),
    tw(150, 2, 3.5, L.spark, 3),
    tw(272, 46, 4.5, L.spark, 4),
    tw(16, 140, 3, L.spark, 5),
    { c: [120, 6, 1.4], fill: L.spark, a: [{ k: 'twinkle', p: 2.1, ph: 0.3 }] },
    { c: [282, 70, 1.2], fill: L.spark, a: [{ k: 'twinkle', p: 1.7, ph: 0.6 }] },
    { c: [24, 30, 1.3], fill: L.spark, a: [{ k: 'twinkle', p: 2.4, ph: 0.1 }] },
  ]);
}

// ================================================================== lily pond frogs
interface PondLook {
  frog: { light: string; base: string; shade: string; deep: string; belly: string; spot: string };
  pad: { light: string; base: string; deep: string; under: string; vein: string };
  lotus: [string, string, string];
  ink: string;
  blush: string;
  glow: string;
}

const f2 = (n: number) => Math.round(n * 100) / 100;
/** Lily pad: an ellipse with its notch facing the viewer. */
function padPath(cx: number, cy: number, rx: number, ry: number, notch = 16) {
  const p = (deg: number) => [f2(cx + rx * Math.cos((deg * Math.PI) / 180)), f2(cy + ry * Math.sin((deg * Math.PI) / 180))];
  const [x1, y1] = p(90 + notch);
  const [x2, y2] = p(90 - notch);
  return 'M' + cx + ' ' + (cy + ry * 0.15) + 'L' + x1 + ' ' + y1 + 'A' + rx + ' ' + ry + ' 0 1 1 ' + x2 + ' ' + y2 + 'Z';
}
function lilyPad(cx: number, cy: number, rx: number, ry: number, P: PondLook, i: number): Node {
  const top = padPath(cx, cy, rx, ry);
  const veins = [200, 230, 260, 290, 320, 350, 20, 160].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return 'M' + cx + ' ' + cy + 'Q' + f2(cx + rx * 0.5 * Math.cos(a) + 3) + ' ' + f2(cy + ry * 0.5 * Math.sin(a) - 1) + ' ' + f2(cx + rx * 0.92 * Math.cos(a)) + ' ' + f2(cy + ry * 0.92 * Math.sin(a));
  }).join('');
  return {
    a: [{ k: 'bob', a: 0.6, p: 2.8 + rnd(i) * 0.8, ph: rnd(i + 1) }],
    g: [
      { d: padPath(cx, cy + 3.5, rx, ry), fill: P.pad.under, stroke: P.ink, sw: 2.2 },
      {
        d: top,
        fill: rad(cx - rx * 0.3, cy - ry * 0.5, rx * 1.2, [0, P.pad.light], [0.55, P.pad.base], [1, P.pad.deep]),
        stroke: P.ink,
        sw: 2.2,
        clip: top,
        g: [
          { d: veins, stroke: P.pad.vein, sw: 1.1, op: 0.75 },
          { e: [cx + rx * 0.2, cy + ry * 0.9, rx * 0.9, ry * 0.5], fill: P.pad.deep, op: 0.5 },
          { d: 'M' + (cx - rx * 0.8) + ' ' + (cy - ry * 0.25) + 'Q' + (cx - rx * 0.3) + ' ' + (cy - ry * 0.95) + ' ' + (cx + rx * 0.35) + ' ' + (cy - ry * 0.85), stroke: '#FFFFFF', sw: 3, op: 0.5 },
        ],
      },
      // Water beads.
      { e: [cx + rx * 0.45, cy - ry * 0.2, 2.6, 1.8], fill: '#E8FFF4', op: 0.85, stroke: P.pad.deep, sw: 0.6 },
      { c: [cx + rx * 0.45 - 0.8, cy - ry * 0.2 - 0.6, 0.7], fill: '#FFFFFF' },
      { e: [cx - rx * 0.55, cy + ry * 0.25, 1.8, 1.2], fill: '#E8FFF4', op: 0.7 },
    ],
  };
}

function lotus(x: number, y: number, s: number, P: PondLook, i: number, bud = false): Node {
  const [hi, mid, dark] = P.lotus;
  const petal = (deg: number, len: number, w: number, back: boolean): Node => {
    const d = leaf(0, 0, len, w, deg - 90);
    return {
      d,
      fill: lin(0, 0, 0, -len, [0, back ? dark : mid], [1, hi]),
      stroke: P.ink,
      sw: 1.1,
      clip: d,
      g: [{ d: leaf(0, 0, len * 0.8, w * 0.25, deg - 90), fill: '#FFFFFF', op: back ? 0.15 : 0.35 }],
    };
  };
  const petals: Node[] = bud
    ? [petal(-18, 15, 5.5, true), petal(18, 15, 5.5, true), petal(0, 17, 6.5, false)]
    : [
        ...[-75, -40, 40, 75].map((d) => petal(d, 15, 5.5, true)),
        petal(0, 18, 6.5, true),
        ...[-24, 24].map((d) => petal(d, 15, 6, false)),
        petal(0, 12, 5, false),
      ];
  return {
    tf: [{ t: [x, y] }, { s: [s, s] }],
    a: [{ k: 'sway', a: 3, p: 3 + rnd(i) * 1.2, o: [0, 0], ph: rnd(i + 3) }],
    g: [
      { e: [0, 1, 10, 3], fill: P.pad.deep, stroke: P.ink, sw: 1 },
      ...petals,
      ...(bud ? [] : [{ e: [0, -3, 3.6, 1.8], fill: '#FFD84A', stroke: P.ink, sw: 0.8 } as Node, { c: [0, -8, 6], fill: P.glow, op: 0.25, glow: 6, a: [{ k: 'twinkle', p: 2.2, ph: rnd(i), min: 0.3 }] } as Node]),
    ],
  };
}

type FrogKind = 'sleepy' | 'star' | 'umbrella';
function frog(x: number, y: number, s: number, kind: FrogKind, P: PondLook, i: number): Node {
  const F = P.frog;
  const SIL = 'M-19 10C-22 0 -20 -8 -16 -12C-20 -18 -16 -24 -10 -24C-5 -24 -2 -20 -2 -16Q0 -16.5 2 -16C2 -20 5 -24 10 -24C16 -24 20 -18 16 -12C20 -8 22 0 19 10C14 16 -14 16 -19 10Z';
  const eyes: Node[] =
    kind === 'sleepy'
      ? [
          { d: 'M-14.5 -17Q-10 -13 -5.5 -17M5.5 -17Q10 -13 14.5 -17', stroke: P.ink, sw: 1.8 },
          { d: 'M-14.5 -17l-2 -1M14.5 -17l2 -1', stroke: P.ink, sw: 1.2 },
        ]
      : [
          { c: [-10, -17, 5.2], fill: '#FFFFFF', stroke: P.ink, sw: 1.2 },
          { c: [10, -17, 5.2], fill: '#FFFFFF', stroke: P.ink, sw: 1.2 },
          { c: [kind === 'umbrella' ? -9.5 : -9, kind === 'umbrella' ? -18.5 : -16.5, 3.3], fill: '#1A2418' },
          { c: [kind === 'umbrella' ? 10.5 : 11, kind === 'umbrella' ? -18.5 : -16.5, 3.3], fill: '#1A2418' },
          { c: [-10.6, -18.4, 1.4], fill: '#FFFFFF' },
          { c: [9.4, -18.4, 1.4], fill: '#FFFFFF' },
          { c: [-8, -15.4, 0.6], fill: '#FFFFFF' },
          { c: [12, -15.4, 0.6], fill: '#FFFFFF' },
          // Blink: lids drop for a moment every few seconds.
          {
            a: [{ k: 'blink', p: 3.8 + rnd(i) * 2, ph: rnd(i + 5), duty: 0.06 }],
            g: [
              { c: [-10, -17, 5.4], fill: F.base, stroke: P.ink, sw: 1.2 },
              { c: [10, -17, 5.4], fill: F.base, stroke: P.ink, sw: 1.2 },
              { d: 'M-14.5 -16.5Q-10 -14 -5.5 -16.5M5.5 -16.5Q10 -14 14.5 -16.5', stroke: P.ink, sw: 1.4 },
            ],
          },
        ];
  const mouth: Node[] =
    kind === 'star'
      ? [
          { d: 'M-8 -5Q0 -4 8 -5Q6 4 0 4Q-6 4 -8 -5Z', fill: '#7A1F2E', stroke: P.ink, sw: 1.4 },
          { d: 'M-4 1.5Q0 -1.5 4 1.5Q3 4 0 4Q-3 4 -4 1.5Z', fill: '#FF7A90' },
        ]
      : [{ d: kind === 'sleepy' ? 'M-6 -4Q0 0 6 -4' : 'M-8 -5Q-4 -1 0 -4Q4 -1 8 -5', stroke: P.ink, sw: 1.5 }];
  const hat: Node[] =
    kind === 'sleepy'
      ? [
          {
            tf: [{ r: -14, o: [0, -22] }],
            g: [
              { d: 'M-9 -21C-9 -31 9 -31 9 -21Q0 -18 -9 -21Z', fill: lin(0, -31, 0, -19, [0, '#FF6A5A'], [1, '#C42A2A']), stroke: P.ink, sw: 1.4 },
              { c: [-3.5, -26, 1.6], fill: '#FFF4E6' },
              { c: [3, -27.5, 1.2], fill: '#FFF4E6' },
              { c: [5.5, -23.5, 1], fill: '#FFF4E6' },
              { d: 'M-6 -28Q-2 -30.5 3 -30', stroke: '#FFFFFF', sw: 1, op: 0.6 },
            ],
          },
        ]
      : kind === 'star'
        ? [lotus(0, -20, 0.62, P, i + 40)]
        : [];
  const umbrella: Node[] =
    kind === 'umbrella'
      ? [
          {
            a: [{ k: 'sway', a: 4, p: 2.6, o: [17, 6] }],
            g: [
              { d: 'M17 8C18 -10 20 -24 22 -34', stroke: P.ink, sw: 3.4 },
              { d: 'M17 8C18 -10 20 -24 22 -34', stroke: '#6FA83A', sw: 1.8 },
              { d: 'M-4 -30C2 -50 40 -52 48 -32C40 -36 34 -34 30 -30C26 -35 18 -36 13 -31C8 -35 0 -34 -4 -30Z', fill: lin(0, -50, 0, -30, [0, P.pad.light], [1, P.pad.base]), stroke: P.ink, sw: 1.8 },
              { d: 'M22 -34L22 -49M22 -36Q14 -42 4 -40M22 -36Q32 -42 42 -38', stroke: P.pad.vein, sw: 1, op: 0.8 },
              { d: 'M2 -38Q10 -48 22 -48', stroke: '#FFFFFF', sw: 1.4, op: 0.5 },
            ],
          },
        ]
      : [];
  const shape: [number, number] = kind === 'sleepy' ? [1.14, 0.9] : kind === 'umbrella' ? [0.92, 1.06] : [1, 1];
  return {
    tf: [{ t: [x, y] }, { s: [s * shape[0], s * shape[1]] }],
    a: [{ k: 'pulse', a: 0.025, p: 1.6 + rnd(i) * 0.8, o: [0, 12], ph: rnd(i + 2) }],
    g: [
      { e: [0, 13, 21, 3.5], fill: '#000000', op: 0.25 },
      {
        d: SIL,
        fill: lin(0, -24, 0, 14, [0, F.light], [0.5, F.base], [1, F.shade]),
        stroke: P.ink,
        sw: 2.2,
        clip: SIL,
        g: [
          { e: [0, 7, 12, 8], fill: F.belly },
          { e: [16, 2, 6, 16], fill: F.shade, op: 0.7 },
          { e: [0, 18, 26, 6], fill: F.deep, op: 0.6 },
          { c: [15, -4, 2.4], fill: F.spot },
          { c: [-16, 3, 2], fill: F.spot },
          { c: [5, -10, 1.4], fill: F.spot },
          { e: [-12, -21, 4.2, 2], fill: '#FFFFFF', op: 0.75 },
          { e: [8, -21.5, 2.6, 1.3], fill: '#FFFFFF', op: 0.55 },
          { e: [-4, -9, 5, 1.8], fill: '#FFFFFF', op: 0.3 },
          { d: 'M17 -10C20 -4 21 2 19 9', stroke: '#9FE6FF', sw: 1.8, op: 0.7 },
          { d: 'M-18 -6C-19 -12 -17 -18 -13 -22', stroke: P.glow, sw: 1.6, op: 0.6 },
          { d: 'M-19 7C-14 2 -10 7 -11.5 12M19 7C14 2 10 7 11.5 12', stroke: F.deep, sw: 1.4 },
        ],
      },
      ...eyes,
      { e: [-13.5, -6, 3.8, 2.2], fill: P.blush, op: 0.75 },
      { e: [13.5, -6, 3.8, 2.2], fill: P.blush, op: 0.75 },
      ...mouth,
      // Front feet with toes.
      { d: 'M-12 13C-14 10 -10 8 -7 10C-6 8 -2 9 -3 12C-2 14 -6 15 -12 13Z', fill: F.light, stroke: P.ink, sw: 1.3 },
      { d: 'M12 13C14 10 10 8 7 10C6 8 2 9 3 12C2 14 6 15 12 13Z', fill: F.light, stroke: P.ink, sw: 1.3 },
      ...hat,
      ...umbrella,
      ...(kind === 'sleepy'
        ? [{ a: [{ k: 'pulse', a: 0.35, p: 3, o: [4, -2] }], g: [{ c: [6, -1, 4.2], fill: '#CFF2FF66', stroke: '#FFFFFF', sw: 0.8 } as Node, { c: [4.8, -2.4, 1], fill: '#FFFFFF' } as Node] } as Node]
        : []),
    ],
  };
}

function vine(pts: string, leaves: [number, number, number, number][], P: PondLook, i: number, sway: [number, number]): Node {
  return {
    a: [{ k: 'sway', a: 2.5, p: 3.8 + rnd(i), o: sway, ph: rnd(i + 1) }],
    g: [
      { d: pts, stroke: P.ink, sw: 5.4 },
      { d: pts, stroke: P.pad.base, sw: 3.4 },
      { d: pts, stroke: P.pad.light, sw: 1, op: 0.6, tf: [{ t: [-0.8, 0] }] },
      ...leaves.flatMap(([lx, ly, len, deg], k) => {
        const d = leaf(lx, ly, len, len * 0.42, deg);
        return [
          { d, fill: lin(lx, ly, lx + len, ly, [0, P.pad.deep], [1, k % 2 ? P.pad.light : P.pad.base]), stroke: P.ink, sw: 1.3, clip: d, g: [{ d: leaf(lx, ly, len * 0.9, len * 0.12, deg), fill: '#FFFFFF', op: 0.25 }] } as Node,
          { d: leaf(lx, ly, len * 0.85, 0.01, deg), stroke: P.pad.vein, sw: 0.9 } as Node,
        ];
      }),
    ],
  };
}

function dragonfly(x: number, y: number, P: PondLook): Node {
  const wing = (rx: number, ry: number, deg: number, ph: number): Node => ({
    a: [{ k: 'flap', a: 0.7, p: 0.18, o: [0, 0], ph }],
    g: [
      { e: [rx * 0.9, 0, rx, ry], tf: [{ r: deg, o: [0, 0] }], fill: '#E6FBFF88', stroke: '#BDEFFF', sw: 0.7 },
      { d: 'M1 0L' + rx * 1.7 + ' 0M' + rx * 0.5 + ' 0L' + rx + ' ' + -ry * 0.7 + 'M' + rx + ' 0L' + rx * 1.4 + ' ' + ry * 0.6, tf: [{ r: deg, o: [0, 0] }], stroke: '#FFFFFF', sw: 0.4, op: 0.8 },
    ],
  });
  return {
    tf: [{ t: [x, y] }, { s: [1.4, 1.4] }, { r: 20 }],
    a: [{ k: 'bob', a: 3, p: 2.2 }, { k: 'hover', a: 4, p: 3.4 }],
    g: [
      wing(9, 2.6, -150, 0),
      wing(8, 2.4, -195, 0.2),
      wing(9, 2.6, -30, 0),
      wing(8, 2.4, 15, 0.2),
      { d: 'M0 0L0 18', stroke: P.ink, sw: 3.6 },
      { d: 'M0 0L0 18', stroke: '#2FC3D9', sw: 2.2 },
      { d: 'M0 5h0M0 9h0M0 13h0', stroke: '#1C6F86', sw: 2.4 },
      { c: [0, -2, 3], fill: '#2FC3D9', stroke: P.ink, sw: 1.1 },
      { c: [-1.2, -3, 1.1], fill: '#FFFFFF' },
    ],
  };
}

function lilyPond(P: PondLook): Illo {
  const firefly = (fx: number, fy: number, i: number): Node => ({
    a: [{ k: 'drift', dx: (rnd(i) - 0.5) * 16, dy: -14 - rnd(i + 1) * 10, p: 3.5 + rnd(i + 2) * 2, ph: rnd(i + 3) }],
    g: [{ c: [fx, fy, 2], fill: P.glow, glow: 5 }, { c: [fx, fy, 1], fill: '#FFFFFF' }],
  });
  const reed = (rx: number, top: number, lean: number, i: number): Node => ({
    a: [{ k: 'sway', a: 3, p: 3.4 + rnd(i), o: [rx, 70], ph: rnd(i + 1) }],
    g: [
      { d: 'M' + rx + ' 72Q' + (rx + lean * 0.4) + ' ' + (top + 30) + ' ' + (rx + lean) + ' ' + top, stroke: P.ink, sw: 3.4 },
      { d: 'M' + rx + ' 72Q' + (rx + lean * 0.4) + ' ' + (top + 30) + ' ' + (rx + lean) + ' ' + top, stroke: '#6FA83A', sw: 1.8 },
      { r: [rx + lean * 0.86 - 3.2, top + 4, 6.4, 18, 3.2], fill: lin(0, top + 4, 0, top + 22, [0, '#A0643A'], [1, '#5E3418']), stroke: P.ink, sw: 1.4 },
      { d: 'M' + (rx + lean * 0.86 - 1.2) + ' ' + (top + 7) + 'v10', stroke: '#E0A070', sw: 1.1, op: 0.7 },
      { d: leaf(rx, 70, 34, 4, -96 + lean * 0.6), fill: P.pad.base, stroke: P.ink, sw: 1.2 },
    ],
  });
  const vflower = (fx: number, fy: number, i: number): Node => ({
    a: [{ k: 'pulse', a: 0.12, p: 2.4, o: [fx, fy], ph: rnd(i) }],
    g: [{ d: blossom(fx, fy, 4.2, rnd(i) * 70), fill: P.lotus[1], stroke: P.ink, sw: 0.9 }, { c: [fx, fy, 1.2], fill: '#FFD84A' }],
  });
  return card([
    reed(286, 22, 6, 1),
    reed(298, 34, 10, 2),
    reed(30, 30, -8, 3),
    vine('M28 66C12 86 30 106 18 128C8 148 26 166 16 196', [[24, 80, 17, 200], [26, 94, 12, -30], [22, 106, 16, -20], [14, 126, 18, 190], [12, 140, 11, 160], [20, 152, 15, -10], [18, 176, 16, 185], [16, 192, 11, 150]], P, 1, [28, 66]),
    { d: 'M14 128c-8 -1 -11 -9 -5 -12c4 -2 6 3 3 5', stroke: P.pad.base, sw: 1.6 },
    vine('M294 66C306 84 290 100 302 120C310 134 300 146 304 158', [[300, 80, 15, -25], [298, 92, 11, 200], [296, 104, 16, 195], [304, 124, 14, -15], [302, 140, 11, 190]], P, 2, [294, 66]),
    lotus(304, 166, 0.75, P, 7, true),
    vflower(10, 106, 1),
    vflower(26, 160, 2),
    vflower(309, 96, 3),
    lilyPad(66, 71, 56, 15, P, 1),
    lilyPad(254, 69, 54, 15, P, 2),
    lilyPad(160, 64, 64, 17, P, 3),
    lotus(112, 70, 1.3, P, 4),
    lotus(208, 68, 1.05, P, 5),
    lotus(24, 62, 0.7, P, 6, true),
    frog(64, 61, 1.25, 'sleepy', P, 1),
    frog(252, 57, 1.3, 'umbrella', P, 2),
    frog(160, 49, 1.7, 'star', P, 3),
    dragonfly(292, 18, P),
    firefly(40, 30, 1),
    firefly(110, 36, 2),
    firefly(214, 30, 3),
    firefly(140, 10, 4),
    firefly(298, 120, 5),
    firefly(18, 150, 6),
    tw(96, 14, 4, '#FFF6C2', 11),
    tw(226, 8, 3.5, '#FFF6C2', 12),
  ]);
}

const POND: PondLook = {
  frog: { light: '#CFF79A', base: '#8FDB5C', shade: '#5AB33F', deep: '#2F7A2C', belly: '#F7FFE0', spot: '#5FB84A' },
  pad: { light: '#9BE882', base: '#4FB45E', deep: '#2A7C44', under: '#1D5A33', vein: '#2E8A4A' },
  lotus: ['#FFF2F8', '#FF9CC4', '#E0528E'],
  ink: '#1A3318',
  blush: '#FF9DB0',
  glow: '#F4FF9A',
};

const ORANGE: CatLook = {
  light: '#FFC98A',
  base: '#FFA04A',
  shade: '#E67A2E',
  deep: '#B9521E',
  stripe: '#DB6420',
  cream: '#FFF3E2',
  ink: '#4A2210',
  blush: '#FF8C9E',
  rim: '#FFF6C8',
  yarn: ['#FF9AC0', '#D9467A'],
  spark: '#FFF1B0',
};

export const HD_CARDS: Record<string, Illo> = {
  loaf_cat: loafCat(ORANGE),
  lily_pond: lilyPond(POND),
};
