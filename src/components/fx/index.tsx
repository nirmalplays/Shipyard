// Cosmetics engine entry points. `live` draws the real GPU shader (profile header, Customize preview); otherwise a cheap
// static stand-in is drawn (feeds, chat, lists), because a page can only hold a handful of live GPU canvases.
import React, { useId, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../../theme/motion';
import { mono } from '../../theme/tokens';
import { FxView } from './FxView';
import { CARD_EDGE, CARD_VB, DECO_SCALE, illoFor, IlloSlot, WRAP_BOTTOM_EDGE, WRAP_BOTTOM_VB, WRAP_SIDE_VB, wrapFor } from './illo';
import type { Illo } from './illo/kit';
import { IlloSvg } from './illo/IlloSvg';
import type { FxKind } from './shaders';

export type { FxKind } from './shaders';

const DEFAULTS = ['#8B5CF6', '#22D3EE', '#0B0B1A'];
export function fxColors(colors?: string[]) {
  return [colors?.[0] ?? DEFAULTS[0], colors?.[1] ?? colors?.[0] ?? DEFAULTS[1], colors?.[2] ?? DEFAULTS[2]];
}

function useGradId() {
  return `fxg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/** Static stand-in for a background shader: a three-stop diagonal gradient with a soft highlight. */
export function StaticBg({ colors, width, height }: { colors?: string[]; width: number; height: number }) {
  const [a, b, d] = fxColors(colors);
  const id = useGradId();
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={d} />
          <Stop offset="0.45" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
        <RadialGradient id={`${id}r`} cx="0.25" cy="0.1" r="0.8">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id}l)`} />
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id}r)`} />
    </Svg>
  );
}

/** Static stand-in for an avatar decoration: a two-colour gradient ring with a soft outer glow. */
export function StaticDeco({ colors, size, avatar, square }: { colors?: string[]; size: number; avatar: number; square?: boolean }) {
  const [a, b] = fxColors(colors);
  const id = useGradId();
  const sw = Math.max(2, avatar / 16);
  const r = avatar / 2 + sw / 2 + 1;
  const c = size / 2;
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
      </Defs>
      {square ? (
        <>
          <Rect x={c - r - sw} y={c - r - sw} width={(r + sw) * 2} height={(r + sw) * 2} rx={(r + sw) * 0.54} fill="none" stroke={a} strokeOpacity={0.25} strokeWidth={sw * 2} />
          <Rect x={c - r} y={c - r} width={r * 2} height={r * 2} rx={r * 0.54} fill="none" stroke={`url(#${id})`} strokeWidth={sw} />
        </>
      ) : (
        <>
          <Circle cx={c} cy={c} r={r + sw * 0.8} fill="none" stroke={a} strokeOpacity={0.25} strokeWidth={sw * 2} />
          <Circle cx={c} cy={c} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={sw} />
        </>
      )}
    </Svg>
  );
}

function useSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const w = Math.round(width);
    const h = Math.round(height);
    setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
  };
  return [size, onLayout] as const;
}

/**
 * Fills its parent (absolutely positioned) with a background or effect shader. Put it first inside a View with
 * overflow hidden; children drawn after it sit on top.
 */
export function FxLayer({ kind, fx, colors, live, style }: { kind: Extract<FxKind, 'bg' | 'effect'>; fx: string; colors?: string[]; live?: boolean; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [{ w, h }, onLayout] = useSize();
  const still = kind === 'bg' ? <StaticBg colors={colors} width={w} height={h} /> : null;
  return (
    <View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, style]} onLayout={onLayout} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {w > 0 && h > 0 ? live ? <FxView kind={kind} fx={fx} colors={fxColors(colors)} width={w} height={h} live={!reduced} fallback={still} /> : still : null}
    </View>
  );
}

/**
 * Avatar decoration drawn around an avatar of `avatar` px, centred in a box of `box` px (the avatar's footprint).
 * The canvas is larger than the box and overflows it, so flames and glows can spill out like Discord decorations.
 */
export function FxDeco({ fx, colors, avatar, box, square, live }: { fx: string; colors?: string[]; avatar: number; box: number; square?: boolean; live?: boolean }) {
  const reduced = useReducedMotion();
  const size = Math.round(box * 1.36);
  const off = (box - size) / 2;
  const still = <StaticDeco colors={colors} size={size} avatar={avatar} square={square} />;
  return (
    <View style={{ position: 'absolute', left: off, top: off, width: size, height: size }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {live ? <FxView kind="deco" fx={fx} colors={fxColors(colors)} width={size} height={size} live={!reduced} r0={avatar / size} sq={square ? 0.54 : 0} fallback={still} /> : still}
    </View>
  );
}

/** A display name painted with a shader (gradient, fire, holo, chrome, gold) and an optional neon glow. */
export function FxName({
  text,
  fx,
  colors,
  live,
  glow,
  fontSize = 16,
  maxWidth = 320,
  fallbackStyle,
  numberOfLines = 1,
  stillColor,
}: {
  text: string;
  fx: string;
  /** Colour of the still (non-live) name; defaults to the first shader colour. */
  stillColor?: string;
  colors?: string[];
  live?: boolean;
  glow?: boolean;
  fontSize?: number;
  maxWidth?: number;
  fallbackStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const reduced = useReducedMotion();
  const [a, b] = fxColors(colors);
  const still = (
    <Text
      style={[fallbackStyle, { color: stillColor ?? a }, glow ? { textShadowColor: b, textShadowRadius: fontSize * 0.5, textShadowOffset: { width: 0, height: 0 } } : null]}
      numberOfLines={numberOfLines}
    >
      {text}
    </Text>
  );
  if (!live) return still;
  const h = Math.round(fontSize * 1.5);
  // The live canvas draws the text itself, so carry over the name style's mono font and upper case (Terminal, Caps).
  const flat = StyleSheet.flatten(fallbackStyle) ?? {};
  const drawn = flat.textTransform === 'uppercase' ? text.toUpperCase() : text;
  return (
    <View accessibilityRole="text" accessibilityLabel={text}>
      <FxView kind="text" fx={fx} colors={fxColors(colors)} width={maxWidth} height={h} live={!reduced} text={drawn} mono={flat.fontFamily === mono} fontSize={fontSize} glow={glow} fallback={still} />
    </View>
  );
}

/**
 * Illustrated cosmetic (vector scene) filling its parent: nameplate, cover or profile effect. Live = animated Skia;
 * otherwise a still SVG frame (cheap enough for lists and item tiles).
 */
export function IlloLayer({ slot, illo, colors, live, style }: { slot: Exclude<IlloSlot, 'deco'>; illo: string; colors?: string[]; live?: boolean; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [{ w, h }, onLayout] = useSize();
  const art = illoFor(slot, illo);
  const cols = colors ?? [];
  const still = art && w > 0 && h > 0 ? <IlloSvg illo={art} width={w} height={h} colors={cols} /> : null;
  return (
    <View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, style]} onLayout={onLayout} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {art && w > 0 && h > 0 ? live ? <FxView kind="bg" fx="" illo={art} colors={cols} width={w} height={h} live={!reduced} fallback={still} /> : still : null}
    </View>
  );
}

/**
 * Card frame: art hanging over the top of a card 'width' px wide. Place it inside a non-clipping wrapper whose
 * top-left is the card's top-left; it extends above and beside the card.
 */
export function IlloCard({ illo, colors, width, live }: { illo: string; colors?: string[]; width: number; live?: boolean }) {
  const reduced = useReducedMotion();
  const art = illoFor('card', illo);
  if (!art || width <= 0) return null;
  const k = width / (CARD_EDGE.right - CARD_EDGE.left);
  const w = Math.round(CARD_VB[0] * k);
  const h = Math.round(CARD_VB[1] * k);
  const cols = colors ?? [];
  const still = <IlloSvg illo={art} width={w} height={h} colors={cols} />;
  return (
    <View style={{ position: 'absolute', left: -CARD_EDGE.left * k, top: -CARD_EDGE.top * k, width: w, height: h }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {live ? <FxView kind="bg" fx="" illo={art} colors={cols} width={w} height={h} live={!reduced} fallback={still} /> : still}
    </View>
  );
}
/**
 * Whole-card frame: top piece over the card's top edge, bottom piece over its bottom edge, and the side rail tile
 * repeated between them. Place it like IlloCard; 'height' is the card's height in px.
 */
export function IlloWrap({ illo, colors, width, height, live }: { illo: string; colors?: string[]; width: number; height: number; live?: boolean }) {
  const reduced = useReducedMotion();
  const wrap = wrapFor(illo);
  if (!wrap || width <= 0 || height <= 0) return null;
  const k = width / (CARD_EDGE.right - CARD_EDGE.left);
  const w = Math.round(CARD_VB[0] * k);
  const left = -CARD_EDGE.left * k;
  const cols = colors ?? [];
  const piece = (art: Illo, top: number, h: number, animate: boolean, key: string) => {
    const still = <IlloSvg illo={art} width={w} height={h} colors={cols} />;
    return (
      <View key={key} style={{ position: 'absolute', left, top, width: w, height: h }} pointerEvents="none">
        {animate ? <FxView kind="bg" fx="" illo={art} colors={cols} width={w} height={h} live={!reduced} fallback={still} /> : still}
      </View>
    );
  };
  const topH = Math.round(CARD_VB[1] * k);
  const topY = -CARD_EDGE.top * k;
  const botH = Math.round(WRAP_BOTTOM_VB[1] * k);
  const botY = height - WRAP_BOTTOM_EDGE * k;
  // Side tiles fill from the top piece's lower edge to the bottom piece's upper edge (static: they repeat).
  const tiles: React.ReactNode[] = [];
  if (wrap.side) {
    const tileH = WRAP_SIDE_VB[1] * k;
    const from = topY + topH;
    for (let y = from, i = 0; y < botY && i < 40; y += tileH, i++) tiles.push(piece(wrap.side, Math.round(y), Math.ceil(tileH) + 1, false, 's' + i));
  }
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tiles}
      {piece(wrap.bottom, Math.round(botY), botH, !!live, 'b')}
      {piece(wrap.top, Math.round(topY), topH, !!live, 't')}
    </View>
  );
}
/** How far (px) a whole-card frame hangs below the card. */
export const wrapFrameUnderhang = (illo: string | undefined, width: number) =>
  illo && wrapFor(illo) ? ((WRAP_BOTTOM_VB[1] - WRAP_BOTTOM_EDGE) * width) / (CARD_EDGE.right - CARD_EDGE.left) : 0;

/** How far (px) a card frame rises above a card of 'width' px. */
export const cardFrameOverhang = (width: number) => (CARD_EDGE.top * width) / (CARD_EDGE.right - CARD_EDGE.left);

/** Illustrated avatar decoration (crown, ears, wings...) centred on an avatar of `avatar` px inside a `box` px footprint. */
export function IlloDeco({ illo, colors, avatar, box, live }: { illo: string; colors?: string[]; avatar: number; box: number; live?: boolean }) {
  const reduced = useReducedMotion();
  const art = illoFor('deco', illo);
  if (!art) return null;
  const size = Math.round(avatar * DECO_SCALE);
  const off = (box - size) / 2;
  const cols = colors ?? [];
  const still = <IlloSvg illo={art} width={size} height={size} colors={cols} />;
  return (
    <View style={{ position: 'absolute', left: off, top: off, width: size, height: size }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {live ? <FxView kind="bg" fx="" illo={art} colors={cols} width={size} height={size} live={!reduced} fallback={still} /> : still}
    </View>
  );
}
