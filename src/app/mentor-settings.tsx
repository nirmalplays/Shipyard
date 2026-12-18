// A mentor's availability: either set hours (weekly hours, e.g. Sat + Sun 7-10 PM) or an open calendar (any time in a
// daily window), plus specific dates, session lengths, booking rules, days off and a pause switch. Every booking is a
// request the mentor confirms. Times are in the mentor's phone time zone; students see them converted to theirs.
import { router } from 'expo-router';
import { ChevronLeft, Plus, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarPicker, TimeGrid } from '../components/CalendarPicker';
import { Sheet } from '../components/Sheet';
import { Button, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { DateBlock, dayKey, deviceTz, fmtDay, HourBlock, MentorMode, MentorStanding, myMentorStanding, saveMentorSettings } from '../data/booking';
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
  const [mode, setMode] = useState<MentorMode>('hours');
  const [openStart, setOpenStart] = useState(8 * 60);
  const [openEnd, setOpenEnd] = useState(23 * 60);
  const [dates, setDates] = useState<DateBlock[]>([]);
  const [dateOpen, setDateOpen] = useState(false);
  const [lengths, setLengths] = useState<number[]>([30, 60]);
  const [notice, setNotice] = useState(12);
  const [horizon, setHorizon] = useState(21);
  const [maxDay, setMaxDay] = useState(3);
  const [gap, setGap] = useState(0);
  const [paused, setPaused] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  // A weekday (0-6) for weekly hours, or a YYYY-MM-DD date for a specific-date block.
  const [adding, setAdding] = useState<number | string | null>(null);
  const [from, setFrom] = useState(19 * 60);
  const [to, setTo] = useState(21 * 60);
  const [offOpen, setOffOpen] = useState(false);
  const [edge, setEdge] = useState<'from' | 'to'>('from');
  const [range] = useState(() => ({ today: dayKey(new Date()), d60: dayKey(new Date(Date.now() + 59 * 86400_000)), d90: dayKey(new Date(Date.now() + 89 * 86400_000)) }));
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const tz = deviceTz();
  const wide = useWide();

  const apply = useCallback((s: MentorStanding) => {
    setSt(s);
    setHours(s.hours);
    setDates(s.dates ?? []);
    setOff(s.days_off);
    if (s.settings) {
      setMode(s.settings.mode ?? 'hours');
      setOpenStart(s.settings.open_start ?? 480);
      setOpenEnd(s.settings.open_end ?? 1380);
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
      await saveMentorSettings({
        tz,
        mode,
        open_start: openStart,
        open_end: openEnd,
        lengths,
        notice_hours: notice,
        horizon_days: horizon,
        max_per_day: maxDay,
        buffer_min: gap,
        paused,
        hours,
        dates,
        days_off: off,
      });
      haptic('success');
      showToast(mode === 'open' || hours.length || dates.length ? 'Saved. Students can request these times now.' : 'Saved. Add some hours or dates so students can book you.');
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
    if (typeof adding === 'string') {
      if (dates.some((x) => x.day === adding && from < x.end && to > x.start)) return showToast('That overlaps a block you already have on this date.');
      haptic('tick');
      change(setDates)([...dates, { day: adding, start: from, end: to }].sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start));
      setAdding(null);
      setEdge('from');
      return;
    }
    const clash = hours.some((h) => h.dow === adding && from < h.end && to > h.start);
    if (clash) return showToast('That overlaps hours you already have on this day.');
    haptic('tick');
    change(setHours)([...hours, { dow: adding, start: from, end: to }].sort((a, b) => a.dow - b.dow || a.start - b.start));
    setAdding(null);
    setEdge('from');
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
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 22, width: '100%', maxWidth: wide ? 920 : 720, alignSelf: 'center' }}>
        <View style={{ gap: 4 }}>
          <Text style={[type.largeTitle, { color: c.tx }]}>Your 1:1 hours</Text>
          <Text style={[type.footnote, { color: c.sub }]}>
            Students request a free time and you confirm it, or suggest another. A requested time is held for them until you answer. Times are in {tz.replace('_', ' ')}.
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
            <Text style={[type.caption, { color: c.sub }]}>{paused ? 'Paused: nobody can request new times. Booked sessions stay.' : 'On: students can request your free times.'}</Text>
          </View>
          <Switch value={!paused} onValueChange={(v) => change(setPaused)(!v)} accessibilityLabel="Taking bookings" />
        </View>

        {/* How students see your time */}
        <View style={{ gap: 8 }}>
          <MonoLabel>HOW STUDENTS SEE YOUR TIME</MonoLabel>
          {(
            [
              { k: 'hours', t: 'Only my set hours', d: 'Students pick from the weekly hours and dates you set, e.g. Saturdays and Sundays, 7–10 PM.' },
              { k: 'open', t: 'Open calendar', d: 'Students pick any free time in a daily window and you confirm it. Your specific dates are added too.' },
            ] as const
          ).map((o) => {
            const on = mode === o.k;
            return (
              <Pressable
                key={o.k}
                onPress={() => change(setMode)(o.k)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ padding: 14, borderRadius: 16, borderWidth: on ? 1.5 : 0.5, borderColor: on ? c.ac : c.bd, backgroundColor: on ? c.ac + '12' : c.s1, gap: 2 }}
              >
                <Text style={[type.callout, weight(600), { color: c.tx }]}>{o.t}</Text>
                <Text style={[type.caption, { color: c.sub }]}>{o.d}</Text>
              </Pressable>
            );
          })}
          {mode === 'open' ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={[type.footnote, weight(600), { color: c.tx }]}>Every day from</Text>
              <Choice value={openStart} options={[6, 7, 8, 9, 10, 12].map((h) => h * 60)} onPick={change(setOpenStart)} fmt={fmtMin} />
              <Text style={[type.footnote, weight(600), { color: c.tx }]}>until</Text>
              <Choice value={openEnd} options={[18, 20, 21, 22, 23, 24].map((h) => h * 60)} onPick={change(setOpenEnd)} fmt={fmtMin} />
            </View>
          ) : null}
        </View>

        {/* Weekly hours */}
        {mode === 'hours' ? (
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
          {wide ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {DAYS.map((d) => {
                const mine = hours.filter((h) => h.dow === d.dow);
                return (
                  <View key={d.dow} style={{ flex: 1, minHeight: 150, padding: 10, gap: 8, borderRadius: 18, backgroundColor: mine.length ? c.ac + '14' : c.s1, borderWidth: 0.5, borderColor: mine.length ? c.ac + '55' : c.bd }}>
                    <Text style={[type.callout, weight(600), { color: mine.length ? c.tx : c.sub, textAlign: 'center' }]}>{d.label}</Text>
                    {mine.map((h) => (
                      <View key={h.start} style={{ padding: 8, borderRadius: 12, backgroundColor: c.ac + '2A', gap: 2 }}>
                        <Text style={[type.caption, weight(600), { color: c.tx }]}>{fmtMin(h.start)}</Text>
                        <Text style={[type.caption, { color: c.sub }]}>to {fmtMin(h.end)}</Text>
                        <Pressable onPress={() => change(setHours)(hours.filter((x) => x !== h))} hitSlop={6} accessibilityLabel={`Remove ${d.label} ${fmtMin(h.start)}`} style={{ position: 'absolute', right: 4, top: 4 }}>
                          <Icon as={X} size={13} color={c.sub} />
                        </Pressable>
                      </View>
                    ))}
                    {!mine.length ? <Text style={[type.caption, { color: c.faint, textAlign: 'center' }]}>Off</Text> : null}
                    <View style={{ flex: 1 }} />
                    <Pressable onPress={() => setAdding(d.dow)} accessibilityLabel={`Add hours on ${d.label}`} style={{ height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.s2, flexDirection: 'row', gap: 4 }}>
                      <Icon as={Plus} size={14} color={c.tx} />
                      <Text style={[type.caption, weight(600), { color: c.tx }]}>Add</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : (
            <>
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
            </>
          )}
        </View>
        ) : null}

        {/* Specific dates */}
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <MonoLabel>SPECIFIC DATES</MonoLabel>
            <Pressable onPress={() => setDateOpen(true)} hitSlop={8} accessibilityRole="button">
              <Text style={[type.footnote, weight(600), { color: c.ac }]}>+ Add a date</Text>
            </Pressable>
          </View>
          {dates.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {dates.map((x) => (
                <View key={`${x.day}-${x.start}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 6, height: 34, borderRadius: 17, backgroundColor: c.ac + '22' }}>
                  <Text style={[type.footnote, weight(600), { color: c.tx }]}>
                    {fmtDay(x.day + 'T12:00:00')} · {fmtMin(x.start)} – {fmtMin(x.end)}
                  </Text>
                  <Pressable onPress={() => change(setDates)(dates.filter((y) => y !== x))} hitSlop={8} accessibilityLabel="Remove date">
                    <Icon as={X} size={15} color={c.sub} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[type.footnote, { color: c.sub }]}>Free on a particular day outside your usual hours? Add that date and time here.</Text>
          )}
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

      <Sheet visible={adding !== null} onClose={() => { setAdding(null); setEdge('from'); }} title={typeof adding === 'string' ? `Add time · ${fmtDay(adding + 'T12:00:00')}` : `Add hours · ${DAYS.find((d) => d.dow === adding)?.label ?? ''}`}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['from', 'to'] as const).map((k) => {
              const on = edge === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setEdge(k)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={{ flex: 1, padding: 12, borderRadius: 16, borderWidth: on ? 1.5 : 0.5, borderColor: on ? c.ac : c.bd, backgroundColor: on ? c.ac + '12' : c.s1 }}
                >
                  <Text style={[type.caption, { color: c.sub }]}>{k === 'from' ? 'From' : 'To'}</Text>
                  <Text style={[type.headline, { color: c.tx }]}>{fmtMin(k === 'from' ? from : to)}</Text>
                </Pressable>
              );
            })}
          </View>
          {edge === 'from' ? (
            <TimeGrid
              options={HALF_HOURS.slice(0, -1)}
              value={from}
              onPick={(m) => {
                setFrom(m);
                if (to <= m) setTo(Math.min(m + 60, 1440));
                setEdge('to');
              }}
            />
          ) : (
            <TimeGrid options={HALF_HOURS.slice(1)} value={to} onPick={setTo} disabled={(m) => m <= from} />
          )}
          <Button title={`Add ${fmtMin(from)} – ${fmtMin(to)}`} onPress={addBlock} />
        </View>
      </Sheet>

      <Sheet visible={dateOpen} onClose={() => setDateOpen(false)} title="Pick a date">
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 10 }}>
          <CalendarPicker
            value={null}
            onPick={(k) => {
              setDateOpen(false);
              setAdding(k);
            }}
            min={range.today}
            max={range.d60}
            marks={Object.fromEntries(dates.map((x) => [x.day, { note: 'added', tone: 'good' as const }]))}
          />
          <Text style={[type.caption, { color: c.sub }]}>Then pick the hours you&apos;re free that day.</Text>
        </View>
      </Sheet>

      <Sheet visible={offOpen} onClose={() => setOffOpen(false)} title="Days off">
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 10 }}>
          <CalendarPicker
            values={off}
            onPick={(k) => change(setOff)(off.includes(k) ? off.filter((x) => x !== k) : [...off, k].sort())}
            min={range.today}
            max={range.d90}
          />
          <Text style={[type.caption, { color: c.sub }]}>Tap days to block them, tap again to free them. Booked sessions on those days stay.</Text>
          <Button title="Done" onPress={() => setOffOpen(false)} />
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
