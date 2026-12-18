// Book a 1:1 with a mentor, Calendly-style: pick topic + length, a day, then one of the mentor's free times (busy times
// are shown locked). Booking a free time is confirmed at once. "None of these work?" suggests up to 3 other times
// for the mentor to accept. Also used to move a booking (?move=<id>) or propose new times for one (?propose=<id>).
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, ChevronLeft, Lock, Plus, Star, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KAV } from '../../components/KAV';
import { Sheet } from '../../components/Sheet';
import { Avatar, Button, Empty, Icon, MonoLabel } from '../../components/ui';
import {
  Availability,
  bookMentor,
  dayKey,
  fmtDay,
  fmtTime,
  fmtWhen,
  mentorAvailability,
  moveBooking,
  proposeBookingTimes,
  suggestMentorTimes,
} from '../../data/booking';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const SUGGEST_TIMES = Array.from({ length: 36 }, (_, i) => 6 * 60 + i * 30); // 6:00 AM .. 11:30 PM

export default function BookMentor() {
  const { id, move, propose, minutes: minParam } = useLocalSearchParams<{ id: string; move?: string; propose?: string; minutes?: string }>();
  const { showToast } = useStore();
  const [av, setAv] = useState<Availability | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | undefined>(minParam ? Number(minParam) : undefined);
  const [topic, setTopic] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [agenda, setAgenda] = useState('');
  const [link, setLink] = useState('');
  const [suggest, setSuggest] = useState(!!propose);
  const [times, setTimes] = useState<string[]>([]);
  const [sDay, setSDay] = useState(1);
  const [sMin, setSMin] = useState(19 * 60);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const mode: 'book' | 'move' | 'propose' = move ? 'move' : propose ? 'propose' : 'book';

  const apply = useCallback((a: Availability) => {
    setAv(a);
    setMinutes(a.minutes);
    setTopic((t) => t ?? a.topics[0]?.topic ?? null);
    setError(null);
  }, []);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const load = (len?: number) => mentorAvailability(id, len).then(apply).catch(fail);
  useEffect(() => {
    let live = true;
    mentorAvailability(id, minParam ? Number(minParam) : undefined)
      .then((a) => live && apply(a))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id, minParam, apply]);

  // Days that have any bookable time, in the viewer's time zone.
  const days = useMemo(() => {
    const m = new Map<string, { key: string; date: Date; free: number; total: number }>();
    for (const s of av?.grid ?? []) {
      const k = dayKey(s.at);
      const d = m.get(k) ?? { key: k, date: new Date(s.at), free: 0, total: 0 };
      d.total++;
      if (!s.busy) d.free++;
      m.set(k, d);
    }
    return [...m.values()];
  }, [av]);
  const activeDay = day && days.some((d) => d.key === day) ? day : days.find((d) => d.free)?.key ?? days[0]?.key ?? null;
  const slots = (av?.grid ?? []).filter((s) => dayKey(s.at) === activeDay);

  if (error) {
    return (
      <Shell>
        <Empty title="Can't open booking" body={error} />
      </Shell>
    );
  }
  if (!av) {
    return (
      <Shell>
        <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} />
      </Shell>
    );
  }
  if (!av.can_teach) {
    return (
      <Shell>
        <Empty title="Not taking 1:1s" body="This member isn't a mentor right now." />
      </Shell>
    );
  }

  const name = av.mentor?.name ?? 'Mentor';
  const first = name.split(' ')[0];
  const noFree = !av.grid.some((s) => !s.busy);
  const canSubmitBook = !!pick && !!topic && (mode !== 'book' || agenda.trim().length >= 10);
  const canSubmitSuggest = times.length > 0 && !!topic && (mode === 'propose' || agenda.trim().length >= 10);

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === 'move' && pick) {
        await moveBooking(move!, pick);
        haptic('success');
        showToast(`Moved to ${fmtWhen(pick)}. ${first} was told.`);
        router.back();
      } else if (mode === 'propose') {
        await proposeBookingTimes(propose!, times);
        haptic('success');
        showToast(`Sent. ${first} picks one or keeps the original time.`);
        router.back();
      } else if (suggest) {
        const bid = await suggestMentorTimes({ mentor: id, times, minutes: minutes ?? 30, topic: topic!, agenda: agenda.trim(), link: link.trim() });
        haptic('success');
        showToast(`Request sent. ${first} picks a time or declines within 48 h.`);
        router.replace(`/booking/${bid}`);
      } else if (pick) {
        const bid = await bookMentor({ mentor: id, at: pick, minutes: minutes ?? 30, topic: topic!, agenda: agenda.trim(), link: link.trim() });
        haptic('success');
        showToast(`Booked! ${fmtWhen(pick)} with ${first}.`);
        router.replace(`/booking/${bid}`);
      }
    } catch (e) {
      haptic('warning');
      showToast(e instanceof Error ? e.message : String(e));
      setReview(false);
      if (!suggest) load(minutes);
      setPick(null);
    } finally {
      setBusy(false);
    }
  };

  const addSuggested = () => {
    const d = new Date();
    d.setDate(d.getDate() + sDay);
    d.setHours(Math.floor(sMin / 60), sMin % 60, 0, 0);
    if (d.getTime() < Date.now() + 2 * 3600_000) return showToast('Pick a time at least 2 hours from now.');
    const iso = d.toISOString();
    if (times.includes(iso)) return;
    if (times.length >= 3) return showToast('Up to 3 times.');
    haptic('tick');
    setTimes([...times, iso].sort());
  };

  const chip = (on: boolean, dim = false) => ({
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    backgroundColor: on ? c.tx : c.s2,
    opacity: dim ? 0.45 : 1,
  });
  const chipText = (on: boolean) => [type.footnote, weight(on ? 600 : 500), { color: on ? c.bg : c.tx }];

  return (
    <Shell>
      <KAV style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          {/* Mentor */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar userId={id} name={name} size={56} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[type.title, { color: c.tx }]} numberOfLines={1}>
                {mode === 'move' ? 'Move your 1:1' : mode === 'propose' ? 'Suggest new times' : `1:1 with ${first}`}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {av.rating?.count ? (
                  <>
                    <Icon as={Star} size={13} color={sig.gold} fill={sig.gold} />
                    <Text style={[type.caption, { color: c.sub }]}>
                      {Number(av.rating.avg).toFixed(1)} ({av.rating.count})
                    </Text>
                  </>
                ) : (
                  <Text style={[type.caption, { color: c.sub }]}>New mentor</Text>
                )}
                <Text style={[type.caption, { color: c.sub }]}>· {av.completed} sessions done · times in your time zone</Text>
              </View>
            </View>
          </View>

          {mode === 'book' ? (
            <>
              <View style={{ gap: 8 }}>
                <MonoLabel>TOPIC</MonoLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {av.topics.map((t) => (
                    <Pressable key={t.topic} onPress={() => setTopic(t.topic)} style={chip(topic === t.topic)} accessibilityRole="radio" accessibilityState={{ checked: topic === t.topic }}>
                      <Text style={chipText(topic === t.topic)}>
                        {t.name}
                        {t.source === 'certified' ? ' ✓' : ''}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <MonoLabel>LENGTH</MonoLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {av.lengths.map((l) => (
                    <Pressable
                      key={l}
                      onPress={() => {
                        if (l === minutes) return;
                        setMinutes(l);
                        setPick(null);
                        load(l);
                      }}
                      style={chip(minutes === l)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: minutes === l }}
                    >
                      <Text style={chipText(minutes === l)}>{l} min</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </>
          ) : null}

          {/* Free times */}
          {!suggest ? (
            <View style={{ gap: 10 }}>
              <MonoLabel>PICK A TIME</MonoLabel>
              {av.paused || !av.set_up || !days.length ? (
                <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 6 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]}>
                    {av.paused ? `${first} isn't taking new bookings right now.` : !av.set_up ? `${first} hasn't set their hours yet.` : 'No open times in the next weeks.'}
                  </Text>
                  {mode === 'book' ? <Text style={[type.footnote, { color: c.sub }]}>You can still suggest times that suit you.</Text> : null}
                </View>
              ) : (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {days.map((d) => {
                      const on = d.key === activeDay;
                      const full = !d.free;
                      return (
                        <Pressable
                          key={d.key}
                          onPress={() => {
                            haptic('tick');
                            setDay(d.key);
                            setPick(null);
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={`${fmtDay(d.date)}, ${full ? 'fully booked' : `${d.free} free`}`}
                          style={{ width: 64, paddingVertical: 10, borderRadius: 18, alignItems: 'center', gap: 2, backgroundColor: on ? c.tx : c.s1, borderWidth: 0.5, borderColor: on ? c.tx : c.bd, opacity: full && !on ? 0.5 : 1 }}
                        >
                          <Text style={[type.caption, { color: on ? c.bg : c.sub }]}>{d.date.toLocaleDateString([], { weekday: 'short' })}</Text>
                          <Text style={{ fontFamily: mono, fontSize: 20, color: on ? c.bg : c.tx, ...weight(600) }}>{d.date.getDate()}</Text>
                          <Text style={[type.caption, { fontSize: 10, color: on ? c.bg : full ? c.danger : sig.openToWork }]}>{full ? 'Full' : `${d.free} free`}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {slots.map((s) => {
                      const on = pick === s.at;
                      return (
                        <Pressable
                          key={s.at}
                          disabled={s.busy}
                          onPress={() => {
                            haptic('tick');
                            setPick(s.at);
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on, disabled: s.busy }}
                          accessibilityLabel={`${fmtTime(s.at)}${s.busy ? ', busy' : ''}`}
                          style={{
                            width: '31%',
                            minWidth: 96,
                            flexGrow: 1,
                            height: 48,
                            borderRadius: 14,
                            flexDirection: 'row',
                            gap: 6,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: on ? c.ac : s.busy ? c.s2 : c.s1,
                            borderWidth: on ? 0 : 1,
                            borderColor: s.busy ? 'transparent' : c.ac + '55',
                          }}
                        >
                          {s.busy ? <Icon as={Lock} size={13} color={c.faint} /> : null}
                          <Text style={[type.callout, weight(600), { color: on ? '#FFFFFF' : s.busy ? c.faint : c.tx, textDecorationLine: s.busy ? 'line-through' : 'none' }]}>{fmtTime(s.at)}</Text>
                          {s.busy ? <Text style={[type.caption, { color: c.faint }]}>Busy</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
              {mode === 'book' ? (
                <Pressable onPress={() => { setSuggest(true); setPick(null); }} accessibilityRole="button" hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 }}>
                  <Icon as={CalendarClock} size={16} color={c.ac} />
                  <Text style={[type.footnote, weight(600), { color: c.ac }]}>{noFree ? 'Suggest times that suit you' : 'None of these work? Suggest other times'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <MonoLabel>SUGGEST UP TO 3 TIMES</MonoLabel>
              <Text style={[type.footnote, { color: c.sub }]}>
                {mode === 'propose' ? 'They pick one, or keep the original time.' : `${first} picks one or declines. Requests expire after 48 hours.`}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {Array.from({ length: 21 }, (_, i) => {
                  const d = new Date();
                  d.setDate(d.getDate() + i);
                  return (
                    <Pressable key={i} onPress={() => setSDay(i)} style={chip(sDay === i)} accessibilityRole="radio" accessibilityState={{ checked: sDay === i }}>
                      <Text style={chipText(sDay === i)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDay(d)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {SUGGEST_TIMES.map((m) => {
                  const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60);
                  return (
                    <Pressable key={m} onPress={() => setSMin(m)} style={chip(sMin === m)} accessibilityRole="radio" accessibilityState={{ checked: sMin === m }}>
                      <Text style={chipText(sMin === m)}>{fmtTime(d)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Button title="Add this time" icon={Plus} small variant="neutral" onPress={addSuggested} disabled={times.length >= 3} style={{ alignSelf: 'flex-start' }} />
              {times.map((t) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                  <Icon as={CalendarClock} size={16} color={c.ac} />
                  <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>{fmtWhen(t)}</Text>
                  <Pressable onPress={() => setTimes(times.filter((x) => x !== t))} hitSlop={8} accessibilityLabel="Remove time">
                    <Icon as={X} size={18} color={c.sub} />
                  </Pressable>
                </View>
              ))}
              {mode === 'book' ? (
                <Pressable onPress={() => setSuggest(false)} hitSlop={6} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                  <Text style={[type.footnote, weight(600), { color: c.ac }]}>Back to {first}&apos;s free times</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {mode === 'book' ? (
            <View style={{ gap: 8 }}>
              <MonoLabel>WHAT DO YOU WANT HELP WITH?</MonoLabel>
              <TextInput
                value={agenda}
                onChangeText={setAgenda}
                placeholder="e.g. Review my resume for SDE internships, or debug my Flask login"
                placeholderTextColor={c.faint}
                multiline
                maxLength={600}
                style={[type.body, { minHeight: 90, color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]}
              />
              <TextInput
                value={link}
                onChangeText={setLink}
                placeholder="Link for them to look at first (optional, https://...)"
                placeholderTextColor={c.faint}
                autoCapitalize="none"
                keyboardType="url"
                style={[type.body, { height: 46, color: c.tx, backgroundColor: c.s2, borderRadius: 14, paddingHorizontal: 12 }]}
              />
            </View>
          ) : null}
        </ScrollView>

        {/* Sticky action */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 22, backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.bd }}>
          <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            {suggest ? (
              <Button
                title={mode === 'propose' ? `Send ${times.length || ''} new time${times.length === 1 ? '' : 's'}` : `Send request${times.length ? ` (${times.length} time${times.length === 1 ? '' : 's'})` : ''}`}
                disabled={!canSubmitSuggest}
                loading={busy}
                onPress={submit}
              />
            ) : (
              <Button
                title={pick ? `${mode === 'move' ? 'Move to' : 'Book'} ${fmtDay(pick)}, ${fmtTime(pick)}` : 'Pick a time'}
                disabled={!canSubmitBook}
                onPress={() => (mode === 'move' ? submit() : setReview(true))}
                loading={busy && mode === 'move'}
              />
            )}
            {!suggest && pick && mode === 'book' && agenda.trim().length < 10 ? (
              <Text style={[type.caption, { color: c.sub, textAlign: 'center', marginTop: 6 }]}>Add a line about what you want help with.</Text>
            ) : null}
          </View>
        </View>
      </KAV>

      <Sheet visible={review} onClose={() => setReview(false)} title="Confirm your 1:1">
        {pick ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar userId={id} name={name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={[type.callout, weight(600), { color: c.tx }]}>{name}</Text>
                <Text style={[type.caption, { color: c.sub }]}>{av.topics.find((t) => t.topic === topic)?.name} · {minutes} min</Text>
              </View>
            </View>
            <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.s1, gap: 4 }}>
              <Text style={[type.title, { color: c.tx }]}>{fmtDay(pick)}</Text>
              <Text style={[type.callout, { color: c.sub }]}>
                {fmtTime(pick)} to {fmtTime(new Date(new Date(pick).getTime() + (minutes ?? 30) * 60_000))}
              </Text>
            </View>
            <Text style={[type.footnote, { color: c.sub }]} numberOfLines={3}>
              “{agenda.trim()}”
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>
              Confirmed instantly. You&apos;ll get reminders, and a Join button opens the video room 10 minutes before. Cancel or move it from the booking page.
            </Text>
            <Button title="Confirm booking" loading={busy} onPress={submit} />
          </View>
        ) : null}
      </Sheet>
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
