import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../data/store';

/** App-wide toast, e.g. when the server refuses a message (content filter, rate limit). */
export function Toast() {
  const { toast, dismissToast } = useStore();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 90, alignItems: 'center', paddingHorizontal: 16 }}>
      <Pressable
        onPress={dismissToast}
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          maxWidth: 520,
          backgroundColor: '#1D2226',
          borderRadius: 10,
          paddingVertical: 12,
          paddingHorizontal: 16,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 10,
          elevation: 6,
        }}
      >
        <Ionicons name="alert-circle" size={20} color="#FCA5A5" />
        <Text style={{ color: '#fff', fontSize: 14, flexShrink: 1 }}>{toast}</Text>
      </Pressable>
    </View>
  );
}
