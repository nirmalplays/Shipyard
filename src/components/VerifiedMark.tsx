// The Shipyard verified mark: a rounded hexagon "seal" with a check, coloured by role. Shown after a member's name;
// the profile also shows the label (e.g. "Campus Ambassador · RIT Chennai").
import React, { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { type, weight } from '../theme/tokens';

export const MARK_COLOURS: Record<string, [string, string]> = {
  team: ['#C6F432', '#7C5CFF'],
  ambassador: ['#FFC24A', '#A855F7'],
  partner: ['#FF9F43', '#F43F5E'],
  verified: ['#38BDF8', '#3B5BFF'],
  mentor: ['#34D399', '#0EA5E9'],
  moderator: ['#94A3B8', '#475569'],
  creator: ['#F472B6', '#8B5CF6'],
};

// Rounded hexagon, flat top, in a 24 box.
const HEX = 'M9.4 2.2Q12 0.8 14.6 2.2L19.7 5.1Q22.3 6.6 22.3 9.6V14.4Q22.3 17.4 19.7 18.9L14.6 21.8Q12 23.2 9.4 21.8L4.3 18.9Q1.7 17.4 1.7 14.4V9.6Q1.7 6.6 4.3 5.1Z';

export function VerifiedMark({ kind, size = 16 }: { kind?: string | null; size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!kind) return null;
  const [a, b] = MARK_COLOURS[kind] ?? MARK_COLOURS.verified;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel={`${kind === 'team' ? 'Shipyard team' : kind} verified`}>
      <Defs>
        <LinearGradient id={`vm${id}`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
      </Defs>
      <Path d={HEX} fill={`url(#vm${id})`} />
      <Path d="M6.2 6.8Q8 4.6 11 4.2" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1.3} strokeLinecap="round" fill="none" />
      <Path d="M7.4 12.3L10.6 15.4L16.8 8.9" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/** Profile line under the name: mark + "Campus Ambassador · College". */
export function VerifiedLine({ kind, label, color }: { kind?: string | null; label?: string | null; color: string }) {
  if (!kind || !label) return null;
  const [a] = MARK_COLOURS[kind] ?? MARK_COLOURS.verified;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: a + '66', backgroundColor: a + '1A' }}>
      <VerifiedMark kind={kind} size={14} />
      <Text style={[type.caption, weight(600), { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
