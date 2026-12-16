// "Someone is typing" like Instagram / WhatsApp: the typer's avatar and a chat bubble with three bouncing dots.
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useStore } from '../data/store';
import { c, type } from '../theme/tokens';
import { Avatar } from './ui';

function Dot({ delay }: { delay: number }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.set(withDelay(delay, withRepeat(withSequence(withTiming(-4, { duration: 280 }), withTiming(0, { duration: 280 }), withTiming(0, { duration: 340 })), -1, false)));
    return () => cancelAnimation(y);
  }, [delay, reduced, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: 0.55 + (-y.value / 4) * 0.45 }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.sub }, st]} />;
}

export function TypingBubble({ userIds }: { userIds: string[] }) {
  const { state } = useStore();
  if (!userIds.length) return null;
  const names = userIds.map((u) => state.users[u]?.name.split(' ')[0] ?? 'Someone');
  const label = names.length === 1 ? `${names[0]} is typing` : names.length === 2 ? `${names[0]} and ${names[1]} are typing` : `${names[0]} and ${names.length - 1} others are typing`;
  const shown = userIds.slice(0, 3);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 14, paddingBottom: 6 }} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      <View style={{ flexDirection: 'row' }}>
        {shown.map((u, i) => (
          <View key={u} style={{ marginLeft: i ? -10 : 0, borderRadius: 15, borderWidth: 2, borderColor: c.bg }}>
            <Avatar name={state.users[u]?.name ?? '?'} userId={u} size={24} />
          </View>
        ))}
      </View>
      <View>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', height: 34, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: c.s2 }}>
          <Dot delay={0} />
          <Dot delay={150} />
          <Dot delay={300} />
        </View>
        <Text style={[type.caption, { color: c.sub, marginTop: 2, marginLeft: 4, fontSize: 11 }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}
