// One Learning Pod: mentor, sub-mentors, learners, its chat, classes, and (for staff) scheduling a class.
// Scheduling notifies the Pod, everyone with the topic in their stack or areas to strengthen, the host's followers,
// and posts in The Pool (schedule_class in 0006_learning.sql).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, MessageCircle } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PodMentorCard } from '../../components/PodMentorCard';
import { Avatar, Button, Chip, Empty, Icon, MonoLabel, Tag } from '../../components/ui';
import { isLive, joinCall, joinLearning, leaveLearning, loadLearning, managePrivatePod, podName, rsvpClass, scheduleClass, whenLabel } from '../../data/learning';
import { classRights, proposeClass, type ClassRights } from '../../data/growth';
import { supabase } from '../../lib/supabase';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

type Member = { user_id: string; role: 'learner' | 'submentor' | 'mentor' | 'owner' };

function nextAt(dayOffset: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}
function nextWeekday(weekday: number, hour: number) {
  const d = new Date();
  const add = (weekday - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + add);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export default function LearningPodPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, mode, actions, showToast } = useStore();
  const me = useMe();
  const [data, setData] = useState<Awaited<ReturnType<typeof loadLearning>> | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<Date | null>(null);
  const [custom, setCustom] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [now, setNow] = useState(() => Date.now());
  const [rights, setRights] = useState<ClassRights>(null);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    loadLearning(me.id).then((d) => {
      setData(d);
      setNow(Date.now());
      const conv = d.pods.find((p) => p.id === id)?.conversationId;
      if (conv) classRights(conv).then(setRights).catch(() => setRights(null));
    });
    supabase
      .from('learning_members')
      .select('user_id, role')
      .eq('pod_id', id)
      .then(({ data: m }) => setMembers((m ?? []) as Member[]));
  }, [mode, me.id, id]);
  useFocusEffect(load);

  const act = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      haptic('success');
      after?.();
      load();
    } catch (e) {
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  const pod = data?.pods.find((p) => p.id === id);
  if (mode !== 'cloud') return <Empty title="Sign in to use Learning Pods" />;
  if (!data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.sub} />
      </SafeAreaView>
    );
  if (!pod)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20 }}>
        <Empty title="Learning Pod not found" />
        <Button title="Back to Learn" onPress={() => router.replace('/learn')} />
      </SafeAreaView>
    );

  const isPrivate = pod.visibility === 'private';
  const staff = pod.myRole === 'mentor' || pod.myRole === 'submentor' || (isPrivate && pod.myRole === 'owner') || !!me.isAdmin;
  const classes = data.classes.filter((cl) => cl.podId === pod.id && cl.startsAt + cl.minutes * 60_000 > now);
  const learners = members.filter((m) => m.role === 'learner');
  const user = (uid: string) => state.users[uid];
  const parsedCustom = custom.trim() ? new Date(custom.trim().replace(' ', 'T')) : null;
  const startAt = when ?? (parsedCustom && !isNaN(parsedCustom.getTime()) ? parsedCustom : null);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: sig.violet, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, gap: 6 }}>
          <Pressable onPress={back} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', marginBottom: 6 }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={20} color="#FFFFFF" />
          </Pressable>
          <MonoLabel color="rgba(255,255,255,0.75)">{isPrivate ? `Private Pod · ${pod.topicName} · invite only` : 'Learning Pod · open to all'}</MonoLabel>
          <Text style={{ fontSize: 30, letterSpacing: -1, color: '#FFFFFF', ...weight(400) }}>{podName(pod)}</Text>
          <Text style={[type.callout, { color: sig.onVioletSub }]}>
            {pod.learners} learner{pod.learners === 1 ? '' : 's'} ·{' '}
            {isPrivate
              ? `run by @${(pod.ownerId && user(pod.ownerId)?.username) || 'its owner'}`
              : `${pod.submentors.length} sub-mentor${pod.submentors.length === 1 ? '' : 's'} · mentor ${pod.mentorId ? '@' + (user(pod.mentorId)?.username ?? 'assigned') : 'being assigned'}`}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {pod.myRole ? (
              <>
                <Pressable onPress={() => router.push(`/chat/${pod.conversationId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#FFFFFF' }}>
                  <Icon as={MessageCircle} size={16} color="#000000" />
                  <Text style={[type.callout, weight(500), { color: '#000000' }]}>Open Pod chat</Text>
                </Pressable>
                {pod.myRole ? (
                  <Pressable onPress={() => act('leave', () => leaveLearning(pod.id), () => actions.reloadCloud())} style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', justifyContent: 'center' }}>
                    <Text style={[type.callout, { color: '#FFFFFF' }]}>{pod.myRole === 'mentor' ? 'Step down and leave' : 'Leave'}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Pressable onPress={() => act('join', () => joinLearning({ podId: pod.id }), () => actions.reloadCloud())} style={{ height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
                <Text style={[type.callout, weight(500), { color: '#000000' }]}>{busy === 'join' ? 'Joining...' : 'Join this Pod'}</Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 10, marginTop: 20, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
          {isPrivate && pod.myRole === 'owner' ? <OwnerPanel podId={pod.id} code={pod.inviteCode} onChanged={load} /> : null}
          {!isPrivate ? (
            <PodMentorCard
              key={pod.id + (pod.mentorId ?? '')}
              podId={pod.id}
              topic={pod.topic}
              topicName={pod.topicName}
              meId={me.id}
              isMember={!!pod.myRole}
              mentorName={pod.mentorId ? (user(pod.mentorId)?.username ?? null) : null}
              onChanged={() => {
                load();
                actions.reloadCloud();
              }}
            />
          ) : null}
          <MonoLabel>Classes</MonoLabel>
          {classes.length ? (
            classes.map((cl) => {
              const live = isLive(cl, now);
              return (
                <View key={cl.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    {live ? <Tag label="Live now" tone="live" /> : <MonoLabel>{whenLabel(cl.startsAt)}</MonoLabel>}
                    <Text style={[type.bodyMedium, { color: c.tx }]}>{cl.title}</Text>
                    <Text style={[type.caption, { color: c.sub }]}>
                      @{user(cl.hostId)?.username ?? 'mentor'} · {cl.minutes} min · {cl.going} going
                    </Text>
                  </View>
                  {live ? (
                    <Button title="Join class" small onPress={() => act('j' + cl.id, () => joinCall('class_' + cl.id))} loading={busy === 'j' + cl.id} />
                  ) : (
                    <Button title={cl.attending ? 'Attending' : 'Attend'} small variant={cl.attending ? 'secondary' : 'primary'} onPress={() => act('r' + cl.id, () => rsvpClass(cl.id, !cl.attending))} />
                  )}
                </View>
              );
            })
          ) : (
            <Text style={[type.callout, { color: c.sub }]}>No class scheduled yet.</Text>
          )}

          {staff || rights ? (
            <View style={{ marginTop: 8, padding: 16, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, gap: 10 }}>
              <MonoLabel>{staff || rights === 'direct' ? 'Schedule a class' : 'Propose a class'}</MonoLabel>
              <Text style={[type.caption, { color: c.sub }]}>{!staff && rights === 'propose' ? 'Active members can propose a class. The Pod votes in a 24-hour poll: it goes ahead with 3+ yes votes and more yes than no. Pick a time at least 25 hours away.' : isPrivate ? 'Only this Pod is notified. Private classes are not announced to the community.' : `The whole community hears about it: this Pod, everyone with ${pod.topicName} in their stack, your followers, and The Pool.`}</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Hooks, slowly"
                placeholderTextColor={c.sub}
                maxLength={120}
                accessibilityLabel="Class title"
                style={[type.body, { height: 46, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {[
                  ['Today 8 PM', nextAt(0, 20)],
                  ['Tomorrow 7 PM', nextAt(1, 19)],
                  ['Saturday 11 AM', nextWeekday(6, 11)],
                  ['Sunday 6 PM', nextWeekday(0, 18)],
                ].map(([label, d]) => (
                  <Chip
                    key={String(label)}
                    label={String(label)}
                    selected={!!when && when.getTime() === (d as Date).getTime()}
                    onPress={() => {
                      setWhen(d as Date);
                      setCustom('');
                    }}
                  />
                ))}
              </View>
              <TextInput
                value={custom}
                onChangeText={(v) => {
                  setCustom(v);
                  setWhen(null);
                }}
                placeholder="Or exact time: 2026-12-05 19:30"
                placeholderTextColor={c.sub}
                accessibilityLabel="Exact date and time"
                style={[type.body, { height: 46, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[30, 60, 90].map((m) => (
                  <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />
                ))}
              </View>
              <Button
                title={startAt ? `${!staff && rights === 'propose' ? 'Propose for' : 'Schedule for'} ${whenLabel(startAt.getTime())}` : 'Pick a time'}
                disabled={!startAt || title.trim().length < 4}
                loading={busy === 'schedule'}
                onPress={() =>
                  act(
                    'schedule',
                    () => (!staff && rights === 'propose' ? proposeClass(pod.conversationId, title.trim(), startAt!, minutes) : scheduleClass(pod.id, title.trim(), startAt!, minutes)),
                    () => {
                      const proposed = !staff && rights === 'propose';
                      setTitle('');
                      setWhen(null);
                      setCustom('');
                      showToast(proposed ? 'Proposal posted in the Pod chat. Members vote for 24 hours.' : 'Class scheduled. The community has been told.');
                    },
                  )
                }
              />
            </View>
          ) : null}

          <MonoLabel style={{ marginTop: 14 }}>People</MonoLabel>
          {members
            .filter((m) => m.role !== 'learner')
            .concat(learners)
            .map((m) => {
              const u = user(m.user_id);
              return (
                <Pressable key={m.user_id} onPress={() => router.push(`/profile/${m.user_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  <Avatar name={u?.name ?? '?'} userId={m.user_id} size={34} />
                  <Text style={[type.body, { color: c.tx, flex: 1 }]}>{u?.username ?? 'member'}</Text>
                  <MonoLabel>{m.role === 'submentor' ? 'Sub-mentor' : m.role}</MonoLabel>
                </Pressable>
              );
            })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Private Pod owner: share the invite code, rotate it, close the Pod. Remove people from the member list. */
function OwnerPanel({ podId, code, onChanged }: { podId: string; code: string | null; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
      haptic('success');
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ padding: 16, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, gap: 10, marginBottom: 10 }}>
      <MonoLabel>You run this Pod</MonoLabel>
      <Text style={[type.caption, { color: c.sub }]}>Share this code with people you want in. Anyone with it can join until you make a new one.</Text>
      <Text selectable style={{ fontSize: 28, letterSpacing: 4, color: c.tx, ...weight(500) }}>{code ?? '········'}</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title="Share code" small onPress={() => code && Share.share({ message: `Join my study Pod on Shipyard with the invite code ${code} (Learn → Private Pods → Join with a code).` })} />
        <Button title="New code" small variant="secondary" loading={busy === 'code'} onPress={() => run('code', () => managePrivatePod(podId, 'new_code'))} />
        <Button title="Close Pod" small variant="secondary" loading={busy === 'close'} onPress={() => run('close', async () => {
          await managePrivatePod(podId, 'close');
          router.replace('/learn');
        })} />
      </View>
      {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
    </View>
  );
}