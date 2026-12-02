import React, { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, Text, View } from 'react-native';

const PIECES = ['🎉', '🎊', '✨', '🚀', '🔥', '💜', '⭐'];

/** Fires a confetti burst whenever `trigger` changes (PRD: Celebrations). */
export function Confetti({ trigger }: { trigger: number }) {
  const [burst, setBurst] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setBurst((b) => b + 1);
  }, [trigger]);
  if (!burst) return null;
  return <Burst key={burst} onDone={() => setBurst(0)} />;
}

function Burst({ onDone }: { onDone: () => void }) {
  const [{ pieces, height }] = useState(() => {
    const win = Dimensions.get('window');
    return {
      height: win.height,
      pieces: Array.from({ length: 36 }, (_, i) => ({
        x: Math.random() * win.width,
        drift: (Math.random() - 0.5) * 160,
        delay: Math.random() * 400,
        emoji: PIECES[i % PIECES.length],
        v: new Animated.Value(0),
      })),
    };
  });
  useEffect(() => {
    Animated.parallel(
      pieces.map((p) =>
        Animated.timing(p.v, {
          toValue: 1,
          duration: 1800,
          delay: p.delay,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ).start(onDone);
  }, [pieces, onDone]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: p.x,
            top: -30,
            opacity: p.v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.8] }) },
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.drift * 3}deg`] }) },
            ],
          }}
        >
          <Text style={{ fontSize: 24 }}>{p.emoji}</Text>
        </Animated.View>
      ))}
    </View>
  );
}
