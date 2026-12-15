// @mentions: highlighted, tappable @usernames in text, and the "who do you mean?" list shown while typing "@...".
// The server (migration 0091) turns mentions into notifications; this file is only display + input help.
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useStore } from '../data/store';
import type { User } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { Avatar } from './ui';

// Same rule as the server: "@" at a word start, 3-31 handle characters, not ending in ".".
const MENTION = /(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{2,30}[A-Za-z0-9_])/g;

export function openMention(username: string) {
  haptic('tick');
  router.push({ pathname: '/profile/[id]', params: { id: `@${username}` } });
}

/**
 * Text with @mentions highlighted and tappable. Pure (no store access) so it stays cheap inside memoized chat rows.
 * Returns plain text unchanged when there is no "@".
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
    if (!text || !text.includes('@')) return null;
    const out: (string | { handle: string })[] = [];
    let last = 0;
    for (const m of text.matchAll(MENTION)) {
      const start = (m.index ?? 0) + m[1].length;
      if (start > last) out.push(text.slice(last, start));
      out.push({ handle: m[2] });
      last = start + 1 + m[2].length;
    }
    if (!out.length) return null;
    if (last < text.length) out.push(text.slice(last));
    return out;
  }, [text]);
  if (!parts) return <Text style={style} numberOfLines={numberOfLines}>{text}</Text>;
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <Text
            key={i}
            onPress={() => openMention(p.handle)}
            accessibilityRole="link"
            accessibilityLabel={`Open @${p.handle}'s profile`}
            style={{ color: mentionColor, ...weight(600) }}
          >
            @{p.handle}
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

/**
 * Suggestions while typing "@...": people in `priority` (e.g. this chat's members) first, then people you follow,
 * then everyone else the app knows about. Renders nothing when not typing a mention.
 */
export function MentionSuggestions({
  text,
  cursor,
  priority = [],
  onPick,
}: {
  text: string;
  cursor: number;
  priority?: string[];
  onPick: (username: string) => void;
}) {
  const { state } = useStore();
  const active = activeMention(text, cursor);
  const q = active?.query.toLowerCase() ?? null;
  const people = useMemo(() => {
    if (q === null) return [];
    const me = state.meId;
    const following = new Set(state.users[me ?? '']?.following ?? []);
    const pri = new Set(priority);
    const blocked = new Set(state.blocked);
    const rank = (u: User) => (pri.has(u.id) ? 0 : following.has(u.id) ? 1 : 2);
    return Object.values(state.users)
      .filter((u) => u.id !== me && u.username && !blocked.has(u.id) && (!q || u.username.toLowerCase().startsWith(q) || u.name?.toLowerCase().includes(q)))
      .sort((a, b) => rank(a) - rank(b) || a.username.localeCompare(b.username))
      .slice(0, 6);
  }, [q, state.users, state.meId, state.blocked, priority]);
  if (!people.length) return null;
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.s1, borderWidth: 1, borderColor: c.bd, marginBottom: 8, overflow: 'hidden' }}>
      <ScrollView keyboardShouldPersistTaps="always" style={{ maxHeight: 240 }}>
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
