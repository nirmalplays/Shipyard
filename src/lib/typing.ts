// "X is typing…" over Supabase Realtime broadcast (nothing stored). One channel per open chat; pings are throttled and
// expire after a few seconds. On networks that block realtime it simply shows nothing.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

const PING_EVERY = 2500;
const EXPIRES = 4500;

export function useTyping(conversationId: string | undefined, meId: string | undefined, enabled = true) {
  const [typers, setTypers] = useState<Record<string, number>>({});
  const chan = useRef<RealtimeChannel | null>(null);
  const last = useRef(0);

  useEffect(() => {
    if (!enabled || !conversationId || !meId) return;
    const ch = supabase.channel(`typing:${conversationId}`, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const uid = (payload as { uid?: string })?.uid;
      if (!uid || uid === meId) return;
      setTypers((t) => ({ ...t, [uid]: Date.now() + EXPIRES }));
    }).subscribe();
    chan.current = ch;
    const sweep = setInterval(() => {
      setTypers((t) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(t).filter(([, until]) => until > now));
        return Object.keys(next).length === Object.keys(t).length ? t : next;
      });
    }, 1000);
    return () => {
      clearInterval(sweep);
      chan.current = null;
      supabase.removeChannel(ch);
    };
  }, [conversationId, meId, enabled]);

  /** Call on every keystroke; sends at most one ping per PING_EVERY ms. */
  const ping = useCallback(() => {
    const now = Date.now();
    if (!chan.current || now - last.current < PING_EVERY) return;
    last.current = now;
    chan.current.send({ type: 'broadcast', event: 'typing', payload: { uid: meId } }).catch(() => {});
  }, [meId]);

  return { typers: Object.keys(typers), ping };
}
