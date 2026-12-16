// Learn (docs/design/screens/Learn.dc.html + SPEC "Skill Check", "Learning Pods", "Live classes", "Mentor program").
// All real data from Supabase: your level, areas to strengthen, community classes, every Learning Pod, mentor ladder.
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RightRail } from '../../components/RightRail';
import { StudyBuddyCard } from '../../components/StudyBuddyCard';
import { AccentTitle, Button, MonoLabel, Tag, Tile, useWide } from '../../components/ui';
import { ClassItem, createPrivatePod, isLive, joinCall, joinLearning, joinPrivatePod, LearningPod, loadLearning, podName, rsvpClass, Topic, whenLabel } from '../../data/learning';
import { myMentorOffers, type MentorOffer } from '../../data/growth';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

type Data = Awaited<ReturnType<typeof loadLearning>>;

export default function Learn() {
  const { state, mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [offers, setOffers] = useState<MentorOffer[]>([]);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    loadLearning(me.id)
      .then((d) => {
        setData(d);
        setErr(null);
        setNow(Date.now());
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
    myMentorOffers().then(setOffers).catch(() => setOffers([]));
  }, [mode, me.id]);
  useFocusEffect(load);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      haptic('success');
      load();
    } catch (e) {
      haptic('error');
      const msg = e instanceof Error ? e.message : String(e);
      setErr(msg);
      showToast(msg);
    } finally {
      setBusy(null);
    }
  };

  const pad = wide ? 32 : 16;
  if (mode !== 'cloud') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: pad, gap: 14 }} edges={['top']}>
        <AccentTitle text={"Learn what\nyou're"} accent="missing." />
        <Text style={[type.body, { color: c.sub }]}>Skill Check, Learning Pods, mentors and live classes run on real accounts. Sign up with email or Google to use them.</Text>
      </SafeAreaView>
    );
  }

  const name = (id: string) => data?.topicName(id) ?? id;
  const weak = me.weakTopics ?? [];
  const strong = me.strengths ?? [];
  const canRetake = !me.lastSkillCheck || me.lastSkillCheck < now - 14 * 86_400_000;
  const myPods = data?.pods.filter((p) => p.myRole) ?? [];
  const upcoming = (data?.classes ?? []).filter((cl) => cl.startsAt + cl.minutes * 60_000 > now).slice(0, 8);

  const body = (
    <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingTop: 22, paddingBottom: 60 }}>
      <View style={{ paddingHorizontal: pad, gap: 18 }}>
        <AccentTitle text={"Learn what\nyou're"} accent="missing." />
        <StudyBuddyCard meId={me.id} meName={me.name} />

        {/* 01 — level */}
        <MonoLabel>01 — Your level</MonoLabel>
        <View style={{ borderRadius: 22, padding: 18, backgroundColor: sig.violet, gap: 8 }}>
          {me.skillLevel ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text style={{ fontSize: 26, letterSpacing: -0.8, color: '#FFFFFF', ...weight(400) }}>
                  {me.skillLevel} · {me.skillStack}
                </Text>
                <MonoLabel color="rgba(255,255,255,0.75)">{me.mentorStatus === 'mentor' ? 'Mentor' : me.mentorStatus === 'submentor' ? 'Sub-mentor' : 'Learner'}</MonoLabel>
              </View>
              <Text style={[type.callout, { color: sig.onVioletSub }]}>
                {strong.length ? `Strong in ${strong.map(name).join(', ')}. ` : ''}
                {canRetake ? 'Retake to move up.' : `Retake on ${new Date((me.lastSkillCheck ?? 0) + 14 * 86_400_000).toLocaleDateString([], { day: 'numeric', month: 'short' })}.`}
              </Text>
              {canRetake ? (
                <Pressable onPress={() => router.push('/skill-check')} style={{ alignSelf: 'flex-start', height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
                  <Text style={[type.footnote, weight(500), { color: '#000000' }]}>Retake Skill Check</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <>
              <Text style={{ fontSize: 22, letterSpacing: -0.6, color: '#FFFFFF', ...weight(400) }}>Take the Skill Check</Text>
              <Text style={[type.callout, { color: sig.onVioletSub }]}>One topic, 10 questions + 2 coding, about 20 minutes. Score 70%+ to get Verified, a real fit score on jobs, and a shot at your Pod&apos;s mentor seat. Your % stays private unless you show it.</Text>
              <Pressable onPress={() => router.push('/skill-check')} style={{ alignSelf: 'flex-start', height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#FFFFFF', justifyContent: 'center', marginTop: 4 }}>
                <Text style={[type.callout, weight(500), { color: '#000000' }]}>Start</Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Career Playground: pick a role, follow its roadmap and skill tree */}
        <Pressable
          onPress={() => router.push('/playground')}
          accessibilityRole="button"
          accessibilityLabel="Open the Career Playground"
          style={({ pressed }) => ({ borderRadius: 24, padding: 16, gap: 6, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
        >
          <MonoLabel color={c.ac}>Career Playground</MonoLabel>
          <Text style={[type.headline, { color: c.tx }]}>Train for the role you want</Text>
          <Text style={[type.callout, { color: c.sub }]}>
            Forward Deployed Engineer, Data Analyst, SDE and 20+ more. Get a roadmap and a skill tree, find your weak spots, and practise them one topic at a time.
          </Text>
        </Pressable>

        {/* AI Interviewer: mock interviews that talk, listen, set code and score you */}
        <Pressable
          onPress={() => router.push('/interview')}
          accessibilityRole="button"
          accessibilityLabel="Open the AI Interviewer"
          style={({ pressed }) => ({ borderRadius: 24, padding: 16, gap: 6, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
        >
          <MonoLabel color={c.ac}>New · AI Interviewer</MonoLabel>
          <Text style={[type.headline, { color: c.tx }]}>Practise a real interview</Text>
          <Text style={[type.callout, { color: c.sub }]}>
            It asks about your projects, follows up, sets a live coding problem, reviews your code and gives you a scorecard. Speak or type.
          </Text>
        </Pressable>

        {/* Pending mentor-seat offers (top certified scorer in a Pod; expires after 48h). */}
        {offers.map((o) => (
          <Pressable
            key={o.pod_id}
            onPress={() => router.push(`/learning/${o.pod_id}`)}
            accessibilityRole="button"
            style={({ pressed }) => ({ borderRadius: 24, padding: 16, gap: 6, backgroundColor: pressed ? c.s2 : c.acSoft })}
          >
            <MonoLabel color={c.ac}>Mentor offer</MonoLabel>
            <Text style={[type.headline, { color: c.tx }]}>Mentor the {o.topic_name ?? o.title} Pod?</Text>
            <Text style={[type.callout, { color: c.sub }]}>You have the top Skill Check score there. Open the Pod to accept or decline.</Text>
          </Pressable>
        ))}

        {/* Mentors: ranking by students' ratings, book a 1:1, rate your classes */}
        <Pressable
          onPress={() => router.push('/mentors')}
          accessibilityRole="button"
          accessibilityLabel="Open Mentors"
          style={({ pressed }) => ({ borderRadius: 24, padding: 16, gap: 6, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
        >
          <MonoLabel color={c.ac}>Mentors · 1:1s</MonoLabel>
          <Text style={[type.headline, { color: c.tx }]}>Book a 1:1 with a top mentor</Text>
          <Text style={[type.callout, { color: c.sub }]}>
            Mentors and sub-mentors ranked by students&apos; ratings. Rate your classes, book open times, or offer your own.
          </Text>
        </Pressable>

        {/* Practice: coding questions, SQL, HTML/CSS and quizzes by topic */}
        <Pressable
          onPress={() => router.push('/code')}
          accessibilityRole="link"
          accessibilityLabel="Practice coding questions"
          style={({ pressed }) => ({ borderRadius: 22, padding: 18, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, gap: 6, transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <MonoLabel>Practice · code · SQL · quizzes</MonoLabel>
          <Text style={{ fontSize: 22, letterSpacing: -0.6, color: c.tx, ...weight(500) }}>Practice like it&apos;s the interview</Text>
          <Text style={[type.callout, { color: c.sub }]}>Coding questions you run and check, SQL on real little databases, HTML and CSS, and quick questions on the tools. Easy to hard, plus a playground.</Text>
          <Text style={[type.callout, weight(600), { color: c.ac, marginTop: 2 }]}>Start practising →</Text>
        </Pressable>

        {/* 02 — areas to strengthen */}
        {weak.length ? (
          <View style={{ gap: 8 }}>
            <MonoLabel>02 — Areas to strengthen</MonoLabel>
            <Text style={[type.body, { color: c.tx }]}>You&apos;re weak in these right now. Practise them one at a time, or learn with a Pod.</Text>
            {weak.map((t) => {
              const inPod = data?.pods.some((p) => p.topic === t && p.myRole);
              return (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
                  <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>{name(t)}</Text>
                  {inPod ? (
                    <Text style={[type.caption, { color: c.sub }]}>In a Pod</Text>
                  ) : (
                    <Pressable onPress={() => router.push({ pathname: '/pods', params: { q: name(t) } })} accessibilityRole="link" style={{ height: 32, justifyContent: 'center', paddingHorizontal: 6 }}>
                      <Text style={[type.footnote, { color: c.ac }]}>Find a Pod</Text>
                    </Pressable>
                  )}
                  <Button title="Practise" small onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'practice', topics: t, auto: '1' } })} />
                </View>
              );
            })}
          </View>
        ) : null}

        {/* 03 — classes */}
        <MonoLabel>03 — Live classes</MonoLabel>
        {!data ? <ActivityIndicator color={c.sub} /> : null}
        {data && !upcoming.length ? (
          <Text style={[type.callout, { color: c.sub }]}>No classes scheduled yet. Mentors schedule them from their Learning Pod, and the whole community is told.</Text>
        ) : null}
      </View>
      {upcoming.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: pad, paddingTop: 10 }}>
          {upcoming.map((cl, i) => (
            <ClassCard key={cl.id} cl={cl} first={i === 0} name={name} now={now} busy={busy} act={act} hostName={state.users[cl.hostId]?.username ?? 'mentor'} />
          ))}
        </ScrollView>
      ) : null}

      <Pressable
        onPress={() => router.push('/pods')}
        accessibilityRole="button"
        accessibilityLabel="Discover Pods"
        style={({ pressed }) => ({ marginHorizontal: pad, marginTop: 22, borderRadius: 22, padding: 18, backgroundColor: '#5B3DF5', overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }] })}
      >
        <View style={{ position: 'absolute', right: -30, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.10)' }} />
        <View style={{ position: 'absolute', right: 30, bottom: -50, width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(198,244,50,0.25)' }} />
        <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.2, color: 'rgba(255,255,255,0.8)' }}>DISCOVER · SEARCH ANY TOPIC</Text>
        <Text style={[{ fontSize: 24, letterSpacing: -0.5, color: '#FFFFFF', marginTop: 6 }, weight(600)]}>Find your Pod</Text>
        <Text style={[type.footnote, { color: 'rgba(255,255,255,0.85)', marginTop: 4, maxWidth: 260 }]}>A few picks for you, or search any topic and get a seat in a Pod with room.</Text>
        <View style={{ alignSelf: 'flex-start', marginTop: 12, height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
          <Text style={[type.footnote, weight(600), { color: '#5B3DF5' }]}>Explore Pods →</Text>
        </View>
      </Pressable>
      <View style={{ paddingHorizontal: pad, gap: 4, marginTop: 22 }}>
        {myPods.length ? (
          <>
            <MonoLabel style={{ marginBottom: 4 }}>04 — Your Learning Pods</MonoLabel>
            {myPods.map((p) => (
              <PodRow key={p.id} p={p} busy={busy} act={act} mentorName={p.mentorId ? state.users[p.mentorId]?.username : undefined} />
            ))}
          </>
        ) : null}
        {data && !myPods.length ? <Text style={[type.callout, { color: c.sub }]}>You&apos;re not in a Learning Pod yet. Tap Find your Pod above and search a topic.</Text> : null}

        {/* Private Pods: invite-only study groups */}
        <MonoLabel style={{ marginTop: 22, marginBottom: 6 }}>Private Pods</MonoLabel>
        <PrivatePods topics={data?.topics ?? []} busy={busy} act={act} />

        {/* Mentor ladder */}
        <MonoLabel style={{ marginTop: 22, marginBottom: 6 }}>Become a mentor</MonoLabel>
        <View style={{ borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 8 }}>
          {[
            ['Take the Skill Check and reach Shipper', !!me.skillLevel && ['Shipper', 'Expert'].includes(me.skillLevel)],
            ['Earn 300 Rep', me.rep >= 300],
            ['Be strong in a topic', strong.length > 0],
            ['Offer to help (after the Skill Check)', me.mentorStatus !== 'none' && !!me.mentorStatus],
          ].map(([label, ok]) => (
            <View key={String(label)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: ok ? sig.openToWork : 'transparent', borderWidth: ok ? 0 : 1.5, borderColor: c.bd }} />
              <Text style={[type.callout, { color: ok ? c.tx : c.sub }]}>{label}</Text>
            </View>
          ))}
          <Text style={[type.caption, { color: c.sub, marginTop: 4 }]}>
            Sub-mentors help in a Pod as soon as they&apos;re strong in its topic. Perks: Mentor badge and title, and up to +30 Rep a day for classes you teach with at least 2 people signed up.
          </Text>
        </View>

        <MonoLabel style={{ marginTop: 22, marginBottom: 6 }}>Get hired</MonoLabel>
        <Pressable onPress={() => router.push('/career')} accessibilityRole="link" style={{ borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 4 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>Career toolkit</Text>
          <Text style={[type.footnote, { color: c.sub }]}>Resume, application tracker, mock interviews, the Interview Vault and referrals.</Text>
        </Pressable>
        {err ? <Text style={[type.footnote, { color: c.danger, marginTop: 10 }]}>{err}</Text> : null}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
          <RightRail />
        </View>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

function ClassCard({ cl, first, name, now, busy, act, hostName }: { cl: ClassItem; first: boolean; name: (id: string) => string; now: number; busy: string | null; act: (k: string, fn: () => Promise<unknown>) => void; hostName: string }) {
  const live = isLive(cl, now);
  return (
    <View style={{ width: 250, minHeight: 172, borderRadius: 20, padding: 14, justifyContent: 'space-between', backgroundColor: first ? sig.violet : '#141418', gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {live ? <Tag label="Live now" tone="live" /> : <MonoLabel color="rgba(255,255,255,0.8)">{whenLabel(cl.startsAt)}</MonoLabel>}
        <Text style={[type.caption, { color: 'rgba(255,255,255,0.8)' }]}>{cl.going} going</Text>
      </View>
      <View>
        <Text style={{ fontSize: 17, lineHeight: 21, color: '#FFFFFF', letterSpacing: -0.3 }} numberOfLines={2}>
          {cl.title}
        </Text>
        <Text style={[type.caption, { color: 'rgba(255,255,255,0.8)', marginTop: 4 }]}>
          @{hostName} · {name(cl.topic)} · {cl.minutes} min
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {live ? (
          <Pressable onPress={() => act('j' + cl.id, () => joinCall('class_' + cl.id))} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
            <Text style={[type.footnote, weight(500), { color: '#000000' }]}>{busy === 'j' + cl.id ? 'Opening...' : 'Join class'}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => act('r' + cl.id, () => rsvpClass(cl.id, !cl.attending))}
            style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: cl.attending ? 'transparent' : '#FFFFFF', borderWidth: cl.attending ? 1 : 0, borderColor: 'rgba(255,255,255,0.5)', justifyContent: 'center' }}
          >
            <Text style={[type.footnote, weight(500), { color: cl.attending ? '#FFFFFF' : '#000000' }]}>{cl.attending ? 'Attending' : 'Attend'}</Text>
          </Pressable>
        )}
        {cl.podId ? (
          <Pressable onPress={() => router.push(`/learning/${cl.podId}`)} style={{ height: 32, paddingHorizontal: 12, justifyContent: 'center' }}>
            <Text style={[type.footnote, { color: '#FFFFFF' }]}>Pod</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PodRow({ p, busy, act, mentorName }: { p: LearningPod; busy: string | null; act: (k: string, fn: () => Promise<unknown>) => void; mentorName?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Pressable onPress={() => router.push(`/learning/${p.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="link">
        <Tile seed={p.id} title={podName(p)} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
            {podName(p)}
          </Text>
          <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
            {p.visibility === 'private' ? `Private · ${p.topicName}` : mentorName ? `Mentor @${mentorName}` : 'Mentor wanted · run by Shipyard team'} · {p.learners} learner{p.learners === 1 ? '' : 's'}
            {p.nextClass ? ` · next class ${whenLabel(p.nextClass.startsAt)}` : ''}
          </Text>
        </View>
      </Pressable>
      {p.myRole ? (
        <Text style={[type.caption, { color: c.sub }]}>{p.myRole === 'learner' ? 'Learning' : p.myRole === 'submentor' ? 'Sub-mentor' : p.myRole === 'owner' ? 'Owner' : 'Mentor'}</Text>
      ) : (
        <Button title="Join" small variant="secondary" loading={busy === 'p' + p.id} onPress={() => act('p' + p.id, () => joinLearning({ podId: p.id }))} />
      )}
    </View>
  );
}


/** Start an invite-only study Pod for a topic, or join one with a code from its owner. */
function PrivatePods({ topics, busy, act }: { topics: Topic[]; busy: string | null; act: (k: string, fn: () => Promise<unknown>) => void }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const input = { height: 44, borderRadius: 12, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 12, color: c.tx, backgroundColor: c.s1 } as const;
  return (
    <View style={{ borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 10 }}>
      <Text style={[type.footnote, { color: c.sub }]}>
        Study with people you choose. You run it: invite with a code, schedule classes for the Pod, remove people. Private Pods never show up in public lists.
      </Text>
      <Text style={[type.bodyMedium, { color: c.tx }]}>Join with a code</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder="Invite code" placeholderTextColor={c.faint} autoCapitalize="characters" maxLength={8} style={[input, { flex: 1 }]} />
        <Button title="Join" small loading={busy === 'code'} onPress={() => code.trim().length === 8 && act('code', async () => {
          const r = await joinPrivatePod(code.trim());
          setCode('');
          router.push(`/learning/${r.pod_id}`);
        })} />
      </View>
      <Text style={[type.bodyMedium, { color: c.tx, marginTop: 6 }]}>Start a private Pod</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {topics.map((t) => (
          <Pressable key={t.id} onPress={() => setTopic(t.id)} accessibilityRole="radio" accessibilityState={{ selected: topic === t.id }}
            style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', borderWidth: 0.5, borderColor: topic === t.id ? c.ac : c.bd, backgroundColor: topic === t.id ? c.acSoft : 'transparent' }}>
            <Text style={[type.caption, { color: topic === t.id ? c.ac : c.tx }]}>{t.name}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={title} onChangeText={setTitle} placeholder="Pod name (3 to 40 characters)" placeholderTextColor={c.faint} maxLength={40} style={input} />
      <Button title="Create private Pod" variant="secondary" loading={busy === 'create'} onPress={() => {
        if (!topic || title.trim().length < 3) return;
        act('create', async () => {
          const r = await createPrivatePod(topic, title.trim());
          setTitle('');
          router.push(`/learning/${r.pod_id}`);
        });
      }} />
    </View>
  );
}