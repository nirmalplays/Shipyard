// Desktop right rail (Web.dc.html): LIVE NOW (real classes), ONLINE FRIENDS, TODAY'S GAMES.
// Cloud mode shows only real data: classes + RSVP counts from the database, online people from presence
// (online_people RPC, which honours "Show when I'm online"), and today's game plays. Nothing is hard-coded.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { isLive, whenLabel, type ClassItem } from '../data/learning';
import { useStore } from '../data/store';
import { supabase } from '../lib/supabase';
import { c, sig, type, weight } from '../theme/tokens';
import { Avatar, MonoLabel, Tag, Tile, useDesktop } from './ui';

type GameType = 'stackle' | 'output' | 'bug';
const GAME_TYPES: GameType[] = ['stackle', 'output', 'bug'];
const GAME_NAME: Record<GameType, string> = { stackle: 'Stackle', output: 'Output', bug: 'Spot the Bug' };
const IST_MS = 5.5 * 3600_000;
const istDate = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10);

/** Ids of people online right now (server-side presence; people who hide their online status are never returned). */
function useOnlineIds(enabled: boolean) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () =>
      supabase.rpc('online_people').then(({ data }) => {
        if (alive && Array.isArray(data)) setIds((data as { user_id: string }[]).map((r) => r.user_id));
      });
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled]);
  return ids;
}

/** Friends first, then Pod-mates, who are online now (demo: everyone in your Pod). */
export function useOnlineFriends() {
  const { state, mode } = useStore();
  const me = state.meId!;
  const onlineIds = useOnlineIds(mode === 'cloud');
  const friendIds = state.friendships
    .filter((f) => f.status === 'accepted' && (f.requesterId === me || f.addresseeId === me))
    .map((f) => (f.requesterId === me ? f.addresseeId : f.requesterId));
  const pod = state.conversations.find((cv) => cv.kind === 'pod' && cv.memberIds.includes(me));
  const ids = [...new Set([...friendIds, ...(pod?.memberIds ?? [])])].filter((id) => id !== me && state.users[id]);
  return ids
    .map((id) => state.users[id])
    .filter((u) => u.showOnline !== false && (mode === 'demo' || onlineIds.includes(u.id)));
}

/** Today's (IST) finished games. Cloud: read from the server (your own game_plays rows), merged with local state. */
export function useGamesLeft() {
  const { state, mode } = useStore();
  const me = state.meId;
  const [date] = useState(() => istDate(Date.now()));
  const [server, setServer] = useState<GameType[]>([]);
  const localKey = state.gamePlays
    .filter((g) => g.key.endsWith(date) && g.finished)
    .map((g) => g.type)
    .join(',');
  useEffect(() => {
    if (mode !== 'cloud' || !me) return;
    let alive = true;
    const [y, m, d] = date.split('-').map(Number);
    const since = new Date(Date.UTC(y, m - 1, d) - IST_MS).toISOString();
    supabase
      .from('game_plays')
      .select('game_id, finished')
      .eq('user_id', me)
      .eq('finished', true)
      .gte('finished_at', since)
      .then(({ data }) => {
        if (!alive || !data) return;
        const types = (data as { game_id: string }[])
          .map((r) => r.game_id.split('-')[0] as GameType)
          .filter((t) => GAME_TYPES.includes(t));
        setServer(types);
      });
    return () => {
      alive = false;
    };
    // localKey: refetch after the store records a finished play.
  }, [mode, me, date, localKey]);
  const local = localKey ? (localKey.split(',') as GameType[]) : [];
  const done = [...new Set([...local, ...server])];
  return { done: done.length, left: GAME_TYPES.filter((t) => !done.includes(t)) };
}

/** The class that is live now, else the next one in the coming 7 days, with real RSVP counts. Cloud only. */
function useRailClass(enabled: boolean) {
  const [cls, setCls] = useState<ClassItem | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = async () => {
      const t = Date.now();
      const { data: rows } = await supabase
        .from('classes')
        .select('*')
        .gte('starts_at', new Date(t - 3 * 3600_000).toISOString())
        .lte('starts_at', new Date(t + 7 * 86_400_000).toISOString())
        .order('starts_at')
        .limit(20);
      const list: ClassItem[] = ((rows ?? []) as Record<string, any>[]).map((r) => ({
        id: r.id,
        podId: r.pod_id,
        topic: r.topic,
        title: r.title,
        hostId: r.host_id,
        startsAt: new Date(r.starts_at).getTime(),
        minutes: r.minutes,
        going: 0,
        attending: false,
      }));
      const pick = list.find((x) => isLive(x, t)) ?? list.find((x) => x.startsAt > t) ?? null;
      if (pick) {
        const { count } = await supabase.from('class_rsvps').select('*', { count: 'exact', head: true }).eq('class_id', pick.id);
        pick.going = count ?? 0;
      }
      if (alive) {
        setCls(pick);
        setNow(t);
      }
    };
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled]);
  return { cls, now };
}

export function RightRail() {
  const { state, mode } = useStore();
  const { rail } = useDesktop();
  const friends = useOnlineFriends().slice(0, 5);
  const me = state.meId!;
  const pod = state.conversations.find((cv) => cv.kind === 'pod' && cv.memberIds.includes(me));
  const trending = [...state.threads].sort((a, b) => b.memberCount - a.memberCount).slice(0, 4);
  const games = useGamesLeft();
  const { cls, now } = useRailClass(mode === 'cloud');
  const live = cls ? isLive(cls, now) : false;
  const host = cls ? state.users[cls.hostId] : undefined;
  return (
    <ScrollView style={{ width: rail, flexGrow: 0, borderLeftWidth: 0.5, borderLeftColor: c.bd }} contentContainerStyle={{ paddingVertical: 22, paddingHorizontal: 20, gap: 26 }} showsVerticalScrollIndicator={false}>
      {cls ? (
        <View style={{ gap: 12 }}>
          <MonoLabel>{live ? 'Live now' : 'Next class'}</MonoLabel>
          <Pressable
            onPress={() => router.push(cls.podId ? `/learning/${cls.podId}` : '/learn')}
            accessibilityRole="button"
            accessibilityLabel={`Open class ${cls.title}`}
            style={{ height: 150, borderRadius: 18, padding: 14, justifyContent: 'space-between', backgroundColor: sig.violet }}
          >
            <View style={{ alignSelf: 'flex-start' }}>
              <Tag label={live ? 'Live now' : whenLabel(cls.startsAt)} tone="live" />
            </View>
            <View>
              <Text style={{ fontSize: 16, color: '#FFFFFF', ...weight(400) }} numberOfLines={2}>
                {cls.title}
              </Text>
              <Text style={[type.caption, { color: sig.onVioletSub, marginTop: 2 }]}>
                {[host ? `@${host.username}` : null, `${cls.going} going`].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </Pressable>
        </View>
      ) : null}
      <View style={{ gap: 4 }}>
        <MonoLabel style={{ marginBottom: 6 }}>Online friends</MonoLabel>
        {friends.length ? (
          friends.map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/profile/${u.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Avatar name={u.name} userId={u.id} size={30} online />
              <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {u.username}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>online</Text>
            </Pressable>
          ))
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>No friends online right now.</Text>
        )}
      </View>
      <Pressable onPress={() => router.navigate('/play')} style={{ gap: 2 }}>
        <MonoLabel style={{ marginBottom: 8 }}>Today&apos;s games</MonoLabel>
        <Text style={{ fontSize: 28, letterSpacing: -1, color: c.tx, ...weight(300) }}>{games.done} / 3</Text>
        <Text style={[type.footnote, { color: c.sub }]}>
          {games.left.length ? `${games.left.map((g) => GAME_NAME[g]).join(' and ')} left · resets at midnight` : 'All done. New games at midnight.'}
        </Text>
      </Pressable>
      {pod ? (
        <Pressable onPress={() => router.push(`/chat/${pod.id}`)} style={{ gap: 10 }}>
          <MonoLabel>Your pod</MonoLabel>
          <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
            {pod.title}
          </Text>
          <View style={{ flexDirection: 'row' }}>
            {pod.memberIds.slice(0, 9).map((id, i) => (
              <View key={id} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: c.bg }}>
                <Avatar name={state.users[id]?.name ?? '?'} userId={id} size={28} />
              </View>
            ))}
          </View>
          <Text style={[type.footnote, { color: c.sub }]}>
            {pod.memberIds.length} {pod.memberIds.length === 1 ? 'member' : 'members'} · {pod.streak}-day streak
          </Text>
        </Pressable>
      ) : null}
      {trending.length ? (
        <View style={{ gap: 2 }}>
          <MonoLabel style={{ marginBottom: 8 }}>Trending threads</MonoLabel>
          {trending.map((t) => (
            <Pressable key={t.id} onPress={() => router.push(`/thread/${t.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Tile seed={t.id} title={t.name} size={30} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.callout, { color: c.tx }]} numberOfLines={1}>
                  t/{t.name}
                </Text>
                <Text style={[type.caption, { color: c.sub }]}>
                  {t.memberCount.toLocaleString()} {t.memberCount === 1 ? 'member' : 'members'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
