// Profile photo preview: shows the picked photo as it will appear (round), and only uploads when the member taps
// "Upload". Replaces the system crop screen (its button said "Crop" and uploaded straight away).
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import React, { useState } from 'react';
import { Modal, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Picked } from '../data/social';
import { c, type, weight } from '../theme/tokens';
import { Button } from './ui';

/** Centre-crops to a square and shrinks to 640 px so avatars are small and sharp. */
export async function squareAvatar(f: Picked): Promise<Picked> {
  if (Platform.OS === 'web' || !f.width || !f.height) return f;
  const side = Math.min(f.width, f.height);
  const ctx = ImageManipulator.manipulate(f.uri)
    .crop({ originX: Math.floor((f.width - side) / 2), originY: Math.floor((f.height - side) / 2), width: side, height: side })
    .resize({ width: Math.min(640, side), height: Math.min(640, side) });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { ...f, uri: out.uri, width: out.width, height: out.height, mime: 'image/jpeg', size: undefined, name: `${Date.now()}-avatar.jpg` };
}

export function PhotoPreview({
  file,
  onUpload,
  onPickAgain,
  onCancel,
}: {
  file: Picked | null;
  onUpload: (f: Picked) => Promise<void>;
  onPickAgain: () => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal visible={!!file} animationType="slide" onRequestClose={onCancel}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, gap: 20, justifyContent: 'center' }}>
        <Text style={[type.title, weight(600), { color: c.tx, textAlign: 'center' }]}>Your new profile photo</Text>
        <View style={{ alignItems: 'center', gap: 16 }}>
          {file ? (
            <Image source={{ uri: file.uri }} style={{ width: 240, height: 240, borderRadius: 120, backgroundColor: c.s2 }} contentFit="cover" />
          ) : null}
          <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>This is how it will look. It is centred and cropped to a circle.</Text>
        </View>
        <View style={{ gap: 10 }}>
          <Button
            title="Upload"
            loading={busy}
            onPress={async () => {
              if (!file) return;
              setBusy(true);
              try {
                await onUpload(file);
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button title="Choose another" variant="secondary" disabled={busy} onPress={onPickAgain} />
          <Button title="Cancel" variant="ghost" disabled={busy} onPress={onCancel} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
