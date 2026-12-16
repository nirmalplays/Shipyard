// Equipped cosmetics. Classic items are drawn with solid fills + SVG patterns; shader items (art.fx) use the GPU engine in ./fx.
// Reusable anywhere a member is shown: <NameWithFlair userId name />, <AvatarWithFrame userId name />, <ProfileCover art />.
// Pass `flair` when you already have it; otherwise the components fetch it (batched, cached) via useFlair().
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextStyle, View, ViewStyle, StyleProp } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { CosmeticArt, Flair, Rank, useFlair } from '../data/rewards';
import { useReducedMotion } from '../theme/motion';
import { c, mono, scheme, serifItalic, sig, swatches, type, weight } from '../theme/tokens';
import { cardFrameOverhang, FxDeco, FxLayer, FxName, fxColors, IlloCard, IlloDeco, IlloLayer, IlloWrap, wrapFrameUnderhang } from './fx';
import { illoFor, wrapFor } from './fx/illo';
import { usePausableClock } from './fx/pause';
import { NAMECARD_IMAGES } from './fx/namecardImages';
import { Avatar } from './ui';
import { VerifiedMark } from './VerifiedMark';

// ---------------------------------------------------------------- palette (token colours only)
/** Palette keys used by cosmetics.art.color in the database. */
export function palette(key?: string): string {
  if (key && key.startsWith('#')) return key;
  switch (key) {
    case 'gold':
      return sig.gold;
    case 'silver':
      return sig.silver;
    case 'bronze':
      return swatches[2];
    case 'violet':
      return sig.violet;
    case 'blue':
      return swatches[6];
    case 'navy':
      return swatches[1];
    case 'teal':
      return swatches[4];
    case 'pink':
      return swatches[3];
    case 'rose':
      return swatches[7];
    case 'green':
      return sig.openToWork;
    case 'ink':
    default:
      return c.s2;
  }
}
/** Text on top of a palette fill. */
export function inkOn(key?: string) {
  if (key && key.startsWith('#')) return '#FFFFFF';
  return key === 'gold' || key === 'silver' || key === 'green' ? '#0A0A0A' : key === 'ink' || !key ? c.tx : '#FFFFFF';
}
/** A readable name colour in both themes. */
export function nameColour(key?: string) {
  if (!key) return c.tx;
  if (key === 'gold') return c.orangeText;
  if (key === 'violet') return c.ac;
  if (key === 'silver') return scheme === 'dark' ? sig.silver : c.sub;
  return palette(key);
}
export const RANK_COLOUR: Record<Rank, string | null> = { Rookie: null, Silver: sig.silver, Gold: sig.gold, Elite: sig.violet };
export const TIER_COLOUR = { bronze: swatches[2], silver: sig.silver, gold: sig.gold, elite: sig.violet } as const;

// ---------------------------------------------------------------- patterns
/** Deterministic pseudo-random in [0, 1) so patterns never change between renders. */
function rnd(i: number) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function PatternArt({ pattern, width, height, ink, density = 1 }: { pattern?: string; width: number; height: number; ink: string; density?: number }) {
  const els: React.ReactNode[] = [];
  const s = 22 / density;
  switch (pattern) {
    case 'grid':
      for (let x = 0; x <= width; x += s) els.push(<Line key={`v${x}`} x1={x} y1={0} x2={x} y2={height} stroke={ink} strokeWidth={0.6} />);
      for (let y = 0; y <= height; y += s) els.push(<Line key={`h${y}`} x1={0} y1={y} x2={width} y2={y} stroke={ink} strokeWidth={0.6} />);
      break;
    case 'dots':
      for (let x = s / 2; x < width; x += s) for (let y = s / 2; y < height; y += s) els.push(<Circle key={`${x}-${y}`} cx={x} cy={y} r={1.4} fill={ink} />);
      break;
    case 'lines':
      for (let x = -height; x < width; x += s * 0.7) els.push(<Line key={x} x1={x} y1={height} x2={x + height} y2={0} stroke={ink} strokeWidth={1.2} />);
      break;
    case 'chevrons':
      for (let x = -s; x < width + s; x += s * 1.1)
        els.push(<Path key={x} d={`M${x} ${height * 0.15} L${x + s * 0.5} ${height / 2} L${x} ${height * 0.85}`} stroke={ink} strokeWidth={2} fill="none" />);
      break;
    case 'waves':
      for (let y = s / 2; y < height + s; y += s * 0.7) {
        let d = `M0 ${y}`;
        for (let x = 0; x < width; x += s) d += ` q${s / 4} ${-s / 5} ${s / 2} 0 t${s / 2} 0`;
        els.push(<Path key={y} d={d} stroke={ink} strokeWidth={1.2} fill="none" />);
      }
      break;
    case 'circuit':
      for (let i = 0; i < (width * height) / 2600; i++) {
        const x = rnd(i) * width;
        const y = rnd(i + 99) * height;
        const len = 20 + rnd(i + 7) * 50;
        const down = rnd(i + 3) > 0.5;
        els.push(
          <Path key={i} d={`M${x} ${y} h${len} ${down ? `l10 10 v${len / 2}` : `l10 -10 h${len / 2}`}`} stroke={ink} strokeWidth={1.2} fill="none" />,
          <Circle key={`c${i}`} cx={x} cy={y} r={2.4} fill="none" stroke={ink} strokeWidth={1.2} />,
        );
      }
      break;
    case 'hex': {
      const r = s * 0.62;
      const h = Math.sqrt(3) * r;
      for (let row = 0, y = 0; y < height + h; row++, y += h / 2)
        for (let x = row % 2 ? 1.5 * r : 0; x < width + r * 3; x += 3 * r) {
          const pts = Array.from({ length: 6 }, (_, k) => `${x + r * Math.cos((Math.PI / 3) * k)},${y + r * Math.sin((Math.PI / 3) * k)}`).join(' L');
          els.push(<Path key={`${row}-${x}`} d={`M${pts} Z`} stroke={ink} strokeWidth={1} fill="none" />);
        }
      break;
    }
    case 'stars':
      for (let i = 0; i < (width * height) / 900; i++) {
        const x = rnd(i) * width;
        const y = rnd(i + 51) * height;
        const z = 1.5 + rnd(i + 17) * 4;
        els.push(<Path key={i} d={`M${x} ${y - z} L${x + z * 0.3} ${y - z * 0.3} L${x + z} ${y} L${x + z * 0.3} ${y + z * 0.3} L${x} ${y + z} L${x - z * 0.3} ${y + z * 0.3} L${x - z} ${y} L${x - z * 0.3} ${y - z * 0.3} Z`} fill={ink} />);
      }
      break;
    case 'pixels':
      for (let x = 0; x < width; x += s / 2) for (let y = 0; y < height; y += s / 2) if (rnd(x * 7 + y) > 0.78) els.push(<Rect key={`${x}-${y}`} x={x} y={y} width={s / 2 - 2} height={s / 2 - 2} fill={ink} />);
      break;
    default:
      return null;
  }
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      {els}
    </Svg>
  );
}

function patternInk(color?: string) {
  if (color && color.startsWith('#')) return 'rgba(255,255,255,0.18)';
  return color === 'gold' || color === 'silver' || color === 'green' ? 'rgba(0,0,0,0.16)' : color === 'ink' || !color ? c.bd : 'rgba(255,255,255,0.18)';
}

// ---------------------------------------------------------------- profile cover
/** Discord-style header: a solid fill with a drawn pattern. Defaults to the plain surface. */
/** Slides its child left forever (animated nameplates / covers). Off when reduce-motion is on. */
function Drift({ on, distance, children }: { on: boolean; distance: number; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!on || reduced) return;
    x.set(withRepeat(withTiming(-distance, { duration: 6000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [on, reduced, distance, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, right: -distance, bottom: 0 }, st]} pointerEvents="none">{children}</Animated.View>;
}

/**
 * A painted cover: the picture with its scene overlay (coverOverlays.ts) laid exactly on top, both cropped around the
 * art's focus point. Live, the camera drifts in a slow push-and-pan while the overlay's moon, lanterns, water and
 * particles move; still (one frame) when not live or with reduced motion.
 */
function ImgCover({ art, live }: { art: CosmeticArt; live?: boolean }) {
  const reduced = useReducedMotion();
  const on = !!live && !reduced;
  const src = art.img ? NAMECARD_IMAGES[art.img] : undefined;
  const scene = art.illo ? illoFor('cover', art.illo) : null;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const clock = usePausableClock(on);
  const pan = useAnimatedStyle(() => {
    const t = 0.5 - 0.5 * Math.cos((clock.value / 18000) * Math.PI);
    return { transform: [{ scale: 1.05 + 0.05 * t }, { translateX: (0.5 - t) * box.w * 0.02 }, { translateY: (t - 0.5) * box.h * 0.04 }] };
  });
  if (!src) return null;
  // Size the picture to cover the frame, then slide it so the focus point stays in view.
  const [vw, vh] = scene?.vb ?? [3, 1];
  const k = box.w && box.h ? Math.max(box.w / vw, box.h / vh) : 0;
  const iw = vw * k;
  const ih = vh * k;
  const [fx, fy] = art.focus ?? [50, 50];
  const left = Math.min(0, Math.max(box.w - iw, box.w / 2 - (iw * fx) / 100));
  const top = Math.min(0, Math.max(box.h - ih, box.h / 2 - (ih * fy) / 100));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {k ? (
        <Animated.View style={[{ position: 'absolute', left, top, width: iw, height: ih }, pan]}>
          <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="fill" transition={0} />
          {art.illo ? <IlloLayer slot="cover" illo={art.illo} colors={art.colors} live={on} /> : null}
        </Animated.View>
      ) : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="icFoot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.6" stopColor="#05030C" stopOpacity="0" />
            <Stop offset="1" stopColor="#05030C" stopOpacity="0.35" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#icFoot)" />
      </Svg>
    </View>
  );
}

export function ProfileCover({ art, height = 120, style, children, bannerColor, live }: { art?: CosmeticArt | null; height?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode; bannerColor?: string | null; live?: boolean }) {
  if (art?.img && NAMECARD_IMAGES[art.img]) {
    return (
      <View style={[{ height, backgroundColor: '#0B0B14', overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ImgCover art={art} live={live} />
        {children}
      </View>
    );
  }
  if (art?.illo) {
    return (
      <View style={[{ height, backgroundColor: '#0B0B14', overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <IlloLayer slot="cover" illo={art.illo} colors={art.colors} live={live} />
        {children}
      </View>
    );
  }
  if (art?.fx) {
    return (
      <View style={[{ height, backgroundColor: fxColors(art.colors)[2], overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <FxLayer kind="bg" fx={art.fx} colors={art.colors} live={live} />
        {children}
      </View>
    );
  }
  const a = art ?? (bannerColor ? { hex: bannerColor, pattern: 'none' } : { color: 'ink', pattern: 'none' });
  const col = a.hex ?? a.color;
  return (
    <View style={[{ height, backgroundColor: palette(col), overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Drift on={!!a.animated} distance={88}>
        <PatternArt pattern={a.pattern} width={1500} height={height} ink={patternInk(col)} />
      </Drift>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- name banner
/**
 * A painted namecard picture (art.img) with its animated overlay (art.illo): the painting drifts slowly like a camera
 * pan, a light sweep crosses it every few seconds, particles float over it, and the left side is shaded so the name
 * reads. Still (no animation) when not live or when the user prefers reduced motion.
 */
/** Height of a painted nameplate row (taller than a plain plate so faces show). */
export const IMG_PLATE_H = 80;

/**
 * Animated key art for a bundle's shop banner: a slow cinematic pan across the painting, drifting maple petals and
 * starlight, and a light sweep every few seconds. Returns null if this app build doesn't ship the image.
 */
export function BundleBanner({ img, live }: { img: string; live?: boolean }) {
  const reduced = useReducedMotion();
  const on = !!live && !reduced;
  const src = NAMECARD_IMAGES[img];
  const [w, setW] = useState(0);
  const clock = usePausableClock(on);
  const pan = useAnimatedStyle(() => {
    const t = 0.5 - 0.5 * Math.cos((clock.value / 16000) * Math.PI);
    return { transform: [{ scale: 1.03 + 0.04 * t }, { translateX: (0.5 - t) * w * 0.03 }, { translateY: 3 * t }] };
  });
  const shine = useAnimatedStyle(() => {
    const ph = clock.value % 5300;
    const sweep = ph < 3500 ? 0 : (ph - 3500) / 1800;
    return { opacity: sweep > 0.01 && sweep < 0.99 ? 1 : 0, transform: [{ translateX: -w * 0.3 + sweep * w * 1.5 }, { skewX: '-20deg' }] };
  });
  if (!src) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, pan]}>
        <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={{ left: '60%', top: '8%' }} transition={0} />
      </Animated.View>
      <IlloLayer slot="plate" illo="ov_maple_night" live={on} />
      {on && w > 0 ? (
        <Animated.View style={[{ position: 'absolute', top: -30, bottom: -30, left: 0, width: w * 0.2 }, shine]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="bbShine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.22" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#bbShine)" />
          </Svg>
        </Animated.View>
      ) : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="bbShade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#05030C" stopOpacity="0.85" />
            <Stop offset="0.45" stopColor="#05030C" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#05030C" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="bbFoot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.55" stopColor="#05030C" stopOpacity="0" />
            <Stop offset="1" stopColor="#05030C" stopOpacity="0.55" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bbShade)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bbFoot)" />
      </Svg>
    </View>
  );
}

function ImgPlate({ art, live }: { art: CosmeticArt; live?: boolean }) {
  const reduced = useReducedMotion();
  const on = !!live && !reduced;
  const src = art.img ? NAMECARD_IMAGES[art.img] : undefined;
  const [w, setW] = useState(0);
  // Driven by the shared 30 fps clock: freezes while scrolling or off-screen, and still plates run nothing.
  const clock = usePausableClock(on);
  const pan = useAnimatedStyle(() => {
    const t = 0.5 - 0.5 * Math.cos((clock.value / 9000) * Math.PI);
    return { transform: [{ scale: 1.02 + 0.04 * t }, { translateX: -5 * t }] };
  });
  const shine = useAnimatedStyle(() => {
    const ph = clock.value % 3700;
    const sweep = ph < 2200 ? 0 : (ph - 2200) / 1500;
    return { opacity: sweep > 0.01 && sweep < 0.99 ? 1 : 0, transform: [{ translateX: -w * 0.4 + sweep * w * 1.6 }, { skewX: '-20deg' }] };
  });
  if (!src) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, pan]}>
        <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={{ right: 0, top: `${art.fy ?? 35}%` }} transition={0} />
      </Animated.View>
      {art.illo ? <IlloLayer slot="plate" illo={art.illo} colors={art.colors} live={on} /> : null}
      {on && w > 0 ? (
        <Animated.View style={[{ position: 'absolute', top: -20, bottom: -20, left: 0, width: w * 0.28 }, shine]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="ncShine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.32" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#ncShine)" />
          </Svg>
        </Animated.View>
      ) : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="ncShade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#000000" stopOpacity="0.5" />
            <Stop offset="0.55" stopColor="#000000" stopOpacity="0.08" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ncShade)" />
      </Svg>
    </View>
  );
}

export function BannerStrip({ art, children, style, live }: { art: CosmeticArt; children: React.ReactNode; style?: StyleProp<ViewStyle>; live?: boolean }) {
  if (art.img) {
    return (
      <View style={[{ alignSelf: 'flex-start', borderRadius: 10, overflow: 'hidden', backgroundColor: '#0B0B14', paddingHorizontal: 10, paddingVertical: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)' }, style]}>
        <ImgPlate art={art} live={live} />
        {children}
      </View>
    );
  }
  if (art.illo) {
    return (
      <View style={[{ alignSelf: 'flex-start', borderRadius: 10, overflow: 'hidden', backgroundColor: '#0B0B14', paddingHorizontal: 10, paddingVertical: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)' }, style]}>
        <IlloLayer slot="plate" illo={art.illo} colors={art.colors} live={live} />
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.18)' }} pointerEvents="none" />
        {children}
      </View>
    );
  }
  if (art.fx) {
    return (
      <View style={[{ alignSelf: 'flex-start', borderRadius: 10, overflow: 'hidden', backgroundColor: fxColors(art.colors)[2], paddingHorizontal: 10, paddingVertical: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' }, style]}>
        <FxLayer kind="bg" fx={art.fx} colors={art.colors} live={live} />
        {children}
      </View>
    );
  }
  return (
    <View style={[{ alignSelf: 'flex-start', borderRadius: 8, overflow: 'hidden', backgroundColor: palette(art.hex ?? art.color), paddingHorizontal: 8, paddingVertical: 2 }, style]}>
      <Drift on={!!art.animated} distance={55}>
        <PatternArt pattern={art.pattern} width={480} height={40} ink={patternInk(art.hex ?? art.color)} density={1.6} />
      </Drift>
      {children}
    </View>
  );
}

/** A nameplate's art as a full-bleed background (member-list rows, the Studio preview). Fills its parent. */
export function PlateFill({ art, live }: { art: CosmeticArt; live?: boolean }) {
  if (art.img) return <ImgPlate art={art} live={live} />;
  if (art.illo) {
    return (
      <>
        <IlloLayer slot="plate" illo={art.illo} colors={art.colors} live={live} />
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.12)' }} pointerEvents="none" />
      </>
    );
  }
  if (art.fx) return <FxLayer kind="bg" fx={art.fx} colors={art.colors} live={live} />;
  const col = art.hex ?? art.color;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: palette(col), overflow: 'hidden' }} pointerEvents="none">
      <Drift on={!!art.animated && !!live} distance={55}>
        <PatternArt pattern={art.pattern} width={900} height={80} ink={patternInk(col)} density={1.6} />
      </Drift>
    </View>
  );
}

/** A full-width nameplate behind a profile's name row, the same look as member-list rows. */
export function PlateRow({ art, live, children, height = 58 }: { art: CosmeticArt; live?: boolean; children: React.ReactNode; height?: number }) {
  // Painted namecards get a taller plate so the character's face reads.
  const h = art.img ? Math.max(height, IMG_PLATE_H) : height;
  return (
    <View style={{ alignSelf: 'stretch', minHeight: h, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#0B0B14', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' }}>
      <PlateFill art={art} live={live} />
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- avatar frame
function Spin({ on, children, size }: { on: boolean; children: React.ReactNode; size: number }) {
  const r = useSharedValue(0);
  useEffect(() => {
    if (!on) return;
    r.set(withRepeat(withTiming(360, { duration: 14000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(r);
  }, [on, r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, st]} pointerEvents="none">{children}</Animated.View>;
}

function Pulse({ children, size }: { children: React.ReactNode; size: number }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(withRepeat(withTiming(0.35, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(o);
  }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: 1 + (1 - o.value) * 0.06 }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, st]} pointerEvents="none">{children}</Animated.View>;
}

/** The ring itself (drawn around a box of `size`; the avatar sits inside with `pad` on each side). */
export function FrameRing({ art, size, square, animate = true }: { art: CosmeticArt; size: number; square?: boolean; animate?: boolean }) {
  const reduced = useReducedMotion();
  const col = palette(art.color);
  const sw = Math.max(2, size / 30);
  const half = size / 2;
  const inset = sw / 2 + 0.5;
  const rx = square ? size * 0.3 : half;
  const shape = (extra: Record<string, unknown>, k: string, off = 0) =>
    square ? (
      <Rect key={k} x={inset + off} y={inset + off} width={size - 2 * (inset + off)} height={size - 2 * (inset + off)} rx={Math.max(4, rx - off)} fill="none" stroke={col} strokeWidth={sw} {...extra} />
    ) : (
      <Circle key={k} cx={half} cy={half} r={half - inset - off} fill="none" stroke={col} strokeWidth={sw} {...extra} />
    );
  const els: React.ReactNode[] = [];
  const style = art.style ?? 'solid';
  if (style === 'solid') els.push(shape({}, 'a'));
  if (style === 'dashed') els.push(shape({ strokeDasharray: `${sw * 3} ${sw * 1.6}`, strokeLinecap: 'round' }, 'a'));
  if (style === 'pixel') els.push(shape({ strokeDasharray: `${sw * 2} ${sw * 1.2}`, strokeLinecap: 'butt' }, 'a'));
  if (style === 'double') els.push(shape({ strokeWidth: sw * 0.7 }, 'a'), shape({ strokeWidth: sw * 0.7, strokeDasharray: `${sw * 5} ${sw * 2}` }, 'b', sw * 1.6));
  if (style === 'ticks' || style === 'orbit') {
    els.push(shape({ strokeWidth: sw * 0.8, opacity: style === 'orbit' ? 0.6 : 1 }, 'a'));
    const n = style === 'ticks' ? 12 : 3;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const rr = half - inset;
      if (style === 'ticks') {
        els.push(<Line key={`t${i}`} x1={half + Math.cos(t) * (rr - sw * 1.4)} y1={half + Math.sin(t) * (rr - sw * 1.4)} x2={half + Math.cos(t) * (rr + sw * 0.2)} y2={half + Math.sin(t) * (rr + sw * 0.2)} stroke={col} strokeWidth={sw * 0.8} strokeLinecap="round" />);
      } else {
        els.push(<Circle key={`o${i}`} cx={half + Math.cos(t) * rr} cy={half + Math.sin(t) * rr} r={sw * 1.3} fill={col} />);
      }
    }
  }
  const svg = (
    <Svg width={size} height={size}>
      {els}
    </Svg>
  );
  const moving = !!art.animated && animate && !reduced;
  const spins = moving && !square && ['ticks', 'orbit', 'dashed', 'pixel'].includes(style);
  if (moving && !spins) return <Pulse size={size}>{svg}</Pulse>;
  return spins ? (
    <Spin on size={size}>
      {svg}
    </Spin>
  ) : (
    <View style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      {svg}
    </View>
  );
}

/** Avatar with the member's equipped frame (Discord-style ring). Same footprint with or without a frame. */
export function AvatarWithFrame({
  userId,
  name,
  size = 40,
  square,
  flair,
  frame,
  onPress,
  online,
  live,
}: {
  userId?: string;
  name: string;
  size?: number;
  square?: boolean;
  flair?: Flair;
  /** Preview a specific frame (Customize screen). null = no frame. */
  frame?: CosmeticArt | null;
  onPress?: () => void;
  online?: boolean;
  /** Draw a shader decoration live (profile header, Customize). Lists get the static version. */
  live?: boolean;
}) {
  const fetched = useFlair(flair || frame !== undefined ? undefined : userId);
  const art = frame !== undefined ? frame : (flair ?? fetched)?.frame?.art;
  const pad = Math.max(3, Math.round(size / 11));
  const outer = size + pad * 2;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <Avatar name={name} userId={userId} size={size} square={square} onPress={onPress} online={online} />
      {art?.illo ? <IlloDeco illo={art.illo} colors={art.colors} avatar={size} box={outer} live={live} /> : art?.fx ? <FxDeco fx={art.fx} colors={art.colors} avatar={size} box={outer} square={square} live={live} /> : art ? <FrameRing art={art} size={outer} square={square} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- name, title, rank
export function RankPill({ rank, small }: { rank: Rank; small?: boolean }) {
  const col = RANK_COLOUR[rank];
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 0.5, borderColor: col ?? c.bd, borderRadius: 6, paddingHorizontal: small ? 4 : 6, paddingVertical: 1 }}
      accessibilityLabel={`${rank} rank`}
    >
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col ?? c.faint }} />
      <Text style={{ fontFamily: mono, fontSize: small ? 8.5 : 9.5, letterSpacing: 1, color: col ?? c.sub }}>{rank.toUpperCase()}</Text>
    </View>
  );
}

export function ProTag() {
  return (
    <View style={{ borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: c.tx }} accessibilityLabel="Pro member">
      <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.bg }}>PRO</Text>
    </View>
  );
}

/** Display-name style: font family / weight / case and the developer-themed wrapper around the name. */
export function styledName(name: string, art?: CosmeticArt | null): { text: string; style: TextStyle } {
  if (!art) return { text: name, style: {} };
  const s = art.style ?? 'sans';
  const style: TextStyle =
    s === 'mono' ? { fontFamily: mono } :
    s === 'serif' ? { ...serifItalic } :
    s === 'heavy' ? { ...weight(600), letterSpacing: -0.4 } :
    s === 'light' ? { ...weight(300) } :
    s === 'spaced' ? { letterSpacing: 2, textTransform: 'uppercase' } :
    s === 'caps' ? { textTransform: 'uppercase', letterSpacing: 0.6 } : {};
  if (art.caps) Object.assign(style, { textTransform: 'uppercase' });
  const w = art.wrap;
  const text =
    w === 'tag' ? `<${name.replace(/\s+/g, '')} />` :
    w === 'fn' ? `${name}()` :
    w === 'comment' ? `// ${name}` :
    w === 'shell' ? `$ ${name}` :
    w === 'exe' ? `${name}.exe` :
    w === 'braces' ? `{ ${name} }` :
    w === 'hash' ? `#${name.replace(/\s+/g, '')}` :
    w === 'semi' ? `${name};` :
    w === 'sudo' ? `sudo ${name}` :
    w === 'const' ? `const ${name.replace(/\s+/g, '_')}` :
    w === 'prod' ? `${name} --prod` :
    w === 'arrow' ? `→ ${name}` :
    w === 'cursor' ? `${name}_` : name;
  return { text, style };
}

/** A name colour that pulses between two colours (animated name colours). */
function CycleText({ colors, style, children, numberOfLines }: { colors: string[]; style: StyleProp<TextStyle>; children: React.ReactNode; numberOfLines?: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(p);
  }, [p, reduced]);
  const st = useAnimatedStyle(() => ({ color: interpolateColor(p.value, [0, 1], [colors[0], colors[1] ?? colors[0]]) }));
  return (
    <Animated.Text style={[style, st]} numberOfLines={numberOfLines}>
      {children}
    </Animated.Text>
  );
}

/** Text colour on a nameplate. Shader plates are dark and busy, so they always take white. */
export function plateInk(art: CosmeticArt) {
  return art.fx || art.illo || art.img ? '#FFFFFF' : inkOn(art.hex ?? art.color);
}

/**
 * A name drawn with a nameplate, name colour (solid, pulsing or shader-painted) and display-name style. `live` animates
 * shader cosmetics (profile header, Customize); elsewhere they render as a static stand-in.
 */
export function DisplayName({
  name,
  colour,
  font,
  banner,
  textStyle,
  live,
  numberOfLines = 1,
  baseColor,
}: {
  name: string;
  colour?: CosmeticArt | null;
  font?: CosmeticArt | null;
  banner?: CosmeticArt | null;
  textStyle?: StyleProp<TextStyle>;
  live?: boolean;
  numberOfLines?: number;
  /** Name colour when no colour cosmetic is set (dark surfaces like the Studio pass white). */
  baseColor?: string;
}) {
  // A name colour can carry its own type style (Terminal is mono); an equipped name font wins.
  const styled = styledName(name, font ?? (colour?.style || colour?.wrap ? colour : null));
  // The member's name colour always wins; a nameplate alone sets readable ink (white on illustrated plates).
  const solid = colour ? (colour.hex ?? nameColour(colour.color)) : banner ? plateInk(banner) : (baseColor ?? nameColour(undefined));
  const baseStyle = [type.bodyMedium, textStyle, styled.style, { color: solid }, banner?.illo ? { textShadowColor: 'rgba(0,0,0,0.65)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } } : null];
  const fontSize = StyleSheet.flatten(baseStyle)?.fontSize ?? 15;
  const label = colour?.fx ? (
    <FxName text={styled.text} fx={colour.fx} colors={colour.colors} stillColor={colour.hex} glow={colour.glow} live={live} fontSize={fontSize} fallbackStyle={baseStyle} numberOfLines={numberOfLines} />
  ) : colour?.animated && colour.cycle?.length ? (
    <CycleText colors={colour.cycle} style={baseStyle} numberOfLines={numberOfLines}>
      {styled.text}
    </CycleText>
  ) : (
    <Text style={baseStyle} numberOfLines={numberOfLines}>
      {styled.text}
    </Text>
  );
  return banner ? (
    <BannerStrip art={banner} live={live}>
      {label}
    </BannerStrip>
  ) : (
    <View style={{ flexShrink: 1 }}>{label}</View>
  );
}

/**
 * A member's name with their equipped banner (strip behind the name), name colour (static or animated), display-name
 * style and, optionally, title and rank. Use it in post headers, chat, member lists and leaderboards.
 */
export function NameWithFlair({
  userId,
  name,
  flair,
  textStyle,
  showTitle,
  showRank,
  showBanner = true,
  numberOfLines = 1,
  live,
}: {
  userId?: string;
  name: string;
  flair?: Flair;
  textStyle?: StyleProp<TextStyle>;
  showTitle?: boolean;
  showRank?: boolean;
  showBanner?: boolean;
  numberOfLines?: number;
  live?: boolean;
}) {
  const fetched = useFlair(flair ? undefined : userId);
  const f = flair ?? fetched;
  return (
    <View style={{ minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <DisplayName name={name} colour={f?.colour?.art} font={f?.font?.art} banner={showBanner ? f?.banner?.art : null} textStyle={textStyle} live={live} numberOfLines={numberOfLines} />
        {f?.verifiedKind ? <VerifiedMark kind={f.verifiedKind} size={15} /> : null}
        {showRank && f ? <RankPill rank={f.rank} small /> : null}
        {showRank && f?.pro ? <ProTag /> : null}
      </View>
      {showTitle && f?.title ? (
        <Text style={[type.caption, weight(400), { color: c.sub, marginTop: 2 }]} numberOfLines={1}>
          {f.title}
        </Text>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- profile effects (animated particles)
const FX_COUNT = 14;
function Particle({ i, art, width, height }: { i: number; art: CosmeticArt; width: number; height: number }) {
  const t = useSharedValue(0);
  const seed = rnd(i * 3.7 + 1);
  const dur = 4200 + rnd(i + 11) * 4200;
  useEffect(() => {
    t.set(withDelay(rnd(i + 5) * 3000, withRepeat(withTiming(1, { duration: dur, easing: Easing.linear }), -1, false)));
    return () => cancelAnimation(t);
  }, [t, i, dur]);
  const motion = art.motion ?? (art.style === 'snow' || art.style === 'confetti' ? 'fall' : art.style === 'stars' || art.style === 'sparkle' ? 'twinkle' : 'drift');
  const x0 = seed * width;
  const y0 = rnd(i + 23) * height;
  const st = useAnimatedStyle(() => {
    const v = t.value;
    if (motion === 'fall') return { transform: [{ translateX: x0 + Math.sin(v * 6.28 + seed * 6) * 8 }, { translateY: -12 + v * (height + 24) }], opacity: 0.85 };
    if (motion === 'rise') return { transform: [{ translateX: x0 + Math.sin(v * 6.28 + seed * 6) * 8 }, { translateY: height + 12 - v * (height + 24) }], opacity: 1 - v * 0.6 };
    if (motion === 'drift') return { transform: [{ translateX: -20 + ((x0 / width + v) % 1) * (width + 40) }, { translateY: y0 + Math.sin(v * 6.28) * 6 }], opacity: 0.8 };
    return { transform: [{ translateX: x0 }, { translateY: y0 }], opacity: Math.abs(Math.sin(v * 3.14)) };
  });
  const col = art.color === 'white' ? '#FFFFFF' : palette(art.hex ?? art.color);
  const shape = art.shape ?? (art.style === 'confetti' ? 'square' : art.style === 'stars' || art.style === 'sparkle' ? 'glyph' : 'dot');
  const size = 3 + rnd(i + 31) * 5;
  const glyph = art.glyph ?? (art.style === 'stars' || art.style === 'sparkle' ? '*' : '•');
  const g = glyph.length > 1 && glyph !== '</>' ? glyph[i % glyph.length] : glyph;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, st]} pointerEvents="none">
      {shape === 'glyph' ? (
        <Text style={{ fontFamily: mono, fontSize: 10 + size, color: col }}>{g}</Text>
      ) : shape === 'line' ? (
        <View style={{ width: 1.5, height: 10 + size * 2, borderRadius: 1, backgroundColor: col, transform: [{ rotate: motion === 'drift' ? '70deg' : '12deg' }] }} />
      ) : shape === 'square' ? (
        <View style={{ width: size + 1, height: size + 1, backgroundColor: i % 3 === 0 ? sig.lime : col, transform: [{ rotate: `${seed * 90}deg` }] }} />
      ) : shape === 'ring' ? (
        <View style={{ width: size * 2, height: size * 2, borderRadius: size, borderWidth: 1.2, borderColor: col }} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size, backgroundColor: col }} />
      )}
    </Animated.View>
  );
}

export { cardFrameOverhang, wrapFrameUnderhang };

/**
 * Card frame (skull crown, sleeping fox...) hanging over the top of a profile card `width` px wide. Render it as a sibling
 * after the card, inside a wrapper whose top-left is the card's top-left, and leave cardFrameOverhang(width) of room above.
 */
export function CardFrame({ art, width, height, live = true }: { art?: CosmeticArt | null; width: number; height?: number; live?: boolean }) {
  if (!art?.illo || width <= 0) return null;
  if (height && wrapFor(art.illo)) return <IlloWrap illo={art.illo} colors={art.colors} width={width} height={height} live={live} />;
  return <IlloCard illo={art.illo} colors={art.colors} width={width} live={live} />;
}

/** Animated overlay for a profile header (Discord "profile effect"). Hidden when reduce-motion is on. */
export function ProfileEffect({ art, width, height, live = true }: { art?: CosmeticArt | null; width: number; height: number; live?: boolean }) {
  const reduced = useReducedMotion();
  if (!art || width <= 0) return null;
  if (art.illo) {
    if (live && reduced) return null;
    const vb = illoFor('effect', art.illo)?.vb;
    const h = vb ? Math.min(height, Math.round((width * vb[1]) / vb[0])) : height;
    return (
      <View style={{ position: 'absolute', left: 0, top: 0, width, height: h, overflow: 'hidden' }} pointerEvents="none">
        <IlloLayer slot="effect" illo={art.illo} colors={art.colors} live={live} />
      </View>
    );
  }
  if (art.fx && !live) {
    // Static stand-in (Customize tiles): a scatter of glowing dots in the effect's colours.
    const [a, b] = fxColors(art.colors);
    return (
      <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        {Array.from({ length: 16 }, (_, i) => (
          <Circle key={i} cx={rnd(i + 3) * width} cy={rnd(i + 41) * height} r={1 + rnd(i + 9) * 2.4} fill={i % 2 ? a : b} opacity={0.5 + rnd(i + 5) * 0.5} />
        ))}
      </Svg>
    );
  }
  if (reduced) return null;
  if (art.fx) {
    return (
      <View style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }} pointerEvents="none">
        <FxLayer kind="effect" fx={art.fx} colors={art.colors} live />
      </View>
    );
  }
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: FX_COUNT }, (_, i) => (
        <Particle key={i} i={i} art={art} width={width} height={height} />
      ))}
    </View>
  );
}