// Chat building blocks (docs/design/screens/Chat.dc.html): bubbles, code card, GOT HIRED card,
// voice notes, photos/videos/files, thread replies and the composer.
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { AlertCircle, Camera, FileText, Image as ImageIcon, Mic, Play, Pause, Plus, RotateCw, Send, Square, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { BOT } from '../data/seed';
import { effectiveLang, highlightCode, langLabel } from '../lib/code';
import { NewMessage, useStore } from '../data/store';
import type { MediaInfo, Message, MessageTag } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, mono, serifItalic, sig, type, weight } from '../theme/tokens';
import { AvatarWithFrame } from './Flair';
import { MediaViewer, openFile } from './MediaViewer';
import { SwipeToReply } from './SwipeToReply';
import { checkVideo, fitPhoto, LIMITS } from '../data/social';
import { Icon, MonoLabel, timeAgo } from './ui';
import { insertMention, MentionSuggestions, MentionText, useAllMention, useChatMemberIds } from './Mentions';
import { firstUrl, LinkPreview } from './LinkPreview';
import { isGiphyUrl } from '../data/gifs';

export const TAGS: { key: MessageTag | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'help', label: 'Help' },
  { key: 'win', label: 'Wins' },
  { key: 'meme', label: 'Memes' },
  { key: 'job', label: 'Jobs' },
  { key: 'collab', label: 'Collab' },
];
/** Quick reactions on long-press (Instagram-style). 'helpful' is extra in group chats: it earns the sender Rep. */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '🔥', '👍'];
/** Older word reactions, shown as emoji. */
const LEGACY: Record<string, string> = { same: '👍', lol: '😂', 'ship it': '🚀', cheer: '🎉', helpful: '✅' };
export const reactionLabel = (k: string) => LEGACY[k] ?? k;

export function dayLabel(ts: number) {
  const d = new Date(ts);
  const today = new Date();
  const yest = new Date(Date.now() - 86_400_000);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase();
  if (d.toDateString() === today.toDateString()) return `TODAY ${time}`;
  if (d.toDateString() === yest.toDateString()) return `YESTERDAY ${time}`;
  return `${d.toLocaleDateString([], { day: 'numeric', month: 'short' }).toUpperCase()} ${time}`;
}

function nameOf(state: ReturnType<typeof useStore>['state'], id: string) {
  if (id === 'bot') return BOT.name;
  if (id === state.meId) return 'you';
  return state.users[id]?.username ?? 'member';
}

// ---------------------------------------------------------------- pieces
export function CodeCard({ code, lang }: { code: string; lang?: string }) {
  const l = effectiveLang(code, lang);
  return (
    <View style={{ width: 240, maxWidth: '100%', borderRadius: 14, backgroundColor: '#0D0D10', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)', paddingTop: 10, paddingHorizontal: 12, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', gap: 5, marginBottom: 8, alignItems: 'center' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#3F3F46' }} />
        ))}
        {l !== 'text' ? <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: '#71717A', marginLeft: 'auto' }}>{langLabel(l).toUpperCase()}</Text> : null}
      </View>
      <Text style={{ fontFamily: mono, fontSize: 11, lineHeight: 18, color: '#E4E4E7' }} selectable>
        {highlightCode(code, l)}
      </Text>
    </View>
  );
}

/** GOT HIRED / win: the screen's one solid violet card. */
export function WinCard({ m, compact }: { m: Message; compact?: boolean }) {
  const { state, actions } = useStore();
  const who = nameOf(state, m.senderId);
  const cheers = m.reactions.cheer ?? [];
  const mine = cheers.includes(state.meId!);
  // One Instrument Serif italic word: the verb ("landed", "got", "signed"...).
  const words = m.body.split(' ');
  const vi = words.findIndex((w) => /^(landed|got|signed|cleared|shipped|joined|cracked|won|accepted)$/i.test(w));
  return (
    <View style={{ marginTop: compact ? 0 : 14, marginBottom: 8, borderRadius: 22, padding: 16, backgroundColor: sig.violet }}>
      <MonoLabel color="rgba(255,255,255,0.7)">Got hired</MonoLabel>
      <Text style={{ fontSize: 22, lineHeight: 26, letterSpacing: -0.6, color: '#FFFFFF', marginTop: 6, marginBottom: 12, ...weight(400) }}>
        {who === 'you' ? 'You' : who}{' '}
        {vi >= 0 ? (
          <>
            {words.slice(0, vi).join(' ')} <Text style={[serifItalic, { fontSize: 26 }]}>{words[vi]}</Text> {words.slice(vi + 1).join(' ')}
          </>
        ) : (
          m.body
        )}
      </Text>
      <Pressable
        onPress={() => {
          haptic(mine ? 'tick' : 'success');
          actions.reactMessage(m.id, 'cheer');
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: mine }}
        style={{ alignSelf: 'flex-start', height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: mine ? '#000000' : '#FFFFFF', justifyContent: 'center' }}
      >
        <Text style={[type.callout, weight(500), { color: mine ? '#FFFFFF' : '#000000' }]}>
          {mine ? 'Cheered' : 'Cheer'} · {cheers.length}
        </Text>
      </Pressable>
    </View>
  );
}

const WAVE = [6, 12, 18, 10, 20, 14, 8, 16, 20, 12, 6, 14, 18, 20, 10, 16, 8, 12, 16, 10];
function fmtSecs(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function useMediaUrl(media?: MediaInfo) {
  const { actions } = useStore();
  const [url, setUrl] = useState<string | null>(media?.once ? null : isGiphyUrl(media?.gif) ? media.gif : (media?.uri ?? null));
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A just-sent photo can take a moment to become readable: retry a few times instead of staying blank.
    const load = (attempt: number) =>
      actions
        .mediaUrl(media!)
        .catch(() => null)
        .then((u) => {
          if (!live) return;
          if (u) setUrl(u);
          else if (attempt < 5) timer = setTimeout(() => load(attempt + 1), 1500 * (attempt + 1));
        });
    if (media && !media.uri && !media.once && media.path) load(0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [media?.path, media?.uri, media?.once, actions]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}

function VoiceNote({ m, mine }: { m: Message; mine: boolean }) {
  const url = useMediaUrl(m.media);
  const player = useAudioPlayer(url ? { uri: url } : null);
  const status = useAudioPlayerStatus(player);
  const total = m.media?.durationMs ?? (status.duration ? status.duration * 1000 : 0);
  const pct = status.duration ? status.currentTime / status.duration : 0;
  const fg = mine ? c.bg : c.tx;
  const lit = Math.round(pct * WAVE.length);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        onPress={() => {
          haptic('tick');
          if (!url) return;
          if (status.playing) player.pause();
          else {
            if (status.didJustFinish || (status.duration && status.currentTime >= status.duration - 0.1)) player.seekTo(0);
            player.play();
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'}
        style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: fg, alignItems: 'center', justifyContent: 'center', opacity: url ? 1 : 0.5 }}
      >
        <Icon as={status.playing ? Pause : Play} size={13} color={mine ? c.tx : c.bg} fill={mine ? c.tx : c.bg} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 22 }}>
        {WAVE.map((h, i) => (
          <View key={i} style={{ width: 3, height: h, borderRadius: 2, backgroundColor: fg, opacity: i < Math.max(lit, status.playing ? 1 : 7) ? 1 : 0.45 }} />
        ))}
      </View>
      <Text style={[type.caption, { color: mine ? c.bg : c.sub }]}>{total ? fmtSecs(total) : m.body}</Text>
    </View>
  );
}

/** View once (Instagram-style): a chip instead of the photo. The recipient can open it a single time. */
function ViewOnce({ m, onLongPress }: { m: Message; onLongPress?: () => void }) {
  const { state, actions, showToast } = useStore();
  const media = m.media!;
  const mine = m.senderId === state.meId;
  const opened = (media.openedBy ?? []).length > 0;
  const openedByMe = !!state.meId && (media.openedBy ?? []).includes(state.meId);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = media.kind === 'video' ? 'Video' : 'Photo';
  const canOpen = !mine && !openedByMe && !media.uploading;
  const open = async () => {
    if (!canOpen || busy) return;
    setBusy(true);
    try {
      const u = await actions.openViewOnce(m);
      if (u) setUrl(u);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not open it');
    } finally {
      setBusy(false);
    }
  };
  const status = mine ? (opened ? 'Opened' : media.uploading ? 'Sending...' : 'Delivered') : openedByMe ? 'Opened' : 'Tap to view';
  return (
    <Pressable
      onPress={open}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`View once ${label.toLowerCase()}. ${status}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 22, backgroundColor: canOpen ? c.ac : c.s1, borderWidth: canOpen ? 0 : 0.5, borderColor: c.bd }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.6, borderColor: canOpen ? '#FFFFFF' : c.sub, borderStyle: opened || openedByMe ? 'dashed' : 'solid', alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={[type.caption, weight(600), { color: canOpen ? '#FFFFFF' : c.sub }]}>1</Text>}
      </View>
      <View>
        <Text style={[type.footnote, weight(600), { color: canOpen ? '#FFFFFF' : c.tx }]}>{label}</Text>
        <Text style={[type.caption, { color: canOpen ? 'rgba(255,255,255,0.85)' : c.sub }]}>{status}</Text>
      </View>
      {url && (media.kind === 'image' || media.kind === 'video') ? (
        <MediaViewer media={{ kind: media.kind, url, name: media.name, mime: media.mime }} onClose={() => setUrl(null)} />
      ) : null}
    </Pressable>
  );
}

function MediaView({ m, onLongPress }: { m: Message; onLongPress?: () => void }) {
  if (m.media?.once) return <ViewOnce m={m} onLongPress={onLongPress} />;
  return <MediaBody m={m} onLongPress={onLongPress} />;
}

function MediaBody({ m, onLongPress }: { m: Message; onLongPress?: () => void }) {
  const url = useMediaUrl(m.media);
  const media = m.media!;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const viewer = open && url && (media.kind === 'image' || media.kind === 'video') ? (
    <MediaViewer media={{ kind: media.kind, url, name: media.name, mime: media.mime }} onClose={() => setOpen(false)} />
  ) : null;
  if (media.kind === 'image') {
    const ratio = media.width && media.height ? media.width / media.height : 0.83;
    return (
      <Pressable onPress={() => url && setOpen(true)} onLongPress={onLongPress} delayLongPress={350} accessibilityLabel="Open photo">
        <Image
          source={url ? { uri: url } : undefined}
          style={{ width: 220, height: Math.min(300, 220 / ratio), borderRadius: 20, backgroundColor: c.s2 }}
          contentFit="cover"
          transition={150}
        />
        {viewer}
      </Pressable>
    );
  }
  const openIt = async () => {
    if (!url) return;
    if (media.kind === 'video') return setOpen(true);
    setBusy(true);
    try {
      await openFile(url, media.name ?? 'file', media.mime);
    } catch {
      // ignore: the member can retry
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      onPress={openIt}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={media.kind === 'video' ? 'Play video' : `Open ${media.name ?? 'file'}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 230, padding: 12, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: media.kind === 'video' ? sig.violet : c.s2, alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator color={c.tx} /> : <Icon as={media.kind === 'video' ? Play : FileText} size={18} color={media.kind === 'video' ? '#FFFFFF' : c.tx} fill={media.kind === 'video' ? '#FFFFFF' : undefined} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
          {media.name ?? (media.kind === 'video' ? 'Video' : 'File')}
        </Text>
        <Text style={[type.caption, { color: c.sub }]}>
          {media.kind === 'video' ? 'Video' : 'File'}
          {media.size ? ` · ${(media.size / 1024 / 1024).toFixed(1)} MB` : ''}
        </Text>
      </View>
      {viewer}
    </Pressable>
  );
}

// ---------------------------------------------------------------- one message
type Actions = ReturnType<typeof useStore>['actions'];
type ItemProps = {
  m: Message;
  prev?: Message;
  showReplies?: boolean;
  /** Swipe right to reply. */
  onReply?: (m: Message) => void;
  onLongPress: (m: Message) => void;
  onOpenThread?: (m: Message) => void;
};

/** One chat message. Reads the store, then hands plain props to a memoized row so a store change (a new message,
 *  someone's presence ping) only redraws the bubbles whose data actually changed. */
export function MessageItem({ m, prev, showReplies = true, onLongPress, onOpenThread, onReply }: ItemProps) {
  const { state, actions } = useStore();
  // Bubbles use most of a phone's width but cap like Instagram's on wide screens.
  const { width: winW } = useWindowDimensions();
  const meId = state.meId!;
  const conv = state.conversations.find((cv) => cv.id === m.conversationId);
  const sender = state.users[m.senderId];
  const replied = m.replyToId ? state.messages.find((x) => x.id === m.replyToId) : undefined;
  const role = conv?.captainIds.includes(m.senderId) ? 'captain' : sender?.isPoolMod && conv?.kind === 'pool' ? 'mod' : undefined;
  return (
    <MessageRow
      m={m}
      prev={prev}
      showReplies={showReplies}
      onLongPress={onLongPress}
      onOpenThread={onOpenThread}
      onReply={onReply}
      meId={meId}
      sender={sender}
      label={[sender?.username ?? nameOf(state, m.senderId), m.tag ?? role].filter(Boolean).join(' · ')}
      convKind={conv?.kind}
      replied={replied}
      repliedName={replied ? nameOf(state, replied.senderId) : ''}
      bubbleMax={Math.min(winW * 0.78, 560)}
      trusted={m.senderId === meId || !!state.users[meId]?.following.includes(m.senderId)}
      actions={actions}
    />
  );
}

const MessageRow = React.memo(function MessageRow({
  m,
  prev,
  showReplies,
  onLongPress,
  onOpenThread,
  onReply,
  meId,
  sender,
  label,
  convKind,
  replied,
  repliedName,
  bubbleMax,
  trusted,
  actions,
}: ItemProps & {
  meId: string;
  sender?: ReturnType<typeof useStore>['state']['users'][string];
  label: string;
  convKind?: string;
  replied?: Message;
  repliedName: string;
  bubbleMax: number;
  /** Sender is me or someone I follow: their links get a full preview. */
  trusted: boolean;
  actions: Actions;
}) {
  const mine = m.senderId === meId;
  const grouped = !!prev && prev.senderId === m.senderId && m.createdAt - prev.createdAt < 5 * 60_000 && prev.type !== 'system' && prev.type !== 'win';

  if (m.type === 'system' || m.type === 'welcome') {
    return (
      <View style={{ alignItems: 'center', marginVertical: 6 }}>
        <MentionText style={[type.caption, { color: c.sub, textAlign: 'center' }]} text={m.body} />
      </View>
    );
  }
  if (m.type === 'prompt') {
    return (
      <View style={{ marginVertical: 8, borderRadius: 18, padding: 14, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, gap: 4 }}>
        <MonoLabel>Daily prompt</MonoLabel>
        <MentionText style={[type.body, { color: c.tx }]} text={m.body} />
      </View>
    );
  }
  if (m.type === 'win') return <WinCard m={m} />;

  const reactions = Object.entries(m.reactions).filter(([k, v]) => v.length && k !== 'cheer' && k !== '');
  const edited = !!m.editedAt && !m.deletedAt;
  const isCard = m.type === 'code' || !!m.media;
  const linkUrl = !m.media && !m.deletedAt && m.type !== 'poll' && m.type !== 'voice' && m.type !== 'code' ? firstUrl(m.body) : null;
  const bubble = {
    backgroundColor: mine ? c.tx : c.s2,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: mine ? 20 : 6,
    borderBottomRightRadius: mine ? 6 : 20,
    paddingVertical: 9,
    paddingHorizontal: 14,
  };

  return (
    <SwipeToReply onReply={() => onReply?.(m)} enabled={!!onReply && !m.deletedAt}>
    <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 8, marginTop: grouped ? 3 : 8 }}>
      {!mine ? (
        <View style={{ width: 32 }}>
          {!grouped && sender ? <AvatarWithFrame name={sender.name} userId={sender.id} size={26} onPress={() => router.push(`/profile/${sender.id}`)} /> : null}
        </View>
      ) : null}
      <View style={{ maxWidth: bubbleMax, alignItems: mine ? 'flex-end' : 'flex-start' }}>
        {!mine && !grouped && convKind !== 'dm' ? <Text style={[type.caption, { color: c.sub, marginLeft: 12, marginBottom: 3 }]}>{label}</Text> : null}
        <Pressable
          onLongPress={() => {
            haptic('press');
            onLongPress(m);
          }}
          onPress={Platform.OS === 'web' ? () => onLongPress(m) : undefined}
          delayLongPress={280}
          accessibilityHint="Long press for actions"
          style={isCard ? { gap: 6 } : [bubble, { gap: 6 }]}
        >
          {replied ? (
            <View style={{ borderLeftWidth: 2, borderLeftColor: mine ? c.bg : c.ac, paddingLeft: 8, opacity: 0.8 }}>
              <Text style={[type.caption, { color: mine ? c.bg : c.sub }]} numberOfLines={2}>
                {repliedName}: {replied.body}
              </Text>
            </View>
          ) : null}
          {m.type === 'voice' ? (
            <View style={[bubble, { paddingVertical: 8, paddingHorizontal: 12 }]}>
              <VoiceNote m={m} mine={mine} />
            </View>
          ) : m.media ? (
            <MediaView m={m} onLongPress={() => { haptic('press'); onLongPress(m); }} />
          ) : m.type === 'code' && m.code ? (
            <>
              {m.body ? (
                <View style={bubble}>
                  <MentionText style={{ fontSize: 16, lineHeight: 21, color: mine ? c.bg : c.tx, ...weight(400) }} text={m.body} />
                </View>
              ) : null}
              <CodeCard code={m.code} lang={m.lang} />
            </>
          ) : m.type === 'poll' && m.poll ? (
            <Poll m={m} mine={mine} />
          ) : (
            <MentionText style={{ fontSize: 16, lineHeight: 21, color: mine ? c.bg : c.tx, ...weight(400) }} text={m.body} />
          )}
          {m.media && m.body && m.type !== 'voice' ? (
            <View style={bubble}>
              <MentionText style={{ fontSize: 16, lineHeight: 21, color: mine ? c.bg : c.tx }} text={m.body} />
              {edited ? <Text style={{ fontSize: 11, marginTop: 2, color: mine ? 'rgba(0,0,0,0.5)' : c.sub }}>Edited</Text> : null}
            </View>
          ) : null}
        </Pressable>
        {linkUrl ? <LinkPreview url={linkUrl} trusted={trusted} maxWidth={Math.min(bubbleMax, 300)} /> : null}
        {reactions.length ? (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: isCard ? -10 : 4, marginRight: isCard ? -6 : 0, flexWrap: 'wrap', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
            {reactions.map(([k, users]) => (
              <Pressable
                key={k}
                onPress={() => {
                  haptic('tick');
                  actions.reactMessage(m.id, k);
                }}
                style={{ backgroundColor: c.s1, borderWidth: 0.5, borderColor: users.includes(meId) ? c.ac : c.bd, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 }}
              >
                <Text style={[type.caption, { color: users.includes(meId) ? c.ac : c.tx }]}>
                  {reactionLabel(k)}{users.length > 1 ? ` ${users.length}` : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {m.media?.uploading ? <Text style={[type.caption, { color: c.sub, marginTop: 3 }]}>Uploading...</Text> : null}
        {m.failed ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' }}>
            <Icon as={AlertCircle} size={14} color={c.danger} />
            <Text style={[type.caption, { color: c.danger }]}>Not sent</Text>
            <Pressable onPress={() => actions.retryMessage(m.id)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon as={RotateCw} size={13} color={c.tx} />
              <Text style={[type.caption, { color: c.tx }]}>Retry</Text>
            </Pressable>
            <Pressable onPress={() => actions.discardMessage(m.id)} accessibilityRole="button">
              <Text style={[type.caption, { color: c.sub }]}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
        {showReplies && (m.replyCount ?? 0) > 0 ? (
          <Pressable onPress={() => onOpenThread?.(m)} hitSlop={6} accessibilityRole="button">
            <Text style={[type.caption, { color: c.ac, marginTop: 4, marginLeft: mine ? 0 : 12 }]}>
              {m.replyCount} {m.replyCount === 1 ? 'reply' : 'replies'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
    </SwipeToReply>
  );
});

function Poll({ m, mine }: { m: Message; mine: boolean }) {
  const { state, actions } = useStore();
  const total = m.poll!.options.reduce((a, o) => a + o.votes.length, 0);
  const fg = mine ? c.bg : c.tx;
  return (
    <View style={{ gap: 6, minWidth: 220 }}>
      <Text style={[type.bodyMedium, { color: fg }]}>{m.poll!.question}</Text>
      {m.poll!.options.map((o, i) => {
        const pct = total ? o.votes.length / total : 0;
        const voted = o.votes.includes(state.meId!);
        return (
          <Pressable
            key={i}
            onPress={() => {
              haptic('tick');
              actions.votePoll(m.id, i);
            }}
            style={{ borderRadius: 10, borderWidth: 0.5, borderColor: voted ? c.ac : mine ? 'rgba(127,127,127,0.4)' : c.bd, overflow: 'hidden' }}
          >
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.acSoft, transform: [{ scaleX: pct }], transformOrigin: 'left' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 8 }}>
              <Text style={[type.callout, { color: fg }]}>{o.text}</Text>
              <Text style={[type.caption, { color: fg }]}>{Math.round(pct * 100)}%</Text>
            </View>
          </Pressable>
        );
      })}
      <Text style={[type.caption, { color: mine ? c.bg : c.sub }]}>
        {total} vote{total === 1 ? '' : 's'}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- composer
/** The running "Recording 0:07" label. Polls the recorder only while it is on screen (during a recording), so the
 *  composer itself doesn't redraw five times a second. */
function RecordingTime({ recorder }: { recorder: ReturnType<typeof useAudioRecorder> }) {
  const rec = useAudioRecorderState(recorder, 250);
  return <Text style={[type.body, { color: c.tx }]}>Recording {fmtSecs(rec.durationMillis)}</Text>;
}

export function Composer({
  conversationId,
  placeholder,
  tag,
  parentId,
  replyTo,
  onClearReply,
  onMore,
  disabledReason,
  onTyping,
}: {
  conversationId: string;
  placeholder: string;
  tag?: MessageTag;
  parentId?: string;
  replyTo?: Message | null;
  onClearReply?: () => void;
  onMore?: () => void;
  disabledReason?: string | null;
  /** Called on each keystroke (for the typing indicator). */
  onTyping?: () => void;
}) {
  const { state, actions, showToast } = useStore();
  const [text, setText] = useState('');
  // Bumped after each send: a fresh TextInput drops whatever the keyboard was still composing (Android
  // keyboards otherwise put the sent words back, or leave them as invisible "ghost" text).
  const [inputKey, setInputKey] = useState(0);
  const [cursor, setCursor] = useState(0);
  const inputRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  // Typing "@" lists this chat's participants (WhatsApp-style); fetched from the server if the local copy is partial.
  const knownIds = React.useMemo(() => state.conversations.find((cv) => cv.id === conversationId)?.memberIds ?? [], [state.conversations, conversationId]);
  const memberIds = useChatMemberIds(conversationId, knownIds);
  const allMention = useAllMention(conversationId).info;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const canRecord = Platform.OS !== 'web';

  const [pending, setPending] = useState<MediaInfo | null>(null);
  const [once, setOnce] = useState(false);
  const send = (extra?: Partial<NewMessage>) => {
    const body = text.trim();
    if (!extra && pending) {
      extra = { type: pending.kind === 'video' ? 'video' : 'image', media: once ? { ...pending, once: true } : pending };
      setPending(null);
      setOnce(false);
    }
    if (!body && !extra) return;
    haptic('tap');
    actions.sendMessage(conversationId, { body, tag, parentId, replyToId: replyTo?.id, ...extra });
    setText('');
    setCursor(0);
    setInputKey((k) => k + 1);
    onClearReply?.();
  };

  const pick = async (camera: boolean) => {
    haptic('tick');
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: LIMITS.chatVideoSec };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const a0 = res.assets[0];
    const isVideo = a0.type === 'video';
    if (isVideo) {
      try {
        checkVideo(a0.duration, a0.fileSize, LIMITS.chatVideoSec);
      } catch (e) {
        showToast((e as Error).message);
        return;
      }
    }
    // Photos go out 1080 px wide (Instagram size), which keeps chat media small.
    const fit = isVideo ? null : await fitPhoto(a0.uri, a0.width, a0.height, a0.mimeType ?? 'image/jpeg');
    const a = fit?.resized ? { ...a0, uri: fit.uri, mimeType: fit.mime, width: fit.width ?? a0.width, height: fit.height ?? a0.height, fileSize: undefined, fileName: 'photo.jpg' } : a0;
    // Show a preview first: the member can add a caption, swap or remove it before sending.
    setPending({
        kind: isVideo ? 'video' : 'image',
        uri: a.uri,
        name: a.fileName ?? (isVideo ? 'video.mp4' : 'photo.jpg'),
        mime: a.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
        size: a.fileSize,
        width: a.width,
        height: a.height,
        durationMs: a.duration ?? undefined,
    });
  };

  const toggleRecord = async () => {
    if (!canRecord) return;
    if (!recording) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      haptic('press');
      setRecording(true);
      return;
    }
    const ms = recorder.getStatus().durationMillis;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setRecording(false);
    const uri = recorder.uri;
    if (!uri || ms < 700) return;
    haptic('success');
    actions.sendMessage(conversationId, {
      type: 'voice',
      body: fmtSecs(ms),
      tag,
      parentId,
      media: { kind: 'voice', uri, name: 'voice.m4a', mime: 'audio/mp4', durationMs: ms },
    });
  };

  if (disabledReason) {
    return (
      <View style={{ padding: 14, borderTopWidth: 0.5, borderTopColor: c.bd }}>
        <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>{disabledReason}</Text>
      </View>
    );
  }

  const hasText = !!text.trim() || !!pending;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, gap: 6 }}>
      <MentionSuggestions
        text={text}
        cursor={cursor}
        members={memberIds}
        allowAll={!!allMention?.canUse}
        onPick={(username) => {
          const next = insertMention(text, cursor, username);
          setText(next.text);
          setCursor(next.cursor);
          inputRef.current?.focus();
        }}
      />
      {replyTo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: c.s1 }}>
          <View style={{ width: 2, alignSelf: 'stretch', backgroundColor: c.ac, borderRadius: 1 }} />
          <Text style={[type.caption, { color: c.sub, flex: 1 }]} numberOfLines={1}>
            Replying to {nameOf(state, replyTo.senderId)}: {replyTo.body}
          </Text>
          <Pressable onPress={onClearReply} hitSlop={8} accessibilityLabel="Cancel reply">
            <Icon as={X} size={16} color={c.sub} />
          </Pressable>
        </View>
      ) : null}
      {pending ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
          <View style={{ width: 64, height: 64, borderRadius: 12, overflow: 'hidden', backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
            {pending.kind === 'image' ? <Image source={{ uri: pending.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Icon as={Play} size={22} color={c.tx} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[type.footnote, weight(500), { color: c.tx }]}>{pending.kind === 'video' ? 'Video ready to send' : 'Photo ready to send'}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{once ? 'View once: they can open it one time.' : 'Add a caption below, then tap send.'}</Text>
          </View>
          <Pressable
            onPress={() => { haptic('tick'); setOnce((v) => !v); }}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityState={{ checked: once }}
            accessibilityLabel="View once"
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: once ? c.ac : c.s2, borderWidth: 1.5, borderColor: once ? c.ac : c.sub, borderStyle: once ? 'solid' : 'dashed', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={[type.caption, weight(600), { color: once ? '#FFFFFF' : c.sub }]}>1</Text>
          </Pressable>
          <Pressable onPress={() => setPending(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove attachment" style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={X} size={16} color={c.tx} />
          </Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 23, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 6 }}>
          <Pressable
            onPress={() => pick(Platform.OS !== 'web')}
            accessibilityRole="button"
            accessibilityLabel={Platform.OS === 'web' ? 'Send a photo or video' : 'Camera'}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={Camera} size={18} color="#FFFFFF" />
          </Pressable>
          {recording ? (
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} />
              <RecordingTime recorder={recorder} />
            </View>
          ) : (
            <TextInput
              key={inputKey}
              ref={inputRef}
              autoFocus={inputKey > 0}
              value={text}
              onChangeText={(t) => {
                setText(t);
                if (t) onTyping?.();
                // Typing normally keeps the cursor at the end; onSelectionChange corrects it when editing mid-text.
                setCursor(t.length);
              }}
              onSelectionChange={(e) => setCursor(e.nativeEvent.selection.end)}
              placeholder={placeholder}
              placeholderTextColor={c.sub}
              accessibilityLabel={placeholder}
              multiline
              maxLength={4000}
              onKeyPress={(e) => {
                const ne = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
                  (e as unknown as { preventDefault: () => void }).preventDefault();
                  send();
                }
              }}
              style={[{ flex: 1, maxHeight: 120, color: c.tx, fontSize: 16, lineHeight: 21, paddingVertical: 11 }, weight(400)]}
            />
          )}
          {hasText ? null : (
            <>
              {canRecord ? (
                <Pressable onPress={toggleRecord} hitSlop={6} accessibilityRole="button" accessibilityLabel={recording ? 'Stop and send voice note' : 'Record a voice note'}>
                  <Icon as={recording ? Square : Mic} size={22} color={recording ? c.danger : c.tx} />
                </Pressable>
              ) : null}
              {!recording ? (
                <Pressable onPress={() => pick(false)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Photo library">
                  <Icon as={ImageIcon} size={22} color={c.tx} />
                </Pressable>
              ) : null}
              {!recording && onMore ? (
                <Pressable onPress={onMore} hitSlop={6} accessibilityRole="button" accessibilityLabel="More: code, poll, file, win" style={{ marginRight: 6 }}>
                  <Icon as={Plus} size={22} color={c.tx} />
                </Pressable>
              ) : (
                <View style={{ width: 2 }} />
              )}
            </>
          )}
        </View>
        {hasText ? (
          <Pressable
            onPress={() => send()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={Send} size={20} color={c.bg} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const BLOCKED_FILE = /\.(apk|aab|xapk|exe|msi|bat|cmd|com|scr|pif|ps1|vbs|vbe|wsf|hta|jar|dll|sh|html?|xhtml|svg|js|mjs)$/i;

export async function pickFile(): Promise<MediaInfo | null> {
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  // Same list the server refuses (migration 0092): apps, installers, scripts and web pages.
  if (BLOCKED_FILE.test(a.name)) throw new Error("For everyone's safety, apps, installers, scripts and web pages can't be sent in chat.");
  if ((a.size ?? 0) > 100 * 1024 * 1024) throw new Error('That file is over 100 MB.');
  return { kind: 'file', uri: a.uri, name: a.name, mime: a.mimeType ?? 'application/octet-stream', size: a.size };
}

export { timeAgo };
