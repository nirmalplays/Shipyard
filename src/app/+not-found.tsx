// Any link the app can't place (a notification tap during start-up, an old or empty "shipyard://" link) lands here.
// Never show a dead "Unmatched Route" page: send the member to the right screen instead.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useStore } from '../data/store';
import { c } from '../theme/tokens';

export default function NotFound() {
  const { state, mode } = useStore();
  const signedIn = mode === 'demo' || mode === 'cloud';
  const target = mode === 'signedOut' ? '/welcome' : signedIn ? (state?.onboarded ? '/' : '/onboarding') : null;
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => router.replace(target), 50);
    return () => clearTimeout(t);
  }, [target]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={c.sub} />
    </View>
  );
}
