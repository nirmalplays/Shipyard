// Become a mentor. Anyone with a 70%+ Skill Check is already a mentor for that topic; everyone else applies here and an
// admin approves topic by topic. Shows the application's status once sent.
import { router } from 'expo-router';
import { BadgeCheck, ChevronLeft, Clock3 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KAV } from '../components/KAV';
import { Button, Empty, Icon, MonoLabel } from '../components/ui';
import { MentorStanding, myMentorStanding, submitMentorApplication, withdrawMentorApplication } from '../data/booking';
import { loadTopics, Topic } from '../data/learning';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';

const field = [type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12 }];

export default function MentorApply() {
  const { showToast } = useStore();
  const [st, setSt] = useState<MentorStanding | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<string[]>([]);
  const [experience, setExperience] = useState('');
  const [why, setWhy] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [portfolio, setPortfolio] = useState('');
  const [hours, setHours] = useState(3);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState('');

  const reload = () =>
    Promise.all([myMentorStanding(), loadTopics()])
      .then(([s, t]) => {
        setSt(s);
        setTopics(t);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  useEffect(() => {
    let live = true;
    Promise.all([myMentorStanding(), loadTopics()])
      .then(([s, t]) => {
        if (!live) return;
        setSt(s);
        setTopics(t);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);

  if (error) return <Shell><Empty title="Can't load this" body={error} /></Shell>;
  if (!st) return <Shell><ActivityIndicator color={c.sub} style={{ marginTop: 40 }} /></Shell>;

  const app = st.application;
  const taught = new Set(st.topics.map((t) => t.topic));
  const showForm = editing || !app || app.status === 'withdrawn' || app.status === 'rejected';
  const https = (v: string) => {
    const t = v.trim();
    if (!t) return undefined;
    return /^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:') : `https://${t}`;
  };
  const expLeft = Math.max(0, 80 - experience.trim().length);
  const whyLeft = Math.max(0, 40 - why.trim().length);
  const ready = pick.length > 0 && !expLeft && !whyLeft && (github.trim() || linkedin.trim() || portfolio.trim());

  const submit = async () => {
    setBusy(true);
    try {
      await submitMentorApplication({
        topics: pick,
        experience: experience.trim(),
        why: why.trim(),
        hours,
        links: { github: https(github), linkedin: https(linkedin), portfolio: https(portfolio) },
      });
      haptic('success');
      showToast('Application sent. You will get a notification when it is reviewed.');
      setEditing(false);
      reload();
    } catch (e) {
      haptic('warning');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const startEdit = () => {
    if (app) {
      setPick(app.topics);
      setExperience(app.experience);
      setWhy(app.why);
      setGithub(app.links.github ?? '');
      setLinkedin(app.links.linkedin ?? '');
      setPortfolio(app.links.portfolio ?? '');
      setHours(app.hours_per_week);
    }
    setEditing(true);
  };

  const needle = q.trim().toLowerCase();
  const shownTopics = topics.filter((t) => !taught.has(t.id) && (!needle || t.name.toLowerCase().includes(needle)));

  return (
    <Shell>
      <KAV style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 18, width: '100%', maxWidth: 720, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 6 }}>
            <Text style={[type.largeTitle, { color: c.tx }]}>Become a mentor</Text>
            <Text style={[type.callout, { color: c.sub }]}>
              Mentors set their own hours and students book 1:1 video sessions with them. Ratings show on your profile.
            </Text>
          </View>

          {st.topics.length ? (
            <View style={{ padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon as={BadgeCheck} size={18} color={sig.openToWork} />
                <Text style={[type.callout, weight(600), { color: c.tx }]}>You already mentor</Text>
              </View>
              <Text style={[type.footnote, { color: c.sub }]}>{st.topics.map((t) => t.name).join(', ')}</Text>
              <Button title="Set your 1:1 hours" small variant="neutral" onPress={() => router.push('/mentor-settings')} style={{ alignSelf: 'flex-start' }} />
              <Text style={[type.caption, { color: c.sub }]}>Score 70%+ on another topic&apos;s mentor test to add it instantly, or apply below.</Text>
              <Button title="Take another mentor test" small variant="secondary" onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'skill', from: 'mentor' } })} style={{ alignSelf: 'flex-start' }} />
            </View>
          ) : (
            <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.ac + '12', borderWidth: 1, borderColor: c.ac + '44', gap: 8 }}>
              <Text style={[type.callout, weight(600), { color: c.tx }]}>Fastest way: take the mentor test</Text>
              <Text style={[type.footnote, { color: c.sub }]}>
                Pick a topic and take its Skill Check: 20 questions, a fixed mix of easy, medium and hard. Score 70% or more and you&apos;re a mentor for that topic instantly, no review needed.
              </Text>
              <Button title="Take the mentor test" small onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'skill', from: 'mentor' } })} style={{ alignSelf: 'flex-start' }} />
              <Text style={[type.caption, { color: c.sub }]}>Or apply below and the team reviews your experience.</Text>
            </View>
          )}

          {app && !showForm ? (
            <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon as={app.status === 'approved' ? BadgeCheck : Clock3} size={18} color={app.status === 'approved' ? sig.openToWork : sig.gold} />
                <Text style={[type.callout, weight(600), { color: c.tx }]}>
                  {app.status === 'pending' ? 'Application under review' : app.status === 'more_info' ? 'The team needs a bit more from you' : 'Approved'}
                </Text>
              </View>
              <Text style={[type.footnote, { color: c.sub }]}>
                Topics: {app.topics.map((id) => topics.find((t) => t.id === id)?.name ?? id).join(', ')}
              </Text>
              {app.status === 'approved' && app.approved_topics.length ? (
                <Text style={[type.footnote, { color: c.sub }]}>Approved for: {app.approved_topics.map((id) => topics.find((t) => t.id === id)?.name ?? id).join(', ')}</Text>
              ) : null}
              {app.admin_note ? <Text style={[type.footnote, { color: c.tx }]}>Note from the team: “{app.admin_note}”</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                {app.status !== 'approved' ? <Button title={app.status === 'more_info' ? 'Update application' : 'Edit'} small style={{ flex: 1 }} onPress={startEdit} /> : null}
                {app.status === 'pending' || app.status === 'more_info' ? (
                  <Button
                    title="Withdraw"
                    small
                    variant="secondary"
                    style={{ flex: 1 }}
                    onPress={() =>
                      withdrawMentorApplication()
                        .then(() => {
                          showToast('Application withdrawn.');
                          reload();
                        })
                        .catch((e) => showToast(e instanceof Error ? e.message : String(e)))
                    }
                  />
                ) : (
                  <Button title="Apply for more topics" small variant="neutral" style={{ flex: 1 }} onPress={() => { setPick([]); setEditing(true); }} />
                )}
              </View>
            </View>
          ) : null}

          {showForm ? (
            <>
              {app?.status === 'rejected' && app.admin_note ? (
                <Text style={[type.footnote, { color: c.sub }]}>Last time: “{app.admin_note}”</Text>
              ) : null}
              <View style={{ gap: 8 }}>
                <MonoLabel>TOPICS (UP TO 5)</MonoLabel>
                <TextInput value={q} onChangeText={setQ} placeholder="Search topics" placeholderTextColor={c.faint} style={[field, { height: 44, paddingVertical: 0 }]} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {shownTopics.slice(0, needle ? 40 : 24).map((t) => {
                    const on = pick.includes(t.id);
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => {
                          if (!on && pick.length >= 5) return showToast('Up to 5 topics.');
                          haptic('tick');
                          setPick(on ? pick.filter((x) => x !== t.id) : [...pick, t.id]);
                        }}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}
                      >
                        <Text style={[type.footnote, weight(on ? 600 : 500), { color: on ? c.bg : c.tx }]}>{t.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <MonoLabel>YOUR EXPERIENCE</MonoLabel>
                <TextInput
                  value={experience}
                  onChangeText={setExperience}
                  multiline
                  maxLength={1500}
                  placeholder="What have you built, where have you worked or interned, what do you know well?"
                  placeholderTextColor={c.faint}
                  style={[field, { minHeight: 110, textAlignVertical: 'top' }]}
                />
                <Text style={[type.caption, { color: c.sub }]}>{expLeft ? `${expLeft} more characters` : 'Looks good'}</Text>
              </View>
              <View style={{ gap: 8 }}>
                <MonoLabel>WHY YOU&apos;D BE A GOOD MENTOR</MonoLabel>
                <TextInput value={why} onChangeText={setWhy} multiline maxLength={800} placeholder="How you like to help people learn" placeholderTextColor={c.faint} style={[field, { minHeight: 80, textAlignVertical: 'top' }]} />
                <Text style={[type.caption, { color: c.sub }]}>{whyLeft ? `${whyLeft} more characters` : 'Looks good'}</Text>
              </View>
              <View style={{ gap: 8 }}>
                <MonoLabel>LINKS (AT LEAST ONE)</MonoLabel>
                <TextInput value={github} onChangeText={setGithub} placeholder="github.com/you" placeholderTextColor={c.faint} autoCapitalize="none" keyboardType="url" style={[field, { height: 46, paddingVertical: 0 }]} />
                <TextInput value={linkedin} onChangeText={setLinkedin} placeholder="linkedin.com/in/you" placeholderTextColor={c.faint} autoCapitalize="none" keyboardType="url" style={[field, { height: 46, paddingVertical: 0 }]} />
                <TextInput value={portfolio} onChangeText={setPortfolio} placeholder="Portfolio or project link" placeholderTextColor={c.faint} autoCapitalize="none" keyboardType="url" style={[field, { height: 46, paddingVertical: 0 }]} />
              </View>
              <View style={{ gap: 8 }}>
                <MonoLabel>HOURS A WEEK YOU CAN GIVE</MonoLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[1, 2, 3, 5, 8, 10].map((h) => (
                    <Pressable key={h} onPress={() => setHours(h)} accessibilityRole="radio" accessibilityState={{ checked: hours === h }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', backgroundColor: hours === h ? c.tx : c.s2 }}>
                      <Text style={[type.footnote, weight(hours === h ? 600 : 500), { color: hours === h ? c.bg : c.tx }]}>{h === 10 ? '10+' : h} h</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <Button title="Send application" disabled={!ready} loading={busy} onPress={submit} />
              <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>An admin reviews each topic. You&apos;ll get a notification either way.</Text>
            </>
          ) : null}
        </ScrollView>
      </KAV>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 8, paddingTop: 4 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/mentors'))} style={{ width: 44, height: 44, justifyContent: 'center', paddingLeft: 8 }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
      </View>
      {children}
    </SafeAreaView>
  );
}
