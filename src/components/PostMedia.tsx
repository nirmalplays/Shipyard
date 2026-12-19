// Photos (1-4, grid) or one video on a post, from the public social-media bucket. Tap a photo to see it full screen.
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { publicUrl } from '../data/social';
import type { PostMedia } from '../data/types';
import { c } from '../theme/tokens';
import { FitImage } from './FitImage';
import { Icon } from './ui';

export function PostVideo({ uri, height = 320, autoPlay = false }: { uri: string; height?: number; autoPlay?: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    if (autoPlay) p.play();
  });
  return (
    <View style={{ height, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls />
    </View>
  );
}

export function PostMediaView({ media, compact }: { media: PostMedia[]; compact?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!media.length) return null;
  const first = media[0];
  if (first.kind === 'video') {
    const uri = publicUrl(first.path);
    return uri ? <PostVideo uri={uri} height={compact ? 220 : 320} /> : null;
  }
  const urls = media.map((m) => publicUrl(m.path)).filter(Boolean) as string[];
  const one = urls.length === 1;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, borderRadius: 16, overflow: 'hidden' }}>
        {one ? (
          <Pressable onPress={() => setOpen(urls[0])} style={{ width: '100%' }} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
            <FitImage uri={urls[0]} width={first.width} height={first.height} />
          </Pressable>
        ) : urls.map((u) => (
          <Pressable key={u} onPress={() => setOpen(u)} style={{ width: '49.4%', aspectRatio: 1, backgroundColor: c.s2 }} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
            <Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
          </Pressable>
        ))}
      </View>
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          {open ? <Image source={{ uri: open }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <Pressable onPress={() => setOpen(null)} accessibilityLabel="Close photo" style={{ position: 'absolute', top: 44, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={X} size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}
