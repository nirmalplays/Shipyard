// Admin: attach up to 4 photos or 1 video to an announcement or notification. Files upload when the admin publishes.
import { Image } from 'expo-image';
import { ImagePlus, Video, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Picked, pickMedia, uploadPostMedia } from '../../data/social';
import type { PostMedia } from '../../data/types';
import { c, type } from '../../theme/tokens';
import { Icon } from '../ui';

/** Uploads the picked files into the admin's own folder (the server checks that) and returns post-style media. */
export async function uploadAdminMedia(uid: string, files: Picked[]): Promise<PostMedia[] | null> {
  return files.length ? uploadPostMedia(uid, files) : null;
}

export function MediaPicker({ files, onChange, onError }: { files: Picked[]; onChange: (f: Picked[]) => void; onError: (m: string) => void }) {
  const add = async () => {
    try {
      const picked = await pickMedia({ multiple: true });
      if (!picked.length) return;
      const video = picked.find((f) => f.kind === 'video');
      onChange(video ? [video] : [...files.filter((f) => f.kind === 'image'), ...picked].slice(0, 4));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <View style={{ gap: 8 }}>
      {files.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {files.map((f) => (
            <View key={f.uri} style={{ width: 110, height: 110, borderRadius: 10, overflow: 'hidden', backgroundColor: c.s2, borderWidth: 0.5, borderColor: c.bd }}>
              {f.kind === 'image' ? (
                <Image source={{ uri: f.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Icon as={Video} size={22} color={c.tx} />
                  <Text style={[type.caption, { color: c.sub }]}>Video</Text>
                </View>
              )}
              <Pressable
                onPress={() => onChange(files.filter((x) => x.uri !== f.uri))}
                accessibilityLabel="Remove"
                style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={X} size={14} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <Pressable
        onPress={add}
        accessibilityRole="button"
        style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 0.5, borderColor: files.length ? c.ac : c.bd }}
      >
        <Icon as={ImagePlus} size={16} color={files.length ? c.ac : c.tx} />
        <Text style={[type.footnote, { color: files.length ? c.ac : c.tx }]}>{files.length ? `Change media · ${files.length}` : 'Add photos or a video'}</Text>
      </Pressable>
      <Text style={[type.caption, { color: c.sub }]}>Up to 4 photos, or 1 video (max 50 MB).</Text>
    </View>
  );
}
