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
import { useMe, useStore } from '../data/store';
import { OpportunityCard } from '../components/OpportunityCard';
import { haptic } from '../theme/haptics';
import { c, radius, sig, type, weight } from '../theme/tokens';

type Tab = 'reports' | 'opps' | 'users' | 'appeals' | 'log';
const TABS: { key: Tab; label: string; icon: typeof Flag }[] = [
  { key: 'reports', label: 'Reports', icon: Flag },
  { key: 'opps', label: 'Opportunities to review', icon: Briefcase },
  { key: 'users', label: 'Members', icon: Users },
  { key: 'appeals', label: 'Appeals', icon: Gavel },
  { key: 'log', label: 'Audit log', icon: ScrollText },
];

export default function Admin() {
  const { mode } = useStore();
  const me = useMe();
  if (mode !== 'cloud' || !me?.isAdmin) {
    return (
      <Screen>
        <Header title="Admin" back />
        <Empty icon={ShieldCheck} title="Admins only" body="The moderation console is for Shipyard admins signed in with a cloud account." />
      </Screen>
    );
  }
  return <Console />;
}

function Console() {
  const wide = useWide();
  const [tab, setTab] = useState<Tab>('reports');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [statsTick, setStatsTick] = useState(0);
  const refreshStats = useCallback(() => setStatsTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    adminStats()
      .then((s) => {
        if (!alive) return;
        setStats(s);
        setNow(Date.now());
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [statsTick]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 8, gap: 12 }}>
        <Header title="Admin" subtitle="Trust & Safety" back />
        <View style={{ backgroundColor: sig.violet, borderRadius: radius.hero, padding: wide ? 22 : 16, flexDirection: 'row', flexWrap: 'wrap', gap: wide ? 28 : 16 }}>
          <Stat label="Open reports" value={stats?.open_reports} sub={stats ? `${stats.open_targets} items` : undefined} />
          <Stat label="Oldest open" value={stats?.oldest_open ? ago(stats.oldest_open, now) : stats ? 'none' : undefined} />
          <Stat label="Actions this week" value={stats?.actions_week} sub={stats ? `${stats.removals_week} removals` : undefined} />
          <Stat label="Open appeals" value={stats?.open_appeals} />
          <Stat label="Banned / suspended" value={stats ? `${stats.banned} / ${stats.suspended}` : undefined} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} icon={t.icon} selected={tab === t.key} onPress={() => setTab(t.key)} />
          ))}
        </ScrollView>
      </View>
      <View style={{ flex: 1, paddingHorizontal: wide ? 32 : 16, paddingTop: 8 }}>
        {tab === 'reports' ? <ReportsTab onChanged={refreshStats} /> : null}
        {tab === 'opps' ? <OppReviewTab /> : null}
        {tab === 'users' ? <UsersTab onChanged={refreshStats} /> : null}
        {tab === 'appeals' ? <AppealsTab onChanged={refreshStats} /> : null}
        {tab === 'log' ? <LogTab /> : null}
      </View>
    </SafeAreaView>
  );
}

function Stat({ label, value, sub }: { label: string; value?: number | string; sub?: string }) {
  return (
    <View style={{ minWidth: 110 }}>
      <MonoLabel color={sig.onVioletSub}>{label}</MonoLabel>
      <Text style={{ color: sig.onViolet, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, ...weight(300) }}>{value ?? '-'}</Text>
      {sub ? <Text style={[type.caption, { color: sig.onVioletSub }]}>{sub}</Text> : null}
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
            placeholder="Name, @username or id"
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
                {u.name} <Text style={{ color: c.sub }}>@{u.username}</Text>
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