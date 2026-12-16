// Animated overlays for image namecards (assets/namecards): transparent 360x64 layers of drifting petals, sparks,
// rain, twinkles and neon bokeh, drawn over the painted card. A card's art is { img, illo }: img is the picture,
// illo one of these keys. Particles mostly sit on the right two thirds so the name on the left stays readable.
import { Illo, Node, rad, rnd, sparkle } from './kit';

const PETAL = 'M0 0C1.6 -2 4.4 -1.6 4.2 0.8C3.6 2.8 1 2.6 0 0Z';
const xRight = (i: number, s: number) => 110 + rnd(i * 3 + s) * 250;

function petals(col: string, n: number, s: number): Node[] {
  return Array.from({ length: n }, (_, i): Node => ({
    a: [{ k: 'drift', dx: -70 - rnd(i + s) * 70, dy: 24 + rnd(i + s + 1) * 26, p: 6 + rnd(i + s + 2) * 5, ph: rnd(i + s + 3) }],
    g: [{ d: PETAL, fill: col, op: 0.9, tf: [{ t: [xRight(i, s) + 30, -6 + rnd(i + s + 4) * 40] }, { r: rnd(i + s + 5) * 180 }, { s: [1.1, 1.1] }] }],
  }));
}

function sparkles(col: string, n: number, s: number): Node[] {
  return Array.from({ length: n }, (_, i): Node => ({
    d: sparkle(xRight(i, s), 6 + rnd(i + s + 1) * 52, 1.4 + rnd(i + s + 2) * 2.2),
    fill: col,
    glow: 2,
    a: [{ k: 'twinkle', p: 1.6 + rnd(i + s + 3) * 2.4, ph: rnd(i + s + 4), min: 0 }],
  }));
}

function embers(col: string, n: number, s: number): Node[] {
  return Array.from({ length: n }, (_, i): Node => ({
    a: [{ k: 'drift', dx: -20 + rnd(i + s) * 30, dy: -40 - rnd(i + s + 1) * 30, p: 2.6 + rnd(i + s + 2) * 2.4, ph: rnd(i + s + 3) }],
    g: [{ c: [xRight(i, s), 58 + rnd(i + s + 4) * 10, 0.7 + rnd(i + s + 5) * 0.9], fill: col, glow: 2.5 }],
  }));
}

function rain(n: number, s: number): Node[] {
  return Array.from({ length: n }, (_, i): Node => ({
    a: [{ k: 'drift', dx: -10, dy: 74, p: 0.8 + rnd(i + s) * 0.5, ph: rnd(i + s + 1) }],
    g: [{ d: `M${20 + rnd(i + s + 2) * 340} -8l-1.6 7`, stroke: '#DDE8FF', sw: 0.6, op: 0.55 }],
  }));
}

function bokeh(cols: string[], n: number, s: number): Node[] {
  return Array.from({ length: n }, (_, i): Node => {
    const x = xRight(i, s), y = rnd(i + s + 1) * 64, r = 3 + rnd(i + s + 2) * 7, col = cols[i % cols.length];
    return {
      c: [x, y, r],
      fill: rad(x, y, r, [0, col], [0.6, col], [1, '#FFFFFF00']),
      op: 0.45,
      a: [{ k: 'twinkle', p: 3 + rnd(i + s + 3) * 3, ph: rnd(i + s + 4), min: 0.1 }, { k: 'hover', a: 2, p: 5 + rnd(i + s + 5) * 3, ph: rnd(i + s + 6) }],
    };
  });
}

const ov = (nodes: Node[]): Illo => ({ vb: [360, 64], fit: 'slice', nodes });

export const OVERLAYS: Record<string, Illo> = {
  ov_petals_pink: ov([...petals('#FFC2D6', 14, 1), ...sparkles('#FFFFFF', 5, 2)]),
  ov_petals_white: ov([...petals('#FFFFFF', 12, 3), ...sparkles('#E8EEFF', 5, 4)]),
  ov_petals_lilac: ov([...petals('#D9B8FF', 14, 5), ...sparkles('#FFFFFF', 6, 6)]),
  ov_sparkle_gold: ov([...sparkles('#FFE7A0', 12, 7), ...bokeh(['#FFD27A'], 4, 8)]),
  ov_sparkle_lilac: ov([...sparkles('#E6D4FF', 11, 9), ...bokeh(['#B88BFF', '#7FB2FF'], 5, 10)]),
  ov_embers_pink: ov([...embers('#FF8FB8', 14, 11), ...sparkles('#FFE3A3', 4, 12)]),
  ov_sparks: ov([...embers('#FFB347', 16, 13), ...sparkles('#FFE7A0', 4, 14)]),
  ov_rain: ov([...rain(26, 15), ...bokeh(['#FFC48A', '#9FB7FF'], 4, 16)]),
  ov_neon: ov([...bokeh(['#FF5FC8', '#4FE6FF', '#B57BFF'], 9, 17), ...sparkles('#9FF7EC', 5, 18)]),
  ov_dust_warm: ov([...embers('#FFF1B8', 10, 19), ...sparkles('#FFF6D0', 6, 20)]),
  // Moonlit Heroines bundle banner: red maple petals drifting through a moonlit shrine, lantern glows, starlight.
  ov_maple_night: ov([...petals('#E8394F', 16, 21), ...petals('#FF9AA8', 6, 22), ...bokeh(['#FFB860', '#FFD08A'], 4, 23), ...sparkles('#E6D4FF', 9, 24)]),
};
