// Drawn badges (no emoji, no images): a shape per category, a solid fill per tier, a lucide glyph in the middle.
// Locked badges are a hairline outline with a faint glyph. BadgeGrid = shelf of badges; BadgeChip = compact inline badge.
import {
  Award,
  BadgeCheck,
  Briefcase,
  CalendarCheck,
  ClipboardCheck,
  Crown,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  GraduationCap,
  HandHelping,
  HeartHandshake,
  LucideIcon,
  PenLine,
  Presentation,
  Puzzle,
  Rocket,
  Shield,
  Star,
  ThumbsUp,
  Trophy,
  Users,
  Waves,
} from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { BadgeCategory, BadgeItem, Tier } from '../data/rewards';
import { haptic } from '../theme/haptics';
import { spring, useReducedMotion } from '../theme/motion';
import { c, mono, type } from '../theme/tokens';
import { TIER_COLOUR } from './Flair';
import { Icon } from './ui';

const ICONS: Record<string, LucideIcon> = {
  'pen-line': PenLine,
  'hand-helping': HandHelping,
  'heart-handshake': HeartHandshake,
  waves: Waves,
  shield: Shield,
  crown: Crown,
  trophy: Trophy,
  rocket: Rocket,
  users: Users,
  'thumbs-up': ThumbsUp,
  'clipboard-check': ClipboardCheck,
  gauge: Gauge,
  flame: Flame,
  'gamepad-2': Gamepad2,
  puzzle: Puzzle,
  presentation: Presentation,
  'graduation-cap': GraduationCap,
  star: Star,
  flag: Flag,
  'calendar-check': CalendarCheck,
  briefcase: Briefcase,
  'badge-check': BadgeCheck,
};

export const CATEGORY_LABEL: Record<BadgeCategory, string> = {
  community: 'Community',
  learning: 'Learning',
  building: 'Building',
  games: 'Games',
  streaks: 'Streaks',
  mentor: 'Mentors',
  ambassador: 'Ambassadors',
  hiring: 'Hiring',
};

/** Shape path in a 100 x 100 box for each category. */
function shapePath(cat: BadgeCategory) {
  const poly = (n: number, r: number, rot = -Math.PI / 2, r2?: number) =>
    'M' +
    Array.from({ length: r2 ? n * 2 : n }, (_, i) => {
      const t = rot + (i * Math.PI * 2) / (r2 ? n * 2 : n);
      const rr = r2 && i % 2 ? r2 : r;
      return `${50 + rr * Math.cos(t)} ${50 + rr * Math.sin(t)}`;
    }).join(' L') +
    ' Z';
  switch (cat) {
    case 'community':
      return 'M50 4 L90 18 V50 C90 74 72 89 50 96 C28 89 10 74 10 50 V18 Z'; // shield
    case 'building':
      return poly(6, 47, 0); // hexagon
    case 'games':
      return 'M50 3 L97 50 L50 97 L3 50 Z'; // diamond
    case 'streaks':
      return poly(8, 47, -Math.PI / 8); // octagon
    case 'mentor':
      return poly(12, 47, -Math.PI / 2, 40); // rosette
    case 'ambassador':
      return 'M12 6 H88 V82 L50 96 L12 82 Z'; // pennant
    case 'hiring':
      return 'M24 6 H76 Q94 6 94 24 V76 Q94 94 76 94 H24 Q6 94 6 76 V24 Q6 6 24 6 Z'; // rounded square
    case 'learning':
    default:
      return 'M50 4 A46 46 0 1 1 49.9 4 Z'; // circle
  }
}

function inkFor(tier: Tier) {
  return tier === 'gold' || tier === 'silver' ? '#0A0A0A' : '#FFFFFF';
}

/** The drawn badge. `celebrate` spins it in (badge earned). */
export function BadgeArt({
  icon,
  tier,
  category,
  earned,
  size = 56,
  celebrate,
}: {
  icon: string;
  tier: Tier;
  category: BadgeCategory;
  earned: boolean;
  size?: number;
  celebrate?: boolean;
}) {
  const reduced = useReducedMotion();
  const spin = useSharedValue(celebrate && !reduced ? 180 : 0);
  const scale = useSharedValue(celebrate ? 0.6 : 1);
  useEffect(() => {
    if (!celebrate) return;
    spin.set(withTiming(0, { duration: 650 }));
    scale.set(withSpring(1, spring.bouncy));
  }, [celebrate, spin, scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateY: `${spin.value}deg` }, { scale: scale.value }] }));
  const fill = TIER_COLOUR[tier];
  const d = shapePath(category);
  const G = ICONS[icon] ?? Award;
  return (
    <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, st]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        {earned ? (
          <>
            <Path d={d} fill={fill} />
            <Path d={d} fill="none" stroke={inkFor(tier) === '#FFFFFF' ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.22)'} strokeWidth={3} transform="translate(50 50) scale(0.84) translate(-50 -50)" />
          </>
        ) : (
          <Path d={d} fill={c.s2} stroke={c.faint} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="6 5" />
        )}
      </Svg>
      <Icon as={G} size={size * 0.38} color={earned ? inkFor(tier) : c.faint} />
    </Animated.View>
  );
}

/** Compact inline badge: art + name (profile shelf, lists). */
export function BadgeChip({ badge, onPress }: { badge: Pick<BadgeItem, 'name' | 'icon' | 'tier' | 'category'> & { earnedAt?: number | null }; onPress?: () => void }) {
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              haptic('tick');
              onPress();
            }
          : undefined
      }
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 0.5, borderColor: c.bd, borderRadius: 14, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, backgroundColor: c.s1 }}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${badge.name} badge`}
    >
      <BadgeArt icon={badge.icon} tier={badge.tier} category={badge.category} earned={badge.earnedAt !== null} size={28} />
      <Text style={[type.footnote, { color: c.tx }]} numberOfLines={1}>
        {badge.name}
      </Text>
    </Pressable>
  );
}

/** Shelf of badges: earned ones in colour, locked ones as outlines with progress. */
export function BadgeGrid({ items, onPress, size = 60, columns }: { items: BadgeItem[]; onPress?: (b: BadgeItem) => void; size?: number; columns?: number }) {
  const w = columns ? `${100 / columns}%` : size + 34;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
      {items.map((b) => {
        const earned = b.earnedAt != null;
        const pct = !earned && b.target ? Math.min(1, (b.current ?? 0) / b.target) : 0;
        return (
          <Pressable
            key={b.id}
            onPress={() => {
              haptic('tick');
              onPress?.(b);
            }}
            style={{ width: w as never, alignItems: 'center', paddingHorizontal: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`${b.name}. ${earned ? 'Earned' : `Locked. ${b.how}`}`}
          >
            <BadgeArt icon={b.icon} tier={b.tier} category={b.category} earned={earned} size={size} />
            <Text style={[type.caption, { color: earned ? c.tx : c.sub, marginTop: 6, textAlign: 'center' }]} numberOfLines={2}>
              {b.name}
            </Text>
            {!earned && b.target && b.target > 1 ? (
              <View style={{ width: size * 0.8, height: 3, borderRadius: 2, backgroundColor: c.s2, marginTop: 4, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(pct * 100)}%`, height: 3, backgroundColor: c.ac }} />
              </View>
            ) : null}
            {!earned && b.target && b.target > 1 ? (
              <Text style={{ fontFamily: mono, fontSize: 9, color: c.faint, marginTop: 2 }}>
                {b.current ?? 0}/{b.target}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
