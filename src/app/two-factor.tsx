// Settings > Two-factor authentication (authenticator app codes). The logic lives in components/TwoFactor.
import React from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KAV } from '../components/KAV';
import { TwoFactorSettings } from '../components/TwoFactor';
import { Header } from '../components/ui';
import { c } from '../theme/tokens';

export default function TwoFactorScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <Header title="Two-factor authentication" back />
      <KAV style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 520, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <TwoFactorSettings />
        </ScrollView>
      </KAV>
    </SafeAreaView>
  );
}
