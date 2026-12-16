// GIF picker sheet: trending first, search as you type. Tapping a GIF sends it.
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { searchGifs, type Gif } from '../data/gifs';
import { c, type, weight } from '../theme/tokens';
import { Sheet } from './Sheet';

export function GifPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (g: Gif) => void }) {
  const [q, setQ] = useState('');
  const [gifs, setGifs] = useState<Gif[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const cell = Math.floor((Math.min(width, 560) - 48) / 2);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    const t = setTimeout(() => {
      searchGifs(q)
        .then((g) => {
          if (!live) return;
          setGifs(g);
          setErr(null);
        })
        .catch((e) => live && setErr(e instanceof Error ? e.message : String(e)));
    }, q ? 350 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, visible]);

  return (
    <Sheet visible={visible} onClose={onClose} title="GIFs">
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search GIFs"
        placeholderTextColor={c.faint}
        autoCorrect={false}
        accessibilityLabel="Search GIFs"
        style={[type.body, { height: 42, borderRadius: 21, paddingHorizontal: 16, backgroundColor: c.s2, color: c.tx }]}
      />
      <ScrollView style={{ maxHeight: 420, marginTop: 10 }} keyboardShouldPersistTaps="handled">
        {err ? <Text style={[type.callout, { color: c.sub, padding: 8 }]}>{err}</Text> : null}
        {!gifs && !err ? <ActivityIndicator color={c.sub} style={{ marginTop: 20 }} /> : null}
        {gifs && !gifs.length ? <Text style={[type.callout, { color: c.sub, padding: 8 }]}>No GIFs found.</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(gifs ?? []).map((g) => (
            <Pressable key={g.id} onPress={() => onPick(g)} accessibilityRole="button" accessibilityLabel={g.title || 'GIF'}>
              <Image source={{ uri: g.preview }} style={{ width: cell, height: Math.min(cell * 1.3, (cell * g.height) / g.width), borderRadius: 12, backgroundColor: c.s2 }} contentFit="cover" autoplay />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <Text style={[type.caption, weight(600), { color: c.sub, textAlign: 'center', marginTop: 8 }]}>Powered by GIPHY</Text>
    </Sheet>
  );
}
