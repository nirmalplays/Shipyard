// Phones: tells members when a newer app version is on the download site (version.json, written by
// scripts/build-website.mjs). Dismissing hides it for that version.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Download, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BINARY_VERSION, isNewer } from '../lib/runBridge';
import { sig, type, weight } from '../theme/tokens';
import { Icon } from './ui';

const SITE = 'https://shipyardapp.vercel.app';
const KEY = 'shipyard.updateDismissed';

export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState<{ version: string; url: string; note?: string } | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web' || !BINARY_VERSION) return;
    let live = true;
    (async () => {
      try {
        const r = await fetch(`${SITE}/version.json`, { cache: 'no-store' });
        const j = (await r.json()) as { version: string; url?: string; note?: string };
        if (!live || !j?.version || !isNewer(j.version, BINARY_VERSION)) return;
        if ((await AsyncStorage.getItem(KEY)) === j.version) return;
        setInfo({ version: j.version, url: j.url ?? `${SITE}/download.html`, note: j.note });
      } catch {}
    })();
    return () => {
      live = false;
    };
  }, []);
  if (!info) return null;
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, zIndex: 50, borderRadius: 18, backgroundColor: sig.violet, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]}>Shipyard {info.version} is out</Text>
        <Text style={[type.footnote, { color: 'rgba(255,255,255,0.85)' }]}>{info.note ?? 'Update to get the newest features.'}</Text>
      </View>
      <Pressable onPress={() => Linking.openURL(info.url)} accessibilityRole="link" style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon as={Download} size={15} color={sig.violet} />
        <Text style={[type.footnote, weight(600), { color: sig.violet }]}>Update</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          AsyncStorage.setItem(KEY, info.version).catch(() => {});
          setInfo(null);
        }}
        accessibilityLabel="Not now"
        hitSlop={10}
      >
        <Icon as={X} size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
