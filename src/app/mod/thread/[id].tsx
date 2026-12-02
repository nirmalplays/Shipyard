// Thread mod tools (docs/ui-motion-spec.md: "The creator and the mods they pick can pin, set rules and flair,
// remove posts and ban from their Thread; Pool mods and admins can step in anywhere").
import { router, useLocalSearchParams } from 'expo-router';
import { Ban, Flag, Pin, PinOff, RotateCcw, ScrollText, Search, Shield, Tag as TagIcon, Trash2, Users } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Button, Chip, Empty, Header, Icon, MonoLabel, Row, Screen, Tag, useWide } from '../../../components/ui';
import {
  actionLabel,
  ago,
  threadMemberSearch,
  threadModAction,
  threadModOverview,
  type ThreadModActionName,
  type ThreadModOverview,
} from '../../../data/moderation';
import { useStore } from '../../../data/store';
import { haptic } from '../../../theme/haptics';
import { c, radius, sig, type, weight } from '../../../theme/tokens';

type Tab = 'posts' | 'reports' | 'people' | 'about' | 'log';
const TABS: { key: Tab; label: string; icon: typeof Flag }[] = [
  { key: 'posts', label: 'Posts', icon: ScrollText },
  { key: 'reports', label: 'Reports', icon: Flag },
  { key: 'people', label: 'Mods and bans', icon: Users },
  { key: 'about', label: 'Rules', icon: Shield },
  { key: 'log', label: 'Mod log', icon: ScrollText },
];

/** A pending action that needs text (reason or value) before it runs. */
interface Pending {
  action: ThreadModActionName;
  target: string | null;
  label: string;
  placeholder: string;
  value?: boolean; // the text is p_value (flair), not a reason
  initial?: string;
  extra?: string;
}

export default function ThreadModPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { mode, showToast } = useStore();
  const wide = useWide();
  const [data, setData] = useState<ThreadModOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('posts');
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<Pending | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== 'cloud' || !id) return;
    let alive = true;
    threadModOverview(String(id))
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [mode, id, tick]);

  if (mode !== 'cloud') {
    return (
      <Screen>
        <Header title="Mod tools" back />
        <Empty icon={Shield} title="Needs an account" body="Thread moderation works with a signed-in cloud account." />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <Header title="Mod tools" back />
        {error ? <Empty icon={Shield} title="Can't open mod tools" body={error} /> : <ActivityIndicator color={c.ac} />}
      </Screen>
    );
  }

  const threadId = data.thread.id;
  const refresh = () => setTick((n) => n + 1);
  const run = async (action: ThreadModActionName, target: string | null, reason?: string, value?: string) => {
    setBusy(true);
    try {
      await threadModAction(threadId, action, target, reason, value);
      haptic('success');
      showToast(`${actionLabel(action)}. Logged in the mod log.`);
      setPending(null);
      setText('');
      refresh();
    } catch (e) {
      haptic('warning');
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const ask = (p: Pending) => {
    haptic('tick');
    setPending(p);
    setText(p.initial ?? '');
  };
  const owner = data.role === 'owner' || data.role === 'admin';

  const composer = (key: string) =>
    pending && `${pending.action}:${pending.target}` === key ? (
      <View style={{ gap: 8, marginTop: 6 }}>
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder={pending.placeholder}
          placeholderTextColor={c.faint}
          maxLength={pending.value ? 24 : 300}
          style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 9 }]}
        />
        <Row gap={8}>
          <Button title="Cancel" variant="secondary" small onPress={() => setPending(null)} />
          <Button
            title={pending.label}
            small
            variant={pending.action === 'ban' || pending.action.startsWith('remove') ? 'danger' : 'primary'}
            loading={busy}
            disabled={!pending.value && text.trim().length < 3}
            onPress={() => (pending.value ? run(pending.action, pending.target, undefined, text.trim()) : run(pending.action, pending.target, text.trim(), pending.extra))}
          />
        </Row>
      </View>
    ) : null;

  const postsView = (
    <View style={{ gap: 8 }}>
      {data.posts.length === 0 ? <Empty title="No posts yet" body="Posts in this Thread will show up here." /> : null}
      {data.posts.map((p) => (
        <Card key={p.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={6} style={{ flex: 1 }}>
              {p.pinned ? <Tag label="Pinned" mono /> : null}
              {p.flair ? <Tag label={p.flair} tone="blue" /> : null}
              {p.removed ? <Tag label="Removed" tone="orange" /> : null}
              {p.reports ? <Tag label={`${p.reports} report${p.reports === 1 ? '' : 's'}`} tone="orange" /> : null}
            </Row>
            <Text style={[type.caption, { color: c.sub }]}>{ago(p.created_at, now)}</Text>
          </Row>
          <Pressable onPress={() => router.push(`/post/${p.id}`)}>
            {p.title ? <Text style={[type.bodyMedium, { color: c.tx }]}>{p.title}</Text> : null}
            <Text style={[type.callout, { color: c.sub }]} numberOfLines={3}>
              {p.body}
            </Text>
          </Pressable>
          <Text style={[type.caption, { color: c.sub }]}>
            {p.author_name ?? 'Deleted account'}
            {p.author_username ? ` @${p.author_username}` : ''} · {p.score} points
          </Text>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>
            {!p.removed ? (
              <Chip label={p.pinned ? 'Unpin' : 'Pin'} icon={p.pinned ? PinOff : Pin} onPress={() => run(p.pinned ? 'unpin' : 'pin', p.id)} />
            ) : null}
            {!p.removed ? (
              <Chip label="Flair" icon={TagIcon} onPress={() => ask({ action: 'set_flair', target: p.id, label: 'Save flair', placeholder: 'Flair (empty clears it)', value: true, initial: p.flair ?? '' })} />
            ) : null}
            {p.removed ? (
              <Chip label="Restore" icon={RotateCcw} onPress={() => run('restore_post', p.id, 'Restored by Thread mods')} />
            ) : (
              <Chip label="Remove" icon={Trash2} color={c.danger} onPress={() => ask({ action: 'remove_post', target: p.id, label: 'Remove post', placeholder: 'Reason (the author sees it)' })} />
            )}
            {p.reports && !p.removed ? <Chip label="Dismiss reports" onPress={() => run('dismiss_reports', p.id, undefined, 'post')} /> : null}
            {data.thread.created_by !== p.author_id ? (
              <Chip label="Ban author" icon={Ban} color={c.danger} onPress={() => ask({ action: 'ban', target: p.author_id, label: 'Ban from Thread', placeholder: 'Reason (the member sees it)' })} />
            ) : null}
          </Row>
          {composer(`set_flair:${p.id}`)}
          {composer(`remove_post:${p.id}`)}
          {composer(`ban:${p.author_id}`)}
        </Card>
      ))}
    </View>
  );

  const reportsView = (
    <View style={{ gap: 8 }}>
      {data.reports.length === 0 ? <Empty icon={Flag} title="No open reports" body="Reports on posts and comments in this Thread show up here." /> : null}
      {data.reports.map((r) => (
        <Card key={`${r.target_type}:${r.target_id}`}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={6}>
              <Tag label={r.target_type} mono />
              <Text style={[type.footnote, { color: c.danger }]}>
                {r.count} report{r.count === 1 ? '' : 's'}
              </Text>
            </Row>
            <Text style={[type.caption, { color: c.sub }]}>{ago(r.last_at, now)}</Text>
          </Row>
          <Text style={[type.callout, { color: c.tx }]} numberOfLines={4}>
            {r.info.title ? `${r.info.title}: ` : ''}
            {r.info.preview}
          </Text>
          <Text style={[type.caption, { color: c.sub }]}>{r.reasons.join(' · ')}</Text>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>
            <Chip
              label="Remove"
              icon={Trash2}
              color={c.danger}
              onPress={() =>
                ask({
                  action: r.target_type === 'post' ? 'remove_post' : 'remove_comment',
                  target: r.target_id,
                  label: 'Remove',
                  placeholder: 'Reason (the author sees it)',
                  initial: r.reasons[0] ?? '',
                })
              }
            />
            <Chip label="Dismiss" onPress={() => run('dismiss_reports', r.target_id, undefined, r.target_type)} />
            {r.info.href ? <Chip label="Open" onPress={() => router.push(r.info.href as never)} /> : null}
          </Row>
          {composer(`remove_post:${r.target_id}`)}
          {composer(`remove_comment:${r.target_id}`)}
        </Card>
      ))}
    </View>
  );

  const peopleView = <PeopleView data={data} owner={owner} now={now} run={run} ask={ask} composer={composer} />;

  const aboutView = <AboutView key={`${data.thread.rules}|${data.thread.description}`} data={data} busy={busy} run={run} />;

  const logView = (
    <Card>
      {data.log.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No mod actions yet.</Text> : null}
      {data.log.map((l) => (
        <View key={l.id} style={{ gap: 2, paddingVertical: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[type.footnote, { color: c.tx, ...weight(500) }]}>
              {actionLabel(l.action)}
              {l.target_name ? ` · ${l.target_name}` : ''}
              {l.reversed_at ? ' · reversed' : ''}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>{ago(l.created_at, now)}</Text>
          </Row>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
            by {l.actor_name ?? 'system'}
            {l.reason ? ` · ${l.reason}` : ''}
          </Text>
        </View>
      ))}
    </Card>
  );

  const views: Record<Tab, React.ReactNode> = { posts: postsView, reports: reportsView, people: peopleView, about: aboutView, log: logView };

  return (
    <Screen width={wide ? 1200 : 760}>
      <Header title={`t/${data.thread.slug}`} subtitle="Mod tools" back />
      <View style={{ backgroundColor: sig.violet, borderRadius: radius.hero, padding: 18, gap: 4 }}>
        <MonoLabel color={sig.onVioletSub}>Your role · {roleLabel(data.role)}</MonoLabel>
        <Text style={{ color: sig.onViolet, fontSize: 24, letterSpacing: -0.6, ...weight(400) }}>{data.thread.name}</Text>
        <Text style={[type.footnote, { color: sig.onVioletSub }]}>
          {data.thread.member_count} members · {data.reports.length} open report{data.reports.length === 1 ? '' : 's'} · {data.bans.length} banned · every action is logged
        </Text>
      </View>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 10 }}>
            <Row gap={8}>
              <Chip label="Posts" selected={tab !== 'reports'} onPress={() => setTab('posts')} />
              <Chip label={`Reports (${data.reports.length})`} selected={tab === 'reports'} onPress={() => setTab('reports')} />
            </Row>
            {tab === 'reports' ? reportsView : postsView}
          </View>
          <View style={{ width: 380, gap: 14 }}>
            <MonoLabel>Mods and bans</MonoLabel>
            {peopleView}
            <MonoLabel>Rules and description</MonoLabel>
            {aboutView}
            <MonoLabel>Mod log</MonoLabel>
            {logView}
          </View>
        </View>
      ) : (
        <>
          <Row style={{ flexWrap: 'wrap' }} gap={8}>
            {TABS.map((t) => (
              <Chip key={t.key} label={t.label} icon={t.icon} selected={tab === t.key} onPress={() => setTab(t.key)} />
            ))}
          </Row>
          {views[tab]}
        </>
      )}
    </Screen>
  );
}

function roleLabel(r: string) {
  return r === 'owner' ? 'Owner' : r === 'admin' ? 'Admin' : r === 'pool_mod' ? 'Pool mod' : 'Mod';
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 8 }}>{children}</View>;
}

function PeopleView({
  data,
  owner,
  now,
  run,
  ask,
  composer,
}: {
  data: ThreadModOverview;
  owner: boolean;
  now: number;
  run: (a: ThreadModActionName, target: string | null, reason?: string, value?: string) => void;
  ask: (p: Pending) => void;
  composer: (key: string) => React.ReactNode;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ id: string; name: string; username: string; role: string; banned: boolean }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const search = async () => {
    setErr(null);
    try {
      setHits(await threadMemberSearch(data.thread.id, q));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Card>
        <MonoLabel>Team</MonoLabel>
        {data.team.map((m) => (
          <View key={m.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable onPress={() => router.push(`/profile/${m.id}`)} style={{ flex: 1 }}>
                <Text style={[type.callout, { color: c.tx }]} numberOfLines={1}>
                  {m.name} <Text style={{ color: c.sub }}>@{m.username}</Text>
                </Text>
              </Pressable>
              <Row gap={6}>
                <Tag label={m.role === 'owner' ? 'Owner' : 'Mod'} mono />
                {owner && m.role === 'mod' ? <Chip label="Remove" onPress={() => run('remove_mod', m.id, 'Removed by owner')} /> : null}
              </Row>
            </Row>
          </View>
        ))}
      </Card>
      <Card>
        <MonoLabel>Find a member</MonoLabel>
        <Row gap={8}>
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={search}
            autoCapitalize="none"
            placeholder="Name or @username"
            placeholderTextColor={c.faint}
            style={[type.body, { flex: 1, color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 9 }]}
          />
          <Button title="Search" icon={Search} small disabled={q.trim().length < 2} onPress={search} />
        </Row>
        {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
        {hits && hits.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No members match.</Text> : null}
        {hits?.map((h) => (
          <View key={h.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {h.name} <Text style={{ color: c.sub }}>@{h.username}</Text>
              </Text>
              <Row gap={6}>
                {h.banned ? <Tag label="Banned" tone="orange" /> : null}
                {owner && h.role === 'member' && !h.banned ? <Chip label="Make mod" onPress={() => run('add_mod', h.id, 'Added by owner')} /> : null}
                {!h.banned && h.role !== 'owner' ? (
                  <Chip label="Ban" icon={Ban} color={c.danger} onPress={() => ask({ action: 'ban', target: h.id, label: 'Ban from Thread', placeholder: 'Reason (the member sees it)' })} />
                ) : null}
              </Row>
            </Row>
            {composer(`ban:${h.id}`)}
          </View>
        ))}
      </Card>
      <Card>
        <MonoLabel>Banned ({data.bans.length})</MonoLabel>
        {data.bans.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>Nobody is banned.</Text> : null}
        {data.bans.map((b) => (
          <Row key={b.user_id} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.callout, { color: c.tx }]} numberOfLines={1}>
                {b.name} <Text style={{ color: c.sub }}>@{b.username}</Text>
              </Text>
              <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                {b.reason || 'No reason'} · {ago(b.created_at, now)}
                {b.banned_by ? ` · by ${b.banned_by}` : ''}
              </Text>
            </View>
            <Chip label="Unban" onPress={() => run('unban', b.user_id, 'Unbanned by Thread mods')} />
          </Row>
        ))}
      </Card>
    </View>
  );
}

function AboutView({ data, busy, run }: { data: ThreadModOverview; busy: boolean; run: (a: ThreadModActionName, target: string | null, reason?: string, value?: string) => void }) {
  const [rules, setRules] = useState(data.thread.rules);
  const [desc, setDesc] = useState(data.thread.description);
  return (
    <Card>
      <MonoLabel>Description</MonoLabel>
      <TextInput
        value={desc}
        onChangeText={setDesc}
        multiline
        maxLength={300}
        placeholder="What this Thread is about"
        placeholderTextColor={c.faint}
        style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, padding: 12, minHeight: 60, textAlignVertical: 'top' }]}
      />
      <Button title="Save description" small variant="secondary" loading={busy} disabled={desc === data.thread.description} onPress={() => run('set_description', null, undefined, desc)} />
      <MonoLabel>Rules</MonoLabel>
      <TextInput
        value={rules}
        onChangeText={setRules}
        multiline
        maxLength={2000}
        placeholder="One rule per line"
        placeholderTextColor={c.faint}
        style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, padding: 12, minHeight: 120, textAlignVertical: 'top' }]}
      />
      <Button title="Save rules" small variant="secondary" loading={busy} disabled={rules === data.thread.rules} onPress={() => run('set_rules', null, undefined, rules)} />
      <Row gap={6}>
        <Icon as={Shield} size={14} color={c.sub} />
        <Text style={[type.caption, { color: c.sub, flex: 1 }]}>Members see these on the Thread page (Wiki tab).</Text>
      </Row>
    </Card>
  );
}
