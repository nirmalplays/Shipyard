// Career home: progress overview (resume completeness, applications this week, interviews, Vault contributions),
// the "Ready to hire" toggle and quick actions. Every number comes from the member's real rows (0013_career.sql).
import { router, useFocusEffect } from 'expo-router';
import { BookOpen, Briefcase, FileText, Handshake, Mic, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { CareerPage, EmptyNote, ErrorLine, Hero, HeroButton, Panel, QuickAction, SectionLabel, Stat, Toggle, useAct, dayLabel } from '../components/CareerCards';
import { Button, ProgressBar } from '../components/ui';
import {
  Application,
  errMsg,
  loadApplications,
  loadMocks,
  loadReadyToHire,
  loadReferralRequests,
  loadResume,
  loadReviews,
  myVaultCount,
  Resume,
  resumeCompleteness,
  SECTION_LABEL,
  setReadyToHire,
  STAGE_LABEL,
  weeklyStats,
} from '../data/career';
import { useMe, useStore } from '../data/store';
import { c, sig, type, weight } from '../theme/tokens';

interface Data {
  resume: Resume | null;
  apps: Application[];
  mocksUpcoming: number;
  mocksDone: number;
  vault: number;
  reviewsInProgress: number;
  referralsPending: number;
  referralsAccepted: number;
  ready: boolean;
}

export default function CareerHome() {
  const { mode } = useStore();
  const me = useMe();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    Promise.all([loadResume(me.id), loadApplications(), loadMocks(), myVaultCount(me.id), loadReviews(me.id), loadReferralRequests(), loadReadyToHire(me.id)])
      .then(([resume, apps, mocks, vault, reviews, refs, ready]) => {
        const mine = mocks.requests.filter((r) => r.userId === me.id || r.interviewerId === me.id);
        setData({
          resume,
          apps,
          mocksUpcoming: mine.filter((r) => r.status === 'matched').length,
          mocksDone: mine.filter((r) => r.status === 'done').length,
          vault,
          reviewsInProgress: reviews.mine.filter((r) => ['open', 'claimed', 'submitted'].includes(r.status)).length,
          referralsPending: refs.filter((r) => r.seekerId === me.id && r.status === 'pending').length,
          referralsAccepted: refs.filter((r) => r.seekerId === me.id && r.status === 'accepted').length,
          ready,
        });
        setErr(null);
        setNow(Date.now());
      })
      .catch((e) => setErr(errMsg(e)));
  }, [mode, me.id]);
  useFocusEffect(load);
  const { busy, act } = useAct(load);

  const comp = resumeCompleteness(data?.resume ?? null);
  const stats = weeklyStats(data?.apps ?? [], now);
  const interviewsTotal = stats.interviews + (data?.mocksUpcoming ?? 0);

  const side = data ? (
    <>
      <Panel>
        <SectionLabel>Follow-ups due</SectionLabel>
        {stats.dueFollowUps.length ? (
          stats.dueFollowUps.slice(0, 6).map((a) => (
            <View key={a.id} style={{ gap: 2 }}>
              <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                {a.company}
                {a.role ? ` · ${a.role}` : ''}
              </Text>
              <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
                {a.nextStep || 'Follow up'} · {STAGE_LABEL[a.stage]} · due {dayLabel(a.remindOn!)}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>Nothing due. Add a reminder date to an application and it shows up here (and as a notification that morning).</Text>
        )}
        <Button title="Open tracker" small variant="secondary" onPress={() => router.push('/career/applications')} />
      </Panel>
      <Panel>
        <SectionLabel>Referrals</SectionLabel>
        <Text style={[type.callout, { color: c.tx }]}>
          {data.referralsPending || data.referralsAccepted
            ? `${data.referralsPending} waiting for an answer · ${data.referralsAccepted} accepted`
            : 'No referral requests yet. Members at companies post what they can refer for.'}
        </Text>
        <Button title="Referrals board" small variant="secondary" onPress={() => router.push('/career/referrals')} />
      </Panel>
    </>
  ) : null;

  return (
    <CareerPage title="Get" accent="hired." side={side}>
      {!data && !err ? <ActivityIndicator color={c.sub} /> : null}
      <ErrorLine text={err} />
      {data ? (
        <>
          <Hero label="Your progress">
            <Text style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.6, color: '#FFFFFF', ...weight(400) }}>
              {comp.pct === 100 ? 'Your resume is complete.' : data.resume ? `Your resume is ${comp.pct}% complete.` : 'Start with your resume.'}
            </Text>
            <ProgressBar value={comp.pct / 100} color="#FFFFFF" />
            {comp.missing.length ? (
              <Text style={[type.callout, { color: sig.onVioletSub }]}>Still to add: {comp.missing.map((s) => SECTION_LABEL[s]).join(', ')}.</Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 6 }}>
              <Stat light label="Applied this week" value={stats.appliedThisWeek} />
              <Stat light label="Interviews" value={interviewsTotal} hint={data.mocksUpcoming ? `${data.mocksUpcoming} mock` : undefined} />
              <Stat light label="Offers" value={stats.offers} />
              <Stat light label="Vault posts" value={data.vault} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <HeroButton title={data.resume ? 'Edit resume' : 'Build resume'} onPress={() => router.push('/career/resume')} />
              <HeroButton ghost title="Track an application" onPress={() => router.push('/career/applications')} />
            </View>
          </Hero>

          <Panel>
            <Toggle
              label="Ready to hire"
              body={
                data.ready
                  ? 'Shown on your profile. Companies and members looking for juniors can find you.'
                  : comp.pct < 50
                    ? 'Fill at least half your resume first, so people who find you see something real.'
                    : 'Turn on to show a "Ready to hire" tag on your profile.'
              }
              value={data.ready}
              disabled={busy === 'ready' || (!data.ready && comp.pct < 50)}
              onChange={(v) => act('ready', () => setReadyToHire(v), v ? 'You are marked Ready to hire.' : 'Ready to hire is off.')}
            />
          </Panel>

          <SectionLabel n="01">This week</SectionLabel>
          {stats.total ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Stat label="Active applications" value={stats.active} onPress={() => router.push('/career/applications')} />
              <Stat label="Moved forward" value={stats.movedThisWeek} hint="stage changes, last 7 days" />
              <Stat label="Mock interviews done" value={data.mocksDone} onPress={() => router.push('/career/interviews')} />
              <Stat label="Resume reviews open" value={data.reviewsInProgress} onPress={() => router.push('/career/resume')} />
            </View>
          ) : (
            <EmptyNote title="No applications tracked yet" body="Add every role you apply to. Seeing the pipeline move is what keeps you going on the slow weeks.">
              <Button title="Add an application" small icon={Plus} onPress={() => router.push('/career/applications')} />
            </EmptyNote>
          )}

          <SectionLabel n="02">Quick actions</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <QuickAction icon={FileText} title="Ask for a resume review" body="A mentor or peer comments section by section." onPress={() => router.push('/career/resume')} />
            <QuickAction icon={Mic} title="Practice an interview" body="Free 1:1 mock interviews with members, with a call and a rubric." onPress={() => router.push('/career/interviews')} />
            <QuickAction icon={BookOpen} title="Read the Vault" body="Real interview rounds and questions, by company." onPress={() => router.push('/career/vault')} />
            <QuickAction icon={Handshake} title="Find a referral" body="Members at companies refer people they trust." onPress={() => router.push('/career/referrals')} />
            <QuickAction icon={Briefcase} title="Share your interview" body="Pay it forward: post your rounds, anonymously if you want." onPress={() => router.push('/career/vault')} />
          </View>
        </>
      ) : null}
    </CareerPage>
  );
}
