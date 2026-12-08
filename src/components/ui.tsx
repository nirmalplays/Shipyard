// Shared components (docs/ui-motion-spec.md "Implementation notes"): Apple-style, thin type, no emoji,
// spring press feedback on the UI thread. All colours, sizes and weights come from theme/tokens.
import { router } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { KAV } from './KAV';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { levelFor } from '../data/rep';
import { haptic } from '../theme/haptics';
import { pressScale, spring } from '../theme/motion';
import { Image } from 'expo-image';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAvatarSource } from '../data/avatars';
import { c, iconStroke, mono, radius, scheme, serifItalic, sig, size, space, swatchFor, type, weight } from '../theme/tokens';
import { effectiveLang, highlightCode, langLabel } from '../lib/code';

/** Desktop layout (sidebar, columns) kicks in at this width. */
export const WIDE = 1000;
export function useWide() {
  return useWindowDimensions().width >= WIDE;
}
/** Desktop sizing: the app always fills the window; very wide screens get a 2-column feed and wider rails. */
export function useDesktop() {
  const w = useWindowDimensions().width;
  const wide = w >= WIDE;
  const xl = w >= 1500;
  const sidebar = xl ? 260 : 240;
  const rail = xl ? 360 : 300;
  return { wide, xl, sidebar, rail, main: w - sidebar - rail };
}
/** Page padding on desktop vs phone. */
export const PAGE_PAD = { phone: 16, desk: 32 };

// ---------------------------------------------------------------- icons
export function Icon({ as: As, size: s = 22, color = c.textSecondary, fill }: { as: LucideIcon; size?: number; color?: string; fill?: string }) {
  return <As size={s} color={color} strokeWidth={iconStroke} fill={fill ?? 'none'} absoluteStrokeWidth />;
}

// ---------------------------------------------------------------- press feedback
const APressable = Animated.createAnimatedComponent(Pressable);
/** Any tappable card or button: scales to 0.97 while pressed with spring.snappy. */
export function PressableScale({
  style,
  children,
  onPressIn,
  onPressOut,
  scaleTo = pressScale,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; children?: React.ReactNode; scaleTo?: number }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...rest}
      onPressIn={(e) => {
        s.set(withSpring(scaleTo, spring.snappy));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, spring.snappy));
        onPressOut?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </APressable>
  );
}

// ---------------------------------------------------------------- layout
export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['top'],
  width = 760,
  bg = c.bg,
  onScroll,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom')[];
  width?: number;
  bg?: string;
  onScroll?: (y: number) => void;
}) {
  const inner = padded ? { paddingHorizontal: space.l, paddingTop: space.s, gap: space.m, paddingBottom: 48 } : undefined;
  const max = { width: '100%' as const, maxWidth: width, alignSelf: 'center' as const };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={edges}>
      {/* Edge-to-edge Android needs explicit keyboard padding so focused inputs stay visible. */}
      <KAV style={{ flex: 1 }}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[inner, max]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={onScroll ? (e) => onScroll(e.nativeEvent.contentOffset.y) : undefined}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, inner, max]}>{children}</View>
        )}
      </KAV>
    </SafeAreaView>
  );
}

/** Desktop 3-column layout; stacks (main first) on phones. */
export function Columns({ left, main, right }: { left?: React.ReactNode; main: React.ReactNode; right?: React.ReactNode }) {
  const wide = useWide();
  if (!wide) return <View style={{ gap: space.m }}>{main}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
      {left ? <View style={{ width: 240, gap: space.m }}>{left}</View> : null}
      <View style={{ flex: 1, minWidth: 0, gap: space.m }}>{main}</View>
      {right ? <View style={{ width: 300, gap: space.m }}>{right}</View> : null}
    </View>
  );
}

/** iOS large title (34 pt light). Pass `scrollY` to fade a compact nav title in as it scrolls away. */
export function LargeTitle({ title, right, subtitle }: { title: string; right?: React.ReactNode; subtitle?: string }) {
  return (
    <View style={{ paddingTop: space.s, paddingBottom: space.xs }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Text style={[type.largeTitle, { color: c.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </Row>
      {subtitle ? <Text style={[type.subhead, { color: c.textSecondary, marginTop: 2 }]}>{subtitle}</Text> : null}
    </View>
  );
}

/** Pushed-screen nav bar: back chevron, centred 17 pt title, optional right action. */
export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      {back ? (
        <Pressable
          onPress={() => {
            haptic('tick');
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          hitSlop={12}
          style={{ flexDirection: 'row', alignItems: 'center', minWidth: 44, height: 44 }}
          accessibilityLabel="Back"
          accessibilityRole="button"
        >
          <Icon as={ChevronLeft} size={26} color={c.tx} />
        </Pressable>
      ) : (
        <View style={{ width: 44 }} />
      )}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={[type.navTitle, { color: c.tx }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

// ---------------------------------------------------------------- text
type Variant = 'largeTitle' | 'h1' | 'h2' | 'h3' | 'body' | 'muted' | 'small' | 'label' | 'link' | 'caption' | 'footnote' | 'subhead';
const variants: Record<Variant, TextStyle> = {
  largeTitle: { ...type.largeTitle, color: c.textPrimary },
  h1: { ...type.title, color: c.textPrimary },
  h2: { ...type.title2, color: c.textPrimary },
  h3: { ...type.body, color: c.textPrimary },
  body: { ...type.body, color: c.textPrimary },
  subhead: { ...type.subhead, color: c.textPrimary },
  muted: { ...type.subhead, color: c.textSecondary },
  small: { ...type.footnote, color: c.textSecondary },
  footnote: { ...type.footnote, color: c.textSecondary },
  caption: { ...type.caption, color: c.textSecondary },
  label: { ...type.footnote, color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  link: { ...type.body, color: c.link },
};

export function T({
  children,
  style,
  variant = 'body',
  numberOfLines,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: Variant;
  numberOfLines?: number;
}) {
  return (
    <Text style={[variants[variant], style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------- surfaces
export function Card({
  children,
  style,
  onPress,
  padded = true,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  accessibilityLabel?: string;
}) {
  const base = [styles.card, !padded && { padding: 0, gap: 0 }, style];
  if (onPress)
    return (
      <PressableScale onPress={onPress} style={base} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
        {children}
      </PressableScale>
    );
  return <View style={base}>{children}</View>;
}

/** Inset grouped list (iOS Settings style): white rounded card; rows separated by inset hairlines. */
export function InsetGroupedList({ header, footer, children }: { header?: string; footer?: string; children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ gap: 6 }}>
      {header ? <T variant="label" style={{ paddingHorizontal: space.l }}>{header}</T> : null}
      <View style={[styles.card, { padding: 0, gap: 0 }]}>
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 ? <Divider style={{ marginLeft: space.l }} /> : null}
            {child}
          </View>
        ))}
      </View>
      {footer ? <T variant="caption" style={{ paddingHorizontal: space.l }}>{footer}</T> : null}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron = !!onPress,
  destructive,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
}) {
  const body = (
    <Row gap={space.m} style={{ minHeight: 44, paddingVertical: 10, paddingHorizontal: space.l }}>
      {left}
      <View style={{ flex: 1 }}>
        <T style={destructive ? { color: c.redText } : undefined} numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T variant="muted" numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
      {chevron ? <Icon as={ChevronRight} size={18} color={c.textTertiary} /> : null}
    </Row>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => ({ backgroundColor: pressed ? c.bgFill : 'transparent' })}
    >
      {body}
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: size.hairline, backgroundColor: c.separator }, style]} />;
}

/** Solid cover (no gradients anywhere): violet by default, or the seed's swatch. */
export function Banner({ seed, height = 64, children, style, color }: { seed: string; height?: number; children?: React.ReactNode; style?: StyleProp<ViewStyle>; color?: string }) {
  return <View style={[{ height, backgroundColor: color ?? swatchFor(seed) }, style]}>{children}</View>;
}

// ---------------------------------------------------------------- buttons and chips
export function Button({
  title,
  onPress,
  variant = 'primary',
  small,
  disabled,
  loading,
  style,
  icon,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'neutral' | 'accent' | 'lime';
  small?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: LucideIcon;
}) {
  // Primary is a solid text-colour pill with background-colour text (DESIGN.md).
  const v = {
    primary: { bg: c.tx, fg: c.bg, border: 'transparent' },
    secondary: { bg: 'transparent', fg: c.tx, border: c.bd },
    neutral: { bg: c.s2, fg: c.tx, border: 'transparent' },
    ghost: { bg: 'transparent', fg: c.ac, border: 'transparent' },
    danger: { bg: c.dangerSoft, fg: c.danger, border: 'transparent' },
    accent: { bg: c.ac, fg: '#FFFFFF', border: 'transparent' },
    lime: { bg: sig.lime, fg: '#0A0A0A', border: 'transparent' },
  }[variant];
  return (
    <PressableScale
      onPress={() => {
        if (disabled) {
          haptic('warning');
          return;
        }
        haptic('tap');
        onPress?.();
      }}
      disabled={loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[
        {
          height: small ? size.pill : size.button,
          paddingHorizontal: small ? 16 : 20,
          borderRadius: radius.pill,
          backgroundColor: v.bg,
          borderWidth: v.border === 'transparent' ? 0 : 0.5,
          borderColor: v.border,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 6,
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} size="small" />
      ) : (
        <>
          {icon ? <Icon as={icon} size={small ? 16 : 18} color={v.fg} /> : null}
          <Text style={[small ? type.buttonSmall : type.button, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

export const PrimaryButton = (p: Omit<React.ComponentProps<typeof Button>, 'variant' | 'small'>) => <Button {...p} />;
export const PillButton = (p: Omit<React.ComponentProps<typeof Button>, 'small'>) => <Button {...p} small />;

/** Sort / filter pill: solid tx when selected, hairline outline otherwise (Hot / New / Top). */
export function Chip({ label, selected, onPress, color, icon }: { label: string; selected?: boolean; onPress?: () => void; color?: string; icon?: LucideIcon }) {
  const fg = selected ? c.bg : color ?? c.tx;
  const content = (
    <>
      {icon ? <Icon as={icon} size={14} color={fg} /> : null}
      <Text style={[type.footnote, selected ? weight(500) : null, { color: fg }]}>{label}</Text>
    </>
  );
  const style = [styles.chip, selected && { backgroundColor: c.tx, borderWidth: 0 }];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <PressableScale
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      style={style}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      {content}
    </PressableScale>
  );
}

/** Geist Mono tag with a hairline border (POD, LEARNING, GROUP), or a soft filled tone for skills. */
export function Tag({ label, tone = 'grey', mono: isMono }: { label: string; tone?: 'grey' | 'blue' | 'green' | 'orange' | 'outline' | 'live'; mono?: boolean }) {
  if (tone === 'outline' || isMono) {
    return (
      <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}>
        <Text style={[type.monoSmall, { color: c.sub }]}>{label}</Text>
      </View>
    );
  }
  if (tone === 'live') {
    return (
      <View style={{ backgroundColor: sig.live, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
        <Text style={[type.monoSmall, { color: '#FFFFFF' }]}>{label}</Text>
      </View>
    );
  }
  const t = {
    grey: [c.s2, c.sub],
    blue: [c.acSoft, c.ac],
    green: [c.greenSoft, c.greenText],
    orange: [c.orangeSoft, c.orangeText],
  }[tone];
  return (
    <View style={{ backgroundColor: t[0], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text style={[type.caption, { color: t[1] }]}>{label}</Text>
    </View>
  );
}

/** Title with one Instrument Serif italic accent word: <AccentTitle text="Found your" accent="pod." />. */
export function AccentTitle({ text, accent, after, size: fs = 34, color = c.tx, accentColor }: { text: string; accent: string; after?: string; size?: number; color?: string; accentColor?: string }) {
  return (
    <Text style={{ color, fontSize: fs, lineHeight: fs * 1.12, letterSpacing: -fs * 0.04, ...weight(300) }} accessibilityRole="header">
      {text}{' '}
      <Text style={{ ...serifItalic, fontSize: fs * 1.08, letterSpacing: 0, color: accentColor ?? color }}>{accent}</Text>
      {after ?? ''}
    </Text>
  );
}

/** Logo "Rise": upvote chevron over a wave. Default is the WHITE version (white tile, violet arrow, ink wave).
 *  Paths are copied exactly from the logo pack in assets/brand/ (3-white, 1-violet, 2-dark). */
export function LogoMark({ size: s = 28, variant = 'light' }: { size?: number; variant?: 'violet' | 'dark' | 'light' | 'bare' }) {
  const bg = variant === 'violet' ? sig.violet : variant === 'dark' ? '#0B0A12' : variant === 'light' ? '#FFFFFF' : undefined;
  const chev = variant === 'light' ? sig.violet : variant === 'bare' ? c.tx : '#FFFFFF';
  const wave = variant === 'light' ? '#0B0A12' : sig.lime;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Shipyard logo">
    <Svg width={s} height={s} viewBox="0 0 100 100">
      {bg ? <Rect width={100} height={100} rx={22.5} fill={bg} stroke={variant === 'light' && scheme === 'light' ? 'rgba(0,0,0,0.12)' : undefined} strokeWidth={variant === 'light' && scheme === 'light' ? 1.5 : 0} /> : null}
      <Path d="M27 50 L50 27 L73 50" fill="none" stroke={chev} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M19 72 q7.75 -9 15.5 0 t15.5 0 t15.5 0 t15.5 0" fill="none" stroke={wave} strokeWidth={8} strokeLinecap="round" />
    </Svg>
    </View>
  );
}

/** The "shipyard" wordmark: Geist 500 + Instrument Serif italic "yard"; `mark` adds the Rise logo (lockup). */
export function Wordmark({ size: fs = 25, color = c.tx, mark = true }: { size?: number; color?: string; mark?: boolean }) {
  const text = (
    <Text style={{ color, fontSize: fs, letterSpacing: -1, ...weight(500) }} accessibilityLabel="Shipyard">
      ship<Text style={{ ...serifItalic, fontSize: fs * 1.16, letterSpacing: 0 }}>yard</Text>
    </Text>
  );
  if (!mark) return text;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: fs * 0.36 }}>
      <LogoMark size={fs * 1.3} />
      {text}
    </View>
  );
}

/** Geist Mono label (section labels, IDs, stats). */
export function MonoLabel({ children, color = c.sub, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.mono, { color }, style]}>{children}</Text>;
}

export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Wrap({ children, gap = 8 }: { children: React.ReactNode; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{children}</View>;
}

// ---------------------------------------------------------------- avatars
/** Drawn avatar (design pack) when we have one, otherwise a solid swatch with initials. Online = green dot. */
export function Avatar({
  name,
  color: _legacy,
  seed,
  userId,
  size: s = 40,
  onPress,
  ring,
  online,
  square,
}: {
  name: string;
  color?: string;
  seed?: string;
  userId?: string;
  size?: number;
  onPress?: () => void;
  ring?: boolean;
  online?: boolean;
  square?: boolean;
}) {
  const art = useAvatarSource(userId);
  const bg = swatchFor(seed ?? userId ?? name);
  const r = square ? s * 0.27 : s / 2;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const el = (
    <View>
      <View
        style={{
          width: s,
          height: s,
          borderRadius: r,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          borderWidth: ring ? Math.max(2, s / 24) : 0,
          borderColor: c.bg,
        }}
      >
        {art ? (
          <Image source={art} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Text style={{ color: '#FFFFFF', fontSize: s * 0.38, ...weight(500) }}>{initials}</Text>
        )}
      </View>
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: Math.max(10, s * 0.28),
            height: Math.max(10, s * 0.28),
            borderRadius: 99,
            backgroundColor: c.green,
            borderWidth: 3,
            borderColor: c.bgCard,
          }}
        />
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityLabel={`Open ${name}'s profile`}>
      {el}
    </Pressable>
  ) : (
    el
  );
}

/** Rounded-square group/squad/project tile: a solid swatch with initials (no emoji in the UI). */
export function EmojiTile({ emoji: _ignored, size: s = 44, seed, title, color }: { emoji?: string; size?: number; seed?: string; title?: string; color?: string }) {
  const label = title ?? seed ?? '?';
  const bg = color ?? swatchFor(seed ?? label);
  const fg = '#FFFFFF';
  const initials = label
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View style={{ width: s, height: s, borderRadius: s * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontSize: s * 0.36, ...weight(500) }}>{initials || '·'}</Text>
    </View>
  );
}
export const Tile = EmojiTile;

export function LevelBadge({ rep }: { rep: number }) {
  const l = levelFor(rep);
  return <Tag label={l.name} tone={rep >= 1000 ? 'green' : rep >= 250 ? 'blue' : 'grey'} />;
}

// ---------------------------------------------------------------- inputs and content
export function Input(props: TextInputProps & { label?: string }) {
  const { label, style, secureTextEntry, ...rest } = props;
  // Password fields get a show/hide eye (phone and web).
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <T variant="label">{label}</T> : null}
      {secureTextEntry ? (
        <View style={{ justifyContent: 'center' }}>
          <TextInput placeholderTextColor={c.textTertiary} style={[styles.input, { paddingRight: 46 }, style]} secureTextEntry={!shown} autoCorrect={false} autoCapitalize="none" {...rest} />
          <Pressable
            onPress={() => setShown((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            hitSlop={8}
            style={{ position: 'absolute', right: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={shown ? EyeOff : Eye} size={19} color={c.sub} />
          </Pressable>
        </View>
      ) : (
        <TextInput placeholderTextColor={c.textTertiary} style={[styles.input, style]} {...rest} />
      )}
    </View>
  );
}

export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const l = effectiveLang(code, lang);
  return (
    <View style={styles.code}>
      {l !== 'text' ? <Text style={[type.caption, { color: '#98989D', marginBottom: 4 }]}>{langLabel(l)}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text style={{ fontFamily: mono, color: c.codeText, fontSize: 13, lineHeight: 19 }} selectable>
          {highlightCode(code, l)}
        </Text>
      </ScrollView>
    </View>
  );
}

/** A titled section: header label above a white card (inset grouped style). */
export function Section({ title, action, children, flat }: { title: string; action?: React.ReactNode; children: React.ReactNode; flat?: boolean }) {
  const head = (
    <Row style={{ justifyContent: 'space-between', paddingHorizontal: flat ? 0 : 0 }}>
      <T variant="label">{title}</T>
      {action}
    </Row>
  );
  if (flat)
    return (
      <View style={{ gap: space.s }}>
        {head}
        {children}
      </View>
    );
  return (
    <View style={{ gap: 6 }}>
      <View style={{ paddingHorizontal: space.l }}>{head}</View>
      <View style={[styles.card, { gap: space.m }]}>{children}</View>
    </View>
  );
}

export function Empty({ icon, title, body }: { icon?: LucideIcon; emoji?: string; title: string; body?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: space.xl, gap: 6 }}>
      {icon ? <Icon as={icon} size={36} color={c.textTertiary} /> : null}
      <T variant="h3" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? <T variant="muted" style={{ textAlign: 'center' }}>{body}</T> : null}
    </View>
  );
}

export function ProgressBar({ value, color = c.tint }: { value: number; color?: string }) {
  return (
    <View style={{ height: 4, backgroundColor: c.bgFill, borderRadius: 2, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: 4, backgroundColor: color, borderRadius: 2 }} />
    </View>
  );
}

export function timeAgo(ts: number) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.floor(d / 7)}w`;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginHorizontal: -space.s },
  card: { backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: space.l, gap: space.s + 2, overflow: 'hidden' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    borderWidth: 0.5,
    borderColor: c.bd,
    backgroundColor: 'transparent',
  },
  input: {
    backgroundColor: c.s2,
    borderRadius: radius.input,
    color: c.tx,
    paddingHorizontal: 14,
    paddingVertical: 11,
    ...type.body,
  },
  code: { backgroundColor: c.codeBg, borderRadius: radius.tile, padding: space.m },
});

/** On the web, wraps sign-in fields in a real <form> so browsers and password managers can fill and save passwords.
 *  display:contents keeps the layout exactly as without it. Phones render the children unchanged. */
export function WebForm({ children, onSubmit }: { children: React.ReactNode; onSubmit?: () => void }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return React.createElement(
    'form',
    {
      style: { display: 'contents' },
      onSubmit: (e: { preventDefault: () => void }) => {
        e.preventDefault();
        onSubmit?.();
      },
    },
    children,
  );
}
