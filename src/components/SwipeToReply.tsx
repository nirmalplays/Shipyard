// Swipe a chat message right to reply (WhatsApp / Instagram style). Built on PanResponder so it needs no gesture root
// and works on phones and the web; vertical scrolling in the list is untouched.
import { Reply } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { haptic } from '../theme/haptics';
import { c } from '../theme/tokens';
import { Icon } from './ui';

const TRIGGER = 64;
const MAX = 96;

export function SwipeToReply({ onReply, enabled = true, children }: { onReply: () => void; enabled?: boolean; children: React.ReactNode }) {
  const [x] = useState(() => new Animated.Value(0));
  const armed = useRef(false);
  const replyRef = useRef(onReply);
  useEffect(() => {
    replyRef.current = onReply;
  });
  const pan = useMemo(
    () =>
      // The handlers read refs only while a finger is moving, never during render.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => enabled && g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
        onMoveShouldSetPanResponderCapture: (_, g) => enabled && g.dx > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
        onPanResponderMove: (_, g) => {
          const d = Math.max(0, Math.min(MAX, g.dx * 0.8));
          x.setValue(d);
          if (d >= TRIGGER && !armed.current) {
            armed.current = true;
            haptic('tick');
          } else if (d < TRIGGER && armed.current) armed.current = false;
        },
        onPanResponderRelease: () => {
          if (armed.current) replyRef.current();
          armed.current = false;
          Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        },
        onPanResponderTerminate: () => {
          armed.current = false;
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [enabled, x],
  );
  const iconOpacity = x.interpolate({ inputRange: [0, TRIGGER], outputRange: [0, 1], extrapolate: 'clamp' });
  const iconScale = x.interpolate({ inputRange: [0, TRIGGER, MAX], outputRange: [0.6, 1, 1.1], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.View style={{ position: 'absolute', left: 6, top: 0, bottom: 0, justifyContent: 'center', opacity: iconOpacity, transform: [{ scale: iconScale }] }} pointerEvents="none">
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon as={Reply} size={16} color={c.tx} />
        </View>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
