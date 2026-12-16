// @mentions: highlighted, tappable @usernames in text, and the "who do you mean?" list shown while typing "@...".
// The server (migration 0091) turns mentions into notifications; this file is only display + input help.
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useStore } from '../data/store';
import { supabase } from '../lib/supabase';
import type { User } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { Avatar } from './ui';

// Same rule as the server: "@" at a word start, 3-31 handle characters, not ending in ".".
const MENTION = /(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{2,30}[A-Za-z0-9_])/g;

// Same rule as the server's trending_hashtags (0095): "#" + a letter, then 1-29 word characters.
const HASHTAG = /(^|[^A-Za-z0-9_&#])#([A-Za-z][A-Za-z0-9_]{1,29})/g;

export function openTag(tag: string) {
  haptic('tick');
  router.push({ pathname: '/tag/[tag]', params: { tag: tag.toLowerCase() } });
}

export function openMention(username: string) {
  haptic('tick');
  router.push({ pathname: '/profile/[id]', params: { id: `@${username}` } });
}

/**
 * Text with @mentions and #hashtags highlighted and tappable. Pure (no store access) so it stays cheap inside memoized chat rows.
 * Returns plain text unchanged when there is no "@" or "#".
 */
export function MentionText({
  text,
  style,
  mentionColor = c.ac,
  numberOfLines,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  mentionColor?: string;
  numberOfLines?: number;
}) {
  const parts = useMemo(() => {
    if (!text || (!text.includes('@') && !text.includes('#'))) return null;
    // @mentions and #hashtags, in order of appearance.
    const hits: { at: number; len: number; kind: '@' | '#'; word: string }[] = [];
    for (const m of text.matchAll(MENTION)) hits.push({ at: (m.index ?? 0) + m[1].length, len: m[2].length + 1, kind: '@', word: m[2] });
    for (const m of text.matchAll(HASHTAG)) hits.push({ at: (m.index ?? 0) + m[1].length, len: m[2].length + 1, kind: '#', word: m[2] });
    if (!hits.length) return null;
    hits.sort((x, y) => x.at - y.at);
    const out: (string | { kind: '@' | '#'; word: string })[] = [];
    let last = 0;
    for (const h of hits) {
      if (h.at < last) continue;
      if (h.at > last) out.push(text.slice(last, h.at));
      out.push({ kind: h.kind, word: h.word });
      last = h.at + h.len;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }, [text]);
  // "simple" line breaking: Android's default (highQuality) can measure a line narrower than it renders with custom
  // fonts on some phones, so the last word wrapped onto a hidden second line ("Yeah boss" showed as "Yeah").
  if (!parts) return <Text style={style} numberOfLines={numberOfLines} textBreakStrategy="simple">{text}</Text>;
  return (
    <Text style={style} numberOfLines={numberOfLines} textBreakStrategy="simple">
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <Text
            key={i}
            onPress={() => (p.kind === '#' ? openTag(p.word) : /^(all|everyone)$/i.test(p.word) ? undefined : openMention(p.word))}
            accessibilityRole="link"
            accessibilityLabel={p.kind === '@' ? `Open @${p.word}'s profile` : `See posts tagged #${p.word}`}
            style={{ color: mentionColor, ...weight(600) }}
          >
            {p.kind}
            {p.word}
          </Text>
        ),
      )}
    </Text>
  );
}

/** The "@query" being typed right before the cursor, or null. */
export function activeMention(text: string, cursor: number): { query: string; start: number } | null {
  const before = text.slice(0, cursor);
  const m = before.match(/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{0,30})$/);
  if (!m) return null;
  return { query: m[2], start: cursor - m[2].length - 1 };
}

/** Replaces the "@query" at the cursor with "@username " and returns the new text and cursor position. */
export function insertMention(text: string, cursor: number, username: string): { text: string; cursor: number } {
  const a = activeMention(text, cursor);
  if (!a) return { text, cursor };
  const insert = `@${username} `;
  const next = text.slice(0, a.start) + insert + text.slice(cursor).replace(/^\S*\s?/, '');
  return { text: next, cursor: a.start + insert.length };
}

/** Everyone in a chat, fetched from the server when the local copy is missing them (e.g. big Pods). */
export function useChatMemberIds(conversationId: string | undefined, known: string[]): string[] {
  const [fetched, setFetched] = useState<string[] | null>(null);
  useEffect(() => {
    if (!conversationId) return;
    let live = true;
    supabase
      .from('conversation_members')
      .select('user_id')
      .eq('conversation_id', conversationId)
      .limit(500)
      .then(({ data }) => {
        if (live && data) setFetched(data.map((r: { user_id: string }) => r.user_id));
      });
    return () => {
      live = false;
    };
  }, [conversationId]);
  return fetched && fetched.length > known.length ? fetched : known;
}

export type AllMention = { mode: 'leaders' | 'everyone'; canUse: boolean; canEdit: boolean };

/**
 * The chat's @all setting (WhatsApp-group style): may I use @all here, and may I change who can? Leaders (captains,
 * mentors, submentors, Pool moderators, admins) can switch it between "leaders only" and "everyone".
 */
export function useAllMention(conversationId: string | undefined) {
  const [info, setInfo] = useState<AllMention | null>(null);
  const load = useCallback(() => {
    if (!conversationId) return;
    supabase.rpc('chat_all_mention', { p_conv: conversationId }).then(({ data }) => {
      const d = data as { mode?: string; can_use?: boolean; can_edit?: boolean } | null;
      if (d) setInfo({ mode: d.mode === 'everyone' ? 'everyone' : 'leaders', canUse: !!d.can_use, canEdit: !!d.can_edit });
    });
  }, [conversationId]);
  useEffect(load, [load]);
  const set = async (mode: AllMention['mode']) => {
    if (!conversationId) return;
    const { error } = await supabase.rpc('set_all_mention', { p_conv: conversationId, p_mode: mode });
    if (error) throw error;
    load();
  };
  return { info, set };
}

/** Relevance of a person for the typed query: lower is better, -1 = no match. */
function score(u: User, q: string): number {
  if (!q) return 0;
  const un = u.username.toLowerCase();
  const nm = (u.name ?? '').toLowerCase();
  if (un === q || nm === q) return 0;
  if (un.startsWith(q)) return 1;
  if (nm.startsWith(q)) return 2;
  if (nm.split(/\s+/).some((w) => w.startsWith(q))) return 3;
  if (un.includes(q) || nm.includes(q)) return 4;
  return -1;
}

/**
 * WhatsApp-style "@" picker. In a group chat (`members` given) it lists the participants only: all of them,
 * scrollable, as soon as "@" is typed, and the best name matches float to the top as you type.
 * Outside a chat (posts, comments) it suggests people you follow first, then everyone else.
 */
export function MentionSuggestions({
  text,
  cursor,
  members,
  onPick,
  allowAll,
}: {
  text: string;
  cursor: number;
  members?: string[];
  onPick: (username: string) => void;
  /** Offer "@all" (notify everyone in the chat) at the top. */
  allowAll?: boolean;
}) {
  const { state } = useStore();
  const active = activeMention(text, cursor);
  const q = active?.query.toLowerCase() ?? null;
  const people = useMemo(() => {
    if (q === null) return [];
    const me = state.meId;
    const following = new Set(state.users[me ?? '']?.following ?? []);
    const blocked = new Set(state.blocked);
    const inChat = members && members.length > 1 ? new Set(members) : null;
    const pool = inChat ? [...inChat].map((id) => state.users[id]).filter(Boolean) : Object.values(state.users);
    return pool
      .filter((u) => u.id !== me && u.username && !blocked.has(u.id))
      .map((u) => ({ u, s: score(u, q) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || (following.has(b.u.id) ? 1 : 0) - (following.has(a.u.id) ? 1 : 0) || (a.u.name || a.u.username).localeCompare(b.u.name || b.u.username))
      .slice(0, inChat ? 200 : 8)
      .map((x) => x.u);
  }, [q, state.users, state.meId, state.blocked, members]);
  if (q === null) return null;
  const showAll = !!allowAll && ('all'.startsWith(q) || 'everyone'.startsWith(q));
  const allRow = showAll ? (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPick('all');
      }}
      accessibilityRole="button"
      accessibilityLabel="Mention everyone in this chat"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: pressed ? c.s2 : 'transparent' })}
    >
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]}>@</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.callout, weight(600), { color: c.tx }]}>@all</Text>
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>Notify everyone in this chat</Text>
      </View>
    </Pressable>
  ) : null;
  if (!people.length && allRow) {
    return <View style={{ borderRadius: 16, backgroundColor: c.s1, borderWidth: 1, borderColor: c.bd, marginBottom: 8, overflow: 'hidden' }}>{allRow}</View>;
  }
  if (!people.length) {
    return members && members.length > 1 ? (
      <View style={{ borderRadius: 16, backgroundColor: c.s1, borderWidth: 1, borderColor: c.bd, marginBottom: 8, padding: 12 }}>
        <Text style={[type.footnote, { color: c.sub }]}>No one in this chat matches &quot;{active?.query}&quot;.</Text>
      </View>
    ) : null;
  }
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.s1, borderWidth: 1, borderColor: c.bd, marginBottom: 8, overflow: 'hidden' }}>
      {members && members.length > 1 ? (
        <Text style={[type.caption, { color: c.sub, paddingHorizontal: 12, paddingTop: 8 }]}>{q ? 'Best matches' : `Participants · ${people.length}`}</Text>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="always" nestedScrollEnabled style={{ maxHeight: 260 }}>
        {allRow}
        {people.map((u) => (
          <Pressable
            key={u.id}
            onPress={() => {
              haptic('tick');
              onPick(u.username);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Mention ${u.name || u.username}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: pressed ? c.s2 : 'transparent' })}
          >
            <Avatar name={u.name || u.username} userId={u.id} size={30} />
            <View style={{ flex: 1 }}>
              <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
                {u.name || u.username}
              </Text>
              <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                @{u.username}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
