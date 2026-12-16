// One opportunity: details, apply + "I applied" tracker, save, share, report as scam, poster trust info, questions thread,
// hackathon teams ("Looking for team" + request to join), poster controls and admin moderation. All real data (0009).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Bookmark, ExternalLink, Flag, Mail, Share2, ShieldAlert, Trash2, Users } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { Sheet } from '../../components/Sheet';
import { Avatar, Button, Chip, Columns, Empty, Header, Icon, Input, MonoLabel, PressableScale, Screen, timeAgo, useWide, Wrap } from '../../components/ui';
import {
  addComment,
  APPLY_STATUS_LABEL,
  closingLabel,
  createTeam,
  dateRange,
  deleteComment,
  FLAG_LABEL,
  leaveTeam,
  loadComments,
  loadOpportunity,
  loadTeams,
  markApplied,
  modeLabel,
  moderateOpportunity,
  payLabel,
  REPORT_REASONS,
  reportOpportunity,
  requestJoinTeam,
  respondTeamRequest,
  saveOpportunity,
  setOpportunityStatus,
  shareOpportunity,
  TYPE_LABEL,
  type ApplyStatus,
  type HackTeam,
  type OppComment,
  type Opportunity,
} from '../../data/opportunities';
import { loadFit, type Fit } from '../../data/growth';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const EXP_LABEL = { any: 'Any experience', fresher: 'Freshers', junior: '0-2 years', mid: '2-5 years', senior: '5+ years' } as const;

export default function OpportunityPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [o, setO] = useState<Opportunity | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [comments, setComments] = useState<OppComment[]>([]);
  const [teams, setTeams] = useState<HackTeam[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [sheet, setSheet] = useState<null | 'report' | 'team' | { join: HackTeam }>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetail, setReportDetail] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamNote, setTeamNote] = useState('');
  const [teamSize, setTeamSize] = useState('4');
  const [joinMsg, setJoinMsg] = useState('');
  const [sheetErr, setSheetErr] = useState<string | null>(null);
  const [fit, setFit] = useState<Fit | null>(null);

  const load = useCallback(() => {
    if (mode !== 'cloud' || !id) return;
    loadOpportunity(id)
      .then(async (x) => {
        setO(x);
        setErr(null);
        setNow(Date.now());
        if (x) {
          if (x.skills.length) loadFit(x.id).then(setFit).catch(() => {});
          const [cs, ts] = await Promise.all([loadComments(x.id), x.type === 'hackathon' || x.type === 'hiring_hackathon' ? loadTeams(x.id) : Promise.resolve([])]);
          setComments(cs);
          setTeams(ts);
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoaded(true));
  }, [mode, id]);
  useFocusEffect(load);

  const act = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      haptic('success');
      if (done) showToast(done);
      load();
      return true;
    } catch (e) {
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const sheetAct = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setSheetErr(null);
    setBusy(key);
    try {
      await fn();
      haptic('success');
      showToast(done);
      setSheet(null);
      load();
    } catch (e) {
      haptic('error');
      setSheetErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (mode !== 'cloud') {
    return (
      <Screen>
        <Header title="Opportunity" back />
        <Empty title="Opportunities need an account" body="Sign up to see and post real jobs, gigs, hackathons and bounties." />
      </Screen>
    );
  }
  if (!o) {
    return (
      <Screen>
        <Header title="Opportunity" back />
        {!loaded ? (
          <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} />
        ) : (
          <Empty title="Not available" body={err ?? 'This post was removed, is waiting for review, or never existed.'} />
        )}
      </Screen>
    );
  }

  const mine = o.posterId === me.id;
  const admin = !!me.isAdmin;
  const hack = o.type === 'hackathon' || o.type === 'hiring_hackathon';
  const live = o.status === 'open';
  const myTeam = teams.find((t) => t.myStatus === 'member');
  const poster = state.users[o.posterId];

  const openApply = async () => {
    haptic('tap');
    const target = o.applyUrl ?? (o.applyEmail ? `mailto:${o.applyEmail}?subject=${encodeURIComponent(`Application: ${o.title}`)}` : null);
    if (!target) return;
    try {
      await Linking.openURL(target);
    } catch {
      showToast('Could not open the link.');
    }
  };

  // ---------------------------------------------------------------- pieces
  const statusBanner =
    o.status === 'review' ? (
      <Banner tone="warn" title={mine ? 'Held for review: only you and moderators can see this' : 'In review'}>
        {o.riskFlags.length ? o.riskFlags.map((f) => `• ${FLAG_LABEL[f] ?? f}`).join('\n') : 'A moderator will check it shortly.'}
        {mine ? '\nOur safety checks flagged the wording above. A moderator will approve it if it is genuine.' : ''}
      </Banner>
    ) : o.status === 'hidden' ? (
      <Banner tone="danger" title="Hidden after reports">
        {mine ? 'Several members reported this post. A moderator will review it; until then nobody else can see it.' : `${o.reportCount} reports. Waiting for a moderator.`}
      </Banner>
    ) : o.status === 'removed' ? (
      <Banner tone="danger" title="Removed">This post was removed and is not visible to anyone else.</Banner>
    ) : o.status === 'closed' ? (
      <Banner tone="muted" title="Closed">This opportunity is no longer taking applications.</Banner>
    ) : null;

  const hero = (
    <View style={{ borderRadius: 28, padding: 20, backgroundColor: sig.violet, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <MonoLabel color={sig.onVioletSub}>{TYPE_LABEL[o.type]}</MonoLabel>
        {o.match != null && o.match > 0 ? <MonoLabel color="#FFFFFF">{o.match}% match</MonoLabel> : null}
      </View>
      <Text style={{ fontSize: 28, lineHeight: 33, letterSpacing: -0.9, color: '#FFFFFF', ...weight(400) }} accessibilityRole="header">
        {o.title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={[type.body, { color: '#FFFFFF' }]}>{o.orgName}</Text>
        {o.verifiedOrg ? <Icon as={BadgeCheck} size={16} color="#FFFFFF" /> : null}
      </View>
      <Text style={[type.callout, { color: sig.onVioletSub }]}>
        {payLabel(o)} · {modeLabel(o)}
        {hack && o.startsAt ? ` · ${dateRange(o.startsAt, o.endsAt)}` : ''}
      </Text>
      <Text style={[type.footnote, { color: sig.onVioletSub }]}>
        {closingLabel(o, now)} · {o.applicants} {o.applicants === 1 ? 'person' : 'people'} applied · posted {timeAgo(o.createdAt)} ago
      </Text>
      {!mine ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          {live && (o.applyUrl || o.applyEmail) ? (
            <PressableScale onPress={openApply} accessibilityRole="link" style={{ height: 40, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon as={o.applyUrl ? ExternalLink : Mail} size={16} color={sig.violet} />
              <Text style={[type.buttonSmall, { color: sig.violet }]}>{hack ? 'Register' : 'Apply'}</Text>
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => act('apply', () => markApplied(o.id, o.myApply ? null : 'applied'), o.myApply ? 'Removed from your tracker' : 'Tracked. Update the status as you hear back.')}
            accessibilityRole="button"
            accessibilityState={{ selected: !!o.myApply }}
            style={{ height: 40, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', justifyContent: 'center' }}
          >
            <Text style={[type.buttonSmall, { color: '#FFFFFF' }]}>{busy === 'apply' ? '…' : o.myApply ? `Tracked: ${APPLY_STATUS_LABEL[o.myApply]}` : 'I applied'}</Text>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );

  const actionsRow = (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <Chip label={o.saved ? 'Saved' : 'Save'} icon={Bookmark} selected={o.saved} onPress={() => act('save', () => saveOpportunity(o.id, !o.saved))} />
      <Chip label="Share" icon={Share2} onPress={() => shareOpportunity(o)} />
      {!mine ? <Chip label="Report" icon={Flag} color={c.danger} onPress={() => { setSheetErr(null); setSheet('report'); }} /> : null}
      {mine && o.status !== 'hidden' && o.status !== 'removed' ? <Chip label="Edit" onPress={() => router.push(`/opportunities/new?edit=${o.id}`)} /> : null}
      {mine && (o.status === 'open' || o.status === 'review') ? (
        <Chip label={o.status === 'review' ? 'Withdraw post' : 'Close applications'} onPress={() => act('close', () => setOpportunityStatus(o.id, 'closed'), 'Closed')} />
      ) : null}
      {mine && o.status === 'closed' ? <Chip label="Reopen" onPress={() => act('reopen', () => setOpportunityStatus(o.id, 'open'), 'Reopened')} /> : null}
    </View>
  );

  const tracker =
    o.myApply && !mine ? (
      <View style={{ gap: 8 }}>
        <MonoLabel>Your application</MonoLabel>
        <Wrap gap={6}>
          {(Object.keys(APPLY_STATUS_LABEL) as ApplyStatus[]).map((s) => (
            <Chip key={s} label={APPLY_STATUS_LABEL[s]} selected={o.myApply === s} onPress={() => act('status', () => markApplied(o.id, s))} />
          ))}
        </Wrap>
        <Text style={[type.caption, { color: c.sub }]}>Only you can see this. It also shows in your career tracker.</Text>
      </View>
    ) : null;

  const details = (
    <View style={{ gap: 12 }}>
      <Text style={[type.body, { color: c.tx }]} selectable>
        {o.description}
      </Text>
      {fit && fit.skills.length && fit.score == null ? (
        <View style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <MonoLabel style={{ flex: 1 }}>Your fit</MonoLabel>
            <Text style={{ fontFamily: mono, fontSize: 22, color: c.sub, ...weight(600) }}>?</Text>
          </View>
          <Text style={[type.footnote, { color: c.tx }]}>Your fit is unknown. Verify one of these skills on the Skill Check to see how well you match.</Text>
          <Wrap gap={6}>
            {fit.skills.map((k) => (
              <Chip key={k.skill} label={k.skill} />
            ))}
          </Wrap>
          {(() => {
            const t = fit.skills.find((k) => k.topic);
            return t ? (
              <Button title={`Take the ${t.skill} Skill Check`} small onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'skill', topics: t.topic! } })} />
            ) : (
              <Button title="Take a Skill Check" small onPress={() => router.push('/skill-check')} />
            );
          })()}
          <Text style={[type.caption, { color: c.sub }]}>About 20 minutes. Your % stays private unless you choose to show it.</Text>
        </View>
      ) : fit && fit.skills.length && fit.score != null ? (
        <View style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <MonoLabel style={{ flex: 1 }}>Your fit</MonoLabel>
            <Text style={{ fontFamily: mono, fontSize: 22, color: fit.score >= 70 ? sig.openToWork : fit.score >= 40 ? sig.gold : c.tx, ...weight(600) }}>{fit.score}%</Text>
          </View>
          {fit.skills.map((k) => (
            <View key={k.skill} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.footnote, weight(500), { color: c.tx, flex: 1 }]} numberOfLines={1}>
                  {k.skill}
                  <Text style={{ color: c.sub, ...weight(400) }}>
                    {k.source === 'cert' ? '  · certified' : k.source === 'practice' ? '  · from practice' : k.source === 'stack' ? '  · in your stack' : ''}
                  </Text>
                </Text>
                {k.score < 70 && k.topic ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'practice', topics: k.topic!, auto: '1' } })}
                    accessibilityRole="button"
                    accessibilityLabel={`Practise ${k.skill}`}
                    hitSlop={6}
                  >
                    <Text style={[type.caption, weight(600), { color: c.ac }]}>Practise</Text>
                  </Pressable>
                ) : null}
                <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, width: 36, textAlign: 'right' }}>{k.score}%</Text>
              </View>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: c.s2, overflow: 'hidden' }}>
                <View style={{ width: `${Math.max(2, Math.min(100, k.score))}%`, height: 4, backgroundColor: k.score >= 70 ? sig.openToWork : k.score >= 40 ? sig.gold : c.faint }} />
              </View>
            </View>
          ))}
          <Text style={[type.caption, { color: c.sub }]}>From your certified Skill Check scores, practice and stack. Practise a skill to raise it.</Text>
        </View>
      ) : o.skills.length ? (
        <View style={{ gap: 6 }}>
          <MonoLabel>Skills</MonoLabel>
          <Wrap gap={6}>
            {o.skills.map((k) => {
              const have = me.stack.some((s) => s.toLowerCase() === k.toLowerCase());
              return (
                <View key={k} style={{ borderWidth: 0.5, borderColor: have ? sig.openToWork : c.bd, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text style={[type.caption, { color: have ? sig.openToWork : c.tx }]}>{k}</Text>
                </View>
              );
            })}
          </Wrap>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        {!hack ? <Fact label="Experience" value={EXP_LABEL[o.experience]} /> : null}
        {hack && o.teamMax ? <Fact label="Team size" value={`${o.teamMin ?? 1}–${o.teamMax}`} /> : null}
        {o.deadline ? <Fact label={hack ? 'Registration closes' : 'Apply by'} value={new Date(o.deadline).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} /> : null}
        {o.applyEmail ? <Fact label="Apply email" value={o.applyEmail} /> : null}
        {o.orgWebsite ? (
          <Pressable onPress={() => Linking.openURL(o.orgWebsite!)} accessibilityRole="link">
            <Fact label="Website" value={o.orgWebsite.replace(/^https?:\/\//, '')} link />
          </Pressable>
        ) : null}
        {o.applyUrl ? <Fact label="Apply link goes to" value={o.applyUrl.replace(/^https?:\/\//, '').split('/')[0]} /> : null}
      </View>
    </View>
  );

  const trust = (
    <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 18, padding: 14, gap: 10 }}>
      <MonoLabel>Posted by</MonoLabel>
      <Pressable onPress={() => router.push(`/profile/${o.posterId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="link">
        <Avatar name={o.poster.name} userId={o.posterId} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>{o.poster.name}</Text>
          <Text style={[type.caption, { color: c.sub }]}>@{o.poster.username}{poster?.role ? ` · ${poster.role}` : ''}</Text>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        <Fact label="On Shipyard" value={o.poster.days < 1 ? 'Today' : `${o.poster.days} days`} warn={o.poster.days < 7} />
        <Fact label="Rep" value={String(o.poster.rep)} />
        <Fact label="Posts" value={String(o.poster.posts)} />
        <Fact label="Removed" value={String(o.poster.removed)} warn={o.poster.removed > 0} />
      </View>
      <Text style={[type.caption, { color: o.verifiedOrg ? c.ac : c.sub }]}>
        {o.verifiedOrg ? 'Verified organisation: a moderator checked this org’s domain.' : 'Community post: the organisation is not verified. Check the company yourself before sharing documents.'}
      </Text>
    </View>
  );

  const safety = (
    <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, borderWidth: 0.5, borderColor: c.danger }}>
      <Icon as={ShieldAlert} size={20} color={c.danger} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>Never pay to apply.</Text>
        <Text style={[type.footnote, { color: c.sub }]}>
          No real employer asks for a registration, training, laptop or security fee, and none will move you to Telegram or WhatsApp to “confirm” a job. If
          this post does, report it. If you already paid, report it at cybercrime.gov.in or call 1930.
        </Text>
      </View>
    </View>
  );

  const adminPanel = admin ? (
    <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 18, padding: 14, gap: 10 }}>
      <MonoLabel>Moderator</MonoLabel>
      <Text style={[type.caption, { color: c.sub }]}>
        Status {o.status} · {o.reportCount} open reports{o.riskFlags.length ? ` · flags: ${o.riskFlags.join(', ')}` : ''}
      </Text>
      <Wrap gap={6}>
        {o.status !== 'open' ? <Chip label="Approve" onPress={() => act('mod', () => moderateOpportunity(o.id, 'approve'), 'Approved')} /> : null}
        {o.status !== 'hidden' && o.status !== 'removed' ? <Chip label="Hide" onPress={() => act('mod', () => moderateOpportunity(o.id, 'hide'), 'Hidden')} /> : null}
        {o.status !== 'removed' ? <Chip label="Remove" color={c.danger} onPress={() => act('mod', () => moderateOpportunity(o.id, 'remove', 'Broke the opportunity rules'), 'Removed, poster warned')} /> : null}
        {o.status !== 'removed' ? <Chip label="Scam: remove + ban" color={c.danger} onPress={() => act('mod', () => moderateOpportunity(o.id, 'remove_ban', 'Scam opportunity'), 'Removed and banned')} /> : null}
        <Chip label={o.verifiedOrg ? 'Unverify org' : 'Verify org'} onPress={() => act('mod', () => moderateOpportunity(o.id, o.verifiedOrg ? 'unverify_org' : 'verify_org'))} />
      </Wrap>
    </View>
  ) : null;

  const teamSection = hack ? (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <MonoLabel>Looking for a team · {teams.length}</MonoLabel>
        {live && !myTeam ? (
          <Button title="Post my team" small icon={Users} variant="secondary" onPress={() => { setSheetErr(null); setTeamName(''); setTeamNote(''); setSheet('team'); }} />
        ) : null}
      </View>
      {teams.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No teams yet. Post yours and say who you need.</Text> : null}
      {teams.map((t) => (
        <View key={t.id} style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 16, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>{t.name}</Text>
            <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: t.status === 'full' ? c.sub : sig.openToWork }}>
              {t.members.length}/{t.maxSize} {t.status === 'full' ? 'FULL' : 'OPEN'}
            </Text>
          </View>
          {t.note ? <Text style={[type.callout, { color: c.tx }]}>{t.note}</Text> : null}
          {t.skillsNeeded.length ? <Text style={[type.caption, { color: c.sub }]}>Needs: {t.skillsNeeded.join(', ')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {t.members.map((m) => (
              <Pressable key={m.user_id} onPress={() => router.push(`/profile/${m.user_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="link">
                <Avatar name={m.name} userId={m.user_id} size={22} />
                <Text style={[type.caption, { color: c.tx }]}>{m.name.split(' ')[0]}{m.user_id === t.leaderId ? ' (lead)' : ''}</Text>
              </Pressable>
            ))}
          </View>
          {t.requests.map((r) => (
            <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, borderTopWidth: 0.5, borderTopColor: c.bd }}>
              <Avatar name={r.name} userId={r.user_id} size={26} />
              <View style={{ flex: 1 }}>
                <Text style={[type.footnote, { color: c.tx }]}>{r.name} wants to join</Text>
                {r.message ? <Text style={[type.caption, { color: c.sub }]}>{r.message}</Text> : null}
                {r.stack?.length ? <Text style={[type.caption, { color: c.sub }]}>{r.stack.slice(0, 4).join(', ')}</Text> : null}
              </View>
              <Button title="Accept" small onPress={() => act(`acc${r.user_id}`, () => respondTeamRequest(t.id, r.user_id, true), 'Added to your team')} />
              <Button title="Decline" small variant="secondary" onPress={() => act(`dec${r.user_id}`, () => respondTeamRequest(t.id, r.user_id, false))} />
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {t.myStatus === 'member' ? (
              <Button title={t.leaderId === me.id ? 'Disband team' : 'Leave team'} small variant="secondary" onPress={() => act('leave', () => leaveTeam(t.id))} />
            ) : t.myStatus === 'requested' ? (
              <Button title="Cancel request" small variant="secondary" onPress={() => act('leave', () => leaveTeam(t.id))} />
            ) : t.myStatus === 'declined' ? (
              <Text style={[type.caption, { color: c.sub }]}>The leader went with someone else.</Text>
            ) : live && !myTeam && t.status === 'open' ? (
              <Button title="Request to join" small onPress={() => { setSheetErr(null); setJoinMsg(''); setSheet({ join: t }); }} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  ) : null;

  const questions = (
    <View style={{ gap: 10 }}>
      <MonoLabel>Questions · {comments.length}</MonoLabel>
      {comments.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No questions yet. Ask about the role, the process or the pay.</Text> : null}
      {comments.map((cm) => {
        const u = state.users[cm.authorId];
        const isPoster = cm.authorId === o.posterId;
        const canDelete = cm.authorId === me.id || mine || admin;
        return (
          <View key={cm.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
            <Avatar name={u?.name ?? 'Member'} userId={cm.authorId} size={30} onPress={() => router.push(`/profile/${cm.authorId}`)} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.caption, { color: c.sub }]}>
                {u?.name ?? 'Member'}
                {isPoster ? ' · poster' : ''} · {timeAgo(cm.createdAt)}
              </Text>
              <Text style={[type.callout, { color: c.tx }]}>{cm.body}</Text>
            </View>
            {canDelete ? (
              <Pressable onPress={() => act('del', () => deleteComment(cm.id))} hitSlop={8} accessibilityLabel="Delete comment" accessibilityRole="button">
                <Icon as={Trash2} size={16} color={c.faint} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {o.status === 'open' || o.status === 'closed' || o.status === 'review' ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input value={question} onChangeText={setQuestion} placeholder={mine ? 'Answer a question…' : 'Ask a question…'} multiline maxLength={1000} />
          </View>
          <Button
            title="Send"
            small
            loading={busy === 'comment'}
            disabled={question.trim().length < 2}
            onPress={async () => {
              if (await act('comment', () => addComment(o.id, question.trim()))) setQuestion('');
            }}
          />
        </View>
      ) : null}
    </View>
  );

  const main = (
    <View style={{ gap: 18 }}>
      {statusBanner}
      {hero}
      {actionsRow}
      {!wide ? safety : null}
      {tracker}
      {details}
      {!wide ? trust : null}
      {teamSection}
      {questions}
      {!wide ? adminPanel : null}
    </View>
  );
  const right = (
    <View style={{ gap: 16 }}>
      {safety}
      {trust}
      {adminPanel}
    </View>
  );

  return (
    <Screen width={1200}>
      <Header
        title={TYPE_LABEL[o.type]}
        back
        right={
          <Pressable onPress={() => shareOpportunity(o)} hitSlop={10} accessibilityLabel="Share" accessibilityRole="button">
            <Icon as={Share2} size={20} color={c.tx} />
          </Pressable>
        }
      />
      {wide ? <Columns main={main} right={right} /> : main}

      <Sheet visible={sheet === 'report'} onClose={() => setSheet(null)} title="Report this opportunity">
        <View style={{ gap: 10 }}>
          <Text style={[type.callout, { color: c.sub }]}>Reports are anonymous. 3 reports hide the post until a moderator reviews it.</Text>
          <Wrap gap={6}>
            {REPORT_REASONS.map((r) => (
              <Chip key={r} label={r} selected={reportReason === r} onPress={() => setReportReason(r)} />
            ))}
          </Wrap>
          <Input value={reportDetail} onChangeText={setReportDetail} placeholder="What happened? (optional)" multiline maxLength={200} />
          {sheetErr ? <Text style={[type.footnote, { color: c.danger }]}>{sheetErr}</Text> : null}
          <Button
            title="Send report"
            loading={busy === 'report'}
            onPress={() =>
              sheetAct('report', () => reportOpportunity(o.id, reportDetail.trim() ? `${reportReason}: ${reportDetail.trim()}` : reportReason), 'Thanks. A moderator will look at it.')
            }
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'team'} onClose={() => setSheet(null)} title="Post your team">
        <View style={{ gap: 10 }}>
          <Input label="Team name" value={teamName} onChangeText={setTeamName} maxLength={40} />
          <Input label="Who you need" value={teamNote} onChangeText={setTeamNote} maxLength={500} multiline placeholder="e.g. A backend dev who knows Postgres, and a designer" />
          <Input label={`Team size (2 to ${Math.min(10, o.teamMax ?? 10)})`} value={teamSize} onChangeText={setTeamSize} keyboardType="numeric" />
          {sheetErr ? <Text style={[type.footnote, { color: c.danger }]}>{sheetErr}</Text> : null}
          <Button
            title="Post team"
            loading={busy === 'team'}
            onPress={() => sheetAct('team', () => createTeam(o.id, teamName.trim(), teamNote.trim(), [], Number(teamSize) || 0), 'Team posted')}
          />
        </View>
      </Sheet>

      <Sheet visible={!!sheet && typeof sheet === 'object'} onClose={() => setSheet(null)} title={sheet && typeof sheet === 'object' ? `Join ${sheet.join.name}` : ''}>
        {sheet && typeof sheet === 'object' ? (
          <View style={{ gap: 10 }}>
            <Text style={[type.callout, { color: c.sub }]}>The leader sees your name, stack and this note.</Text>
            <Input value={joinMsg} onChangeText={setJoinMsg} maxLength={300} multiline placeholder="What you can build for the team" />
            {sheetErr ? <Text style={[type.footnote, { color: c.danger }]}>{sheetErr}</Text> : null}
            <Button title="Send request" loading={busy === 'join'} onPress={() => sheetAct('join', () => requestJoinTeam(sheet.join.id, joinMsg.trim()), 'Request sent')} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function Fact({ label, value, warn, link }: { label: string; value: string; warn?: boolean; link?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <MonoLabel>{label}</MonoLabel>
      <Text style={[type.footnote, { color: warn ? c.orangeText : link ? c.ac : c.tx }]}>{value}</Text>
    </View>
  );
}

function Banner({ tone, title, children }: { tone: 'warn' | 'danger' | 'muted'; title: string; children: React.ReactNode }) {
  const color = tone === 'warn' ? c.orangeText : tone === 'danger' ? c.danger : c.sub;
  return (
    <View style={{ borderWidth: 0.5, borderColor: color, borderRadius: 16, padding: 14, gap: 6 }}>
      <Text style={[type.bodyMedium, { color }]}>{title}</Text>
      <Text style={[type.footnote, { color: c.tx }]}>{children}</Text>
    </View>
  );
}
