// Content: browse and act on everything members create, one page per kind (posts, comments, stories, Pool chat,
// Threads, Learning Pods, opportunities). Every action asks for a reason, notifies the author and is audit-logged.
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import type { PostMedia } from '../../data/types';
import { publicUrl } from '../../data/social';
import { useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';
import { Button } from '../ui';
import { Actions, Cell, Drawer, ErrorLine, Loading, MemberLink, Pager, Panel, Pill, rpc, SearchBox, Segments, Table, useConfirm, when, type Col } from './kit';

export type ContentKind = 'post' | 'comment' | 'story' | 'pool' | 'thread' | 'pod' | 'opportunity';

type Row = Record<string, any> & { id: string };

const FILTERS: Record<ContentKind, { key: string; label: string }[]> = {
  post: [
    { key: 'all', label: 'All' },
    { key: 'reported', label: 'Reported' },
    { key: 'today', label: 'Last 24 h' },
    { key: 'media', label: 'With photos / video' },
    { key: 'pinned', label: 'Pinned' },
    { key: 'removed', label: 'Removed' },
  ],
  comment: [
    { key: 'all', label: 'All' },
    { key: 'reported', label: 'Reported' },
    { key: 'today', label: 'Last 24 h' },
    { key: 'removed', label: 'Removed' },
  ],
  pool: [
    { key: 'all', label: 'All' },
    { key: 'reported', label: 'Reported' },
    { key: 'today', label: 'Last 24 h' },
    { key: 'removed', label: 'Removed' },
  ],
  story: [
    { key: 'all', label: 'Live now' },
    { key: 'expired', label: 'Include expired' },
  ],
  thread: [
    { key: 'all', label: 'All' },
    { key: 'reported', label: 'Reported' },
  ],
  pod: [
    { key: 'all', label: 'All' },
    { key: 'public', label: 'Public' },
    { key: 'private', label: 'Private' },
    { key: 'no_mentor', label: 'Needs a mentor' },
  ],
  opportunity: [
    { key: 'review', label: 'Waiting for review' },
    { key: 'reported', label: 'Reported' },
    { key: 'open', label: 'Live' },
    { key: 'internship', label: 'Internships' },
    { key: 'hidden', label: 'Hidden' },
    { key: 'removed', label: 'Removed' },
    { key: 'closed', label: 'Closed' },
    { key: 'all', label: 'All' },
  ],
};

const NOUN: Record<ContentKind, string> = { post: 'post', comment: 'comment', story: 'story', pool: 'Pool message', thread: 'Thread', pod: 'Learning Pod', opportunity: 'listing' };
const LIMIT = 50;

export function ContentPage({ kind }: { kind: ContentKind }) {
  const { showToast } = useStore();
  const [filter, setFilter] = useState(FILTERS[kind][0].key);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<Row | null>(null);
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    rpc<{ total: number; rows: Row[] }>('admin_content', { p_kind: kind, p_filter: filter, p_q: query, p_limit: LIMIT, p_offset: offset })
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [kind, filter, query, offset, tick]);

  const act = (r: Row, action: string, opts: { title: string; body: string; confirm: string; danger?: boolean; reason?: boolean; done: string }) =>
    ask({
      title: opts.title,
      body: opts.body,
      confirm: opts.confirm,
      danger: opts.danger,
      needsReason: opts.reason !== false,
      reasonPlaceholder: opts.reason === false ? undefined : 'Reason (shown to the author, kept in the audit log)',
      run: async (reason) => {
        await rpc('admin_content_action', { p_kind: kind, p_id: r.id, p_action: action, p_reason: reason });
        showToast(opts.done);
        setOpen(null);
        setTick((n) => n + 1);
      },
    });
  const quick = async (r: Row, action: string, done: string) => {
    try {
      await rpc('admin_content_action', { p_kind: kind, p_id: r.id, p_action: action, p_reason: '' });
      showToast(done);
      setOpen(null);
      setTick((n) => n + 1);
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  const noun = NOUN[kind];
  const removeOrRestore = (r: Row) =>
    r.removed ? (
      <Button title="Restore" small variant="secondary" onPress={() => quick(r, 'restore', 'Restored. The author was told.')} />
    ) : (
      <Button
        title="Remove"
        small
        variant="secondary"
        onPress={() => act(r, 'remove', { title: `Remove this ${noun}?`, body: 'Replaced with a removal notice. The original is kept so you can restore it or the author can appeal.', confirm: 'Remove', danger: true, done: 'Removed. The author was told.' })}
      />
    );
  const del = (r: Row, extra = '') => (
    <Button
      title="Delete"
      small
      variant="danger"
      onPress={() => act(r, 'delete', { title: `Delete this ${noun} permanently?`, body: `This cannot be undone. A copy is kept in the audit log.${extra}`, confirm: 'Delete', danger: true, done: 'Deleted. The author was told.' })}
    />
  );

  const actions = (r: Row): React.ReactNode => {
    switch (kind) {
      case 'post':
        return (
          <>
            <Button title={r.pinned ? 'Unpin' : 'Pin'} small variant="secondary" onPress={() => quick(r, r.pinned ? 'unpin' : 'pin', r.pinned ? 'Unpinned.' : 'Pinned to the top of Home.')} />
            {removeOrRestore(r)}
            {del(r, ' Its comments are deleted too.')}
          </>
        );
      case 'comment':
      case 'pool':
        return (
          <>
            {removeOrRestore(r)}
            {del(r)}
          </>
        );
      case 'story':
        return del(r);
      case 'thread':
        return (
          <>
            <Button
              title="Clear description"
              small
              variant="secondary"
              onPress={() => act(r, 'remove', { title: 'Clear this Thread’s description?', body: 'Replaces the description with a removal notice.', confirm: 'Clear', done: 'Description cleared.' })}
            />
            {del(r, ' Every post in the Thread is deleted with it.')}
          </>
        );
      case 'pod':
        return (
          <>
            {r.mentor_id ? (
              <Button
                title="Remove mentor"
                small
                variant="secondary"
                onPress={() => act(r, 'remove_mentor', { title: 'Step down the mentor?', body: 'The next eligible mentor is offered the seat automatically.', confirm: 'Remove mentor', done: 'Mentor removed. Looking for a new one.' })}
              />
            ) : null}
            <Button
              title="Close Pod"
              small
              variant="danger"
              onPress={() => act(r, 'close', { title: 'Close this Learning Pod?', body: 'Deletes the Pod and its chat. Every member is notified with your reason.', confirm: 'Close Pod', danger: true, done: 'Pod closed. Members notified.' })}
            />
          </>
        );
      case 'opportunity':
        return (
          <>
            {r.status !== 'open' && r.status !== 'removed' ? <Button title="Approve" small onPress={() => quick(r, 'approve', 'Approved and live. Matching members are notified.')} /> : null}
            {r.status === 'open' ? <Button title="Hide" small variant="secondary" onPress={() => quick(r, 'hide', 'Hidden from the board.')} /> : null}
            <Button title={r.verified_org ? 'Unverify org' : 'Verify org'} small variant="secondary" onPress={() => quick(r, r.verified_org ? 'unverify_org' : 'verify_org', r.verified_org ? 'Verification removed.' : 'Organisation marked verified.')} />
            {r.status !== 'removed' ? (
              <Button
                title="Remove (scam)"
                small
                variant="danger"
                onPress={() => act(r, 'remove', { title: 'Remove this listing as a rule break?', body: 'Removes it, gives the poster a strike and -50 Rep, and warns everyone who applied or saved it.', confirm: 'Remove', danger: true, done: 'Removed. Applicants warned.' })}
              />
            ) : null}
          </>
        );
    }
  };

  const author: Col<Row> = { key: 'a', label: kind === 'pod' ? 'Owner' : 'By', flex: 1.4, render: (r) => <MemberLink id={r.author_id} name={r.author_name} username={r.author_username} /> };
  const created: Col<Row> = { key: 'w', label: 'When', width: 96, render: (r) => <Cell>{when(r.created_at)}</Cell> };
  const reports: Col<Row> = { key: 'r', label: 'Reports', width: 70, render: (r) => <Cell color={r.reports ? c.danger : c.sub}>{r.reports || '—'}</Cell> };
  const actCol: Col<Row> = { key: 'x', label: 'Actions', flex: 2.2, render: (r) => <Actions>{actions(r)}</Actions> };
  const cols: Col<Row>[] = (() => {
    switch (kind) {
      case 'post':
        return [
          author,
          {
            key: 't',
            label: 'Post',
            flex: 3,
            render: (r) => (
              <View style={{ gap: 3 }}>
                <Text style={[type.footnote, { color: c.tx }]} numberOfLines={2}>
                  {r.title ? <Text style={weight(600)}>{r.body ? `${r.title}: ` : r.title}</Text> : null}
                  {r.body}
                </Text>
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  {r.flair ? <Pill label={r.flair} tone="violet" /> : null}
                  {r.pinned ? <Pill label="Pinned" tone="blue" /> : null}
                  {r.removed ? <Pill label="Removed" tone="red" /> : null}
                  {r.media?.length ? <Pill label={`${r.media.length} media`} /> : null}
                  <Text style={[type.caption, { color: c.sub }]}>
                    {r.comments} comments · {r.score} score
                  </Text>
                </View>
              </View>
            ),
          },
          reports,
          created,
          actCol,
        ];
      case 'comment':
        return [
          author,
          { key: 't', label: 'Comment', flex: 3, render: (r) => <Cell sub={`on "${r.post_title ?? 'a post'}"`}>{r.removed ? '[removed] ' : ''}{r.body}</Cell> },
          reports,
          created,
          actCol,
        ];
      case 'pool':
        return [author, { key: 't', label: 'Message', flex: 3, render: (r) => <Cell>{r.removed ? '[removed] ' : ''}{r.body || `[${r.type}]`}</Cell> }, reports, created, actCol];
      case 'story':
        return [
          author,
          {
            key: 't',
            label: 'Story',
            flex: 3,
            render: (r) => (
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                {r.kind === 'image' && publicUrl(r.media_path) ? <Image source={{ uri: publicUrl(r.media_path)! }} style={{ width: 36, height: 48, borderRadius: 6 }} contentFit="cover" /> : null}
                <Cell sub={`${r.views} views · expires ${when(r.expires_at)}`}>{`${r.kind === 'video' ? 'Video' : 'Photo'}${r.caption ? `: ${r.caption}` : ''}`}</Cell>
              </View>
            ),
          },
          created,
          actCol,
        ];
      case 'thread':
        return [
          { key: 't', label: 'Thread', flex: 2.4, render: (r) => <Cell strong sub={r.description}>{`t/${r.slug} · ${r.name}`}</Cell> },
          { key: 'n', label: 'Members · posts', width: 120, render: (r) => <Cell>{`${r.members} · ${r.posts}`}</Cell> },
          { key: 'a', label: 'Created by', flex: 1.4, render: (r) => <MemberLink id={r.author_id} name={r.author_name} username={r.author_username} /> },
          reports,
          actCol,
        ];
      case 'pod':
        return [
          { key: 't', label: 'Pod', flex: 2.2, render: (r) => <Cell strong sub={`${r.topic_name ?? r.topic} · ${r.visibility}`}>{r.title ?? r.topic}</Cell> },
          { key: 'n', label: 'Learners', width: 80, render: (r) => <Cell>{`${r.members}/${r.max_learners}`}</Cell> },
          { key: 'm', label: 'Mentor', flex: 1.4, render: (r) => (r.mentor_id ? <MemberLink id={r.mentor_id} name={r.mentor_name} username={r.mentor_username} /> : <Pill label="Needs a mentor" tone="amber" />) },
          author,
          created,
          actCol,
        ];
      case 'opportunity':
        return [
          {
            key: 't',
            label: 'Listing',
            flex: 2.6,
            render: (r) => (
              <View style={{ gap: 3 }}>
                <Cell strong sub={`${r.org_name} · ${r.type.replace('_', ' ')} · ${r.work_mode}${r.city ? ` · ${r.city}` : ''}`}>
                  {r.title}
                </Cell>
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  <Pill label={r.status} tone={r.status === 'open' ? 'green' : r.status === 'review' ? 'amber' : r.status === 'removed' ? 'red' : 'grey'} />
                  {r.verified_org ? <Pill label="Verified org" tone="blue" /> : null}
                  {(r.risk_flags ?? []).map((f: string) => (
                    <Pill key={f} label={f.replace(/_/g, ' ')} tone="red" />
                  ))}
                </View>
              </View>
            ),
          },
          author,
          reports,
          created,
          actCol,
        ];
    }
  })();

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {dialog}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <SearchBox value={q} onChange={setQ} placeholder={kind === 'thread' || kind === 'pod' ? 'Search by name or topic' : 'Search text or @username'} />
        <Segments
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setOffset(0);
          }}
          options={FILTERS[kind]}
        />
      </View>
      <ErrorLine text={error} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <Table cols={cols} rows={data.rows} rowKey={(r) => r.id} onRow={setOpen} selected={open?.id} empty={`No ${noun}s here.`} />
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={`${noun[0].toUpperCase()}${noun.slice(1)} details`}>
        {open ? <Detail kind={kind} r={open} actions={actions(open)} /> : null}
      </Drawer>
    </ScrollView>
  );
}

/** Full view of one item: complete text, media, links and the same actions. */
function Detail({ kind, r, actions }: { kind: ContentKind; r: Row; actions: React.ReactNode }) {
  const media: PostMedia[] = kind === 'post' ? (r.media ?? []) : kind === 'story' ? [{ kind: r.kind, path: r.media_path }] : [];
  return (
    <>
      <Panel>
        {r.author_id ? <MemberLink id={r.author_id} name={r.author_name} username={r.author_username} /> : null}
        {r.title ? <Text style={[type.headline, { color: c.tx }]}>{r.title}</Text> : null}
        {r.name ? <Text style={[type.headline, { color: c.tx }]}>{r.name}</Text> : null}
        {r.org_name ? <Text style={[type.callout, { color: c.sub }]}>{r.org_name}{r.org_website ? ` · ${r.org_website}` : ''}</Text> : null}
        {r.body || r.description || r.caption ? (
          <Text style={[type.body, { color: c.tx }]} selectable>
            {r.body ?? r.description ?? r.caption}
          </Text>
        ) : null}
        {media.map((m) =>
          m.kind === 'image' && publicUrl(m.path) ? (
            <Image key={m.path} source={{ uri: publicUrl(m.path)! }} style={{ width: '100%', aspectRatio: 1.3, borderRadius: 12, backgroundColor: c.s2 }} contentFit="contain" />
          ) : publicUrl(m.path) ? (
            <Button key={m.path} title="Open video in a new tab" small variant="secondary" onPress={() => Linking.openURL(publicUrl(m.path)!)} style={{ alignSelf: 'flex-start' }} />
          ) : null,
        )}
        {r.apply_url ? (
          <Text style={[type.footnote, { color: c.ac }]} onPress={() => Linking.openURL(r.apply_url)}>
            Apply link: {r.apply_url}
          </Text>
        ) : null}
        <Text style={[type.caption, { color: c.sub }]} selectable>
          {when(r.created_at)} · id {r.id}
        </Text>
      </Panel>
      <Panel title="Actions">
        <Actions>{actions}</Actions>
      </Panel>
    </>
  );
}
