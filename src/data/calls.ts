// In-app voice and video calls (0017_calls.sql). A `calls` row rings the other members over Realtime; media runs on
// LiveKit in the room "conv_<conversation id>". Classes and mock interviews use the same call screen with their own
// room ("class_<uuid>", "conv_<id>").
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';

export type CallKind = 'audio' | 'video';
export type CallStatus = 'ringing' | 'accepted' | 'declined' | 'missed' | 'cancelled' | 'ended';
export interface CallRow {
  id: string;
  conversation_id: string;
  caller_id: string;
  kind: CallKind;
  status: CallStatus;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Rings everyone else in the chat (or returns the call already in progress there). */
export const placeCall = (conversationId: string, kind: CallKind) => rpc<string>('start_call', { p_conversation: conversationId, p_kind: kind });
export const answerCall = (callId: string, accept: boolean) => rpc<CallStatus>('answer_call', { p_call: callId, p_accept: accept });
export const endCall = (callId: string, reason: 'hangup' | 'timeout' = 'hangup') => rpc<CallStatus>('end_call', { p_call: callId, p_reason: reason });
export const callToken = (room: string) =>
  rpc<{ url: string; token: string; room: string; host: boolean; can_publish?: boolean }>('livekit_token', { p_room: room });

export async function loadCall(callId: string): Promise<CallRow | null> {
  const { data, error } = await supabase.from('calls').select('*').eq('id', callId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CallRow) ?? null;
}

/** Opens the in-app call screen for a room without ringing anyone (live classes, mock interviews). */
export function openRoom(room: string, title: string, kind: CallKind = 'video') {
  router.push({ pathname: '/call/[id]', params: { id: 'room', room, title, kind } });
}

export function callDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
