// Read receipts (Instagram-style "Seen"): how far each member of a chat has read, from conversation_members.last_read_at.
// Loaded when a chat opens and kept live through Realtime updates on that chat's member rows (mark_read writes them).
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export function useReadStates(conversationId: string | undefined, enabled = true): Record<string, number> {
  const [reads, setReads] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!enabled || !conversationId) return;
    let live = true;
    supabase
      .from('conversation_members')
      .select('user_id, last_read_at')
      .eq('conversation_id', conversationId)
      .limit(500)
      .then(({ data }) => {
        if (!live || !data) return;
        const next: Record<string, number> = {};
        for (const r of data as { user_id: string; last_read_at: string | null }[]) if (r.last_read_at) next[r.user_id] = Date.parse(r.last_read_at);
        setReads(next);
      });
    const ch = supabase
      .channel(`reads:${conversationId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` }, ({ new: row }) => {
        const r = row as { user_id?: string; last_read_at?: string | null };
        if (!r.user_id || !r.last_read_at) return;
        const at = Date.parse(r.last_read_at);
        setReads((prev) => (prev[r.user_id!] === at ? prev : { ...prev, [r.user_id!]: at }));
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, [conversationId, enabled]);
  return reads;
}

/**
 * Who to show under which message: each reader sits under the newest message they've read (like Instagram's little
 * avatars). The message's own sender and `meId` are left out. `messages` must be oldest first.
 */
export function seenByMessage(messages: { id: string; senderId: string; createdAt: number }[], reads: Record<string, number>, meId: string) {
  const out = new Map<string, string[]>();
  if (!messages.length) return out;
  for (const [uid, at] of Object.entries(reads)) {
    if (uid === meId) continue;
    // Binary search: newest message with createdAt <= at.
    let lo = 0;
    let hi = messages.length - 1;
    let hit = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (messages[mid].createdAt <= at) {
        hit = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (hit < 0) continue;
    // Skip their own messages: show them under the newest message from someone else that they've read.
    while (hit >= 0 && messages[hit].senderId === uid) hit--;
    if (hit < 0) continue;
    const id = messages[hit].id;
    out.set(id, [...(out.get(id) ?? []), uid]);
  }
  return out;
}
