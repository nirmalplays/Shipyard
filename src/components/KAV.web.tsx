// Web: the browser handles the on-screen keyboard, so these are plain wrappers.
import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

export function KAV({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; offset?: number }) {
  return <View style={style}>{children}</View>;
}

export function KeyboardRoot({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
