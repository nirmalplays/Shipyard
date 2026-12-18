// Mentors: review mentor applications topic by topic (approve some, ask for more info, or reject), see every mentor
// with their topics and record (revoke a topic or the whole role), and every 1:1 booking.
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import {
  AdminApplication,
  AdminBooking,
  AdminMentor,
  adminBookings,
  adminMentorApplications,
  adminMentors,
  adminReviewMentorApplication,
  adminRevokeMentor,
  cancelBooking,
  fmtWhen,
  STATUS_LABEL,
} from '../../data/booking';
import { useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';
import { Button } from '../ui';
import { Cell, ErrorLine, Field, Loading, MemberLink, Panel, Pill, Segments, Table, useConfirm, when } from './kit';

type View3 = 'applications' | 'mentors' | 'bookings';
type AppFilter = 'open' | 'approved' | 'rejected';

export function MentorsPage() {
  const [view, setView] = useState<View3>('applications');
  return (
    <View style={{ gap: 14 }}>
      <Segments<View3>
        value={view}
        onChange={setView}
        options={[
          { key: 'applications', label: 'Applications' },
          { key: 'mentors', label: 'Mentors' },
          { key: 'bookings', label: '1:1 bookings' },
        ]}
      />
      {view === 'applications' ? <Applications /> : view === 'mentors' ? <MentorList /> : <Bookings />}
    </View>
  );
}

function Applications() {
  const { showToast } = useStore();
  const [filter, setFilter] = useState<AppFilter>('open');
  const [rows, setRows] = useState<AdminApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminMentorApplications(filter)
        .then((r) => {
          setRows(r);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [filter],
  );
  useEffect(() => {
    let live = true;
    adminMentorApplications(filter)
      .then((r) => live && setRows(r))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [filter]);

  const decide = async (a: AdminApplication, decision: 'approve' | 'more_info' | 'reject') => {
    if (decision === 'approve' && !topics.length) return showToast('Tick at least one topic to approve.');
    if (decision !== 'approve' && !note.trim()) return showToast('Add a note so they know why.');
    setBusy(decision);
    try {
      await adminReviewMentorApplication(a.id, decision, decision === 'approve' ? topics : null, note.trim());
      showToast(decision === 'approve' ? `${a.name} is now a mentor.` : decision === 'more_info' ? 'Asked for more info.' : 'Rejected.');
      setOpen(null);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleOpen = (a: AdminApplication) => {
    if (open === a.id) return setOpen(null);
    setOpen(a.id);
    setTopics(a.topics);
    setNote('');
  };

  return (
    <View style={{ gap: 12 }}>
      <Segments<AppFilter>
        value={filter}
        onChange={(f) => {
          setRows(null);
          setFilter(f);
        }}
        options={[
          { key: 'open', label: 'To review' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
        ]}
      />
      <ErrorLine text={error} />
      {!rows ? <Loading /> : null}
      {rows && !rows.length ? <Text style={[type.callout, { color: c.sub }]}>{filter === 'open' ? 'No applications waiting.' : 'Nothing here yet.'}</Text> : null}
      {rows?.map((a) => (
        <Panel key={a.id}>
          <Pressable onPress={() => toggleOpen(a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="button">
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <MemberLink id={a.user_id} name={a.name} username={a.username} />
              <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                {a.topic_names.join(', ')} · {a.hours_per_week} h/week · {a.rep} Rep · joined {when(a.joined)} · sent {when(a.updated_at ?? a.created_at)}
              </Text>
            </View>
            <Pill label={a.status === 'more_info' ? 'More info asked' : a.status} tone={a.status === 'approved' ? 'green' : a.status === 'rejected' ? 'red' : a.status === 'more_info' ? 'amber' : 'blue'} />
          </Pressable>
          {open === a.id ? (
            <View style={{ gap: 10, marginTop: 4 }}>
              <Text style={[type.footnote, weight(600), { color: c.tx }]}>Experience</Text>
              <Text style={[type.footnote, { color: c.tx }]}>{a.experience}</Text>
              <Text style={[type.footnote, weight(600), { color: c.tx }]}>Why they&apos;d be good</Text>
              <Text style={[type.footnote, { color: c.tx }]}>{a.why}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {Object.entries(a.links ?? {}).map(([k, v]) =>
                  v ? (
                    <Pressable key={k} onPress={() => Linking.openURL(v)} accessibilityRole="link">
                      <Text style={[type.footnote, weight(600), { color: c.ac }]}>{k}: {v.replace(/^https?:\/\//, '')}</Text>
                    </Pressable>
                  ) : null,
                )}
              </View>
              <Text style={[type.caption, { color: c.sub }]}>
                Skill Checks: {a.certs.length ? a.certs.map((x) => `${x.name} ${Math.round(x.pct)}%`).join(', ') : 'none'} · {a.posts} posts · {a.previous} earlier applications
              </Text>
              {filter === 'open' ? (
                <>
                  <Text style={[type.footnote, weight(600), { color: c.tx }]}>Approve for</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {a.topics.map((t, i) => {
                      const on = topics.includes(t);
                      return (
                        <Pressable
                          key={t}
                          onPress={() => setTopics(on ? topics.filter((x) => x !== t) : [...topics, t])}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          style={{ paddingHorizontal: 10, height: 30, borderRadius: 8, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}
                        >
                          <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>
                            {on ? '✓ ' : ''}
                            {a.topic_names[i] ?? t}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Field value={note} onChangeText={setNote} placeholder="Note to the applicant (required for more info / reject, optional when approving)" multiline />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Button title={`Approve ${topics.length ? `(${topics.length})` : ''}`} small loading={busy === 'approve'} onPress={() => decide(a, 'approve')} />
                    <Button title="Ask for more info" small variant="secondary" loading={busy === 'more_info'} onPress={() => decide(a, 'more_info')} />
                    <Button title="Reject" small variant="danger" loading={busy === 'reject'} onPress={() => decide(a, 'reject')} />
                  </View>
                </>
              ) : a.admin_note ? (
                <Text style={[type.caption, { color: c.sub }]}>Note: “{a.admin_note}”</Text>
              ) : null}
            </View>
          ) : null}
        </Panel>
      ))}
    </View>
  );
}

function MentorList() {
  const { showToast } = useStore();
  const [rows, setRows] = useState<AdminMentor[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const load = useCallback(
    () =>
      adminMentors()
        .then(setRows)
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [],
  );
  useEffect(() => {
    let live = true;
    adminMentors()
      .then((r) => live && setRows(r))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);

  const revoke = (m: AdminMentor, topic: string | null, label: string) =>
    ask({
      title: topic ? `Remove ${label} from ${m.name}?` : `Remove ${m.name} as a mentor?`,
      body: topic
        ? 'They can no longer be booked for this topic. Certified Skill Check topics come back if they score 70%+ again.'
        : 'All approved topics are removed and future bookings are cancelled. They are told why.',
      confirm: 'Remove',
      danger: true,
      needsReason: true,
      reasonPlaceholder: 'Reason (sent to them)',
      run: async (reason) => {
        await adminRevokeMentor(m.id, topic, reason);
        showToast('Done.');
        load();
      },
    });

  return (
    <View style={{ gap: 10 }}>
      <ErrorLine text={error} />
      {!rows ? (
        <Loading />
      ) : (
        <Table<AdminMentor>
          rows={rows}
          rowKey={(m) => m.id}
          empty="No mentors yet."
          cols={[
            { key: 'who', label: 'Mentor', flex: 2, render: (m) => <MemberLink id={m.id} name={m.name} username={m.username} /> },
            {
              key: 'topics',
              label: 'Topics',
              flex: 3,
              render: (m) => (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                  {m.topics.map((t) => (
                    <Pressable key={t.topic} onPress={() => (t.source === 'approved' ? revoke(m, t.topic, t.name) : undefined)} accessibilityRole={t.source === 'approved' ? 'button' : undefined}>
                      <Pill label={`${t.name}${t.source === 'certified' ? ' ✓' : ' ×'}`} tone={t.source === 'certified' ? 'green' : 'violet'} />
                    </Pressable>
                  ))}
                </View>
              ),
            },
            { key: 'state', label: 'Status', flex: 1, render: (m) => <Pill label={m.paused ? 'Paused' : m.set_up ? 'Open' : 'No hours'} tone={m.paused ? 'amber' : m.set_up ? 'green' : 'grey'} /> },
            { key: 'n', label: 'Upcoming / done / no-shows', flex: 2, render: (m) => <Cell>{`${m.upcoming} / ${m.completed} / ${m.no_shows}`}</Cell> },
            { key: 'act', label: '', width: 90, render: (m) => <Button title="Remove" small variant="secondary" onPress={() => revoke(m, null, '')} /> },
          ]}
        />
      )}
      <Text style={[type.caption, { color: c.sub }]}>✓ = certified by Skill Check (70%+). Tap a violet topic to remove that approval.</Text>
      {dialog}
    </View>
  );
}

function Bookings() {
  const { showToast } = useStore();
  const [rows, setRows] = useState<AdminBooking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const load = useCallback(
    () =>
      adminBookings()
        .then(setRows)
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [],
  );
  useEffect(() => {
    let live = true;
    adminBookings()
      .then((r) => live && setRows(r))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);
  return (
    <View style={{ gap: 10 }}>
      <ErrorLine text={error} />
      {!rows ? (
        <Loading />
      ) : (
        <Table<AdminBooking>
          rows={rows}
          rowKey={(b) => b.id}
          empty="No bookings yet."
          cols={[
            { key: 'when', label: 'When', flex: 2, render: (b) => <Cell sub={`${b.minutes} min · ${b.kind === 'slot' ? 'instant' : 'request'}`}>{b.starts_at ? fmtWhen(b.starts_at) : 'Not set'}</Cell> },
            { key: 'mentor', label: 'Mentor', flex: 2, render: (b) => <Cell>{b.mentor}</Cell> },
            { key: 'learner', label: 'Student', flex: 2, render: (b) => <Cell>{b.learner}</Cell> },
            { key: 'topic', label: 'Topic', flex: 2, render: (b) => <Cell>{b.topic_name ?? '—'}</Cell> },
            {
              key: 'status',
              label: 'Status',
              flex: 2,
              render: (b) => (
                <Pill
                  label={STATUS_LABEL[b.status] + (b.no_show_by ? ` (${b.no_show_by})` : '')}
                  tone={b.status === 'confirmed' ? 'blue' : b.status === 'completed' ? 'green' : b.status === 'pending' ? 'amber' : 'red'}
                />
              ),
            },
            {
              key: 'act',
              label: '',
              width: 90,
              render: (b) =>
                b.status === 'confirmed' || b.status === 'pending' ? (
                  <Button
                    title="Cancel"
                    small
                    variant="secondary"
                    onPress={() =>
                      ask({
                        title: 'Cancel this 1:1?',
                        body: 'Both people are told, with your reason.',
                        confirm: 'Cancel 1:1',
                        danger: true,
                        needsReason: true,
                        reasonPlaceholder: 'Reason',
                        run: async (reason) => {
                          await cancelBooking(b.id, reason);
                          showToast('Cancelled.');
                          load();
                        },
                      })
                    }
                  />
                ) : null,
            },
          ]}
        />
      )}
      {dialog}
    </View>
  );
}
