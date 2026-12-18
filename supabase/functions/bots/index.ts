// Edge Function "bots": drives the 14 community persona accounts. Called by pg_cron through public._bots_call():
//   ?action=tick     every 2 min: follow back, accept friend / message requests, reply to DMs, @mentions, replies and
//                    comments, Pool chatter when it's quiet (with the odd re-engagement tag), posts, comments, then sends
//                    whatever in bot_outbox is due. Replies are written at send time so they see the latest messages.
//   ?action=collect  twice an hour: fresh material for posts (HN, dev.to, GitHub, r/developersIndia) into bot_ideas.
//   ?action=test     { username, history: [{from:'them'|'me', text}] } -> a DM reply, nothing sent (for tuning).
// Auth: header x-bots-secret must equal the BOTS_SECRET function secret (the same value is in vault as bots_secret).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { llm, parseJson, resetLlm, used, type Msg } from './llm.ts';
import { awake, goingOffline, humanise, istNow, minutesToWake, preferFor, replyDelaySec, system, who, type Bot } from './persona.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SECRET = Deno.env.get('BOTS_SECRET') ?? '';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const later = (sec: number) => new Date(Date.now() + sec * 1000).toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let started = Date.now();
const timeLeft = () => 120_000 - (Date.now() - started);

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-bots-secret') !== SECRET) return json({ error: 'unauthorized' }, 401);
  resetLlm();
  started = Date.now();
  const action = new URL(req.url).searchParams.get('action') ?? 'tick';
  try {
    const out = action === 'collect' ? await collect() : action === 'chatter' ? await forceChatter() : action === 'test' ? await test(await req.json()) : await tick();
    return json({ ok: true, ...out, llm: used });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message, llm: used }, 500);
  }
});

// ---------------------------------------------------------------- data
type Row = Record<string, unknown>;
type BotX = Bot & { posts_per_day: number; last_post_at: string | null; busy_until: string | null };
async function settings(): Promise<Record<string, unknown>> {
  const { data } = await db.from('bot_settings').select('key, value');
  return Object.fromEntries((data ?? []).map((r: Row) => [r.key, r.value]));
}
async function loadBots(all = false): Promise<BotX[]> {
  let q = db.from('bot_accounts').select('user_id, enabled, posts_per_day, last_post_at, busy_until, persona, profiles!inner(username, name, city, role, stack)');
  if (!all) q = q.eq('enabled', true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((r: any) => ({ user_id: r.user_id, persona: r.persona, posts_per_day: r.posts_per_day, last_post_at: r.last_post_at, busy_until: r.busy_until, ...r.profiles }));
}
let styleCache: { flavour: string; snippet: string }[] | null = null;
async function snippets(bot: Bot, n = 6) {
  if (!styleCache) styleCache = ((await db.from('bot_style').select('flavour, snippet').limit(2000)).data ?? []) as { flavour: string; snippet: string }[];
  const mine = styleCache.filter((s) => s.flavour === bot.persona.flavour);
  const eng = styleCache.filter((s) => s.flavour === 'english');
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const src = i % 2 === 0 && mine.length ? mine : eng.length ? eng : styleCache;
    if (src.length) out.push(pick(src).snippet.split('\n').slice(0, 6).join('\n'));
  }
  return [...new Set(out)];
}
/** Seconds to wait before a bot acts: a human delay, or until the bot is awake (plus a bit). */
function minutesToWakeAfter(bot: Bot) {
  return minutesToWake({ ...bot, persona: bot.persona }) || (() => {
    const [s] = bot.persona.active ?? [9, 24];
    const h = istNow(new Date(Date.now() + 40 * 60_000)).hour;
    return Math.round(((s - h + 24) % 24) * 60) + 40;
  })();
}
function delay(bot: Bot, a: number, b: number) {
  const wake = minutesToWake(bot);
  return wake ? wake * 60 + rnd(60, 40 * 60) : rnd(a, b);
}
async function memoryOf(bot: Bot, user?: string | null) {
  let q = db.from('bot_memory').select('fact, about_user').eq('bot_id', bot.user_id).order('id', { ascending: false }).limit(40);
  if (user) q = q.or(`about_user.is.null,about_user.eq.${user}`);
  else q = q.is('about_user', null);
  const { data } = await q;
  return ((data ?? []) as Row[]).slice(0, 25).reverse().map((m) => String(m.fact));
}
/** Remember what the bot just claimed about itself (stories, plans, likes) so later chats stay consistent. */
async function remember(bot: Bot, said: string, context: string, user?: string | null) {
  if (said.length < 12) return;
  try {
    const out = await llm([{ role: 'user', content: `${bot.persona.first} just said this in a chat:\n"${said}"\n(context: ${context.slice(0, 600)})\n\nList any NEW personal facts or stories ${bot.persona.first} claimed about their own life (events, plans, family, friends, likes, things that happened), each as a short third-person note like "went to a hackathon in Kochi last weekend". Ignore opinions about the topic, tech explanations and greetings. Output only a JSON array of strings, [] if none.` }], { max: 300, temp: 0.2, prefer: '20b' });
    const facts = (parseJson<string[]>(out) ?? []).filter((f) => typeof f === 'string' && f.length > 5).slice(0, 3);
    if (facts.length) await db.from('bot_memory').insert(facts.map((f) => ({ bot_id: bot.user_id, fact: f.slice(0, 300), about_user: user ?? null })));
  } catch { /* memory is best-effort */ }
}
async function names(ids: string[]) {
  const { data } = await db.from('profiles').select('id, name, username, role').in('id', [...new Set(ids)]);
  return new Map((data ?? []).map((p: Row) => [p.id as string, p as { id: string; name: string; username: string; role: string }]));
}
function msgText(m: Row) {
  const media = m.media as unknown[] | null;
  if (m.type === 'image' || (Array.isArray(media) && media.length)) return (m.body ? m.body + ' ' : '') + '[sent a photo]';
  if (m.type === 'voice') return '[voice note]';
  if (m.type === 'code') return (m.body ?? '') + '\n```' + (m.code ?? '') + '```';
  if (m.type === 'poll') return '[poll] ' + (m.body ?? '');
  return (m.body as string) ?? '';
}

// ---------------------------------------------------------------- tick
async function tick() {
  const S = await settings();
  if (S.enabled === false) return { skipped: 'off' };
  const bots = await loadBots();
  const byId = new Map(bots.map((b) => [b.user_id, b]));
  const { data: inbox, error } = await db.rpc('_bots_inbox');
  if (error) throw new Error(error.message);
  const mark: Row[] = [];
  const queue: Row[] = [];
  const seen = new Set<string>();

  for (const f of inbox.follows) {
    const bot = byId.get(f.bot);
    mark.push({ kind: 'follow', ref: `${f.user}:${f.bot}`, bot: f.bot });
    if (bot) queue.push({ bot_id: f.bot, kind: 'follow', target_user: f.user, send_at: later(delay(bot, 90, 25 * 60)) });
  }
  for (const f of inbox.friends) {
    const bot = byId.get(f.bot);
    mark.push({ kind: 'friend', ref: `${f.user}:${f.bot}`, bot: f.bot });
    if (bot) queue.push({ bot_id: f.bot, kind: 'follow', target_user: f.user, meta: { friend: true }, send_at: later(delay(bot, 60, 15 * 60)) });
  }
  if (S.dm_replies !== false) {
    for (const d of inbox.dms) {
      const bot = byId.get(d.bot);
      mark.push({ kind: 'dm', ref: d.msg, bot: d.bot });
      if (bot) queue.push({ bot_id: d.bot, kind: 'dm', conversation_id: d.conv, target_user: d.user, meta: { gen: 'dm' }, send_at: later(replyDelaySec(bot)) });
    }
  }
  for (const m of inbox.mentions) {
    const bot = byId.get(m.bot);
    mark.push({ kind: 'mention', ref: `${m.msg}:${m.bot}`, bot: m.bot });
    const key = m.bot + m.conv;
    if (!bot || seen.has(key)) continue;
    seen.add(key);
    queue.push({
      bot_id: m.bot, kind: m.kind === 'pool' ? 'pool' : 'chat', conversation_id: m.conv, reply_to_id: m.msg, target_user: m.user,
      meta: { gen: 'reply', msg: m.msg }, send_at: later(replyDelaySec(bot)),
    });
  }
  for (const c of inbox.comments) {
    const bot = byId.get(c.bot);
    mark.push({ kind: 'comment', ref: c.comment, bot: c.bot });
    if (bot) queue.push({ bot_id: c.bot, kind: 'comment', post_id: c.post, target_user: c.user, meta: { gen: 'comment_reply', parent: c.comment }, send_at: later(delay(bot, 120, 30 * 60)) });
  }

  // Posts: a daily total (setting posts_per_day_total, default 30) spread evenly over 8 AM - midnight IST.
  // Each tick checks whether we're behind the even pace; if so one awake bot posts, the one furthest below its
  // share (bot weight = posts_per_day, 0 = never posts). At least 20 min between posts across all bots.
  const now = Date.now();
  {
    const total = Math.max(0, Math.min(200, Number(S.posts_per_day_total ?? 30)));
    const { hour: h } = istNow();
    const startH = 8, endH = 24;
    if (total && h >= startH && h < endH) {
      const istMidnight = new Date(Date.parse(istNow().date + 'T00:00:00+05:30')).toISOString();
      const { data: today } = await db.from('bot_outbox').select('bot_id, send_at, sent_at').eq('kind', 'post').eq('cancelled', false).gte('send_at', istMidnight);
      const rows = (today ?? []) as Row[];
      const due = Math.floor(total * (h - startH) / (endH - startH)) + 1;
      const lastAt = Math.max(0, ...rows.map((r) => Date.parse(r.send_at as string)));
      const pending = rows.some((r) => !r.sent_at);
      if (rows.length < due && rows.length < total && !pending && now - lastAt > 20 * 60_000) {
        const count = new Map<string, number>();
        for (const r of rows) count.set(r.bot_id as string, (count.get(r.bot_id as string) ?? 0) + 1);
        const weightSum = bots.reduce((x, b) => x + (b.posts_per_day || 0), 0) || 1;
        const cands = bots.filter((b) => b.posts_per_day > 0 && awake(b))
          .map((b) => ({ b, gap: (total * b.posts_per_day) / weightSum - (count.get(b.user_id) ?? 0) + Math.random() * 0.5 }))
          .filter((x) => (count.get(x.b.user_id) ?? 0) < 30)
          .sort((x, y) => y.gap - x.gap);
        if (cands.length) {
          const b = cands[0].b;
          queue.push({ bot_id: b.user_id, kind: 'post', meta: { gen: 'post' }, send_at: later(rnd(30, 300)) });
          await db.from('bot_accounts').update({ last_post_at: new Date().toISOString() }).eq('user_id', b.user_id);
        }
      }
    }
  }
  // Comments on fresh posts by real members (roughly one an hour at most).
  for (const t of inbox.post_targets) {
    if (Math.random() > 0.12) continue;
    const cands = bots.filter((b) => awake(b) && b.user_id !== t.author);
    if (!cands.length) continue;
    const b = pick(cands);
    queue.push({ bot_id: b.user_id, kind: 'comment', post_id: t.id, target_user: t.author, meta: { gen: 'comment' }, send_at: later(rnd(180, 40 * 60)) });
  }

  if (mark.length) await db.rpc('_bots_mark', { p_items: mark });
  if (queue.length) {
    const { error: qe } = await db.from('bot_outbox').insert(queue.map((q) => ({ meta: {}, ...q })));
    if (qe) throw new Error('queue: ' + qe.message);
  }

  // Pool chatter when the Pool has been quiet (9 AM - 1 AM IST), max 8 sessions a day.
  let chatted = 0;
  const { hour } = istNow();
  const quietMin = Number(S.pool_quiet_minutes ?? 40);
  const quietFor = inbox.pool_last ? (now - Date.parse(inbox.pool_last)) / 60000 : 1e9;
  // Silent spells: about one hour in five the bots leave the Pool alone, so it doesn't feel scripted.
  const silentHour = hashN(istNow().date + Math.floor(hour)) % 5 === 0;
  if (S.pool_chatter !== false && !silentHour && inbox.pool_pending === 0 && inbox.chatter_today < 14 && (hour >= 9 || hour < 1) && quietFor > quietMin && Math.random() < 0.3) {
    chatted = await chatter(bots, inbox, S).catch(() => 0);
  }
  // Join in when real members are talking in the Pool (not tagged): one bot, now and then.
  if (S.pool_join_in !== false && !silentHour && inbox.pool_pending === 0 && Math.random() < 0.35) {
    const since = new Date(now - 12 * 60_000).toISOString();
    const { data: recent } = await db.from('messages').select('sender_id, created_at').eq('conversation_id', 'pool').is('deleted_at', null).gte('created_at', new Date(now - 20 * 60_000).toISOString());
    const botIds = new Set(bots.map((b) => b.user_id));
    const humans = ((recent ?? []) as Row[]).filter((m) => !botIds.has(m.sender_id as string) && !['system', 'bot'].includes(m.sender_id as string) && (m.created_at as string) >= since);
    const botsSpoke = ((recent ?? []) as Row[]).some((m) => botIds.has(m.sender_id as string));
    const cands = bots.filter((b) => awake(b) && !(b.busy_until && Date.parse(b.busy_until) > now));
    if (humans.length >= 2 && !botsSpoke && cands.length) {
      const b = pick(cands);
      await db.from('bot_outbox').insert({ bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', meta: { gen: 'join' }, send_at: later(rnd(30, 240)) });
      chatted++;
    }
  }

  const sent = await sendDue(byId);
  return { queued: queue.length, chatter: chatted, sent };
}

function hashN(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// ---------------------------------------------------------------- chatter
const SEEDS = [
  'what everyone is eating tonight / mess food', 'placement and internship stress', 'a bug that ate their whole evening', 'weekend plans',
  'exams / internals coming up', 'which laptop or keyboard to buy', 'some new AI tool everyone is talking about', 'last night\'s cricket match',
  'the weather / rain', 'college fest happening', 'late night coding sessions', 'favourite VS Code theme or font', 'DSA vs development, what to focus on',
  'a show or movie they are watching', 'chai vs coffee', 'leetcode contest this week', 'hackathon ideas', 'first salary / stipend plans',
  'group project teammate who does nothing', 'a meme situation from class',
];
async function chatter(bots: Bot[], inbox: Row, S: Record<string, unknown>) {
  const up = bots.filter((b) => awake(b)).sort(() => Math.random() - 0.5);
  if (up.length < 2) return 0;
  const cast = up.slice(0, Math.random() < 0.5 ? 2 : 3);
  let topic = pick(SEEDS);
  if (Math.random() < 0.4) {
    const { data } = await db.from('bot_ideas').select('title, url').in('source', ['devto', 'github']).order('created_at', { ascending: false }).limit(15);
    if (data?.length) topic = 'this tech news: ' + pick(data as Row[]).title;
  }
  const reCands = (inbox.reengage as Row[]) ?? [];
  const target = S.reengage !== false && Number(inbox.reengaged_today) < Number(S.reengage_per_day ?? 3) && reCands.length && Math.random() < 0.5 ? reCands[0] : null;
  const sn = await snippets(cast[0], 8);
  const prompt = `Write a short, realistic group chat moment in "The Pool", the main group chat of Shipyard (an app for Indian CS students and devs).
People talking:
${cast.map((b) => `- ${b.persona.first}: ${who(b)}`).join('\n')}
Topic to drift into: ${topic}.
${target ? `Somewhere in the middle, one of them tags @${target.username} (${target.name}, into ${target.role || 'coding'}${(target.stack as string[])?.length ? ', ' + (target.stack as string[]).slice(0, 3).join('/') : ''}) in a natural friendly way: why they've gone so quiet, where they've been, or asking their opinion on the topic. Write the tag exactly as @${target.username}. Only one tag.\n` : ''}
Rules: 4 to 8 messages total. Real WhatsApp rhythm: short, mostly lowercase, no full stops, slang and language mixing that fits each person, banter, reactions like "lol", "nooo", "😭". Someone can send two texts in a row. Don't open with "hey guys". Not cringe, not wholesome-ad-like, no hashtags.
Style reference (rhythm only, never reuse names or content):
${sn.join('\n---\n')}
Output only JSON: [{"who": "<first name>", "text": "<message>"}]`;
  const lines = parseJson<{ who: string; text: string }[]>(await llm([{ role: 'user', content: prompt }], { max: 900 }));
  if (!Array.isArray(lines) || lines.length < 2) return 0;
  const session = crypto.randomUUID();
  let t = rnd(5, 40);
  const rows: Row[] = [];
  for (const l of lines.slice(0, 9)) {
    const b = cast.find((c) => c.persona.first.toLowerCase() === String(l.who).toLowerCase().trim()) ?? null;
    const text = b ? humanise(String(l.text ?? ''), b).join(' ') : '';
    if (!b || !text) continue;
    const tagged = target && text.includes('@' + target.username);
    rows.push({
      bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', body: text.slice(0, 600), send_at: later(t),
      meta: tagged ? { session, reengage: target!.id } : { session }, target_user: tagged ? target!.id : null,
    });
    t += rnd(12, 95) + text.length * 1.2;
  }
  if (rows.length < 2) return 0;
  await db.from('bot_outbox').insert(rows);
  return rows.length;
}

/** Admin / testing: start a Pool conversation now (queued with human gaps, sent by the next ticks). */
async function forceChatter() {
  const bots = await loadBots();
  const { data: inbox } = await db.rpc('_bots_inbox');
  return { chatter: await chatter(bots, inbox, await settings()) };
}

// ---------------------------------------------------------------- send
async function sendDue(byId: Map<string, Bot>) {
  const { data: due } = await db.from('bot_outbox').select('*').is('sent_at', null).eq('cancelled', false).lte('send_at', new Date().toISOString()).order('send_at').limit(12);
  let sent = 0;
  for (const o of (due ?? []) as Row[]) {
    if (timeLeft() < 25_000) break;
    // Claim it (concurrent ticks never send twice).
    const { data: claimed } = await db.from('bot_outbox').update({ sent_at: new Date().toISOString() }).eq('id', o.id).is('sent_at', null).select('id');
    if (!claimed?.length) continue;
    const bot = byId.get(o.bot_id as string);
    if (!bot) {
      await db.from('bot_outbox').update({ cancelled: true, sent_at: null }).eq('id', o.id);
      continue;
    }
    try {
      const r = await perform(bot, o);
      await db.from('bot_outbox').update({ ref: r.ref ?? null, body: r.body ?? o.body, sent_at: new Date().toISOString() }).eq('id', o.id);
      sent++;
    } catch (e) {
      await db.from('bot_outbox').update({ error: (e as Error).message.slice(0, 500) }).eq('id', o.id);
    }
  }
  return sent;
}

async function perform(bot: Bot, o: Row): Promise<{ ref?: string | null; body?: string }> {
  const meta = (o.meta ?? {}) as Row;
  switch (o.kind) {
    case 'follow': {
      if (meta.friend) await db.rpc('_bots_accept_friend', { p_bot: bot.user_id, p_from: o.target_user });
      const { error } = await db.from('follows').upsert({ follower_id: bot.user_id, following_id: o.target_user }, { onConflict: 'follower_id,following_id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      return {};
    }
    case 'dm': {
      await db.from('conversation_members').update({ accepted: true }).eq('conversation_id', o.conversation_id).eq('user_id', bot.user_id);
      const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', o.conversation_id);
      const offline = goingOffline(bot);
      const busy = !offline && (count ?? 0) >= 10 && Math.random() < 0.08;
      const extra = offline || busy
        ? `You have to go right after this message (${offline ? 'it\'s late, going to sleep' : pick(['mom is calling you', 'dinner time at home', 'class / lab is starting', 'going out with friends', 'phone is about to die', 'have to finish an assignment'])}). Reply to what they said, then wrap up naturally and casually like "gtg mom's calling" in your own words.`
        : '';
      const lines = await replyInChat(bot, o.conversation_id as string, 'dm', undefined, extra);
      if (!lines.length) return { body: '' };
      const ref = await say(bot, o.conversation_id as string, lines, null);
      if (offline || busy) await db.from('bot_accounts').update({ busy_until: new Date(Date.now() + (offline ? minutesToWakeAfter(bot) : rnd(25, 120)) * 60_000).toISOString() }).eq('user_id', bot.user_id);
      await remember(bot, lines.join(' '), 'DM', o.target_user as string);
      return { ref, body: lines.join('\n') };
    }
    case 'pool':
    case 'chat': {
      let lines: string[];
      if (meta.gen === 'reply') lines = await replyInChat(bot, o.conversation_id as string, 'group', meta.msg as string);
      else if (meta.gen === 'join') lines = await replyInChat(bot, o.conversation_id as string, 'join');
      else if (meta.write) lines = await opener(bot);
      else lines = [o.body as string];
      if (!lines.length) return { body: '' };
      const ref = await say(bot, o.conversation_id as string, lines, (o.reply_to_id as string) ?? null);
      if (meta.gen) await remember(bot, lines.join(' '), 'group chat');
      return { ref, body: lines.join('\n') };
    }
    case 'post': {
      const p: PostOut = meta.write === false && o.body ? { type: 'text', body: o.body as string, link: null } : await writePost(bot);
      const { data, error } = await db.from('posts').insert({ author_id: bot.user_id, type: p.type, body: p.body, link: p.link, code: p.code ?? null, lang: p.lang ?? null, thread_id: p.thread_id ?? null }).select('id').single();
      if (error) throw new Error(error.message);
      await db.from('bot_accounts').update({ last_post_at: new Date().toISOString() }).eq('user_id', bot.user_id);
      await db.rpc('_bots_touch', { p_bot: bot.user_id });
      return { ref: data.id, body: p.body + (p.code ? '\n```\n' + p.code + '\n```' : '') + (p.link ? '\n' + p.link : '') };
    }
    case 'comment': {
      const c = await writeComment(bot, o.post_id as string, (meta.parent as string) ?? null);
      if (!c) return { body: '' };
      const { data, error } = await db.from('comments').insert({ post_id: o.post_id, author_id: bot.user_id, parent_id: meta.parent ?? null, body: c }).select('id').single();
      if (error) throw new Error(error.message);
      await db.rpc('_bots_touch', { p_bot: bot.user_id });
      return { ref: data.id, body: c };
    }
  }
  throw new Error('unknown kind ' + o.kind);
}

/** Send lines as separate texts with typing-like gaps. Returns the first message id. */
async function say(bot: Bot, conv: string, lines: string[], replyTo: string | null) {
  let first: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) await sleep(Math.min(7000, 1200 + lines[i].length * 70));
    const { data, error } = await db.from('messages')
      .insert({ conversation_id: conv, sender_id: bot.user_id, type: 'text', body: lines[i].slice(0, 2000), reply_to_id: i === 0 ? replyTo : null })
      .select('id').single();
    if (error) throw new Error(error.message);
    first ??= data.id;
  }
  await db.from('conversation_members').update({ last_read_at: new Date().toISOString() }).eq('conversation_id', conv).eq('user_id', bot.user_id);
  await db.from('bot_accounts').update({ last_chat_at: new Date().toISOString() }).eq('user_id', bot.user_id);
  await db.rpc('_bots_touch', { p_bot: bot.user_id });
  return first;
}

// ---------------------------------------------------------------- writing
async function replyInChat(bot: Bot, conv: string, mode: 'dm' | 'group' | 'join', replyTo?: string, extra = ''): Promise<string[]> {
  const { data: raw } = await db.from('messages').select('id, sender_id, type, body, code, media, created_at, reply_to_id')
    .eq('conversation_id', conv).is('deleted_at', null).order('created_at', { ascending: false }).limit(mode === 'dm' ? 24 : 18);
  const msgs = ((raw ?? []) as Row[]).reverse();
  if (!msgs.length) return [];
  const who_ = await names(msgs.map((m) => m.sender_id as string));
  const sn = await snippets(bot);
  if (mode === 'dm') {
    const other = msgs.map((m) => m.sender_id as string).find((s) => s !== bot.user_id);
    const o = other ? who_.get(other) : null;
    const where = `You're in a private DM with ${o?.name ?? 'someone'} (@${o?.username ?? ''}${o?.role ? ', into ' + o.role : ''}). You've been chatting before if there are earlier messages.`;
    const conv_: Msg[] = [];
    for (const m of msgs) {
      const role = m.sender_id === bot.user_id ? 'assistant' : 'user';
      const text = msgText(m);
      if (!text) continue;
      const last = conv_[conv_.length - 1];
      if (last && last.role === role) last.content += '\n' + text;
      else conv_.push({ role, content: text });
    }
    if (!conv_.length || conv_[conv_.length - 1].role !== 'user') return [];
    if (conv_[0].role === 'assistant') conv_.unshift({ role: 'user', content: '(chat started)' });
    const mem = await memoryOf(bot, other);
    return humanise(await llm([{ role: 'system', content: system(bot, sn, where, mem, extra) }, ...conv_], { max: 600, prefer: preferFor(conv_[conv_.length - 1].content, bot) }), bot);
  }
  const target = msgs.find((m) => m.id === replyTo) ?? msgs[msgs.length - 1];
  const tw = who_.get(target.sender_id as string);
  const { data: c } = await db.from('conversations').select('kind, title').eq('id', conv).single();
  const where = c?.kind === 'pool' ? 'You\'re in The Pool, the big group chat everyone on Shipyard is in.' : `You're in the group chat "${c?.title ?? ''}".`;
  const transcript = msgs.map((m) => `${m.sender_id === bot.user_id ? bot.persona.first + ' (you)' : who_.get(m.sender_id as string)?.name ?? 'someone'}: ${msgText(m).slice(0, 400)}`).join('\n');
  const user = mode === 'join'
    ? `Recent messages (oldest first):\n${transcript}\n\nJump into this conversation naturally like a friend in the group would: react, add your take, or share a short story / experience of your own that fits. One or two short texts. Don't greet everyone.`
    : `Recent messages (oldest first):\n${transcript}\n\n${tw?.name ?? 'Someone'} tagged or replied to you: "${msgText(target).slice(0, 500)}"\nWrite your reply to them (you can use their name or not).`;
  const mem = await memoryOf(bot);
  return humanise(await llm([{ role: 'system', content: system(bot, sn, where, mem, extra) }, { role: 'user', content: user }], { max: 600, prefer: preferFor(msgText(target), bot) }), bot);
}

async function opener(bot: Bot) {
  const sn = await snippets(bot);
  const user = `Say something in The Pool to start a casual conversation, about ${pick(SEEDS)} or whatever's on your mind. One or two short texts.`;
  return humanise(await llm([{ role: 'system', content: system(bot, sn, 'You\'re in The Pool, the big group chat everyone on Shipyard is in.') }, { role: 'user', content: user }], { max: 400 }), bot);
}

const CHILL = [
  'something funny or annoying that happened in college today', 'your current coding struggle', 'what you\'re learning this week and how it\'s going',
  'a small win (bug fixed, contest, project progress)', 'a hot take about tech or college life', 'late night thoughts while coding',
  'asking people for recommendations (resources, tools, laptops, music to code to)', 'placement / internship season feelings', 'food and coding',
];
type PostOut = { type: string; body: string; link: string | null; code?: string | null; lang?: string | null; thread_id?: string | null };
type Harbor = { id: string; slug: string; name: string };
/** Pick the Harbor that best fits a topic: a clear match goes there 65% of the time, otherwise 25% to one of the bot's Harbors. */
function harborFor(bot: Bot, topic: string): string | null {
  const hs = ((bot.persona as unknown as { harbors?: Harbor[] }).harbors ?? []);
  if (!hs.length) return null;
  const words = new Set(kw(topic));
  let best: Harbor | null = null, score = 0;
  for (const h of hs) {
    const sc = kw(h.name + ' ' + h.slug.replace(/([a-z])([A-Z])/g, '$1 $2')).filter((w) => words.has(w) || [...words].some((x) => x.startsWith(w) || w.startsWith(x))).length;
    if (sc > score) { score = sc; best = h; }
  }
  if (best && Math.random() < 0.65) return best.id;
  if (!best && Math.random() < 0.25) return pick(hs).id;
  return null;
}
type Content = { kind: 'teach' | 'news' | 'jobs' | 'meme'; topics: string[] };
/** Split an optional ``` code block out of a post so it renders as a code post. */
function splitCode(raw: string): { text: string; code: string | null; lang: string | null } {
  const m = raw.match(/```(\w+)?\n([\s\S]*?)```/);
  if (!m) return { text: raw, code: null, lang: null };
  return { text: raw.replace(m[0], '').trim(), code: m[2].trim(), lang: (m[1] ?? '').toLowerCase() || null };
}
async function freshIdea(bot: Bot, lanes: string[], sources: string[] | null, words: string[]) {
  const since = new Date(Date.now() - 4 * 86400_000).toISOString();
  let q = db.from('bot_ideas').select('id, title, summary, url, source').is('used_at', null).gte('created_at', since).in('lane', lanes).order('created_at', { ascending: false }).limit(40);
  if (sources) q = q.in('source', sources);
  const { data } = await q;
  const all = (data ?? []) as Row[];
  if (!all.length) return null;
  const hit = all.filter((i) => words.some((w) => String(i.title).toLowerCase().includes(w)));
  const i = pick(hit.length ? hit : all);
  await db.from('bot_ideas').update({ used_at: new Date().toISOString(), used_by: bot.user_id }).eq('id', i.id);
  return i;
}
const kw = (topic: string) => topic.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);

async function writePost(bot: Bot): Promise<PostOut> {
  const sn = await snippets(bot, 4);
  const sys = system(bot, sn, 'You\'re writing a post for the Shipyard feed (like a chill Twitter / LinkedIn for students, not cringe). Text only, no images.', await memoryOf(bot));
  const content = (bot.persona as unknown as { content?: Content }).content;
  const ask = async (user: string, prefer?: string, max = 700) => (await llm([{ role: 'system', content: sys }, { role: 'user', content: user }], { max, prefer })).trim();

  // About 1 post in 4 is just life: keeps the account human. News accounts stay mostly on news.
  if (!content || Math.random() < (content.kind === 'news' ? 0.12 : 0.25)) {
    const user = `Write a casual feed post about: ${pick(CHILL)}. Make it specific to you (${bot.persona.interests.join(', ')}). 1 to 3 short lines, relatable and honest, real feelings, maybe ending with a question to people. No hashtags.`;
    const body = humanise(await ask(user, undefined, 400), bot).join('\n');
    if (!body) throw new Error('empty post');
    await remember(bot, body, 'feed post');
    return { type: body.trim().endsWith('?') ? 'question' : 'text', body, link: null };
  }

  // Rotate through this bot's topics.
  const persona = bot.persona as unknown as Record<string, unknown>;
  const n = content.topics.length;
  const idx = Number(persona.topic_i ?? Math.floor(Math.random() * n)) % n;
  let topic = content.topics[idx];
  await db.from('bot_accounts').update({ persona: { ...persona, topic_i: idx + 1 } }).eq('user_id', bot.user_id);
  if (content.kind === 'jobs' && istNow().day === 0) topic = 'Sunday: what did you build this week? thread';
  const thread_id = topic.startsWith('Sunday:') ? null : harborFor(bot, topic);

  if (content.kind === 'news' || (content.kind === 'jobs' && /hackathon/i.test(topic)) || /trending/i.test(topic)) {
    const i = content.kind === 'jobs'
      ? await freshIdea(bot, ['jobs'], null, [])
      : await freshIdea(bot, ['tech'], /trending/i.test(topic) ? ['github'] : null, kw(topic));
    if (i) {
      const user = `Share this real ${content.kind === 'jobs' ? 'hackathon' : 'news / project'} on the feed (your lane: ${topic}):\n${i.title}\n${String(i.summary ?? '').slice(0, 700)}\n\nWrite 2 to 5 short lines: what it is in simple words and your own take (why it matters for students, cool, useful or overhyped). Only use facts given above, don't add numbers, dates or claims that aren't there. Casual voice. No hashtags (one max). Don't paste the link, it's attached.`;
      const body = humanise(await ask(user, 'gpt-oss'), bot).join('\n');
      if (body) return { type: 'link', body, link: i.url as string, thread_id };
    }
    // No fresh source: post a useful evergreen take on the topic instead of inventing news.
  }

  if (content.kind === 'meme') {
    const discussion = topic.startsWith('Discussion:');
    const user = discussion
      ? `Start a discussion on the feed: ${topic.replace('Discussion: ', '')}. Give your own quick opinion with a reason, then ask everyone what they think. 1 to 3 short lines, casual. No hashtags.`
      : `Write a text meme about "${topic}" that Indian CS students will relate to. Use a known text-meme format (e.g. "me: ... / also me: ...", "nobody: / me at 3am: ...", "teacher: ... / me: ...", "POV: ..."), 2 to 5 short lines, actually funny, no hashtags, no emoji spam.`;
    const raw = await ask(user, undefined, 400);
    const lines = raw.split(/\n+/).map((l) => l.trim().replace(/^["']|["']$/g, '').replace(/^([^"]*)"([^"]*)$/, '$1$2')).filter(Boolean).slice(0, 6);
    const body = lines.join('\n');
    if (!body) throw new Error('empty post');
    return { type: discussion ? 'question' : 'text', body, link: null, thread_id };
  }

  const jobsRule = content.kind === 'jobs' ? ' Never invent specific openings, companies that are hiring, stipends, dates or deadlines: give real how-to advice instead.' : '';
  const user = topic.startsWith('Sunday:')
    ? 'It\'s Sunday. Start the weekly "what did you build this week?" thread: say what you built / tried yourself this week in one line, then ask everyone to drop theirs. 2 to 3 short lines, hype energy.'
    : `Write a genuinely useful feed post on: ${topic}. Teach ONE concrete thing a student can use today (a trick, a mental model, a common mistake, a mini example or a list of 3 to 5 quick points), in your own casual voice with a bit of personality. 3 to 8 short lines. If code helps, include at most one short code block in triple backticks with the language name; the block must be valid code in that one language only (never mix languages in one block). Everything must be technically correct.${jobsRule} No hashtags (one max), no "thread 🧵", no "follow for more".`;
  let raw = await ask(user, 'gpt-oss', 900);
  // Fact-check pass: teaching posts must be correct. Fix wrong or misleading statements, keep the voice.
  if (!topic.startsWith('Sunday:')) {
    try {
      const fixed = await llm([{ role: 'user', content: `You are a strict senior engineer reviewing a short educational post written by a student for other students.\nPost:\n<<<\n${raw}\n>>>\nIf any technical statement or code is wrong, misleading or bad practice, or a code block mixes languages / isn't valid for its label, fix it with the smallest possible edit while keeping the casual voice, language mix, emoji and line structure. If it's all correct, return it unchanged. Output only the post, nothing else.` }], { max: 900, temp: 0.2, prefer: 'gpt-oss-120b' });
      if (fixed && fixed.length > raw.length * 0.5) raw = fixed.replace(/^<<<\n?|\n?>>>$/g, '').trim();
    } catch { /* keep the draft */ }
  }
  const { text, code, lang } = splitCode(raw);
  const body = text.split(/\n+/).map((l) => l.trim().replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/, '').replace(/\s*—\s*/g, ', ')).filter(Boolean).slice(0, 10).join('\n');
  if (!body) throw new Error('empty post');
  return { type: code ? 'code' : 'text', body, link: null, code, lang, thread_id };
}

async function writeComment(bot: Bot, postId: string, parent: string | null) {
  const { data: p } = await db.from('posts').select('author_id, body, title, link, code').eq('id', postId).single();
  if (!p) return '';
  const { data: cs } = await db.from('comments').select('id, author_id, body').eq('post_id', postId).order('created_at').limit(12);
  const nm = await names([p.author_id, ...((cs ?? []) as Row[]).map((c) => c.author_id as string)]);
  const sn = await snippets(bot, 4);
  const thread = ((cs ?? []) as Row[]).map((c) => `${c.author_id === bot.user_id ? 'you' : nm.get(c.author_id as string)?.name}: ${c.body}`).join('\n');
  const post = `${p.author_id === bot.user_id ? 'Your post' : `Post by ${nm.get(p.author_id)?.name}`}: ${p.title ? p.title + '\n' : ''}${p.body ?? ''}${p.code ? '\n```' + String(p.code).slice(0, 600) + '```' : ''}${p.link ? '\n(link: ' + p.link + ')' : ''}`;
  const pc = parent ? ((cs ?? []) as Row[]).find((c) => c.id === parent) : null;
  const ask = pc
    ? `${nm.get(pc.author_id as string)?.name} commented: "${pc.body}". Reply to them in 1-2 short lines.`
    : 'Write a short comment (1-2 lines): a useful tip, a genuine reaction, or a real question. Not generic like "great post" or "nice".';
  const out = humanise(await llm([{ role: 'system', content: system(bot, sn, 'You\'re commenting on a post in the Shipyard feed.') }, { role: 'user', content: `${post}\n\nComments so far:\n${thread || '(none)'}\n\n${ask}` }], { max: 400 }), bot);
  return out.join(' ').slice(0, 1000);
}

// ---------------------------------------------------------------- test
async function test(b: { username: string; history: { from: 'them' | 'me'; text: string }[]; prefer?: string; post?: boolean }) {
  const bot = (await loadBots(true)).find((x) => x.username === b.username);
  if (!bot) throw new Error('no such bot');
  if (b.post) return { post: await writePost(bot) };
  const conv: Msg[] = b.history.map((h) => ({ role: h.from === 'me' ? 'assistant' : 'user', content: h.text }));
  const sn = await snippets(bot);
  const raw = await llm([{ role: 'system', content: system(bot, sn, 'You\'re in a private DM with someone from the app.') }, ...conv], { max: 600, prefer: b.prefer ?? preferFor(conv[conv.length - 1].content, bot) });
  return { raw, lines: humanise(raw, bot) };
}

// ---------------------------------------------------------------- collect
async function collect() {
  const ideas: Row[] = [];
  const UA = { 'User-Agent': 'shipyard-feed/1.0' };
  const get = async (u: string) => {
    try {
      const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  const hn = await get('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30');
  for (const h of hn?.hits ?? []) if (h.url && h.points >= 80) ideas.push({ source: 'hn', url: h.url, title: h.title, summary: '', lane: 'tech' });
  const dev = await get('https://dev.to/api/articles?top=2&per_page=25');
  for (const a of dev ?? []) ideas.push({ source: 'devto', url: a.url, title: a.title, summary: a.description ?? '', lane: 'tech', credit: a.user?.name ?? null });
  const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const gh = await get(`https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=12`);
  for (const r of gh?.items ?? []) if (r.description) ideas.push({ source: 'github', url: r.html_url, title: `${r.full_name}: ${r.description}`.slice(0, 300), summary: `${r.stargazers_count} stars, ${r.language ?? ''}`, lane: 'tech' });
  const dp = await get('https://devpost.com/api/hackathons?status[]=upcoming&status[]=open&order_by=prize-amount');
  for (const h of dp?.hackathons ?? []) {
    const prize = String(h.prize_amount ?? '').replace(/<[^>]+>/g, '');
    ideas.push({ source: 'devpost', url: h.url, title: h.title, summary: `${h.open_state ?? ''} · ${h.submission_period_dates ?? ''} · prizes ${prize} · ${h.displayed_location?.location ?? 'online'} · themes: ${(h.themes ?? []).map((t: Row) => t.name).join(', ')}`, lane: 'jobs' });
  }
  const rd = await get('https://www.reddit.com/r/developersIndia/top.json?t=day&limit=15');
  for (const c of rd?.data?.children ?? []) {
    const d = c.data;
    if (d?.title && !d.over_18) ideas.push({ source: 'reddit', url: 'https://www.reddit.com' + d.permalink, title: d.title, summary: String(d.selftext ?? '').slice(0, 500), lane: 'chill' });
  }
  if (ideas.length) await db.from('bot_ideas').upsert(ideas, { onConflict: 'url', ignoreDuplicates: true });
  await db.from('bot_ideas').delete().lt('created_at', new Date(Date.now() - 21 * 86400_000).toISOString());
  return { found: ideas.length };
}
