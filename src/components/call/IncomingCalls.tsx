// Rings this device when someone calls one of your chats: listens for new `calls` rows over Realtime (RLS limits them to
// chats you're in) and opens the full-screen incoming-call screen. Also catches a call that started while the app was
// in the background. While the app is closed there is no ring yet: that needs push notifications (Firebase).
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { CallRow } from '../../data/calls';
import { useStore } from '../../data/store';
import { supabase } from '../../lib/supabase';

const FRESH_MS = 40_000;

export function IncomingCalls() {
  const { state } = useStore();
  const me = state?.meId;
  const path = usePathname();
  const pathRef = useRef(path);
  const shown = useRef(new Set<string>());
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  useEffect(() => {
    if (!me) return;
    const open = (c: CallRow) => {
      if (c.caller_id === me || c.status !== 'ringing' || shown.current.has(c.id)) return;
      if (Date.now() - new Date(c.created_at).getTime() > FRESH_MS) return;
      if (pathRef.current.startsWith('/call/')) return; // already on a call
      shown.current.add(c.id);
      router.push({ pathname: '/call/[id]', params: { id: c.id, kind: c.kind } });
    };
    const check = () =>
      supabase
        .from('calls')
        .select('*')
        .eq('status', 'ringing')
        .gte('created_at', new Date(Date.now() - FRESH_MS).toISOString())
        .neq('caller_id', me)
        .order('created_at', { ascending: false })
        .limit(1)
        .then(({ data }) => data?.[0] && open(data[0] as CallRow));
    const ch = supabase
      .channel(`incoming-calls:${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls' }, (p) => open(p.new as CallRow))
      .subscribe();
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      ch.unsubscribe();
      sub.remove();
    };
  }, [me]);
  return null;
}
