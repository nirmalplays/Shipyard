// The Study Buddy entry card (top of Learn): you and a "?" partner on either side of a glowing book, joined by a
// dashed lime arc that a spark travels along. Lime pill CTA, NEW badge, weekly picks line.
import { router, useFocusEffect } from 'expo-router';
import { ArrowRight, BookOpen } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { loadChoseMe } from '../data/studyBuddy';
import { haptic } from '../theme/haptics';
import { c, mono, serifItalic, weight } from '../theme/tokens';
import { Avatar, Icon } from './ui';

const IW = 140;
const IH = 132;
// The arc from your avatar (bottom left) over the book to the "?" (top right).
const A = { x: 24, y: 106 };
const B = { x: 110, y: 34 };
const CP = { x: 26, y: 28 };
const ARC = `M ${A.x} ${A.y} Q ${CP.x} ${CP.y} ${B.x} ${B.y}`;
const at = (t: number) => {
  'worklet';
  const u = 1 - t;
  return { x: u * u * A.x + 2 * u * t * CP.x + t * t * B.x, y: u * u * A.y + 2 * u * t * CP.y + t * t * B.y };
};

export function StudyBuddyCard({ meId, meName, compact }: { meId: string; meName: string; compact?: boolean }) {
  const reduced = useReducedMotion();
  // People who chose you and are waiting for your answer: the card turns into a call to answer them.
  const [chose, setChose] = useState<{ id: string; name: string }[]>([]);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (meId) loadChoseMe(meId).then((r) => live && setChose(r)).catch(() => {});
      return () => {
        live = false;
      };
    }, [meId]),
  );
  const first = chose[0]?.name.split(' ')[0] ?? '';
  const spark = useSharedValue(0.5);
  const pulse = useSharedValue(0);
  const bob = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    spark.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1);
    pulse.value = withRepeat(withTiming(1, { duration: 2000, easing: Easing.out(Easing.quad) }), -1);
    bob.value = withRepeat(withSequence(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })), -1);
  }, [reduced, spark, pulse, bob]);
  const sparkStyle = useAnimatedStyle(() => {
    const p = at(spark.value);
    return { opacity: Math.sin(spark.value * Math.PI), transform: [{ translateX: p.x - 6 }, { translateY: p.y - 6 }] };
  });
  const ring = useAnimatedStyle(() => ({ opacity: 0.8 * (1 - pulse.value), transform: [{ scale: 0.7 + pulse.value * 0.9 }] }));
  const meBob = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * bob.value }] }));
  const themBob = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * (1 - bob.value) }] }));

  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        router.push('/study-buddy');
      }}
      accessibilityRole="button"
      accessibilityLabel={chose.length ? `${chose.length === 1 ? `${first} chose` : `${chose.length} people chose`} you as their study buddy. Open Study Buddy to answer.` : 'Study Buddy. Get matched with someone studying the same thing, new picks every Monday.'}
      style={({ pressed }) => ({ borderRadius: 26, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }], minHeight: compact ? 140 : 168, borderWidth: 1, borderColor: 'rgba(200,255,77,0.25)' })}
    >
      <Svg style={{ position: 'absolute' }} width="100%" height="100%">
        <Defs>
          <LinearGradient id="sbcard" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.s1} />
            <Stop offset="0.55" stopColor={c.s1} />
            <Stop offset="1" stopColor="#2A1F55" />
          </LinearGradient>
          <RadialGradient id="sbglow" cx="82%" cy="50%" r="45%">
            <Stop offset="0" stopColor={c.ac} stopOpacity="0.28" />
            <Stop offset="1" stopColor={c.ac} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sbcard)" />
        <Rect width="100%" height="100%" fill="url(#sbglow)" />
      </Svg>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 18, gap: 6 }}>
        <View style={{ flex: 1, gap: 7 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: c.ac }}>
              <Text style={[{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: '#FFFFFF' }, weight(600)]}>{chose.length ? `${chose.length} WAITING` : 'NEW'}</Text>
            </View>
            <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.2, color: 'rgba(255,255,255,0.8)' }}>{chose.length ? 'SOMEONE CHOSE YOU' : 'NEW PICKS EVERY DAY'}</Text>
          </View>
          {chose.length ? (
            <Text style={[{ fontSize: 24, lineHeight: 29, letterSpacing: -0.7, color: '#FFFFFF' }, weight(500)]}>
              {chose.length === 1 ? first : `${first} +${chose.length - 1}`} chose you as their <Text style={[serifItalic, { fontSize: 28, color: c.ac }]}>study buddy.</Text>
            </Text>
          ) : (
            <Text style={[{ fontSize: 26, lineHeight: 30, letterSpacing: -0.8, color: '#FFFFFF' }, weight(500)]}>
              Find your <Text style={[serifItalic, { fontSize: 31, color: c.ac }]}>study buddy.</Text>
            </Text>
          )}
          <Text style={{ fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.78)' }}>
            {chose.length ? 'Choose them back to pair up, or say not now. It is up to you.' : "Matched on what you study and when you're free."}
          </Text>
          <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, marginTop: 4, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.ac }}>
            <Text style={[{ fontSize: 14, color: '#FFFFFF' }, weight(600)]}>{chose.length ? 'See who chose you' : 'Start matching'}</Text>
            <Icon as={ArrowRight} size={15} color="#FFFFFF" />
          </View>
        </View>
        <View style={{ width: IW, height: IH }}>
          <Svg style={{ position: 'absolute' }} width={IW} height={IH}>
            <Path d={ARC} stroke={c.ac} strokeWidth={2} strokeDasharray="4 6" fill="none" opacity={0.75} strokeLinecap="round" />
            <Circle cx={18} cy={30} r={2.5} fill="#B9A8FF" opacity={0.8} />
            <Circle cx={124} cy={104} r={3} fill={c.ac} opacity={0.7} />
            <Circle cx={96} cy={118} r={2} fill="#FFFFFF" opacity={0.6} />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF', shadowColor: c.ac, shadowOpacity: 1, shadowRadius: 8 }, sparkStyle]} />
          {/* the book */}
          <View style={{ position: 'absolute', left: IW / 2 - 24, top: IH / 2 - 18, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={[{ position: 'absolute', width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: c.ac }, ring]} />
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center', shadowColor: c.ac, shadowOpacity: 0.9, shadowRadius: 14 }}>
              <Icon as={BookOpen} size={20} color="#FFFFFF" />
            </View>
          </View>
          <Animated.View style={[{ position: 'absolute', left: A.x - 24, top: A.y - 24, borderRadius: 26, borderWidth: 2.5, borderColor: '#FFFFFF' }, meBob]}>
            <Avatar name={meName} userId={meId} size={44} />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: B.x - 24, top: B.y - 24, width: 48, height: 48, borderRadius: 24, borderWidth: 2.5, borderColor: c.ac, borderStyle: 'dashed', backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }, themBob]}>
            {chose.length ? <Avatar name={chose[0].name} userId={chose[0].id} size={43} /> : <Text style={[serifItalic, { fontSize: 26, color: c.ac }]}>?</Text>}
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}
