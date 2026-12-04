// Keyboard-avoiding wrapper. Android runs edge-to-edge, where the window is not resized for the keyboard and React
// Native's own KeyboardAvoidingView often misjudges the overlap (inputs ended up under the keyboard).
// This pads the bottom by exactly the part of the keyboard that overlaps this view: the real keyboard height (from
// react-native-keyboard-controller, frame by frame) minus the gap between the view's bottom and the screen's bottom
// (safe-area inset, tab bar...). Works for any keyboard height, including tall keyboards with suggestion bars.
import React, { useCallback, useRef } from 'react';
import { Dimensions, Platform, StyleProp, View, ViewStyle } from 'react-native';
import { KeyboardProvider, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

export function KAV({ style, children, offset = 0 }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; offset?: number }) {
  if (Platform.OS === 'web') return <View style={style}>{children}</View>;
  return (
    <NativeKAV style={style} offset={offset}>
      {children}
    </NativeKAV>
  );
}

function NativeKAV({ style, children, offset }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; offset: number }) {
  const { height } = useReanimatedKeyboardAnimation(); // 0 when closed, -keyboardHeight when open
  const gap = useSharedValue(0);
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const measure = useCallback(() => {
    ref.current?.measureInWindow((_x, y, _w, h) => {
      const screenH = Dimensions.get('screen').height;
      gap.set(Math.max(0, screenH - (y + h)));
    });
  }, [gap]);
  const pad = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, -height.value - gap.value + offset) }));
  return (
    <Animated.View ref={ref as never} onLayout={measure} style={[style, pad]}>
      {children}
    </Animated.View>
  );
}

export function KeyboardRoot({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      {children}
    </KeyboardProvider>
  );
}
