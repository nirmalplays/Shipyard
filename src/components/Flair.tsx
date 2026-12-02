// Equipped cosmetics, drawn in code (solid fills + SVG patterns, no gradients, no images, no emoji).
// Reusable anywhere a member is shown: <NameWithFlair userId name />, <AvatarWithFrame userId name />, <ProfileCover art />.
// Pass `flair` when you already have it; otherwise the components fetch it (batched, cached) via useFlair().
import React, { useEffect } from 'react';
import { Text, TextStyle, View, ViewStyle, StyleProp } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { CosmeticArt, Flair, Rank, useFlair } from '../data/rewards';
import { useReducedMotion } from '../theme/motion';
import { c, mono, scheme, sig, swatches, type, weight } from '../theme/tokens';
import { Avatar } from './ui';

// ---------------------------------------------------------------- palette (token colours only)
/** Palette keys used by cosmetics.art.color in the database. */
export function palette(key?: string): string {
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
  return color === 'gold' || color === 'silver' || color === 'green' ? 'rgba(0,0,0,0.16)' : color === 'ink' || !color ? c.bd : 'rgba(255,255,255,0.18)';
}

// ---------------------------------------------------------------- profile cover
/** Discord-style header: a solid fill with a drawn pattern. Defaults to the plain surface. */
export function ProfileCover({ art, height = 120, style, children }: { art?: CosmeticArt | null; height?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const a = art ?? { color: 'ink', pattern: 'none' };
  return (
    <View style={[{ height, backgroundColor: palette(a.color), overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <PatternArt pattern={a.pattern} width={1400} height={height} ink={patternInk(a.color)} />
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- name banner
export function BannerStrip({ art, children, style }: { art: CosmeticArt; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ alignSelf: 'flex-start', borderRadius: 8, overflow: 'hidden', backgroundColor: palette(art.color), paddingHorizontal: 8, paddingVertical: 2 }, style]}>
      <PatternArt pattern={art.pattern} width={420} height={40} ink={patternInk(art.color)} density={1.6} />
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
  const spin = !!art.animated && animate && !reduced && !square;
  return spin ? (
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
}) {
  const fetched = useFlair(flair || frame !== undefined ? undefined : userId);
  const art = frame !== undefined ? frame : (flair ?? fetched)?.frame?.art;
  const pad = Math.max(3, Math.round(size / 11));
  const outer = size + pad * 2;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <Avatar name={name} userId={userId} size={size} square={square} onPress={onPress} online={online} />
      {art ? <FrameRing art={art} size={outer} square={square} /> : null}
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

/**
 * A member's name with their equipped banner (strip behind the name), name colour and, optionally, title and rank.
 * Use it in post headers, chat, member lists and leaderboards.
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
}: {
  userId?: string;
  name: string;
  flair?: Flair;
  textStyle?: StyleProp<TextStyle>;
  showTitle?: boolean;
  showRank?: boolean;
  showBanner?: boolean;
  numberOfLines?: number;
}) {
  const fetched = useFlair(flair ? undefined : userId);
  const f = flair ?? fetched;
  const banner = showBanner ? f?.banner : null;
  const colour = banner ? inkOn(banner.art.color) : nameColour(f?.colour?.art.color);
  const label = (
    <Text style={[type.bodyMedium, textStyle, { color: colour }]} numberOfLines={numberOfLines}>
      {name}
    </Text>
  );
  return (
    <View style={{ minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
        {banner ? <BannerStrip art={banner.art}>{label}</BannerStrip> : <View style={{ flexShrink: 1 }}>{label}</View>}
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
