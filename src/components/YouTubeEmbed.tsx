// A shared YouTube video on a post: thumbnail with a play button, tap to play inline (official embed player, so the
// creator keeps the view). Web uses an iframe; native uses a WebView page with a real origin (YouTube's embed player
// refuses to play in a bare WebView without one).
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { c, type, weight } from '../theme/tokens';

const ORIGIN = 'https://shipyard-orcin.vercel.app';

/** The 11-character video id in a YouTube watch / short / youtu.be link, or null. */
export function youTubeId(url?: string | null) {
  const m = url?.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function YouTubeEmbed({ id, title, credit, thumb }: { id: string; title?: string | null; credit?: string | null; thumb?: string | null }) {
  const [playing, setPlaying] = useState(false);
  const src = `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(ORIGIN)}`;
  const player = !playing ? null : Platform.OS === 'web' ? (
    React.createElement('iframe', {
      src,
      title: title ?? 'YouTube video',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowFullScreen: true,
      style: { width: '100%', height: '100%', border: 0, display: 'block' },
    })
  ) : (
    <WebView
      source={{
        html: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#000;height:100%}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`,
        baseUrl: ORIGIN,
      }}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      style={{ flex: 1, backgroundColor: '#000' }}
    />
  );
  return (
    <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 16, overflow: 'hidden', backgroundColor: c.s1 }}>
      <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' }}>
        {player ?? (
          <Pressable onPress={() => setPlaying(true)} accessibilityRole="button" accessibilityLabel={`Play video${title ? ': ' + title : ''}`} style={{ flex: 1 }}>
            <Image source={{ uri: thumb ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 64, height: 44, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={22} height={22} viewBox="0 0 24 24">
                  <Path d="M8 5v14l11-7z" fill="#FFFFFF" />
                </Svg>
              </View>
            </View>
          </Pressable>
        )}
      </View>
      <Pressable onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${id}`)} style={{ padding: 12, gap: 3 }} accessibilityRole="link">
        {title ? (
          <Text style={[type.footnote, weight(600), { color: c.tx }]} numberOfLines={2}>
            {title}
          </Text>
        ) : null}
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          {credit ? `via ${credit}` : 'YouTube'}
        </Text>
      </Pressable>
    </View>
  );
}
