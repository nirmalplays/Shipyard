import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { haptic } from '../theme/haptics';
import { c, iconStroke, radius, type, weight } from '../theme/tokens';

export interface SheetOption {
  label: string;
  /** A lucide icon. Strings (old emoji icons) are ignored: no emoji in the app UI. */
  icon?: LucideIcon | string;
  destructive?: boolean;
  onPress: () => void;
}

/** Cross-platform bottom sheet. Alert.alert has no buttons on web, so menus use this. */
export function Sheet({
  visible,
  onClose,
  title,
  options,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  options?: SheetOption[];
  children?: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.wrap}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.grip} />
            {title ? <Text style={styles.title}>{title}</Text> : null}
            <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">
              {children}
              {options?.map((o) => {
                const I = typeof o.icon === 'string' ? undefined : o.icon;
                const color = o.destructive ? c.danger : c.tx;
                return (
                  <Pressable
                    key={o.label}
                    onPress={() => {
                      haptic(o.destructive ? 'warning' : 'tick');
                      onClose();
                      o.onPress();
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.option, pressed && { backgroundColor: c.s2 }]}
                  >
                    {I ? <I size={20} color={color} strokeWidth={iconStroke} /> : null}
                    <Text style={[type.body, { color }]}>{o.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

export const REPORT_REASONS = ['Spam or scam', 'Harassment or hate', 'Inappropriate content', 'Impersonation', 'Something else'];

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
  wrap: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheet: {
    backgroundColor: c.s1,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    borderWidth: 0.5,
    borderColor: c.bd,
    padding: 16,
    paddingBottom: 30,
    gap: 6,
  },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.s2, marginBottom: 8 },
  title: { color: c.tx, fontSize: 17, lineHeight: 22, ...weight(500), marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 8, borderRadius: 12 },
});
