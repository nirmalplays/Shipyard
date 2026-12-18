// A mentor's availability: weekly hours students can book, session lengths, booking rules, days off and a pause switch.
// Times are in the mentor's phone time zone; students see them converted to theirs.
import { router } from 'expo-router';
import { ChevronLeft, Plus, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sheet } from '../components/Sheet';
import { Button, Empty, Icon, MonoLabel } from '../components/ui';
import { dayKey, deviceTz, fmtDay, HourBlock, MentorStanding, myMentorStanding, saveMentorSettings } from '../data/booking';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';

const DAYS: { dow: number; label: string }[] = [
  { dow: 1, label: 'Mon' },
  { dow: 2, label: 'Tue' },
  { dow: 3, label: 'Wed' },
  { dow: 4, label: 'Thu' },
  { dow: 5, label: 'Fri' },
  { dow: 6, label: 'Sat' },
  { dow: 0, label: 'Sun' },
];
const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30); // 0 .. 1440
const fmtMin = (m: number) => (m === 1440 ? '12:00 AM' : new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));

const pill = (on: boolean) => ({ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' as const, backgroundColor: on ? c.tx : c.s2 });
const pillText = (on: boolean) => [type.footnote, weight(on ? 600 : 500), { color: on ? c.bg : c.tx }];
function Choice({ value, options, onPick, fmt }: { value: number; options: number[]; onPick: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => onPick(o)} style={pill(value === o)} accessibilityRole="radio" accessibilityState={{ checked: value === o }}>
          <Text style={pillText(value === o)}>{fmt(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function MentorSettings() {
  const { showToast } = useStore();
  const [st, setSt] = useState<MentorStanding | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hours, setHours] = useState<HourBlock[]>([]);
  const [lengths, setLengths] = useState<number[]>([30, 60]);
  const [notice, setNotice] = useState(12);
  const [horizon, setHorizon] = useState(21);
  const [maxDay, setMaxDay] = useState(3);
  const [gap, setGap] = useState(0);
  const [paused, setPaused] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  const [adding, setAdding] = useState<number | null>(null);
  const [from, setFrom] = useState(19 * 60);
  const [to, setTo] = useState(21 * 60);
  const [offOpen, setOffOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const tz = deviceTz();

  const apply = useCallback((s: MentorStanding) => {
    setSt(s);
    setHours(s.hours);
    setOff(s.days_off);
    if (s.settings) {
      setLengths(s.settings.lengths);
      setNotice(s.settings.notice_hours);
      setHorizon(s.settings.horizon_days);
      setMaxDay(s.settings.max_per_day);
      setGap(s.settings.buffer_min);
      setPaused(s.settings.paused);
    }
    setDirty(false);
  }, []);
  useEffect(() => {
    let live = true;
    myMentorStanding()
      .then((s) => live && apply(s))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [apply]);

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDirty(true);
  };

  const save = async () => {
    if (!lengths.length) return showToast('Pick at least one session length.');
    setBusy(true);
    try {
      await saveMentorSettings({ tz, lengths, notice_hours: notice, horizon_days: horizon, max_per_day: maxDay, buffer_min: gap, paused, hours, days_off: off });
      haptic('success');
      showToast(hours.length ? 'Saved. Students can book these hours now.' : 'Saved. Add some hours so students can book you.');
      apply(await myMentorStanding());
    } catch (e) {
      haptic('warning');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const addBlock = () => {
    if (adding === null) return;
    if (to - from < 30) return showToast('End needs to be after the start.');
    const clash = hours.some((h) => h.dow === adding && from < h.end && to > h.start);
    if (clash) return showToast('That overlaps hours you already have on this day.');
    haptic('tick');
    change(setHours)([...hours, { dow: adding, start: from, end: to }].sort((a, b) => a.dow - b.dow || a.start - b.start));
    setAdding(null);
  };
  const preset = (dows: number[], start: number, end: number) => {
    const next = hours.filter((h) => !dows.includes(h.dow));
    for (const d of dows) next.push({ dow: d, start, end });
    haptic('tick');
    change(setHours)(next.sort((a, b) => a.dow - b.dow || a.start - b.start));
  };

  if (error) return <Shell><Empty title="Can't load your mentor settings" body={error} /></Shell>;
  if (!st) return <Shell><ActivityIndicator color={c.sub} style={{ marginTop: 40 }} /></Shell>;
  if (!st.can_teach)
    return (
      <Shell>
        <Empty title="Not a mentor yet" body="Score 70%+ on a Skill Check, or apply to become a mentor." />
        <Button title="Apply to mentor" onPress={() => router.replace('/mentor-apply')} style={{ margin: 16 }} />
      </Shell>
    );

  const totalWeek = hours.reduce((a, h) => a + h.end - h.start, 0) / 60;

  return (
    <Shell>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 22, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        <View style={{ gap: 4 }}>
          <Text style={[type.largeTitle, { color: c.tx }]}>Your 1:1 hours</Text>
          <Text style={[type.footnote, { color: c.sub }]}>
            Students can book any free time inside these hours. A booked time locks for everyone else. Times are in {tz.replace('_', ' ')}.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {st.topics.map((t) => (
              <View key={t.topic} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                <Text style={[type.caption, { color: c.tx }]}>
                  {t.name}
                  {t.source === 'certified' && t.pct != null ? ` · ${Math.round(t.pct)}%` : ' · approved'}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.callout, weight(600), { color: c.tx }]}>Taking bookings</Text>
            <Text style={[type.caption, { color: c.sub }]}>{paused ? 'Paused: nobody can book new times. Booked sessions stay.' : 'On: students can book your free times.'}</Text>
          </View>
          <Switch value={!paused} onValueChange={(v) => change(setPaused)(!v)} accessibilityLabel="Taking bookings" />
        </View>

        {/* Weekly hours */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <MonoLabel>WEEKLY HOURS</MonoLabel>
            <Text style={[type.caption, { color: c.sub }]}>{totalWeek ? `${totalWeek} h a week` : 'None yet'}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pressable onPress={() => preset([1, 2, 3, 4, 5], 19 * 60, 21 * 60)} style={pill(false)} accessibilityRole="button">
              <Text style={pillText(false)}>+ Weekday evenings 7–9 PM</Text>
            </Pressable>
            <Pressable onPress={() => preset([6, 0], 10 * 60, 13 * 60)} style={pill(false)} accessibilityRole="button">
              <Text style={pillText(false)}>+ Weekends 10 AM–1 PM</Text>
            </Pressable>
          </View>
          {DAYS.map((d) => {
            const mine = hours.filter((h) => h.dow === d.dow);
            return (
              <View key={d.dow} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
                <Text style={[type.callout, weight(600), { color: mine.length ? c.tx : c.faint, width: 40, paddingTop: 7 }]}>{d.label}</Text>
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {mine.length ? (
                    mine.map((h) => (
                      <View key={h.start} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 6, height: 34, borderRadius: 17, backgroundColor: c.ac + '22' }}>
                        <Text style={[type.footnote, weight(600), { color: c.tx }]}>
                          {fmtMin(h.start)} – {fmtMin(h.end)}
                        </Text>
                        <Pressable onPress={() => change(setHours)(hours.filter((x) => x !== h))} hitSlop={8} accessibilityLabel={`Remove ${d.label} ${fmtMin(h.start)}`}>
                          <Icon as={X} size={15} color={c.sub} />
                        </Pressable>
                      </View>
                    ))
                  ) : (
                    <Text style={[type.footnote, { color: c.faint, paddingTop: 8 }]}>Unavailable</Text>
                  )}
                </View>
                <Pressable onPress={() => setAdding(d.dow)} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.s2 }} accessibilityLabel={`Add hours on ${d.label}`}>
                  <Icon as={Plus} size={18} color={c.tx} />
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={{ gap: 8 }}>
          <MonoLabel>SESSION LENGTHS</MonoLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[15, 30, 45, 60, 90].map((l) => {
              const on = lengths.includes(l);
              return (
                <Pressable key={l} onPress={() => change(setLengths)(on ? lengths.filter((x) => x !== l) : [...lengths, l].sort((a, b) => a - b))} style={pill(on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                  <Text style={pillText(on)}>{l} min</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <MonoLabel>MINIMUM NOTICE</MonoLabel>
          <Choice value={notice} options={[2, 6, 12, 24, 48]} onPick={change(setNotice)} fmt={(v) => `${v} h`} />
        </View>
        <View style={{ gap: 8 }}>
          <MonoLabel>HOW FAR AHEAD STUDENTS CAN BOOK</MonoLabel>
          <Choice value={horizon} options={[7, 14, 21, 30, 60]} onPick={change(setHorizon)} fmt={(v) => (v === 7 ? '1 week' : v === 14 ? '2 weeks' : v === 21 ? '3 weeks' : `${v} days`)} />
        </View>
        <View style={{ gap: 8 }}>
          <MonoLabel>MAX SESSIONS A DAY</MonoLabel>
          <Choice value={maxDay} options={[1, 2, 3, 4, 6]} onPick={change(setMaxDay)} fmt={(v) => String(v)} />
        </View>
        <View style={{ gap: 8 }}>
          <MonoLabel>BREAK BETWEEN SESSIONS</MonoLabel>
          <Choice value={gap} options={[0, 10, 15, 30]} onPick={change(setGap)} fmt={(v) => (v ? `${v} min` : 'None')} />
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <MonoLabel>DAYS OFF</MonoLabel>
            <Pressable onPress={() => setOffOpen(true)} hitSlop={8} accessibilityRole="button">
              <Text style={[type.footnote, weight(600), { color: c.ac }]}>+ Add a day off</Text>
            </Pressable>
          </View>
          {off.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {off.map((d) => (
                <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 6, height: 34, borderRadius: 17, backgroundColor: c.s2 }}>
                  <Text style={[type.footnote, { color: c.tx }]}>{fmtDay(d + 'T12:00:00')}</Text>
                  <Pressable onPress={() => change(setOff)(off.filter((x) => x !== d))} hitSlop={8} accessibilityLabel="Remove day off">
                    <Icon as={X} size={15} color={c.sub} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[type.footnote, { color: c.sub }]}>Exams, travel, festivals: block whole days here. Booked sessions on those days stay.</Text>
          )}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 22, backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.bd }}>
        <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          <Button title={dirty ? 'Save changes' : 'Saved'} disabled={!dirty} loading={busy} onPress={save} />
        </View>
      </View>

      <Sheet visible={adding !== null} onClose={() => setAdding(null)} title={`Add hours · ${DAYS.find((d) => d.dow === adding)?.label ?? ''}`}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
          <MonoLabel>FROM</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {HALF_HOURS.slice(0, -1).map((m) => (
              <Pressable key={m} onPress={() => { setFrom(m); if (to <= m) setTo(Math.min(m + 60, 1440)); }} style={pill(from === m)}>
                <Text style={pillText(from === m)}>{fmtMin(m)}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <MonoLabel>TO</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {HALF_HOURS.filter((m) => m > from).map((m) => (
              <Pressable key={m} onPress={() => setTo(m)} style={pill(to === m)}>
                <Text style={pillText(to === m)}>{fmtMin(m)}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Button title={`Add ${fmtMin(from)} – ${fmtMin(to)}`} onPress={addBlock} />
        </View>
      </Sheet>

      <Sheet visible={offOpen} onClose={() => setOffOpen(false)} title="Pick a day off">
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {Array.from({ length: 45 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() + i);
            const k = dayKey(d);
            const on = off.includes(k);
            return (
              <Pressable key={k} onPress={() => change(setOff)(on ? off.filter((x) => x !== k) : [...off, k].sort())} style={pill(on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={pillText(on)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDay(d)}</Text>
              </Pressable>
            );
          })}
        </View>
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
