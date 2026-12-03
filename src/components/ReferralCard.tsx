// Everyone's personal referral link. 50 sign-ups from it = verified Campus Ambassador for your college, automatically.
import { router } from 'expo-router';
import { Copy, Share2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';
import { loadMyReferral, MyReferral } from '../data/rewards';
import { useMe, useStore } from '../data/store';
import { PUBLIC_SITE } from '../lib/site';
import { haptic } from '../theme/haptics';
import { c, mono, type, weight } from '../theme/tokens';
import { Icon } from './ui';
import { MARK_COLOURS, VerifiedMark } from './VerifiedMark';

export const referralUrl = (code: string) => `${PUBLIC_SITE}/welcome?invite=${code}`;

export function ReferralCard({ compact }: { compact?: boolean }) {
  const { mode, showToast } = useStore();
  const me = useMe();
  const [r, setR] = useState<MyReferral | null>(null);
  useEffect(() => {
    if (mode !== 'cloud') return;
    loadMyReferral().then(setR).catch(() => {});
  }, [mode]);
  if (!r) return null;
  const url = referralUrl(r.code);
  const pct = Math.min(1, r.count / r.goal);
  const [a, b] = MARK_COLOURS.ambassador;
  const share = async () => {
    haptic('tick');
    try {
      await Share.share({ message: `Join me on Shipyard, where students build, learn and get hired together: ${url}`, url });
    } catch {}
  };
  const copy = async () => {
    // Web: copy to the clipboard. Phone: the share sheet has Copy built in.
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
      haptic('success');
      showToast('Link copied');
    } else share();
  };
  return (
    <View style={{ borderRadius: 20, padding: 16, gap: 12, backgroundColor: c.s1, borderWidth: 1, borderColor: a + '55' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <VerifiedMark kind="ambassador" size={18} />
        <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>{r.ambassador ? 'Your ambassador link' : 'Bring your college'}</Text>
        <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }}>
          {r.count}/{r.goal}
        </Text>
      </View>
      {!compact ? (
        <Text style={[type.footnote, { color: c.sub }]}>
          {r.ambassador
            ? 'Every sign-up from your link counts toward your ambassador tier.'
            : `When 50 people join with your link, you become the verified Campus Ambassador${me.college ? ` for ${me.college}` : ''}: the mark on your name, the badge and 50 invite codes a season.`}
        </Text>
      ) : null}
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.s2, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(3, pct * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: pct >= 1 ? b : a }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel="Copy your link" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.s2 }}>
          <Text style={{ fontFamily: mono, fontSize: 12, color: c.tx, flex: 1 }} numberOfLines={1}>
            {url.replace(/^https?:\/\//, '')}
          </Text>
          <Icon as={Copy} size={15} color={c.sub} />
        </Pressable>
        <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Share your link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, borderRadius: 12, paddingHorizontal: 14, backgroundColor: c.tx }}>
          <Icon as={Share2} size={15} color={c.bg} />
          <Text style={[type.footnote, weight(600), { color: c.bg }]}>Share</Text>
        </Pressable>
      </View>
      {!me.college ? (
        <Text onPress={() => router.push('/edit-profile')} style={[type.caption, { color: c.ac }]}>
          Add your college so it shows on your ambassador mark →
        </Text>
      ) : null}
    </View>
  );
}
