// Mentors tab: every mentor as a profile card (rank, rating, skills, sessions, next free time) with a skill filter and
// search; tap a card to book a 1:1. Mentors see their own 1:1 schedule and requests at the top. "My 1:1s" lists
// requests to answer, upcoming and past sessions. Every booking is a request the mentor confirms (0118).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, CalendarDays, ChevronRight, Clock3, GraduationCap, Search, Star } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RateSheet, Stars } from '../../components/MentorSheets';
import { Avatar, Button, Empty, Icon, MonoLabel, useWide } from '../../components/ui';
import { acceptBookingTime, Booking, countdown, fmtDay, fmtTime, fmtWhen, MentorStanding, myBookings, myMentorStanding, needsMyAnswer, STATUS_LABEL } from '../../data/booking';
import { mentorRanking, PendingRating, pendingRatings, RankedMentor } from '../../data/growth';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

type Tab = 'ranking' | 'bookings';

/** Skills a mentor can be booked for: certified (with % if shown) plus admin-approved topics. */
function skillsOf(m: RankedMentor) {
  const seen = new Set<string>();
  const out: { topic: string; label: string }[] = [];
  for (const x of m.certs) {
    if (seen.has(x.topic)) continue;
    seen.add(x.topic);
    out.push({ topic: x.topic, label: x.pct != null ? `${x.name} · ${x.pct}%` : x.name });
  }
  for (const x of m.approved ?? []) {
    if (seen.has(x.topic)) continue;
    seen.add(x.topic);
    out.push({ topic: x.topic, label: x.name });
  }
  return out;
}

export default function Mentors() {
  const { state, mode } = useStore();
  const params = useLocalSearchParams<{ tab?: string; rate?: string }>();
  const wide = useWide();
  const { width: winW } = useWindowDimensions();
  const cols = winW >= 1350 ? 3 : wide || winW >= 700 ? 2 : 1;
  const [tab, setTab] = useState<Tab>(params.tab === 'sessions' || params.tab === 'bookings' ? 'bookings' : 'ranking');
  const [ranking, setRanking] = useState<RankedMentor[] | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [standing, setStanding] = useState<MentorStanding | null>(null);
  const [pending, setPending] = useState<PendingRating[]>([]);
  const [rating, setRating] = useState<PendingRating | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [skill, setSkill] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const meId = state.meId ?? '';

  const load = useCallback(async () => {
    const [r, b, p, st] = await Promise.all([
      mentorRanking().catch(() => []),
      myBookings().catch(() => []),
      pendingRatings().catch(() => []),
      myMentorStanding().catch(() => null),
    ]);
    setRanking(r);
    setBookings(b);
    setPending(p);
    setStanding(st);
    setNow(Date.now());
    // Opened from a "Rate your class" notification: jump straight into the first one.
    if (params.rate && p.length) setRating((cur) => cur ?? p[0]);
  }, [params.rate]);
  useFocusEffect(
    useCallback(() => {
      if (mode === 'cloud') load();
    }, [mode, load]),
  );

  const me = ranking?.find((m) => m.id === meId);
  const others = useMemo(() => (ranking ?? []).filter((m) => m.id !== meId), [ranking, meId]);
  const allSkills = useMemo(() => {
    const map = new Map<string, { topic: string; name: string; n: number }>();
    for (const m of others)
      for (const s of [...m.certs.map((x) => ({ topic: x.topic, name: x.name })), ...(m.approved ?? [])]) {
        const cur = map.get(s.topic);
        map.set(s.topic, { topic: s.topic, name: s.name, n: (cur?.n ?? 0) + 1 });
      }
    return [...map.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [others]);
  const needle = q.trim().toLowerCase();
  const shown = others.filter(
    (m) =>
      (!skill || skillsOf(m).some((s) => s.topic === skill)) &&
      (!needle || m.name.toLowerCase().includes(needle) || m.username.toLowerCase().includes(needle) || skillsOf(m).some((s) => s.label.toLowerCase().includes(needle))),
  );
  const pad = wide ? 32 : 16;
  const all = bookings ?? [];
  const answer = all.filter(needsMyAnswer);
  const upcoming = all.filter((b) => !needsMyAnswer(b) && (b.status === 'pending' || (b.status === 'confirmed' && b.starts_at && new Date(b.starts_at).getTime() + b.minutes * 60_000 > now)));
  const past = all.filter((b) => !answer.includes(b) && !upcoming.includes(b));
  const badge = answer.length + upcoming.filter((b) => b.status === 'confirmed').length;
  const mentorRequests = answer.filter((b) => b.role === 'mentor').length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: 1180, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.sub} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginHorizontal: pad, marginTop: 16, borderRadius: 28, overflow: 'hidden', padding: wide ? 28 : 20, gap: 14 }}>
          <Svg style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="mentorsHero" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#6D4AFF" />
                <Stop offset="0.55" stopColor="#4B2FD1" />
                <Stop offset="1" stopColor="#1E1460" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#mentorsHero)" />
          </Svg>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: wide ? 40 : 32, lineHeight: wide ? 44 : 36, letterSpacing: -1.2, color: '#FFFFFF', ...weight(600) }}>Find your mentor</Text>
            <Text style={[type.callout, { color: 'rgba(255,255,255,0.8)', maxWidth: 560 }]}>
              Students who&apos;ve done it, ranked by ratings. Request a free time, they confirm, and you meet in a private video 1:1.
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              `${others.length} mentor${others.length === 1 ? '' : 's'}`,
              `${allSkills.length} skill${allSkills.length === 1 ? '' : 's'}`,
              'Free 1:1s',
            ].map((t) => (
              <View key={t} style={{ paddingHorizontal: 12, height: 28, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}>
                <Text style={[type.caption, weight(600), { color: '#FFFFFF' }]}>{t}</Text>
              </View>
            ))}
          </View>
          {mode === 'cloud' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.96)' }}>
              <Icon as={Search} size={18} color="#5B5B66" />
              <TextInput
                value={q}
                onChangeText={(t) => {
                  setQ(t);
                  if (t) setTab('ranking');
                }}
                placeholder="Search mentors or skills, e.g. React, DSA"
                placeholderTextColor="#8A8A96"
                style={[type.body, { flex: 1, color: '#111118' }]}
              />
            </View>
          ) : null}
        </View>

        {mode !== 'cloud' ? (
          <View style={{ paddingHorizontal: pad, marginTop: 20 }}>
            <Empty title="Mentors need an account" body="Sign up to book 1:1s and rate your classes." />
          </View>
        ) : (
          <>
            {/* Mentors: your own schedule first. */}
            {standing?.can_teach ? (
              <View style={{ marginHorizontal: pad, marginTop: 16, padding: 16, borderRadius: 22, backgroundColor: sig.violet, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icon as={CalendarDays} size={20} color="#FFFFFF" />
                  <Text style={[type.headline, { color: '#FFFFFF', flex: 1 }]}>Your 1:1 schedule</Text>
                </View>
                <Text style={[type.footnote, { color: sig.onVioletSub }]}>
                  {standing.settings?.paused
                    ? 'Bookings are paused. Turn them back on to take requests.'
                    : standing.settings?.mode === 'open'
                      ? 'Open calendar: students can request any free time in your daily window.'
                      : standing.hours.length || standing.dates?.length
                        ? `${standing.hours.length} weekly block${standing.hours.length === 1 ? '' : 's'}${standing.dates?.length ? ` + ${standing.dates.length} date${standing.dates.length === 1 ? '' : 's'}` : ''} · ${standing.completed} session${standing.completed === 1 ? '' : 's'} done${me?.count ? ` · ${Number(me.avg).toFixed(1)}★` : ''}`
                        : 'Set when you’re free so students can request you.'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => router.push('/mentor-settings')}
                    accessibilityRole="button"
                    style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={[type.callout, weight(600), { color: sig.violet }]}>Set my schedule</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      haptic('tick');
                      setTab('bookings');
                    }}
                    accessibilityRole="button"
                    style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]}>{mentorRequests ? `${mentorRequests} request${mentorRequests === 1 ? '' : 's'} waiting` : 'My 1:1s'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {pending.length ? (
              <View style={{ marginHorizontal: pad, marginTop: 14, borderRadius: 20, padding: 14, gap: 10, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon as={Star} size={18} color={sig.gold} fill={sig.gold} />
                  <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>Rate your recent {pending.length === 1 ? 'class' : `classes (${pending.length})`}</Text>
                </View>
                {pending.slice(0, 3).map((p) => (
                  <Pressable key={p.kind + p.ref_id} onPress={() => setRating(p)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.s2 }}>
                    <Avatar userId={p.mentor_id} name={p.mentor_name} size={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
                        {p.mentor_name} <Text style={{ color: c.sub, ...weight(400) }}>· {p.role}</Text>
                      </Text>
                      <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                        {p.title}
                      </Text>
                    </View>
                    <Text style={[type.footnote, weight(600), { color: c.ac }]}>Rate</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {/* Mentors: new requests up front, with the student's name and the time they asked for. */}
            {ranking && mentorRequests && tab === 'ranking' ? (
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 10 }}>
                <MonoLabel>Requests for you</MonoLabel>
                {answer.filter((b) => b.role === 'mentor').map((b) => <RequestCard key={b.id} b={b} now={now} onDone={load} />)}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: pad, marginTop: 18 }} accessibilityRole="tablist">
              {(['ranking', 'bookings'] as Tab[]).map((t) => {
                const on = tab === t;
                return (
                  <Pressable key={t} onPress={() => { haptic('tick'); setTab(t); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}>
                    <Text style={[type.callout, weight(500), { color: on ? c.bg : c.tx }]}>
                      {t === 'ranking' ? 'Find a mentor' : `My 1:1s${badge ? ` · ${badge}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!ranking ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}

            {ranking && tab === 'ranking' ? (
              <View style={{ marginTop: 14, gap: 12 }}>
                {allSkills.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: pad }}>
                    {[{ topic: null as string | null, name: 'All skills', n: others.length }, ...allSkills].map((s) => {
                      const on = skill === s.topic;
                      return (
                        <Pressable key={s.topic ?? 'all'} onPress={() => { haptic('tick'); setSkill(s.topic); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? c.ac : c.s1, borderWidth: on ? 0 : 0.5, borderColor: c.bd }}>
                          <Text style={[type.footnote, weight(on ? 600 : 500), { color: on ? '#FFFFFF' : c.tx }]}>
                            {s.name} <Text style={{ color: on ? 'rgba(255,255,255,0.75)' : c.sub }}>{s.n}</Text>
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
                <View style={{ paddingHorizontal: pad, gap: 14, flexDirection: 'row', flexWrap: 'wrap' }}>
                  {!others.length ? <Empty title="No mentors yet" body="Mentors appear here once they pass a mentor test or are approved." /> : null}
                  {others.length && !shown.length ? <Text style={[type.callout, { color: c.sub }]}>No mentors match that. Try another skill.</Text> : null}
                  {shown.map((m) => (
                    <MentorCard key={m.id} m={m} rank={others.indexOf(m) + 1} cols={cols} />
                  ))}
                </View>
              </View>
            ) : null}

            {ranking && tab === 'bookings' ? (
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 10 }}>
                {answer.length ? (
                  <>
                    <MonoLabel>Needs your answer</MonoLabel>
                    {answer.map((b) => <RequestCard key={b.id} b={b} now={now} onDone={load} />)}
                  </>
                ) : null}
                <MonoLabel style={{ marginTop: answer.length ? 6 : 0 }}>Upcoming</MonoLabel>
                {!upcoming.length ? <Text style={[type.callout, { color: c.sub }]}>Nothing booked. Find a mentor and request a free time.</Text> : null}
                {upcoming.map((b) => <BookingRow key={b.id} b={b} now={now} />)}
                {past.length ? (
                  <>
                    <MonoLabel style={{ marginTop: 6 }}>Past</MonoLabel>
                    {past.slice(0, 20).map((b) => <BookingRow key={b.id} b={b} now={now} />)}
                  </>
                ) : null}
              </View>
            ) : null}

            {/* Not a mentor yet */}
            {standing && !standing.can_teach ? (
              <Pressable
                onPress={() => router.push('/mentor-apply')}
                accessibilityRole="link"
                style={({ pressed }) => ({ marginHorizontal: pad, marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
              >
                <Icon as={GraduationCap} size={22} color={c.ac} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]}>
                    {standing.application && ['pending', 'more_info'].includes(standing.application.status) ? 'Your mentor application' : 'Become a mentor'}
                  </Text>
                  <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                    {standing.application?.status === 'more_info'
                      ? 'The team asked for more details.'
                      : standing.application?.status === 'pending'
                        ? 'Under review. You will get a notification.'
                        : 'Pass a mentor test (70%+) and you’re a mentor instantly, or apply.'}
                  </Text>
                </View>
                <Icon as={ChevronRight} size={18} color={c.sub} />
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
      <RateSheet item={rating} onClose={() => setRating(null)} onDone={() => { setRating(null); load(); }} />
    </SafeAreaView>
  );
}

/** One mentor as a profile card: tap anywhere to book; "Profile" opens their full profile. */
function MentorCard({ m, rank, cols }: { m: RankedMentor; rank: number; cols: number }) {
  const skills = skillsOf(m);
  const top = rank <= 3 && m.count > 0;
  const certified = m.certs.length > 0;
  const book = () => {
    haptic('tap');
    router.push(`/book/${m.id}`);
  };
  const width = cols === 3 ? '31.9%' : cols === 2 ? '48.6%' : '100%';
  return (
    <Pressable
      onPress={m.bookable ? book : () => router.push(`/profile/${m.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${m.name}, rank ${rank}${m.count ? `, ${Number(m.avg).toFixed(1)} stars` : ''}. ${m.bookable ? 'Book a 1:1' : 'Open profile'}`}
      style={(st) => {
        const hovered = (st as { hovered?: boolean }).hovered;
        return {
          width,
          padding: 18,
          gap: 14,
          borderRadius: 24,
          backgroundColor: st.pressed ? c.s2 : c.s1,
          borderWidth: 1,
          borderColor: top ? sig.gold + '99' : hovered ? c.ac + '88' : c.bd,
          transform: [{ translateY: hovered ? -2 : 0 }],
        };
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
        <View>
          <View style={{ padding: 3, borderRadius: 40, borderWidth: 2, borderColor: top ? sig.gold : c.ac + '66' }}>
            <Avatar userId={m.id} name={m.name} size={60} />
          </View>
          <View style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 28, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: top ? sig.gold : c.tx, borderWidth: 2, borderColor: c.s1 }}>
            <Text style={{ fontFamily: mono, fontSize: 11, color: top ? '#1A1300' : c.bg, ...weight(600) }}>#{rank}</Text>
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[type.headline, { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>
              {m.name}
            </Text>
            {certified ? <Icon as={BadgeCheck} size={16} color={c.ac} /> : null}
          </View>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            @{m.username}
            {m.college ? ` · ${m.college}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
            {m.count ? (
              <>
                <Stars value={Number(m.avg)} size={13} />
                <Text style={[type.footnote, weight(600), { color: c.tx }]}>{Number(m.avg).toFixed(1)}</Text>
                <Text style={[type.caption, { color: c.sub }]}>({m.count})</Text>
              </>
            ) : (
              <View style={{ paddingHorizontal: 8, height: 20, borderRadius: 10, justifyContent: 'center', backgroundColor: sig.gold + '22' }}>
                <Text style={[type.caption, weight(600), { color: sig.gold, fontSize: 11 }]}>New mentor</Text>
              </View>
            )}
            {m.taught ? <Text style={[type.caption, { color: c.sub }]}>· {m.taught} session{m.taught === 1 ? '' : 's'}</Text> : null}
          </View>
        </View>
      </View>

      {skills.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {skills.slice(0, 5).map((s) => (
            <View key={s.topic} style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center', backgroundColor: c.ac + '1F', borderWidth: 0.5, borderColor: c.ac + '44' }}>
              <Text style={[type.caption, weight(600), { color: c.ac }]}>{s.label}</Text>
            </View>
          ))}
          {skills.length > 5 ? <Text style={[type.caption, { color: c.sub, alignSelf: 'center' }]}>+{skills.length - 5}</Text> : null}
        </View>
      ) : null}

      <View style={{ height: 0.5, backgroundColor: c.bd }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon as={Clock3} size={15} color={m.bookable && m.next_free ? sig.openToWork : c.sub} />
        <Text style={[type.footnote, weight(600), { color: m.bookable && m.next_free ? sig.openToWork : c.sub, flex: 1 }]} numberOfLines={1}>
          {!m.bookable ? 'Not taking 1:1s right now' : m.next_free ? `Next free · ${fmtWhen(m.next_free)}` : 'No set hours · suggest a time'}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Profile" small variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/profile/${m.id}`)} />
        {m.bookable ? <Button title="Book 1:1" small style={{ flex: 2 }} onPress={book} /> : null}
      </View>
    </Pressable>
  );
}

function BookingRow({ b, now, highlight }: { b: Booking; now: number; highlight?: boolean }) {
  const live = b.status === 'confirmed' && b.starts_at && new Date(b.starts_at).getTime() + b.minutes * 60_000 > now;
  const when = b.starts_at ?? b.proposals?.[0] ?? null;
  return (
    <Pressable
      onPress={() => router.push(`/booking/${b.id}`)}
      accessibilityRole="link"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: highlight ? 1 : 0.5, borderColor: highlight ? sig.gold : c.bd })}
    >
      <Avatar userId={b.other_id} name={b.other_name} size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
          {b.role === 'mentor' ? `Mentoring ${b.other_name}` : `With ${b.other_name}`}
        </Text>
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          {when ? `${b.starts_at ? '' : 'Asked for '}${fmtWhen(when)}` : 'Time not set'} · {b.minutes} min{b.topic_name ? ` · ${b.topic_name}` : ''}
        </Text>
        <Text style={[type.caption, weight(600), { color: highlight ? sig.gold : live ? sig.openToWork : c.sub }]} numberOfLines={1}>
          {highlight
            ? b.role === 'mentor' && b.status === 'pending'
              ? 'New request · confirm or suggest a time'
              : 'Pick a time'
            : live && b.starts_at
              ? `Confirmed · ${countdown(b.starts_at, now)}`
              : b.status === 'pending'
                ? 'Waiting for an answer'
                : STATUS_LABEL[b.status]}
        </Text>
      </View>
      <Icon as={ChevronRight} size={18} color={c.sub} />
    </Pressable>
  );
}

/** A request waiting on me: the other person's name and the asked-for time(s) stand out, confirm in one tap. */
function RequestCard({ b, now, onDone }: { b: Booking; now: number; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const times = (b.proposals?.length ? b.proposals : b.starts_at ? [b.starts_at] : []).filter((t) => new Date(t).getTime() > now);
  const isNew = b.role === 'mentor' && b.status === 'pending';
  const confirm = async (t: string) => {
    setBusy(t);
    setErr('');
    try {
      await acceptBookingTime(b.id, t);
      haptic('success');
      onDone();
    } catch (e) {
      setErr((e as Error).message || 'Could not confirm.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ width: '100%', maxWidth: 720, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 1.5, borderColor: sig.gold, gap: 12 }}>
      <Pressable onPress={() => router.push(`/booking/${b.id}`)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar userId={b.other_id} name={b.other_name} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[type.caption, weight(600), { color: sig.gold }]} numberOfLines={1}>
            {isNew ? 'NEW 1:1 REQUEST' : b.status === 'confirmed' ? 'WANTS TO RESCHEDULE' : 'SUGGESTED NEW TIMES'}
          </Text>
          <Text style={{ fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: c.tx, ...weight(600) }} numberOfLines={1}>
            {b.other_name}
          </Text>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            {b.minutes} min{b.topic_name ? ` · ${b.topic_name}` : ''}{b.status === 'confirmed' && b.starts_at ? ` · now ${fmtWhen(b.starts_at)}` : ''}
          </Text>
        </View>
        <Icon as={ChevronRight} size={18} color={c.sub} />
      </Pressable>
      {b.agenda ? (
        <Text style={[type.footnote, { color: c.tx }]} numberOfLines={2}>
          &ldquo;{b.agenda}&rdquo;
        </Text>
      ) : null}
      {times.map((t) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.s2 }}>
          <Icon as={CalendarDays} size={18} color={sig.gold} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.callout, weight(600), { color: c.tx }]}>{fmtTime(t)}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{fmtDay(t)} · {countdown(t, now)}</Text>
          </View>
          <Button title="Confirm" small loading={busy === t} disabled={!!busy} onPress={() => confirm(t)} />
        </View>
      ))}
      {!times.length ? <Text style={[type.caption, { color: c.sub }]}>The suggested times have passed. Suggest new ones.</Text> : null}
      {err ? <Text style={[type.caption, { color: c.danger }]}>{err}</Text> : null}
      <Button
        title="Suggest other times"
        variant="neutral"
        small
        onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.mentor_id, propose: b.id, minutes: String(b.minutes) } })}
      />
    </View>
  );
}
