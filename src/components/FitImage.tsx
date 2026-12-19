// A feed picture that is always shown whole: the frame takes the picture's own shape (within sensible limits), and a
// very tall or very wide one is fitted inside over a blurred copy of itself instead of being cut off.
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { View } from 'react-native';
import { c } from '../theme/tokens';

const MIN = 0.8; // tallest frame (4:5)
const MAX = 2.1; // widest frame
const known = new Map<string, number>(); // width / height once loaded, so a card never jumps twice

export function FitImage({ uri, width, height }: { uri: string; width?: number | null; height?: number | null }) {
  const [loaded, setLoaded] = useState<number | undefined>(known.get(uri));
  // Link previews are almost always 1.91:1, so that shape is held until the real size is known.
  const ratio = width && height ? width / height : (loaded ?? known.get(uri) ?? 1.91);
  const frame = Math.min(MAX, Math.max(MIN, ratio));
  const odd = Math.abs(frame - ratio) > 0.02;
  return (
    <View style={{ width: '100%', aspectRatio: frame, backgroundColor: c.s2, overflow: 'hidden' }}>
      {odd ? <Image source={{ uri }} blurRadius={30} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.5 }} contentFit="cover" accessible={false} /> : null}
      <Image
        source={{ uri }}
        style={{ width: '100%', height: '100%' }}
        contentFit="contain"
        transition={150}
        onLoad={(e) => {
          const { width: w, height: h } = e.source;
          if (!w || !h || known.get(uri) === w / h) return;
          known.set(uri, w / h);
          setLoaded(w / h);
        }}
      />
    </View>
  );
}
