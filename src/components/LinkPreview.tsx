// Link preview card under a chat message. Full previews (title, image) are fetched on the phone only for links you sent
// or that people you follow sent, so a stranger can't learn your IP by posting a tracking link. Others show the domain.
import { Image } from 'expo-image';
import { Link2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { loadPreview, URL_RE, type LinkPreview as LP } from '../data/growth';
import { c, type, weight } from '../theme/tokens';
import { Icon } from './ui';

export function firstUrl(text: string | undefined) {
  return text?.match(URL_RE)?.[0]?.replace(/[.,!?;:]+$/, '') ?? null;
}

export function LinkPreview({ url, trusted, maxWidth }: { url: string; trusted: boolean; maxWidth: number }) {
  const [p, setP] = useState<LP | null>(null);
  useEffect(() => {
    let live = true;
    loadPreview(url, trusted && Platform.OS !== 'web').then((x) => live && setP(x));
    return () => {
      live = false;
    };
  }, [url, trusted]);
  if (!p) return null;
  return (
    <Pressable
      onPress={() => Linking.openURL(url)}
      accessibilityRole="link"
      accessibilityLabel={`Open link: ${p.title ?? p.host}`}
      style={({ pressed }) => ({ marginTop: 4, width: maxWidth, maxWidth: '100%', borderRadius: 14, overflow: 'hidden', borderWidth: 0.5, borderColor: c.bd, backgroundColor: pressed ? c.s2 : c.s1 })}
    >
      {p.image ? <Image source={{ uri: p.image }} style={{ width: '100%', aspectRatio: 1.91 }} contentFit="cover" /> : null}
      <View style={{ padding: 10, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Icon as={Link2} size={12} color={c.sub} />
          <Text style={[type.caption, { color: c.sub, flex: 1 }]} numberOfLines={1}>
            {p.host}
          </Text>
        </View>
        {p.title ? (
          <Text style={[type.footnote, weight(600), { color: c.tx }]} numberOfLines={2}>
            {p.title}
          </Text>
        ) : null}
        {p.description ? (
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
            {p.description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
