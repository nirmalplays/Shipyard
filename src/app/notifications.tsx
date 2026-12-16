// Notifications: grouped by day, lucide icons (never the raw icon name or emoji: B-29), unread dots,
// tap opens the (fixed) link and marks it read, mark all read, and friend requests answered inline.
import { router } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import {
  AtSign,
  Award,
  Bell,
  CalendarDays,
  Send,
  TriangleAlert,
  BookOpen,
  Briefcase,
  CheckCheck,
  CircleCheck,
  Flame,
  GraduationCap,
  Hammer,
  Heart,
  HeartHandshake,
  Inbox,
  MessageCircle,
  PartyPopper,
  PhoneMissed,
  Rocket,
  Shield,
  Star,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video, Reply
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SoftEmpty } from '../components/ExploreCards';
import { PostMediaView } from '../components/PostMedia';
import { AccentTitle, Avatar, Header, Icon, MonoLabel, PressableScale, timeAgo, useWide } from '../components/ui';
import { markNotificationRead } from '../data/explore';
import { useStore } from '../data/store';
import { usePushPermission } from '../lib/push';
import type { Notification } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';

/** Server icon names (lucide) and legacy emoji from early migrations → lucide components. */
const ICONS: Record<string, LucideIcon> = {
  'user-plus': UserPlus,
  'at-sign': AtSign,
  reply: Reply,
  heart: Heart,
  'phone-missed': PhoneMissed,
  'user-check': UserCheck,
  flame: Flame,
  shield: Shield,
  video: Video,
  'graduation-cap': GraduationCap,
  users: Users,
  'party-popper': PartyPopper,
  trophy: Trophy,
  briefcase: Briefcase,
  'message-circle': MessageCircle,
  star: Star,
  rocket: Rocket,
  inbox: Inbox,
  award: Award,
  hammer: Hammer,
  'book-open': BookOpen,
  'circle-check': CircleCheck,
  bell: Bell,
  send: Send,
  'alert-triangle': TriangleAlert,
  calendar: CalendarDays,
  '🫂': Users,
  '📥': Inbox,
  '🙏': HeartHandshake,
  '✅': CircleCheck,
  '⭐': Star,
  '🚢': Rocket,
  '🛡️': Shield,
  '🛡': Shield,
  '🔔': Bell,
};
function notificationIcon(name: string, text = ''): LucideIcon {
  const hit = ICONS[name] ?? ICONS[name.replace(/️/g, '')];
  if (hit) return hit;
  if (/friend|follow/i.test(text)) return UserPlus;
  if (/class|teaching/i.test(text)) return Video;
  if (/hired|win|cheer/i.test(text)) return PartyPopper;
  if (/squad|applied/i.test(text)) return Hammer;
  return Bell;
}
const TONE: Partial<Record<string, string>> = { shield: c.danger, '🛡️': c.danger, flame: sig.gold, 'party-popper': c.ac, video: sig.live };

/** Rewrites links that point at routes that don't exist. */
function fixHref(href?: string): string | undefined {
  if (!href || !href.startsWith('/')) return undefined;
  if (href === '/friends' || href.startsWith('/friends?')) return '/inbox';
  return href;
}

function dayLabel(ts: number, now: number) {
  const d = new Date(ts);
  const today = new Date(now);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (ts >= start) return 'Today';
  if (ts >= start - 86_400_000) return 'Yesterday';
  if (ts >= start - 6 * 86_400_000) return 'This week';
  return d.toLocaleDateString([], { month: 'long', year: 'numeric' }) === today.toLocaleDateString([], { month: 'long', year: 'numeric' }) ? 'Earlier this month' : 'Earlier';
}

export default function Notifications() {
  const { state, actions, mode } = useStore();
  const wide = useWide();
  const [now] = useState(() => Date.now());
  const [readNow, setReadNow] = useState<string[]>([]);
  const me = state.meId!;
  const push = usePushPermission(me);
  const items = useMemo(() => [...state.notifications].sort((a, b) => b.createdAt - a.createdAt), [state.notifications]);
  // What was new when the page opened keeps its dot for this visit; the bell badge clears as soon as the page is seen.
  const [fresh] = useState(() => state.notifications.filter((n) => !n.read).map((n) => n.id));
  const anyUnread = state.notifications.some((n) => !n.read);
  useEffect(() => {
    if (anyUnread) actions.markNotificationsRead();
  }, [anyUnread, actions]);
  const isUnread = (n: Notification) => fresh.includes(n.id) && !readNow.includes(n.id);
  const unread = items.filter(isUnread).length;
  const groups = useMemo(() => {
    const out: { label: string; items: Notification[] }[] = [];
    for (const n of items) {
      const label = dayLabel(n.createdAt, now);
      const g = out.find((x) => x.label === label);
      if (g) g.items.push(n);
      else out.push({ label, items: [n] });
    }
    return out;
  }, [items, now]);
  const requests = state.friendships.filter((f) => f.addresseeId === me && f.status === 'pending' && state.users[f.requesterId]);

  const openN = (n: Notification) => {
    haptic('tick');
    if (isUnread(n)) {
      setReadNow((x) => [...x, n.id]);
      if (mode === 'cloud') markNotificationRead(n.id).catch(() => {});
    }
    const href = fixHref(n.href);
    if (href) router.push(href as never);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 48, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
        <Header
          title=""
          back
          right={
            unread ? (
              <Pressable
                onPress={() => {
                  haptic('success');
                  setReadNow(items.map((n) => n.id));
                  actions.markNotificationsRead();
                }}
                hitSlop={8}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                <Icon as={CheckCheck} size={16} color={c.ac} />
                <Text style={[type.footnote, weight(500), { color: c.ac }]}>Mark all read</Text>
              </Pressable>
            ) : null
          }
        />
        <AccentTitle text="Your" accent="activity." />
        <MonoLabel style={{ marginTop: 6 }}>{unread ? `${unread} unread` : 'All caught up'}</MonoLabel>

        {push.off ? (
          <Pressable onPress={push.turnOn} accessibilityRole="button" style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 1, borderColor: c.ac + '55' }}>
            <Icon as={Bell} size={20} color={c.ac} />
            <View style={{ flex: 1 }}>
              <Text style={[type.callout, weight(600), { color: c.tx }]}>Phone notifications are off</Text>
              <Text style={[type.caption, { color: c.sub }]}>Turn them on so you know when someone messages you, mentions you or picks you as their study buddy.</Text>
            </View>
            <Text style={[type.footnote, weight(600), { color: c.ac }]}>Turn on</Text>
          </Pressable>
        ) : null}

        {requests.length ? (
          <View style={{ marginTop: 20, borderRadius: 22, backgroundColor: sig.violet, padding: 16, gap: 12 }}>
            <MonoLabel color={sig.onVioletSub}>
              {requests.length} friend {requests.length === 1 ? 'request' : 'requests'}
            </MonoLabel>
            {requests.map((f) => {
              const u = state.users[f.requesterId];
              return (
                <View key={f.requesterId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar name={u.name} userId={u.id} size={38} onPress={() => router.push(`/profile/${u.id}`)} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.bodyMedium, { color: '#FFFFFF' }]} numberOfLines={1}>
                      {u.name}
                    </Text>
                    <Text style={[type.caption, { color: sig.onVioletSub }]} numberOfLines={1}>
                      @{u.username} · {timeAgo(f.createdAt)}
                    </Text>
                  </View>
                  <PressableScale
                    onPress={() => {
                      haptic('success');
                      actions.respondFriendRequest(u.id, true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Accept ${u.name}`}
                    style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF', justifyContent: 'center' }}
                  >
                    <Text style={[type.buttonSmall, { color: sig.violet }]}>Accept</Text>
                  </PressableScale>
                  <PressableScale
                    onPress={() => {
                      haptic('tick');
                      actions.respondFriendRequest(u.id, false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Decline ${u.name}`}
                    style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center' }}
                  >
                    <Text style={[type.buttonSmall, { color: '#FFFFFF' }]}>Decline</Text>
                  </PressableScale>
                </View>
              );
            })}
          </View>
        ) : null}

        {items.length === 0 ? (
          <View style={{ marginTop: 24 }}>
            <SoftEmpty icon={Bell} title="Nothing here yet" body="Follows, cheers on your wins, friend requests, classes and squad updates show up here." cta="Explore" onPress={() => router.navigate('/threads')} />
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.label} style={{ marginTop: 22 }}>
              <MonoLabel style={{ marginBottom: 6 }}>{g.label}</MonoLabel>
              <View style={{ borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }}>
                {g.items.map((n, i) => {
                  const on = isUnread(n);
                  const tone = TONE[n.icon] ?? c.tx;
                  return (
                    <Pressable
                      key={n.id}
                      onPress={() => openN(n)}
                      accessibilityRole={n.href ? 'link' : 'text'}
                      accessibilityLabel={`${on ? 'Unread. ' : ''}${n.text}`}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 12,
                        padding: 14,
                        backgroundColor: pressed ? c.s2 : on ? c.acSoft : 'transparent',
                        borderTopWidth: i ? 0.5 : 0,
                        borderTopColor: c.bd,
                      })}
                    >
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon as={notificationIcon(n.icon, n.text)} size={18} color={tone} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[type.callout, on ? weight(500) : null, { color: c.tx }]}>{n.text}</Text>
                        {n.media?.length ? (
                          <View style={{ marginTop: 6 }}>
                            <PostMediaView media={n.media} compact />
                          </View>
                        ) : null}
                        <Text style={[type.caption, { color: c.sub }]}>{timeAgo(n.createdAt)}</Text>
                      </View>
                      {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ac, marginTop: 6 }} accessibilityLabel="Unread" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
