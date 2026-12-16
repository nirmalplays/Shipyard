// Create a post: pick a Harbor (or your profile), title, body, then code / link / question / win.
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { CalendarClock, Camera, ChevronDown, Code2, FileText, HelpCircle, ImagePlus, Link2, Rocket, Trash2, Trophy, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KAV } from '../components/KAV';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, Icon, MonoLabel, Tile } from '../components/ui';
import { WinComposer } from '../components/WinComposer';
import { LIMITS, Picked, pickMedia, uploadPostMedia } from '../data/social';
import { detectLang, Lang, LANGS, langLabel } from '../lib/code';
import { useMe, useStore } from '../data/store';
import type { PostMedia, PostType } from '../data/types';
import { deleteDraft, loadDrafts, saveDraft, type Draft } from '../data/growth';
import { haptic } from '../theme/haptics';
import { c, mono, type, weight } from '../theme/tokens';
import { insertMention, MentionSuggestions } from '../components/Mentions';

const TOOLS: { t: PostType | 'win'; icon: typeof Code2; label: string }[] = [
  { t: 'question', icon: HelpCircle, label: 'Question' },
  { t: 'code', icon: Code2, label: 'Code' },
  { t: 'link', icon: Link2, label: 'Link' },
  { t: 'shiplog', icon: Rocket, label: 'Ship log' },
  { t: 'win', icon: Trophy, label: 'Win' },
];

export default function Compose() {
  const params = useLocalSearchParams<{ thread?: string; drafts?: string }>();
  const { state, actions, mode, showToast } = useStore();
  const me = useMe();
  const [files, setFiles] = useState<Picked[]>([]);
  const [uploading, setUploading] = useState(false);
  const joined = state.threads.filter((t) => t.joined);
  const [threadId, setThreadId] = useState<string | null>(params.thread ?? joined[0]?.id ?? null);
  const [kind, setKind] = useState<PostType>('text');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [bodyCursor, setBodyCursor] = useState(0);
  const [extra, setExtra] = useState('');
  const [win, setWin] = useState(false);
  const [pick, setPick] = useState(false);
  const [mediaMenu, setMediaMenu] = useState(false);
  const [lang, setLang] = useState<Lang | 'auto'>('auto');
  // Drafts + scheduling (cloud only). draftMedia = already-uploaded media from a reopened draft.
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftMedia, setDraftMedia] = useState<PostMedia[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(!!params.drafts);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('18:00');
  const [now, setNow] = useState(() => Date.now());
  const cloud = mode === 'cloud';
  const refreshDrafts = () => {
    if (cloud) loadDrafts().then(setDrafts).catch(() => {});
  };
  useEffect(refreshDrafts, [cloud]);
  const autoLang = detectLang(extra);
  const thread = state.threads.find((t) => t.id === threadId);
  const needsExtra = kind === 'code' || kind === 'link';
  const hasMedia = files.length > 0 || draftMedia.length > 0;
  const canPost = !uploading && (title.trim().length >= 3 || (hasMedia && !needsExtra)) && (!needsExtra || extra.trim().length > 0);
  const addMedia = async (camera = false) => {
    setMediaMenu(false);
    if (mode !== 'cloud') return showToast('Photos and videos need a real account.');
    try {
      const picked = await pickMedia({ multiple: !camera, camera });
      if (!picked.length) return;
      const video = picked.find((f) => f.kind === 'video');
      setFiles(video ? [video] : [...files.filter((f) => f.kind === 'image'), ...picked].slice(0, LIMITS.photosPerPost));
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  /** Uploads picked files (plus media already on a reopened draft). false = failed (toast shown). */
  const uploadAll = async (): Promise<PostMedia[] | false> => {
    if (!files.length) return draftMedia;
    setUploading(true);
    try {
      const up = await uploadPostMedia(me.id, files);
      return [...draftMedia, ...up];
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setUploading(false);
    }
  };
  const payload = (media: PostMedia[]) => ({
    type: kind,
    title: title.trim() || null,
    body: body.trim(),
    thread_id: threadId,
    media,
    code: kind === 'code' ? extra : null,
    lang: kind === 'code' ? (lang === 'auto' ? autoLang : lang) : null,
    link: kind === 'link' && extra.trim() ? (/^https?:\/\//.test(extra.trim()) ? extra.trim() : `https://${extra.trim()}`) : null,
  });
  const keep = async (at: Date | null) => {
    if (!cloud) return showToast('Drafts need a real account.');
    if (!title.trim() && !body.trim() && !hasMedia && !extra.trim()) return showToast('Write something first.');
    if (at && !canPost) return showToast('Add a title (3+ characters) before scheduling.');
    const media = await uploadAll();
    if (media === false) return;
    try {
      const id = await saveDraft(payload(media), at, draftId ?? undefined);
      haptic('success');
      setDraftId(id);
      setDraftMedia(media);
      setFiles([]);
      setScheduleOpen(false);
      refreshDrafts();
      if (at) {
        showToast(`Scheduled for ${at.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`);
        close();
      } else showToast('Draft saved.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const openDraft = (d: Draft) => {
    const p = d.payload as Record<string, unknown>;
    setDraftId(d.id);
    setKind(((p.type as PostType) || 'text'));
    setTitle(String(p.title ?? ''));
    setBody(String(p.body ?? ''));
    setExtra(String(p.code ?? p.link ?? ''));
    if (typeof p.thread_id === 'string' && state.threads.some((t) => t.id === p.thread_id)) setThreadId(p.thread_id);
    setDraftMedia(Array.isArray(p.media) ? (p.media as PostMedia[]) : []);
    setFiles([]);
    setDraftsOpen(false);
  };
  const scheduleAt = () => {
    const [h, m] = time.split(':').map(Number);
    const d = new Date(now);
    d.setDate(d.getDate() + day);
    d.setHours(h, m, 0, 0);
    return d;
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const submit = async () => {
    if (!canPost) {
      haptic('warning');
      return;
    }
    const media = await uploadAll();
    if (media === false) return;
    haptic('success');
    if (draftId) deleteDraft(draftId).catch(() => {});
    actions.createPost({
      type: kind,
      title: title.trim() || undefined,
      body: body.trim(),
      threadId: threadId ?? undefined,
      media: media.length ? media : undefined,
      ...(kind === 'code' ? { code: extra, lang: lang === 'auto' ? autoLang : lang } : {}),
      ...(kind === 'link' ? { link: /^https?:\/\//.test(extra.trim()) ? extra.trim() : `https://${extra.trim()}` } : {}),
    });
    if (threadId) router.replace(`/thread/${threadId}`);
    else router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <KAV style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, height: 56, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close" style={{ width: 40, height: 44, justifyContent: 'center' }}>
            <Icon as={X} size={24} color={c.tx} />
          </Pressable>
          <Text style={[type.navTitle, { color: c.tx }]}>{draftId ? 'Draft' : 'New post'}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {cloud ? (
              <Pressable onPress={() => { refreshDrafts(); setDraftsOpen(true); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Drafts, ${drafts.length}`} style={{ height: 36, paddingHorizontal: 10, justifyContent: 'center' }}>
                <Text style={[type.footnote, weight(500), { color: c.sub }]}>Drafts{drafts.length ? ` ${drafts.length}` : ''}</Text>
              </Pressable>
            ) : null}
            <Button title={uploading ? 'Uploading' : 'Post'} small loading={uploading} disabled={!canPost} onPress={submit} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, width: '100%', maxWidth: 1040, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => setPick(true)}
            accessibilityRole="button"
            accessibilityLabel="Choose where to post"
            style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, paddingLeft: 4, paddingRight: 12, borderRadius: 19, backgroundColor: c.s2 }}
          >
            {thread ? <Tile seed={thread.id} title={thread.name} size={30} /> : <Avatar name={me.name} userId={me.id} size={30} />}
            <Text style={[type.callout, weight(500), { color: c.tx }]}>{thread ? `t/${thread.name}` : 'Your profile'}</Text>
            <Icon as={ChevronDown} size={16} color={c.sub} />
          </Pressable>
          <TextInput
            value={title}
            onChangeText={setTitle}
            autoFocus
            maxLength={300}
            placeholder={kind === 'question' ? 'Ask a clear question' : kind === 'shiplog' ? 'What did you ship?' : 'Title'}
            placeholderTextColor={c.faint}
            accessibilityLabel="Title"
            style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: c.tx, ...weight(500), paddingVertical: 4 }}
            multiline
          />
          <TextInput
            value={body}
            onChangeText={(t) => {
              setBody(t);
              setBodyCursor(t.length);
            }}
            onSelectionChange={(e) => setBodyCursor(e.nativeEvent.selection.end)}
            multiline
            placeholder="Body text (optional). Type @ to mention someone"
            placeholderTextColor={c.faint}
            accessibilityLabel="Body"
            style={[type.body, { minHeight: 120, color: c.tx, textAlignVertical: 'top' }]}
          />
          <MentionSuggestions
            text={body}
            cursor={bodyCursor}
            onPick={(username) => {
              const next = insertMention(body, bodyCursor, username);
              setBody(next.text);
              setBodyCursor(next.cursor);
            }}
          />
          {kind === 'code' ? (
            <TextInput
              value={extra}
              onChangeText={setExtra}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Paste code"
              placeholderTextColor="#71717A"
              style={{ minHeight: 140, fontFamily: mono, fontSize: 13, backgroundColor: '#0D0D10', color: '#E4E4E7', borderRadius: 14, padding: 14, textAlignVertical: 'top' }}
            />
          ) : null}
          {kind === 'code' ? (
            <View style={{ gap: 6 }}>
              <MonoLabel>Language</MonoLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
                {[{ key: 'auto' as const, label: autoLang === 'text' ? 'Auto' : `Auto · ${langLabel(autoLang)}` }, ...LANGS].map((l) => {
                  const on = lang === l.key;
                  return (
                    <Pressable key={l.key} onPress={() => { haptic('tick'); setLang(l.key); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: 0.5, borderColor: on ? c.tx : c.bd }}>
                      <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{l.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          {files.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {files.map((f) => (
                <View key={f.uri} style={{ width: 96, height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: c.s2 }}>
                  {f.kind === 'image' ? <Image source={{ uri: f.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><MonoLabel>VIDEO</MonoLabel></View>}
                  <Pressable onPress={() => setFiles(files.filter((x) => x.uri !== f.uri))} accessibilityLabel="Remove" style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon as={X} size={14} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          {kind === 'link' ? (
            <TextInput
              value={extra}
              onChangeText={setExtra}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https://"
              placeholderTextColor={c.faint}
              style={[type.body, { borderWidth: 0.5, borderColor: c.bd, borderRadius: 14, padding: 14, color: c.tx }]}
            />
          ) : null}
        </ScrollView>
        <View style={{ borderTopWidth: 0.5, borderTopColor: c.bd, paddingVertical: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
            <Pressable onPress={() => setMediaMenu(true)} accessibilityRole="button" accessibilityLabel="Add photos or a video" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 0.5, borderColor: files.length ? c.ac : c.bd }}>
              <Icon as={ImagePlus} size={16} color={files.length ? c.ac : c.tx} />
              <Text style={[type.footnote, { color: files.length ? c.ac : c.tx }]}>{hasMedia ? `Media · ${files.length + draftMedia.length}` : 'Photo / video'}</Text>
            </Pressable>
            {cloud ? (
              <>
                <Pressable onPress={() => keep(null)} disabled={uploading} accessibilityRole="button" accessibilityLabel="Save draft" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd }}>
                  <Icon as={FileText} size={16} color={c.tx} />
                  <Text style={[type.footnote, { color: c.tx }]}>Save draft</Text>
                </Pressable>
                <Pressable onPress={() => { setNow(Date.now()); setScheduleOpen(true); }} disabled={uploading} accessibilityRole="button" accessibilityLabel="Schedule post" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd }}>
                  <Icon as={CalendarClock} size={16} color={c.tx} />
                  <Text style={[type.footnote, { color: c.tx }]}>Schedule</Text>
                </Pressable>
              </>
            ) : null}
            {TOOLS.map((tool) => {
              const on = kind === tool.t;
              return (
                <Pressable
                  key={tool.t}
                  onPress={() => {
                    haptic('tick');
                    if (tool.t === 'win') setWin(true);
                    else setKind(on ? 'text' : (tool.t as PostType));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: on ? c.tx : 'transparent', borderWidth: 0.5, borderColor: on ? c.tx : c.bd }}
                >
                  <Icon as={tool.icon} size={16} color={on ? c.bg : c.tx} />
                  <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{tool.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </KAV>

      <Sheet visible={pick} onClose={() => setPick(false)} title="Post to">
        <Pressable onPress={() => { setThreadId(null); setPick(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <Avatar name={me.name} userId={me.id} size={34} />
          <Text style={[type.body, { color: c.tx }]}>Your profile</Text>
        </Pressable>
        <MonoLabel style={{ marginTop: 8, marginBottom: 4 }}>Your threads</MonoLabel>
        {joined.map((t) => (
          <Pressable key={t.id} onPress={() => { setThreadId(t.id); setPick(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <Tile seed={t.id} title={t.name} size={34} />
            <Text style={[type.body, { color: c.tx, flex: 1 }]}>t/{t.name}</Text>
            {t.id === threadId ? <MonoLabel>Selected</MonoLabel> : null}
          </Pressable>
        ))}
        {!joined.length ? <Text style={[type.callout, { color: c.sub }]}>Join a Harbor to post in it.</Text> : null}
      </Sheet>
      <Sheet visible={mediaMenu} onClose={() => setMediaMenu(false)} title="Add media">
        <Pressable onPress={() => addMedia(true)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
          <Icon as={Camera} size={20} color={c.tx} />
          <Text style={[type.body, { color: c.tx }]}>Take a photo or video</Text>
        </Pressable>
        <Pressable onPress={() => addMedia(false)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
          <Icon as={ImagePlus} size={20} color={c.tx} />
          <Text style={[type.body, { color: c.tx }]}>Choose from gallery</Text>
        </Pressable>
      </Sheet>
      <Sheet visible={draftsOpen} onClose={() => setDraftsOpen(false)} title="Drafts and scheduled">
        {!drafts.length ? <Text style={[type.callout, { color: c.sub }]}>No drafts yet. Tap Save draft while writing to keep a post for later.</Text> : null}
        {drafts.map((d) => {
          const p = d.payload as Record<string, unknown>;
          const label = String(p.title || p.body || 'Untitled').slice(0, 80);
          return (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <Pressable onPress={() => openDraft(d)} accessibilityRole="button" style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.callout, weight(500), { color: c.tx }]} numberOfLines={1}>{label}</Text>
                <Text style={[type.caption, { color: d.status === 'failed' ? c.danger : d.status === 'scheduled' ? c.ac : c.sub }]} numberOfLines={1}>
                  {d.status === 'scheduled' && d.publish_at
                    ? `Scheduled · ${new Date(d.publish_at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
                    : d.status === 'failed'
                      ? `Couldn't post: ${d.error ?? 'unknown error'}`
                      : `Draft · edited ${new Date(d.updated_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  try {
                    await deleteDraft(d.id);
                    if (d.id === draftId) setDraftId(null);
                    refreshDrafts();
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : String(e));
                  }
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Delete draft"
                style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={Trash2} size={18} color={c.sub} />
              </Pressable>
            </View>
          );
        })}
      </Sheet>
      <Sheet visible={scheduleOpen} onClose={() => setScheduleOpen(false)} title="Schedule post">
        <MonoLabel>Day</MonoLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 8 }}>
          {Array.from({ length: 14 }).map((_, i) => {
            const on = day === i;
            const d = new Date(now);
            d.setDate(d.getDate() + i);
            return (
              <Pressable key={i} onPress={() => { haptic('tick'); setDay(i); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}>
                <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <MonoLabel style={{ marginTop: 6 }}>Time</MonoLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 8 }}>
          {['08:00', '09:00', '10:00', '12:00', '13:00', '15:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00'].map((t) => {
            const on = time === t;
            const [h] = t.split(':').map(Number);
            return (
              <Pressable key={t} onPress={() => { haptic('tick'); setTime(t); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 34, minWidth: 68, paddingHorizontal: 10, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}>
                <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{h === 12 ? '12 pm' : h > 12 ? `${h - 12} pm` : `${h} am`}</Text>
              </Pressable>
            );
          })}
        </View>
        {(() => {
          const at = scheduleAt();
          const soon = at.getTime() < now + 5 * 60_000;
          return (
            <View style={{ gap: 8, marginTop: 6 }}>
              <Text style={[type.callout, { color: soon ? c.danger : c.sub }]}>
                {soon ? 'Pick a time at least 5 minutes from now.' : `Goes out ${at.toLocaleString([], { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. You'll get a notification when it's live.`}
              </Text>
              <Button title="Schedule" disabled={soon || uploading} loading={uploading} onPress={() => keep(at)} />
            </View>
          );
        })()}
      </Sheet>
      <WinComposer
        visible={win}
        onClose={() => setWin(false)}
        onSend={(t, b) => {
          actions.postWin(t, b);
          router.replace('/');
        }}
      />
    </SafeAreaView>
  );
}
