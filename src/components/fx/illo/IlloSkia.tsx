// Live, animated illustration drawn by Skia. Loaded with the rest of the GPU renderer (FxImpl), never at module scope.
import { BlurMask, Canvas, Circle, Group, LinearGradient, Oval, Path, RadialGradient, Rect, RoundedRect, Skia, vec } from '@shopify/react-native-skia';
import type { SkPath, Transforms3d } from '@shopify/react-native-skia';
import React, { useMemo } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { useDerivedValue } from 'react-native-reanimated';
import { usePausableClock } from '../pause';
import { animAt, Fill, fitBox, Illo, Node, Op, staticOps, tint } from './kit';
import { STILL_T } from './IlloSvg';

const paths = new Map<string, SkPath | null>();
function pathOf(d: string) {
  if (!paths.has(d)) paths.set(d, Skia.Path.MakeFromSVGString(d));
  return paths.get(d) ?? null;
}

/** #RRGGBB / #RRGGBBAA → rgba() so alpha is never misread. */
function css(col: string) {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})?$/.exec(col);
  if (!m) return col;
  const a = m[4] ? parseInt(m[4], 16) / 255 : 1;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a.toFixed(3)})`;
}

function toSkia(ops: Op[]): Transforms3d {
  'worklet';
  const out: Transforms3d = [];
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if ('t' in o) out.push({ translateX: o.t[0] }, { translateY: o.t[1] });
    else if ('r' in o) out.push({ translateX: o.o[0] }, { translateY: o.o[1] }, { rotate: (o.r * Math.PI) / 180 }, { translateX: -o.o[0] }, { translateY: -o.o[1] });
    else out.push({ translateX: o.o[0] }, { translateY: o.o[1] }, { scaleX: o.s[0] === 0 ? 0.0001 : o.s[0] }, { scaleY: o.s[1] }, { translateX: -o.o[0] }, { translateY: -o.o[1] });
  }
  return out;
}

function Shader({ f, colors }: { f: Fill; colors: string[] }) {
  if (typeof f === 'string') return null;
  const cols = f.s.map((s) => css(tint(s[1], colors)));
  const pos = f.s.map((s) => s[0]);
  return 'lin' in f ? (
    <LinearGradient start={vec(f.lin[0], f.lin[1])} end={vec(f.lin[2], f.lin[3])} colors={cols} positions={pos} />
  ) : (
    <RadialGradient c={vec(f.rad[0], f.rad[1])} r={f.rad[2]} colors={cols} positions={pos} />
  );
}

function Shape({ n, style, f, colors, blur, sw }: { n: Node; style: 'fill' | 'stroke'; f: Fill; colors: string[]; blur?: number; sw?: number }) {
  const color = typeof f === 'string' ? css(tint(f, colors)) : undefined;
  const paint = { style, color, strokeWidth: sw ?? n.sw ?? 1, strokeCap: n.cap ?? 'round', strokeJoin: 'round' as const };
  const kids = (
    <>
      <Shader f={f} colors={colors} />
      {blur ? <BlurMask blur={blur} style="normal" /> : null}
    </>
  );
  if (n.d) {
    const p = pathOf(n.d);
    return p ? (
      <Path path={p} {...paint}>
        {kids}
      </Path>
    ) : null;
  }
  if (n.c)
    return (
      <Circle cx={n.c[0]} cy={n.c[1]} r={n.c[2]} {...paint}>
        {kids}
      </Circle>
    );
  if (n.r)
    return n.r[4] ? (
      <RoundedRect x={n.r[0]} y={n.r[1]} width={n.r[2]} height={n.r[3]} r={n.r[4]} {...paint}>
        {kids}
      </RoundedRect>
    ) : (
      <Rect x={n.r[0]} y={n.r[1]} width={n.r[2]} height={n.r[3]} {...paint}>
        {kids}
      </Rect>
    );
  if (n.e)
    return (
      <Oval x={n.e[0] - n.e[2]} y={n.e[1] - n.e[3]} width={n.e[2] * 2} height={n.e[3] * 2} {...paint}>
        {kids}
      </Oval>
    );
  return null;
}

function Body({ n, colors, clock }: { n: Node; colors: string[]; clock: SharedValue<number> | null }) {
  const hasShape = !!(n.d || n.c || n.r || n.e);
  // 'none' means no paint (SVG semantics). Skia would parse it as an unknown colour and paint black.
  const fill = n.fill === 'none' ? undefined : n.fill;
  const stroke = n.stroke === 'none' ? undefined : n.stroke;
  return (
    <>
      {hasShape && n.glow ? (
        <Group opacity={0.85}>
          {fill ? <Shape n={n} style="fill" f={fill} colors={colors} blur={n.glow} /> : null}
          {stroke ? <Shape n={n} style="stroke" f={stroke} colors={colors} blur={n.glow} sw={(n.sw ?? 1) * 1.6} /> : null}
        </Group>
      ) : null}
      {hasShape && fill ? <Shape n={n} style="fill" f={fill} colors={colors} /> : null}
      {hasShape && stroke ? <Shape n={n} style="stroke" f={stroke} colors={colors} /> : null}
      {n.g?.length ? (
        n.clip && pathOf(n.clip) ? (
          <Group clip={pathOf(n.clip)!}>
            {n.g.map((c, i) => (
              <Item key={i} n={c} colors={colors} clock={clock} />
            ))}
          </Group>
        ) : (
          n.g.map((c, i) => <Item key={i} n={c} colors={colors} clock={clock} />)
        )
      ) : null}
    </>
  );
}

function Animated({ n, colors, clock }: { n: Node; colors: string[]; clock: SharedValue<number> }) {
  const fixed = useMemo(() => staticOps(n.tf), [n.tf]);
  const anims = n.a;
  const base = n.op ?? 1;
  // Most parts only move or only fade: skip the half of the per-frame work that can't change.
  const moves = useMemo(() => !!anims?.some((a) => a.k !== 'twinkle' && a.k !== 'blink'), [anims]);
  const fades = useMemo(() => !!anims?.some((a) => a.k === 'twinkle' || a.k === 'blink' || a.k === 'drift' || a.k === 'burst'), [anims]);
  const fixedSk = useMemo(() => toSkia(fixed), [fixed]);
  const transform = useDerivedValue(() => (moves ? toSkia([...fixed, ...animAt(anims, clock.value / 1000).ops]) : fixedSk));
  const opacity = useDerivedValue(() => (fades ? base * animAt(anims, clock.value / 1000).op : base));
  return (
    <Group transform={transform} opacity={opacity}>
      <Body n={n} colors={colors} clock={clock} />
    </Group>
  );
}

function Item({ n, colors, clock }: { n: Node; colors: string[]; clock: SharedValue<number> | null }) {
  if (n.a?.length && clock) return <Animated n={n} colors={colors} clock={clock} />;
  const still = animAt(n.a, STILL_T);
  const ops = [...staticOps(n.tf), ...still.ops];
  const op = (n.op ?? 1) * still.op;
  if (!ops.length && op === 1) return <Body n={n} colors={colors} clock={clock} />;
  return (
    <Group transform={ops.length ? toSkia(ops) : undefined} opacity={op}>
      <Body n={n} colors={colors} clock={clock} />
    </Group>
  );
}

function Scene({ illo, width, height, colors, clock }: { illo: Illo; width: number; height: number; colors: string[]; clock: SharedValue<number> | null }) {
  const { k, dx, dy } = fitBox(illo.vb, width, height, illo.fit, illo.anchor);
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      <Group transform={[{ translateX: dx }, { translateY: dy }, { scale: k }]}>
        {illo.bg ? (
          <Rect x={-dx / k} y={-dy / k} width={width / k} height={height / k} color={typeof illo.bg === 'string' ? css(tint(illo.bg, colors)) : undefined}>
            <Shader f={illo.bg} colors={colors} />
          </Rect>
        ) : null}
        {illo.nodes.map((n, i) => (
          <Item key={i} n={n} colors={colors} clock={clock} />
        ))}
      </Group>
    </Canvas>
  );
}

function LiveScene(p: { illo: Illo; width: number; height: number; colors: string[] }) {
  const clock = usePausableClock();
  return <Scene {...p} clock={clock} />;
}

export function IlloSkia({ illo, width, height, colors = [], live }: { illo: Illo; width: number; height: number; colors?: string[]; live?: boolean }) {
  if (width <= 0 || height <= 0) return null;
  return live ? <LiveScene illo={illo} width={width} height={height} colors={colors} /> : <Scene illo={illo} width={width} height={height} colors={colors} clock={null} />;
}
