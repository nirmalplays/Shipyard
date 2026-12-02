// Landing spot for the phone's Google sign-in link (shipyard://auth-callback). The store finishes the
// session from the link; this screen just waits, then moves on.
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useStore } from '../data/store';
import { c, type } from '../theme/tokens';

export default function AuthCallback() {
  const { mode, error } = useStore();
  useEffect(() => {
    if (mode === 'cloud' || mode === 'demo') router.replace('/');
    else if (mode === 'signedOut' && error) router.replace('/welcome');
  }, [mode, error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <ActivityIndicator color={c.sub} />
      <Text style={[type.footnote, { color: c.sub }]}>{error ?? 'Signing you in...'}</Text>
    </View>
  );
}
