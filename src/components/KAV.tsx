// Keyboard-avoiding wrapper. Android runs edge-to-edge, where the window is not resized for the keyboard and React
// Native's own KeyboardAvoidingView often misjudges the overlap (inputs ended up under the keyboard).
// react-native-keyboard-controller reads the real keyboard insets, also inside Modals.
import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { KeyboardAvoidingView, KeyboardProvider } from 'react-native-keyboard-controller';

export function KAV({ style, children, offset = 0 }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; offset?: number }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={style} keyboardVerticalOffset={offset}>
      {children}
    </KeyboardAvoidingView>
  );
}

export function KeyboardRoot({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      {children}
    </KeyboardProvider>
  );
}
