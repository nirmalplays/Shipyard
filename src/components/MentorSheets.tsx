// Mentor pieces shared by the Mentors screen and profiles: star ratings, rating sheet, 1:1 booking sheet,
// and the "open a slot" form for mentors.
import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { addSlot, bookSlot, PendingRating, rateMentor, Slot, slotsFor } from '../data/growth';
import { useStore } from '../data/store';
import { useMyVerifiedCount } from '../lib/useVerified';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Button, Icon } from './ui';

export const slotTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Read-only stars (with a half star), e.g. 4.5 → ★★★★⯪. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} as={Star} size={size} color={value >= i - 0.25 ? sig.gold : c.bd} fill={value >= i - 0.25 ? sig.gold : 'transparent'} />
      ))}
    </View>
  );
}

/** Rate one class or 1:1 session. */
export function RateSheet({ item, onClose, onDone }: { item: PendingRating | null; onClose: () => void; onDone: () => void }) {
  const { showToast } = useStore();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  // A different class / session: start fresh (reset during render, not in an effect).
  const [forRef, setForRef] = useState(item?.ref_id);
  if (item?.ref_id !== forRef) {
    setForRef(item?.ref_id);
    setStars(0);
    setComment('');
  }
  return (
    <Sheet visible={!!item} onClose={onClose} title={item ? `Rate ${item.mentor_name}` : ''}>
      {item ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 14 }}>
          <Text style={[type.callout, { color: c.sub }]}>
            {item.role} · {item.title}. Your name isn&apos;t shown to them.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable
                key={i}
                onPress={() => {
                  haptic('tick');
                  setStars(i);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`}
                accessibilityState={{ selected: stars === i }}
              >
                <Icon as={Star} size={38} color={stars >= i ? sig.gold : c.bd} fill={stars >= i ? sig.gold : 'transparent'} />
              </Pressable>
            ))}
          </View>
          <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>
            {['Tap a star', 'Not helpful', 'Could be better', 'Good', 'Great', 'Excellent'][stars]}
          </Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="What was good, or what could be better? (optional)"
            placeholderTextColor={c.faint}
            multiline
            maxLength={500}
            style={[type.body, { minHeight: 80, color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]}
          />
          <Button
            title="Submit rating"
            disabled={!stars}
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await rateMentor(item.kind, item.ref_id, stars, comment);
                haptic('success');
                showToast('Thanks. Your rating helps others pick a mentor.');
                onDone();
              } catch (e) {
                showToast(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/** Pick an open 1:1 slot of a mentor and book it. */
export function BookSheet({ mentor, onClose }: { mentor: { id: string; name: string } | null; onClose: () => void }) {
  const { showToast } = useStore();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [forId, setForId] = useState(mentor?.id);
  if (mentor?.id !== forId) {
    setForId(mentor?.id);
    setSlots(null);
    setPick(null);
    setNote('');
  }
  useEffect(() => {
    if (!mentor) return;
    let live = true;
    slotsFor(mentor.id)
      .then((x) => live && setSlots(x))
      .catch(() => live && setSlots([]));
    return () => {
      live = false;
    };
  }, [mentor]);
  const open = (slots ?? []).filter((s) => s.status === 'open' && !s.mine);
  const verified = useMyVerifiedCount();
  return (
    <Sheet visible={!!mentor} onClose={onClose} title={mentor ? `Book a 1:1 with ${mentor.name}` : ''}>
      {mentor ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 10 }}>
          {verified === 0 ? (
            <Pressable
              onPress={() => {
                onClose();
                router.push('/skill-check');
              }}
              accessibilityRole="link"
              style={{ padding: 10, borderRadius: 12, backgroundColor: c.s2 }}
            >
              <Text style={[type.caption, { color: c.sub }]}>
                Know your level first? A quick Skill Check helps your mentor skip the basics. <Text style={{ color: c.ac, ...weight(600) }}>Take it</Text>
              </Text>
            </Pressable>
          ) : null}
          {!slots ? <ActivityIndicator color={c.sub} /> : null}
          {slots && !open.length ? <Text style={[type.callout, { color: c.sub }]}>No open times right now. Check back soon, or message them.</Text> : null}
          {open.map((s) => {
            const on = pick === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => {
                  haptic('tick');
                  setPick(s.id);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ padding: 12, borderRadius: 14, borderWidth: on ? 1.5 : 0.5, borderColor: on ? c.ac : c.bd, backgroundColor: on ? c.ac + '14' : c.s1, gap: 2 }}
              >
                <Text style={[type.callout, weight(600), { color: c.tx }]}>
                  {slotTime(s.starts_at)} · {s.minutes} min
                </Text>
                {s.topic_name || s.note ? (
                  <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                    {[s.topic_name, s.note].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
          {open.length ? (
            <>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="What do you want help with?"
                placeholderTextColor={c.faint}
                multiline
                maxLength={300}
                style={[type.body, { minHeight: 64, color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]}
              />
              <Button
                title="Book this time"
                disabled={!pick}
                loading={busy}
                onPress={async () => {
                  if (!pick) return;
                  setBusy(true);
                  try {
                    const r = await bookSlot(pick, note.trim());
                    haptic('success');
                    showToast('Booked. Say hi and share a call link in your chat.');
                    onClose();
                    if (r.conv_id) router.push(`/chat/${r.conv_id}`);
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : String(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

const DAYS = 14;
const TIMES = ['07:00', '08:00', '09:00', '12:00', '13:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00'];
const LENGTHS = [15, 30, 45, 60, 90];

/** Mentors: open a 1:1 slot (day, time, length, optional topic from your certificates, note). */
export function OpenSlotForm({ topics, onAdded }: { topics: { topic: string; name: string }[]; onAdded: () => void }) {
  const { showToast } = useStore();
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('19:00');
  const [mins, setMins] = useState(30);
  const [topic, setTopic] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center' as const, backgroundColor: on ? c.tx : c.s2 });
  const chipText = (on: boolean) => [type.footnote, weight(on ? 600 : 400), { color: on ? c.bg : c.tx }];
  return (
    <View style={{ gap: 10 }}>
      <Text style={[type.caption, { color: c.sub, fontFamily: mono }]}>DAY</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {days.map((d, i) => (
          <Pressable key={i} onPress={() => setDay(i)} style={chip(day === i)} accessibilityRole="radio" accessibilityState={{ checked: day === i }}>
            <Text style={chipText(day === i)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[type.caption, { color: c.sub, fontFamily: mono }]}>TIME</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {TIMES.map((t) => (
          <Pressable key={t} onPress={() => setTime(t)} style={chip(time === t)} accessibilityRole="radio" accessibilityState={{ checked: time === t }}>
            <Text style={chipText(time === t)}>{new Date(`2000-01-01T${t}:00`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[type.caption, { color: c.sub, fontFamily: mono }]}>LENGTH</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {LENGTHS.map((m) => (
          <Pressable key={m} onPress={() => setMins(m)} style={chip(mins === m)} accessibilityRole="radio" accessibilityState={{ checked: mins === m }}>
            <Text style={chipText(mins === m)}>{m} min</Text>
          </Pressable>
        ))}
      </View>
      {topics.length ? (
        <>
          <Text style={[type.caption, { color: c.sub, fontFamily: mono }]}>TOPIC (OPTIONAL)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {topics.map((t) => (
              <Pressable key={t.topic} onPress={() => setTopic(topic === t.topic ? null : t.topic)} style={chip(topic === t.topic)}>
                <Text style={chipText(topic === t.topic)}>{t.name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Note, e.g. resume review, mock DSA round"
        placeholderTextColor={c.faint}
        maxLength={200}
        style={[type.body, { height: 44, color: c.tx, backgroundColor: c.s2, borderRadius: 12, paddingHorizontal: 12 }]}
      />
      <Button
        title="Open this slot"
        loading={busy}
        onPress={async () => {
          const at = new Date(days[day]);
          const [h, m] = time.split(':').map(Number);
          at.setHours(h, m, 0, 0);
          setBusy(true);
          try {
            await addSlot(at, mins, topic, note.trim());
            haptic('success');
            showToast('Slot open. People can book it from your profile and the Mentors page.');
            setNote('');
            onAdded();
          } catch (e) {
            showToast(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </View>
  );
}
