// Campus ambassadors: apply, invite codes (50 a season), referrals (count once active after 14 days), events (verified
// by the team), benchmark tiers with rewards that unlock only when the benchmark is hit. Admins review everything here.
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { ChevronLeft, Share2, Trophy } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ReferralCard } from '../components/ReferralCard';
import { RightRail } from '../components/RightRail';
import { AccentTitle, Avatar, Button, Chip, Empty, Icon, Input, MonoLabel, Tag, useWide } from '../components/ui';
import {
  adminGrantCosmetic,
  adminGrantPro,
  AMB_BENCHMARKS,
  AmbassadorAdmin,
  AmbassadorState,
  AmbTier,
  applyAmbassador,
  loadAmbassadorAdmin,
  loadMyAmbassador,
  logAmbassadorEvent,
  redeemInviteCode,
  reviewAmbassador,
  setAmbassadorActive,
  verifyAmbassadorEvent,
} from '../data/rewards';
import { useMe, useStore } from '../data/store';
import { haptic, winPattern } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { TIER_COLOUR } from '../components/Flair';

const TIER_NAME: Record<AmbTier, string> = { ambassador: 'Ambassador', bronze: 'Bronze Ambassador', silver: 'Silver Ambassador', gold: 'Gold Ambassador' };
const tierColour = (t: AmbTier) => (t === 'ambassador' ? c.ac : TIER_COLOUR[t]);
const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function Ambassadors() {
  const { mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [st, setSt] = useState<AmbassadorState | null>(null);
  const [admin, setAdmin] = useState<AmbassadorAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    loadMyAmbassador()
      .then((s) => {
        setSt(s);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    if (me.isAdmin) loadAmbassadorAdmin().then(setAdmin).catch(() => setAdmin(null));
  }, [me.isAdmin]);
  useEffect(() => {
    if (mode === 'cloud') load();
  }, [mode, load]);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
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
      setBusy(false);
    }
  };

  const body = (
    <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={!wide}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <Button title="Ambassador board" small variant="secondary" icon={Trophy} onPress={() => router.push('/leaderboard?board=ambassadors')} />
      </View>
      <MonoLabel style={{ marginTop: 8 }}>Campus ambassadors{st ? ` · ${st.season.name}` : ''}</MonoLabel>
      <View style={{ marginTop: 4 }}>
        <AccentTitle text="Run your" accent="campus." />
      </View>

      {mode !== 'cloud' ? (
        <Empty title="Ambassadors need an account" body="Sign up to apply for your college, get invite codes and unlock tier rewards." />
      ) : error ? (
        <Empty title="Couldn't load" body={error} />
      ) : !st ? (
        <Text style={[type.footnote, { color: c.sub, marginTop: 20 }]}>Loading…</Text>
      ) : (
        <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start', marginTop: 16 } : { marginTop: 16 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 22 }}>
            <ReferralCard />
            {st.status === 'active' ? <Dashboard st={st} busy={busy} run={run} /> : <ApplyCard st={st} busy={busy} run={run} college={me.college} />}
            {st.can_redeem ? <Redeem busy={busy} run={run} /> : st.referred_by ? (
              <Text style={[type.caption, { color: c.sub }]}>You joined with @{st.referred_by.username}&apos;s invite code.</Text>
            ) : null}
            {me.isAdmin && admin ? <AdminPanel data={admin} busy={busy} run={run} /> : null}
          </View>
          <View style={wide ? { width: 340 } : { marginTop: 22 }}>
            <Benchmarks current={st.status === 'active' ? st.ambassador?.tier : undefined} />
          </View>
        </View>
      )}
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

type Run = (fn: () => Promise<unknown>, done?: string) => Promise<boolean>;

function Benchmarks({ current }: { current?: AmbTier }) {
  return (
    <View style={{ borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 14 }}>
      <MonoLabel>Benchmarks per season</MonoLabel>
      {AMB_BENCHMARKS.map((b) => (
        <View key={b.tier} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: tierColour(b.tier) }} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[type.bodyMedium, { color: c.tx }]}>{TIER_NAME[b.tier]}</Text>
              {current === b.tier ? <Tag label="YOU" mono /> : null}
            </View>
            <Text style={[type.caption, { color: c.sub, marginTop: 2 }]}>
              {b.tier === 'ambassador'
                ? 'Approved after you apply'
                : `${b.refs} active referrals + ${b.events} verified events${b.collegeTop ? ` + college in the top ${b.collegeTop}` : ''}`}
            </Text>
            <Text style={[type.caption, { color: c.tx, marginTop: 2 }]}>{b.rewards}</Text>
          </View>
        </View>
      ))}
      <Text style={[type.caption, { color: c.faint }]}>A referral counts when the member is still active 14 days after joining (+10 Rep to you). Rewards unlock only when you hit the benchmark; your best tier carries into the next season while you re-earn it.</Text>
    </View>
  );
}

function ApplyCard({ st, busy, run, college: initial }: { st: AmbassadorState; busy: boolean; run: Run; college: string }) {
  const [college, setCollege] = useState(st.application?.college ?? initial ?? '');
  const [why, setWhy] = useState('');
  if (st.status === 'pending')
    return (
      <View style={{ borderRadius: 28, backgroundColor: sig.violet, padding: 20 }}>
        <MonoLabel color={sig.onVioletSub}>Application · {st.application?.college}</MonoLabel>
        <Text style={[type.title2, { color: sig.onViolet, marginTop: 6 }]}>Under review</Text>
        <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 6 }]}>The Shipyard team reviews applications each week. You&apos;ll get a notification either way.</Text>
      </View>
    );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ borderRadius: 28, backgroundColor: sig.violet, padding: 20 }}>
        <MonoLabel color={sig.onVioletSub}>{st.status === 'inactive' ? 'Your ambassador role is paused' : 'One to three per college'}</MonoLabel>
        <Text style={[type.title2, { color: sig.onViolet, marginTop: 6 }]}>Bring your campus to Shipyard.</Text>
        <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 6 }]}>
          Get 50 invite codes a season, host events, run your college group and climb Bronze, Silver and Gold for real rewards.
        </Text>
      </View>
      {st.status === 'rejected' && st.application ? (
        <Text style={[type.footnote, { color: c.sub }]}>
          Your last application wasn&apos;t approved{st.application.note ? `: ${st.application.note}` : '.'} You can apply again 30 days after the review.
        </Text>
      ) : null}
      <Input label="College" value={college} onChangeText={setCollege} placeholder="e.g. RIT Chennai" />
      <Input label="Why you" value={why} onChangeText={setWhy} multiline placeholder="Your clubs, reach, events you could run (30 to 800 characters)" style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <Text style={{ fontFamily: mono, fontSize: 10, color: why.trim().length < 30 ? c.faint : c.sub }}>{why.trim().length} / 800</Text>
      <Button
        title="Apply"
        loading={busy}
        disabled={college.trim().length < 2 || why.trim().length < 30}
        onPress={() => run(() => applyAmbassador(college.trim(), why.trim()), 'Application sent. The team will review it.')}
      />
    </View>
  );
}

function Bar({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = target ? Math.min(1, value / target) : 1;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[type.caption, { color: sig.onVioletSub }]}>{label}</Text>
        <Text style={{ fontFamily: mono, fontSize: 11, color: sig.onViolet }}>
          {value} / {target}
        </Text>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
        <View style={{ height: 4, width: `${Math.round(pct * 100)}%`, backgroundColor: '#FFFFFF' }} />
      </View>
    </View>
  );
}

function Dashboard({ st, busy, run }: { st: AmbassadorState; busy: boolean; run: Run }) {
  const a = st.ambassador!;
  const s = st.stats ?? { signups: 0, active: 0, active_total: 0, events: 0, events_pending: 0, college_position: null };
  const idx = AMB_BENCHMARKS.findIndex((b) => b.tier === a.tier);
  const next = AMB_BENCHMARKS[idx + 1];
  const [title, setTitle] = useState('');
  const [on, setOn] = useState(istToday);
  const [att, setAtt] = useState('');
  const [link, setLink] = useState('');
  const [showCodes, setShowCodes] = useState(false);
  const free = st.codes.filter((x) => !x.used);
  const share = async (code: string) => {
    haptic('tap');
    const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/welcome?invite=${code}` : Linking.createURL('/welcome', { queryParams: { invite: code } });
    try {
      await Share.share({ message: `Join me on Shipyard, where devs help each other get hired. Use my invite code ${code} in your first 14 days: ${url}` });
    } catch {}
  };
  return (
    <View style={{ gap: 22 }}>
      <View style={{ borderRadius: 28, backgroundColor: sig.violet, padding: 20, gap: 14 }}>
        <View>
          <MonoLabel color={sig.onVioletSub}>{a.college}</MonoLabel>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: a.tier === 'ambassador' ? '#FFFFFF' : TIER_COLOUR[a.tier] }} />
            <Text style={[type.title, { color: sig.onViolet }]}>{TIER_NAME[a.tier]}</Text>
          </View>
          <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 4 }]}>
            {s.signups} signups this season · {s.active} active · {s.active_total} active all time
            {s.college_position ? ` · college #${s.college_position}` : ''}
          </Text>
        </View>
        {next ? (
          <View style={{ gap: 10 }}>
            <MonoLabel color={sig.onVioletSub}>Next: {TIER_NAME[next.tier]}</MonoLabel>
            <Bar label="Active referrals" value={s.active} target={next.refs} />
            <Bar label="Verified events" value={s.events} target={next.events} />
            {next.collegeTop ? (
              <Text style={[type.caption, { color: sig.onVioletSub }]}>
                College in the top {next.collegeTop}: {s.college_position ? `now #${s.college_position}` : 'not ranked yet (needs Rep from members)'}
              </Text>
            ) : null}
            <Text style={[type.caption, { color: sig.onViolet }]}>Unlocks: {next.rewards}</Text>
          </View>
        ) : (
          <Text style={[type.footnote, { color: sig.onViolet }]}>Top tier. Hold it through the season to keep the animated rewards.</Text>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <MonoLabel>Invite codes · {free.length} left of {st.codes.length}</MonoLabel>
          <Pressable onPress={() => setShowCodes((v) => !v)} hitSlop={8}>
            <Text style={[type.footnote, { color: c.ac }]}>{showCodes ? 'Hide' : 'Show all'}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(showCodes ? st.codes : free.slice(0, 4)).map((x) => (
            <Pressable
              key={x.code}
              disabled={x.used}
              onPress={() => share(x.code)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 0.5, borderColor: c.bd, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, opacity: x.used ? 0.4 : 1 }}
              accessibilityLabel={x.used ? `${x.code}, used` : `Share code ${x.code}`}
            >
              <Text style={{ fontFamily: mono, fontSize: 13, color: c.tx, textDecorationLine: x.used ? 'line-through' : 'none' }}>{x.code}</Text>
              {!x.used ? <Icon as={Share2} size={13} color={c.sub} /> : null}
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <MonoLabel>Referrals</MonoLabel>
        {st.referrals.length === 0 ? (
          <Text style={[type.footnote, { color: c.sub }]}>No signups yet. Share a code with a friend who&apos;s building something.</Text>
        ) : (
          st.referrals.map((r) => (
            <Pressable key={r.user_id} onPress={() => router.push(`/profile/${r.user_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
              <Avatar name={r.name} userId={r.user_id} size={30} />
              <View style={{ flex: 1 }}>
                <Text style={[type.callout, { color: c.tx }]}>{r.name}</Text>
                <Text style={[type.caption, { color: c.sub }]}>Joined {new Date(r.joined).toLocaleDateString([], { day: 'numeric', month: 'short' })}</Text>
              </View>
              <Tag label={r.active ? 'Active' : 'Counting'} tone={r.active ? 'green' : 'grey'} />
            </Pressable>
          ))
        )}
      </View>

      <View style={{ gap: 10 }}>
        <MonoLabel>Events · {s.events} verified this season{s.events_pending ? ` · ${s.events_pending} waiting` : ''}</MonoLabel>
        {st.events.map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.callout, { color: c.tx }]}>{e.title}</Text>
              <Text style={[type.caption, { color: c.sub }]}>
                {e.happened_on} · {e.attendees} attended
              </Text>
            </View>
            <Tag label={e.status === 'verified' ? 'Verified' : e.status === 'pending' ? 'Waiting' : 'Not verified'} tone={e.status === 'verified' ? 'green' : 'grey'} />
          </View>
        ))}
        <View style={{ borderRadius: 18, backgroundColor: c.s1, padding: 14, gap: 10 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>Log an event you ran</Text>
          <Input value={title} onChangeText={setTitle} placeholder="Build night: ship a portfolio in 3 hours" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input value={on} onChangeText={setOn} placeholder="YYYY-MM-DD" autoCapitalize="none" />
            </View>
            <View style={{ width: 110 }}>
              <Input value={att} onChangeText={(v) => setAtt(v.replace(/[^0-9]/g, ''))} placeholder="Attendees" keyboardType="number-pad" />
            </View>
          </View>
          <Input value={link} onChangeText={setLink} placeholder="Photo or event link (https://…), optional" autoCapitalize="none" />
          <Button
            title="Send for verification"
            small
            loading={busy}
            disabled={title.trim().length < 4 || !/^\d{4}-\d{2}-\d{2}$/.test(on)}
            onPress={async () => {
              if (await run(() => logAmbassadorEvent(title.trim(), on, Number(att || 0), link.trim()), 'Event sent. The team verifies it soon.')) {
                setTitle('');
                setAtt('');
                setLink('');
              }
            }}
          />
        </View>
      </View>
    </View>
  );
}

function Redeem({ busy, run }: { busy: boolean; run: Run }) {
  const [code, setCode] = useState('');
  return (
    <View style={{ borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 10 }}>
      <Text style={[type.bodyMedium, { color: c.tx }]}>Got an invite code?</Text>
      <Text style={[type.caption, { color: c.sub }]}>New members can enter a campus ambassador&apos;s code in their first 14 days.</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder="SY-XXXXXX" autoCapitalize="characters" />
        </View>
        <Button title="Use code" small loading={busy} disabled={code.trim().length < 5} onPress={() => run(() => redeemInviteCode(code.trim()), 'Code applied. Welcome aboard.')} />
      </View>
    </View>
  );
}

function AdminPanel({ data, busy, run }: { data: AmbassadorAdmin; busy: boolean; run: Run }) {
  const [handle, setHandle] = useState('');
  const [cosmetic, setCosmetic] = useState('title_team');
  const [days, setDays] = useState('30');
  const [reason, setReason] = useState('');
  const { state } = useStore();
  const target = Object.values(state.users).find((u) => u.username === handle.trim().replace(/^@/, '').toLowerCase());
  return (
    <View style={{ gap: 16, borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 18 }}>
      <MonoLabel>Admin · ambassadors</MonoLabel>
      <Text style={[type.bodyMedium, { color: c.tx }]}>Applications ({data.applications.length})</Text>
      {data.applications.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>No pending applications.</Text> : null}
      {data.applications.map((a) => (
        <View key={a.id} style={{ borderRadius: 16, backgroundColor: c.s1, padding: 14, gap: 6 }}>
          <Pressable onPress={() => router.push(`/profile/${a.user_id}`)}>
            <Text style={[type.bodyMedium, { color: c.tx }]}>
              {a.name} <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }}>@{a.username} · {a.rep} Rep</Text>
            </Text>
          </Pressable>
          <Text style={[type.caption, { color: c.sub }]}>
            {a.college} · {a.college_count}/3 ambassadors
          </Text>
          <Text style={[type.footnote, { color: c.tx }]}>{a.why}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Button title="Approve" small loading={busy} disabled={a.college_count >= 3} onPress={() => run(() => reviewAmbassador(a.id, true), `${a.name} is now an ambassador.`).then((ok) => { if (ok) winPattern(); })} />
            <Button title="Decline" small variant="secondary" onPress={() => run(() => reviewAmbassador(a.id, false), 'Declined.')} />
          </View>
        </View>
      ))}
      <Text style={[type.bodyMedium, { color: c.tx }]}>Events to verify ({data.events.length})</Text>
      {data.events.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>Nothing to verify.</Text> : null}
      {data.events.map((e) => (
        <View key={e.id} style={{ borderRadius: 16, backgroundColor: c.s1, padding: 14, gap: 4 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>{e.title}</Text>
          <Text style={[type.caption, { color: c.sub }]}>
            @{e.username} · {e.college ?? ''} · {e.happened_on} · {e.attendees} attended
          </Text>
          {e.link ? <Text style={[type.caption, { color: c.ac }]} numberOfLines={1}>{e.link}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Button title="Verify" small loading={busy} onPress={() => run(() => verifyAmbassadorEvent(e.id, true), 'Verified.')} />
            <Button title="Reject" small variant="secondary" onPress={() => run(() => verifyAmbassadorEvent(e.id, false), 'Rejected.')} />
          </View>
        </View>
      ))}
      <Text style={[type.bodyMedium, { color: c.tx }]}>Roster ({data.roster.length})</Text>
      {data.roster.map((r) => (
        <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.callout, { color: r.active ? c.tx : c.sub }]}>
              {r.name} · {TIER_NAME[r.tier]}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {r.college} · {r.stats?.active ?? 0} active · {r.stats?.events ?? 0} events
            </Text>
          </View>
          <Button title={r.active ? 'Pause' : 'Restore'} small variant="secondary" onPress={() => run(() => setAmbassadorActive(r.user_id, !r.active), r.active ? 'Paused.' : 'Restored.')} />
        </View>
      ))}
      <Text style={[type.bodyMedium, { color: c.tx }]}>Grant rewards</Text>
      <Input value={handle} onChangeText={setHandle} placeholder="@username" autoCapitalize="none" />
      <Text style={[type.caption, { color: target ? c.sub : c.faint }]}>{handle ? (target ? `${target.name} · ${target.rep} Rep` : 'No member with that username') : 'Pick a member by username'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {['title_team', 'banner_season', 'title_champion', 'cover_season'].map((id) => (
          <Chip key={id} label={id} selected={cosmetic === id} onPress={() => setCosmetic(id)} />
        ))}
      </View>
      <Button title="Give cosmetic" small disabled={!target} loading={busy} onPress={() => target && run(() => adminGrantCosmetic(target.id, cosmetic), 'Given.')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ width: 90 }}>
          <Input value={days} onChangeText={(v) => setDays(v.replace(/[^0-9]/g, ''))} placeholder="Days" keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Input value={reason} onChangeText={setReason} placeholder="Reason (e.g. hackathon winner)" />
        </View>
      </View>
      <Button
        title="Grant Pro"
        small
        variant="secondary"
        disabled={!target || !days || reason.trim().length < 3}
        loading={busy}
        onPress={() => target && run(() => adminGrantPro(target.id, Number(days), reason.trim()), 'Pro granted.')}
      />
      <Text style={[type.caption, weight(400), { color: c.faint }]}>No payments: Pro is only granted by rewards or here.</Text>
    </View>
  );
}
