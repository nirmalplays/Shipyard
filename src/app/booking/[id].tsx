// One 1:1 booking: status and countdown, answering requested / suggested times (the mentor approves every booking),
// the scheduling chat, moving or cancelling, joining the private session room (opens 10 minutes before), marking how
// it went and rating the mentor.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarClock, Check, ChevronLeft, ExternalLink, Send, Video } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RateSheet } from '../../components/MentorSheets';
import { Sheet } from '../../components/Sheet';
import { Avatar, Button, Empty, Icon, MonoLabel, useWide } from '../../components/ui';
import {
  acceptBookingTime,
  Booking,
  bookingDetail,
  BookingMessage,
  bookingMessages,
  cancelBooking,
  countdown,
  declineBookingTimes,
  finishBooking,
  fmtDay,
  fmtTime,
  fmtWhen,
  needsMyAnswer,
  openBookingChat,
  roomOpen,
  sendBookingMessage,
  sessionRoom,
  STATUS_LABEL,
} from '../../data/booking';
import { openRoom } from '../../data/calls';
import { supabase } from '../../lib/supabase';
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
  const wide = useWide();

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
  const pendingLabel =
    b.status === 'pending'
      ? b.proposed_by_me
        ? mentor
          ? `You suggested a time · waiting for ${first}`
          : `Requested · waiting for ${first} to confirm`
        : mentor
          ? `${first} requested this · confirm or suggest another time`
          : `${first} suggested another time · pick one`
      : b.status === 'confirmed' && b.proposals?.length
        ? b.proposed_by_me
          ? `Confirmed · you asked to move it`
          : `Confirmed · ${first} asked to move it`
        : STATUS_LABEL[b.status];

  return (
    <Shell>
      <View style={{ flex: 1, flexDirection: 'row', width: '100%', maxWidth: wide ? 1240 : 720, alignSelf: 'center', gap: 20, paddingHorizontal: wide ? 16 : 0 }}>
      <ScrollView style={{ flex: wide ? 1.1 : 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }}>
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
            <Text style={[type.callout, { color: c.sub }]}>Not booked yet: the time is held until {b.proposed_by_me ? first : 'you'} answer{b.proposed_by_me ? 's' : ''}.</Text>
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

        {!wide && b.status === 'confirmed' ? <BookingChat booking={b} now={now} onEvent={load} /> : null}

        {/* Proposed times */}
        {b.proposals?.length ? (
          <View style={{ gap: 8 }}>
            <MonoLabel>
              {answer
                ? b.status === 'confirmed'
                  ? `${first.toUpperCase()} WANTS TO MOVE IT TO`
                  : mentor
                    ? `${first.toUpperCase()} REQUESTED`
                    : `${first.toUpperCase()} SUGGESTED`
                : b.status === 'confirmed'
                  ? 'YOU ASKED TO MOVE IT TO'
                  : 'YOU ASKED FOR'}
            </MonoLabel>
            {b.proposals.map((t) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                <Icon as={CalendarClock} size={16} color={c.ac} />
                <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>{fmtWhen(t)}</Text>
                {answer ? (
                  <Button
                    title={mentor && b.status === 'pending' ? 'Confirm' : 'Accept'}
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
                  title={b.status === 'confirmed' ? 'Keep the original time' : 'Decline'}
                  variant="secondary"
                  small
                  style={{ flex: 1 }}
                  loading={busy === 'decline'}
                  onPress={() => act('decline', () => declineBookingTimes(b.id), b.status === 'confirmed' ? 'Kept the original time.' : 'Declined.')}
                />
                <Button
                  title="Suggest another time"
                  variant="neutral"
                  small
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.mentor_id, propose: b.id, minutes: String(b.minutes) } })}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {!wide && b.status !== 'confirmed' ? <BookingChat booking={b} now={now} onEvent={load} /> : null}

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
            {upcoming || b.status === 'pending' ? (
              // Either side can ask to reschedule: they suggest 1-3 times, the other person picks one (or declines).
              <Button
                title={b.status === 'pending' ? 'Suggest other times' : 'Reschedule'}
                variant="neutral"
                small
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.mentor_id, propose: b.id, minutes: String(b.minutes) } })}
              />
            ) : null}
            <Button title={b.status === 'pending' ? (mentor ? 'Decline request' : 'Withdraw request') : 'Cancel'} variant="secondary" small style={{ flex: 1 }} onPress={() => setCancelOpen(true)} />
          </View>
        ) : null}
        {upcoming && start - now < 12 * 3600_000 ? (
          <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>Less than 12 hours to go: please only cancel if you really can&apos;t make it.</Text>
        ) : null}
      </ScrollView>
      {wide ? (
        <View style={{ flex: 1, paddingVertical: 16, paddingBottom: 24 }}>
          <BookingChat booking={b} now={now} onEvent={load} fill />
        </View>
      ) : null}
      </View>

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

/**
 * The booking's scheduling chat: just the two of them, plus system lines for each step (requested, suggested,
 * confirmed...). The mentor opens it (button or first message); until then the student only sees the steps. Live via
 * realtime. Times only count once they're picked with the buttons above.
 */
function BookingChat({ booking, now, onEvent, fill }: { booking: Booking; now: number; onEvent: () => void; fill?: boolean }) {
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [msgs, setMsgs] = useState<BookingMessage[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const { showToast } = useStore();
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);
  const id = booking.id;
  useEffect(() => {
    let live = true;
    bookingMessages(id)
      .then((m) => live && setMsgs(m))
      .catch(() => live && setMsgs([]));
    const ch = supabase
      .channel(`booking-chat-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_messages', filter: `booking_id=eq.${id}` }, (p) => {
        const r = p.new as { id: number; sender_id: string | null; body: string; created_at: string };
        setMsgs((cur) => (cur && cur.some((x) => x.id === r.id) ? cur : [...(cur ?? []), { id: r.id, sender_id: r.sender_id, body: r.body, at: r.created_at }]));
        // A system line means the booking itself changed (confirmed, suggested, cancelled...): refresh it.
        if (r.sender_id === null) onEventRef.current();
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, [id]);
  const closed = !['pending', 'confirmed'].includes(booking.status) && now - new Date(booking.created_at).getTime() > 7 * 86400_000;
  const first = booking.other_name.split(' ')[0];
  const isMentor = booking.role === 'mentor';
  const canWrite = booking.chat_open || isMentor;
  const [opening, setOpening] = useState(false);
  const open = async () => {
    setOpening(true);
    try {
      await openBookingChat(id);
      haptic('success');
      onEventRef.current();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };
  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const mid = await sendBookingMessage(id, body);
      setText('');
      if (!booking.chat_open) onEventRef.current();
      setMsgs((cur) => (cur && cur.some((x) => x.id === mid) ? cur : [...(cur ?? []), { id: mid, sender_id: 'me', body, at: new Date().toISOString() }]));
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };
  return (
    <View style={[{ gap: 8 }, fill ? { flex: 1 } : null]}>
      <MonoLabel>{booking.status === 'confirmed' ? `CHAT WITH ${first.toUpperCase()}` : 'SCHEDULING CHAT'}</MonoLabel>
      <Text style={[type.caption, { color: c.sub }]}>
        {booking.chat_open
          ? `Work out a time with ${first} here. A time only counts once one of you suggests it with the buttons above and the other confirms it.`
          : isMentor
            ? `Opens by itself once the time is confirmed. Open it now if you want to talk the time or agenda through with ${first} first.`
            : `Opens once ${first} confirms a time (or sooner if they open it). Every step of your booking shows here.`}
      </Text>
      {isMentor && !booking.chat_open && ['pending', 'confirmed'].includes(booking.status) ? (
        <Button title={`Open chat with ${first}`} small variant="neutral" loading={opening} onPress={open} style={{ alignSelf: 'flex-start' }} />
      ) : null}
      <View style={[{ borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }, fill ? { flex: 1 } : null]}>
      <ScrollView
        ref={listRef}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        style={fill ? { flex: 1 } : { maxHeight: 420 }}
        contentContainerStyle={{ gap: 6, padding: 12 }}
      >
        {msgs === null ? (
          <ActivityIndicator color={c.sub} />
        ) : msgs.length === 0 ? (
          <Text style={[type.footnote, { color: c.faint, textAlign: 'center' }]}>No messages yet.</Text>
        ) : (
          msgs.map((m) =>
            m.sender_id === null ? (
              <Text key={m.id} style={[type.caption, { color: c.sub, textAlign: 'center', paddingVertical: 2 }]}>
                {m.body} · {fmtTime(m.at)}
              </Text>
            ) : (
              <View
                key={m.id}
                style={{
                  alignSelf: m.sender_id === booking.other_id ? 'flex-start' : 'flex-end',
                  maxWidth: '82%',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 16,
                  backgroundColor: m.sender_id === booking.other_id ? c.s2 : c.ac,
                }}
              >
                <Text style={[type.callout, { color: m.sender_id === booking.other_id ? c.tx : '#FFFFFF' }]}>{m.body}</Text>
                <Text style={[type.caption, { color: m.sender_id === booking.other_id ? c.faint : 'rgba(255,255,255,0.7)', alignSelf: 'flex-end' }]}>{fmtTime(m.at)}</Text>
              </View>
            ),
          )
        )}
      </ScrollView>
      </View>
      {closed ? (
        <Text style={[type.caption, { color: c.faint, textAlign: 'center' }]}>This chat is closed.</Text>
      ) : !canWrite || (isMentor && !booking.chat_open) ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={`Message ${first}`}
            placeholderTextColor={c.faint}
            maxLength={1000}
            multiline
            onSubmitEditing={send}
            style={[type.body, { flex: 1, color: c.tx, backgroundColor: c.s2, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 120 }]}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim() || sending}
            accessibilityLabel="Send"
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? c.ac : c.s2 }}
          >
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Icon as={Send} size={18} color={text.trim() ? '#FFFFFF' : c.faint} />}
          </Pressable>
        </View>
      )}
    </View>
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
