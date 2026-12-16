// Skia renderer for cosmetic shaders. Default export so the web build can lazy-load it after CanvasKit is ready
// (FxView.web.tsx); native imports it directly (FxView.tsx). Never touch Skia at module scope here.
import { BlurMask, Canvas, Fill, Group, Shader, Skia, Text as SkText, useFont } from '@shopify/react-native-skia';
import type { SkRuntimeEffect } from '@shopify/react-native-skia';
import React, { useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';
import { IlloSkia } from './illo/IlloSkia';
import { usePausableClock } from './pause';
import type { Illo } from './illo/kit';
import { FxKind, shaderSource } from './shaders';

const compiled = new Map<string, SkRuntimeEffect | null>();
function effectFor(kind: FxKind, fx: string): SkRuntimeEffect | null {
  const key = `${kind}:${fx}`;
  if (compiled.has(key)) return compiled.get(key) ?? null;
  const src = shaderSource(kind, fx);
  let eff: SkRuntimeEffect | null = null;
  if (src) {
    try {
      eff = Skia.RuntimeEffect.Make(src);
    } catch {
      eff = null;
    }
    if (!eff && __DEV__) console.warn(`[fx] shader failed to compile: ${key}`);
  }
  compiled.set(key, eff);
  return eff;
}

export function rgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || !/^#?[0-9a-f]{6}$/i.test(hex)) return fallback;
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

export interface FxImplProps {
  kind: FxKind;
  fx: string;
  colors?: string[];
  /** Canvas size. For text this is the MAX width; the canvas shrinks to the measured name. */
  width: number;
  height: number;
  /** Animate (false = one still frame). */
  live?: boolean;
  /** Decorations: avatar edge as a fraction of the canvas half-size, and the rounded-square corner ratio (0 = round). */
  r0?: number;
  sq?: number;
  /** Text fills: the string, font size and an optional glow. */
  text?: string;
  fontSize?: number;
  glow?: boolean;
  /** Draw the text in Geist Mono (mono name styles such as Terminal). */
  mono?: boolean;
  /** Illustrated cosmetic (vector scene) instead of a shader. */
  illo?: Illo | null;
}

type Base = { res: number[]; c1: number[]; c2: number[]; c3: number[]; r0: number; sq: number };
function useBase(p: FxImplProps, w: number, h: number): Base {
  const cs = (p.colors ?? []).join(',');
  return useMemo(() => {
    const list = cs.split(',');
    return {
      res: [w, h],
      c1: rgb(list[0], [0.55, 0.36, 0.96]),
      c2: rgb(list[1], [0.13, 0.83, 0.93]),
      c3: rgb(list[2], [0.06, 0.06, 0.12]),
      r0: p.r0 ?? 0.6,
      sq: p.sq ?? 0,
    };
  }, [cs, w, h, p.r0, p.sq]);
}

/** A still frame looks best mid-animation, not at t = 0. */
const STILL_T = 7.3;

function LiveShader({ effect, base }: { effect: SkRuntimeEffect; base: Base }) {
  const clock = usePausableClock();
  const uniforms = useDerivedValue(() => ({ ...base, t: clock.value / 1000 }));
  return <Shader source={effect} uniforms={uniforms} />;
}
function StillShader({ effect, base }: { effect: SkRuntimeEffect; base: Base }) {
  const uniforms = useMemo(() => ({ ...base, t: STILL_T }), [base]);
  return <Shader source={effect} uniforms={uniforms} />;
}
function Paint({ effect, base, live }: { effect: SkRuntimeEffect; base: Base; live?: boolean }) {
  return live ? <LiveShader effect={effect} base={base} /> : <StillShader effect={effect} base={base} />;
}

function FillCanvas({ effect, p }: { effect: SkRuntimeEffect; p: FxImplProps }) {
  const base = useBase(p, p.width, p.height);
  return (
    <Canvas style={{ width: p.width, height: p.height }} pointerEvents="none">
      <Fill>
        <Paint effect={effect} base={base} live={p.live} />
      </Fill>
    </Canvas>
  );
}

const FONT = require('@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf');
const MONO_FONT = require('@expo-google-fonts/geist-mono/400Regular/GeistMono_400Regular.ttf');

function TextCanvas({ effect, p }: { effect: SkRuntimeEffect; p: FxImplProps }) {
  const size = p.fontSize ?? 16;
  const font = useFont(p.mono ? MONO_FONT : FONT, size);
  const text = p.text ?? '';
  const padX = p.glow ? size * 0.4 : 1;
  const measured = font ? Math.ceil(font.measureText(text).width) + padX * 2 : 0;
  const w = Math.max(1, Math.min(measured, p.width));
  const base = useBase(p, w, p.height);
  if (!font || !text) return null;
  const y = (p.height + size * 0.7) / 2;
  return (
    <Canvas style={{ width: w, height: p.height }} pointerEvents="none">
      <Group>
        {p.glow ? (
          <SkText x={padX} y={y} text={text} font={font} opacity={0.8}>
            <Paint effect={effect} base={base} live={p.live} />
            <BlurMask blur={size * 0.3} style="normal" />
          </SkText>
        ) : null}
        <SkText x={padX} y={y} text={text} font={font}>
          <Paint effect={effect} base={base} live={p.live} />
        </SkText>
      </Group>
    </Canvas>
  );
}

/** One canvas drawing one cosmetic shader. */
export default function FxImpl(p: FxImplProps) {
  if (p.illo) return <IlloSkia illo={p.illo} width={p.width} height={p.height} colors={p.colors} live={p.live} />;
  return <ShaderImpl {...p} />;
}

function ShaderImpl(p: FxImplProps) {
  const effect = useMemo(() => effectFor(p.kind, p.fx), [p.kind, p.fx]);
  if (!effect || p.width <= 0 || p.height <= 0) return null;
  return p.kind === 'text' ? <TextCanvas effect={effect} p={p} /> : <FillCanvas effect={effect} p={p} />;
}
