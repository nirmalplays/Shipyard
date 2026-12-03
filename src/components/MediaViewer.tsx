// In-app media viewer (pinch-to-zoom photos, video player) and "open this file with an app on my phone".
// Nothing here hands media to the browser: photos and videos stay in the app, files open in a device app.
import * as FS from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Share2, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, PanResponder, Platform, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type, weight } from '../theme/tokens';
import { Icon } from './ui';

export type ViewerMedia = { kind: 'image' | 'video'; url: string; name?: string; mime?: string };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type Touch = { pageX: number; pageY: number };
const dist = (t: Touch[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

/** Pinch / pan / double-tap state for one image. Kept outside React state: it changes on every touch move. */
function makeZoom(onZoom: (zoomed: boolean) => void) {
  const scale = new Animated.Value(1);
  const tx = new Animated.Value(0);
  const ty = new Animated.Value(0);
  const st = { s: 1, x: 0, y: 0, startS: 1, startX: 0, startY: 0, startD: 0, pinching: false, lastTap: 0 };
  const set = (s: number, x: number, y: number) => {
    st.s = s;
    st.x = x;
    st.y = y;
    scale.setValue(s);
    tx.setValue(x);
    ty.setValue(y);
  };
  const reset = () => {
    st.s = 1;
    st.x = 0;
    st.y = 0;
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      Animated.spring(tx, { toValue: 0, useNativeDriver: true }),
      Animated.spring(ty, { toValue: 0, useNativeDriver: true }),
    ]).start();
    onZoom(false);
  };
  const two = (e: { nativeEvent: { touches: readonly unknown[] } }) => e.nativeEvent.touches.length >= 2;
  const dragZoomed = (g: { dx: number; dy: number }) => st.s > 1.01 && Math.abs(g.dx) + Math.abs(g.dy) > 4;
  const end = () => {
    st.pinching = false;
    if (st.s <= 1.05) reset();
  };
  const pan = PanResponder.create({
    // Capture so a pinch wins over the tap zones on top; one finger only pans once zoomed in.
    onStartShouldSetPanResponderCapture: two,
    onMoveShouldSetPanResponderCapture: (e, g) => two(e) || dragZoomed(g),
    onStartShouldSetPanResponder: two,
    onMoveShouldSetPanResponder: (e, g) => two(e) || dragZoomed(g),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const t = e.nativeEvent.touches as unknown as Touch[];
      st.startS = st.s;
      st.startX = st.x;
      st.startY = st.y;
      st.pinching = t.length >= 2;
      st.startD = st.pinching ? dist(t) : 0;
      onZoom(true);
    },
    onPanResponderMove: (e, g) => {
      const t = e.nativeEvent.touches as unknown as Touch[];
      if (t.length >= 2) {
        if (!st.pinching) {
          st.pinching = true;
          st.startD = dist(t);
          st.startS = st.s;
        }
        set(clamp((st.startS * dist(t)) / Math.max(1, st.startD), 1, 4), st.x, st.y);
      } else if (st.s > 1.01) {
        set(st.s, st.startX + g.dx, st.startY + g.dy);
      }
    },
    onPanResponderRelease: end,
    onPanResponderTerminate: end,
  });
  const tap = () => {
    const now = Date.now();
    if (now - st.lastTap < 280) {
      st.lastTap = 0;
      if (st.s > 1.01) reset();
      else {
        Animated.spring(scale, { toValue: 2.5, useNativeDriver: true }).start();
        st.s = 2.5;
        onZoom(true);
      }
    } else st.lastTap = now;
  };
  return { scale, tx, ty, pan, tap };
}

/**
 * An image that zooms with two fingers (1x to 4x) and pans with one finger while zoomed. Without `children`,
 * double-tap toggles 2.5x. With `children` (stories pass their tap zones), those sit on top and get every
 * one-finger touch while the image is not zoomed; pinches are captured here first.
 * `onZoom(true)` fires while pinching or zoomed in, `onZoom(false)` once back to 1x.
 */
export function ZoomableImage({
  uri,
  style,
  contentFit = 'contain',
  onZoom,
  onLoad,
  children,
}: {
  uri: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: 'contain' | 'cover';
  onZoom?: (zoomed: boolean) => void;
  onLoad?: () => void;
  children?: React.ReactNode;
}) {
  const zoomRef = useRef(onZoom);
  useEffect(() => {
    zoomRef.current = onZoom;
  });
  // The ref is only read later, inside gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [z] = useState(() => makeZoom((on) => zoomRef.current?.(on)));
  const { scale, tx, ty, pan, tap } = z;

  return (
    <View style={[{ overflow: 'hidden' }, style]} {...pan.panHandlers}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }} pointerEvents="none">
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit={contentFit} transition={120} onLoad={onLoad} onError={onLoad} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>{children ?? <Pressable onPress={tap} style={{ flex: 1 }} accessibilityLabel="Double-tap to zoom" />}</View>
    </View>
  );
}

function VideoPane({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls allowsPictureInPicture={false} />;
}

/** Full-screen viewer for a photo or a video. */
export function MediaViewer({ media, onClose }: { media: ViewerMedia | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  return (
    <Modal visible={!!media} onRequestClose={onClose} animationType="fade" statusBarTranslucent transparent={false}>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {media ? media.kind === 'image' ? <ZoomableImage uri={media.url} style={{ flex: 1 }} /> : <VideoPane url={media.url} /> : null}
        <View style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={btn}>
            <Icon as={X} size={22} color="#FFFFFF" />
          </Pressable>
          {media && Platform.OS !== 'web' ? (
            <Pressable
              onPress={async () => {
                setBusy(true);
                try {
                  await shareFile(media.url, media.name ?? (media.kind === 'video' ? 'video.mp4' : 'photo.jpg'), media.mime);
                } finally {
                  setBusy(false);
                }
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Save or share"
              style={btn}
            >
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon as={Share2} size={20} color="#FFFFFF" />}
            </Pressable>
          ) : null}
        </View>
        {media?.kind === 'image' ? (
          <Text style={[type.caption, weight(500), { position: 'absolute', bottom: insets.bottom + 16, alignSelf: 'center', color: 'rgba(255,255,255,0.6)' }]}>
            Pinch to zoom
          </Text>
        ) : null}
      </View>
    </Modal>
  );
}
const btn: ViewStyle = { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' };

/** Downloads a remote file into the app cache (once) and returns its local file:// uri. */
async function toLocal(url: string, name: string): Promise<string> {
  if (!/^https?:/i.test(url)) return url;
  const dir = `${FS.cacheDirectory}open/`;
  await FS.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const safe = name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'file';
  const dest = `${dir}${safe}`;
  const info = await FS.getInfoAsync(dest);
  if (info.exists && (info.size ?? 0) > 0) return dest;
  const res = await FS.downloadAsync(url, dest);
  if (res.status >= 400) throw new Error(`Could not download the file (${res.status}).`);
  return res.uri;
}

/** Opens a file (PDF, doc, zip...) in an app on the device, not in the browser. */
export async function openFile(url: string, name: string, mime?: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
    return;
  }
  const local = await toLocal(url, name);
  if (Platform.OS === 'android') {
    try {
      const contentUri = await FS.getContentUriAsync(local);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: mime || 'application/octet-stream',
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      });
      return;
    } catch {
      // No app for this type: fall through to the share sheet so the member can pick one.
    }
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local, { mimeType: mime, dialogTitle: name });
}

/** Save/share a photo or video through the system share sheet. */
export async function shareFile(url: string, name: string, mime?: string): Promise<void> {
  const local = await toLocal(url, name);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local, { mimeType: mime, dialogTitle: name });
}

