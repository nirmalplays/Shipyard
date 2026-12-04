// Still frame of an illustration with react-native-svg (lists, feeds, Customize tiles). No GPU canvas.
import React, { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { animAt, Fill, fitBox, Illo, Node, Op, staticOps, tint } from './kit';

/** Time of the still frame: mid-animation looks better than t = 0. */
export const STILL_T = 7.3;

function opsToSvg(ops: Op[]) {
  return ops
    .map((o) =>
      'r' in o
        ? `rotate(${o.r} ${o.o[0]} ${o.o[1]})`
        : 's' in o
          ? `translate(${o.o[0]} ${o.o[1]}) scale(${o.s[0] || 0.0001} ${o.s[1]}) translate(${-o.o[0]} ${-o.o[1]})`
          : `translate(${o.t[0]} ${o.t[1]})`,
    )
    .join(' ');
}

type Ctx = { colors: string[]; id: string; defs: React.ReactNode[]; n: number };

function paint(f: Fill | undefined, ctx: Ctx): string | undefined {
  if (!f) return undefined;
  if (typeof f === 'string') return tint(f, ctx.colors);
  const gid = `${ctx.id}g${ctx.n++}`;
  const stops = f.s.map(([o, col], i) => {
    const m = /^(#[0-9a-fA-F]{6})([0-9a-fA-F]{2})$/.exec(tint(col, ctx.colors));
    return <Stop key={i} offset={o} stopColor={m ? m[1] : tint(col, ctx.colors)} stopOpacity={m ? parseInt(m[2], 16) / 255 : 1} />;
  });
  ctx.defs.push(
    'lin' in f ? (
      <LinearGradient key={gid} id={gid} gradientUnits="userSpaceOnUse" x1={f.lin[0]} y1={f.lin[1]} x2={f.lin[2]} y2={f.lin[3]}>
        {stops}
      </LinearGradient>
    ) : (
      <RadialGradient key={gid} id={gid} gradientUnits="userSpaceOnUse" cx={f.rad[0]} cy={f.rad[1]} r={f.rad[2]} fx={f.rad[0]} fy={f.rad[1]}>
        {stops}
      </RadialGradient>
    ),
  );
  return `url(#${gid})`;
}

/** 8-digit hex (#RRGGBBAA) → colour + opacity for react-native-svg. */
function solid(col: string | undefined): { c?: string; o: number } {
  if (!col) return { o: 1 };
  const m = /^(#[0-9a-fA-F]{6})([0-9a-fA-F]{2})$/.exec(col);
  return m ? { c: m[1], o: parseInt(m[2], 16) / 255 } : { c: col, o: 1 };
}

function shape(n: Node, key: string, props: Record<string, unknown>) {
  if (n.d) return <Path key={key} d={n.d} {...props} />;
  if (n.c) return <Circle key={key} cx={n.c[0]} cy={n.c[1]} r={n.c[2]} {...props} />;
  if (n.r) return <Rect key={key} x={n.r[0]} y={n.r[1]} width={n.r[2]} height={n.r[3]} rx={n.r[4] ?? 0} {...props} />;
  if (n.e) return <Ellipse key={key} cx={n.e[0]} cy={n.e[1]} rx={n.e[2]} ry={n.e[3]} {...props} />;
  return null;
}

function draw(n: Node, key: string, ctx: Ctx): React.ReactNode {
  const anim = animAt(n.a, STILL_T);
  const ops = [...staticOps(n.tf), ...anim.ops];
  const opacity = (n.op ?? 1) * anim.op;
  if (opacity <= 0.01) return null;
  const kids: React.ReactNode[] = [];
  if (n.d || n.c || n.r || n.e) {
    const fill = paint(n.fill, ctx);
    const stroke = paint(n.stroke, ctx);
    const fs = typeof n.fill === 'string' ? solid(fill) : { c: fill, o: 1 };
    const ss = typeof n.stroke === 'string' ? solid(stroke) : { c: stroke, o: 1 };
    const base = {
      fill: fs.c ?? 'none',
      fillOpacity: fs.o,
      stroke: ss.c,
      strokeOpacity: ss.o,
      strokeWidth: n.sw ?? 1,
      strokeLinecap: n.cap ?? 'round',
      strokeLinejoin: 'round',
    };
    if (n.glow) {
      // A faint, wider halo stands in for the live blur.
      const halo = ss.c ?? fs.c;
      kids.push(shape(n, `${key}h`, { fill: n.stroke ? 'none' : halo, stroke: halo, strokeWidth: (n.sw ?? 0) + n.glow * 1.2, strokeOpacity: 0.18, fillOpacity: 0.25, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }
    kids.push(shape(n, `${key}s`, base));
  }
  if (n.clip && n.g?.length) {
    const cid = `${ctx.id}c${ctx.n++}`;
    ctx.defs.push(
      <ClipPath key={cid} id={cid}>
        <Path d={n.clip} />
      </ClipPath>,
    );
    kids.push(
      <G key={`${key}c`} clipPath={`url(#${cid})`}>
        {n.g.map((c, i) => draw(c, `${key}.${i}`, ctx))}
      </G>,
    );
  } else n.g?.forEach((c, i) => kids.push(draw(c, `${key}.${i}`, ctx)));
  if (!ops.length && opacity === 1) return <G key={key}>{kids}</G>;
  return (
    <G key={key} transform={ops.length ? opsToSvg(ops) : undefined} opacity={opacity}>
      {kids}
    </G>
  );
}

const NO_COLORS: string[] = [];
const sameColors = (a?: string[], b?: string[]) => a === b || ((a ?? NO_COLORS).length === (b ?? NO_COLORS).length && (a ?? NO_COLORS).every((x, i) => x === (b ?? NO_COLORS)[i]));
/** Static vector frame of an illustration. Memoized: lists of tiles re-render only the tile that changed. */
export const IlloSvg = React.memo(IlloSvgImpl, (p, n) => p.illo === n.illo && p.width === n.width && p.height === n.height && sameColors(p.colors, n.colors));
function IlloSvgImpl({ illo, width, height, colors = NO_COLORS }: { illo: Illo; width: number; height: number; colors?: string[] }) {
  const id = `il${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (width <= 0 || height <= 0) return null;
  const ctx: Ctx = { colors, id, defs: [], n: 0 };
  const { k, dx, dy } = fitBox(illo.vb, width, height, illo.fit, illo.anchor);
  const bg = illo.bg ? paint(illo.bg, ctx) : undefined;
  const body = illo.nodes.map((n, i) => draw(n, `n${i}`, ctx));
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>{ctx.defs}</Defs>
      <G transform={`translate(${dx} ${dy}) scale(${k})`}>
        {bg ? <Rect x={-dx / k} y={-dy / k} width={width / k} height={height / k} fill={bg} /> : null}
        {body}
      </G>
    </Svg>
  );
}
