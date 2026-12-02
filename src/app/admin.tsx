// Admin console (docs/ui-motion-spec.md "Moderation toolkit"): report queue, member lookup, appeals, audit log.
// Admins only, cloud only. Desktop: list + detail panes side by side; phone: list, then detail.
import { router } from 'expo-router';
import { Briefcase, ChevronLeft, ExternalLink, Flag, Gavel, ScrollText, Search, ShieldCheck, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip, Empty, Header, Icon, MonoLabel, Row, Screen, Tag, useWide } from '../components/ui';
import {
  actionLabel,
  adminAppeals,
  adminAuditLog,
  adminFindUsers,
  adminQueue,
  adminStats,
  adminUserAction,
  adminUserDetail,
  ago,
  decideAppeal,
  moderate,
  sanctionLabel,
  type AdminAppeal,
  type AdminStats,
  type AuditEntry,
  type ModAction,
  type QueueItem,
  type UserAction,
  type UserDetail,
  type UserHit,
} from '../data/moderation';
import { loadOpportunities, type Opportunity } from '../data/opportunities';
import { adminGrantBadge, adminGrantCosmetic, adminGrantPro } from '../data/rewards';
import { useMe, useStore } from '../data/store';
import { ADMIN_SITE } from '../lib/site';
import { pickMedia, upload } from '../data/social';
import { supabase } from '../lib/supabase';
import { OpportunityCard } from '../components/OpportunityCard';
import { haptic } from '../theme/haptics';
import { c, mono, radius, sig, type, weight } from '../theme/tokens';

type Tab = 'overview' | 'announce' | 'ads' | 'reports' | 'opps' | 'users' | 'security' | 'appeals' | 'log';

export default function Admin() {
  const { mode, auth } = useStore();
  const me = useMe();
  // The phone app and the public site never show admin tools: they live on the separate admin website only.
  if (!ADMIN_SITE) {
    return (
      <Screen>
        <Header title="Admin" back />
        <Empty icon={ShieldCheck} title="Not here" body="Shipyard admin tools live on the separate admin website." />
      </Screen>
    );
  }
  if (mode !== 'cloud' || !me?.isAdmin) {
    return (
      <Screen>
        <Header title="Shipyard admin" />
        <Empty icon={ShieldCheck} title="Admins only" body="This website is only for the Shipyard team. Your account doesn't have access." />
        <Button title="Sign out" variant="secondary" onPress={() => auth.signOut()} style={{ alignSelf: 'center' }} />
      </Screen>
    );
  }
  return <Console />;
}

const NAV: { group: string; items: { key: Tab; label: string; hint: string }[] }[] = [
  { group: 'Monitor', items: [{ key: 'overview', label: 'Overview', hint: 'Platform health, growth and what needs attention.' }] },
  {
    group: 'Trust & Safety',
    items: [
      { key: 'reports', label: 'Reports queue', hint: 'Reported posts, messages, profiles and listings, grouped by item. Oldest first.' },
      { key: 'appeals', label: 'Appeals', hint: 'Members asking you to review a removal, strike or ban.' },
      { key: 'users', label: 'Members', hint: 'Find anyone by name, @username or email. Warn, strike, suspend, ban, grant rewards, see their networks.' },
      { key: 'security', label: 'Banned networks', hint: 'IP bans for spam rings and ban evasion.' },
      { key: 'log', label: 'Audit log', hint: 'Every moderation action, who took it and why.' },
    ],
  },
  {
    group: 'Content & growth',
    items: [
      { key: 'opps', label: 'Opportunities review', hint: 'Job, gig and hackathon posts held by the scam rules or reports.' },
      { key: 'announce', label: 'Announcements', hint: 'Pinned posts on everyone\u2019s Home, with an optional notification to all members.' },
      { key: 'ads', label: 'Sponsored & collab ads', hint: 'Campaigns shown in the feed, with targeting and live results.' },
    ],
  },
];

function Console() {
  const wide = useWide();
  const { auth } = useStore();
  const me = useMe();
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [review, setReview] = useState(0);
  const [statsTick, setStatsTick] = useState(0);
  const refreshStats = useCallback(() => setStatsTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    adminStats()
      .then((s) => alive && setStats(s))
      .catch(() => {});
    supabase.rpc('admin_overview').then(({ data }) => alive && setReview(((data as Record<string, number>) ?? {}).opportunities_review ?? 0));
    return () => {
      alive = false;
    };
  }, [statsTick]);

  const badge: Partial<Record<Tab, number>> = { reports: stats?.open_targets ?? 0, appeals: stats?.open_appeals ?? 0, opps: review };
  const current = NAV.flatMap((g) => g.items).find((i) => i.key === tab);
  const page = (
    <>
      {tab === 'overview' ? <OverviewTab onOpen={setTab} stats={stats} /> : null}
      {tab === 'announce' ? <AnnounceTab /> : null}
      {tab === 'ads' ? <AdsTab /> : null}
      {tab === 'security' ? <SecurityTab /> : null}
      {tab === 'reports' ? <ReportsTab onChanged={refreshStats} /> : null}
      {tab === 'opps' ? <OppReviewTab /> : null}
      {tab === 'users' ? <UsersTab onChanged={refreshStats} /> : null}
      {tab === 'appeals' ? <AppealsTab onChanged={refreshStats} /> : null}
      {tab === 'log' ? <LogTab /> : null}
    </>
  );

  if (!wide) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 10 }}>
          <Header title="Shipyard admin" subtitle={current?.label} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
            {NAV.flatMap((g) => g.items).map((t) => (
              <Chip key={t.key} label={badge[t.key] ? `${t.label} · ${badge[t.key]}` : t.label} selected={tab === t.key} onPress={() => setTab(t.key)} />
            ))}
          </ScrollView>
        </View>
        <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 8 }}>{page}</View>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.s1 }}>
      <View style={{ width: 256, backgroundColor: '#0B0A12', paddingVertical: 20, paddingHorizontal: 14, justifyContent: 'space-between' }}>
        <View style={{ gap: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8 }}>
            <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: sig.violet, alignItems: 'center', justifyContent: 'center' }}>
              <Icon as={ShieldCheck} size={16} color="#FFFFFF" />
            </View>
            <View>
              <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]}>Shipyard</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: 'rgba(255,255,255,0.55)' }}>ADMIN CONSOLE</Text>
            </View>
          </View>
          {NAV.map((g) => (
            <View key={g.group} style={{ gap: 2 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.2, color: 'rgba(255,255,255,0.45)', paddingHorizontal: 10, marginBottom: 4 }}>{g.group.toUpperCase()}</Text>
              {g.items.map((it) => {
                const on = tab === it.key;
                const n = badge[it.key] ?? 0;
                return (
                  <Pressable
                    key={it.key}
                    onPress={() => setTab(it.key)}
                    accessibilityRole="link"
                    accessibilityState={{ selected: on }}
                    style={(st) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      height: 36,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      backgroundColor: on ? 'rgba(255,255,255,0.12)' : (st as { hovered?: boolean }).hovered ? 'rgba(255,255,255,0.06)' : 'transparent',
                    })}
                  >
                    <Text style={[type.footnote, on ? weight(600) : weight(400), { color: on ? '#FFFFFF' : 'rgba(255,255,255,0.75)', flex: 1 }]}>{it.label}</Text>
                    {n ? (
                      <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: it.key === 'reports' ? '#EF4444' : sig.violet, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[type.tiny, weight(600), { color: '#FFFFFF' }]}>{n}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={{ gap: 6, paddingHorizontal: 8 }}>
          <Text style={[type.caption, { color: 'rgba(255,255,255,0.8)' }]} numberOfLines={1}>
            {me?.name ?? 'Admin'}
          </Text>
          <Pressable onPress={() => auth.signOut()} accessibilityRole="button">
            <Text style={[type.caption, { color: 'rgba(255,255,255,0.55)' }]}>Sign out</Text>
          </Pressable>
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 28, paddingVertical: 16, backgroundColor: c.bg, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 22, letterSpacing: -0.5, color: c.tx, ...weight(600) }}>{current?.label}</Text>
            <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
              {current?.hint}
            </Text>
          </View>
          <Button title="Refresh" small variant="secondary" onPress={refreshStats} />
        </View>
        <View key={statsTick} style={{ flex: 1, paddingHorizontal: 28, paddingTop: 20, backgroundColor: c.s1 }}>
          {page}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- layout helpers
/** Two panes on desktop; on phones the detail replaces the list while something is selected. */
function Panes({ list, detail, hasSelection, onBack }: { list: React.ReactNode; detail: React.ReactNode; hasSelection: boolean; onBack: () => void }) {
  const wide = useWide();
  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', gap: 20 }}>
        <ScrollView style={{ width: 420, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
          {list}
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 60 }}>
          {detail}
        </ScrollView>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: hasSelection ? 14 : 8, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      {hasSelection ? (
        <>
          <Pressable onPress={onBack} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityRole="button">
            <Icon as={ChevronLeft} size={18} color={c.ac} />
            <Text style={[type.callout, { color: c.ac }]}>Back to list</Text>
          </Pressable>
          {detail}
        </>
      ) : (
        list
      )}
    </ScrollView>
  );
}

function ListItem({ selected, onPress, children }: { selected: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => ({
        backgroundColor: selected ? c.acSoft : pressed ? c.s2 : c.s1,
        borderColor: selected ? c.ac : c.bd,
        borderWidth: 0.5,
        borderRadius: 14,
        padding: 12,
        gap: 4,
      })}
    >
      {children}
    </Pressable>
  );
}

function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 10 }}>
      {title ? <MonoLabel>{title}</MonoLabel> : null}
      {children}
    </View>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return <Text style={[type.footnote, { color: c.danger }]}>{text}</Text>;
}

function Field({ value, onChangeText, placeholder, multiline, keyboardType }: { value: string; onChangeText: (s: string) => void; placeholder: string; multiline?: boolean; keyboardType?: 'number-pad' }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={c.faint}
      multiline={multiline}
      keyboardType={keyboardType}
      style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 10, minHeight: multiline ? 70 : undefined, textAlignVertical: multiline ? 'top' : 'center' }]}
    />
  );
}

function Loading() {
  return <ActivityIndicator color={c.ac} style={{ marginTop: 24 }} />;
}

// ---------------------------------------------------------------- reports
const REPORT_ACTIONS: { key: ModAction; label: string; hint: string }[] = [
  { key: 'dismiss', label: 'Dismiss', hint: 'No rule broken. Closes every open report on this item.' },
  { key: 'warn', label: 'Warn', hint: 'Sends an official warning. Content stays, no strike.' },
  { key: 'remove', label: 'Remove', hint: 'Replaces the content with a removal notice. No strike.' },
  { key: 'remove_strike', label: 'Remove + strike', hint: 'Removes, -50 Rep, next strike on the ladder: 1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban.' },
  { key: 'suspend', label: 'Suspend', hint: 'Suspends the account for N days (1-365).' },
  { key: 'ban', label: 'Ban', hint: 'Permanent ban. Use for severe harm: threats, private info, sexual content, scams.' },
];

function ReportsTab({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    adminQueue()
      .then((d) => {
        if (!alive) return;
        setItems(d);
        setError(null);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [tick]);

  const item = items?.find((i) => i.report_id === sel) ?? null;
  const list = !items ? (
    error ? <ErrorLine text={error} /> : <Loading />
  ) : items.length === 0 ? (
    <Empty icon={ShieldCheck} title="Queue is clear" body="No open reports. Filters and rate limits are catching the rest." />
  ) : (
    items.map((r) => (
      <ListItem key={r.report_id} selected={sel === r.report_id} onPress={() => setSel(r.report_id)}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={6}>
            <Tag label={r.target_type} mono />
            <Text style={[type.footnote, { color: c.danger }]}>
              {r.reporter_count} reporter{r.reporter_count === 1 ? '' : 's'}
            </Text>
          </Row>
          <Text style={[type.caption, { color: c.sub }]}>{ago(r.first_at, now)}</Text>
        </Row>
        <Text style={[type.callout, { color: c.tx }]} numberOfLines={2}>
          {r.info.title ? `${r.info.title}: ` : ''}
          {r.info.preview || '[empty]'}
        </Text>
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          {r.reasons.map((x) => `${x.reason}${x.n > 1 ? ` x${x.n}` : ''}`).join(' · ')}
        </Text>
      </ListItem>
    ))
  );

  return (
    <Panes
      hasSelection={!!item}
      onBack={() => setSel(null)}
      list={list}
      detail={
        item ? (
          <ReportDetail
            key={item.report_id}
            item={item}
            now={now}
            onDone={() => {
              setSel(null);
              setTick((n) => n + 1);
              onChanged();
            }}
          />
        ) : (
          <Empty icon={Flag} title="Pick a report" body="Select an item on the left to see the content, who reported it and why." />
        )
      }
    />
  );
}

function ReportDetail({ item, now, onDone }: { item: QueueItem; now: number; onDone: () => void }) {
  const { showToast } = useStore();
  const [action, setAction] = useState<ModAction>('remove');
  const [reason, setReason] = useState(item.reasons[0]?.reason ?? '');
  const [days, setDays] = useState('7');
  const [removeContent, setRemoveContent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = REPORT_ACTIONS.find((a) => a.key === action)?.hint;
  const href = item.info.href;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await moderate(item.report_id, action, reason.trim(), action === 'suspend' ? Number(days) || 7 : undefined, removeContent);
      haptic('success');
      showToast(res.strike_level ? `Done. Strike ${res.strike_level} of 4 applied.` : 'Done. Logged to the audit log.');
      onDone();
    } catch (e) {
      haptic('warning');
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Panel title={`${item.target_type} · ${item.info.context}`}>
        {item.info.title ? <Text style={[type.headline, { color: c.tx }]}>{item.info.title}</Text> : null}
        <View style={{ backgroundColor: c.s2, borderRadius: 12, padding: 12 }}>
          <Text style={[type.body, { color: c.tx }]}>{item.info.preview || '[empty]'}</Text>
        </View>
        <Row style={{ flexWrap: 'wrap' }} gap={12}>
          {item.info.author ? (
            <Pressable onPress={() => router.push(`/profile/${item.info.author}`)}>
              <Text style={[type.footnote, { color: c.ac }]}>
                By {item.author_name ?? 'unknown'}
                {item.author_username ? ` @${item.author_username}` : ''}
              </Text>
            </Pressable>
          ) : (
            <Text style={[type.footnote, { color: c.sub }]}>Author unknown</Text>
          )}
          <Text style={[type.footnote, { color: item.author_strikes ? c.danger : c.sub }]}>
            {item.author_strikes} active strike{item.author_strikes === 1 ? '' : 's'}
          </Text>
          {item.author_banned ? <Tag label="Banned" tone="orange" /> : null}
          {item.removed ? <Tag label="Already removed" tone="grey" /> : null}
          {item.info.missing ? <Tag label="Deleted" tone="grey" /> : null}
          {item.target_type === 'opportunity' && item.info.status ? <Tag label={`Status: ${item.info.status}`} tone="outline" /> : null}
          {href ? (
            <Pressable onPress={() => router.push(href as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon as={ExternalLink} size={14} color={c.ac} />
              <Text style={[type.footnote, { color: c.ac }]}>Open</Text>
            </Pressable>
          ) : null}
        </Row>
      </Panel>

      <Panel title={`${item.report_count} report${item.report_count === 1 ? '' : 's'} · ${item.reporter_count} reporter${item.reporter_count === 1 ? '' : 's'}`}>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {item.reasons.map((r) => (
            <Tag key={r.reason} label={`${r.reason}${r.n > 1 ? ` x${r.n}` : ''}`} tone="orange" />
          ))}
        </Row>
        {item.reporters.map((r, i) => (
          <Row key={i} style={{ justifyContent: 'space-between' }}>
            <Text style={[type.footnote, { color: c.tx, flex: 1 }]} numberOfLines={1}>
              {r.name ?? 'Deleted account'}
              {r.username ? ` @${r.username}` : ''} · {r.reason}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>{ago(r.at, now)}</Text>
          </Row>
        ))}
      </Panel>

      <Panel title="Action">
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {REPORT_ACTIONS.map((a) => (
            <Chip key={a.key} label={a.label} selected={action === a.key} onPress={() => setAction(a.key)} color={a.key === 'ban' ? c.danger : undefined} />
          ))}
        </Row>
        {hint ? <Text style={[type.footnote, { color: c.sub }]}>{hint}</Text> : null}
        <Field value={reason} onChangeText={setReason} placeholder="Reason (shown to the member and kept in the audit log)" />
        {action === 'suspend' ? <Field value={days} onChangeText={(t) => setDays(t.replace(/[^0-9]/g, ''))} placeholder="Days" keyboardType="number-pad" /> : null}
        {(action === 'suspend' || action === 'ban') && item.target_type !== 'user' ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[type.callout, { color: c.tx }]}>Also remove the reported content</Text>
            <Switch value={removeContent} onValueChange={setRemoveContent} trackColor={{ true: c.ac, false: c.s2 }} />
          </Row>
        ) : null}
        <ErrorLine text={error} />
        <Button
          title={action === 'dismiss' ? 'Dismiss reports' : `Apply: ${REPORT_ACTIONS.find((a) => a.key === action)?.label}`}
          variant={action === 'ban' || action === 'suspend' ? 'danger' : 'primary'}
          loading={busy}
          disabled={action !== 'dismiss' && reason.trim().length < 3}
          onPress={submit}
        />
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------- members
const USER_ACTIONS: { key: UserAction; label: string; days?: boolean }[] = [
  { key: 'warn', label: 'Warn' },
  { key: 'strike', label: 'Strike' },
  { key: 'mute', label: 'Mute', days: true },
  { key: 'unmute', label: 'Unmute' },
  { key: 'suspend', label: 'Suspend', days: true },
  { key: 'unsuspend', label: 'Unsuspend' },
  { key: 'ban', label: 'Ban' },
  { key: 'unban', label: 'Unban' },
  { key: 'make_pool_mod', label: 'Make Pool mod' },
  { key: 'remove_pool_mod', label: 'Remove Pool mod' },
];

function UsersTab({ onChanged }: { onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<UserHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);

  const search = async () => {
    setError(null);
    try {
      setHits(await adminFindUsers(q));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const list = (
    <>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={search}
            placeholder="Name, @username, email or id"
            placeholderTextColor={c.faint}
            autoCapitalize="none"
            style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 10 }]}
          />
        </View>
        <Button title="Search" icon={Search} small onPress={search} disabled={q.trim().length < 2} />
      </Row>
      <ErrorLine text={error} />
      {hits === null ? (
        <Text style={[type.footnote, { color: c.sub }]}>Search for a member to see strikes, history and actions.</Text>
      ) : hits.length === 0 ? (
        <Empty title="No members found" />
      ) : (
        hits.map((u) => (
          <ListItem key={u.id} selected={sel === u.id} onPress={() => setSel(u.id)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                {u.name} <Text style={{ color: c.sub }}>@{u.username}{u.email ? ` · ${u.email}` : ''}</Text>
              </Text>
              <Row gap={4}>
                {u.is_admin ? <Tag label="Admin" mono /> : null}
                {u.is_pool_mod ? <Tag label="Pool mod" mono /> : null}
                {u.banned ? <Tag label="Banned" tone="orange" /> : null}
              </Row>
            </Row>
            <Text style={[type.caption, { color: c.sub }]}>
              {u.rep} Rep · {u.strikes} active strike{u.strikes === 1 ? '' : 's'}
            </Text>
          </ListItem>
        ))
      )}
    </>
  );
  return (
    <Panes
      hasSelection={!!sel}
      onBack={() => setSel(null)}
      list={list}
      detail={sel ? <UserPanel key={sel} userId={sel} onChanged={() => { onChanged(); search(); }} /> : <Empty icon={Users} title="Member lookup" body="Search, then pick a member." />}
    />
  );
}

function UserPanel({ userId, onChanged }: { userId: string; onChanged: () => void }) {
  const { showToast } = useStore();
  const [d, setD] = useState<UserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<UserAction>('warn');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    adminUserDetail(userId)
      .then((x) => {
        if (!alive) return;
        setD(x);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [userId, tick]);

  if (!d) return error ? <ErrorLine text={error} /> : <Loading />;
  const u = d.user;
  const meta = USER_ACTIONS.find((a) => a.key === action);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await adminUserAction(u.id, action, reason.trim(), meta?.days && days ? Number(days) : undefined);
      haptic('success');
      showToast(res.strike_level ? `Strike ${res.strike_level} of 4 applied.` : 'Done. Logged to the audit log.');
      setReason('');
      setTick((n) => n + 1);
      onChanged();
    } catch (e) {
      haptic('warning');
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const sanctions = [
    u.banned ? 'Banned' : null,
    u.suspended_until && new Date(u.suspended_until).getTime() > now ? `Suspended until ${new Date(u.suspended_until).toLocaleString()}` : null,
    u.muted_until && new Date(u.muted_until).getTime() > now ? `Muted until ${new Date(u.muted_until).toLocaleString()}` : null,
  ].filter(Boolean);

  return (
    <>
      <Panel>
        <Pressable onPress={() => router.push(`/profile/${u.id}`)}>
          <Text style={[type.title2, { color: c.tx }]}>{u.name}</Text>
          <Text style={[type.footnote, { color: c.ac }]}>@{u.username}</Text>
        </Pressable>
        {u.bio ? <Text style={[type.callout, { color: c.sub }]}>{u.bio}</Text> : null}
        <Text style={[type.footnote, { color: c.sub }]}>
          {u.rep} Rep · joined {ago(u.created_at, now)} · last seen {u.last_seen_at ? ago(u.last_seen_at, now) : 'never'} · {d.reports_against} reports against · {d.reports_filed} filed
        </Text>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {u.is_admin ? <Tag label="Admin" mono /> : null}
          {u.is_pool_mod ? <Tag label="Pool mod" mono /> : null}
          {sanctions.length ? sanctions.map((s) => <Tag key={s!} label={s!} tone="orange" />) : <Tag label="In good standing" tone="green" />}
        </Row>
      </Panel>

      <Panel title="Act on this account">
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {USER_ACTIONS.map((a) => (
            <Chip key={a.key} label={a.label} selected={action === a.key} onPress={() => setAction(a.key)} />
          ))}
        </Row>
        <Text style={[type.footnote, { color: c.sub }]}>
          {action === 'strike' ? `Next strike: ${Math.min(4, d.strikes.filter((s) => !s.reversed).length + 1)} of 4 (1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban).` : 'The member is notified with your reason.'}
        </Text>
        <Field value={reason} onChangeText={setReason} placeholder="Reason" />
        {meta?.days ? <Field value={days} onChangeText={(t) => setDays(t.replace(/[^0-9]/g, ''))} placeholder={action === 'mute' ? 'Days (default 1)' : 'Days (default 7)'} keyboardType="number-pad" /> : null}
        <ErrorLine text={error} />
        <Button title={`Apply: ${meta?.label}`} variant={action === 'ban' || action === 'suspend' ? 'danger' : 'primary'} loading={busy} disabled={reason.trim().length < 3} onPress={submit} />
      </Panel>

      <RewardsPanel userId={u.id} />
      <IpPanel userId={u.id} />

      <Panel title={`Strikes (${d.strikes.length})`}>
        {d.strikes.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No strikes.</Text> : null}
        {d.strikes.map((s) => (
          <Row key={s.id} style={{ justifyContent: 'space-between' }}>
            <Text style={[type.footnote, { color: s.reversed ? c.faint : c.tx, flex: 1, textDecorationLine: s.reversed ? 'line-through' : 'none' }]} numberOfLines={2}>
              Strike {s.level}: {s.reason}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>{ago(s.created_at, now)}</Text>
          </Row>
        ))}
      </Panel>

      <Panel title="History">
        {d.actions.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No moderation history.</Text> : null}
        {d.actions.map((a) => (
          <View key={a.id} style={{ gap: 2 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={[type.footnote, { color: c.tx, ...weight(500) }]}>
                {actionLabel(a.action)}
                {a.scope !== 'platform' ? ` · ${a.scope}` : ''}
                {a.reversed_at ? ' · reversed' : ''}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>{ago(a.created_at, now)}</Text>
            </Row>
            <Text style={[type.caption, { color: c.sub }]}>
              {a.reason || 'No reason'} · by {a.actor_name ?? 'system'}
              {sanctionLabel(a.sanction, a.sanction_until, a.strike_level) ? ` · ${sanctionLabel(a.sanction, a.sanction_until, a.strike_level)}` : ''}
            </Text>
          </View>
        ))}
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------- appeals
function AppealsTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const [items, setItems] = useState<AdminAppeal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    adminAppeals(status)
      .then((d) => {
        if (!alive) return;
        setItems(d);
        setError(null);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [status, tick]);

  const item = items?.find((a) => a.id === sel) ?? null;
  const list = (
    <>
      <Row gap={8}>
        <Chip label="Open" selected={status === 'open'} onPress={() => setStatus('open')} />
        <Chip label="All" selected={status === 'all'} onPress={() => setStatus('all')} />
      </Row>
      <ErrorLine text={error} />
      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty icon={Gavel} title="No appeals" body={status === 'open' ? 'Nothing waiting for review.' : 'No appeals have been filed yet.'} />
      ) : (
        items.map((a) => (
          <ListItem key={a.id} selected={sel === a.id} onPress={() => setSel(a.id)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                {a.user_name ?? 'Member'} <Text style={{ color: c.sub }}>@{a.username}</Text>
              </Text>
              <Tag label={a.status} tone={a.status === 'open' ? 'blue' : a.status === 'overturned' ? 'green' : 'grey'} />
            </Row>
            <Text style={[type.caption, { color: c.sub }]}>
              {actionLabel(a.action)} · {a.reason} · {ago(a.created_at, now)}
            </Text>
            <Text style={[type.footnote, { color: c.tx }]} numberOfLines={2}>
              {a.text}
            </Text>
          </ListItem>
        ))
      )}
    </>
  );
  return (
    <Panes
      hasSelection={!!item}
      onBack={() => setSel(null)}
      list={list}
      detail={
        item ? (
          <AppealDetail
            key={item.id}
            a={item}
            now={now}
            onDone={() => {
              setTick((n) => n + 1);
              onChanged();
            }}
          />
        ) : (
          <Empty icon={Gavel} title="Pick an appeal" body="Approving reverses the action: content is restored, the strike is voided and the sanction lifted." />
        )
      }
    />
  );
}

function AppealDetail({ a, now, onDone }: { a: AdminAppeal; now: number; onDone: () => void }) {
  const { showToast } = useStore();
  const [note, setNote] = useState(a.note ?? '');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const decide = async (d: 'approve' | 'reject') => {
    setBusy(d);
    setError(null);
    try {
      await decideAppeal(a.id, d, note.trim());
      haptic('success');
      showToast(d === 'approve' ? 'Appeal approved. Action reversed and member notified.' : 'Appeal rejected. Member notified.');
      onDone();
    } catch (e) {
      haptic('warning');
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const sanction = sanctionLabel(a.sanction, a.sanction_until, a.strike_level);
  return (
    <>
      <Panel title="Appeal">
        <Pressable onPress={() => router.push(`/profile/${a.user_id}`)}>
          <Text style={[type.headline, { color: c.tx }]}>
            {a.user_name ?? 'Member'} <Text style={{ color: c.ac }}>@{a.username}</Text>
          </Text>
        </Pressable>
        <Text style={[type.body, { color: c.tx }]}>{a.text}</Text>
        <Text style={[type.caption, { color: c.sub }]}>Filed {ago(a.created_at, now)}</Text>
      </Panel>
      <Panel title="Original action">
        <Text style={[type.bodyMedium, { color: c.tx }]}>
          {actionLabel(a.action)}
          {a.scope !== 'platform' ? ` · ${a.scope}` : ''}
        </Text>
        <Text style={[type.footnote, { color: c.sub }]}>
          Reason: {a.reason || 'none'} · by {a.actor_name ?? 'system'} · {ago(a.action_at, now)}
          {sanction ? ` · ${sanction}` : ''}
        </Text>
        {a.content ? (
          <View style={{ backgroundColor: c.s2, borderRadius: 12, padding: 12 }}>
            <MonoLabel>Removed content</MonoLabel>
            <Text style={[type.callout, { color: c.tx, marginTop: 4 }]}>{a.content}</Text>
          </View>
        ) : null}
      </Panel>
      {a.status === 'open' ? (
        <Panel title="Decision">
          <Field value={note} onChangeText={setNote} placeholder="Note to the member (required)" multiline />
          <ErrorLine text={error} />
          <Row gap={8}>
            <Button title="Approve and reverse" loading={busy === 'approve'} disabled={note.trim().length < 3} onPress={() => decide('approve')} style={{ flex: 1 }} />
            <Button title="Reject" variant="danger" loading={busy === 'reject'} disabled={note.trim().length < 3} onPress={() => decide('reject')} style={{ flex: 1 }} />
          </Row>
        </Panel>
      ) : (
        <Panel title={`Decided: ${a.status}`}>
          <Text style={[type.callout, { color: c.tx }]}>{a.note}</Text>
        </Panel>
      )}
    </>
  );
}

// ---------------------------------------------------------------- audit log
function LogTab() {
  const [items, setItems] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [more, setMore] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    adminAuditLog(100)
      .then((d) => {
        if (!alive) return;
        setItems(d);
        setMore(d.length === 100);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const loadMore = async () => {
    if (!items?.length) return;
    try {
      const d = await adminAuditLog(100, items[items.length - 1].created_at);
      setItems([...items, ...d]);
      setMore(d.length === 100);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const item = items?.find((a) => a.id === sel) ?? null;
  const list = !items ? (
    error ? <ErrorLine text={error} /> : <Loading />
  ) : items.length === 0 ? (
    <Empty icon={ScrollText} title="No actions yet" body="Every moderator action is recorded here." />
  ) : (
    <>
      {items.map((a) => (
        <ListItem key={a.id} selected={sel === a.id} onPress={() => setSel(a.id)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[type.footnote, { color: c.tx, ...weight(500) }]}>
              {actionLabel(a.action)}
              {a.reversed_at ? ' · reversed' : ''}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>{ago(a.created_at, now)}</Text>
          </Row>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            {a.actor_name ?? 'system'} {'->'} {a.target_name ? `@${a.target_username}` : a.target_type} · {a.scope}
          </Text>
        </ListItem>
      ))}
      {more ? <Button title="Load older" variant="secondary" small onPress={loadMore} /> : null}
    </>
  );
  return (
    <Panes
      hasSelection={!!item}
      onBack={() => setSel(null)}
      list={list}
      detail={
        item ? (
          <Panel title={new Date(item.created_at).toLocaleString()}>
            <Text style={[type.headline, { color: c.tx }]}>{actionLabel(item.action)}</Text>
            <Text style={[type.callout, { color: c.tx }]}>Reason: {item.reason || 'none'}</Text>
            <Text style={[type.footnote, { color: c.sub }]}>Moderator: {item.actor_name ?? 'system'}</Text>
            <Text style={[type.footnote, { color: c.sub }]}>
              Target: {item.target_type} {item.target_id}
              {item.target_name ? ` (${item.target_name} @${item.target_username})` : ''}
            </Text>
            <Text style={[type.footnote, { color: c.sub }]}>Scope: {item.scope}</Text>
            {sanctionLabel(item.sanction, item.sanction_until, item.strike_level) ? (
              <Text style={[type.footnote, { color: c.sub }]}>Sanction: {sanctionLabel(item.sanction, item.sanction_until, item.strike_level)}</Text>
            ) : null}
            {item.has_snapshot ? <Text style={[type.footnote, { color: c.sub }]}>Original content kept for appeals.</Text> : null}
            {item.reversed_at ? (
              <Text style={[type.footnote, { color: c.greenText }]}>
                Reversed {new Date(item.reversed_at).toLocaleString()}: {item.reverse_note}
              </Text>
            ) : null}
            {item.target_user ? (
              <Pressable onPress={() => router.push(`/profile/${item.target_user}`)}>
                <Text style={[type.footnote, { color: c.ac }]}>Open member profile</Text>
              </Pressable>
            ) : null}
          </Panel>
        ) : (
          <Empty icon={ScrollText} title="Audit log" body="Pick an entry to see the full record." />
        )
      }
    />
  );
}

/** Opportunities held for review (risk flags or reports). Approve / hide / remove from the opportunity page. */
function OppReviewTab() {
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    loadOpportunities({ scope: 'review' })
      .then((r) => alive && setItems(r))
      .catch((e) => alive && setErr(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);
  if (err) return <ErrorLine text={err} />;
  if (!items) return <Loading />;
  if (!items.length) return <Empty icon={Briefcase} title="Nothing to review" body="Posts flagged by the scam rules or hidden by reports show up here." />;
  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
      {items.map((o) => (
        <Pressable key={o.id} onPress={() => router.push(`/opportunities/${o.id}` as never)}>
          <OpportunityCard o={o} now={now} />
        </Pressable>
      ))}
    </ScrollView>
  );
}
// ---------------------------------------------------------------- Overview
type Overview = Record<string, number>;
const OVERVIEW: [string, string][] = [
  ['members', 'Members'],
  ['new_today', 'New today'],
  ['new_week', 'New this week'],
  ['online_now', 'Online now'],
  ['active_today', 'Active today'],
  ['posts_today', 'Posts today'],
  ['messages_today', 'Messages today'],
  ['stories_live', 'Live stories'],
  ['calls_today', 'Calls today'],
  ['opportunities_open', 'Open opportunities'],
  ['opportunities_review', 'Opportunities to review'],
  ['threads', 'Threads'],
  ['learning_pods', 'Learning Pods'],
  ['announcements', 'Pinned announcements'],
];

function OverviewTab({ onOpen, stats }: { onOpen: (t: Tab) => void; stats: AdminStats | null }) {
  const [o, setO] = useState<Overview | null>(null);
  const [series, setSeries] = useState<{ day: string; members: number; posts: number; messages: number; reports: number }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    supabase.rpc('admin_overview').then(({ data, error }) => {
      if (!alive) return;
      if (error) setErr(error.message);
      else setO(data as Overview);
    });
    supabase.rpc('admin_timeseries', { p_days: 14 }).then(({ data }) => alive && setSeries((data as typeof series) ?? []));
    return () => {
      alive = false;
    };
  }, []);
  if (err) return <ErrorLine text={err} />;
  if (!o) return <Loading />;
  const attention: { label: string; value: string; tone: string; tab: Tab }[] = [
    { label: 'Open reports', value: String(stats?.open_targets ?? 0), tone: (stats?.open_targets ?? 0) ? '#EF4444' : c.tx, tab: 'reports' },
    { label: 'Oldest report waiting', value: stats?.oldest_open ? ago(stats.oldest_open, now) : 'none', tone: c.tx, tab: 'reports' },
    { label: 'Open appeals', value: String(stats?.open_appeals ?? 0), tone: (stats?.open_appeals ?? 0) ? sig.violet : c.tx, tab: 'appeals' },
    { label: 'Opportunities to review', value: String(o.opportunities_review ?? 0), tone: (o.opportunities_review ?? 0) ? '#F59E0B' : c.tx, tab: 'opps' },
    { label: 'Banned / suspended', value: `${stats?.banned ?? 0} / ${stats?.suspended ?? 0}`, tone: c.tx, tab: 'users' },
    { label: 'Actions this week', value: String(stats?.actions_week ?? 0), tone: c.tx, tab: 'log' },
  ];
  const card = { padding: 16, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.bg } as const;
  const chart = (key: 'members' | 'posts' | 'messages' | 'reports', label: string, color: string) => {
    const data = series ?? [];
    const max = Math.max(1, ...data.map((d) => d[key]));
    const total = data.reduce((a, d) => a + d[key], 0);
    return (
      <View key={key} style={[card, { flexGrow: 1, minWidth: 260, flexBasis: 0, gap: 10 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={[type.footnote, weight(600), { color: c.tx }]}>{label}</Text>
          <Text style={[type.caption, { color: c.sub }]}>{total.toLocaleString()} in 14 days</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 90 }} accessibilityLabel={`${label}: ${data.map((d) => d[key]).join(', ')}`}>
          {data.map((d) => (
            <View key={d.day} style={{ flex: 1, height: Math.max(2, (d[key] / max) * 90), borderRadius: 3, backgroundColor: d[key] ? color : c.s2 }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[type.tiny, { color: c.faint }]}>{data[0] ? new Date(data[0].day).toLocaleDateString([], { day: 'numeric', month: 'short' }) : ''}</Text>
          <Text style={[type.tiny, { color: c.faint }]}>Today</Text>
        </View>
      </View>
    );
  };
  const actions: { label: string; onPress: () => void }[] = [
    { label: 'Post an announcement', onPress: () => onOpen('announce') },
    { label: 'Run a sponsored or collab ad', onPress: () => onOpen('ads') },
    { label: 'Post a job, gig or hackathon', onPress: () => router.push('/opportunities/new') },
    { label: 'Find a member', onPress: () => onOpen('users') },
    { label: 'Ambassador applications', onPress: () => router.push('/ambassadors') },
  ];
  return (
    <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 40 }}>
      <MonoLabel>Needs attention</MonoLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {attention.map((a) => (
          <Pressable key={a.label} onPress={() => onOpen(a.tab)} style={[card, { minWidth: 170, maxWidth: 260, flexGrow: 1, flexBasis: 170 }]} accessibilityRole="link">
            <Text style={{ fontSize: 26, letterSpacing: -0.8, color: a.tone, ...weight(600) }}>{a.value}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
      <MonoLabel>Platform</MonoLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {OVERVIEW.filter(([k]) => k !== 'opportunities_review').map(([k, label]) => (
          <View key={k} style={[card, { minWidth: 150, maxWidth: 230, flexGrow: 1, flexBasis: 150 }]}>
            <Text style={{ fontSize: 22, letterSpacing: -0.6, color: c.tx, ...weight(600) }}>{(o[k] ?? 0).toLocaleString()}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{label}</Text>
          </View>
        ))}
      </View>
      <MonoLabel>Last 14 days</MonoLabel>
      {series ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {chart('members', 'New members', sig.violet)}
          {chart('posts', 'Posts', '#0EA5E9')}
          {chart('messages', 'Messages', '#16A34A')}
          {chart('reports', 'Reports filed', '#EF4444')}
        </View>
      ) : (
        <Loading />
      )}
      <MonoLabel>Quick actions</MonoLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {actions.map((a) => (
          <Button key={a.label} title={a.label} small variant="secondary" onPress={a.onPress} />
        ))}
      </View>
    </ScrollView>
  );
}
// ---------------------------------------------------------------- Announce & ads
const KINDS = [
  { key: 'announcement', label: 'Announcement' },
  { key: 'hiring', label: 'Hiring / recruitment' },
  { key: 'hackathon', label: 'Hackathon' },
  { key: 'sponsored', label: 'Sponsored ad' },
] as const;
type Ann = { id: string; title: string; body: string; flair: string; link: string | null; pinned: boolean; created_at: string };

function AnnounceTab() {
  const { showToast } = useStore();
  const [kind, setKind] = useState<(typeof KINDS)[number]['key']>('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [list, setList] = useState<Ann[] | null>(null);
  const [tick, setTick] = useState(0);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    supabase.rpc('admin_announcements').then(({ data }) => alive && setList((data as Ann[]) ?? []));
    return () => {
      alive = false;
    };
  }, [tick]);
  const publish = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('admin_announce', { p_kind: kind, p_title: title.trim(), p_body: body.trim(), p_link: link.trim() || null, p_notify: notify });
    setBusy(false);
    if (error) return setErr(error.message);
    haptic('success');
    showToast(notify ? 'Published, pinned on Home and sent to every member.' : 'Published and pinned on Home.');
    setTitle('');
    setBody('');
    setLink('');
    setTick((n) => n + 1);
  };
  const pin = async (a: Ann) => {
    const { error } = await supabase.rpc('admin_pin_post', { p_id: a.id, p_pinned: !a.pinned });
    if (error) showToast(error.message);
    else setTick((n) => n + 1);
  };
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Panel title="New announcement">
        <Text style={[type.footnote, { color: c.sub }]}>
          Posted from your account with a label, pinned at the top of everyone&apos;s Home feed. For job and hackathon listings with apply tracking, use Post a job, gig or hackathon.
        </Text>
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </Row>
        <Field value={title} onChangeText={setTitle} placeholder="Title (e.g. Acme is hiring 20 frontend interns)" />
        <Field value={body} onChangeText={setBody} placeholder="Details" multiline />
        <Field value={link} onChangeText={setLink} placeholder="Link (optional): apply page, registration, company site" />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={[type.callout, { color: c.tx }]}>Notify every member</Text>
          <Switch value={notify} onValueChange={setNotify} />
        </Row>
        <ErrorLine text={err} />
        <Button title="Publish" loading={busy} disabled={title.trim().length < 4} onPress={publish} />
        <Button title="Post a job, gig or hackathon listing instead" variant="secondary" small onPress={() => router.push('/opportunities/new')} />
      </Panel>
      <Panel title="Published">
        {!list ? <Loading /> : null}
        {list && !list.length ? <Text style={[type.footnote, { color: c.sub }]}>Nothing published yet.</Text> : null}
        {list?.map((a) => (
          <View key={a.id} style={{ gap: 4, paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={[type.callout, weight(500), { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {a.flair} · {a.title}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>{ago(a.created_at, now)}</Text>
            </Row>
            <Row gap={8}>
              <Button title="Open" small variant="secondary" onPress={() => router.push(`/post/${a.id}`)} />
              <Button title={a.pinned ? 'Unpin' : 'Pin again'} small variant="secondary" onPress={() => pin(a)} />
            </Row>
          </View>
        ))}
      </Panel>
    </ScrollView>
  );
}

// ---------------------------------------------------------------- rewards for one member
function RewardsPanel({ userId }: { userId: string }) {
  const { showToast } = useStore();
  const [badges, setBadges] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<{ id: string; name: string; type: string; unlock_kind: string }[]>([]);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    supabase.from('badges_catalog').select('id, name').order('name').then(({ data }) => setBadges((data as { id: string; name: string }[]) ?? []));
    supabase.from('cosmetics').select('id, name, type, unlock_kind').order('sort').then(({ data }) => setItems((data as { id: string; name: string; type: string; unlock_kind: string }[]) ?? []));
  }, []);
  const run = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      haptic('success');
      showToast(`${label}. They were notified.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const certified = items.filter((x) => x.unlock_kind === 'admin');
  const shown = showAll ? items.filter((x) => x.unlock_kind !== 'default') : certified;
  return (
    <Panel title="Rewards">
      <Text style={[type.footnote, { color: c.sub }]}>Certified items and badges can only come from the Shipyard team. Everything is logged.</Text>
      <MonoLabel>Grant a badge</MonoLabel>
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {badges.map((b) => (
          <Chip key={b.id} label={b.name} onPress={() => run(`Badge "${b.name}" granted`, () => adminGrantBadge(userId, b.id))} />
        ))}
      </Row>
      <MonoLabel>{showAll ? 'Grant any item' : 'Grant a certified item'}</MonoLabel>
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {shown.map((x) => (
          <Chip key={x.id} label={`${x.name} · ${x.type.replace('_', ' ')}`} onPress={() => run(`"${x.name}" granted`, () => adminGrantCosmetic(userId, x.id))} />
        ))}
      </Row>
      <Row gap={8}>
        <Button title={showAll ? 'Show certified only' : 'Show every item'} small variant="secondary" onPress={() => setShowAll(!showAll)} />
        <Button title="Grant Pro for 30 days" small variant="secondary" onPress={() => run('Pro granted for 30 days', () => adminGrantPro(userId, 30, 'Granted by the Shipyard team'))} />
      </Row>
    </Panel>
  );
}

// ---------------------------------------------------------------- sponsored / collab ads
type AdRow = { id: string; advertiser: string; headline: string; status: string; partner_username: string | null; impressions: number; clicks: number; every_n: number; ends_at: string | null; target_stacks: string[]; target_cities: string[] };
const AD_STACKS = ['React', 'React Native', 'Flutter', 'Node.js', 'Python', 'Java', 'Go', 'Next.js', 'ML / AI', 'DevOps', 'UI/UX', 'DSA'];
const AD_CITIES = ['Chennai', 'Bengaluru', 'Coimbatore', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi', 'Remote'];

function AdsTab() {
  const { showToast } = useStore();
  const me = useMe();
  const [list, setList] = useState<AdRow[] | null>(null);
  const [tick, setTick] = useState(0);
  const [f, setF] = useState({ advertiser: '', advertiser_url: '', partner_username: '', headline: '', body: '', cta_label: 'Learn more', cta_url: '', days: '14', every_n: '6' });
  const [stacks, setStacks] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [media, setMedia] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    supabase.rpc('admin_ads').then(({ data }) => alive && setList((data as AdRow[]) ?? []));
    return () => {
      alive = false;
    };
  }, [tick]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (arr: string[], v: string, setter: (a: string[]) => void) => setter(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const pickImage = async () => {
    try {
      const [file] = await pickMedia({ video: false });
      if (!file) return;
      setBusy(true);
      setMedia(await upload(me!.id, 'posts', file));
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('admin_save_ad', {
      p: { ...f, media_path: media, target_stacks: stacks, target_cities: cities, days: f.days ? Number(f.days) : null, every_n: Number(f.every_n) || 6 },
    });
    setBusy(false);
    if (error) return setErr(error.message);
    haptic('success');
    showToast('Ad is live in the feed for the people you targeted.');
    setF({ ...f, headline: '', body: '' });
    setMedia(null);
    setTick((n) => n + 1);
  };
  const status = async (a: AdRow, s: string) => {
    const { error } = await supabase.rpc('admin_set_ad_status', { p_id: a.id, p_status: s });
    if (error) showToast(error.message);
    else setTick((n) => n + 1);
  };
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Panel title="New campaign">
        <Text style={[type.footnote, { color: c.sub }]}>
          Shows in Home as &quot;Sponsored&quot; every N posts. Collab ads add a creator (&quot;Acme with @username&quot;) who agreed to partner. Leave targeting empty to reach everyone.
        </Text>
        <Field value={f.advertiser} onChangeText={set('advertiser')} placeholder="Advertiser (company name)" />
        <Field value={f.advertiser_url} onChangeText={set('advertiser_url')} placeholder="Advertiser website (optional)" />
        <Field value={f.partner_username} onChangeText={set('partner_username')} placeholder="Collab creator @username (optional)" />
        <Field value={f.headline} onChangeText={set('headline')} placeholder="Headline" />
        <Field value={f.body} onChangeText={set('body')} placeholder="Text (optional)" multiline />
        <Row gap={8}>
          <Button title={media ? 'Image added. Change' : 'Add an image'} small variant="secondary" loading={busy && !media} onPress={pickImage} />
          {media ? <Button title="Remove image" small variant="secondary" onPress={() => setMedia(null)} /> : null}
        </Row>
        <Field value={f.cta_label} onChangeText={set('cta_label')} placeholder="Button text (e.g. Apply now)" />
        <Field value={f.cta_url} onChangeText={set('cta_url')} placeholder="Button link" />
        <MonoLabel>Target stacks (optional)</MonoLabel>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {AD_STACKS.map((s) => (
            <Chip key={s} label={s} selected={stacks.includes(s)} onPress={() => toggle(stacks, s, setStacks)} />
          ))}
        </Row>
        <MonoLabel>Target cities (optional)</MonoLabel>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {AD_CITIES.map((s) => (
            <Chip key={s} label={s} selected={cities.includes(s)} onPress={() => toggle(cities, s, setCities)} />
          ))}
        </Row>
        <Row gap={8}>
          <View style={{ flex: 1 }}>
            <Field value={f.days} onChangeText={(v) => set('days')(v.replace(/[^0-9]/g, ''))} placeholder="Run for days (empty = until paused)" keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field value={f.every_n} onChangeText={(v) => set('every_n')(v.replace(/[^0-9]/g, ''))} placeholder="Show every N posts (3-50)" keyboardType="number-pad" />
          </View>
        </Row>
        <ErrorLine text={err} />
        <Button title="Launch campaign" loading={busy} disabled={f.advertiser.trim().length < 2 || f.headline.trim().length < 4} onPress={save} />
      </Panel>
      <Panel title="Campaigns">
        {!list ? <Loading /> : null}
        {list && !list.length ? <Text style={[type.footnote, { color: c.sub }]}>No campaigns yet.</Text> : null}
        {list?.map((a) => (
          <View key={a.id} style={{ gap: 4, paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
            <Text style={[type.callout, weight(500), { color: c.tx }]} numberOfLines={1}>
              {a.advertiser}
              {a.partner_username ? ` with @${a.partner_username}` : ''} · {a.headline}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {a.status} · {a.impressions.toLocaleString()} impressions · {a.clicks.toLocaleString()} clicks · CTR {a.impressions ? ((a.clicks / a.impressions) * 100).toFixed(1) : '0.0'}%
              {a.target_stacks.length ? ` · ${a.target_stacks.join(', ')}` : ''}
              {a.target_cities.length ? ` · ${a.target_cities.join(', ')}` : ''}
              {a.ends_at ? ` · ends ${new Date(a.ends_at).toLocaleDateString()}` : ''}
            </Text>
            <Row gap={8}>
              {a.status === 'active' ? <Button title="Pause" small variant="secondary" onPress={() => status(a, 'paused')} /> : <Button title="Resume" small variant="secondary" onPress={() => status(a, 'active')} />}
              <Button title="End" small variant="secondary" onPress={() => status(a, 'ended')} />
            </Row>
          </View>
        ))}
      </Panel>
    </ScrollView>
  );
}

// ---------------------------------------------------------------- networks (IP bans)
type BannedIp = { ip: string; reason: string; created_at: string; expires_at: string | null; members: number };
function SecurityTab() {
  const { showToast } = useStore();
  const [list, setList] = useState<BannedIp[] | null>(null);
  const [ip, setIp] = useState('');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    supabase.rpc('admin_banned_ips').then(({ data }) => alive && setList((data as BannedIp[]) ?? []));
    return () => {
      alive = false;
    };
  }, [tick]);
  const ban = async () => {
    const { error } = await supabase.rpc('admin_ban_ip', { p_ip: ip.trim(), p_reason: reason.trim(), p_days: days ? Number(days) : null });
    if (error) return showToast(error.message);
    haptic('success');
    setIp('');
    setReason('');
    setTick((n) => n + 1);
  };
  const unban = async (x: string) => {
    const { error } = await supabase.rpc('admin_unban_ip', { p_ip: x });
    if (error) showToast(error.message);
    else setTick((n) => n + 1);
  };
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Panel title="Ban a network">
        <Text style={[type.footnote, { color: c.sub }]}>
          Blocks sign-ups, posts, comments, messages and stories from this IP. Use with care: mobile and college networks are shared by many people, so prefer banning the account and use IP bans for spam rings. Open a member to see their IPs.
        </Text>
        <Field value={ip} onChangeText={setIp} placeholder="IP address" />
        <Field value={reason} onChangeText={setReason} placeholder="Reason" />
        <Field value={days} onChangeText={(v) => setDays(v.replace(/[^0-9]/g, ''))} placeholder="Days (empty = permanent)" keyboardType="number-pad" />
        <Button title="Ban network" variant="danger" disabled={ip.trim().length < 4 || reason.trim().length < 3} onPress={ban} />
      </Panel>
      <Panel title="Banned networks">
        {!list ? <Loading /> : null}
        {list && !list.length ? <Text style={[type.footnote, { color: c.sub }]}>No banned networks.</Text> : null}
        {list?.map((b) => (
          <Row key={b.ip} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.callout, { color: c.tx, fontFamily: mono }]}>{b.ip}</Text>
              <Text style={[type.caption, { color: c.sub }]}>
                {b.reason || 'No reason'} · {b.members} member{b.members === 1 ? '' : 's'} used it · {b.expires_at ? `until ${new Date(b.expires_at).toLocaleDateString()}` : 'permanent'}
              </Text>
            </View>
            <Button title="Unban" small variant="secondary" onPress={() => unban(b.ip)} />
          </Row>
        ))}
      </Panel>
    </ScrollView>
  );
}

type MemberIp = { ip: string; first_seen: string; last_seen: string; hits: number; banned: boolean; shared_with: number };
function IpPanel({ userId }: { userId: string }) {
  const { showToast } = useStore();
  const [ips, setIps] = useState<MemberIp[] | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    supabase.rpc('admin_member_ips', { p_user: userId }).then(({ data }) => alive && setIps((data as MemberIp[]) ?? []));
    return () => {
      alive = false;
    };
  }, [userId, tick]);
  const toggle = async (x: MemberIp) => {
    const { error } = x.banned
      ? await supabase.rpc('admin_unban_ip', { p_ip: x.ip })
      : await supabase.rpc('admin_ban_ip', { p_ip: x.ip, p_reason: 'Banned from a member review', p_days: null });
    if (error) showToast(error.message);
    else {
      haptic('success');
      setTick((n) => n + 1);
    }
  };
  return (
    <Panel title="Networks (IP addresses)">
      {!ips ? <Loading /> : null}
      {ips && !ips.length ? <Text style={[type.footnote, { color: c.sub }]}>No IPs recorded yet (recorded when they post or message).</Text> : null}
      {ips?.map((x) => (
        <Row key={x.ip} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.callout, { color: c.tx, fontFamily: mono }]}>{x.ip}</Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {x.hits} uses · last {new Date(x.last_seen).toLocaleString()} · shared with {x.shared_with} other member{x.shared_with === 1 ? '' : 's'}
            </Text>
          </View>
          <Button title={x.banned ? 'Unban IP' : 'Ban IP'} small variant={x.banned ? 'secondary' : 'danger'} onPress={() => toggle(x)} />
        </Row>
      ))}
    </Panel>
  );
}
