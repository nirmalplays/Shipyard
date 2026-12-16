// Settings (docs/design/screens/Settings.dc.html). Only settings that really work are listed.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { InstallApp } from '../components/InstallApp';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, Icon, Input, MonoLabel, useWide, Wordmark } from '../components/ui';
import { builderId, rankFor } from '../data/rep';
import { useMe, useStore } from '../data/store';
import { downloadMyData } from '../data/privacy';
import type { User } from '../data/types';
import { getHapticLevel, haptic, HapticLevel, setHapticLevel } from '../theme/haptics';
import { c, scheme, THEME_KEY, type, weight } from '../theme/tokens';

const NOTIF_KEY = 'shipyard-notif-prefs';
const NOTIFS = [
  ['push', 'Push notifications', 'Turn everything off at once'],
  ['n_pod', 'Pod and DMs', ''],
  ['n_pool', 'Mentions in The Pool', ''],
  ['n_votes', 'Replies and upvotes', ''],
  ['n_fr', 'Friend requests', ''],
  ['n_games', 'Daily games and streak reminder', ''],
] as const;

function Toggle({ on, onPress, disabled, label }: { on: boolean; onPress: () => void; disabled?: boolean; label: string }) {
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring(on ? 18 : 0, { damping: 14, stiffness: 260 }) }] }));
  const track = useAnimatedStyle(() => ({ opacity: withTiming(disabled ? 0.4 : 1) }));
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('tick');
        onPress();
      }}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      hitSlop={8}
    >
      <Animated.View style={[{ width: 46, height: 28, borderRadius: 14, backgroundColor: on && !disabled ? c.ac : scheme === 'dark' ? '#3A3A42' : '#D4D4DA', justifyContent: 'center' }, track]}>
        <Animated.View
          style={[
            { position: 'absolute', left: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
            knob,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

function Seg<T extends string>({ opts, value, onPick }: { opts: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginTop: 10, padding: 3, borderRadius: 12, backgroundColor: c.s2 }}>
      {opts.map(([v, l]) => (
        <Pressable
          key={v}
          onPress={() => onPick(v)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === v }}
          style={{ flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: value === v ? c.bg : 'transparent' }}
        >
          <Text style={[type.footnote, value === v ? weight(500) : null, { color: value === v ? c.tx : c.sub }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type Row =
  | { kind: 'nav'; label: string; value?: string; onPress: () => void }
  | { kind: 'toggle'; label: string; sub?: string; on: boolean; onPress: () => void; disabled?: boolean }
  | { kind: 'danger'; label: string; onPress: () => void }
  | { kind: 'custom'; label: string; node: React.ReactNode };

const DM_LABEL: Record<NonNullable<User['whoCanDm']>, string> = { everyone: 'Everyone', friends_pod: 'Friends and Pod', friends: 'Friends only' };
const HAP_DESC: Record<HapticLevel, string> = {
  full: 'Every tap, toggle, vote and win vibrates, plus the screen buzz on big moments.',
  subtle: 'Only light taps and wins. No heavy thuds.',
  off: 'No vibration and no screen shake anywhere.',
};

export default function Settings() {
  const { state, actions, auth, mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [q, setQ] = useState('');
  const [hap, setHap] = useState<HapticLevel>(getHapticLevel());
  const [notif, setNotif] = useState<Record<string, boolean>>({ push: true, n_pod: true, n_pool: true, n_votes: false, n_fr: true, n_games: true });
  const [sheet, setSheet] = useState<null | 'dm' | 'friend' | 'blocked' | 'reports' | 'delete' | 'guidelines' | 'password'>(null);
  const [pw, setPw] = useState({ a: '', b: '', msg: '', ok: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<'system' | 'dark' | 'light'>(() => {
    try {
      const v = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_KEY) : null;
      return v === 'dark' || v === 'light' ? v : 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    AsyncStorage.getItem(NOTIF_KEY).then((v) => v && setNotif(JSON.parse(v))).catch(() => {});
  }, []);
  const setN = (k: string) => {
    const next = { ...notif, [k]: !notif[k] };
    setNotif(next);
    AsyncStorage.setItem(NOTIF_KEY, JSON.stringify(next)).catch(() => {});
  };
  const rank = rankFor(me.rep);
  const blocked = state.blocked.map((id) => state.users[id]).filter(Boolean) as User[];

  const sections = useMemo<[string, Row[]][]>(
    () => [
      [
        'ACCOUNT',
        [
          { kind: 'nav', label: 'Username', value: `@${me.username}`, onPress: () => router.push('/edit-profile') },
          { kind: 'nav', label: 'Account', value: mode === 'cloud' ? 'Synced' : 'Demo, this device only', onPress: () => {} },
          ...(me.isAdmin ? [{ kind: 'nav' as const, label: 'Moderation queue', value: 'Admin', onPress: () => router.push('/admin') }] : []),
          ...(me.isAdmin ? [{ kind: 'nav' as const, label: 'Bug reports', value: 'Admin', onPress: () => router.push('/bug-reports') }] : []),
        ],
      ],
      [
        'PROFILE AND BUILDER CARD',
        [
          { kind: 'nav', label: 'Edit builder card', onPress: () => router.push('/edit-profile') },
          {
            kind: 'toggle',
            label: 'Open to work',
            sub: 'Shows the green chip on your card',
            on: me.statusTag === 'Open to work',
            onPress: () => actions.updateMe({ statusTag: me.statusTag === 'Open to work' ? 'Grinding' : 'Open to work' }),
          },
          { kind: 'toggle', label: 'Show my college', sub: 'On your card and in search', on: me.showCollege !== false, onPress: () => actions.updateMe({ showCollege: me.showCollege === false }) },
        ],
      ],
      [
        'PRIVACY',
        [
          { kind: 'nav', label: 'Who can message me', value: DM_LABEL[me.whoCanDm ?? 'everyone'], onPress: () => setSheet('dm') },
          { kind: 'nav', label: 'Who can send friend requests', value: me.whoCanFriend === 'nobody' ? 'Nobody' : 'Everyone', onPress: () => setSheet('friend') },
          { kind: 'toggle', label: "Show when I'm online", on: me.showOnline !== false, onPress: () => actions.updateMe({ showOnline: me.showOnline === false }) },
          {
            kind: 'toggle',
            label: 'Show my Skill Check scores',
            sub: 'Your Verified badges always show. This adds your % for others to see.',
            on: !!me.showCertScores,
            onPress: () => actions.updateMe({ showCertScores: !me.showCertScores }),
          },
          { kind: 'toggle', label: 'Appear in search', on: me.searchable !== false, onPress: () => actions.updateMe({ searchable: me.searchable === false }) },
          { kind: 'nav', label: 'Blocked users', value: String(blocked.length), onPress: () => setSheet('blocked') },
          { kind: 'nav', label: 'Your strikes and appeals', value: '', onPress: () => router.push('/appeals') },
        ],
      ],
      [
        'NOTIFICATIONS',
        NOTIFS.map(([k, label, sub]) => ({
          kind: 'toggle' as const,
          label,
          sub: sub || undefined,
          on: !!notif[k] && (k === 'push' || notif.push),
          disabled: k !== 'push' && !notif.push,
          onPress: () => setN(k),
        })),
      ],
      [
        'APPEARANCE',
        [
          {
            kind: 'custom',
            label: 'Theme',
            node:
              Platform.OS === 'web' ? (
                <View style={{ width: '100%' }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[type.body, { color: c.tx }]}>Theme</Text>
                    <Text style={[type.caption, { color: c.sub }]}>Follows your device on System</Text>
                  </View>
                  <Seg
                    opts={[
                      ['system', 'System'],
                      ['dark', 'Dark'],
                      ['light', 'Light'],
                    ]}
                    value={theme}
                    onPick={(v) => {
                      haptic('tick');
                      setTheme(v);
                      try {
                        if (v === 'system') localStorage.removeItem(THEME_KEY);
                        else localStorage.setItem(THEME_KEY, v);
                        window.location.reload();
                      } catch {}
                    }}
                  />
                </View>
              ) : (
                <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[type.body, { color: c.tx }]}>Theme</Text>
                  <Text style={[type.body, { color: c.sub }]}>Follows your phone ({scheme})</Text>
                </View>
              ),
          },
          { kind: 'custom', label: 'Reduce motion', node: <Text style={[type.footnote, { color: c.sub }]}>Reduce motion follows your phone&apos;s accessibility setting: fewer animations, no screen shake.</Text> },
        ],
      ],
      [
        'HAPTICS AND SOUND',
        [
          {
            kind: 'custom',
            label: 'Haptics',
            node: (
              <View style={{ width: '100%' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[type.body, { color: c.tx }]}>Haptics</Text>
                  <Text style={[type.caption, { color: c.sub }]}>Tap to feel it</Text>
                </View>
                <Seg
                  opts={[
                    ['full', 'Full'],
                    ['subtle', 'Subtle'],
                    ['off', 'Off'],
                  ]}
                  value={hap}
                  onPick={(v) => {
                    setHapticLevel(v);
                    setHap(v);
                    haptic(v === 'full' ? 'press' : 'tick');
                  }}
                />
                <Text style={[type.caption, { color: c.sub, marginTop: 8 }]}>{HAP_DESC[hap]}</Text>
              </View>
            ),
          },
        ],
      ],
      [
        'SAFETY',
        [
          { kind: 'nav', label: 'My reports', value: state.reports.length ? `${state.reports.length} open` : 'None', onPress: () => setSheet('reports') },
          { kind: 'nav', label: 'Community guidelines', onPress: () => setSheet('guidelines') },
          { kind: 'nav', label: 'Report a bug', value: 'Add screenshots', onPress: () => router.push('/report-bug') },
        ],
      ],
      [
        'YOUR DATA',
        [
          ...(mode === 'cloud'
            ? [
                {
                  kind: 'nav' as const,
                  label: 'Download my data',
                  value: 'A copy of everything',
                  onPress: () => {
                    showToast('Preparing your data...');
                    downloadMyData().catch((e) => showToast(e instanceof Error ? e.message : String(e)));
                  },
                },
              ]
            : []),
          { kind: 'nav' as const, label: 'Privacy Policy', value: 'Your rights', onPress: () => router.push('/privacy') },
          ...(mode === 'cloud' ? [{ kind: 'nav' as const, label: 'Two-factor authentication', onPress: () => router.push('/two-factor') }] : []),
          ...(mode === 'cloud' ? [{ kind: 'nav' as const, label: 'Change password', onPress: () => { setPw({ a: '', b: '', msg: '', ok: false }); setSheet('password'); } }] : []),
          { kind: 'danger', label: mode === 'cloud' ? 'Log out' : 'Exit demo', onPress: () => auth.signOut() },
          { kind: 'danger', label: 'Delete account', onPress: () => setSheet('delete') },
        ],
      ],
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, mode, notif, hap, theme, blocked.length, state.reports.length],
  );

  const filtered = sections
    .map(([t, rows]) => [t, rows.filter((r) => !q || r.label.toLowerCase().includes(q.toLowerCase()))] as [string, Row[]])
    .filter(([, rows]) => rows.length);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 12 }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <MonoLabel>Builder ID · {builderId(me.id)}</MonoLabel>
          <View style={{ width: 32 }} />
        </View>
        <Text style={{ fontSize: 34, lineHeight: 44, letterSpacing: -1.2, color: c.tx, marginBottom: 6, ...weight(400) }} accessibilityRole="header">
          Settings
        </Text>
        <View style={{ height: 40, marginBottom: 12, borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
          <Icon as={Search} size={17} color={c.sub} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search settings" placeholderTextColor={c.sub} style={[type.callout, { flex: 1, color: c.tx, paddingVertical: 0 }]} accessibilityLabel="Search settings" />
        </View>
        <Pressable
          onPress={() => router.push(`/profile/${me.id}`)}
          style={{ height: 76, marginBottom: 8, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }}
        >
          <Avatar name={me.name} userId={me.id} size={50} square />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 17, letterSpacing: -0.3, color: c.tx, ...weight(500) }}>{me.name}</Text>
            <Text style={[type.footnote, { color: c.sub, marginTop: 2 }]}>
              @{me.username} · <Text style={{ color: rank.color ?? c.sub }}>{rank.name}</Text> · {me.rep} Rep
            </Text>
          </View>
          <Icon as={ChevronRight} size={18} color={c.sub} />
        </Pressable>

        <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' } : undefined}>
        {filtered.map(([title, rows]) => (
          <View key={title} style={wide ? { width: '48.5%' } : undefined}>
            <MonoLabel style={{ paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 }}>{title}</MonoLabel>
            <View style={{ borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }}>
              {rows.map((r, i) => (
                <Pressable
                  key={r.label}
                  disabled={r.kind === 'custom' || r.kind === 'toggle'}
                  onPress={r.kind === 'nav' || r.kind === 'danger' ? () => { haptic(r.kind === 'danger' ? 'warning' : 'tick'); r.onPress(); } : undefined}
                  style={({ pressed }) => ({
                    minHeight: r.kind === 'toggle' && r.sub ? 62 : 50,
                    paddingHorizontal: 14,
                    paddingVertical: r.kind === 'custom' ? 14 : 0,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    borderTopWidth: i ? 0.5 : 0,
                    borderTopColor: c.bd,
                    backgroundColor: pressed ? c.s2 : 'transparent',
                  })}
                >
                  {r.kind === 'nav' ? (
                    <>
                      <Text style={[type.body, { color: c.tx, flex: 1 }]}>{r.label}</Text>
                      {r.value ? <Text style={[type.callout, { color: c.sub }]}>{r.value}</Text> : null}
                      <Icon as={ChevronRight} size={16} color={c.sub} />
                    </>
                  ) : r.kind === 'danger' ? (
                    <Text style={[type.body, { color: c.danger, flex: 1 }]}>{r.label}</Text>
                  ) : r.kind === 'toggle' ? (
                    <>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.body, { color: c.tx }]}>{r.label}</Text>
                        {r.sub ? <Text style={[type.caption, { color: c.sub, marginTop: 2 }]}>{r.sub}</Text> : null}
                      </View>
                      <Toggle on={r.on} onPress={r.onPress} disabled={r.disabled} label={r.label} />
                    </>
                  ) : (
                    r.node
                  )}
                </Pressable>
              ))}
            </View>
            {title === 'NOTIFICATIONS' ? (
              <Text style={[type.caption, { color: c.sub, paddingHorizontal: 4, paddingTop: 6 }]}>Saved on this device. Push delivery switches on once the app is connected to Firebase.</Text>
            ) : null}
          </View>
        ))}
        </View>

        <View style={{ marginTop: 20 }}>
          <InstallApp />
        </View>
        <View style={{ height: 110, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Wordmark size={18} />
          <MonoLabel style={{ fontSize: 10 }}>Made for builders · 1.0.0</MonoLabel>
        </View>
      </ScrollView>

      <Sheet
        visible={sheet === 'dm'}
        onClose={() => setSheet(null)}
        title="Who can message me"
        options={(Object.keys(DM_LABEL) as NonNullable<User['whoCanDm']>[]).map((k) => ({
          label: `${DM_LABEL[k]}${(me.whoCanDm ?? 'everyone') === k ? ' (current)' : ''}`,
          onPress: () => actions.updateMe({ whoCanDm: k }),
        }))}
      />
      <Sheet
        visible={sheet === 'friend'}
        onClose={() => setSheet(null)}
        title="Who can send friend requests"
        options={[
          { label: 'Everyone', onPress: () => actions.updateMe({ whoCanFriend: 'everyone' }) },
          { label: 'Nobody', onPress: () => actions.updateMe({ whoCanFriend: 'nobody' }) },
        ]}
      />
      <Sheet visible={sheet === 'blocked'} onClose={() => setSheet(null)} title={`Blocked · ${blocked.length}`}>
        {blocked.length ? (
          blocked.map((u) => (
            <View key={u.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Avatar name={u.name} userId={u.id} size={32} />
              <Text style={[type.body, { color: c.tx, flex: 1 }]}>{u.username}</Text>
              <Button title="Unblock" small variant="secondary" onPress={() => actions.toggleBlock(u.id)} />
            </View>
          ))
        ) : (
          <Text style={[type.callout, { color: c.sub, paddingBottom: 10 }]}>You haven&apos;t blocked anyone.</Text>
        )}
      </Sheet>
      <Sheet visible={sheet === 'reports'} onClose={() => setSheet(null)} title="My reports">
        {state.reports.length ? (
          state.reports.map((r) => (
            <Text key={r.id} style={[type.callout, { color: c.sub, paddingVertical: 4 }]}>
              {r.targetType} · {r.reason} · under review
            </Text>
          ))
        ) : (
          <Text style={[type.callout, { color: c.sub, paddingBottom: 10 }]}>No reports filed.</Text>
        )}
      </Sheet>
      <Sheet visible={sheet === 'guidelines'} onClose={() => setSheet(null)} title="Community guidelines">
        {[
          'Help first. Answer one doubt for every one you ask.',
          'No spam, no selling courses, no referral begging in DMs.',
          'Be kind about rejections, salaries and skill levels.',
          'Credit your squadmates for what they built.',
          'Report anything harmful. Mods act within 24 hours.',
        ].map((g, i) => (
          <Text key={g} style={[type.callout, { color: c.tx, paddingVertical: 5 }]}>
            {i + 1}. {g}
          </Text>
        ))}
        <Pressable onPress={() => Linking.openURL('mailto:privacy@shipyard.app')} style={{ paddingVertical: 10 }}>
          <Text style={[type.footnote, { color: c.ac }]}>Privacy and data requests (DPDP Act)</Text>
        </Pressable>
      </Sheet>
      <Sheet visible={sheet === 'password'} onClose={() => setSheet(null)} title="Change password">
        <View style={{ gap: 12 }}>
          <Input label="New password" value={pw.a} onChangeText={(a: string) => setPw({ ...pw, a, msg: '' })} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" />
          <Input label="Confirm new password" value={pw.b} onChangeText={(b: string) => setPw({ ...pw, b, msg: '' })} placeholder="Same again" secureTextEntry autoComplete="new-password" />
          {pw.msg ? <Text style={[type.footnote, { color: pw.ok ? c.ac : c.danger }]}>{pw.msg}</Text> : null}
          <Button
            title="Save password"
            loading={busy}
            onPress={async () => {
              if (pw.a.length < 8) return setPw({ ...pw, msg: 'Password needs at least 8 characters.', ok: false });
              if (pw.a !== pw.b) return setPw({ ...pw, msg: 'The two passwords do not match.', ok: false });
              setBusy(true);
              try {
                await auth.changePassword(pw.a);
                setPw({ a: '', b: '', msg: 'Saved. Use it next time you sign in.', ok: true });
              } catch (e) {
                setPw({ ...pw, msg: e instanceof Error ? e.message : String(e), ok: false });
              } finally {
                setBusy(false);
              }
            }}
          />
          <Text style={[type.caption, { color: c.sub }]}>Signed up with Google? This adds a password, so you can also sign in with email.</Text>
        </View>
      </Sheet>
      <Sheet visible={sheet === 'delete'} onClose={() => setSheet(null)} title="Delete your account?">
        <View style={{ gap: 10 }}>
          <Text style={[type.callout, { color: c.sub }]}>Your profile, messages, posts, wins and every photo, video and file you uploaded are deleted for everyone. There is no undo. Want a copy first? Use Download my data.</Text>
          {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
          <Button
            title="Yes, delete everything"
            variant="danger"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                await actions.deleteAccount();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                setBusy(false);
              }
            }}
          />
          <Button title="Cancel" variant="secondary" onPress={() => setSheet(null)} />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}
