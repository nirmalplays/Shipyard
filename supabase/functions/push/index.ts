// Edge Function "push": sends phone notifications through Firebase Cloud Messaging (HTTP v1).
// Called only by the database (pg_net triggers on notifications and messages) with the shared x-push-secret header.
//
// POST { kind: 'notification', id }  -> the notification's owner
// POST { kind: 'message', id }       -> every other member of the chat (skips muted members and very large groups).
//   WhatsApp-style: one notification per chat (same Android tag, so it replaces itself) that sums up what that
//   person hasn't read yet: "The Pool · 4 new messages" with the last few lines. Someone who has already read up to
//   this message (they had the chat open) gets nothing.
//
// Secrets: PUSH_SECRET (shared with Vault 'push_secret'), FCM_SERVICE_ACCOUNT (the Firebase service-account JSON).
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SECRET = Deno.env.get('PUSH_SECRET') ?? '';
const SA_RAW = Deno.env.get('FCM_SERVICE_ACCOUNT') ?? '';
/** Group chats bigger than this don't push every message (it would be noise). */
const MAX_GROUP_PUSH = 60;

const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });

// ---------------------------------------------------------------- Google OAuth (service account -> access token)
interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}
let cached: { token: string; exp: number } | null = null;
/** Last FCM error of this request, returned to the caller so failures show up in net._http_response. */
let lastError = '';

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function accessToken(sa: ServiceAccount) {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  // The key may arrive with real newlines or with literal "\n" sequences (secret stores escape them): strip both, and
  // anything else that isn't base64, before decoding.
  const pem = sa.private_key
    .replace(/-----[^-]+-----/g, '')
    .replace(/\\n/g, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const der = Uint8Array.from(atob(pem), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const jwt = `${header}.${claims}.${b64url(sig)}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('Google auth failed');
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return cached.token;
}

interface Push {
  title: string;
  body: string;
  href?: string;
  tag?: string;
}

async function sendTo(userIds: string[], p: Push) {
  if (!userIds.length || !SA_RAW) return 0;
  let sa: ServiceAccount;
  try {
    sa = JSON.parse(SA_RAW) as ServiceAccount;
  } catch {
    // Some secret stores double-escape the JSON: try once more with the escapes undone.
    sa = JSON.parse(SA_RAW.replace(/\\"/g, '"').replace(/^"|"$/g, '')) as ServiceAccount;
  }
  const { data: rows } = await db.from('push_tokens').select('token').in('user_id', userIds);
  const tokens = (rows ?? []).map((r: { token: string }) => r.token);
  if (!tokens.length) return 0;
  const auth = await accessToken(sa);
  let sent = 0;
  await Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: p.title.slice(0, 80), body: p.body.slice(0, 600) },
            data: { href: p.href ?? '/notifications' },
            android: { priority: 'HIGH', notification: { channel_id: 'default', tag: p.tag, sound: 'default' } },
          },
        }),
      });
      if (res.ok) sent++;
      else {
        const err = await res.text();
        lastError = `${res.status} ${err.slice(0, 200)}`;
        if (res.status !== 404 && res.status !== 400) return;
        // Uninstalled app or stale token: forget it.
        if (/UNREGISTERED|not a valid FCM registration token/i.test(err)) await db.from('push_tokens').delete().eq('token', token);
      }
    }),
  );
  return sent;
}

const nameOf = async (id: string) => {
  const { data } = await db.from('profiles').select('name, username').eq('id', id).maybeSingle();
  return (data?.name as string) || (data?.username as string) || 'Someone';
};

function messagePreview(m: { type: string; body: string; media?: { kind?: string; once?: boolean } | null }) {
  if (m.media?.once) return m.media.kind === 'video' ? 'Sent a view-once video' : 'Sent a view-once photo';
  if (m.media?.kind === 'image') return m.body ? `Photo: ${m.body}` : 'Sent a photo';
  if (m.media?.kind === 'video') return 'Sent a video';
  if (m.media?.kind === 'voice') return 'Sent a voice note';
  if (m.media?.kind === 'file') return 'Sent a file';
  if (m.type === 'code') return 'Shared some code';
  if (m.type === 'poll') return 'Started a poll';
  return m.body || 'New message';
}

/** Constant-time string compare, so the secret can't be guessed byte by byte from response timing. */
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  if (!SECRET || !safeEqual(req.headers.get('x-push-secret') ?? '', SECRET)) return new Response('forbidden', { status: 403 });
  lastError = '';
  try {
    const { kind, id } = await req.json();
    if (kind === 'notification') {
      const { data: n } = await db.from('notifications').select('user_id, text, href').eq('id', id).maybeSingle();
      if (!n) return Response.json({ sent: 0 });
      const sent = await sendTo([n.user_id], { title: 'Shipyard', body: n.text, href: n.href ?? '/notifications', tag: `n-${id}` });
      return Response.json({ sent, error: lastError || undefined });
    }
    if (kind === 'message') {
      const { data: m } = await db.from('messages').select('id, conversation_id, sender_id, type, body, media, parent_id, reply_to_id, deleted_at').eq('id', id).maybeSingle();
      if (!m || m.deleted_at) return Response.json({ sent: 0 });
      const { data: conv } = await db.from('conversations').select('id, kind, title').eq('id', m.conversation_id).maybeSingle();
      if (!conv) return Response.json({ sent: 0 });
      const now = new Date().toISOString();
      const { data: members } = await db.from('conversation_members').select('user_id, muted_until, last_read_at').eq('conversation_id', m.conversation_id);
      const all = (members ?? []) as { user_id: string; muted_until: string | null; last_read_at: string | null }[];
      if (conv.kind !== 'dm' && all.length > MAX_GROUP_PUSH) return Response.json({ sent: 0, skipped: 'large group' });
      // People this message replies to or @mentions get their own "replied to you" / "mentioned you" notification
      // (database triggers), so they're left out of the chat summary push: one banner per message, like WhatsApp.
      const own = new Set<string>();
      if (conv.kind !== 'dm') {
        if (m.reply_to_id) {
          const { data: target } = await db.from('messages').select('sender_id').eq('id', m.reply_to_id).maybeSingle();
          if (target?.sender_id) own.add(target.sender_id as string);
        }
        const handles = [...(m.body ?? '').matchAll(/(?:^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{2,30}[A-Za-z0-9_])/g)].map((x) => x[1].toLowerCase()).slice(0, 10);
        if (handles.length) {
          const { data: ps } = await db.from('profiles').select('id, username').in('username', handles);
          for (const p of ps ?? []) own.add(p.id as string);
        }
      }
      const to = all.filter((x) => x.user_id !== m.sender_id && !own.has(x.user_id) && !(x.muted_until && x.muted_until > now));
      if (!to.length) return Response.json({ sent: 0 });

      // Recent chat lines (last day, newest 40) to build each person's unread summary from.
      const { data: cur } = await db.from('messages').select('created_at').eq('id', m.id).maybeSingle();
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data: recent } = await db
        .from('messages')
        .select('id, sender_id, type, body, media, created_at')
        .eq('conversation_id', m.conversation_id)
        .is('deleted_at', null)
        .is('parent_id', null)
        .gte('created_at', since)
        .not('sender_id', 'in', '("bot","system")')
        .not('type', 'in', '("system","welcome")')
        .order('created_at', { ascending: false })
        .limit(40);
      const lines = ((recent ?? []) as { id: string; sender_id: string; type: string; body: string; media: { kind?: string; once?: boolean } | null; created_at: string }[]).reverse();
      const names = new Map<string, string>();
      for (const id of new Set(lines.map((l) => l.sender_id))) names.set(id, await nameOf(id));
      const at = (cur?.created_at as string) ?? now;
      const title = conv.kind === 'dm' ? names.get(m.sender_id) ?? (await nameOf(m.sender_id)) : conv.title || 'Group chat';

      let sent = 0;
      await Promise.all(
        to.map(async (r) => {
          const read = r.last_read_at ?? '1970-01-01';
          if (read >= at) return; // already read it (chat open)
          const unread = lines.filter((l) => l.created_at > read && l.sender_id !== r.user_id);
          if (!unread.length) unread.push({ ...m, created_at: at } as never);
          const shown = unread.slice(-5).map((l) => (conv.kind === 'dm' ? messagePreview(l) : `${names.get(l.sender_id) ?? 'Someone'}: ${messagePreview(l)}`));
          const n = unread.length;
          sent += await sendTo([r.user_id], {
            title: n > 1 ? `${title} · ${n >= 40 ? '40+' : n} new messages` : title,
            body: shown.join('\n'),
            href: `/chat/${m.conversation_id}`,
            tag: `c-${m.conversation_id}`,
          });
        }),
      );
      return Response.json({ sent, error: lastError || undefined });
    }
    return Response.json({ error: 'unknown kind' }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
});
