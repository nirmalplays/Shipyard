// Public legal pages (Terms, Privacy, Community Guidelines). Readable without signing in.
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import React, { useRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LEGAL_VERSION } from '../data/legal';
import { c, type, weight } from '../theme/tokens';
import { Icon, MonoLabel, useWide, Wordmark } from './ui';

/** Contact + Grievance Officer. Change here when you have addresses on your own domain. */
export const CONTACT_EMAIL = 'shipyardcustomersupport@gmail.com';
export const GRIEVANCE_OFFICER = 'Nirmal, Founder, Shipyard';
export { LEGAL_VERSION };
export const LEGAL_UPDATED = '30 November 2026';

export type Section = { id: string; title: string; body: (string | string[])[] };

export function LegalPage({ title, kicker, intro, sections }: { title: string; kicker: string; intro: string; sections: Section[] }) {
  const wide = useWide();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<string, number>>({});
  const toc = (
    <View style={{ gap: 4 }}>
      <MonoLabel style={{ marginBottom: 6 }}>On this page</MonoLabel>
      {sections.map((s, i) => (
        <Pressable key={s.id} onPress={() => scroll.current?.scrollTo({ y: (offsets.current[s.id] ?? 0) - 12, animated: true })} accessibilityRole="link">
          <Text style={[type.footnote, { color: c.sub, paddingVertical: 3 }]}>
            {i + 1}. {s.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" style={{ width: 40, height: 44, justifyContent: 'center' }}>
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <Wordmark size={20} />
        <View style={{ width: 40 }} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row', width: '100%', maxWidth: 1120, alignSelf: 'center' }}>
        {wide ? <View style={{ width: 260, paddingTop: 32, paddingLeft: 20 }}>{toc}</View> : null}
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 28, maxWidth: 760 }}>
          <MonoLabel>
            {kicker} · Last updated {LEGAL_UPDATED}
          </MonoLabel>
          <Text style={{ fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: c.tx, marginTop: 8, ...weight(400) }} accessibilityRole="header">
            {title}
          </Text>
          <Text style={[type.body, { color: c.sub, marginTop: 12, lineHeight: 23 }]}>{intro}</Text>
          {!wide ? <View style={{ marginTop: 22, padding: 16, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd }}>{toc}</View> : null}
          {sections.map((s, i) => (
            <View key={s.id} onLayout={(e) => (offsets.current[s.id] = e.nativeEvent.layout.y)} style={{ marginTop: 30, gap: 10 }}>
              <Text style={[type.headline, { color: c.tx }]} accessibilityRole="header">
                {i + 1}. {s.title}
              </Text>
              {s.body.map((b, k) =>
                Array.isArray(b) ? (
                  <View key={k} style={{ gap: 6 }}>
                    {b.map((li) => (
                      <View key={li} style={{ flexDirection: 'row', gap: 10 }}>
                        <Text style={[type.body, { color: c.sub }]}>·</Text>
                        <Text style={[type.body, { color: c.tx, flex: 1, lineHeight: 23 }]}>{li}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text key={k} style={[type.body, { color: c.tx, lineHeight: 23 }]}>
                    {b}
                  </Text>
                ),
              )}
            </View>
          ))}
          <View style={{ marginTop: 40, paddingTop: 18, borderTopWidth: 0.5, borderTopColor: c.bd, gap: 4 }}>
            <Text style={[type.footnote, { color: c.sub }]}>Contact: {CONTACT_EMAIL}</Text>
            <Text style={[type.footnote, { color: c.sub }]}>Grievance Officer: {GRIEVANCE_OFFICER}</Text>
            <Text style={[type.footnote, { color: c.sub }]}>Version {LEGAL_VERSION}</Text>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
