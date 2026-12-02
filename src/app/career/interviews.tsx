// Peer mock interviews: post a request (role, topic, level, preferred times) or volunteer as an interviewer.
// Accepting opens a private 1:1 chat and the call runs in that chat's room (joinCall('conv_' + id)).
// After the session both sides leave rubric feedback; a 4+ rating gives the interviewer capped Rep (server-side).
import { router, useFocusEffect } from 'expo-router';
import { MessageCircle, Plus, Video } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ActFn, CareerPage, Choice, dateTimeLabel, EmptyNote, ErrorLine, Field, Hero, HeroButton, Panel, Rating, SectionLabel, Toggle, useAct } from '../../components/CareerCards';
import { Button, MonoLabel, timeAgo } from '../../components/ui';
import {
  acceptMockRequest,
  cancelMockRequest,
  createMockRequest,
  errMsg,
  leaveMockFeedback,
  loadMocks,
  loadPeople,
  MockFeedback,
  MockLevel,
  MockRequest,
  parseLocalDateTime,
  Person,
  scheduleMock,
  setMockVolunteer,
} from '../../data/career';
import { joinCall } from '../../data/learning';
import { useMe, useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';

type Data = Awaited<ReturnType<typeof loadMocks>>;
const LEVELS: { value: MockLevel; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];
const levelName = (l: MockLevel) => LEVELS.find((x) => x.value === l)?.label ?? l;

export default function MockInterviews() {
  const { mode } = useStore();
  const me = useMe();
  const [data, setData] = useState<Data | null>(null);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [form, setForm] = useState<{ role: string; topic: string; level: MockLevel; times: string; note: string; target: string } | null>(null);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    loadMocks()
      .then(async (d) => {
        setData(d);
        setNow(Date.now());
        setPeople(await loadPeople([...d.requests.flatMap((r) => [r.userId, r.interviewerId, r.targetId]), ...d.volunteers.map((v) => v.userId)]));
        setErr(null);
      })
      .catch((e) => setErr(errMsg(e)));
  }, [mode]);
  useFocusEffect(load);
  const { busy, act } = useAct(load);

  const mine = (data?.requests ?? []).filter((r) => r.userId === me.id || r.interviewerId === me.id);
  const live = mine.filter((r) => r.status === 'open' || r.status === 'matched');
  const done = mine.filter((r) => r.status === 'done').slice(0, 10);
  const board = (data?.requests ?? []).filter((r) => r.status === 'open' && r.userId !== me.id);
  const forMe = board.filter((r) => r.targetId === me.id);
  const openBoard = board.filter((r) => !r.targetId);
  const myVol = data?.volunteers.find((v) => v.userId === me.id);
  const volunteers = (data?.volunteers ?? []).filter((v) => v.active && v.userId !== me.id);
  const name = (id: string | null) => (id && people[id] ? `@${people[id].username}` : 'a member');
  const newForm = (target = '') => setForm({ role: '', topic: '', level: 'beginner', times: '', note: '', target });

  const side = (
    <>
      <VolunteerPanel vol={myVol} busy={busy} act={act} />
      <Panel>
        <SectionLabel>Interviewers</SectionLabel>
        {volunteers.length ? (
          volunteers.slice(0, 12).map((v) => (
            <View key={v.userId} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                  {name(v.userId)}
                </Text>
                <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
                  {v.topics.join(', ')}
                  {v.levels.length ? ` · ${v.levels.map(levelName).join(', ')}` : ''}
                  {v.note ? ` · ${v.note}` : ''}
                </Text>
              </View>
              <Button title="Ask" small variant="secondary" onPress={() => newForm(people[v.userId]?.username ?? '')} />
            </View>
          ))
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>No volunteers yet. Be the first: interviewing others is the fastest way to get better at interviews yourself.</Text>
        )}
      </Panel>
    </>
  );

  return (
    <CareerPage title="Practice before it" accent="counts." side={side}>
      <ErrorLine text={err} />
      <Hero label="Mock interviews">
        <Text style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.5, color: '#FFFFFF', ...weight(400) }}>Free 1:1 practice with members who&apos;ve been there. A private chat, a video call, and honest rubric feedback.</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <HeroButton title="Request a mock interview" onPress={() => newForm()} />
        </View>
      </Hero>

      {form ? (
        <Panel>
          <SectionLabel>New request</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="Role" value={form.role} onChangeText={(v) => setForm({ ...form, role: v })} placeholder="Frontend developer" maxLength={80} />
            <Field grow label="Topic" value={form.topic} onChangeText={(v) => setForm({ ...form, topic: v })} placeholder="React, DSA, system design, HR" maxLength={60} />
          </View>
          <Choice label="Level" options={LEVELS} value={form.level} onChange={(v) => setForm({ ...form, level: v })} />
          <Field label="Preferred times" value={form.times} onChangeText={(v) => setForm({ ...form, times: v })} placeholder="Weekdays after 7 PM IST, Sunday morning" maxLength={200} />
          <Field label="Anything they should know" value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} multiline maxLength={500} placeholder="Interview at a product startup next week. Want to practise explaining my projects." />
          <Field label="Ask someone specific (optional)" value={form.target} onChangeText={(v) => setForm({ ...form, target: v })} placeholder="@username, or leave empty to post on the board" autoCapitalize="none" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title="Post request"
              small
              disabled={!form.role.trim()}
              loading={busy === 'create'}
              onPress={() => act('create', () => createMockRequest(form), form.target.trim() ? 'Request sent.' : 'Posted. You’ll be notified when someone accepts.').then((ok) => ok && setForm(null))}
            />
            <Button title="Cancel" small variant="secondary" onPress={() => setForm(null)} />
          </View>
        </Panel>
      ) : null}

      {!data && !err ? <ActivityIndicator color={c.sub} /> : null}
      {data ? (
        <>
          <SectionLabel n="01">Your sessions</SectionLabel>
          {live.length ? (
            live.map((r) => <SessionCard key={r.id} r={r} uid={me.id} name={name} now={now} feedback={data.feedback} busy={busy} act={act} />)
          ) : (
            <EmptyNote title="No sessions yet" body="Post a request and an interviewer picks it up, or take a request from the board below.">
              <Button title="Request a mock interview" small icon={Plus} onPress={() => newForm()} />
            </EmptyNote>
          )}

          {forMe.length ? (
            <>
              <SectionLabel n="02">Asked you directly</SectionLabel>
              {forMe.map((r) => (
                <BoardCard key={r.id} r={r} name={name} busy={busy} act={act} direct />
              ))}
            </>
          ) : null}

          <SectionLabel n={forMe.length ? '03' : '02'}>Requests from members</SectionLabel>
          {openBoard.length ? (
            openBoard.map((r) => <BoardCard key={r.id} r={r} name={name} busy={busy} act={act} />)
          ) : (
            <Text style={[type.callout, { color: c.sub }]}>No open requests right now. When someone posts one, it shows up here.</Text>
          )}

          {done.length ? (
            <>
              <SectionLabel>Past sessions</SectionLabel>
              {done.map((r) => (
                <SessionCard key={r.id} r={r} uid={me.id} name={name} now={now} feedback={data.feedback} busy={busy} act={act} />
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </CareerPage>
  );
}

function BoardCard({ r, name, busy, act, direct }: { r: MockRequest; name: (id: string | null) => string; busy: string | null; act: ActFn; direct?: boolean }) {
  const [when, setWhen] = useState('');
  const parsed = when.trim() ? parseLocalDateTime(when) : null;
  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>
          {r.role}
          {r.topic ? ` · ${r.topic}` : ''}
        </Text>
        <MonoLabel>{levelName(r.level)}</MonoLabel>
      </View>
      <Text style={[type.footnote, { color: c.sub }]}>
        {name(r.userId)} · posted {timeAgo(r.createdAt)} ago{r.preferredTimes ? ` · prefers ${r.preferredTimes}` : ''}
      </Text>
      {r.note ? <Text style={[type.callout, { color: c.tx }]}>{r.note}</Text> : null}
      <Field label="Time (optional)" value={when} onChangeText={setWhen} placeholder="2026-12-05 19:30 (your local time), or agree in chat" />
      {when.trim() && !parsed ? <Text style={[type.caption, { color: c.danger }]}>Use YYYY-MM-DD HH:MM</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Accept and open chat" small disabled={!!when.trim() && !parsed} loading={busy === 'acc' + r.id} onPress={() => act('acc' + r.id, () => acceptMockRequest(r.id, parsed), 'Matched. A private chat is open for you both.')} />
        {direct ? <Button title="Not now" small variant="secondary" loading={busy === 'dec' + r.id} onPress={() => act('dec' + r.id, () => cancelMockRequest(r.id), 'Opened it to other interviewers.')} /> : null}
      </View>
    </Panel>
  );
}

function SessionCard({ r, uid, name, now, feedback, busy, act }: { r: MockRequest; uid: string; name: (id: string | null) => string; now: number; feedback: MockFeedback[]; busy: string | null; act: ActFn }) {
  const iAmCandidate = r.userId === uid;
  const other = iAmCandidate ? r.interviewerId : r.userId;
  const mineFb = feedback.find((f) => f.requestId === r.id && f.fromId === uid);
  const theirFb = feedback.find((f) => f.requestId === r.id && f.toId === uid);
  const started = r.status !== 'open' && (r.scheduledAt ?? r.matchedAt ?? Infinity) <= now;
  const [when, setWhen] = useState('');
  const parsed = when.trim() ? parseLocalDateTime(when) : null;
  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>
          {r.role}
          {r.topic ? ` · ${r.topic}` : ''}
        </Text>
        <MonoLabel>{r.status === 'open' ? 'Waiting' : r.status === 'matched' ? 'Matched' : 'Done'}</MonoLabel>
      </View>
      <Text style={[type.footnote, { color: c.sub }]}>
        {r.status === 'open'
          ? r.targetId
            ? `Sent to ${name(r.targetId)}`
            : 'On the board. You’ll be notified when an interviewer accepts.'
          : iAmCandidate
            ? `Interviewer: ${name(other)}`
            : `You interview ${name(other)}`}
        {r.scheduledAt ? ` · ${dateTimeLabel(r.scheduledAt)}` : r.status === 'matched' ? ' · time not set yet' : ''}
      </Text>
      {r.status === 'matched' ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {r.conversationId ? <Button title="Chat" small variant="secondary" icon={MessageCircle} onPress={() => router.push(`/chat/${r.conversationId}`)} /> : null}
          {r.conversationId ? <Button title="Start call" small icon={Video} loading={busy === 'call' + r.id} onPress={() => act('call' + r.id, () => joinCall('conv_' + r.conversationId))} /> : null}
          <Button title={iAmCandidate ? 'Cancel' : 'Step back'} small variant="ghost" loading={busy === 'cx' + r.id} onPress={() => act('cx' + r.id, () => cancelMockRequest(r.id), iAmCandidate ? 'Cancelled.' : 'Request is back on the board.')} />
        </View>
      ) : null}
      {r.status === 'matched' ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Field grow label={r.scheduledAt ? 'Change time' : 'Set the time'} value={when} onChangeText={setWhen} placeholder="2026-12-05 19:30" />
          <Button title="Save time" small variant="secondary" disabled={!parsed} loading={busy === 'when' + r.id} onPress={() => act('when' + r.id, () => scheduleMock(r.id, parsed!), 'Time set. You were both notified.').then((ok) => ok && setWhen(''))} />
        </View>
      ) : null}
      {r.status === 'open' ? <Button title="Cancel request" small variant="ghost" style={{ alignSelf: 'flex-start' }} loading={busy === 'cx' + r.id} onPress={() => act('cx' + r.id, () => cancelMockRequest(r.id), 'Cancelled.')} /> : null}
      {theirFb ? <FeedbackView fb={theirFb} title={`Feedback from ${name(theirFb.fromId)}`} /> : null}
      {started && !mineFb ? <FeedbackForm r={r} iAmCandidate={iAmCandidate} busy={busy} act={act} /> : null}
      {mineFb ? <Text style={[type.caption, { color: c.sub }]}>You left feedback {timeAgo(mineFb.createdAt)} ago.</Text> : null}
    </Panel>
  );
}

function FeedbackView({ fb, title }: { fb: MockFeedback; title: string }) {
  return (
    <View style={{ gap: 4, borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 10 }}>
      <MonoLabel>{title}</MonoLabel>
      <Text style={[type.callout, { color: c.tx }]}>
        Communication {fb.communication}/5 · Problem solving {fb.problemSolving}/5 · Technical {fb.technical}/5 · Overall {fb.overall}/5
      </Text>
      {fb.notes ? <Text style={[type.callout, { color: c.tx }]}>{fb.notes}</Text> : null}
    </View>
  );
}

function FeedbackForm({ r, iAmCandidate, busy, act }: { r: MockRequest; iAmCandidate: boolean; busy: string | null; act: ActFn }) {
  const [s, setS] = useState({ communication: 0, problemSolving: 0, technical: 0, overall: 0, notes: '' });
  const ready = s.communication && s.problemSolving && s.technical && s.overall;
  return (
    <View style={{ gap: 8, borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 10 }}>
      <MonoLabel>{iAmCandidate ? 'Rate your interviewer' : 'Feedback for the candidate'}</MonoLabel>
      <Rating label={iAmCandidate ? 'Clear questions' : 'Communication'} value={s.communication} onChange={(v) => setS({ ...s, communication: v })} />
      <Rating label={iAmCandidate ? 'Useful hints' : 'Problem solving'} value={s.problemSolving} onChange={(v) => setS({ ...s, problemSolving: v })} />
      <Rating label={iAmCandidate ? 'Technical depth' : 'Technical'} value={s.technical} onChange={(v) => setS({ ...s, technical: v })} />
      <Rating label="Overall" value={s.overall} onChange={(v) => setS({ ...s, overall: v })} />
      <Field
        label="Notes"
        value={s.notes}
        onChangeText={(v) => setS({ ...s, notes: v })}
        multiline
        maxLength={2000}
        placeholder={iAmCandidate ? 'What helped most? What could they do better?' : 'What went well, what to practise next, resources.'}
      />
      <Button title="Send feedback" small disabled={!ready} loading={busy === 'fb' + r.id} onPress={() => act('fb' + r.id, () => leaveMockFeedback(r.id, s), 'Feedback sent. Thank you.')} />
    </View>
  );
}

function VolunteerPanel({ vol, busy, act }: { vol?: { active: boolean; topics: string[]; levels: MockLevel[]; note: string }; busy: string | null; act: ActFn }) {
  const [topics, setTopics] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [levels, setLevels] = useState<MockLevel[] | null>(null);
  const t = topics ?? vol?.topics.join(', ') ?? '';
  const n = note ?? vol?.note ?? '';
  const l = levels ?? vol?.levels ?? [];
  const save = (active: boolean) =>
    act(
      'vol',
      () =>
        setMockVolunteer(
          active,
          t.split(',').map((x) => x.trim()).filter(Boolean),
          l,
          n,
        ),
      active ? 'You’re listed as an interviewer.' : 'You’re no longer listed.',
    );
  return (
    <Panel>
      <SectionLabel>Volunteer to interview</SectionLabel>
      <Toggle label="I can interview others" body="Rated 4+ by the candidate: +30 Rep (up to 2 sessions a day)." value={!!vol?.active} disabled={busy === 'vol' || (!vol?.active && !t.trim())} onChange={save} />
      <Field label="Topics" value={t} onChangeText={setTopics} placeholder="React, DSA, HR round" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {LEVELS.map((x) => {
          const on = l.includes(x.value);
          return <Button key={x.value} title={x.label} small variant={on ? 'primary' : 'secondary'} onPress={() => setLevels(on ? l.filter((y) => y !== x.value) : [...l, x.value])} />;
        })}
      </View>
      <Field label="Note" value={n} onChangeText={setNote} placeholder="Weekends, 45 minutes" maxLength={300} />
      {vol?.active ? <Button title="Update" small variant="secondary" loading={busy === 'vol'} onPress={() => save(true)} /> : null}
    </Panel>
  );
}
