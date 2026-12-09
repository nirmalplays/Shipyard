// Members: the whole member base as a table (filter, sort, search, pages) and a member record drawer with every
// action an operator needs: sanctions, profile fixes, roles, a direct notification, their content, rewards, networks.
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { eraseMemberFiles } from '../../data/privacy';
import { actionLabel, adminUserAction, adminUserDetail, sanctionLabel, type UserAction, type UserDetail } from '../../data/moderation';
import { adminGrantBadge, adminGrantCosmetic, adminGrantPro } from '../../data/rewards';
import { useStore } from '../../data/store';
import { supabase } from '../../lib/supabase';
import { c, mono, type, weight } from '../../theme/tokens';
import { Button, Chip } from '../ui';
import {
  Actions,
  Cell,
  Drawer,
  ErrorLine,
  Face,
  Field,
  Loading,
  Pager,
  Panel,
  Pill,
  rpc,
  SearchBox,
  Segments,
  Table,
  useConfirm,
  when,
  type Col,
  type ConfirmSpec,
} from './kit';

export interface MemberRow {
  id: string;
  name: string;
  username: string;
  email: string | null;
  provider: string;
  avatar_path: string | null;
  avatar_color: string | null;
  city: string | null;
  college: string | null;
  stack: string[];
  rep: number;
  created_at: string;
  last_seen_at: string | null;
  last_sign_in_at: string | null;
  banned: boolean;
  suspended_until: string | null;
  muted_until: string | null;
  is_admin: boolean;
  is_pool_mod: boolean;
  pro_until: string | null;
  strikes: number;
  open_reports: number;
  posts: number;
}

type Filter = 'all' | 'new' | 'active' | 'reported' | 'sanctioned' | 'banned' | 'staff' | 'pro' | 'mentors';
type Sort = 'newest' | 'seen' | 'rep' | 'reports' | 'name';
const LIMIT = 50;

const future = (iso: string | null) => !!iso && new Date(iso).getTime() > Date.now();

export function statusPills(u: Pick<MemberRow, 'banned' | 'suspended_until' | 'muted_until' | 'is_admin' | 'is_pool_mod' | 'strikes' | 'pro_until'>) {
  const out: React.ReactNode[] = [];
  if (u.is_admin) out.push(<Pill key="a" label="Admin" tone="violet" />);
  if (u.is_pool_mod) out.push(<Pill key="m" label="Pool mod" tone="blue" />);
  if (u.banned) out.push(<Pill key="b" label="Banned" tone="red" />);
  else if (future(u.suspended_until)) out.push(<Pill key="s" label="Suspended" tone="red" />);
  if (future(u.muted_until)) out.push(<Pill key="mu" label="Muted" tone="amber" />);
  if (u.strikes) out.push(<Pill key="st" label={`${u.strikes} strike${u.strikes === 1 ? '' : 's'}`} tone="amber" />);
  if (future(u.pro_until)) out.push(<Pill key="p" label="Pro" tone="green" />);
  if (!out.length) out.push(<Pill key="ok" label="Good standing" tone="green" />);
  return out;
}

export function MembersPage({ onOpen }: { onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ total: number; rows: MemberRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Debounce typing into the server query.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    rpc<{ total: number; rows: MemberRow[] }>('admin_members', { p_filter: filter, p_sort: sort, p_q: query, p_limit: LIMIT, p_offset: offset })
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [filter, sort, query, offset]);

  const cols: Col<MemberRow>[] = [
    {
      key: 'm',
      label: 'Member',
      flex: 2.2,
      render: (u) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Face name={u.name} path={u.avatar_path} color={u.avatar_color} />
          <Cell strong sub={`@${u.username}`}>
            {u.name}
          </Cell>
        </View>
      ),
    },
    { key: 'e', label: 'Email · sign-in', flex: 2, render: (u) => <Cell sub={u.provider === 'google' ? 'Google' : 'Email + password'}>{u.email ?? '—'}</Cell> },
    { key: 'j', label: 'Joined', width: 100, render: (u) => <Cell>{when(u.created_at)}</Cell> },
    { key: 's', label: 'Last seen', width: 100, render: (u) => <Cell>{when(u.last_seen_at)}</Cell> },
    { key: 'r', label: 'Rep', width: 60, render: (u) => <Cell>{u.rep.toLocaleString()}</Cell> },
    { key: 'p', label: 'Posts', width: 56, render: (u) => <Cell>{u.posts}</Cell> },
    { key: 'o', label: 'Open reports', width: 96, render: (u) => <Cell color={u.open_reports ? c.danger : c.sub}>{u.open_reports || '—'}</Cell> },
    { key: 'st', label: 'Status', flex: 1.6, render: (u) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{statusPills(u)}</View> },
  ];

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, @username, email, college or id" />
        <Text style={[type.caption, { color: c.sub }]}>Sort</Text>
        <Segments<Sort>
          value={sort}
          onChange={(s) => {
            setSort(s);
            setOffset(0);
          }}
          options={[
            { key: 'newest', label: 'Newest' },
            { key: 'seen', label: 'Last seen' },
            { key: 'reports', label: 'Most reported' },
            { key: 'rep', label: 'Rep' },
            { key: 'name', label: 'Name' },
          ]}
        />
      </View>
      <Segments<Filter>
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setOffset(0);
        }}
        options={[
          { key: 'all', label: 'Everyone' },
          { key: 'new', label: 'New this week' },
          { key: 'active', label: 'Active 24 h' },
          { key: 'reported', label: 'Reported' },
          { key: 'sanctioned', label: 'Sanctioned' },
          { key: 'banned', label: 'Banned' },
          { key: 'staff', label: 'Admins & mods' },
          { key: 'mentors', label: 'Mentors' },
          { key: 'pro', label: 'Pro' },
        ]}
      />
      <ErrorLine text={error} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <Table cols={cols} rows={data.rows} rowKey={(u) => u.id} onRow={(u) => onOpen(u.id)} empty="No members match." />
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </ScrollView>
  );
}

// ---------------------------------------------------------------- member record
interface Profile {
  profile: {
    id: string;
    name: string;
    username: string;
    bio: string;
    avatar_path: string | null;
    avatar_color: string | null;
    city: string | null;
    college: string | null;
    stack: string[];
    role: string | null;
    experience: string | null;
    goal: string | null;
    rep: number;
    created_at: string;
    last_seen_at: string | null;
    is_admin: boolean;
    is_pool_mod: boolean;
    banned: boolean;
    suspended_until: string | null;
    muted_until: string | null;
    pro_until: string | null;
    ready_to_hire: boolean;
    mentor_status: string | null;
  };
  account: { email: string | null; provider: string; last_sign_in_at: string | null; email_confirmed_at: string | null };
  counts: Record<string, number>;
  posts: { id: string; title: string | null; body: string; type: string; media: number; created_at: string; pinned: boolean; score: number }[];
  comments: { id: string; body: string; post_title: string | null; created_at: string }[];
  stories: { id: string; kind: string; caption: string | null; created_at: string; expires_at: string }[];
  opportunities: { id: string; title: string; org_name: string; type: string; status: string; created_at: string }[];
}

export function MemberDrawer({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  return (
    <Drawer open={!!userId} onClose={onClose} title="Member record" width={680}>
      {userId ? <MemberRecord key={userId} userId={userId} onGone={onClose} /> : null}
    </Drawer>
  );
}

function MemberRecord({ userId, onGone }: { userId: string; onGone: () => void }) {
  const { showToast } = useStore();
  const [p, setP] = useState<Profile | null>(null);
  const [d, setD] = useState<UserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<'posts' | 'comments' | 'stories' | 'listings'>('posts');
  const [note, setNote] = useState('');
  const { ask, dialog } = useConfirm();
  const reload = () => setTick((n) => n + 1);

  useEffect(() => {
    let alive = true;
    Promise.all([rpc<Profile>('admin_member_profile', { p_user: userId }), adminUserDetail(userId)])
      .then(([a, b]) => {
        if (!alive) return;
        setP(a);
        setD(b);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [userId, tick]);

  if (!p || !d) return error ? <ErrorLine text={error} /> : <Loading />;
  const u = p.profile;

  const confirm = (spec: Omit<ConfirmSpec, 'run'> & { run: (r: string) => Promise<unknown>; done: string }) =>
    ask({
      ...spec,
      run: async (r) => {
        await spec.run(r);
        showToast(spec.done);
        reload();
      },
    });
  const sanction = (action: UserAction, label: string, body: string, days?: number, danger?: boolean) =>
    confirm({ title: `${label}: ${u.name}`, body, confirm: label, danger, needsReason: true, done: `${label}: done. Logged.`, run: (r) => adminUserAction(u.id, action, r, days) });
  const change = (kind: string, label: string, body: string) =>
    confirm({ title: label, body, confirm: label, needsReason: true, reasonPlaceholder: 'Reason (kept in the audit log)', done: `${label}: done.`, run: (r) => rpc('admin_update_member', { p_user: u.id, p_change: kind, p_reason: r }) });
  const content = (kind: string, id: string, action: 'remove' | 'delete', what: string) =>
    confirm({
      title: action === 'remove' ? `Remove this ${what}?` : `Delete this ${what} permanently?`,
      body: action === 'remove' ? 'It is replaced with a removal notice. The original is kept so it can be restored or appealed.' : 'This cannot be undone. A copy is kept in the audit log.',
      confirm: action === 'remove' ? 'Remove' : 'Delete',
      danger: true,
      needsReason: true,
      done: action === 'remove' ? 'Removed. The author was told.' : 'Deleted. The author was told.',
      run: (r) => rpc('admin_content_action', { p_kind: kind, p_id: id, p_action: action, p_reason: r }),
    });
  const suspended = future(u.suspended_until);
  const muted = future(u.muted_until);
  const nextStrike = Math.min(4, d.strikes.filter((s) => !s.reversed).length + 1);

  const sendNote = async () => {
    try {
      await rpc('admin_notify', { p_audience: 'user', p_value: u.id, p_text: note.trim(), p_href: null });
      showToast('Sent to their notifications.');
      setNote('');
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <>
      {dialog}
      <Panel>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Face name={u.name} path={u.avatar_path} color={u.avatar_color} size={56} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[type.title2, { color: c.tx }]} numberOfLines={1}>
              {u.name}
            </Text>
            <Text style={[type.footnote, { color: c.sub }]} selectable>
              @{u.username} · {p.account.email ?? 'no email'} · {p.account.provider === 'google' ? 'Google sign-in' : 'Email + password'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
              {statusPills({ ...u, strikes: d.strikes.filter((s) => !s.reversed).length })}
            </View>
          </View>
        </View>
        {u.bio ? <Text style={[type.callout, { color: c.tx }]}>{u.bio}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          {[
            ['Joined', when(u.created_at)],
            ['Last seen', when(u.last_seen_at)],
            ['Last sign-in', when(p.account.last_sign_in_at)],
            ['Rep', u.rep.toLocaleString()],
            ['Posts', p.counts.posts],
            ['Comments', p.counts.comments],
            ['Messages', p.counts.messages],
            ['Followers', p.counts.followers],
            ['Reports against', d.reports_against],
            ['Reports filed', d.reports_filed],
          ].map(([k, v]) => (
            <View key={String(k)}>
              <Text style={[type.callout, weight(600), { color: c.tx }]}>{String(v)}</Text>
              <Text style={[type.caption, { color: c.sub }]}>{k}</Text>
            </View>
          ))}
        </View>
        <Text style={[type.caption, { color: c.sub }]} selectable>
          {[u.city, u.college, u.role, u.experience, (u.stack ?? []).join(', ')].filter(Boolean).join(' · ')} · id {u.id}
        </Text>
      </Panel>

      {u.is_admin ? (
        <Panel title="Moderation">
          <Text style={[type.footnote, { color: c.sub }]}>Admins can&apos;t be warned, muted, suspended or banned. Remove their admin role first if that&apos;s needed.</Text>
        </Panel>
      ) : (
      <Panel title="Moderation">
        <Text style={[type.footnote, { color: c.sub }]}>
          Each action notifies the member with your reason and is logged. Strike ladder: 1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban. Next strike: {nextStrike} of 4.
        </Text>
        <Actions>
          <Button title="Warn" small variant="secondary" onPress={() => sanction('warn', 'Warn', 'Sends an official warning. No strike.')} />
          <Button title={`Strike (${nextStrike}/4)`} small variant="secondary" onPress={() => sanction('strike', 'Strike', 'Adds the next strike on the ladder and applies its penalty automatically.')} />
          {muted ? (
            <Button title="Unmute" small variant="secondary" onPress={() => sanction('unmute', 'Unmute', 'Lifts the mute now.')} />
          ) : (
            <>
              <Button title="Mute 24 h" small variant="secondary" onPress={() => sanction('mute', 'Mute 24 h', 'They can read but not post, comment or message for 24 hours.', 1)} />
              <Button title="Mute 7 days" small variant="secondary" onPress={() => sanction('mute', 'Mute 7 days', 'They can read but not post, comment or message for 7 days.', 7)} />
            </>
          )}
          {suspended ? (
            <Button title="Lift suspension" small variant="secondary" onPress={() => sanction('unsuspend', 'Lift suspension', 'Restores access now.')} />
          ) : (
            <>
              <Button title="Suspend 7 days" small variant="danger" onPress={() => sanction('suspend', 'Suspend 7 days', 'They are signed out of everything for 7 days.', 7, true)} />
              <Button title="Suspend 30 days" small variant="danger" onPress={() => sanction('suspend', 'Suspend 30 days', 'They are signed out of everything for 30 days.', 30, true)} />
            </>
          )}
          {u.banned ? (
            <Button title="Unban" small variant="secondary" onPress={() => sanction('unban', 'Unban', 'Restores the account.')} />
          ) : (
            <Button title="Ban" small variant="danger" onPress={() => sanction('ban', 'Ban', 'Permanent ban. Use for scams, threats, sexual content, doxxing or repeat abuse. They can appeal once.', undefined, true)} />
          )}
        </Actions>
      </Panel>
      )}

      <Panel title="Fix their profile">
        <Text style={[type.footnote, { color: c.sub }]}>For offensive names, impersonation, spam bios or inappropriate photos. They are told what was reset and why.</Text>
        <Actions>
          <Button title="Reset name" small variant="secondary" onPress={() => change('reset_name', 'Reset display name', 'Changes their name to "Shipyard member". They can set a new one.')} />
          <Button title="Reset @handle" small variant="secondary" onPress={() => change('reset_username', 'Reset @handle', 'Gives them a random handle (member_xxxx). Frees their current handle.')} />
          <Button title="Clear bio" small variant="secondary" onPress={() => change('reset_bio', 'Clear bio', 'Empties their bio.')} />
          <Button title="Remove photo" small variant="secondary" disabled={!u.avatar_path} onPress={() => change('remove_photo', 'Remove profile photo', 'Removes their profile photo.')} />
          <Button title="Reset profile style" small variant="secondary" onPress={() => change('reset_style', 'Reset profile style', 'Unequips their nameplate, frame, cover, effects and banner colour.')} />
        </Actions>
      </Panel>

      <Panel title="Roles and account">
        <Actions>
          {u.is_pool_mod ? (
            <Button title="Remove Pool mod" small variant="secondary" onPress={() => sanction('remove_pool_mod', 'Remove Pool mod', 'They stop moderating the Pool.')} />
          ) : (
            <Button title="Make Pool mod" small variant="secondary" onPress={() => sanction('make_pool_mod', 'Make Pool mod', 'They can moderate the public Pool chat.')} />
          )}
          {u.is_admin ? (
            <Button title="Remove admin" small variant="secondary" onPress={() => change('remove_admin', 'Remove admin role', 'They lose access to this console.')} />
          ) : (
            <Button title="Make admin" small variant="secondary" onPress={() => change('make_admin', 'Make admin', 'Full access to this console: members, content, settings. Only for trusted staff.')} />
          )}
          <Button title="Grant Pro 30 days" small variant="secondary" onPress={() => adminGrantPro(u.id, 30, 'Granted by the Shipyard team').then(() => (showToast('Pro granted for 30 days.'), reload()), (e: Error) => showToast(e.message))} />
          <Button
            title="Delete account"
            small
            variant="danger"
            disabled={u.is_admin}
            onPress={() =>
              ask({
                title: `Delete ${u.name}'s account permanently?`,
                body: 'Their profile, login, posts, comments, messages and uploaded files are deleted. Groups and Threads they led pass to another member. This cannot be undone. Use Ban if they may appeal.',
                confirm: 'Delete account',
                danger: true,
                needsReason: true,
                run: async (r) => {
                  await eraseMemberFiles(u.id);
                  await rpc('admin_delete_account', { p_user: u.id, p_reason: r });
                  showToast('Account deleted. Logged.');
                  onGone();
                },
              })
            }
          />
        </Actions>
      </Panel>

      <Panel title="Message from the Shipyard team">
        <Field value={note} onChangeText={setNote} placeholder="Shows in their notifications, e.g. 'Please add your college to get verified.'" multiline />
        <Button title="Send" small disabled={note.trim().length < 5} onPress={sendNote} style={{ alignSelf: 'flex-start' }} />
      </Panel>

      <Panel title="Their content">
        <Segments
          value={tab}
          onChange={setTab}
          options={[
            { key: 'posts', label: 'Posts', n: p.counts.posts },
            { key: 'comments', label: 'Comments', n: p.counts.comments },
            { key: 'stories', label: 'Live stories', n: p.counts.stories },
            { key: 'listings', label: 'Listings', n: p.counts.opportunities },
          ]}
        />
        {tab === 'posts'
          ? list(
              p.posts.map((x) => ({
                id: x.id,
                text: `${x.pinned ? '📌 ' : ''}${x.title ? `${x.title}: ` : ''}${x.body}`,
                meta: `${x.type}${x.media ? ` · ${x.media} media` : ''} · ${x.score} score · ${when(x.created_at)}`,
                actions: (
                  <>
                    <Button title="Remove" small variant="secondary" onPress={() => content('post', x.id, 'remove', 'post')} />
                    <Button title="Delete" small variant="danger" onPress={() => content('post', x.id, 'delete', 'post')} />
                  </>
                ),
              })),
              'No posts.',
            )
          : null}
        {tab === 'comments'
          ? list(
              p.comments.map((x) => ({
                id: x.id,
                text: x.body,
                meta: `on "${x.post_title ?? 'a post'}" · ${when(x.created_at)}`,
                actions: (
                  <>
                    <Button title="Remove" small variant="secondary" onPress={() => content('comment', x.id, 'remove', 'comment')} />
                    <Button title="Delete" small variant="danger" onPress={() => content('comment', x.id, 'delete', 'comment')} />
                  </>
                ),
              })),
              'No comments.',
            )
          : null}
        {tab === 'stories'
          ? list(
              p.stories.map((x) => ({
                id: x.id,
                text: `${x.kind === 'video' ? 'Video' : 'Photo'} story${x.caption ? `: ${x.caption}` : ''}`,
                meta: `posted ${when(x.created_at)} · expires ${when(x.expires_at)}`,
                actions: <Button title="Delete" small variant="danger" onPress={() => content('story', x.id, 'delete', 'story')} />,
              })),
              'No live stories.',
            )
          : null}
        {tab === 'listings'
          ? list(
              p.opportunities.map((x) => ({
                id: x.id,
                text: `${x.title} · ${x.org_name}`,
                meta: `${x.type} · ${x.status} · ${when(x.created_at)}`,
                actions:
                  x.status !== 'removed' ? (
                    <Button
                      title="Remove"
                      small
                      variant="danger"
                      onPress={() =>
                        confirm({
                          title: 'Remove this listing?',
                          body: 'Removes it, gives the poster a strike and warns everyone who applied or saved it.',
                          confirm: 'Remove',
                          danger: true,
                          needsReason: true,
                          done: 'Listing removed.',
                          run: (r) => rpc('admin_content_action', { p_kind: 'opportunity', p_id: x.id, p_action: 'remove', p_reason: r }),
                        })
                      }
                    />
                  ) : null,
              })),
              'No listings.',
            )
          : null}
      </Panel>

      <RewardsPanel userId={u.id} />
      <IpPanel userId={u.id} />

      <Panel title={`Strikes (${d.strikes.length})`}>
        {d.strikes.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No strikes.</Text> : null}
        {d.strikes.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[type.footnote, { color: s.reversed ? c.faint : c.tx, flex: 1, textDecorationLine: s.reversed ? 'line-through' : 'none' }]} numberOfLines={2}>
              Strike {s.level}: {s.reason}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>{when(s.created_at)}</Text>
          </View>
        ))}
      </Panel>

      <Panel title="Moderation history">
        {d.actions.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>Nothing yet.</Text> : null}
        {d.actions.map((a) => (
          <View key={a.id} style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={[type.footnote, weight(500), { color: c.tx }]}>
                {actionLabel(a.action)}
                {a.scope !== 'platform' ? ` · ${a.scope}` : ''}
                {a.reversed_at ? ' · reversed' : ''}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>{when(a.created_at)}</Text>
            </View>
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

function list(items: { id: string; text: string; meta: string; actions: React.ReactNode }[], empty: string) {
  if (!items.length) return <Text style={[type.footnote, { color: c.sub }]}>{empty}</Text>;
  return (
    <View>
      {items.map((x) => (
        <View key={x.id} style={{ paddingVertical: 10, borderTopWidth: 0.5, borderTopColor: c.bd, gap: 6 }}>
          <Text style={[type.callout, { color: c.tx }]} numberOfLines={3}>
            {x.text}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <Text style={[type.caption, { color: c.sub }]}>{x.meta}</Text>
            <Actions>{x.actions}</Actions>
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- rewards and networks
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
      showToast(`${label}. They were notified.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const shown = showAll ? items.filter((x) => x.unlock_kind !== 'default') : items.filter((x) => x.unlock_kind === 'admin');
  return (
    <Panel title="Rewards (certified items and badges come only from the team)">
      <Text style={[type.caption, { color: c.sub }]}>Badges</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {badges.map((b) => (
          <Chip key={b.id} label={b.name} onPress={() => run(`Badge "${b.name}" granted`, () => adminGrantBadge(userId, b.id))} />
        ))}
      </View>
      <Text style={[type.caption, { color: c.sub }]}>{showAll ? 'Any item' : 'Certified items'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {shown.map((x) => (
          <Chip key={x.id} label={`${x.name} · ${x.type.replace('_', ' ')}`} onPress={() => run(`"${x.name}" granted`, () => adminGrantCosmetic(userId, x.id))} />
        ))}
      </View>
      <Button title={showAll ? 'Show certified only' : 'Show every item'} small variant="secondary" onPress={() => setShowAll(!showAll)} style={{ alignSelf: 'flex-start' }} />
    </Panel>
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
    else setTick((n) => n + 1);
  };
  return (
    <Panel title="Networks (IP addresses they used)">
      {!ips ? <Loading /> : null}
      {ips && !ips.length ? <Text style={[type.footnote, { color: c.sub }]}>None recorded yet (recorded when they post or message).</Text> : null}
      {ips?.map((x) => (
        <View key={x.ip} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.callout, { color: c.tx, fontFamily: mono }]} selectable>
              {x.ip}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {x.hits} uses · last {when(x.last_seen)} · shared with {x.shared_with} other member{x.shared_with === 1 ? '' : 's'}
            </Text>
          </View>
          <Button title={x.banned ? 'Unban IP' : 'Ban IP'} small variant={x.banned ? 'secondary' : 'danger'} onPress={() => toggle(x)} />
        </View>
      ))}
    </Panel>
  );
}
