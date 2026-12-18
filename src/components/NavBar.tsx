// Navigation (docs/design/screens/TabBar.dc.html + Web.dc.html).
// Phone: icon-only bottom bar (Home, Explore, Create, Clips, Mentors, Learn, Play). Chats live in the Inbox (top right of
// Home); Settings in Profile. Desktop: left sidebar with the wordmark, sections and "Your spaces".
import { router, usePathname } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { Avatar, MonoLabel, PressableScale, Tile, useDesktop, Wordmark } from './ui';

/** Unread conversations, pending requests and notifications. */
export function useBadges() {
  const { state } = useStore();
  const meId = state.meId;
  const mine = state.conversations.filter((c0) => meId && c0.memberIds.includes(meId));
  const unread = mine.filter(
    (cv) =>
      cv.accepted !== false &&
      state.messages.some((m) => m.conversationId === cv.id && m.createdAt > cv.lastReadAt && m.senderId !== meId && m.senderId !== 'bot' && !m.parentId),
  ).length;
  const messageRequests = mine.filter((cv) => cv.kind === 'dm' && cv.accepted === false).length;
  const notifications = state.notifications.filter((n) => !n.read).length;
  return { inbox: unread + messageRequests, unread, requests: messageRequests, notifications };
}

export function Badge({ n, style }: { n: number; style?: object }) {
  if (!n) return null;
  return (
    <View
      style={[
        {
          position: 'absolute',
          top: 4,
          right: 2,
          minWidth: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: c.badge,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 4,
          borderWidth: 2,
          borderColor: c.bg,
        },
        style,
      ]}
    >
      <Text style={[type.tiny, weight(500), { color: '#FFFFFF' }]}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- tab icons (drawn to match the design)
type TabName = 'index' | 'threads' | 'clips' | 'mentors' | 'learn' | 'play';
function TabIcon({ name, active }: { name: TabName; active: boolean }) {
  const color = active ? c.tx : c.faint;
  const fill = active ? color : 'none';
  const p = { width: 26, height: 26, viewBox: '0 0 24 24' } as const;
  if (name === 'index')
    return (
      <Svg {...p}>
        <Path d="M4 10.5L12 4l8 6.5V20h-5v-6H9v6H4z" fill={fill} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      </Svg>
    );
  if (name === 'threads')
    return (
      <Svg {...p}>
        <Circle cx={12} cy={12} r={8.5} fill="none" stroke={color} strokeWidth={active ? 2 : 1.6} />
        <Path d="M15.5 8.5l-2 5-5 2 2-5z" fill={fill} stroke={color} strokeWidth={active ? 2 : 1.6} strokeLinejoin="round" />
      </Svg>
    );
  if (name === 'clips')
    return (
      <Svg {...p}>
        {/* Shipyard's own Clips mark: a tall card with a play button and a second card behind it (the swipe feed). */}
        <Rect x={8} y={2.5} width={12} height={19} rx={3} fill={fill} stroke={color} strokeWidth={active ? 2 : 1.6} />
        <Path d="M4.5 5.5v13" fill="none" stroke={color} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
        <Path d="M12 9.2v5.6l4.4-2.8z" fill={active ? c.bg : color} stroke={active ? c.bg : color} strokeWidth={1.2} strokeLinejoin="round" />
      </Svg>
    );
  if (name === 'mentors')
    return (
      <Svg {...p}>
        {/* A person with a small calendar tab: mentors and 1:1 booking. */}
        <Circle cx={9.5} cy={8} r={3.6} fill={fill} stroke={color} strokeWidth={1.6} />
        <Path d="M3 20c.6-3.6 3.3-5.6 6.5-5.6 1.4 0 2.7.4 3.7 1.1" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
        <Rect x={14} y={13.5} width={7.5} height={7} rx={1.6} fill={fill} stroke={color} strokeWidth={1.6} />
        <Path d="M14 16h7.5M16.2 12.4v2M19.3 12.4v2" stroke={active ? c.bg : color} strokeWidth={1.4} strokeLinecap="round" />
      </Svg>
    );
  if (name === 'learn')
    return (
      <Svg {...p}>
        <Path d="M3 9l9-4.5L21 9l-9 4.5z" fill={fill} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
        <Path d="M7 11v4.5c1.4 1.3 3 2 5 2s3.6-.7 5-2V11" fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      </Svg>
    );
  return (
    <Svg {...p}>
      <Rect x={2.5} y={7} width={19} height={11} rx={5.5} fill={fill} stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

const TAB_LABEL: Record<TabName, string> = { index: 'Home', threads: 'Explore', clips: 'Clips', mentors: 'Mentors', learn: 'Learn', play: 'Play' };

/** Subset of expo-router's BottomTabBarProps (SDK 58: tabs switch via navigateToTab). */
interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
}

/** Phone bottom bar. Desktop navigates with the sidebar, so this renders nothing there. */
export function NavBar({ state, navigateToTab, wide }: TabBarProps & { wide: boolean }) {
  const insets = useSafeAreaInsets();
  if (wide) return null;
  const active = state.routes[state.index]?.name ?? null;
  const go = (name: string) => {
    const r = state.routes.find((x) => x.name === name);
    haptic('tick');
    if (r && name !== active) navigateToTab(r.key);
  };
  const tab = (name: TabName) => (
    <Pressable
      key={name}
      onPress={() => go(name)}
      accessibilityRole="tab"
      accessibilityLabel={TAB_LABEL[name]}
      accessibilityState={{ selected: active === name }}
      style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <TabIcon name={name} active={active === name} />
    </Pressable>
  );
  return (
    <View
      style={{
        backgroundColor: c.tabBar,
        borderTopWidth: 0.5,
        borderTopColor: c.bd,
        paddingBottom: Math.max(insets.bottom, 6),
      }}
    >
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6 }}>
        {tab('index')}
        {tab('threads')}
        <PressableScale
          onPress={() => {
            haptic('tap');
            router.push('/compose');
          }}
          accessibilityRole="button"
          accessibilityLabel="Create"
          style={{ width: 46, height: 36, borderRadius: 12, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center' }}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path d="M12 5v14M5 12h14" stroke={c.bg} strokeWidth={2} strokeLinecap="round" />
          </Svg>
        </PressableScale>
        {tab('clips')}
        {tab('mentors')}
        {tab('learn')}
        {tab('play')}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- desktop sidebar
const SIDEBAR = [
  { label: 'Groups', href: '/inbox', match: (p: string) => p.startsWith('/chat') || p === '/inbox' },
  { label: 'Feed', href: '/', match: (p: string) => p === '/' || p.startsWith('/post') },
  { label: 'Explore', href: '/threads', match: (p: string) => p.startsWith('/threads') || p.startsWith('/thread/') || p.startsWith('/explore') || p === '/search' },
  { label: 'Clips', href: '/clips', match: (p: string) => p === '/clips' },
  { label: 'Mentors', href: '/mentors', match: (p: string) => p.startsWith('/mentor') || p.startsWith('/book') || p.startsWith('/booking') },
  { label: 'Learn', href: '/learn', match: (p: string) => p.startsWith('/learn') },
  { label: 'Jobs & Build', href: '/build', match: (p: string) => p.startsWith('/build') || p.startsWith('/squad') || p.startsWith('/project') || p.startsWith('/opportunities') },
  { label: 'Internships', href: '/internships', match: (p: string) => p.startsWith('/internships') },
  { label: 'Featured', href: '/featured', match: (p: string) => p.startsWith('/featured') },
  { label: 'Career', href: '/career', match: (p: string) => p.startsWith('/career') },
  { label: 'Play', href: '/play', match: (p: string) => p.startsWith('/play') || p.startsWith('/game') },
  { label: 'Leaderboard', href: '/leaderboard', match: (p: string) => p.startsWith('/leaderboard') || p.startsWith('/badges') },
  { label: 'Got hired', href: '/wins', match: (p: string) => p.startsWith('/wins') },
  { label: 'Notifications', href: '/notifications', match: (p: string) => p === '/notifications' },
];

export function Sidebar() {
  const { sidebar } = useDesktop();
  const { state } = useStore();
  const me = useMe();
  const path = usePathname();
  const badges = useBadges();
  const unreadNotifs = (state?.notifications ?? []).filter((n) => !n.read).length;
  const spaces = state.conversations
    .filter((cv) => cv.kind !== 'pool' && cv.kind !== 'dm' && cv.memberIds.includes(state.meId ?? ''))
    .sort((a, b) => (a.kind === 'pod' ? -1 : b.kind === 'pod' ? 1 : 0))
    .slice(0, 8);
  const item = (label: string, href: string, on: boolean, extra?: React.ReactNode) => (
    <Pressable
      key={label}
      onPress={() => {
        haptic('tick');
        router.navigate(href as never);
      }}
      accessibilityRole="link"
      accessibilityState={{ selected: on }}
      style={(st) => { const hovered = (st as { hovered?: boolean }).hovered; return ({
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: on ? c.s2 : hovered ? c.s1 : 'transparent',
      })}}
    >
      <Text style={[{ fontSize: 15, color: on ? c.tx : c.sub, flex: 1 }, weight(on ? 500 : 400)]}>{label}</Text>
      {extra}
    </Pressable>
  );
  return (
    <View style={{ width: sidebar, borderRightWidth: 0.5, borderRightColor: c.bd, paddingVertical: 22, paddingHorizontal: 14 }}>
      <Pressable onPress={() => router.navigate('/')} style={{ paddingHorizontal: 10, paddingBottom: 24 }} accessibilityLabel="Shipyard home">
        <Wordmark size={26} />
      </Pressable>
      <ScrollView contentContainerStyle={{ gap: 2 }} showsVerticalScrollIndicator={false}>
        {SIDEBAR.map((s) =>
          item(
            s.label,
            s.href,
            s.match(path),
            s.label === 'Notifications' && unreadNotifs ? (
              <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                <Text style={[type.tiny, weight(500), { color: '#FFFFFF' }]}>{unreadNotifs}</Text>
              </View>
            ) : s.label === 'Groups' && badges.inbox ? (
              <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                <Text style={[type.tiny, weight(500), { color: '#FFFFFF' }]}>{badges.inbox}</Text>
              </View>
            ) : null,
          ),
        )}
        {me ? item('Profile', `/profile/${me.id}`, path.startsWith('/profile') || path === '/settings') : null}
        <MonoLabel style={{ paddingHorizontal: 12, paddingTop: 24, paddingBottom: 8 }}>Your spaces</MonoLabel>
        {spaces.map((sp) => (
          <Pressable
            key={sp.id}
            onPress={() => router.navigate(`/chat/${sp.id}` as never)}
            style={(st) => { const hovered = (st as { hovered?: boolean }).hovered; return ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              minHeight: 40,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: path === `/chat/${sp.id}` ? c.s2 : hovered ? c.s1 : 'transparent',
            })}}
          >
            <Tile seed={sp.id} title={sp.title} size={26} />
            <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
              {sp.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {me ? (
        <Pressable
          onPress={() => router.navigate(`/profile/${me.id}` as never)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingTop: 12 }}
        >
          <Avatar name={me.name} userId={me.id} size={30} />
          <View style={{ flex: 1 }}>
            <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
              {me.name}
            </Text>
            <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
              @{me.username}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
