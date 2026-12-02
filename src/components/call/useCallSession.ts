// Call state shared by the phone (LiveKit native) and web call screens: loads the call, follows it live, rings,
// times out, and turns accept / decline / hang up into server calls. Media is handled by the screen.
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import { answerCall, CallKind, CallRow, callToken, endCall, loadCall } from '../../data/calls';
import { useStore } from '../../data/store';
import type { User } from '../../data/types';
import { supabase } from '../../lib/supabase';

export type Phase = 'loading' | 'incoming' | 'outgoing' | 'active' | 'ended';
const RING_MS = 45_000;
const TERMINAL = ['declined', 'missed', 'cancelled', 'ended'];

const endedLabel = (s: string, iCalled: boolean) =>
  s === 'declined' ? (iCalled ? 'Call declined' : 'Declined') : s === 'missed' ? (iCalled ? 'No answer' : 'Missed call') : s === 'cancelled' ? 'Call cancelled' : 'Call ended';

export function useCallSession() {
  const params = useLocalSearchParams<{ id: string; kind?: string; outgoing?: string; room?: string; title?: string }>();
  const { state } = useStore();
  const me = state?.meId ?? '';
  const isRoom = params.id === 'room';
  const [call, setCall] = useState<CallRow | null>(null);
  const [acceptedHere, setAcceptedHere] = useState(false);
  const [endedHere, setEndedHere] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conn, setConn] = useState<{ url: string; token: string; canPublish: boolean } | null>(null);
  const backScheduled = useRef(false);

  const kind: CallKind = (call?.kind ?? (params.kind === 'audio' ? 'audio' : 'video')) as CallKind;
  const conv = call ? state?.conversations.find((c) => c.id === call.conversation_id) : undefined;
  const isDm = conv?.kind === 'dm';
  const otherId = conv?.memberIds.find((id) => id !== me) ?? (call && call.caller_id !== me ? call.caller_id : undefined);
  const peer: User | undefined = otherId ? state?.users[otherId] : undefined;
  const iCalled = !!call && call.caller_id === me;
  const title = isRoom ? params.title || 'Live room' : isDm ? peer?.name ?? 'Call' : conv?.title ?? peer?.name ?? 'Call';
  const room = isRoom ? params.room ?? '' : call ? `conv_${call.conversation_id}` : '';

  // Phase is derived: server status first, then what happened on this device.
  const serverEnded = call && TERMINAL.includes(call.status) ? endedLabel(call.status, iCalled) : null;
  // A 1:1 call picked up on another of my devices: this one stops ringing (like WhatsApp).
  const elsewhere = !!call && !isRoom && isDm && !iCalled && !acceptedHere && call.status === 'accepted' ? 'Answered on another device' : null;
  const label = endedHere ?? serverEnded ?? elsewhere ?? '';
  const phase: Phase = label
    ? 'ended'
    : isRoom
      ? 'active'
      : !call
        ? 'loading'
        : iCalled
          ? call.status === 'accepted'
            ? 'active'
            : 'outgoing'
          : acceptedHere
            ? 'active'
            : 'incoming'; // ringing, or an ongoing group call I haven't joined yet

  const leave = useCallback((text: string) => setEndedHere((cur) => cur ?? text), []);

  // Close the screen shortly after the call ends.
  useEffect(() => {
    if (phase !== 'ended' || backScheduled.current) return;
    backScheduled.current = true;
    Vibration.cancel();
    const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/inbox')), 1400);
    return () => clearTimeout(t);
  }, [phase]);

  // Load the call and follow its status live.
  useEffect(() => {
    if (isRoom) return;
    let alive = true;
    loadCall(params.id)
      .then((c) => {
        if (!alive) return;
        if (c) setCall(c);
        else setEndedHere('Call not found');
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    const ch = supabase
      .channel(`call:${params.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${params.id}` }, (p) => setCall(p.new as CallRow))
      .subscribe();
    return () => {
      alive = false;
      ch.unsubscribe();
    };
  }, [isRoom, params.id]);

  // Ringing: vibrate for the callee; give up after 45 s either way.
  const ringing = phase === 'incoming' || phase === 'outgoing';
  const callId = call?.id;
  const createdAt = call?.created_at;
  useEffect(() => {
    if (!ringing || !callId || !createdAt) return;
    if (phase === 'incoming' && Platform.OS !== 'web') Vibration.vibrate([0, 900, 1100], true);
    const left = Math.max(1000, RING_MS - (Date.now() - new Date(createdAt).getTime()));
    const t = setTimeout(() => {
      if (phase === 'outgoing') endCall(callId, 'timeout').catch(() => {});
      setEndedHere(phase === 'outgoing' ? 'No answer' : 'Missed call');
    }, left);
    return () => {
      clearTimeout(t);
      Vibration.cancel();
    };
  }, [ringing, phase, callId, createdAt]);

  // Media token: the caller joins the room right away (so they're there when it's answered), the callee after accepting.
  const wantMedia = phase === 'outgoing' || phase === 'active';
  useEffect(() => {
    if (!wantMedia || !room || conn) return;
    let alive = true;
    callToken(room)
      .then((r) => alive && setConn({ url: r.url, token: r.token, canPublish: r.can_publish !== false }))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [wantMedia, room, conn]);

  const accept = useCallback(async () => {
    if (!call) return;
    Vibration.cancel();
    try {
      const s = await answerCall(call.id, true);
      if (s === 'accepted') setAcceptedHere(true);
      else setEndedHere(endedLabel(s, false));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [call]);

  const decline = useCallback(async () => {
    if (call) await answerCall(call.id, false).catch(() => {});
    setEndedHere('Declined');
  }, [call]);

  const hangup = useCallback(async () => {
    if (call) await endCall(call.id).catch(() => {});
    setEndedHere('Call ended');
  }, [call]);

  const startedAt = call?.answered_at ? new Date(call.answered_at).getTime() : null;
  return { phase, call, kind, title, peer, isDm, isRoom, iCalled, room, conn, error, label, startedAt, accept, decline, hangup, leave };
}
