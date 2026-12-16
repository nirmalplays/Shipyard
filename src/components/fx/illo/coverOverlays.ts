// Animated layers for painted profile covers (assets/covers). Each overlay is drawn in the picture's own coordinates
// (view box = the image's aspect, 360 wide) and sits exactly on top of it, so the motion belongs to the scene: the moon
// breathes where the moon is, lanterns flicker where they hang, water glints where it shines, and leaves, petals,
// snow, fireflies and mist move through it. A cover's art is { img, illo, focus }: img the picture (fx/namecardImages),
// illo one of these keys, focus [x, y] the point (percent) kept in view when the cover is cropped.
import { emitter, Illo, leaf, Node, rad, rnd, sparkle, star } from './kit';

const W = 360;
const WIDE = 120; // 2172 x 724 pictures (3:1)
const HD = 202.6; // 1672 x 941 pictures (16:9)

type P = [number, number];
const at = (h: number, [x, y]: P): P => [x * W, y * h];

/** The moon (or sun) breathing: a soft halo that swells and fades, with a slower outer bloom. */
function moon(h: number, p: P, rFrac: number, col = '#E9E6FF'): Node[] {
  const [x, y] = at(h, p);
  const r = rFrac * W;
  return [
    { c: [x, y, r * 2.6], fill: rad(x, y, r * 2.6, [0, `${col}00`], [0.38, `${col}38`], [1, `${col}00`]), a: [{ k: 'twinkle', p: 9, min: 0.35 }, { k: 'pulse', a: 0.05, p: 9, o: [x, y] }] },
    { c: [x, y, r * 1.45], fill: rad(x, y, r * 1.45, [0.55, `${col}00`], [0.75, `${col}55`], [1, `${col}00`]), a: [{ k: 'twinkle', p: 5.5, min: 0.45, ph: 0.3 }] },
  ];
}

/** A lantern's light: warm glow that flickers like a flame (two uneven rhythms multiplied). */
function lanterns(h: number, ps: P[], col = '#FFC46B', size = 1, seed = 1): Node[] {
  return ps.map(([px, py], i): Node => {
    const [x, y] = at(h, [px, py]);
    const r = (7 + rnd(i + seed) * 3) * size;
    return {
      c: [x, y, r],
      fill: rad(x, y, r, [0, `${col}B0`], [0.35, `${col}55`], [1, `${col}00`]),
      a: [
        { k: 'twinkle', p: 0.7 + rnd(i + seed + 1) * 0.5, min: 0.72, ph: rnd(i + seed + 2) },
        { k: 'twinkle', p: 2.4 + rnd(i + seed + 3) * 1.6, min: 0.6, ph: rnd(i + seed + 4) },
      ],
    };
  });
}

/** Light catching on water: short bright dashes that blink and slide a little. */
function glints(h: number, box: [number, number, number, number], n: number, seed: number, col = '#FFFFFF'): Node[] {
  const [bx, by, bw, bh] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const x = (bx + rnd(i * 3 + seed) * bw) * W;
    const y = (by + rnd(i * 5 + seed + 1) * bh) * h;
    const len = 3 + rnd(i + seed + 2) * 6;
    return {
      r: [x - len / 2, y, len, 0.7, 0.35],
      fill: col,
      op: 0.75,
      a: [{ k: 'twinkle', p: 1.6 + rnd(i + seed + 3) * 2.2, ph: rnd(i + seed + 4), min: 0 }, { k: 'hover', a: 2.5, p: 4 + rnd(i + seed + 5) * 3, ph: rnd(i + seed + 6) }],
    };
  });
}

/** Low mist rolling slowly across the ground. */
function mist(h: number, y: number, n: number, seed: number, col = '#C9C3E8', op = 0.32): Node[] {
  return Array.from({ length: n }, (_, i): Node => {
    const cx = ((i + 0.5) / n) * W + (rnd(i + seed) - 0.5) * 40;
    const cy = y * h + (rnd(i + seed + 1) - 0.5) * 10;
    const rx = 70 + rnd(i + seed + 2) * 50;
    const ry = 9 + rnd(i + seed + 3) * 6;
    return {
      e: [cx, cy, rx, ry],
      fill: rad(cx, cy, rx, [0, `${col}FF`], [0.6, `${col}66`], [1, `${col}00`]),
      op,
      a: [{ k: 'hover', a: 22 + rnd(i + seed + 4) * 14, p: 16 + rnd(i + seed + 5) * 8, ph: rnd(i + seed + 6) }, { k: 'twinkle', p: 11 + rnd(i + seed + 7) * 5, min: 0.55, ph: rnd(i + seed + 8) }],
    };
  });
}

/** Falling maple leaves: tumble (spin) while they drift down and across. */
function maple(h: number, n: number, seed: number, cols = ['#E8213F', '#FF4D5E', '#C4122E']): Node[] {
  return emitter({
    n,
    box: [20, -10, W + 60, 10],
    dx: -90,
    dy: h + 30,
    p: 10,
    seed,
    scale: [0.8, 1.5],
    sprite: (i) => [{ d: star(0, 0, 3.4, 1.5, 5), fill: cols[i % cols.length], op: 0.95 }, { d: 'M0 0l0 3', stroke: '#7A0F1F', sw: 0.4 }],
    extra: (i) => [{ k: 'spin', p: 2.6 + rnd(i + seed) * 2.4, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 6, p: 3 + rnd(i + seed + 1) * 2, ph: rnd(i + seed + 2) }],
  });
}

/** Petals (sakura, wisteria...): flutter (flip) and sway while they fall. */
function petals(h: number, n: number, seed: number, cols: string[], speed = 9): Node[] {
  return emitter({
    n,
    box: [10, -8, W + 50, 8],
    dx: -70,
    dy: h + 20,
    p: speed,
    seed,
    scale: [0.8, 1.4],
    sprite: (i) => [{ d: leaf(-2.4, 0, 4.8, 1.5, 0), fill: cols[i % cols.length], op: 0.92 }],
    extra: (i) => [{ k: 'flip', p: 1.6 + rnd(i + seed) * 1.4, o: [0, 0] }, { k: 'spin', p: 4 + rnd(i + seed + 1) * 3, o: [0, 0], dir: i % 2 ? 1 : -1 }, { k: 'hover', a: 7, p: 2.6 + rnd(i + seed + 2) * 2, ph: rnd(i + seed + 3) }],
  });
}

/** Snowfall: near flakes larger and quicker, far flakes small and slow. */
function snow(h: number, n: number, seed: number): Node[] {
  return [
    ...emitter({ n: Math.round(n * 0.6), box: [0, -6, W + 20, 6], dx: -14, dy: h + 12, p: 11, seed, scale: [0.6, 1], sprite: () => [{ c: [0, 0, 0.75], fill: '#FFFFFF', op: 0.75 }], extra: (i) => [{ k: 'hover', a: 4, p: 3 + rnd(i + seed) * 2, ph: rnd(i + seed + 1) }] }),
    ...emitter({ n: Math.round(n * 0.4), box: [0, -6, W + 30, 6], dx: -24, dy: h + 16, p: 6.5, seed: seed + 9, scale: [1, 1.6], sprite: () => [{ c: [0, 0, 1.05], fill: rad(0, 0, 1.05, [0, '#FFFFFF'], [0.6, '#FFFFFFDD'], [1, '#FFFFFF00']) }], extra: (i) => [{ k: 'hover', a: 6, p: 2.4 + rnd(i + seed + 2) * 2, ph: rnd(i + seed + 3) }] }),
  ];
}

/** Fireflies wandering in loops and pulsing on and off. */
function fireflies(h: number, box: [number, number, number, number], n: number, seed: number, col = '#F4FF9A'): Node[] {
  const [bx, by, bw, bh] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const x = (bx + rnd(i * 3 + seed) * bw) * W;
    const y = (by + rnd(i * 7 + seed + 1) * bh) * h;
    return {
      c: [x, y, 2.6],
      fill: rad(x, y, 2.6, [0, '#FFFFFF'], [0.25, `${col}EE`], [1, `${col}00`]),
      a: [
        { k: 'twinkle', p: 2 + rnd(i + seed + 2) * 2.2, ph: rnd(i + seed + 3), min: 0 },
        { k: 'hover', a: 6 + rnd(i + seed + 4) * 6, p: 5 + rnd(i + seed + 5) * 4, ph: rnd(i + seed + 6) },
        { k: 'bob', a: 4 + rnd(i + seed + 7) * 4, p: 3.6 + rnd(i + seed + 8) * 3, ph: rnd(i + seed + 9) },
      ],
    };
  });
}

/** Warm dust motes rising slowly through lamplight. */
function motes(h: number, n: number, seed: number, col = '#FFE2A0'): Node[] {
  return emitter({ n, box: [0, h - 6, W, 6], dx: 18, dy: -h - 10, p: 14, seed, scale: [0.6, 1.2], sprite: () => [{ c: [0, 0, 0.9], fill: rad(0, 0, 0.9, [0, col], [1, `${col}00`]) }], extra: (i) => [{ k: 'hover', a: 5, p: 3 + rnd(i + seed) * 3, ph: rnd(i + seed + 1) }, { k: 'twinkle', p: 2 + rnd(i + seed + 2) * 2, min: 0.2 }] });
}

/** Loose pages drifting through the air, turning over as they go. */
function pages(h: number, n: number, seed: number): Node[] {
  return emitter({
    n,
    box: [-20, h * 0.15, 20, h * 0.6],
    dx: W + 50,
    dy: -h * 0.25,
    p: 18,
    seed,
    scale: [0.8, 1.3],
    sprite: () => [
      { r: [-3.2, -2.2, 6.4, 4.4, 0.3], fill: '#F6EEDC', op: 0.95 },
      { d: 'M-1.4 -0.6h2.8M-1.4 0.6h2', stroke: '#B43A55', sw: 0.35, op: 0.8 },
    ],
    extra: (i) => [{ k: 'flip', p: 3 + rnd(i + seed) * 2, o: [0, 0] }, { k: 'sway', a: 25, p: 4 + rnd(i + seed + 1) * 2, o: [0, 0], ph: rnd(i + seed + 2) }, { k: 'bob', a: 5, p: 3.2 + rnd(i + seed + 3), ph: rnd(i + seed + 4) }],
  });
}

/** Birds crossing the sky, wings beating. */
function birds(h: number, n: number, seed: number, ys: [number, number], col = '#26304A'): Node[] {
  return emitter({
    n,
    box: [-20, ys[0] * h, 10, (ys[1] - ys[0]) * h],
    dx: W + 60,
    dy: -8,
    p: 22,
    seed,
    scale: [0.8, 1.2],
    sprite: () => [
      { d: 'M0 0Q-2.4 -2.2 -5 -1.2', stroke: col, sw: 0.7, cap: 'round', a: [{ k: 'sway', a: 28, p: 0.55, o: [0, 0] }] },
      { d: 'M0 0Q2.4 -2.2 5 -1.2', stroke: col, sw: 0.7, cap: 'round', a: [{ k: 'sway', a: 28, p: 0.55, o: [0, 0], ph: 0.5 }] },
    ],
    extra: (i) => [{ k: 'bob', a: 2.5, p: 2.4 + rnd(i + seed), ph: rnd(i + seed + 1) }],
  });
}

/** Aircraft warning lights on towers and rooftops: a sharp red blink with a soft glow. */
function beacons(h: number, ps: P[], seed: number): Node[] {
  return ps.map(([px, py], i): Node => {
    const [x, y] = at(h, [px, py]);
    return { c: [x, y, 4], fill: rad(x, y, 4, [0, '#FFE1E1'], [0.25, '#FF3B3BDD'], [1, '#FF3B3B00']), a: [{ k: 'blink', p: 1.6 + rnd(i + seed) * 0.6, duty: 0.32, ph: rnd(i + seed + 1) }] };
  });
}

/** City windows quietly switching on and off. */
function windows(h: number, box: [number, number, number, number], n: number, seed: number): Node[] {
  const [bx, by, bw, bh] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const x = (bx + rnd(i * 3 + seed) * bw) * W;
    const y = (by + rnd(i * 5 + seed + 1) * bh) * h;
    return { r: [x, y, 1.3, 1, 0.2], fill: '#FFE7AE', a: [{ k: 'twinkle', p: 4 + rnd(i + seed + 2) * 6, ph: rnd(i + seed + 3), min: 0 }] };
  });
}

/** Sun catching glass: four-point glints flashing on and off across the buildings. */
function shines(h: number, box: [number, number, number, number], n: number, seed: number): Node[] {
  const [bx, by, bw, bh] = box;
  return Array.from({ length: n }, (_, i): Node => {
    const x = (bx + rnd(i * 3 + seed) * bw) * W;
    const y = (by + rnd(i * 5 + seed + 1) * bh) * h;
    const r = 1.8 + rnd(i + seed + 2) * 1.8;
    return { d: sparkle(x, y, r), fill: '#FFFFFF', a: [{ k: 'twinkle', p: 2.6 + rnd(i + seed + 3) * 3, ph: rnd(i + seed + 4), min: 0 }, { k: 'spin', p: 6, o: [x, y] }] };
  });
}

/** Sea spray: white sparks bursting where waves hit the rocks. */
function spray(h: number, ps: P[], seed: number): Node[] {
  return ps.flatMap(([px, py], j) =>
    Array.from({ length: 4 }, (_, i): Node => {
      const [x, y] = at(h, [px + (rnd(i + j * 7 + seed) - 0.5) * 0.04, py]);
      return { d: sparkle(x, y, 1.6 + rnd(i + j + seed + 1) * 1.2), fill: '#FFFFFF', a: [{ k: 'burst', p: 2.2 + rnd(i + j + seed + 2) * 1.6, o: [x, y], ph: rnd(i + j * 3 + seed + 3) }, { k: 'bob', a: -3, p: 2.2 + rnd(i + j + seed + 2) * 1.6 }] };
    }),
  );
}

const scene = (h: number, nodes: Node[]): Illo => ({ vb: [W, h], fit: 'meet', nodes });

const PINK = ['#FFC1D6', '#FFD7E5', '#FF9FC0'];
const LILAC = ['#E3C6FF', '#D2A8FF', '#F2E2FF'];

export const COVER_OVERLAYS: Record<string, Illo> = {
  // Moonlit Heroines covers
  cv_fox_shrine: scene(WIDE, [
    ...moon(WIDE, [0.673, 0.13], 0.055),
    ...mist(WIDE, 0.76, 5, 1),
    ...lanterns(WIDE, [[0.967, 0.51], [0.645, 0.49], [0.615, 0.69], [0.663, 0.71], [0.46, 0.59]], '#FFB86B', 1, 2),
    ...glints(WIDE, [0.5, 0.86, 0.45, 0.1], 10, 3, '#FFD6E6'),
    ...maple(WIDE, 13, 4),
  ]),
  cv_bamboo_path: scene(WIDE, [
    ...moon(WIDE, [0.686, 0.163], 0.032),
    ...mist(WIDE, 0.86, 4, 5, '#B9C8E8', 0.22),
    ...lanterns(WIDE, [[0.543, 0.656], [0.634, 0.656], [0.765, 0.587], [0.96, 0.53]], '#FFC870', 1, 6),
    ...fireflies(WIDE, [0.05, 0.25, 0.9, 0.6], 16, 7),
    ...petals(WIDE, 5, 8, ['#F2EEFF', '#DCD6F7'], 12),
  ]),
  cv_moon_tide: scene(WIDE, [
    ...moon(WIDE, [0.807, 0.14], 0.049, '#EEF0FF'),
    ...glints(WIDE, [0.74, 0.56, 0.16, 0.22], 16, 9, '#F4F6FF'),
    ...spray(WIDE, [[0.33, 0.62], [0.42, 0.6], [0.9, 0.74], [0.6, 0.86]], 10),
    ...lanterns(WIDE, [[0.097, 0.43]], '#FFC46B', 1.2, 11),
    ...petals(WIDE, 6, 12, PINK, 11),
  ]),
  cv_wisteria_bridge: scene(WIDE, [
    ...moon(WIDE, [0.734, 0.138], 0.042, '#F3E8FF'),
    ...lanterns(WIDE, [[0.307, 0.65], [0.421, 0.71], [0.539, 0.725], [0.846, 0.69], [0.958, 0.62]], '#E7CCFF', 1.1, 13),
    ...glints(WIDE, [0.35, 0.84, 0.6, 0.12], 12, 14, '#EBD9FF'),
    ...petals(WIDE, 16, 15, LILAC, 9),
  ]),
  cv_snow_shrine: scene(WIDE, [
    ...moon(WIDE, [0.493, 0.228], 0.1, '#F0F2FF'),
    ...lanterns(WIDE, [[0.163, 0.25], [0.686, 0.52], [0.94, 0.41], [0.84, 0.5]], '#FFC27A', 1.1, 16),
    ...snow(WIDE, 34, 17),
    ...petals(WIDE, 4, 18, ['#E8314F', '#FF5A73'], 10),
  ]),
  cv_moon_library: scene(WIDE, [
    ...moon(WIDE, [0.787, 0.155], 0.035, '#E4E2FF'),
    ...lanterns(WIDE, [[0.33, 0.04], [0.409, 0.35], [0.123, 0.69], [0.375, 0.8], [0.97, 0.64]], '#FFC46B', 1.2, 19),
    ...motes(WIDE, 12, 20),
    ...pages(WIDE, 4, 21),
  ]),
  cv_shrine_steps: scene(HD, [
    ...moon(HD, [0.685, 0.16], 0.065, '#EEF0FF'),
    ...lanterns(HD, [[0.07, 0.5], [0.45, 0.66], [0.875, 0.58], [0.79, 0.37]], '#FFD27A', 1.3, 22),
    ...petals(HD, 14, 23, PINK, 11),
  ]),
  // Singles
  cv_sakura_dusk: scene(WIDE, [
    ...moon(WIDE, [0.845, 0.55], 0.03, '#FFD9A8'),
    ...lanterns(WIDE, [[0.104, 0.39], [0.145, 0.79], [0.23, 0.84], [0.348, 0.83], [0.536, 0.81], [0.8, 0.815], [0.914, 0.8]], '#FFCF86', 1, 24),
    ...glints(WIDE, [0.3, 0.83, 0.65, 0.12], 12, 25, '#FFE3C4'),
    ...petals(WIDE, 16, 26, PINK, 9),
  ]),
  cv_painters_balcony: scene(WIDE, [
    ...moon(WIDE, [0.695, 0.456], 0.037, '#FFE2B0'),
    ...lanterns(WIDE, [[0.49, 0.77]], '#FFC46B', 1.1, 27),
    ...glints(WIDE, [0.6, 0.6, 0.12, 0.1], 8, 28, '#FFF1D6'),
    ...maple(WIDE, 12, 29, ['#E8213F', '#FF6A4D', '#D11F4A']),
  ]),
  cv_rooftop_noon: scene(HD, [
    ...shines(HD, [0.15, 0.32, 0.8, 0.3], 7, 30),
    ...beacons(HD, [[0.745, 0.25]], 31),
    ...birds(HD, 3, 32, [0.12, 0.3]),
  ]),
  cv_neon_heights: scene(HD, [
    ...windows(HD, [0.0, 0.2, 0.7, 0.55], 26, 33),
    ...beacons(HD, [[0.346, 0.1], [0.127, 0.225], [0.484, 0.1], [0.62, 0.16], [0.03, 0.43]], 34),
    ...lanterns(HD, [[0.942, 0.33]], '#FFF0C8', 1.4, 35),
  ]),
  cv_sakura_rooftop: scene(HD, [
    ...shines(HD, [0.3, 0.38, 0.7, 0.3], 6, 36),
    ...beacons(HD, [[0.822, 0.255]], 37),
    ...birds(HD, 2, 38, [0.1, 0.25]),
    ...petals(HD, 14, 39, PINK, 12),
  ]),
  cv_fisheye_city: scene(WIDE, [
    ...shines(WIDE, [0.2, 0.2, 0.6, 0.45], 7, 40),
    ...beacons(WIDE, [[0.27, 0.18]], 41),
    ...birds(WIDE, 3, 42, [0.1, 0.3]),
  ]),
};
