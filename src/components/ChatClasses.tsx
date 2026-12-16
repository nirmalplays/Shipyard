// Classes inside any Pod or group chat: the upcoming-class banner (with Join when live) and the
// Schedule / Propose sheet. Rights come from class_rights (0099/0101): captains, mentors and sub-mentors
// schedule directly; active members propose, and the chat votes in a 24-hour Yes/No poll.
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { chatClasses, classRights, proposeClass, scheduleChatClass, type ChatClass, type ClassRights } from '../data/growth';
import { joinCall, whenLabel } from '../data/learning';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Button, Chip, MonoLabel } from './ui';

export function useChatClasses(convId: string | undefined, enabled: boolean) {
  const [rights, setRights] = useState<ClassRights>(null);
  const [classes, setClasses] = useState<ChatClass[]>([]);
  const reload = useCallback(() => {
    if (!convId || !enabled) return;
    classRights(convId).then(setRights).catch(() => setRights(null));
    chatClasses(convId).then(setClasses).catch(() => setClasses([]));
  }, [convId, enabled]);
  useEffect(reload, [reload]);
  return { rights, classes, reload };
}

export function ChatClassBanner({ classes }: { classes: ChatClass[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const next = classes.find((cl) => new Date(cl.starts_at).getTime() + cl.minutes * 60_000 > now);
  if (!next) return null;
  const start = new Date(next.starts_at).getTime();
  const live = start <= now;
  const soon = !live && start - now < 15 * 60_000;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 8, padding: 12, borderRadius: 14, backgroundColor: c.acSoft }}>
      <View style={{ flex: 1, gap: 2 }}>
        <MonoLabel>{live ? 'Live class now' : `Class · ${whenLabel(start)}`}</MonoLabel>
        <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
          {next.title}
        </Text>
      </View>
      {live || soon ? <Button title={live ? 'Join' : 'Open room'} small onPress={() => joinCall('class_' + next.id)} /> : null}
    </View>
  );
}

function nextAt(dayOffset: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export function ClassSheet({
  visible,
  onClose,
  convId,
  rights,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  convId: string;
  rights: ClassRights;
  onDone: (msg: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<Date | null>(null);
  const [custom, setCustom] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const propose = rights === 'propose';
  const parsed = custom.trim() ? new Date(custom.trim().replace(' ', 'T')) : null;
  const startAt = when ?? (parsed && !isNaN(parsed.getTime()) ? parsed : null);
  // Proposals need a 24h vote, so the earliest slot is ~25h away.
  const presets: [string, Date][] = propose
    ? [
        ['In 2 days, 7 PM', nextAt(2, 19)],
        ['In 3 days, 7 PM', nextAt(3, 19)],
        ['In 5 days, 11 AM', nextAt(5, 11)],
      ]
    : [
        ['Today 8 PM', nextAt(0, 20)],
        ['Tomorrow 7 PM', nextAt(1, 19)],
        ['In 2 days, 7 PM', nextAt(2, 19)],
      ];

  const submit = async () => {
    if (!startAt) return;
    setBusy(true);
    setErr(null);
    try {
      await (propose ? proposeClass : scheduleChatClass)(convId, title.trim(), startAt, minutes);
      haptic('success');
      setTitle('');
      setWhen(null);
      setCustom('');
      onDone(propose ? 'Proposal posted. Members vote for 24 hours: 3+ yes and more yes than no.' : 'Class scheduled. Members have been told.');
      onClose();
    } catch (e) {
      haptic('error');
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={propose ? 'Propose a class' : 'Schedule a class'}>
      <View style={{ gap: 10, padding: 4 }}>
        <Text style={[type.caption, { color: c.sub }]}>
          {propose
            ? 'Your proposal goes to a Yes/No poll in this chat for 24 hours. It goes ahead with 3+ yes votes and more yes than no, and you host it.'
            : 'Everyone in this chat is notified, and the class room opens here at start time.'}
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. System design basics"
          placeholderTextColor={c.sub}
          maxLength={120}
          accessibilityLabel="Class title"
          style={[type.body, { height: 46, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {presets.map(([label, d]) => (
            <Chip
              key={label}
              label={label}
              selected={!!when && when.getTime() === d.getTime()}
              onPress={() => {
                setWhen(d);
                setCustom('');
              }}
            />
          ))}
        </View>
        <TextInput
          value={custom}
          onChangeText={(v) => {
            setCustom(v);
            setWhen(null);
          }}
          placeholder="Or exact time: 2026-12-20 19:30"
          placeholderTextColor={c.sub}
          accessibilityLabel="Exact date and time"
          style={[type.body, { height: 46, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
        />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[30, 60, 90].map((m) => (
            <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>
        {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
        <Button
          title={startAt ? `${propose ? 'Propose for' : 'Schedule for'} ${whenLabel(startAt.getTime())}` : 'Pick a time'}
          disabled={!startAt || title.trim().length < 4}
          loading={busy}
          onPress={submit}
        />
        <Pressable onPress={onClose} style={{ alignSelf: 'center', padding: 6 }}>
          <Text style={[type.caption, { color: c.sub }]}>Cancel</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}
