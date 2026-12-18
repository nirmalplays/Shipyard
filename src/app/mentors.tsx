// Mentors: find a mentor (ranked by students' ratings) and book a 1:1, your 1:1s (requests to answer, upcoming, past),
// your own mentor hours, and rating classes / sessions you joined. Booking is Calendly-style (0116).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, GraduationCap, Star } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RateSheet, Stars } from '../components/MentorSheets';
import { AccentTitle, Avatar, Button, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { Booking, countdown, fmtWhen, MentorStanding, myBookings, myMentorStanding, needsMyAnswer, STATUS_LABEL } from '../data/booking';
import { mentorRanking, PendingRating, pendingRatings, RankedMentor } from '../data/growth';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Tab = 'ranking' | 'bookings';

export default function Mentors() {
  const { state, mode } = useStore();
  const params = useLocalSearchParams<{ tab?: string; rate?: string }>();
  const wide = useWide();
  const [tab, setTab] = useState<Tab>(params.tab === 'sessions' || params.tab === 'bookings' ? 'bookings' : 'ranking');
  const [ranking, setRanking] = useState<RankedMentor[] | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [standing, setStanding] = useState<MentorStanding | null>(null);
  const [pending, setPending] = useState<PendingRating[]>([]);
  const [rating, setRating] = useState<PendingRating | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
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
  const others = (ranking ?? []).filter((m) => m.id !== meId);
  const pad = wide ? 32 : 16;
  const all = bookings ?? [];
  const answer = all.filter(needsMyAnswer);
  const upcoming = all.filter((b) => !needsMyAnswer(b) && (b.status === 'pending' || (b.status === 'confirmed' && b.starts_at && new Date(b.starts_at).getTime() + b.minutes * 60_000 > now)));
  const past = all.filter((b) => !answer.includes(b) && !upcoming.includes(b));
  const badge = answer.length + upcoming.filter((b) => b.status === 'confirmed').length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: 760, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.sub} />}
      >
        <View style={{ paddingHorizontal: pad, paddingTop: 8 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/learn'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <AccentTitle text="Learn from the" accent="best." />
          <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>
            Mentors ranked by students&apos; ratings. Pick a free time in their calendar and it&apos;s booked: a private video 1:1, no DMs needed.
          </Text>
        </View>

        {mode !== 'cloud' ? (
          <View style={{ paddingHorizontal: pad, marginTop: 20 }}>
            <Empty title="Mentors need an account" body="Sign up to book 1:1s and rate your classes." />
          </View>
        ) : (
          <>
            {pending.length ? (
              <View style={{ marginHorizontal: pad, marginTop: 18, borderRadius: 20, padding: 14, gap: 10, backgroundColor: sig.violet }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon as={Star} size={18} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={[type.callout, weight(600), { color: '#FFFFFF', flex: 1 }]}>Rate your recent {pending.length === 1 ? 'class' : `classes (${pending.length})`}</Text>
                </View>
                {pending.slice(0, 3).map((p) => (
                  <Pressable key={p.kind + p.ref_id} onPress={() => setRating(p)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)' }}>
                    <Avatar userId={p.mentor_id} name={p.mentor_name} size={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]} numberOfLines={1}>
                        {p.mentor_name} <Text style={{ color: sig.onVioletSub, ...weight(400) }}>· {p.role}</Text>
                      </Text>
                      <Text style={[type.caption, { color: sig.onVioletSub }]} numberOfLines={1}>
                        {p.title}
                      </Text>
                    </View>
                    <Text style={[type.footnote, weight(600), { color: '#FFFFFF' }]}>Rate</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: pad, marginTop: 20 }} accessibilityRole="tablist">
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
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 8 }}>
                {!others.length ? <Empty title="No mentors yet" body="Mentors appear here once they're certified or approved." /> : null}
                {others.map((m, i) => (
                  <Pressable
                    key={m.id}
                    onPress={() => router.push(`/profile/${m.id}`)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: i < 3 && m.count ? sig.gold + '66' : c.bd })}
                  >
                    <Text style={{ fontFamily: mono, fontSize: 13, width: 26, textAlign: 'center', color: i < 3 && m.count ? sig.gold : c.sub, ...weight(600) }}>{i + 1}</Text>
                    <Avatar userId={m.id} name={m.name} size={44} />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
                        {m.name}{' '}
                        <Text style={{ color: c.sub, ...weight(400) }}>· {m.role === 'mentor' ? 'Mentor' : m.role === 'submentor' ? 'Sub-mentor' : 'Certified'}</Text>
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {m.count ? (
                          <>
                            <Stars value={Number(m.avg)} size={12} />
                            <Text style={[type.caption, { color: c.sub }]}>
                              {Number(m.avg).toFixed(1)} ({m.count})
                            </Text>
                          </>
                        ) : (
                          <Text style={[type.caption, { color: c.sub }]}>No ratings yet</Text>
                        )}
                        {m.taught ? <Text style={[type.caption, { color: c.sub }]}>· taught {m.taught}</Text> : null}
                      </View>
                      {m.certs.length ? (
                        <Text style={[type.caption, { color: c.ac }]} numberOfLines={1}>
                          ✓ {m.certs.slice(0, 3).map((x) => (x.pct != null ? `${x.name} ${x.pct}%` : x.name)).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    {m.bookable ? (
                      <View style={{ alignItems: 'flex-end', gap: 3 }}>
                        <Button title="Book 1:1" small onPress={() => router.push(`/book/${m.id}`)} />
                        <Text style={[type.caption, { color: m.next_free ? sig.openToWork : c.sub, fontSize: 10 }]} numberOfLines={1}>
                          {m.next_free ? `Free ${fmtWhen(m.next_free).replace(' · ', ', ')}` : 'Suggest a time'}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            {ranking && tab === 'bookings' ? (
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 10 }}>
                {answer.length ? (
                  <>
                    <MonoLabel>Needs your answer</MonoLabel>
                    {answer.map((b) => <BookingRow key={b.id} b={b} now={now} highlight />)}
                  </>
                ) : null}
                <MonoLabel style={{ marginTop: answer.length ? 6 : 0 }}>Upcoming</MonoLabel>
                {!upcoming.length ? <Text style={[type.callout, { color: c.sub }]}>Nothing booked. Find a mentor and pick a free time.</Text> : null}
                {upcoming.map((b) => <BookingRow key={b.id} b={b} now={now} />)}
                {past.length ? (
                  <>
                    <MonoLabel style={{ marginTop: 6 }}>Past</MonoLabel>
                    {past.slice(0, 20).map((b) => <BookingRow key={b.id} b={b} now={now} />)}
                  </>
                ) : null}
              </View>
            ) : null}

            {/* Me as a mentor */}
            {standing ? (
              <Pressable
                onPress={() => router.push(standing.can_teach ? '/mentor-settings' : '/mentor-apply')}
                accessibilityRole="link"
                style={({ pressed }) => ({ marginHorizontal: pad, marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
              >
                <Icon as={standing.can_teach ? CalendarDays : GraduationCap} size={22} color={c.ac} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]}>
                    {standing.can_teach ? (standing.hours.length ? 'Your mentor hours' : 'Set your mentor hours') : standing.application && ['pending', 'more_info'].includes(standing.application.status) ? 'Mentor application' : 'Become a mentor'}
                  </Text>
                  <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                    {standing.can_teach
                      ? standing.settings?.paused
                        ? 'Bookings paused. Tap to turn them back on.'
                        : standing.hours.length
                          ? `${standing.hours.length} time block${standing.hours.length === 1 ? '' : 's'} a week · ${standing.completed} session${standing.completed === 1 ? '' : 's'} done${me?.count ? ` · ${Number(me.avg).toFixed(1)}★` : ''}`
                          : 'Students can only book you once you add weekly hours.'
                      : standing.application?.status === 'more_info'
                        ? 'The team asked for more details.'
                        : standing.application?.status === 'pending'
                          ? 'Under review. You will get a notification.'
                          : 'Teach 1:1s in topics you know. Score 70%+ on a Skill Check or apply.'}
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

function BookingRow({ b, now, highlight }: { b: Booking; now: number; highlight?: boolean }) {
  const live = b.status === 'confirmed' && b.starts_at && new Date(b.starts_at).getTime() + b.minutes * 60_000 > now;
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
          {b.starts_at ? fmtWhen(b.starts_at) : 'Time not set'} · {b.minutes} min{b.topic_name ? ` · ${b.topic_name}` : ''}
        </Text>
        <Text style={[type.caption, weight(600), { color: highlight ? sig.gold : live ? sig.openToWork : c.sub }]} numberOfLines={1}>
          {highlight ? 'Pick a time' : live && b.starts_at ? `Confirmed · ${countdown(b.starts_at, now)}` : b.status === 'pending' ? (b.proposed_by_me ? 'Waiting for an answer' : 'Pick a time') : STATUS_LABEL[b.status]}
        </Text>
      </View>
      <Icon as={ChevronRight} size={18} color={c.sub} />
    </Pressable>
  );
}
