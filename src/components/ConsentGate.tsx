// Asks signed-in members to review and accept the current Terms / Privacy Policy / Community Guidelines
// (existing accounts, and everyone again when LEGAL_VERSION changes). Hidden while they are reading those pages.
import { router, usePathname } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LEGAL_VERSION } from '../data/legal';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, serifItalic, type, weight } from '../theme/tokens';
import { Button, MonoLabel } from './ui';

export function ConsentGate() {
  const { mode, state, actions, auth, showToast } = useStore();
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const me = useMe();
  if (mode !== 'cloud' || !state?.onboarded || !me || me.termsVersion === LEGAL_VERSION) return null;
  if (['/terms', '/privacy', '/guidelines'].includes(path)) return null;
  const link = (label: string, href: string) => (
    <Pressable onPress={() => router.push(href as never)} accessibilityRole="link" style={{ paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: c.bd, flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={[type.body, { color: c.tx }]}>{label}</Text>
      <Text style={[type.body, { color: c.sub }]}>Read</Text>
    </Pressable>
  );
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 100 }}>
      <View style={{ width: '100%', maxWidth: 460, borderRadius: 28, backgroundColor: c.bg, borderWidth: 0.5, borderColor: c.bd, padding: 22, gap: 10 }} accessibilityViewIsModal>
        <MonoLabel>Updated {LEGAL_VERSION}</MonoLabel>
        <Text style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: c.tx, ...weight(400) }}>
          Before you <Text style={[serifItalic, { fontSize: 32 }]}>continue</Text>
        </Text>
        <Text style={[type.callout, { color: c.sub }]}>
          Please read how Shipyard works, what we do with your data, and the rules that keep this community safe. You need to accept them to keep using Shipyard.
        </Text>
        <View>
          {link('Terms of Service', '/terms')}
          {link('Privacy Policy', '/privacy')}
          {link('Community Guidelines', '/guidelines')}
        </View>
        <Button
          title="I've read and agree"
          loading={busy}
          style={{ marginTop: 8 }}
          onPress={async () => {
            setBusy(true);
            try {
              await actions.acceptTerms();
              haptic('success');
            } catch (e) {
              showToast(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        />
        <Pressable onPress={() => auth.signOut()} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={[type.footnote, { color: c.sub }]}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );
}
