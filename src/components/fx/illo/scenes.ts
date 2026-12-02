// Illustrated scenes for nameplates and profile covers. View box 320 x 120, drawn to cover the slot.
// Covers keep the bottom (ground, skyline); nameplates keep the band named by `plate`.
import { emitter, Illo, leaf, lin, Node, rad, rnd, sparkle, wave } from './kit';

const W = 320;
const H = 120;

const stars = (n: number, maxY: number, seed: number, col = '#FFFFFF'): Node[] =>
  Array.from({ length: n }, (_, i): Node => {
    const x = rnd(i * 3.1 + seed) * W;
    const y = rnd(i * 7.7 + seed) * maxY;
    const big = rnd(i + seed * 9) > 0.85;
    return big
      ? { d: sparkle(x, y, 2.6), fill: col, glow: 1.5, a: [{ k: 'twinkle', p: 1.6 + rnd(i) * 2, ph: rnd(i + 2), min: 0.2 }] }
      : { c: [x, y, 0.5 + rnd(i + 1) * 0.6], fill: col, a: [{ k: 'twinkle', p: 1.4 + rnd(i + 5) * 2.4, ph: rnd(i + 3), min: 0.15 }] };
  });

/** Buildings as one path of rects along the bottom, plus their window positions. */
function skyline(seed: number, minH: number, maxH: number, minW: number, maxW: number) {
  let d = '';
  const wins: [number, number][] = [];
  for (let x = -6, i = 0; x < W + 6; i++) {
    const w = minW + rnd(i * 2.3 + seed) * (maxW - minW);
    const h = minH + rnd(i * 5.1 + seed) * (maxH - minH);
    const top = H - h;
    d += `M${x.toFixed(1)} ${H}V${top.toFixed(1)}H${(x + w).toFixed(1)}V${H}Z`;
    if (rnd(i + seed * 3) > 0.6) d += `M${(x + w / 2).toFixed(1)} ${top.toFixed(1)}v-${(4 + rnd(i) * 8).toFixed(1)}h0.8v${(4 + rnd(i) * 8).toFixed(1)}Z`;
    for (let wy = top + 4; wy < H - 4; wy += 5) for (let wx = x + 2.5; wx < x + w - 3; wx += 4.5) if (rnd(wx * 1.7 + wy * 3.1 + seed) > 0.55) wins.push([wx, wy]);
    x += w + 1 + rnd(i + seed) * 2;
  }
  return { d, wins };
}

function pines(seed: number, n: number, baseY: number, minH: number, maxH: number) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = (i / n) * (W + 20) - 10 + rnd(i + seed) * 12;
    const h = minH + rnd(i * 3.3 + seed) * (maxH - minH);
    const w = h * 0.42;
    const top = baseY - h;
    // Three stacked tiers and a trunk.
    for (let t = 0; t < 3; t++) {
      const ty = top + (h * t) / 4;
      const tw = w * (0.55 + t * 0.25);
      d += `M${(x).toFixed(1)} ${ty.toFixed(1)}L${(x + tw / 2).toFixed(1)} ${(ty + h * 0.42).toFixed(1)}L${(x - tw / 2).toFixed(1)} ${(ty + h * 0.42).toFixed(1)}Z`;
    }
    d += `M${(x - 1).toFixed(1)} ${(baseY - h * 0.12).toFixed(1)}h2V${H}h-2Z`;
  }
  return d + `M-10 ${baseY}H${W + 10}V${H}H-10Z`;
}

function ridge(seed: number, baseY: number, amp: number, step: number) {
  let d = `M-10 ${H}L-10 ${baseY}`;
  for (let x = -10, i = 0; x <= W + 20; x += step, i++) d += `L${x.toFixed(1)} ${(baseY - rnd(i * 4.4 + seed) * amp).toFixed(1)}`;
  return d + `L${W + 20} ${H}Z`;
}

// ---------------------------------------------------------------- Neon City
const far = skyline(3, 30, 66, 14, 26);
const near = skyline(8, 18, 48, 16, 30);
const city: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#0A0520'], [0.55, '#2B0F4E'], [1, '#FF4F9A']),
  nodes: [
    ...stars(26, 60, 1),
    { c: [262, 30, 15], fill: rad(256, 24, 18, [0, '#FFFFFF'], [1, '#FFC9EC']), glow: 12 },
    { c: [258, 27, 3], fill: '#E9B6DA', op: 0.5 },
    { c: [267, 35, 2], fill: '#E9B6DA', op: 0.5 },
    {
      a: [{ k: 'drift', dx: 400, dy: 0, p: 26, ph: 0.3 }],
      g: [
        { tf: [{ t: [-50, 34] }], g: [
          { e: [0, 0, 16, 5], fill: lin(0, -5, 0, 5, [0, '#6B5BA8'], [1, '#2A1F55']) },
          { r: [-5, 4, 10, 3, 1], fill: '#1A1240' },
          { c: [14, 0, 1.4], fill: '#FF4F9A', glow: 3, a: [{ k: 'blink', p: 0.9, duty: 0.5 }] },
          { r: [-12, -1.5, 18, 2.4, 1], fill: '$1', op: 0.85, glow: 2 },
        ] },
      ],
    },
    { d: far.d, fill: lin(0, 50, 0, H, [0, '#3F1D74'], [1, '#2A1250']) },
    { r: [0, 70, W, 50], fill: lin(0, 70, 0, H, [0, '#FF4F9A00'], [1, '#FF4F9A40']) },
    { d: near.d, fill: '#12082A' },
    ...Array.from({ length: 6 }, (_, g): Node => ({
      a: [{ k: 'twinkle', p: 3 + g * 0.7, ph: g / 6, min: 0.35 }],
      g: near.wins.filter((_, i) => i % 6 === g).map(([x, y], i): Node => ({ r: [x, y, 2, 2.6], fill: rnd(i + g * 31) > 0.5 ? '#FFD36B' : '#5CF2FF' })),
    })),
    { r: [96, 84, 30, 7, 2], stroke: '$1', sw: 1.2, glow: 3, a: [{ k: 'blink', p: 3.4, duty: 0.85 }] },
    { d: 'M100 87.5H122', stroke: '$1', sw: 1, glow: 2, a: [{ k: 'blink', p: 3.4, duty: 0.85 }] },
  ],
};

// ---------------------------------------------------------------- Outrun sunset
const synth: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, 82, [0, '#12002B'], [0.6, '#5B0A6E'], [1, '#FF6EC7']),
  nodes: [
    ...stars(22, 50, 4),
    { c: [160, 68, 34], fill: lin(0, 34, 0, 100, [0, '#FFE66D'], [0.5, '#FF8A3D'], [1, '#FF2E88']), glow: 14 },
    ...[
      [58, 1.4],
      [64, 2],
      [70, 2.6],
      [76, 3.2],
    ].map(([y, h]): Node => ({ r: [120, y, 80, h], fill: '#7A1478' })),
    { d: ridge(2, 82, 22, 18), fill: '#2A0845' },
    { d: ridge(2, 82, 22, 18).replace(/L\d+ 120Z$/, ''), stroke: '$1', sw: 0.8, glow: 2, fill: undefined, op: 0.7 },
    { r: [0, 82, W, 38], fill: lin(0, 82, 0, H, [0, '#2A0045'], [1, '#05000D']) },
    ...Array.from({ length: 15 }, (_, i): Node => {
      const k = i - 7;
      return { d: `M${160 + k * 9} 82L${160 + k * 70} ${H}`, stroke: '#FF3DF2', sw: 0.7, op: 0.75 };
    }),
    ...Array.from({ length: 6 }, (_, i): Node => ({ a: [{ k: 'drift', dx: 0, dy: 38, p: 3.6, ph: i / 6 }], g: [{ d: `M0 82H${W}`, stroke: '#FF3DF2', sw: 0.8, glow: 1.5 }] })),
    { d: `M0 82H${W}`, stroke: '#FFB3F5', sw: 1.2, glow: 3 },
  ],
};

// ---------------------------------------------------------------- Firefly forest
const forest: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#04101C'], [0.6, '#0D2B3A'], [1, '#1D4D4F']),
  nodes: [
    ...stars(20, 50, 7, '#E6FFF7'),
    { c: [64, 28, 12], fill: rad(60, 24, 14, [0, '#FFFFFF'], [1, '#D9F7FF']), glow: 10 },
    { d: ridge(11, 74, 18, 26), fill: '#143643' },
    { d: pines(5, 22, 92, 26, 44), fill: '#11313A' },
    { e: [160, 92, 220, 8], fill: '#FFFFFF', op: 0.05 },
    { d: pines(9, 16, 108, 34, 58), fill: '#0A1F24' },
    { d: pines(13, 9, 124, 50, 80), fill: '#040D10' },
    ...emitter({
      n: 18,
      box: [0, 36, W, 80],
      dx: 26,
      dy: -12,
      p: 7,
      seed: 3,
      scatter: true,
      sprite: () => [{ c: [0, 0, 1.3], fill: '$1', glow: 3 }],
      extra: (i) => [{ k: 'twinkle', p: 1.2 + rnd(i) * 1.6, ph: rnd(i + 9), min: 0.1 }, { k: 'bob', a: 3, p: 2.5, ph: rnd(i + 4) }],
    }),
  ],
};

// ---------------------------------------------------------------- Golden hour ocean
const ocean: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, 74, [0, '#2B1055'], [0.55, '#D7577C'], [1, '#FFB36B']),
  nodes: [
    { c: [222, 66, 21], fill: rad(222, 66, 22, [0, '#FFF6C9'], [0.6, '#FFD36B'], [1, '#FF9A3D']), glow: 16 },
    ...[
      [70, 30, 34, 4.5, 30],
      [150, 18, 26, 3.5, 40],
      [270, 26, 30, 4, 34],
    ].map(([x, y, rx, ry, p], i): Node => ({ a: [{ k: 'hover', a: 10, p, ph: i * 0.3 }], g: [{ e: [x, y, rx, ry], fill: '#FFC2D9', op: 0.45 }, { e: [x + 10, y - 3, rx * 0.6, ry], fill: '#FFE0EC', op: 0.4 }] })),
    { r: [0, 72, W, 48], fill: lin(0, 72, 0, H, [0, '#4A3A8F'], [1, '#100A2E']) },
    ...Array.from({ length: 9 }, (_, i): Node => ({ r: [222 - (18 - i * 1.6), 76 + i * 4.4, (18 - i * 1.6) * 2, 1.4], fill: '#FFD98A', a: [{ k: 'twinkle', p: 1.4, ph: i / 9, min: 0.2 }] })),
    { a: [{ k: 'hover', a: 8, p: 6 }], g: [{ d: wave(-30, W + 30, 84, 2, 40, H), fill: '#3D2E85', op: 0.7 }] },
    { a: [{ k: 'hover', a: 10, p: 5, ph: 0.5 }], g: [{ d: wave(-30, W + 30, 96, 2.5, 52, H, 13), fill: '#2A1F66', op: 0.85 }] },
    { a: [{ k: 'hover', a: 12, p: 7, ph: 0.2 }], g: [{ d: wave(-30, W + 30, 108, 3, 64, H, 30), fill: '#170F40' }] },
    {
      a: [{ k: 'bob', a: 1.2, p: 3 }, { k: 'sway', a: 3, p: 3, o: [92, 82] }],
      g: [
        { d: 'M80 80H104L100 85H84Z', fill: '#1A0F33' },
        { d: 'M92 79V58L104 78Z', fill: '#2A1A4A' },
        { d: 'M91 79V62L82 78Z', fill: '#3A2560' },
      ],
    },
    ...emitter({
      n: 4,
      box: [-20, 20, 10, 30],
      dx: 360,
      dy: 0,
      p: 22,
      seed: 6,
      sprite: () => [{ d: 'M-5 0Q-2.5 -3 0 0Q2.5 -3 5 0', stroke: '#2B1033', sw: 1.1 }],
      extra: (i) => [{ k: 'bob', a: 2, p: 1.2, ph: rnd(i) }],
    }),
  ],
};

// ---------------------------------------------------------------- Starship
const rocket = (s: number): Node[] => [{ tf: [{ s: [s, s] }], g: [
  { d: 'M0 -10C4.5 -6 4.5 2 3 6H-3C-4.5 2 -4.5 -6 0 -10Z', fill: lin(-4, 0, 4, 0, [0, '#FFFFFF'], [1, '#AEB9D0']), stroke: '#3A4260', sw: 0.5 },
  { c: [0, -3, 1.7], fill: '$1', stroke: '#3A4260', sw: 0.4 },
  { d: 'M-3 2L-6.5 7.5L-3 6.5ZM3 2L6.5 7.5L3 6.5Z', fill: '$2' },
  { a: [{ k: 'pulse', a: 0.25, p: 0.18, o: [0, 6] }], g: [{ d: 'M-2.2 6.5L0 14L2.2 6.5Z', fill: lin(0, 6, 0, 14, [0, '#FFF3B0'], [1, '#FF6A00']), glow: 2 }] },
] }];
const space: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'mid',
  bg: '#03020C',
  nodes: [
    { e: [90, 50, 120, 50], fill: rad(90, 50, 120, [0, '#7C3AED55'], [1, '#7C3AED00']) },
    { e: [250, 70, 110, 60], fill: rad(250, 70, 110, [0, '#EC489944'], [1, '#EC489900']) },
    { e: [180, 30, 80, 30], fill: rad(180, 30, 80, [0, '#22D3EE30'], [1, '#22D3EE00']) },
    ...stars(46, H, 2),
    { c: [70, 40, 9], fill: rad(67, 37, 11, [0, '#9EE7FF'], [1, '#1E3A8A']) },
    { c: [290, 150, 72], fill: rad(270, 110, 90, [0, '$1'], [0.6, '#4C1D95'], [1, '#0B0420']) },
    { e: [290, 150, 110, 22], tf: [{ r: -12, o: [290, 150] }], stroke: lin(180, 0, 400, 0, [0, '#FFFFFF00'], [0.3, '#FDE68A'], [1, '#FFFFFF00']), sw: 2.2, op: 0.8 },
    ...[0, 0.5].map((ph): Node => ({
      a: [{ k: 'drift', dx: -220, dy: 90, p: 5.5, ph }],
      g: [{ tf: [{ t: [300 - ph * 120, -10 + ph * 20] }], g: [{ d: 'M0 0L26 -10', stroke: lin(0, 0, 26, -10, [0, '#FFFFFF'], [1, '#FFFFFF00']), sw: 1.4, glow: 2 }, { c: [0, 0, 1.3], fill: '#FFFFFF', glow: 3 }] }],
    })),
    {
      a: [{ k: 'drift', dx: 380, dy: -40, p: 16, ph: 0.25 }],
      g: [{ tf: [{ t: [-30, 92] }, { r: 70 }], a: [{ k: 'bob', a: 1.5, p: 0.8 }], g: rocket(1.4) }],
    },
  ],
};

// ---------------------------------------------------------------- Hanami at dusk
const canopy = (cx: number, cy: number, r: number, seed: number): Node[] =>
  Array.from({ length: 9 }, (_, i): Node => {
    const a = rnd(i + seed) * Math.PI * 2;
    const d = rnd(i * 3 + seed) * r * 0.7;
    return { c: [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, r * (0.35 + rnd(i * 5 + seed) * 0.3)], fill: rad(cx - r * 0.3, cy - r * 0.4, r * 1.4, [0, '#FFE1EE'], [0.6, '#FF9FC6'], [1, '#D9578E']) };
  });
const hanami: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#2A1B3D'], [0.55, '#6B3A6E'], [1, '#F49AC1']),
  nodes: [
    ...stars(14, 40, 9, '#FFE1EE'),
    { c: [160, 46, 13], fill: rad(157, 43, 15, [0, '#FFFFFF'], [1, '#FFD1E3']), glow: 10 },
    { d: ridge(4, 96, 10, 40), fill: '#4A2856' },
    { d: 'M-10 120C40 96 100 100 160 108S280 96 330 104V120Z', fill: '#2E1838' },
    { d: 'M28 120C30 100 34 84 30 66M30 84C24 78 18 74 12 72M292 120C290 100 286 84 290 66M290 84C296 78 302 74 308 72', stroke: '#2A1420', sw: 3.5 },
    ...canopy(28, 58, 34, 1),
    ...canopy(292, 58, 34, 5),
    ...[70, 120, 200, 250].map((x, i): Node => ({
      a: [{ k: 'sway', a: 5, p: 3 + i * 0.4, o: [x, 0] }],
      g: [
        { d: `M${x} 0V${14 + i * 4}`, stroke: '#2A1420', sw: 0.6 },
        { r: [x - 4, 14 + i * 4, 8, 10, 3.5], fill: lin(0, 14, 0, 28, [0, '#FFB347'], [1, '#FF5E3A']), glow: 5 },
        { r: [x - 4.5, 13 + i * 4, 9, 1.6, 0.5], fill: '#3A1A10' },
      ],
    })),
    ...emitter({
      n: 14,
      box: [0, -6, W, 4],
      dx: 30,
      dy: 130,
      p: 9,
      seed: 12,
      scale: [0.8, 1.3],
      sprite: (i) => [{ d: leaf(-3, 0, 6, 2.4, rnd(i) * 180), fill: rad(0, 0, 6, [0, '#FFF4F8'], [1, '#FF8FB8']) }],
      extra: (i) => [{ k: 'hover', a: 8, p: 3, ph: rnd(i + 4) }, { k: 'spin', p: 2.5 + rnd(i) * 2, o: [0, 0], dir: i % 2 ? 1 : -1 }],
    }),
  ],
};

// ---------------------------------------------------------------- Terminal
const TOK = ['#3BF07A', '#7AD7FF', '#F2C94C', '#C792EA', '#FF7AA2', '#E6EDF3'];
function codeLines(seed: number) {
  const out: Node[] = [];
  for (let j = 0; j < 12; j++) {
    const y = 8 + j * 9.4;
    let x = 14 + Math.floor(rnd(j + seed) * 3) * 8;
    const n = 2 + Math.floor(rnd(j * 5 + seed) * 4);
    for (let k = 0; k < n && x < W - 20; k++) {
      const w = 8 + rnd(j * 7 + k * 3 + seed) * 34;
      out.push({ r: [x, y, w, 3.6, 1.2], fill: TOK[Math.floor(rnd(j * 11 + k + seed) * TOK.length)], op: 0.85 });
      x += w + 4;
    }
  }
  return out;
}
const typed = (y: number, segs: number[]): Node[] => {
  let x = 22;
  const n = segs.length + 1;
  return segs.map((w, k): Node => {
    const s = (k + 1) / n;
    const node: Node = { r: [x, y, w, 3.6, 1.2], fill: TOK[k % TOK.length], a: [{ k: 'blink', p: 5, duty: 1 - s * 0.85, ph: 1 - s * 0.85 }] };
    x += w + 4;
    return node;
  });
};
const terminal: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'mid',
  bg: lin(0, 0, W, H, [0, '#061012'], [1, '#03070A']),
  nodes: [
    { g: codeLines(4), op: 0.55 },
    { r: [0, 0, W, H], fill: rad(160, 60, 200, [0, '#3BF07A14'], [1, '#00000000']) },
    { d: 'M10 96L15 99.5L10 103', stroke: '#3BF07A', sw: 1.6, glow: 2 },
    ...typed(97.6, [18, 30, 12, 26, 40]),
    { r: [22, 104, 6, 2, 0.5], fill: '#3BF07A', glow: 2, a: [{ k: 'blink', p: 1, duty: 0.55 }] },
    ...Array.from({ length: 30 }, (_, i): Node => ({ r: [0, i * 4, W, 1.2], fill: '#000000', op: 0.18 })),
    { r: [0, 0, W, H], fill: rad(160, 60, 190, [0.6, '#00000000'], [1, '#000000AA']) },
  ],
};

// ---------------------------------------------------------------- Alpine dawn
const mountain = (seed: number, baseY: number, peak: number, step: number) => {
  let d = `M-10 ${H}L-10 ${baseY}`;
  const caps: string[] = [];
  for (let x = -10, i = 0; x <= W + 30; x += step, i++) {
    const up = rnd(i * 2.9 + seed) * peak;
    const px = x + step / 2;
    const py = baseY - up;
    d += `L${px.toFixed(1)} ${py.toFixed(1)}L${(x + step).toFixed(1)} ${(baseY - rnd(i * 6.1 + seed) * peak * 0.3).toFixed(1)}`;
    if (up > peak * 0.55) caps.push(`M${px.toFixed(1)} ${py.toFixed(1)}l${(step * 0.12).toFixed(1)} ${(up * 0.22).toFixed(1)}l-${(step * 0.06).toFixed(1)} -2l-${(step * 0.06).toFixed(1)} 3l-${(step * 0.06).toFixed(1)} -2.5l-${(step * 0.06).toFixed(1)} 2.5Z`);
  }
  return { d: d + `L${W + 30} ${H}Z`, caps: caps.join('') };
};
const m1 = mountain(2, 92, 60, 64);
const m2 = mountain(7, 104, 44, 48);
const m3 = mountain(13, 118, 28, 36);
const alpine: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#1B2350'], [0.55, '#6A4C93'], [1, '#FF9E7A']),
  nodes: [
    ...stars(12, 30, 3),
    { c: [208, 74, 20], fill: rad(208, 74, 22, [0, '#FFF6D5'], [1, '#FFB27A']), glow: 18 },
    { d: m1.d, fill: lin(0, 30, 0, H, [0, '#6C6AB0'], [1, '#3F3D7A']) },
    { d: m1.caps, fill: '#FFFFFF', op: 0.85 },
    ...[
      [60, 46, 26],
      [250, 38, 34],
    ].map(([x, y, p], i): Node => ({ a: [{ k: 'hover', a: 14, p, ph: i * 0.5 }], g: [{ e: [x, y, 28, 4], fill: '#FFE3D6', op: 0.4 }] })),
    { d: m2.d, fill: lin(0, 60, 0, H, [0, '#3B3A6E'], [1, '#26244F']) },
    { d: m2.caps, fill: '#FFFFFF', op: 0.7 },
    { d: m3.d, fill: '#16152F' },
    ...emitter({
      n: 5,
      box: [-20, 24, 10, 30],
      dx: 360,
      dy: -10,
      p: 20,
      seed: 2,
      sprite: () => [{ d: 'M-4 0Q-2 -2.5 0 0Q2 -2.5 4 0', stroke: '#1B1A3A', sw: 1 }],
      extra: (i) => [{ k: 'bob', a: 1.5, p: 1, ph: rnd(i) }],
    }),
  ],
};

// ---------------------------------------------------------------- Deep blue
const fish = (c: string): Node[] => [
  { d: 'M-8 0C-4 -5 4 -5 8 0C4 5 -4 5 -8 0Z', fill: lin(-8, 0, 8, 0, [0, c], [1, '#FFFFFF']) },
  { a: [{ k: 'sway', a: 20, p: 0.5, o: [-8, 0] }], g: [{ d: 'M-8 0L-13 -4L-12 0L-13 4Z', fill: c }] },
  { c: [4.5, -1, 0.9], fill: '#0A1A2A' },
];
const deep: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#0A7FB8'], [0.5, '#064070'], [1, '#021428']),
  nodes: [
    ...[40, 110, 190, 260].map((x, i): Node => ({
      a: [{ k: 'sway', a: 4, p: 6 + i, o: [x, -10], ph: i * 0.25 }],
      g: [{ d: `M${x - 6} -10L${x + 6} -10L${x + 40} ${H}L${x - 10} ${H}Z`, fill: lin(0, 0, 0, H, [0, '#FFFFFF38'], [1, '#FFFFFF00']) }],
    })),
    {
      a: [{ k: 'bob', a: 4, p: 4 }],
      g: [
        { d: 'M230 40C230 28 250 28 250 40Z', fill: rad(240, 34, 12, [0, '#FFD6F5'], [1, '#E879F9']), glow: 6, op: 0.9 },
        ...[232, 236, 240, 244, 248].map((x, i): Node => ({ a: [{ k: 'sway', a: 8, p: 1.6, o: [x, 40], ph: i * 0.2 }], g: [{ d: `M${x} 40Q${x - 2} 48 ${x} 56`, stroke: '#F5B4FF', sw: 0.8, op: 0.8 }] })),
      ],
    },
    ...[0, 1, 2, 3, 4].map((i): Node => {
      const left = i % 2 === 0;
      return {
        a: [{ k: 'drift', dx: left ? 380 : -380, dy: 0, p: 14 + i * 3, ph: rnd(i + 3) }],
        g: [{ tf: [{ t: [left ? -30 : W + 30, 40 + i * 12] }, { s: [left ? 1 : -1, 1] }], a: [{ k: 'bob', a: 2, p: 2, ph: rnd(i) }], g: fish(['#FFB020', '$1', '#FF6B9A', '#7CF2C9', '$2'][i]) }],
      };
    }),
    { d: 'M-10 120C30 108 70 112 110 110S200 104 240 110S300 106 330 108V120Z', fill: '#0B2235' },
    ...[20, 46, 150, 176, 284, 300].map((x, i): Node => ({
      a: [{ k: 'sway', a: 7, p: 3 + rnd(i) * 2, o: [x, H], ph: rnd(i + 1) }],
      g: [{ d: `M${x} ${H}C${x - 6} ${H - 12} ${x + 6} ${H - 20} ${x} ${H - 30 - rnd(i) * 14}`, stroke: i % 2 ? '#1F9D6B' : '#2FCB84', sw: 2.6 }],
    })),
    ...emitter({
      n: 14,
      box: [0, H, W, 2],
      dx: 0,
      dy: -128,
      p: 6,
      seed: 4,
      scale: [0.6, 1.4],
      sprite: () => [{ c: [0, 0, 2], stroke: '#FFFFFFAA', sw: 0.6 }, { c: [-0.6, -0.7, 0.5], fill: '#FFFFFF' }],
      extra: (i) => [{ k: 'hover', a: 2, p: 1.4, ph: rnd(i) }],
    }),
  ],
};

// ---------------------------------------------------------------- Magma
const magma: Illo = {
  vb: [W, H],
  fit: 'slice',
  anchor: 'bottom',
  bg: lin(0, 0, 0, H, [0, '#120404'], [0.6, '#3A0A06'], [1, '#7A1A0A']),
  nodes: [
    ...[60, 200, 280].map((x, i): Node => ({ a: [{ k: 'drift', dx: 20, dy: -60, p: 9, ph: i / 3 }], g: [{ e: [x, 50, 30, 10], fill: '#55332E', op: 0.35 }] })),
    { d: 'M-10 120L60 60L80 64L96 56L170 120Z', fill: '#1E0806' },
    { d: 'M150 120L210 50L222 54L232 48L300 120Z', fill: '#190605' },
    { a: [{ k: 'twinkle', p: 2.4, min: 0.55 }], g: [{ c: [80, 58, 10], fill: '#FF6A00', glow: 12, op: 0.7 }, { c: [222, 48, 10], fill: '#FF6A00', glow: 12, op: 0.7 }] },
    { d: 'M80 62C78 78 86 90 80 120M222 52C220 70 230 84 224 120M224 84C234 94 244 100 250 120', stroke: '#FF7A1A', sw: 2.2, glow: 4, a: [{ k: 'twinkle', p: 1.8, min: 0.6 }] },
    { d: 'M80 62C78 78 86 90 80 120M222 52C220 70 230 84 224 120M224 84C234 94 244 100 250 120', stroke: '#FFE08A', sw: 0.7 },
    { r: [0, 100, W, 20], fill: lin(0, 100, 0, H, [0, '#FF450000'], [1, '#FF4500AA']) },
    ...emitter({
      n: 20,
      box: [0, H, W, 2],
      dx: 10,
      dy: -110,
      p: 4,
      seed: 6,
      sprite: (i) => [{ c: [0, 0, 0.7 + rnd(i) * 0.9], fill: i % 3 ? '#FFB020' : '#FF4D2E', glow: 2 }],
      extra: (i) => [{ k: 'hover', a: 4, p: 1.5, ph: rnd(i + 2) }],
    }),
  ],
};

export const SCENES: Record<string, Illo> = { city, synth, forest, ocean, space, hanami, terminal, alpine, deep, magma };
/** Which band of the scene a short nameplate shows. */
export const PLATE_ANCHOR: Record<string, 'top' | 'mid' | 'bottom'> = {
  city: 'bottom',
  synth: 'mid',
  forest: 'bottom',
  ocean: 'bottom',
  space: 'mid',
  hanami: 'mid',
  terminal: 'bottom',
  alpine: 'mid',
  deep: 'bottom',
  magma: 'bottom',
};
