// One-time Home card for members who haven't verified a skill yet. Dismissed for good with "Later"
// (stored on the device), and gone once they hold a certificate.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { BadgeCheck } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMyVerifiedCount } from '../lib/useVerified';
import { c, sig, type, weight } from '../theme/tokens';
import { Button, Icon } from './ui';

const KEY = 'sy.verifyCard.dismissed';
/** Set by onboarding when the new member chose "Take it right after setup". */
export const VERIFY_AFTER_KEY = 'sy.verifyAfterOnboarding';

export function VerifyCard() {
  const n = useMyVerifiedCount();
  const [hidden, setHidden] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(VERIFY_AFTER_KEY)
      .then((v) => {
        if (v !== '1') return;
        AsyncStorage.removeItem(VERIFY_AFTER_KEY).catch(() => undefined);
        if (live) router.push('/skill-check');
      })
      .catch(() => undefined);
    AsyncStorage.getItem(KEY)
      .then((v) => live && setHidden(v === '1'))
      .catch(() => live && setHidden(false));
    return () => {
      live = false;
    };
  }, []);
  if (n !== 0 || hidden !== false) return null;
  const later = () => {
    setHidden(true);
    AsyncStorage.setItem(KEY, '1').catch(() => undefined);
  };
  return (
    <View style={{ marginHorizontal: 14, marginTop: 8, marginBottom: 4, padding: 16, borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon as={BadgeCheck} size={18} color={sig.violet} />
        <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>Get your first verified skill</Text>
      </View>
      <Text style={[type.footnote, { color: c.sub }]}>
        One Skill Check (10 questions + 2 practical, about 20 min). Pass with 70% and you get a Verified badge on your profile, +100 Rep and a streak freeze. It
        also unlocks your job fit scores and the chance to mentor a Pod. Your % stays private unless you show it.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Button title="Take a Skill Check" small onPress={() => router.push('/skill-check')} />
        <Pressable onPress={later} hitSlop={8} accessibilityRole="button">
          <Text style={[type.caption, weight(500), { color: c.sub }]}>Later</Text>
        </Pressable>
      </View>
    </View>
  );
}
