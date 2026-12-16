// Mentors: the ranking (by students' ratings), 1:1 booking, your sessions, and rating classes / sessions you joined.
// Ratings come after each live class (for whoever hosted: mentor or sub-mentor) and each 1:1 session (0097).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarDays, ChevronLeft, MessageCircle, Star } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookSheet, OpenSlotForm, RateSheet, slotTime, Stars } from '../components/MentorSheets';
import { AccentTitle, Avatar, Button, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { cancelSlot, mentorRanking, mySessions, PendingRating, pendingRatings, RankedMentor, Slot } from '../data/growth';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Tab = 'ranking' | 'sessions';

export default function Mentors() {
  const { state, actions, mode, showToast } = useStore();
  const params = useLocalSearchParams<{ tab?: string; rate?: string }>();
  const wide = useWide();
  const [tab, setTab] = useState<Tab>(params.tab === 'sessions' ? 'sessions' : 'ranking');
  const [ranking, setRanking] = useState<RankedMentor[] | null>(null);
  const [sessions, setSessions] = useState<Slot[] | null>(null);
  const [pending, setPending] = useState<PendingRating[]>([]);
  const [rating, setRating] = useState<PendingRating | null>(null);
  const [booking, setBooking] = useState<{ id: string; name: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const meId = state.meId ?? '';

  const load = useCallback(async () => {
    const [r, s, p] = await Promise.all([mentorRanking().catch(() => []), mySessions().catch(() => []), pendingRatings().catch(() => [])]);
    setRanking(r);
    setSessions(s);
    setPending(p);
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
  const upcoming = (sessions ?? []).filter((s) => new Date(s.starts_at).getTime() + s.minutes * 60_000 > now);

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
            Mentors ranked by students&apos; ratings after every class and 1:1. Book a 1:1 with anyone who has open times.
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
              {(['ranking', 'sessions'] as Tab[]).map((t) => {
                const on = tab === t;
                return (
                  <Pressable key={t} onPress={() => { haptic('tick'); setTab(t); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}>
                    <Text style={[type.callout, weight(500), { color: on ? c.bg : c.tx }]}>
                      {t === 'ranking' ? 'Ranking' : `My 1:1s${upcoming.length ? ` · ${upcoming.length}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!ranking ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}

            {ranking && tab === 'ranking' ? (
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 8 }}>
                {!others.length ? <Empty title="No mentors yet" body="Mentors appear here once they're certified. Take the Skill Check to become one." /> : null}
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
                    {m.open_slots ? <Button title="Book 1:1" small onPress={() => setBooking({ id: m.id, name: m.name })} /> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            {ranking && tab === 'sessions' ? (
              <View style={{ paddingHorizontal: pad, marginTop: 14, gap: 10 }}>
                {me ? (
                  <View style={{ borderRadius: 20, padding: 16, gap: 10, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Icon as={CalendarDays} size={18} color={c.ac} />
                      <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>Offer 1:1 time</Text>
                      {me.count ? (
                        <Text style={[type.caption, { color: c.sub }]}>
                          You: {Number(me.avg).toFixed(1)}★ ({me.count})
                        </Text>
                      ) : null}
                    </View>
                    {showForm ? (
                      <OpenSlotForm topics={me.certs} onAdded={() => { setShowForm(false); load(); }} />
                    ) : (
                      <Button title="Open a slot" variant="secondary" small onPress={() => setShowForm(true)} style={{ alignSelf: 'flex-start' }} />
                    )}
                  </View>
                ) : (
                  <Text style={[type.footnote, { color: c.sub }]}>Want to offer 1:1s? Get a certified Skill Check score of 70%+ in a topic.</Text>
                )}
                <MonoLabel style={{ marginTop: 6 }}>Upcoming</MonoLabel>
                {!upcoming.length ? <Text style={[type.callout, { color: c.sub }]}>Nothing booked yet. Pick a mentor from the Ranking.</Text> : null}
                {upcoming.map((s) => {
                  const other = s.mine ? s.booked_by : s.mentor_id;
                  const otherName = s.mine ? s.booker_name : s.mentor_name;
                  return (
                    <View key={s.id} style={{ padding: 12, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 6 }}>
                      <Text style={[type.callout, weight(600), { color: c.tx }]}>
                        {slotTime(s.starts_at)} · {s.minutes} min
                      </Text>
                      <Text style={[type.caption, { color: c.sub }]}>
                        {s.mine ? (s.status === 'booked' ? `You teach ${otherName ?? 'someone'}` : 'Open: waiting for a booking') : `With ${otherName}`}
                        {s.topic_name ? ` · ${s.topic_name}` : ''}
                        {s.booking_note ? ` · "${s.booking_note}"` : ''}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                        {other && s.status === 'booked' ? (
                          <Button
                            title="Message"
                            small
                            icon={MessageCircle}
                            onPress={async () => {
                              const cid = await actions.openDM(other);
                              router.push(`/chat/${cid}`);
                            }}
                          />
                        ) : null}
                        <Button
                          title={s.mine ? 'Cancel slot' : 'Cancel booking'}
                          small
                          variant="secondary"
                          onPress={async () => {
                            try {
                              await cancelSlot(s.id);
                              showToast(s.mine ? 'Slot cancelled.' : 'Booking cancelled. They were told.');
                              load();
                            } catch (e) {
                              showToast(e instanceof Error ? e.message : String(e));
                            }
                          }}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      <RateSheet item={rating} onClose={() => setRating(null)} onDone={() => { setRating(null); load(); }} />
      <BookSheet mentor={booking} onClose={() => { setBooking(null); load(); }} />
    </SafeAreaView>
  );
}
