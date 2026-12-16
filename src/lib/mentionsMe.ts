// Does a chat message point at me (WhatsApp's "@" marker)? An @mention of my handle, @all / @everyone, or a reply to
// one of my messages.
import type { Message } from '../data/types';

export function mentionsMe(m: Message, me: { id: string; username: string }, byId: (id: string) => Message | undefined): boolean {
  if (m.senderId === me.id || m.deletedAt) return false;
  if (m.replyToId && byId(m.replyToId)?.senderId === me.id) return true;
  if (!m.body || !m.body.includes('@')) return false;
  const re = /(?:^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{2,30}[A-Za-z0-9_])/g;
  const mine = me.username.toLowerCase();
  for (const x of m.body.matchAll(re)) {
    const h = x[1].toLowerCase();
    if (h === mine || h === 'all' || h === 'everyone') return true;
  }
  return false;
}
