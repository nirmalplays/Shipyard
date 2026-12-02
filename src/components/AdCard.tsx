// Sponsored and collab ads in the feed (0023 ad_campaigns, managed on the admin site). Always labelled "Sponsored".
// Counts one impression per member per day and clicks on the button.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { publicUrl } from '../data/social';
import { supabase } from '../lib/supabase';
import { c, mono, type, weight } from '../theme/tokens';
import { Avatar, Button } from './ui';

export interface Ad {
  id: string;
  advertiser: string;
  advertiser_url: string | null;
  partner_id: string | null;
  partner_username: string | null;
  partner_name: string | null;
  headline: string;
  body: string;
  media_path: string | null;
  cta_label: string;
  cta_url: string | null;
  every_n: number;
}

/** Active ads for me (targeting applied on the server). Empty when there are none. */
export function useAds(enabled: boolean): Ad[] {
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    supabase.rpc('ads_for_me').then(({ data }) => alive && setAds((data as Ad[]) ?? []));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return ads;
}

export function AdCard({ ad }: { ad: Ad }) {
  useEffect(() => {
    supabase.rpc('record_ad_event', { p_ad: ad.id, p_kind: 'view' }).then(() => {});
  }, [ad.id]);
  const open = () => {
    supabase.rpc('record_ad_event', { p_ad: ad.id, p_kind: 'click' }).then(() => {});
    const url = ad.cta_url ?? ad.advertiser_url;
    if (url) Linking.openURL(/^https?:\/\//.test(url) ? url : `https://${url}`);
  };
  const img = publicUrl(ad.media_path);
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[type.footnote, weight(600), { color: c.tx }]}>{ad.advertiser.slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
            {ad.advertiser}
            {ad.partner_username ? <Text style={[weight(400), { color: c.sub }]}> with </Text> : null}
            {ad.partner_username ? (
              <Text style={{ color: c.ac }} onPress={() => ad.partner_id && router.push(`/profile/${ad.partner_id}`)}>
                @{ad.partner_username}
              </Text>
            ) : null}
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: c.sub }}>SPONSORED</Text>
        </View>
        {ad.partner_id ? <Avatar name={ad.partner_name ?? ad.partner_username ?? '?'} userId={ad.partner_id} size={26} /> : null}
      </View>
      <Text style={[type.headline, { color: c.tx }]}>{ad.headline}</Text>
      {ad.body ? <Text style={[type.callout, { color: c.sub }]} numberOfLines={4}>{ad.body}</Text> : null}
      {img ? (
        <Pressable onPress={open} style={{ borderRadius: 14, overflow: 'hidden', aspectRatio: 1.6, backgroundColor: c.s2 }} accessibilityRole="link" accessibilityLabel={ad.headline}>
          <Image source={{ uri: img }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        </Pressable>
      ) : null}
      {ad.cta_url || ad.advertiser_url ? <Button title={ad.cta_label} small onPress={open} style={{ alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}
