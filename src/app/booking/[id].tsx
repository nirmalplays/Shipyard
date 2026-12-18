// One 1:1 booking: status and countdown, the agenda, answering proposed times, moving or cancelling, joining the
// private session room (opens 10 minutes before), marking how it went and rating the mentor.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarClock, Check, ChevronLeft, ExternalLink, Video } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RateSheet } from '../../components/MentorSheets';
import { Sheet } from '../../components/Sheet';
import { Avatar, Button, Empty, Icon, MonoLabel } from '../../components/ui';
import {
  acceptBookingTime,
  Booking,
  bookingDetail,
  cancelBooking,
  countdown,
  declineBookingTimes,
  finishBooking,
  fmtDay,
  fmtTime,
  fmtWhen,
  needsMyAnswer,
  roomOpen,
  sessionRoom,
  STATUS_LABEL,
} from '../../data/booking';
import { openRoom } from '../../data/calls';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showToast } = useStore();
  const [b, setB] = useState<Booking | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [rateOpen, setRateOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    let live = true;
    bookingDetail(id)
      .then((r) => {
        if (!live) return;
        setB(r);
        setError(null);
        setNow(Date.now());
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id]);
  useFocusEffect(load);
  // Tick so the countdown and the Join button appear on time.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      haptic('success');
      showToast(done);
      load();
    } catch (e) {
      haptic('warning');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Shell><Empty title="Can't open this booking" body={error} /></Shell>;
  if (b === undefined) return <Shell><ActivityIndicator color={c.sub} style={{ marginTop: 40 }} /></Shell>;
  if (b === null) return <Shell><Empty title="Booking not found" body="It may have been removed." /></Shell>;

  const mentor = b.role === 'mentor';
  const first = b.other_name.split(' ')[0];
  const start = b.starts_at ? new Date(b.starts_at).getTime() : 0;
  const end = start + b.minutes * 60_000;
  const upcoming = b.status === 'confirmed' && end > now;
  const ended = b.status === 'confirmed' && b.starts_at && end <= now;
  const open = roomOpen(b, now);
  const answer = needsMyAnswer(b);
  const statusColor =
    b.status === 'confirmed' ? sig.openToWork : b.status === 'completed' ? c.ac : b.status === 'pending' ? sig.gold : c.danger;
  const pendingLabel = b.status === 'pending' ? (b.proposed_by_me ? `Waiting for ${first} to pick a time` : 'Pick one of the times below') : STATUS_LABEL[b.status];

  return (
    <Shell>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        {/* Who + status */}
        <Pressable onPress={() => router.push(`/profile/${b.other_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="link">
          <Avatar userId={b.other_id} name={b.other_name} size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.title, { color: c.tx }]} numberOfLines={1}>
              {mentor ? `1:1 with ${first}` : `1:1 with ${first}`}
            </Text>
            <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
              {mentor ? 'You are mentoring' : 'Your mentor'} · {b.topic_name ?? 'General'} · {b.minutes} min
            </Text>
          </View>
        </Pressable>

        <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor }} />
            <Text style={[type.footnote, weight(600), { color: statusColor }]}>{pendingLabel}</Text>
          </View>
          {b.starts_at ? (
            <>
              <Text style={[type.title, { color: c.tx }]}>{fmtDay(b.starts_at)}</Text>
              <Text style={[type.callout, { color: c.sub }]}>
                {fmtTime(b.starts_at)} to {fmtTime(new Date(end))}
                {upcoming ? ` · starts ${countdown(b.starts_at, now)}` : ''}
              </Text>
            </>
          ) : (
            <Text style={[type.callout, { color: c.sub }]}>No time fixed yet.</Text>
          )}
          {b.status === 'cancelled' && b.cancel_reason ? (
            <Text style={[type.footnote, { color: c.sub }]}>
              {b.cancelled_by_me ? 'You cancelled' : `${first} cancelled`}: “{b.cancel_reason}”
            </Text>
          ) : null}
          {b.status === 'no_show' ? (
            <Text style={[type.footnote, { color: c.sub }]}>{b.no_show_by === b.role ? "Marked as a no-show on your side." : `${first} didn't show up.`}</Text>
          ) : null}
        </View>

        {/* Join */}
        {upcoming || (b.status === 'confirmed' && open) ? (
          <View style={{ gap: 6 }}>
            <Button
              title={open ? 'Join session' : `Join opens 10 min before`}
              icon={Video}
              disabled={!open}
              onPress={() => {
                haptic('tap');
                openRoom(sessionRoom(b), `1:1 · ${b.topic_name ?? first}`, 'video');
              }}
            />
            <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>A private video room just for the two of you. Reminders arrive 24 h and 15 min before.</Text>
          </View>
        ) : null}

        {/* Proposed times */}
        {b.proposals?.length ? (
          <View style={{ gap: 8 }}>
            <MonoLabel>{answer ? (b.status === 'confirmed' ? `${first} SUGGESTED NEW TIMES` : 'PICK A TIME') : 'TIMES YOU SUGGESTED'}</MonoLabel>
            {b.proposals.map((t) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                <Icon as={CalendarClock} size={16} color={c.ac} />
                <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>{fmtWhen(t)}</Text>
                {answer ? (
                  <Button
                    title="Accept"
                    small
                    icon={Check}
                    loading={busy === t}
                    disabled={!!busy || new Date(t).getTime() < now}
                    onPress={() => act(t, () => acceptBookingTime(b.id, t), `Confirmed for ${fmtWhen(t)}.`)}
                  />
                ) : null}
              </View>
            ))}
            {answer ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title={b.status === 'confirmed' ? 'Keep the original time' : 'None work'}
                  variant="secondary"
                  small
                  style={{ flex: 1 }}
                  loading={busy === 'decline'}
                  onPress={() => act('decline', () => declineBookingTimes(b.id), b.status === 'confirmed' ? 'Kept the original time.' : 'Declined.')}
                />
                <Button
                  title="Suggest others"
                  variant="neutral"
                  small
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.mentor_id, propose: b.id, minutes: String(b.minutes) } })}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Agenda */}
        <View style={{ gap: 6 }}>
          <MonoLabel>AGENDA</MonoLabel>
          <Text style={[type.body, { color: c.tx }]}>{b.agenda || 'No agenda added.'}</Text>
          {b.link ? (
            <Pressable onPress={() => Linking.openURL(b.link)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }} accessibilityRole="link">
              <Icon as={ExternalLink} size={14} color={c.ac} />
              <Text style={[type.footnote, weight(600), { color: c.ac }]} numberOfLines={1}>
                {b.link.replace(/^https?:\/\//, '')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* After it ends */}
        {ended ? (
          <View style={{ gap: 8, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
            <Text style={[type.callout, weight(600), { color: c.tx }]}>How did it go?</Text>
            <Text style={[type.caption, { color: c.sub }]}>If you don&apos;t answer, it&apos;s settled automatically from who joined the room.</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="It happened" small style={{ flex: 1 }} loading={busy === 'done'} onPress={() => act('done', () => finishBooking(b.id, 'completed'), 'Marked as done.')} />
              <Button
                title={`${first} didn't show`}
                small
                variant="secondary"
                style={{ flex: 1 }}
                loading={busy === 'noshow'}
                onPress={() => act('noshow', () => finishBooking(b.id, 'no_show'), 'Noted.')}
              />
            </View>
          </View>
        ) : null}
        {b.status === 'completed' && !mentor && !b.rated ? <Button title={`Rate ${first}`} onPress={() => setRateOpen(true)} /> : null}

        {/* Change plans */}
        {(upcoming || b.status === 'pending') && !answer ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {upcoming ? (
              <Button
                title={mentor ? 'Suggest a new time' : 'Move'}
                variant="neutral"
                small
                style={{ flex: 1 }}
                onPress={() =>
                  router.push({
                    pathname: '/book/[id]',
                    params: mentor ? { id: b.mentor_id, propose: b.id, minutes: String(b.minutes) } : { id: b.mentor_id, move: b.id, minutes: String(b.minutes) },
                  })
                }
              />
            ) : null}
            <Button title={b.status === 'pending' ? 'Withdraw request' : 'Cancel'} variant="secondary" small style={{ flex: 1 }} onPress={() => setCancelOpen(true)} />
          </View>
        ) : null}
        {upcoming && start - now < 12 * 3600_000 ? (
          <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>Less than 12 hours to go: please only cancel if you really can&apos;t make it.</Text>
        ) : null}
      </ScrollView>

      <Sheet visible={cancelOpen} onClose={() => setCancelOpen(false)} title={b.status === 'pending' ? 'Withdraw request' : 'Cancel this 1:1'}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
          <Text style={[type.footnote, { color: c.sub }]}>{first} gets a notification with your reason{upcoming ? ' and the time opens up again' : ''}.</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason (optional)"
            placeholderTextColor={c.faint}
            maxLength={200}
            style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12, minHeight: 70, textAlignVertical: 'top' }]}
            multiline
          />
          <Button
            title={b.status === 'pending' ? 'Withdraw' : 'Cancel 1:1'}
            variant="danger"
            loading={busy === 'cancel'}
            onPress={() =>
              act('cancel', () => cancelBooking(b.id, reason.trim()), b.status === 'pending' ? 'Request withdrawn.' : 'Cancelled.').then(() => setCancelOpen(false))
            }
          />
        </View>
      </Sheet>
      <RateSheet
        item={
          rateOpen
            ? { kind: 'session', ref_id: b.id, title: `${b.topic_name ?? '1:1'} session`, mentor_id: b.mentor_id, mentor_name: b.other_name, role: 'mentor', ended_at: new Date(end).toISOString() }
            : null
        }
        onClose={() => setRateOpen(false)}
        onDone={() => {
          setRateOpen(false);
          load();
        }}
      />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 8, paddingTop: 4 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/mentors?tab=bookings'))} style={{ width: 44, height: 44, justifyContent: 'center', paddingLeft: 8 }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
      </View>
      {children}
    </SafeAreaView>
  );
}
