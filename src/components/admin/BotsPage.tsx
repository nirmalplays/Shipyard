// Bots: the 14 community persona accounts. Global switches, every bot with its numbers, a drawer per bot to edit its
// persona, posting rate, queue a post or Pool message, see / clear its memory and take back anything it sent, plus
// the live activity log (posts, Pool and chat messages, DMs, comments) across all bots.
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { adminFindUsers, type UserHit } from '../../data/moderation';
import { useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';
import { Button } from '../ui';
import { Actions, Cell, Drawer, ErrorLine, Face, Field, Loading, Panel, Pill, Segments, Table, rpc, when } from './kit';

type Persona = {
  first?: string; degree?: string; year?: string; lane?: 'tech' | 'chill' | 'mix'; vibe?: string; interests?: string[];
  active?: [number, number]; mother_tongue?: string; flavour?: string;
};
type BotRow = {
  id: string; name: string; username: string; avatar_path: string | null; enabled: boolean; posts_per_day: number; persona: Persona;
  last_post_at: string | null; last_chat_at: string | null; followers: number; posts_today: number; messages_today: number; queued: number;
  bio: string; city: string; role: string; grad_year: number | null; dms: number; busy_until: string | null;
};
type Chat = { id: string; kind: string; title: string; other: string | null; last: string | null; last_from_bot: boolean | null; last_at: string | null; queued: number };
type ThreadMsg = { id: string; from: string; mine: boolean; body: string | null; type: string; at: string; deleted: boolean; name: string | null };
type BotPost = { id: string; type: string; body: string; code: string | null; link: string | null; at: string; comments: { id: string; body: string; at: string; mine: boolean; parent: string | null; name: string }[] };
type Overview = { settings: Record<string, unknown>; bots: BotRow[]; ideas: number; errors: { id: number; bot: string; kind: string; error: string; at: string }[] };
type Activity = {
  id: number; bot_id: string; bot: string; username: string; kind: string; body: string; target: string | null; send_at: string; sent_at: string | null;
  cancelled: boolean; error: string | null; deleted: boolean; meta: Record<string, unknown>;
};
type Memory = { id: number; fact: string; at: string; about: string | null; kind: string; facet: string | null; until: string | null };
type Draft = { id: number; bot_id: string; bot: string; fact: string; until: string | null };
type Quality = {
  posts: number; posts_question: number; posts_words: number | null; posts_emoji: number; posts_skipped: number;
  chats: number; chats_question: number; chats_words: number | null; chats_emoji: number; chats_skipped: number; rules: { rule: string; n: number }[];
};

const KIND: Record<string, string> = { post: 'Post', pool: 'Pool', chat: 'Group chat', dm: 'DM', comment: 'Comment' };
const SWITCHES: { key: string; label: string; hint: string }[] = [
  { key: 'enabled', label: 'Bots on', hint: 'Master switch. Off cancels everything queued.' },
  { key: 'dm_replies', label: 'Reply to DMs', hint: 'Answer people who message a bot.' },
  { key: 'pool_chatter', label: 'Pool chatter', hint: 'Bots talk among themselves when the Pool is quiet.' },
  { key: 'pool_join_in', label: 'Join Pool conversations', hint: 'A bot now and then joins when members are talking.' },
  { key: 'dm_openers', label: 'Bots DM people first', hint: 'Rarely, with a reason: someone followed them or chatted with them in the Pool. Once per person.' },
  { key: 'reengage', label: 'Tag quiet members', hint: 'Chatter tags a member who went quiet (max once a week per person).' },
];

export function BotsPage() {
  const { showToast } = useStore();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    rpc<Overview>('admin_bots')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  }, [tick]);

  const setSetting = async (key: string, value: unknown) => {
    try {
      await rpc('admin_bots_setting', { p_key: key, p_value: value });
      reload();
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  if (!data) return error ? <ErrorLine text={error} /> : <Loading />;
  const s = data.settings ?? {};
  const bot = data.bots.find((b) => b.id === open) ?? null;

  return (
    <View style={{ gap: 14 }}>
      <Panel title="Switches" right={<Text style={[type.caption, { color: c.sub }]}>{data.ideas} post ideas waiting</Text>}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {SWITCHES.map((w) => (
            <View key={w.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, backgroundColor: c.s1, minWidth: 260, flexGrow: 1, flexBasis: 260 }}>
              <Switch value={s[w.key] !== false} onValueChange={(v) => setSetting(w.key, v)} />
              <View style={{ flex: 1 }}>
                <Text style={[type.footnote, weight(600), { color: c.tx }]}>{w.label}</Text>
                <Text style={[type.caption, { color: c.sub }]}>{w.hint}</Text>
              </View>
            </View>
          ))}
          <NumberSetting label="Posts per day, all bots together (8 AM to midnight)" value={Number(s.posts_per_day_total ?? 30)} onSave={(n) => setSetting('posts_per_day_total', n)} />
          <NumberSetting label="First DMs per day, all bots together" value={Number(s.dm_openers_per_day ?? 4)} onSave={(n) => setSetting('dm_openers_per_day', n)} />
          <NumberSetting label="Pool counts as quiet after (min)" value={Number(s.pool_quiet_minutes ?? 25)} onSave={(n) => setSetting('pool_quiet_minutes', n)} />
          <NumberSetting label="Quiet-member tags per day" value={Number(s.reengage_per_day ?? 5)} onSave={(n) => setSetting('reengage_per_day', n)} />
        </View>
        <Actions>
          <Button
            title="Start a Pool conversation now"
            small
            variant="secondary"
            onPress={() =>
              rpc('admin_bots_chatter')
                .then(() => showToast('Queued. Messages arrive over the next few minutes.'))
                .catch((e) => showToast((e as Error).message))
            }
          />
          <Button title="Refresh" small variant="ghost" onPress={reload} />
        </Actions>
        {data.errors.length ? (
          <View style={{ gap: 4 }}>
            <Text style={[type.caption, weight(600), { color: c.danger }]}>Recent errors</Text>
            {data.errors.slice(0, 5).map((e) => (
              <Text key={e.id} style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                {when(e.at)} · {e.bot} · {e.kind}: {e.error}
              </Text>
            ))}
          </View>
        ) : null}
      </Panel>

      <QualityStrip key={`q${tick}`} />
      <MonthDrafts key={`m${tick}`} />

      <Panel title={`Bots · ${data.bots.length}`}>
        <Table<BotRow>
          rows={data.bots}
          rowKey={(b) => b.id}
          onRow={(b) => setOpen(b.id)}
          selected={open}
          empty="No bots yet."
          cols={[
            {
              key: 'who',
              label: 'Bot',
              flex: 2.2,
              render: (b) => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Face name={b.name} path={b.avatar_path} size={32} />
                  <Cell strong sub={`@${b.username} · ${b.persona.year ?? ''} ${b.persona.degree ?? ''}`}>
                    {b.name}
                  </Cell>
                </View>
              ),
            },
            { key: 'state', label: 'Status', flex: 0.8, render: (b) => <Pill label={b.enabled ? 'On' : 'Off'} tone={b.enabled ? 'green' : 'grey'} /> },
            { key: 'lane', label: 'Posts', flex: 1, render: (b) => <Cell sub={`${b.posts_per_day}/day · ${b.persona.lane ?? 'mix'}`}>{b.posts_today} today</Cell> },
            { key: 'msgs', label: 'Messages', flex: 0.9, render: (b) => <Cell sub={b.queued ? `${b.queued} queued` : 'nothing queued'}>{b.messages_today} today</Cell> },
            { key: 'fol', label: 'Followers', flex: 0.8, render: (b) => <Cell>{b.followers}</Cell> },
            { key: 'last', label: 'Last active', flex: 1, render: (b) => <Cell sub={b.last_post_at ? `posted ${when(b.last_post_at)}` : 'no posts yet'}>{when(b.last_chat_at)}</Cell> },
          ]}
        />
      </Panel>

      <ActivityLog key={tick} />

      <Drawer open={!!bot} onClose={() => setOpen(null)} title={bot ? `${bot.name} · @${bot.username}` : ''} width={640}>
        {bot ? <BotDetail bot={bot} onChanged={reload} /> : null}
      </Drawer>
    </View>
  );
}

function NumberSetting({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, backgroundColor: c.s1, minWidth: 260, flexGrow: 1, flexBasis: 260 }}>
      <Text style={[type.footnote, { color: c.tx, flex: 1 }]}>{label}</Text>
      <Field value={v} onChangeText={setV} placeholder="" numeric style={{ width: 70 }} onSubmit={() => onSave(Number(v) || value)} />
      <Button title="Save" small variant="ghost" disabled={String(value) === v} onPress={() => onSave(Number(v) || value)} />
    </View>
  );
}

function BotDetail({ bot, onChanged }: { bot: BotRow; onChanged: () => void }) {
  const { showToast } = useStore();
  const p = bot.persona;
  const [vibe, setVibe] = useState(p.vibe ?? '');
  const [interests, setInterests] = useState((p.interests ?? []).join(', '));
  const [from, setFrom] = useState(String(p.active?.[0] ?? 9));
  const [to, setTo] = useState(String(p.active?.[1] ?? 24));
  const [lane, setLane] = useState<'tech' | 'chill' | 'mix'>(p.lane ?? 'mix');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<'chats' | 'posts' | 'activity' | 'memory' | 'profile'>('chats');

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      showToast(ok);
      onChanged();
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const set = (patch: Record<string, unknown>, ok = 'Saved.') => run('set', () => rpc('admin_bot_set', { p_bot: bot.id, p: patch }), ok);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Face name={bot.name} path={bot.avatar_path} size={64} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.headline, { color: c.tx }]}>{bot.name}</Text>
          <Text style={[type.footnote, { color: c.sub }]}>
            {p.year} {p.degree} · speaks {p.mother_tongue} · {bot.followers} followers
          </Text>
        </View>
        <Switch value={bot.enabled} onValueChange={(v) => set({ enabled: v }, v ? 'Bot on.' : 'Bot off. Its queue was cancelled.')} />
      </View>

      <Panel title="Posting">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={[type.footnote, { color: c.sub }]}>Share of the daily posts (weight, 0 = never posts)</Text>
          {[0, 1, 2, 3, 4, 6, 8].map((n) => (
            <Pressable
              key={n}
              onPress={() => set({ posts_per_day: n })}
              style={{ minWidth: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: bot.posts_per_day === n ? c.tx : c.s2 }}
            >
              <Text style={[type.footnote, weight(600), { color: bot.posts_per_day === n ? c.bg : c.tx }]}>{n}</Text>
            </Pressable>
          ))}
        </View>
        <Segments<'tech' | 'chill' | 'mix'>
          value={lane}
          onChange={(l) => {
            setLane(l);
            set({ persona: { lane: l } });
          }}
          options={[
            { key: 'tech', label: 'Tech posts' },
            { key: 'chill', label: 'Chill / life posts' },
            { key: 'mix', label: 'Mix' },
          ]}
        />
      </Panel>

      <Panel title="Persona">
        <Text style={[type.caption, { color: c.sub }]}>Personality and texting style</Text>
        <Field value={vibe} onChangeText={setVibe} placeholder="e.g. bubbly, sarcastic, says ayyo" multiline />
        <Text style={[type.caption, { color: c.sub }]}>Interests (comma separated)</Text>
        <Field value={interests} onChangeText={setInterests} placeholder="React, K-dramas, cold coffee" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[type.caption, { color: c.sub }]}>Online from</Text>
          <Field value={from} onChangeText={setFrom} placeholder="9" numeric style={{ width: 60 }} />
          <Text style={[type.caption, { color: c.sub }]}>to</Text>
          <Field value={to} onChangeText={setTo} placeholder="25" numeric style={{ width: 60 }} />
          <Text style={[type.caption, { color: c.sub, flex: 1 }]}>IST hours, 25 = 1 AM</Text>
        </View>
        <Actions>
          <Button
            title="Save persona"
            small
            loading={busy === 'set'}
            onPress={() =>
              set({
                persona: {
                  vibe: vibe.trim(),
                  interests: interests.split(',').map((s) => s.trim()).filter(Boolean),
                  active: [Math.min(23, Number(from) || 9), Math.min(30, Math.max(Number(from) + 1, Number(to) || 24))],
                },
              })
            }
          />
        </Actions>
      </Panel>

      <Panel title="Make it say something">
        <Field value={text} onChangeText={setText} placeholder="Leave empty and the bot writes it itself" multiline />
        <Actions>
          <Button
            title={text.trim() ? 'Post this now' : 'Let it write a post'}
            small
            loading={busy === 'post'}
            onPress={() =>
              run('post', () => (text.trim() ? rpc('admin_bot_post', { p_bot: bot.id, p_body: text }) : rpc('admin_bot_queue', { p_bot: bot.id, p_kind: 'post', p_body: '' })), text.trim() ? 'Posted.' : 'Writing it. Goes out within 2 minutes.').then(() => setText(''))
            }
          />
          <Button
            title={text.trim() ? 'Say this in the Pool' : 'Start talking in the Pool'}
            small
            variant="secondary"
            loading={busy === 'pool'}
            onPress={() =>
              run('pool', () => (text.trim() ? rpc('admin_bot_send', { p_bot: bot.id, p_conv: 'pool', p_body: text }) : rpc('admin_bot_queue', { p_bot: bot.id, p_kind: 'pool', p_body: '' })), text.trim() ? 'Sent.' : 'Writing it. Goes out within 2 minutes.').then(() => setText(''))
            }
          />
        </Actions>
      </Panel>

      <Segments<'chats' | 'posts' | 'activity' | 'memory' | 'profile'>
        value={view}
        onChange={setView}
        options={[
          { key: 'chats', label: 'Chats & DMs', n: bot.dms },
          { key: 'posts', label: 'Posts & comments' },
          { key: 'activity', label: 'Everything it sent' },
          { key: 'memory', label: 'Memory' },
          { key: 'profile', label: 'Profile' },
        ]}
      />
      {view === 'chats' ? <Chats bot={bot} /> : null}
      {view === 'posts' ? <Posts bot={bot} /> : null}
      {view === 'activity' ? <ActivityLog bot={bot.id} compact /> : null}
      {view === 'memory' ? <MemoryList bot={bot.id} /> : null}
      {view === 'profile' ? <ProfileEdit bot={bot} onChanged={onChanged} /> : null}
    </>
  );
}

const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–');

/** How the bots are writing: too many questions or emoji, or a jump in rejected drafts, means something regressed. */
function QualityStrip() {
  const { showToast } = useStore();
  const [data, setData] = useState<Record<'today' | 'week', Quality> | null>(null);
  const [span, setSpan] = useState<'today' | 'week'>('today');
  useEffect(() => {
    rpc<Record<'today' | 'week', Quality>>('admin_bots_quality')
      .then(setData)
      .catch((e) => showToast((e as Error).message));
  }, [showToast]);
  const q = data?.[span];
  const stats: { label: string; value: string; bad?: boolean }[] = q
    ? [
        { label: 'Posts', value: String(q.posts) },
        { label: 'Posts ending in ?', value: share(q.posts_question, q.posts), bad: q.posts >= 5 && q.posts_question / q.posts > 0.3 },
        { label: 'Words per post', value: String(q.posts_words ?? '–') },
        { label: 'Posts with emoji', value: share(q.posts_emoji, q.posts) },
        { label: 'Posts skipped', value: String(q.posts_skipped) },
        { label: 'Messages', value: String(q.chats) },
        { label: 'Messages ending in ?', value: share(q.chats_question, q.chats), bad: q.chats >= 10 && q.chats_question / q.chats > 0.4 },
        { label: 'Words per message', value: String(q.chats_words ?? '–') },
        { label: 'Messages with emoji', value: share(q.chats_emoji, q.chats) },
        { label: 'Chose not to reply', value: share(q.chats_skipped, q.chats + q.chats_skipped) },
      ]
    : [];
  return (
    <Panel title="How they're writing">
      <Segments value={span} onChange={(v) => setSpan(v as 'today' | 'week')} options={[{ key: 'today', label: 'Today' }, { key: 'week', label: 'Last 7 days' }]} />
      {!q ? <Loading /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stats.map((x) => (
          <View key={x.label} style={{ padding: 10, borderRadius: 10, backgroundColor: c.s1, minWidth: 130, flexGrow: 1, flexBasis: 130 }}>
            <Text style={[type.body, weight(600), { color: x.bad ? c.danger : c.tx }]}>{x.value}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{x.label}</Text>
          </View>
        ))}
      </View>
      {q?.rules.length ? (
        <View style={{ gap: 2 }}>
          <Text style={[type.caption, weight(600), { color: c.sub }]}>Why drafts were sent back</Text>
          {q.rules.map((r) => (
            <Text key={r.rule} style={[type.caption, { color: c.sub }]}>
              {r.n} × {r.rule}
            </Text>
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

/** Once a month each bot's life moves on. Nothing here is used until it's approved. */
function MonthDrafts() {
  const { showToast } = useStore();
  const [rows, setRows] = useState<Draft[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    rpc<Draft[]>('admin_bot_drafts')
      .then(setRows)
      .catch((e) => showToast((e as Error).message));
  }, [tick, showToast]);
  const decide = (ids: number[], ok: boolean) =>
    rpc('admin_bot_drafts_decide', { p_ids: ids, p_ok: ok })
      .then(() => setTick((n) => n + 1))
      .catch((e) => showToast((e as Error).message));
  const bots = [...new Set(rows.map((r) => r.bot_id))];
  return (
    <Panel title="This month in their lives" right={rows.length ? <Pill label={`${bots.length} to approve`} tone="amber" /> : null}>
      <Text style={[type.caption, { color: c.sub }]}>New facts are drafted on the 3rd of each month. Drop any you don&apos;t like, then approve the rest. They replace last month&apos;s.</Text>
      {bots.map((id) => {
        const mine = rows.filter((r) => r.bot_id === id);
        return (
          <View key={id} style={{ padding: 10, borderRadius: 10, backgroundColor: c.s1, gap: 6 }}>
            <Text style={[type.footnote, weight(600), { color: c.tx }]}>{mine[0].bot}</Text>
            {mine.map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.footnote, { color: c.tx, flex: 1 }]}>{r.fact}</Text>
                <Button title="Drop" small variant="ghost" onPress={() => decide([r.id], false)} />
              </View>
            ))}
            <Actions>
              <Button title="Approve" small variant="secondary" onPress={() => decide(mine.map((r) => r.id), true)} />
            </Actions>
          </View>
        );
      })}
      <Actions>
        <Button
          title="Draft new facts now"
          small
          variant="ghost"
          onPress={() =>
            rpc('admin_bots_month')
              .then(() => showToast('Writing. Refresh in about two minutes.'))
              .catch((e) => showToast((e as Error).message))
          }
        />
      </Actions>
    </Panel>
  );
}

/** Why the bot said it: how it read the message, what its own checks sent back, and the judge's verdict on posts. */
function Why({ meta }: { meta: Record<string, unknown> | null }) {
  const m = meta ?? {};
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
  const plan = m.plan as { shape?: string } | undefined;
  const lines = [
    m.they_mean ? `Understood: ${String(m.they_mean)}` : '',
    m.skip ? `Didn't reply: ${String(m.skip)}` : '',
    m.score ? `Judge: ${String(m.score)}/10${plan?.shape ? ` · ${plan.shape}` : ''}${list(m.flags).length ? ` · ${list(m.flags).join(', ')}` : ''}` : '',
    ...list(m.slop).map((x) => `Sent back: ${x}`),
  ].filter(Boolean);
  return (
    <>
      {lines.map((l, i) => (
        <Text key={i} style={[type.caption, { color: c.sub }]} numberOfLines={3}>
          {l}
        </Text>
      ))}
    </>
  );
}

function ActivityLog({ bot, compact }: { bot?: string; compact?: boolean }) {
  const { showToast } = useStore();
  const [rows, setRows] = useState<Activity[] | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    rpc<Activity[]>('admin_bot_activity', { p_bot: bot ?? null, p_limit: 200 })
      .then(setRows)
      .catch((e) => showToast((e as Error).message));
  }, [bot, tick, showToast]);

  const remove = async (a: Activity) => {
    try {
      await rpc('admin_bot_remove', { p_id: a.id });
      showToast(a.sent_at ? 'Taken down.' : 'Cancelled.');
      setTick((n) => n + 1);
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  const shown = (rows ?? []).filter((a) => filter === 'all' || (filter === 'queued' ? !a.sent_at && !a.cancelled : a.kind === filter));
  const body = (
    <View style={{ gap: 8 }}>
      <Segments
        value={filter}
        onChange={setFilter}
        options={[
          { key: 'all', label: 'All' },
          { key: 'queued', label: 'Queued' },
          { key: 'post', label: 'Posts' },
          { key: 'pool', label: 'Pool' },
          { key: 'dm', label: 'DMs' },
          { key: 'chat', label: 'Groups' },
          { key: 'comment', label: 'Comments' },
        ]}
      />
      {!rows ? <Loading /> : null}
      {rows && !shown.length ? <Text style={[type.footnote, { color: c.sub }]}>Nothing here yet.</Text> : null}
      {shown.map((a) => {
        const state = a.cancelled ? ['Cancelled', 'grey'] : a.error ? ['Failed', 'red'] : a.sent_at && a.meta?.skip ? ['Skipped', 'grey'] : !a.sent_at ? ['Queued', 'amber'] : a.deleted ? ['Taken down', 'grey'] : ['Sent', 'green'];
        return (
          <View key={a.id} style={{ padding: 10, borderRadius: 10, backgroundColor: c.s1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {!compact ? <Text style={[type.footnote, weight(600), { color: c.tx }]}>{a.bot}</Text> : null}
              <Pill label={KIND[a.kind] ?? a.kind} tone="violet" />
              <Pill label={state[0]} tone={state[1] as 'grey'} />
              {a.target ? <Text style={[type.caption, { color: c.sub }]}>{a.kind === 'dm' ? 'with' : 'to'} {a.target}</Text> : null}
              <Text style={[type.caption, { color: c.sub, marginLeft: 'auto' }]}>{when(a.sent_at ?? a.send_at)}</Text>
            </View>
            <Text style={[type.footnote, { color: a.body ? c.tx : c.sub }]} numberOfLines={6}>
              {a.body || (a.sent_at ? '(no text)' : 'Written when it is sent')}
            </Text>
            <Why meta={a.meta} />
            {a.error ? <Text style={[type.caption, { color: c.danger }]}>{a.error}</Text> : null}
            {!a.cancelled && !a.deleted ? (
              <Actions>
                <Button title={a.sent_at ? 'Take down' : 'Cancel'} small variant="ghost" onPress={() => remove(a)} />
              </Actions>
            ) : null}
          </View>
        );
      })}
    </View>
  );
  return compact ? body : <Panel title="Activity, all bots">{body}</Panel>;
}

function MemoryList({ bot }: { bot: string }) {
  const { showToast } = useStore();
  const [rows, setRows] = useState<Memory[] | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    rpc<Memory[]>('admin_bot_memory', { p_bot: bot })
      .then(setRows)
      .catch((e) => showToast((e as Error).message));
  }, [bot, tick, showToast]);
  if (!rows) return <Loading />;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.caption, { color: c.sub }]}>Its life story, what it has said about itself, and what people told it. It stays consistent with these. Remove anything you don&apos;t want it to keep.</Text>
      {!rows.length ? <Text style={[type.footnote, { color: c.sub }]}>Nothing yet.</Text> : null}
      {rows.map((m) => (
        <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 8, backgroundColor: c.s1 }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.footnote, { color: c.tx }]}>{m.fact}</Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {when(m.at)}
              {m.facet ? ` · ${m.facet.replace('_', ' ')}` : ''}
              {m.about ? ` · ${m.kind === 'user' ? 'about' : m.kind === 'rule' ? 'asked by' : m.kind} ${m.about}` : ''}
              {m.until ? ` · until ${when(m.until)}` : ''}
            </Text>
          </View>
          <Button
            title="Forget"
            small
            variant="ghost"
            onPress={() =>
              rpc('admin_bot_forget', { p_id: m.id })
                .then(() => setTick((n) => n + 1))
                .catch((e) => showToast((e as Error).message))
            }
          />
        </View>
      ))}
    </View>
  );
}

function Chats({ bot }: { bot: BotRow }) {
  const { showToast } = useStore();
  const [rows, setRows] = useState<Chat[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<UserHit[]>([]);
  const [to, setTo] = useState<UserHit | null>(null);
  const [first, setFirst] = useState('');
  useEffect(() => {
    rpc<Chat[]>('admin_bot_chats', { p_bot: bot.id })
      .then(setRows)
      .catch((e) => showToast((e as Error).message));
  }, [bot.id, tick, showToast]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => adminFindUsers(q.trim()).then(setHits).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);

  if (open) return <Thread bot={bot} conv={open} title={rows?.find((r) => r.id === open)?.title ?? ''} onBack={() => { setOpen(null); setTick((n) => n + 1); }} />;
  return (
    <View style={{ gap: 8 }}>
      <Panel title={`Message someone as ${bot.name.split(' ')[0]}`}>
        {to ? (
          <>
            <Text style={[type.footnote, { color: c.tx }]}>To {to.name} @{to.username} <Text style={{ color: c.ac }} onPress={() => setTo(null)}>change</Text></Text>
            <Field value={first} onChangeText={setFirst} placeholder="Message" multiline />
            <Actions>
              <Button
                title="Send DM"
                small
                disabled={!first.trim()}
                onPress={() =>
                  rpc<string>('admin_bot_dm', { p_bot: bot.id, p_user: to.id, p_body: first })
                    .then((cid) => {
                      setFirst('');
                      setTo(null);
                      setOpen(cid);
                    })
                    .catch((e) => showToast((e as Error).message))
                }
              />
            </Actions>
          </>
        ) : (
          <>
            <Field value={q} onChangeText={setQ} placeholder="Find a member by name or @username" />
            {q.trim().length >= 2
              ? hits.slice(0, 6).map((h) => (
                  <Pressable key={h.id} onPress={() => { setTo(h); setQ(''); setHits([]); }} style={{ paddingVertical: 6 }}>
                    <Text style={[type.footnote, { color: c.tx }]}>{h.name} <Text style={{ color: c.sub }}>@{h.username}</Text></Text>
                  </Pressable>
                ))
              : null}
          </>
        )}
      </Panel>
      {!rows ? <Loading /> : null}
      {rows && !rows.length ? <Text style={[type.footnote, { color: c.sub }]}>No chats yet.</Text> : null}
      {(rows ?? []).map((ch) => (
        <Pressable key={ch.id} onPress={() => setOpen(ch.id)} style={{ padding: 10, borderRadius: 10, backgroundColor: c.s1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[type.footnote, weight(600), { color: c.tx, flex: 1 }]} numberOfLines={1}>{ch.title}</Text>
            <Pill label={ch.kind === 'dm' ? 'DM' : ch.kind === 'pool' ? 'Pool' : 'Group'} tone={ch.kind === 'dm' ? 'blue' : 'violet'} />
            {ch.last_from_bot === false ? <Pill label={ch.queued ? 'Reply queued' : 'Waiting on bot'} tone="amber" /> : null}
            <Text style={[type.caption, { color: c.sub }]}>{when(ch.last_at)}</Text>
          </View>
          {ch.last ? <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>{ch.last}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

function Thread({ bot, conv, title, onBack }: { bot: BotRow; conv: string; title: string; onBack: () => void }) {
  const { showToast } = useStore();
  const [msgs, setMsgs] = useState<ThreadMsg[] | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ThreadMsg | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    rpc<ThreadMsg[]>('admin_bot_thread', { p_bot: bot.id, p_conv: conv, p_limit: conv === 'pool' ? 60 : 150 })
      .then(setMsgs)
      .catch((e) => showToast((e as Error).message));
    const t = setInterval(() => setTick((n) => n + 1), 8000);
    return () => clearInterval(t);
  }, [bot.id, conv, tick, showToast]);
  const send = () =>
    rpc('admin_bot_send', { p_bot: bot.id, p_conv: conv, p_body: text, p_reply_to: replyTo?.id ?? null })
      .then(() => {
        setText('');
        setReplyTo(null);
        setTick((n) => n + 1);
      })
      .catch((e) => showToast((e as Error).message));
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Button title="← Chats" small variant="ghost" onPress={onBack} />
        <Text style={[type.headline, { color: c.tx, flex: 1 }]} numberOfLines={1}>{title}</Text>
      </View>
      {!msgs ? <Loading /> : null}
      {(msgs ?? []).map((m) => (
        <View key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '86%', gap: 2 }}>
          {!m.mine ? <Text style={[type.caption, { color: c.sub }]}>{m.name}</Text> : null}
          <Pressable
            onPress={() => setReplyTo(m)}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: m.mine ? c.ac : c.s1, opacity: m.deleted ? 0.4 : 1 }}
          >
            <Text style={[type.footnote, { color: m.mine ? '#FFFFFF' : c.tx }]}>{m.deleted ? '(deleted)' : m.body || `[${m.type}]`}</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: m.mine ? 'flex-end' : 'flex-start' }}>
            <Text style={[type.caption, { color: c.faint }]}>{when(m.at)}</Text>
            {m.mine && !m.deleted ? (
              <Text
                style={[type.caption, { color: c.danger }]}
                onPress={() => rpc('admin_bot_delete', { p_bot: bot.id, p_kind: 'message', p_id: m.id }).then(() => setTick((n) => n + 1)).catch((e) => showToast((e as Error).message))}
              >
                Delete
              </Text>
            ) : null}
          </View>
        </View>
      ))}
      {replyTo ? (
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          Replying to {replyTo.mine ? 'own message' : replyTo.name}: {replyTo.body} <Text style={{ color: c.ac }} onPress={() => setReplyTo(null)}>cancel</Text>
        </Text>
      ) : null}
      <Field value={text} onChangeText={setText} placeholder={`Reply as ${bot.name.split(' ')[0]}… (tap a message to quote it)`} multiline />
      <Actions>
        <Button title={`Send as ${bot.name.split(' ')[0]}`} small disabled={!text.trim()} onPress={send} />
      </Actions>
      <Text style={[type.caption, { color: c.sub }]}>Sending yourself cancels the bot&apos;s queued auto-reply in this chat. It keeps replying on its own to later messages.</Text>
    </View>
  );
}

function Posts({ bot }: { bot: BotRow }) {
  const { showToast } = useStore();
  const [rows, setRows] = useState<BotPost[] | null>(null);
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => {
    rpc<BotPost[]>('admin_bot_posts', { p_bot: bot.id })
      .then(setRows)
      .catch((e) => showToast((e as Error).message));
  }, [bot.id, tick, showToast]);
  const del = (kind: 'post' | 'comment', id: string) =>
    rpc('admin_bot_delete', { p_bot: bot.id, p_kind: kind, p_id: id })
      .then(() => {
        showToast('Deleted.');
        setTick((n) => n + 1);
      })
      .catch((e) => showToast((e as Error).message));
  const reply = (post: string, parent: string | null) => {
    const key = post + (parent ?? '');
    rpc('admin_bot_comment', { p_bot: bot.id, p_post: post, p_body: draft[key] ?? '', p_parent: parent })
      .then(() => {
        setDraft((d) => ({ ...d, [key]: '' }));
        setTick((n) => n + 1);
      })
      .catch((e) => showToast((e as Error).message));
  };
  if (!rows) return <Loading />;
  return (
    <View style={{ gap: 10 }}>
      {!rows.length ? <Text style={[type.footnote, { color: c.sub }]}>No posts yet.</Text> : null}
      {rows.map((p) => (
        <View key={p.id} style={{ padding: 12, borderRadius: 12, backgroundColor: c.s1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pill label={p.type} tone="violet" />
            <Text style={[type.caption, { color: c.sub, flex: 1 }]}>{when(p.at)} · {p.comments.length} comments</Text>
            <Button title="Delete post" small variant="ghost" onPress={() => del('post', p.id)} />
          </View>
          <Text style={[type.footnote, { color: c.tx }]}>{p.body}</Text>
          {p.code ? <Text style={[type.caption, { color: c.sub, fontFamily: 'monospace' }]} numberOfLines={8}>{p.code}</Text> : null}
          {p.link ? <Text style={[type.caption, { color: c.ac }]} numberOfLines={1}>{p.link}</Text> : null}
          {p.comments.map((cm) => (
            <View key={cm.id} style={{ marginLeft: cm.parent ? 28 : 12, gap: 4, borderLeftWidth: 2, borderLeftColor: c.bd, paddingLeft: 8 }}>
              <Text style={[type.caption, { color: c.tx }]}>
                <Text style={weight(600)}>{cm.mine ? bot.name.split(' ')[0] + ' (bot)' : cm.name}</Text> {cm.body}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Text style={[type.caption, { color: c.faint }]}>{when(cm.at)}</Text>
                {cm.mine ? <Text style={[type.caption, { color: c.danger }]} onPress={() => del('comment', cm.id)}>Delete</Text> : null}
              </View>
              {!cm.mine ? (
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <Field value={draft[p.id + cm.id] ?? ''} onChangeText={(t) => setDraft((d) => ({ ...d, [p.id + cm.id]: t }))} placeholder={`Reply to ${cm.name} as ${bot.name.split(' ')[0]}`} style={{ flex: 1 }} />
                  <Button title="Reply" small variant="secondary" disabled={!(draft[p.id + cm.id] ?? '').trim()} onPress={() => reply(p.id, cm.id)} />
                </View>
              ) : null}
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Field value={draft[p.id] ?? ''} onChangeText={(t) => setDraft((d) => ({ ...d, [p.id]: t }))} placeholder={`Comment as ${bot.name.split(' ')[0]}`} style={{ flex: 1 }} />
            <Button title="Comment" small variant="secondary" disabled={!(draft[p.id] ?? '').trim()} onPress={() => reply(p.id, null)} />
          </View>
        </View>
      ))}
    </View>
  );
}

function ProfileEdit({ bot, onChanged }: { bot: BotRow; onChanged: () => void }) {
  const { showToast } = useStore();
  const [name, setName] = useState(bot.name);
  const [bio, setBio] = useState(bot.bio ?? '');
  const [city, setCity] = useState(bot.city ?? '');
  const [role, setRole] = useState(bot.role ?? '');
  const [year, setYear] = useState(String(bot.grad_year ?? ''));
  const save = () =>
    rpc('admin_bot_profile', { p_bot: bot.id, p: { name, bio, city, role, grad_year: Number(year) || null } })
      .then(() => {
        showToast('Profile saved.');
        onChanged();
      })
      .catch((e) => showToast((e as Error).message));
  const clear = (what: 'queue' | 'memory') =>
    rpc('admin_bot_clear', { p_bot: bot.id, p_what: what })
      .then(() => {
        showToast(what === 'queue' ? 'Queue cleared.' : 'Memory wiped.');
        onChanged();
      })
      .catch((e) => showToast((e as Error).message));
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.caption, { color: c.sub }]}>Name</Text>
      <Field value={name} onChangeText={setName} placeholder="Name" />
      <Text style={[type.caption, { color: c.sub }]}>Bio</Text>
      <Field value={bio} onChangeText={setBio} placeholder="Bio" multiline />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.caption, { color: c.sub }]}>City</Text>
          <Field value={city} onChangeText={setCity} placeholder="City" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.caption, { color: c.sub }]}>Role</Text>
          <Field value={role} onChangeText={setRole} placeholder="Role" />
        </View>
        <View style={{ width: 100, gap: 4 }}>
          <Text style={[type.caption, { color: c.sub }]}>Grad year</Text>
          <Field value={year} onChangeText={setYear} placeholder="2027" numeric />
        </View>
      </View>
      <Actions>
        <Button title="Save profile" small onPress={save} />
        <Button title="Cancel everything queued" small variant="secondary" onPress={() => clear('queue')} />
        <Button title="Wipe memory" small variant="danger" onPress={() => clear('memory')} />
      </Actions>
      <Text style={[type.caption, { color: c.sub }]}>To remove a bot for good, delete its account from Members. Photos: replace in assets/bots and rerun scripts/bots/setup.mjs.</Text>
    </View>
  );
}
