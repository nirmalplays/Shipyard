// Edge Function "bots": drives the 14 community persona accounts. Called by pg_cron through public._bots_call():
//   ?action=tick     every 2 min: follow back, accept friend / message requests, reply to DMs, @mentions, replies and
//                    comments, Pool chatter when it's quiet (with the odd re-engagement tag), posts, comments, then sends
//                    whatever in bot_outbox is due. Replies are written at send time so they see the latest messages.
//   ?action=collect  twice an hour: fresh material for posts (HN, dev.to, GitHub, r/developersIndia) into bot_ideas.
//   ?action=test     { username, history: [{from:'them'|'me', text}] } -> a DM reply, nothing sent (for tuning).
// Auth: header x-bots-secret must equal the BOTS_SECRET function secret (the same value is in vault as bots_secret).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { errs, llm, parseJson, resetLlm, used, type Msg } from './llm.ts';
import { awake, chatSystem, goingOffline, humanise, istNow, minutesToWake, preferFor, replyDelaySec, system, who, type Bot } from './persona.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SECRET = Deno.env.get('BOTS_SECRET') ?? '';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const later = (sec: number) => new Date(Date.now() + sec * 1000).toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let started = Date.now();
let budget = 120_000;
const timeLeft = () => budget - (Date.now() - started);
let postMode = false; // the 'post' run writes feed posts; every other run leaves them alone

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-bots-secret') !== SECRET) return json({ error: 'unauthorized' }, 401);
  resetLlm();
  started = Date.now();
  budget = 120_000;
  postMode = false;
  const action = new URL(req.url).searchParams.get('action') ?? 'tick';
  try {
    const out = action === 'post' ? await postRun() : action === 'collect' ? await collect() : action === 'pool' ? await watch() : action === 'chatter' ? await forceChatter(await req.json().catch(() => ({}))) : action === 'backstory' ? await backstory((await req.json().catch(() => ({}))).username) : action === 'test' ? await test(await req.json()) : await tick();
    return json({ ok: true, ...out, llm: used });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message, llm: used, errs }, 500);
  }
});

// ---------------------------------------------------------------- data
type Row = Record<string, unknown>;
type BotX = Bot & { posts_per_day: number; last_post_at: string | null; busy_until: string | null };
async function settings(): Promise<Record<string, unknown>> {
  const { data } = await db.from('bot_settings').select('key, value');
  return Object.fromEntries((data ?? []).map((r: Row) => [r.key, r.value]));
}
/** Student persona bots. The AI companion is a bot_accounts row too (persona.kind = 'companion') but only ever
 *  answers DMs from members who switched it on, so it's left out unless withCompanion. */
async function loadBots(all = false, withCompanion = false): Promise<BotX[]> {
  let q = db.from('bot_accounts').select('user_id, enabled, posts_per_day, last_post_at, busy_until, persona, profiles!inner(username, name, city, role, stack)');
  if (!all) q = q.eq('enabled', true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((r: any) => ({ user_id: r.user_id, persona: r.persona, posts_per_day: r.posts_per_day, last_post_at: r.last_post_at, busy_until: r.busy_until, ...r.profiles }))
    .filter((b: BotX) => withCompanion || b.persona?.kind !== 'companion');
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
/** Real short-message exchanges from the style corpus for live chat: mostly English, some in the bot's own flavour. */
async function chatSamples(bot: Bot, n = 10) {
  if (!styleCache) await snippets(bot, 1);
  const short = (styleCache ?? []).filter((s) => { const ls = s.snippet.split('\n'); return ls.length >= 3 && ls.reduce((a, l) => a + l.length, 0) / ls.length < 45; });
  const mine = short.filter((s) => s.flavour === bot.persona.flavour && s.flavour !== 'english');
  const eng = short.filter((s) => s.flavour === 'english');
  const out = new Set<string>();
  for (let i = 0; i < n * 2 && out.size < n; i++) { const src = i % 4 === 0 && mine.length ? mine : eng; if (src.length) out.add(pick(src).snippet.split('\n').slice(0, 8).join('\n')); }
  return [...out];
}
const chatSys = async (bot: Bot, where: string, mem: string[] = [], extra = '') => chatSystem(bot, where, mem, extra, await chatSamples(bot));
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
const STOP = new Set(['what', 'when', 'where', 'which', 'with', 'your', 'have', 'that', 'this', 'there', 'they', 'from', 'about', 'like', 'just', 'were', 'been', 'will', 'would', 'could', 'should', 'yeah', 'okay']);
function words(t: string) {
  return new Set(t.toLowerCase().replace(/[^a-z0-9\u0900-\u0dff ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));
}
/** What the bot remembers right now: everything it knows about this person, the backstory / past stories that match
 *  what is being talked about, and its latest stories (so it doesn't contradict itself). */
async function memoryOf(bot: Bot, user?: string | null, query = ''): Promise<string[]> {
  const { data } = await db.from('bot_memory').select('id, fact, about_user, kind').eq('bot_id', bot.user_id)
    .or(user ? `about_user.is.null,about_user.eq.${user}` : 'about_user.is.null').order('id', { ascending: false }).limit(500);
  const rows = (data ?? []) as Row[];
  const out: string[] = [];
  const add = (r: Row) => { const f = String(r.fact); if (!out.includes(f)) out.push(f); };
  rows.filter((r) => user && r.about_user === user).slice(0, 15).forEach(add); // about this person + what you told them
  const q = words(query);
  if (q.size) {
    rows.filter((r) => !r.about_user)
      .map((r) => ({ r, n: [...words(String(r.fact))].filter((w) => q.has(w)).length }))
      .filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 10).forEach((x) => add(x.r));
  }
  rows.filter((r) => !r.about_user && r.kind === 'said').slice(0, 6).forEach(add);
  rows.filter((r) => r.kind === 'core').reverse().forEach(add); // the whole life story, always
  return out.slice(0, 70);
}
/** After a bot speaks, note what it claimed about its life (and to whom) and anything the other person shared about
 *  themselves, so nothing is lost between chats. */
async function remember(bot: Bot, said: string, context: string, user?: string | null, conv?: string | null) {
  if (said.length < 6) return;
  try {
    let recent = '';
    let theirName = 'them';
    if (conv) {
      const { data: rm } = await db.from('messages').select('sender_id, body').eq('conversation_id', conv).is('deleted_at', null).order('created_at', { ascending: false }).limit(6);
      const who_ = await names(((rm ?? []) as Row[]).map((m) => m.sender_id as string));
      recent = ((rm ?? []) as Row[]).reverse().map((m) => `${m.sender_id === bot.user_id ? bot.persona.first : who_.get(m.sender_id as string)?.name ?? 'someone'}: ${String(m.body ?? '').slice(0, 300)}`).join('\n');
      if (user) theirName = who_.get(user)?.name ?? (await names([user])).get(user)?.name ?? 'them';
    }
    const out = await llm([{ role: 'user', content: `Chat (${context}):\n${recent || bot.persona.first + ': ' + said}\n\n${bot.persona.first} just said: "${said}"\n\nExtract notes worth remembering. Output JSON {"me": [...], "them": [...]}.\n- "me": NEW personal facts or stories ${bot.persona.first} claimed about their own life (events, plans, family, friends, likes, things that happened), short third-person notes. Only concrete facts: NEVER jokes, one-liners, metaphors, moods or passing states (tired, sleepy, "fading away", "eyes closed", "cooked")${user ? ` ending with "(told ${theirName})"` : ''}.\n- "them": facts ${theirName} shared about themselves (name, city, college year, what they study, plans, problems, likes, things they asked for help with) AND how they want to be talked to (e.g. "${theirName} asked me to stop saying bro", "${theirName} doesn't know Hindi"), as short notes starting with "${theirName}".\nIgnore greetings, opinions about tech, explanations. Use [] when nothing.` }], { max: 400, temp: 0.2, prefer: '20b' });
    const j = parseJson<{ me?: string[]; them?: string[] }>(out) ?? {};
    const ok = (a?: string[]) => (Array.isArray(a) ? a : []).filter((f) => typeof f === 'string' && f.length > 5).slice(0, 4);
    const rows = [
      ...ok(j.me).map((f) => ({ bot_id: bot.user_id, fact: f.slice(0, 300), about_user: null, kind: 'said' })),
      ...(user ? ok(j.them).map((f) => ({ bot_id: bot.user_id, fact: f.slice(0, 300), about_user: user, kind: 'user' })) : []),
    ];
    if (rows.length) await db.from('bot_memory').insert(rows);
  } catch { /* memory is best-effort */ }
}
/** One-time life story per bot: ~30 concrete, consistent memories they can draw on when asked about their life. */
async function backstory(only?: string) {
  const out: Record<string, number> = {};
  for (const bot of await loadBots()) {
    if (only && bot.username !== only) continue;
    const { count } = await db.from('bot_memory').select('id', { count: 'exact', head: true }).eq('bot_id', bot.user_id).eq('kind', 'core');
    if ((count ?? 0) >= 10) continue;
    const p = bot.persona;
    const raw = await llm([{ role: 'user', content: `Create a detailed, realistic life backstory for a fictional Indian college student, as 30 short first-hand memory notes in third person.\n\nWho: ${bot.name}, ${p.gender === 'f' ? 'female' : 'male'}, ${p.year} ${p.degree}, studies in ${bot.city}, from a ${p.mother_tongue}-speaking family, speaks ${(p.languages ?? ['English', 'Hindi']).join(', ')}. Personality: ${p.vibe}. Into: ${p.interests.join(', ')}.\n\nCover: hometown and the house they grew up in, parents' jobs, siblings, a pet or no pet, school days, how they got into coding, their first laptop, best friends (first names only) and a story with them, hostel or home life now, favourite food spots (generic like "the dosa stall near the bus stop"), a trip they took, a funny embarrassing moment, a hackathon or project story, an internship or placement worry, a crush or breakup story kept light, a habit, a fear, what they do on weekends, a recent small event this week.\nRules: plausible and specific, consistent with each other, no real college names, no real celebrities or brands as personal contacts, nothing sexual. Output only a JSON array of 30 strings, each like "${p.first} ...".` }], { max: 2500, temp: 0.9, prefer: 'gpt-oss-120b' });
    const facts = (parseJson<string[]>(raw) ?? []).filter((f) => typeof f === 'string' && f.length > 8).slice(0, 34);
    if (facts.length) await db.from('bot_memory').insert(facts.map((f) => ({ bot_id: bot.user_id, fact: f.slice(0, 300), about_user: null, kind: 'core' })));
    out[bot.username] = facts.length;
  }
  return { backstory: out };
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
async function tick(fast = false) {
  const S = await settings();
  if (S.enabled === false) return { skipped: 'off' };
  const everyone = await loadBots(false, true);
  const bots = everyone.filter((b) => b.persona.kind !== 'companion');
  const byId = new Map(everyone.map((b) => [b.user_id, b]));
  const isCompanion = (id: string) => byId.get(id)?.persona.kind === 'companion';
  const online = fast ? [] : await keepOnline(bots);
  const instant = new Set(((S.instant_users as string[]) ?? []).map(String));
  const { data: inbox, error } = await db.rpc('_bots_inbox');
  if (error) throw new Error(error.message);
  const mark: Row[] = [];
  const queue: Row[] = [];
  const seen = new Set<string>();

  for (const f of inbox.follows) {
    const bot = byId.get(f.bot);
    mark.push({ kind: 'follow', ref: `${f.user}:${f.bot}`, bot: f.bot });
    if (bot && !isCompanion(f.bot)) queue.push({ bot_id: f.bot, kind: 'follow', target_user: f.user, send_at: later(delay(bot, 90, 25 * 60)), _key: `follow|${f.user}:${f.bot}` });
  }
  for (const f of inbox.friends) {
    const bot = byId.get(f.bot);
    mark.push({ kind: 'friend', ref: `${f.user}:${f.bot}`, bot: f.bot });
    if (bot && !isCompanion(f.bot)) queue.push({ bot_id: f.bot, kind: 'follow', target_user: f.user, meta: { friend: true }, send_at: later(delay(bot, 60, 15 * 60)), _key: `friend|${f.user}:${f.bot}` });
  }
  if (S.dm_replies !== false) {
    for (const d of inbox.dms) {
      const bot = byId.get(d.bot);
      mark.push({ kind: 'dm', ref: d.msg, bot: d.bot });
      if (bot) queue.push({ bot_id: d.bot, kind: 'dm', conversation_id: d.conv, target_user: d.user, meta: { gen: 'dm' }, send_at: later(isCompanion(d.bot) ? rnd(2, 8) : instant.has(d.user) ? rnd(3, 10) : replyDelaySec(bot)), _key: `dm|${d.msg}` });
    }
  }
  for (const m of inbox.mentions) {
    const bot = byId.get(m.bot);
    mark.push({ kind: 'mention', ref: `${m.msg}:${m.bot}`, bot: m.bot });
    const key = m.bot + m.conv;
    if (!bot || isCompanion(m.bot) || seen.has(key)) continue;
    seen.add(key);
    queue.push({
      bot_id: m.bot, kind: m.kind === 'pool' ? 'pool' : 'chat', conversation_id: m.conv, reply_to_id: m.msg, target_user: m.user,
      meta: { gen: 'reply', msg: m.msg }, send_at: later(instant.has(m.user) ? rnd(3, 10) : rnd(10, 70)), _key: `mention|${m.msg}:${m.bot}`,
    });
  }
  // A real member spoke while bots were mid-conversation: drop the rest of that scripted conversation right away.
  {
    const { data: open } = await db.from('bot_outbox').select('id, meta, created_at').eq('kind', 'pool').is('sent_at', null).eq('cancelled', false).not('meta->>session', 'is', null);
    const sessions = new Map<string, string>();
    for (const r of (open ?? []) as Row[]) {
      const sid = (r.meta as Row).session as string;
      if (!sessions.has(sid) || (r.created_at as string) < sessions.get(sid)!) sessions.set(sid, r.created_at as string);
    }
    for (const [sid, since] of sessions) {
      const { data: hm } = await db.from('messages').select('sender_id').eq('conversation_id', 'pool').gt('created_at', since).is('deleted_at', null).limit(60);
      if (((hm ?? []) as Row[]).some((h) => !byId.has(h.sender_id as string) && !['system', 'bot'].includes(h.sender_id as string))) {
        await db.from('bot_outbox').update({ cancelled: true }).eq('meta->>session', sid).is('sent_at', null);
      }
    }
  }
  // Untagged replies: a member writes in the Pool within 5 min of a bot's message (and isn't tagging anyone):
  // the last bot that spoke answers.
  {
    const { data: recent } = await db.from('messages').select('id, sender_id, body, created_at, reply_to_id').eq('conversation_id', 'pool').is('deleted_at', null)
      .gte('created_at', new Date(Date.now() - 60 * 60_000).toISOString()).order('created_at');
    const list = (recent ?? []) as Row[];
    const isBot = (id: string) => byId.has(id);
    const { data: fx } = await db.from('bot_handled').select('ref').eq('kind', 'focus').gte('created_at', new Date(Date.now() - 45 * 60_000).toISOString());
    const focusUsers = new Set(((fx ?? []) as Row[]).map((r) => String(r.ref).split(':')[0]));
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const sid = m.sender_id as string;
      if (isBot(sid) || sid === 'system' || sid === 'bot') continue;
      if (/@[a-z0-9_.]{3,}/i.test(String(m.body ?? ''))) continue; // tags are handled as mentions
      if (Date.now() - Date.parse(m.created_at as string) > 15 * 60_000) continue;
      const byMsg = new Map(list.map((x) => [x.id as string, x]));
      const repliedTo = m.reply_to_id ? byMsg.get(m.reply_to_id as string) : null;
      if (repliedTo && !isBot(repliedTo.sender_id as string)) continue; // talking to another member
      // Who is this member talking with? A bot that answered them in the last hour (their back-and-forth), or else
      // a bot that spoke in the 5 minutes before this message.
      let lastBot: Row | null = null;
      for (let j = i - 1; j >= 0; j--) {
        const x = list[j];
        if (!isBot(x.sender_id as string)) continue;
        const toThem = x.reply_to_id && byMsg.get(x.reply_to_id as string)?.sender_id === sid;
        const justBefore = Date.parse(m.created_at as string) - Date.parse(x.created_at as string) <= (focusUsers.has(sid) ? 30 : 5) * 60_000;
        if (toThem || justBefore) { lastBot = x; break; }
      }
      if (!lastBot) continue;
      // If they chatted with another member after the bot's message, this isn't for the bot.
      if (list.slice(list.indexOf(lastBot) + 1, i).some((x) => x.sender_id !== sid && !isBot(x.sender_id as string) && byMsg.get(x.reply_to_id as string)?.sender_id === sid)) continue;
      // Only the member's newest message, and not if a bot already answered after it.
      if (list.slice(i + 1).some((x) => isBot(x.sender_id as string) || x.sender_id === sid)) continue;
      const b = byId.get(lastBot.sender_id as string)!;
      const { count: busy } = await db.from('bot_outbox').select('id', { count: 'exact', head: true }).eq('kind', 'pool').is('sent_at', null).eq('cancelled', false);
      if ((busy ?? 0) > 0) continue; // one bot at a time
      mark.push({ kind: 'mention', ref: `${m.id}:${b.user_id}`, bot: b.user_id });
      if (seen.has(b.user_id + 'pool')) continue;
      seen.add(b.user_id + 'pool');
      queue.push({ bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', target_user: sid, meta: { gen: 'reply', msg: m.id }, send_at: later(instant.has(sid) ? rnd(3, 10) : rnd(10, 60)), _key: `mention|${m.id}:${b.user_id}` });
    }
  }
  for (const c of inbox.comments) {
    const bot = byId.get(c.bot);
    mark.push({ kind: 'comment', ref: c.comment, bot: c.bot });
    if (bot) queue.push({ bot_id: c.bot, kind: 'comment', post_id: c.post, target_user: c.user, meta: { gen: 'comment_reply', parent: c.comment }, send_at: later(delay(bot, 120, 30 * 60)), _key: `comment|${c.comment}` });
  }

  // Posts: a daily total (setting posts_per_day_total, default 30) spread evenly over 8 AM - midnight IST.
  // Each tick checks whether we're behind the even pace; if so one awake bot posts, the one furthest below its
  // share (bot weight = posts_per_day, 0 = never posts). At least 20 min between posts across all bots.
  const now = Date.now();
  if (!fast) {
    // A posting plan (setting post_plan: [{from, to, count}]) overrides the daily pace while one of its windows is open.
    const plan = (Array.isArray(S.post_plan) ? S.post_plan : []) as { from: string; to: string; count: number }[];
    const win = plan.find((w) => Date.parse(w.from) <= now && now < Date.parse(w.to));
    let total = Math.max(0, Math.min(200, Number(S.posts_per_day_total ?? 30)));
    const { hour: h } = istNow();
    const startH = 8, endH = 24;
    let since = new Date(Date.parse(istNow().date + 'T00:00:00+05:30')).toISOString();
    let frac = (h - startH) / (endH - startH);
    if (win) { total = Math.max(0, Math.min(200, Number(win.count))); since = new Date(Date.parse(win.from)).toISOString(); frac = (now - Date.parse(win.from)) / (Date.parse(win.to) - Date.parse(win.from)); }
    if (total && (win || (h >= startH && h < endH))) {
      const { data: today } = await db.from('bot_outbox').select('bot_id, send_at, sent_at, error').eq('kind', 'post').eq('cancelled', false).gte('send_at', since);
      const rows = ((today ?? []) as Row[]).filter((r) => !r.error); // failed drafts don't count: try again
      const due = Math.floor(total * frac) + 1;
      const lastAt = Math.max(0, ...((today ?? []) as Row[]).filter((r) => !r.error).map((r) => Date.parse(r.send_at as string)));
      const pending = rows.some((r) => !r.sent_at && Date.now() - Date.parse(r.send_at as string) < 15 * 60_000);
      const gapMin = Math.min(20, Math.max(8, (win ? (Date.parse(win.to) - Date.parse(win.from)) / 60_000 / total : 40) * 0.6));
      if (rows.length < due && rows.length < total && !pending && now - lastAt > gapMin * 60_000) {
        const count = new Map<string, number>();
        for (const r of rows) count.set(r.bot_id as string, (count.get(r.bot_id as string) ?? 0) + 1);
        const weightSum = bots.reduce((x, b) => x + (b.posts_per_day || 0), 0) || 1;
        const cands = bots.filter((b) => b.posts_per_day > 0 && (win ? true : awake(b)))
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
    if (fast || Math.random() > 0.12) continue;
    const cands = bots.filter((b) => awake(b) && b.user_id !== t.author);
    if (!cands.length) continue;
    const b = pick(cands);
    queue.push({ bot_id: b.user_id, kind: 'comment', post_id: t.id, target_user: t.author, meta: { gen: 'comment' }, send_at: later(rnd(180, 40 * 60)) });
  }

  let fresh = new Set<string>();
  if (mark.length) {
    const { data: m } = await db.rpc('_bots_mark', { p_items: mark });
    fresh = new Set(((m ?? []) as unknown[]).map((x) => (typeof x === 'string' ? x : String(Object.values(x as Row)[0]))));
  }
  // Only queue what this run newly claimed (a concurrent run may have taken the rest).
  const toQueue = queue.filter((q) => !q._key || fresh.has(q._key as string)).map(({ _key, ...q }) => ({ meta: {}, body: '', conversation_id: null, post_id: null, target_user: null, reply_to_id: null, ...q }));
  if (toQueue.length) {
    const { error: qe } = await db.from('bot_outbox').insert(toQueue);
    if (qe) throw new Error('queue: ' + qe.message);
  }

  // Pool chatter when the Pool has been quiet (9 AM - 1 AM IST), max 8 sessions a day.
  let chatted = 0;
  const { hour } = istNow();
  const quietMin = Number(S.pool_quiet_minutes ?? 40);
  const quietFor = inbox.pool_last ? (now - Date.parse(inbox.pool_last)) / 60000 : 1e9;
  // Silent spells: about one hour in five the bots leave the Pool alone, so it doesn't feel scripted.
  const silentHour = hashN(istNow().date + Math.floor(hour)) % 5 === 0;
  // DM openers: now and then a bot messages someone first, with a reason (they just followed it, or they talked in the
  // Pool). One opener per bot-member pair ever, a few per day app-wide, never to someone it already has a DM with.
  if (!fast && S.dm_openers !== false && !silentHour && hour >= 10 && hour < 23 && Math.random() < 0.12) {
    const perDay = Math.max(0, Math.min(30, Number(S.dm_openers_per_day ?? 4)));
    const dayStart = new Date(Date.now() - ((Date.now() + 5.5 * 3600_000) % 86_400_000)).toISOString();
    const { data: todays } = await db.from('bot_outbox').select('send_at').eq('kind', 'dm').eq('meta->>gen', 'opener').gte('send_at', dayStart).order('send_at', { ascending: false });
    const lastAt = todays?.[0] ? Date.parse(todays[0].send_at as string) : 0;
    if ((todays?.length ?? 0) < perDay && Date.now() - lastAt > 75 * 60_000) {
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const botIds = bots.map((b) => b.user_id);
      const cands: { bot: string; user: string; reason: string }[] = [];
      const { data: fol } = await db.from('follows').select('follower_id, following_id').in('following_id', botIds).gte('created_at', since);
      for (const f of (fol ?? []) as Row[]) cands.push({ bot: f.following_id as string, user: f.follower_id as string, reason: 'they followed you recently' });
      const { data: talked } = await db.from('bot_outbox').select('bot_id, target_user, body').eq('kind', 'pool').not('target_user', 'is', null).not('sent_at', 'is', null).gte('sent_at', since);
      for (const t of (talked ?? []) as Row[]) cands.push({ bot: t.bot_id as string, user: t.target_user as string, reason: `you chatted with them in The Pool earlier (you said: "${String(t.body ?? '').slice(0, 120)}")` });
      for (const c of cands.sort(() => Math.random() - 0.5)) {
        const b = byId.get(c.bot);
        if (!b || byId.has(c.user) || ['system', 'bot'].includes(c.user) || !awake(b) || (b.busy_until && Date.parse(b.busy_until) > Date.now())) continue;
        const { data: prof } = await db.from('profiles').select('banned').eq('id', c.user).maybeSingle();
        if (!prof || prof.banned) continue;
        const { data: mine } = await db.from('conversation_members').select('conversation_id, conversations!inner(kind)').eq('user_id', c.bot).eq('conversations.kind', 'dm');
        const convs = ((mine ?? []) as Row[]).map((m) => m.conversation_id as string);
        if (convs.length) {
          const { count: shared } = await db.from('conversation_members').select('conversation_id', { count: 'exact', head: true }).eq('user_id', c.user).in('conversation_id', convs);
          if ((shared ?? 0) > 0) continue;
        }
        const { data: fresh } = await db.from('bot_handled').upsert({ kind: 'opener', ref: `${c.bot}:${c.user}`, bot_id: c.bot }, { onConflict: 'kind,ref', ignoreDuplicates: true }).select('ref');
        if (!fresh?.length) continue;
        await db.from('bot_outbox').insert({ bot_id: c.bot, kind: 'dm', body: '', target_user: c.user, conversation_id: null, meta: { gen: 'opener', reason: c.reason }, send_at: later(rnd(30, 600)) });
        break;
      }
    }
  }
  // Someone is online and the Pool is quiet (only them, or a couple of people): make them the centre of attention and
  // let the bots carry the conversation around them. Once per member per 6 hours, a capped number a day.
  if (!fast && S.pool_focus !== false && (hour >= 8 || hour < 2) && inbox.pool_pending === 0) {
    const people = await onlineHumans(bots);
    if (people.length && people.length <= 3) {
      const { data: rec } = await db.from('messages').select('sender_id').eq('conversation_id', 'pool').is('deleted_at', null).gte('created_at', new Date(now - 15 * 60_000).toISOString());
      const humanMsgs = ((rec ?? []) as Row[]).filter((m) => !byId.has(m.sender_id as string) && !['system', 'bot'].includes(m.sender_id as string)).length;
      const dayStart = new Date(now - ((now + 5.5 * 3600_000) % 86_400_000)).toISOString();
      const { count: today } = await db.from('bot_handled').select('ref', { count: 'exact', head: true }).eq('kind', 'focus').gte('created_at', dayStart);
      if (humanMsgs < 3 && (today ?? 0) < Number(S.pool_focus_per_day ?? 15)) {
        for (const p of people.sort(() => Math.random() - 0.5)) {
          const { data: lately } = await db.from('bot_handled').select('ref').eq('kind', 'focus').like('ref', `${p.id}:%`).gte('created_at', new Date(now - 6 * 3600_000).toISOString()).limit(1);
          if (lately?.length) continue;
          const ref = `${p.id}:${now}`;
          await db.from('bot_handled').insert({ kind: 'focus', ref, bot_id: bots[0].user_id });
          chatted = await chatter(bots, inbox, S, p).catch(() => 0);
          if (!chatted) await db.from('bot_handled').delete().eq('kind', 'focus').eq('ref', ref);
          break;
        }
      }
    }
  }
  if (!fast && !chatted && S.pool_chatter !== false && !silentHour && inbox.pool_pending === 0 && inbox.chatter_today < 14 && (hour >= 9 || hour < 1) && quietFor > quietMin && Math.random() < 0.3) {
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
      await db.from('bot_outbox').insert({ bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', meta: { gen: 'join' }, send_at: later(rnd(20, 90)) });
      chatted++;
    }
  }

  const sent = await sendDue(byId);
  return { queued: toQueue.length, chatter: chatted, sent, online: online.length };
}

function hashN(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Keep 3-4 bots showing as online at all times (presence = seen in the last 3 min). The set rotates every ~45 min,
 *  awake bots first; at night the night owls (latest active hours) cover. */
async function keepOnline(bots: BotX[]) {
  if (!bots.length) return [];
  const { date, hour } = istNow();
  const slot = Math.floor((hour * 60) / 45);
  const shuffled = [...bots].sort((a, b) => hashN(date + slot + a.user_id) - hashN(date + slot + b.user_id));
  const order = [...shuffled.filter((b) => awake(b)), ...shuffled.filter((b) => !awake(b)).sort((a, b) => (b.persona.active?.[1] ?? 24) - (a.persona.active?.[1] ?? 24))];
  const on = order.slice(0, 3 + (hashN(date + slot) % 2));
  const at = new Date().toISOString();
  await db.from('presence').upsert(on.map((b) => ({ user_id: b.user_id, last_seen_at: at })), { onConflict: 'user_id' });
  await db.from('profiles').update({ last_seen_at: at }).in('id', on.map((b) => b.user_id));
  return on.map((b) => b.user_id);
}

/** Pool watcher: started by a member's Pool message. Polls for ~95 s so tags and replies get answered within ~2 min. */
async function watch() {
  const end = Date.now() + 95_000;
  let queued = 0, sent = 0, rounds = 0;
  while (Date.now() < end && timeLeft() > 25_000) {
    const r = await tick(true);
    if ('queued' in r) {
      queued += r.queued as number;
      sent += r.sent as number;
    } else break;
    rounds++;
    await sleep(4000);
  }
  return { watch: rounds, queued, sent };
}

function agoText(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
/** The live Pool as text (oldest first, with times), and minutes since the last message. */
async function poolContext(limit = 14) {
  const { data } = await db.from('messages').select('sender_id, type, body, code, media, created_at').eq('conversation_id', 'pool').is('deleted_at', null)
    .not('type', 'in', '(welcome,system)').order('created_at', { ascending: false }).limit(limit);
  const msgs = ((data ?? []) as Row[]).reverse();
  const nm = await names(msgs.map((m) => m.sender_id as string));
  const text = msgs.map((m) => `[${agoText(m.created_at as string)}] ${nm.get(m.sender_id as string)?.name ?? 'someone'}: ${msgText(m).slice(0, 300)}`).join('\n');
  const quietMin = msgs.length ? (Date.now() - Date.parse(msgs[msgs.length - 1].created_at as string)) / 60000 : 1e9;
  return { text: text || '(no messages yet)', quietMin };
}
/** Quality gate: would a real person reading this chat find the new message(s) natural and on-context? */
async function makesSense(context: string, candidate: string, who: string) {
  try {
    const out = await llm([{ role: 'user', content: `You review messages before they're posted in a student group chat.\nChat so far (oldest first):\n${context}\n\nNew message(s) from ${who}:\n${candidate}\n\nAnswer ok=true only if ALL hold: it clearly follows from the chat (responds to what was said, or, if the chat had been quiet, opens naturally with a greeting / check-in before any topic), it is understandable English (an occasional Indian slang word is fine, whole sentences in another language are not unless the people talking used that language), it is not random, not a non-sequitur, not repetitive, not weird, and it sounds like a real Indian college student texting friends, NOT like an AI: reject metaphors, idioms/sayings, witty punchlines, poetic or polished phrasing (e.g. "just a ghost in the shell of a sleep-deprived student", "different strokes for different folks", "attendance is the final boss"). Output only JSON: {"ok": true|false, "why": "<short>"}` }], { max: 200, temp: 0, prefer: 'gpt-oss-120b' });
    const j = parseJson<{ ok: boolean }>(out);
    return j ? j.ok === true : true;
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------- chatter
const SEEDS = [
  'what everyone is eating tonight / mess food', 'placement and internship stress', 'a bug that ate their whole evening', 'weekend plans',
  'exams / internals coming up', 'which laptop or keyboard to buy', 'an AI tool one of them actually used this week', 'cricket',
  'the weather / rain', 'an upcoming college fest', 'late night coding sessions', 'favourite VS Code theme or font', 'DSA vs development, what to focus on',
  'a show or movie they are watching', 'chai vs coffee', 'hackathon ideas', 'first salary / stipend plans',
  'group project teammate who does nothing', 'something funny that happened in class', 'a side project they are stuck on', 'resume / portfolio struggles',
  'sleep schedule being destroyed', 'hostel / PG life', 'commute to college', 'a teacher who gives surprise tests', 'learning a new language or framework',
];
let dryRun: string[] | null = null;
/** Awake and not in a busy spell. */
const free = (b: Bot) => awake(b) && !((b as BotX).busy_until && Date.parse((b as BotX).busy_until!) > Date.now());
/** Recent bot lines in the Pool, so a new session never repeats an opener, a joke or a topic. */
async function recentBotLines(bots: Bot[], n = 40) {
  const { data } = await db.from('messages').select('body').eq('conversation_id', 'pool').in('sender_id', bots.map((b) => b.user_id)).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(n);
  return ((data ?? []) as Row[]).map((m) => String(m.body ?? '').slice(0, 90)).filter(Boolean);
}
const CHAT_RULES = `Rules: real WhatsApp rhythm, short, mostly lowercase, no full stops, banter and reactions ("lol", "nooo", "wait what", "😭"). Casual English; at most an occasional single Hindi word. Slang sparingly: "bro" at most ONCE in the whole conversation, same for "fr" and "ngl". Every message must clearly respond to the one before it, a stranger can follow it. Never invent facts, news, numbers, stats, releases or "studies"; only personal opinions, plans and small stories. Never say the Pool/chat is quiet or dead. Not cringe, not ad-like, no hashtags.`;

/** A group chat moment in the Pool. With `focus`, the only real person around is made the centre of it: greeted by name
 *  and asked about themselves, so they have an easy reason to reply. */
async function chatter(bots: Bot[], inbox: Row, S: Record<string, unknown>, focus?: Row | null) {
  const up = bots.filter(free).sort(() => Math.random() - 0.5);
  if (up.length < 2) return 0;
  let cast = up.slice(0, focus ? 2 : Math.random() < 0.5 ? 2 : 3);
  let familiar = false;
  const said = await recentBotLines(bots);
  const topic = pick(SEEDS);
  const reCands = (inbox.reengage as Row[]) ?? [];
  const target = !focus && S.reengage !== false && Number(inbox.reengaged_today) < Number(S.reengage_per_day ?? 3) && reCands.length && Math.random() < 0.5 ? reCands[0] : null;
  const sn = await snippets(cast[0], 6);
  const ctx = await poolContext(12);
  let body: string;
  if (focus) {
    // Does any awake bot actually know this member (they've talked before)? Only then can it speak to them directly.
    const { data: known } = await db.from('bot_memory').select('bot_id, fact').eq('about_user', focus.id).in('bot_id', up.map((b) => b.user_id)).order('id', { ascending: false }).limit(40);
    const kb = ((known ?? []) as Row[]).filter((k) => /\b(exam|interview|intern|placement|project|build|college|semester|job|trip|home|city|learn|hackathon|course|plan|family|birthday|sick|moving|offer)/i.test(String(k.fact)) && !/\b(bot|know (you|vihaan|me)|don'?t know|dead|quotes?)\b/i.test(String(k.fact)));
    const friend = kb.length ? up.find((b) => b.user_id === kb[0].bot_id) : null;
    familiar = !!friend && kb.filter((k) => k.bot_id === friend.user_id).length >= 2 && Math.random() < 0.5;
    if (familiar && friend) cast = [friend, ...up.filter((b) => b.user_id !== friend.user_id).slice(0, 1)];
    const facts = familiar ? kb.filter((k) => k.bot_id === friend!.user_id).slice(0, 6).map((k) => String(k.fact)) : [];
    body = familiar
      ? `${cast[0].persona.first} has chatted with ${focus.name} (@${focus.username}) before and remembers: ${facts.join(' | ')}
Write 2 to 4 messages. ${cast[0].persona.first} and ${cast[1].persona.first} are chatting about something normal from their own day. Along the way ${cast[0].persona.first} casually tags @${focus.username} once about ONE real thing from those memories (a follow-up like a friend would: "did that interview happen?"), mid-conversation, not as a welcome. Never mention them being online, never "welcome", never anything not in the memories. The tag must be a simple, clear question about THEIR life, understandable to anyone reading.`
      : `Write 2 to 4 messages: ${cast[0].persona.first} and ${cast[1].persona.first} start a lively, relatable conversation in the group about: ${topic}. The first message is something a person would actually drop in a group: a small thing that just happened to them, a rant, or an opinion, NOT a survey question. The other reacts with their own take/story. End with an open question to the whole group (no tags) that anyone could jump into with their own experience. Nobody is tagged, nobody is welcomed, nobody is addressed by name except each other.`;
  } else {
    const entry = ctx.quietMin > 20
      ? 'The Pool had a gap. The FIRST message enters like a person would: a short casual line to the group that starts something (a question, a small rant, something that just happened to them), then the others respond.'
      : 'People were just talking: the first message reacts to or continues the latest messages above, then it can drift naturally.';
    body = `${entry}
Topic to drift into: ${topic}.
${target ? `Somewhere in the middle, one of them tags @${target.username} (${target.name}, into ${target.role || 'coding'}${(target.stack as string[])?.length ? ', ' + (target.stack as string[]).slice(0, 3).join('/') : ''}) in a natural friendly way, asking their opinion on the topic. Write the tag exactly as @${target.username}. Only one tag.\n` : ''}Flow: one slides in, another joins, they talk like friends, then it winds down. 4 to 7 messages. End with an open question or opinion anyone in the group could jump into.`;
  }
  const prompt = `Write a short, realistic group chat moment in "The Pool", the main group chat of Shipyard (an app for Indian CS students and devs).
What was said in the Pool recently (oldest first, with times):
${ctx.text}

People talking:
${cast.map((b) => `- ${b.persona.first}: ${who(b)}${(b.persona as unknown as Row).college ? ' College: ' + (b.persona as unknown as Row).college + '.' : ''}`).join('\n')}
They are NOT close friends: they only know each other from this app's group chat (different colleges, different cities). Friendly app-mates: no shared mess, campus, gate, teacher or places, no "remember when", no inside jokes, don't greet each other like besties. Each talks about their OWN college/life.
${body}
${CHAT_RULES}
${said.length ? `Already said by bots recently. Do NOT repeat or paraphrase any of these openers, jokes or topics:\n${said.slice(0, 30).map((s) => '- ' + s).join('\n')}\n` : ''}Style reference (rhythm only, never reuse names or content):
${sn.join('\n---\n')}
Output only JSON: [{"who": "<first name>", "text": "<message>"}]`;
  const lines = parseJson<{ who: string; text: string }[]>(await llm([{ role: 'user', content: prompt }], { max: 1500, prefer: 'gpt-oss-120b' }));
  if (!Array.isArray(lines) || lines.length < 2) { dryRun?.push('(no json)'); return 0; }
  dryRun?.push(...lines.map((l) => `draft ${l.who}: ${l.text}`));
  if (!(await makesSense(ctx.text + (focus && familiar ? `\n(${cast[0].persona.first} knows ${focus.name} @${focus.username} from earlier chats)` : ''), lines.map((l) => `${l.who}: ${l.text}`).join('\n'), 'the group'))) { dryRun?.push('(makesSense rejected)'); return 0; }
  const session = crypto.randomUUID();
  let t = focus ? rnd(8, 30) : rnd(5, 40);
  const rows: Row[] = [];
  for (const l of lines.slice(0, focus ? 4 : 8)) {
    const b = cast.find((c) => c.persona.first.toLowerCase() === String(l.who).toLowerCase().trim()) ?? null;
    const text = b ? humanise(String(l.text ?? ''), b).join(' ') : '';
    if (!b || !text) continue;
    const tagTo = focus && text.includes('@' + focus.username) ? focus : target && text.includes('@' + target.username) ? target : null;
    rows.push({
      bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', body: text.slice(0, 600), send_at: later(t),
      meta: { session, ...(focus ? { focus: focus.id } : {}), ...(tagTo && !focus ? { reengage: tagTo.id } : {}) }, target_user: tagTo ? tagTo.id : null,
    });
    t += rnd(10, 60) + text.length * 1.1;
  }
  if (rows.length < 2) return 0;
  if (focus && familiar && !rows.some((r) => r.target_user === focus.id)) { dryRun?.push('(no tag survived)'); return 0; } // the whole point is pulling them in
  if (dryRun) { dryRun.push(...rows.map((r) => `${bots.find((b) => b.user_id === r.bot_id)?.persona.first}: ${r.body}`)); return rows.length; }
  await db.from('bot_outbox').insert(rows);
  return rows.length;
}

const FOCUS_RULE = 'This member is one of very few people in the Pool right now, so keep the conversation going with them like a normal person meeting someone in a group chat. If you have not talked before, treat them as someone new: react to what they actually said, share your own take or a small story of yours, be easy-going. Do not quiz them, do not ask about their profile, stack, college or projects unless THEY brought it up, do not stack questions; at most one natural question, and only sometimes. Never mention them coming online. Talk to them, not to the other bots.';
/** Real members online right now (heartbeat in the last 3 min), not bots, not banned, not AI accounts. */
async function onlineHumans(bots: Bot[]) {
  const { data } = await db.from('presence').select('user_id, last_seen_at').gte('last_seen_at', new Date(Date.now() - 3 * 60_000).toISOString());
  const botIds = new Set(bots.map((b) => b.user_id));
  const ids = ((data ?? []) as Row[]).map((p) => p.user_id as string).filter((id) => !botIds.has(id) && !['system', 'bot'].includes(id));
  if (!ids.length) return [];
  const { data: profs } = await db.from('profiles').select('id, username, name, role, stack, college, bio, banned, is_ai').in('id', ids);
  return ((profs ?? []) as Row[]).filter((p) => !p.banned && !p.is_ai && p.username);
}
/** Is a focus session (bots carrying the chat around this member) active? */
async function focusActive(user: string) {
  const { data } = await db.from('bot_handled').select('ref').eq('kind', 'focus').like('ref', `${user}:%`).gte('created_at', new Date(Date.now() - 45 * 60_000).toISOString()).limit(1);
  return !!data?.length;
}

/** Admin / testing: start a Pool conversation now (queued with human gaps, sent by the next ticks). */
async function forceChatter(o: { username?: string; dry?: boolean } = {}) {
  const bots = await loadBots();
  const { data: inbox } = await db.rpc('_bots_inbox');
  let focus: Row | null = null;
  if (o.username) focus = (await db.from('profiles').select('id, username, name, role, stack, college, bio').eq('username', o.username).maybeSingle()).data;
  dryRun = o.dry ? [] : null;
  const n = await chatter(bots, inbox, await settings(), focus);
  const out = { chatter: n, lines: dryRun };
  dryRun = null;
  return out;
}

// ---------------------------------------------------------------- send
let byIdGlobal = new Map<string, Bot>();
/** Feed posts get their own run (cron every 2 min): one post with the whole time budget, so drafting + judging never
 *  gets cut off. A post that was cut off anyway is marked failed so the scheduler retries instead of counting it. */
async function postRun() {
  budget = 130_000;
  postMode = true;
  await db.from('bot_outbox').update({ error: 'timed out' }).eq('kind', 'post').is('ref', null).is('error', null).not('sent_at', 'is', null).lt('sent_at', new Date(Date.now() - 4 * 60_000).toISOString());
  const bots = await loadBots();
  const sent = await sendDue(new Map(bots.map((b) => [b.user_id, b])));
  return { posted: sent };
}
async function sendDue(byId: Map<string, Bot>) {
  byIdGlobal = byId;
  let dq = db.from('bot_outbox').select('*').is('sent_at', null).eq('cancelled', false).lte('send_at', new Date().toISOString()).order('send_at');
  dq = postMode ? dq.eq('kind', 'post').limit(1) : dq.neq('kind', 'post').limit(12);
  const { data: due } = await dq;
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
      if (meta.gen === 'opener') {
        const user = o.target_user as string;
        const { data: who } = await db.from('profiles').select('name, username, role, city, bio').eq('id', user).maybeSingle();
        if (!who) return { body: '' };
        const mem = await memoryOf(bot, user);
        const raw = await llm([{ role: 'system', content: await chatSys(bot, `You're about to DM ${who.name} (@${who.username}${who.role ? ', ' + who.role : ''}${who.city ? ', ' + who.city : ''}) first. You've never DMed before. Why: ${meta.reason}.`, mem) },
          { role: 'user', content: `Write your first DM to ${who.name}: short and natural, the way a student would slide into someone's DMs on a student app for that reason (e.g. "hey thanks for the follow! you're into ${who.role || 'coding'} too?"). Friendly, not flirty, not salesy, no questions about personal life. One message.` }], { max: 1500, prefer: 'nemotron-3-ultra' });
        const lines = humanise(raw, bot).slice(0, 1);
        if (!lines.length) return { body: '' };
        const { data: cid, error: ce } = await db.rpc('_bots_open_dm', { p_bot: bot.user_id, p_user: user });
        if (ce || !cid) throw new Error(ce?.message ?? 'no dm');
        const ref = await say(bot, cid as string, lines, null);
        await remember(bot, lines.join(' '), 'DM opener: ' + meta.reason, user, cid as string);
        return { ref, body: lines.join('\n') };
      }
      await db.from('conversation_members').update({ accepted: true }).eq('conversation_id', o.conversation_id).eq('user_id', bot.user_id);
      const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', o.conversation_id);
      const { data: st } = await db.from('bot_settings').select('value').eq('key', 'instant_users').maybeSingle();
      const tester = ((st?.value as string[]) ?? []).includes(o.target_user as string);
      const offline = !tester && goingOffline(bot);
      const busy = !tester && !offline && (count ?? 0) >= 10 && Math.random() < 0.08;
      const extra = offline || busy
        ? `You have to go right after this message (${offline ? 'it\'s late, going to sleep' : pick(['mom is calling you', 'dinner time at home', 'class / lab is starting', 'going out with friends', 'phone is about to die', 'have to finish an assignment'])}). Reply to what they said, then wrap up naturally and casually like "gtg mom's calling" in your own words.`
        : '';
      // One reply per burst: if the bot already spoke after the member's latest message, this job is a duplicate.
      const { data: last } = await db.from('messages').select('sender_id').eq('conversation_id', o.conversation_id).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!last || last.sender_id === bot.user_id) return { body: '' };
      await db.from('bot_outbox').update({ cancelled: true }).eq('kind', 'dm').eq('conversation_id', o.conversation_id).eq('bot_id', bot.user_id).is('sent_at', null).neq('id', o.id);
      const lines = await replyInChat(bot, o.conversation_id as string, 'dm', undefined, extra);
      if (!lines.length) return { body: '' };
      const ref = await say(bot, o.conversation_id as string, lines, null);
      if (offline || busy) await db.from('bot_accounts').update({ busy_until: new Date(Date.now() + (offline ? minutesToWakeAfter(bot) : rnd(25, 120)) * 60_000).toISOString() }).eq('user_id', bot.user_id);
      await remember(bot, lines.join(' '), 'DM', o.target_user as string, o.conversation_id as string);
      return { ref, body: lines.join('\n') };
    }
    case 'pool':
    case 'chat': {
      // Scripted bot-to-bot lines stop the moment a real member speaks after the conversation was queued.
      if (meta.session && !meta.gen) {
        const { data: hm } = await db.from('messages').select('sender_id').eq('conversation_id', 'pool').gt('created_at', o.created_at as string).is('deleted_at', null).limit(60);
        if (((hm ?? []) as Row[]).some((h) => !byIdGlobal.has(h.sender_id as string) && !['system', 'bot'].includes(h.sender_id as string))) {
          await db.from('bot_outbox').update({ cancelled: true }).eq('meta->>session', meta.session as string).is('sent_at', null);
          return { body: '' };
        }
      }
      let lines: string[];
      const focusUser = (meta.focus as string) ?? (o.target_user && meta.gen && (await focusActive(o.target_user as string)) ? (o.target_user as string) : null);
      const fx = focusUser && meta.gen ? FOCUS_RULE : '';
      if (meta.gen === 'reply') lines = await replyInChat(bot, o.conversation_id as string, 'group', meta.msg as string, fx);
      else if (meta.gen === 'join') lines = await replyInChat(bot, o.conversation_id as string, 'join', undefined, fx);
      else if (meta.write) lines = await opener(bot);
      else lines = [o.body as string];
      if (!lines.length) return { body: '' };
      const ref = await say(bot, o.conversation_id as string, lines, (o.reply_to_id as string) ?? null);
      if (meta.gen) await remember(bot, lines.join(' '), 'group chat', (o.target_user as string) ?? null, o.conversation_id as string);
      // Carrying the chat for someone who's alone in the Pool: now and then a second bot chimes in on what they said.
      if (focusUser && meta.gen === 'reply' && Math.random() < 0.4) {
        const other = [...byIdGlobal.values()].filter((b) => b.user_id !== bot.user_id && free(b));
        if (other.length) await db.from('bot_outbox').insert({ bot_id: pick(other).user_id, kind: 'pool', conversation_id: 'pool', target_user: focusUser, meta: { gen: 'join', focus: focusUser }, send_at: later(rnd(40, 110)) });
      }
      return { ref, body: lines.join('\n') };
    }
    case 'post': {
      const p: PostOut = meta.write === false && o.body ? { type: 'text', body: o.body as string, link: null } : await writePost(bot);
      const { data, error } = await db.from('posts').insert({ author_id: bot.user_id, type: p.type, title: p.title ?? null, media: p.media ?? null, body: p.body, link: p.link, code: p.code ?? null, lang: p.lang ?? null, thread_id: p.thread_id ?? null, link_meta: p.link_meta ?? null }).select('id').single();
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

/** Shows "<name> is typing" in the open chat (same Realtime broadcast the app uses), for ms milliseconds. */
async function typeFor(bot: Bot, conv: string, ms: number) {
  const url = Deno.env.get('SUPABASE_URL') + '/realtime/v1/api/broadcast';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const end = Date.now() + ms;
  while (true) {
    fetch(url, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ topic: `typing:${conv}`, event: 'typing', payload: { uid: bot.user_id }, private: false }] }),
    }).catch(() => {});
    const left = end - Date.now();
    if (left <= 0) break;
    await sleep(Math.min(2400, left));
  }
}

/** Send lines as separate texts with typing-like gaps. Returns the first message id. */
async function say(bot: Bot, conv: string, lines: string[], replyTo: string | null) {
  let first: string | null = null;
  lines = lines.map((l) => l.trim()).filter((l) => l.length > 0);
  for (let i = 0; i < lines.length; i++) {
    await typeFor(bot, conv, Math.min(6500, 1400 + lines[i].length * 65));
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
    const mine = msgs.filter((m) => m.sender_id === bot.user_id).length;
    // Things they asked you to do / stop doing ("drop the bro", "don't use 😂") stay in force for the whole chat.
    const asks = msgs.filter((m) => m.sender_id !== bot.user_id && /\b(don'?t|do not|stop|drop|never|no more|quit)\b/i.test(String(m.body ?? ''))).map((m) => `"${String(m.body).slice(0, 120)}"`).slice(-6);
    const lastTxt = String(msgs[msgs.length - 1]?.body ?? '').trim();
    extra = [extra,
      asks.length ? `They asked you earlier: ${asks.join(', ')}. Keep obeying these for the rest of this chat (if they said drop a word or an emoji, never use it again).` : '',
      lastTxt.split(/\s+/).length <= 2 ? 'Their last message is very short: read it in the context of the whole chat (e.g. "And" means they want you to continue or are waiting for something). Respond naturally to that, never just echo their word back.' : '',
      'Stay consistent with everything you said earlier in this chat; don\'t change your story.'].filter(Boolean).join(' ');
    const where = mine < 3
      ? `${o?.name ?? 'Someone'} (@${o?.username ?? ''}${o?.role ? ', into ' + o.role : ''}) just messaged you in DMs. You have NEVER talked to them before: they're a stranger from the app. Treat it like a first chat with a new person: greet back simply, maybe ask their name, where they're from or what they study. Be friendly but not overly familiar: no "did you eat", no pet names, no pretending you know them, no personal questions yet.`
      : `You're in a private DM with ${o?.name ?? 'someone'} (@${o?.username ?? ''}${o?.role ? ', into ' + o.role : ''}). You've chatted a few times, so you can be a bit more relaxed, but only reference things that are actually in the chat above.`;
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
    const mem = await memoryOf(bot, other, conv_.slice(-3).map((m) => m.content).join(' '));
    const dmText = conv_.slice(-12).map((m) => `${m.role === 'assistant' ? bot.persona.first : o?.name ?? 'them'}: ${m.content}`).join('\n');
    for (let attempt = 0; attempt < 2; attempt++) {
      const lines = humanise(await llm([{ role: 'system', content: await chatSys(bot, where, mem, extra) }, ...conv_], { max: 1500, prefer: 'nemotron-3-ultra' }), bot).slice(0, 2);
      if (lines.length && (await makesSense(dmText, lines.join('\n'), bot.persona.first))) return lines;
    }
    return [];
  }
  const target = msgs.find((m) => m.id === replyTo) ?? msgs[msgs.length - 1];
  const tw = who_.get(target.sender_id as string);
  const { data: c } = await db.from('conversations').select('kind, title').eq('id', conv).single();
  const where = c?.kind === 'pool' ? 'You\'re in The Pool, the big group chat everyone on Shipyard is in.' : `You're in the group chat "${c?.title ?? ''}".`;
  const byMsgId = new Map(msgs.map((m) => [m.id as string, m]));
  const nameOf = (id: string) => (id === bot.user_id ? bot.persona.first + ' (you)' : who_.get(id)?.name ?? 'someone');
  const transcript = msgs.filter((m) => !['welcome', 'system'].includes(m.type as string))
    .map((m) => {
      const rt = m.reply_to_id ? byMsgId.get(m.reply_to_id as string) : null;
      const to = rt ? ` (replying to ${nameOf(rt.sender_id as string)}: "${msgText(rt).slice(0, 40)}")` : '';
      return `${m.id === target?.id ? '>>> ' : ''}[${agoText(m.created_at as string)}] ${nameOf(m.sender_id as string)}${to}: ${msgText(m).slice(0, 400)}`;
    }).join('\n');
  const user = mode === 'join'
    ? `Recent messages (oldest first):\n${transcript}\n\nJump into this conversation naturally like a friend in the group would. Respond to the LATEST messages (especially anything a real person just asked or said: answer them directly), react, add your take, or share a short story / experience of your own that fits. Stay on what's actually being discussed. One or two short texts. Don't greet everyone.`
    : `Group chat (oldest first). Lines marked "(replying to ...)" show who was talking to whom:\n${transcript}\n\nThe message marked >>> is from ${tw?.name ?? 'someone'} and is for you: "${msgText(target).slice(0, 500)}"\nReply to THAT message only. Other lines may be side conversations between other people: don't react to them, don't assume they're about you, don't bring up their secrets or jokes. If they just greeted or tagged you ("supp", "hi", "where are you all"), greet back simply and say what you're up to. If they asked you something, answer it directly. Write your reply.`;
  const mine = msgs.filter((m) => m.sender_id === bot.user_id).slice(-6).map((m) => msgText(m).slice(0, 100));
  if (mine.length) extra = [extra, `Your own last messages here: ${mine.map((x) => `"${x}"`).join(', ')}. Don't repeat their words, nicknames or emojis.`].filter(Boolean).join(' ');
  const mem = await memoryOf(bot, target.sender_id as string, msgs.slice(-4).map((m) => msgText(m)).join(' '));
  for (let attempt = 0; attempt < 2; attempt++) {
    const lines = humanise(await llm([{ role: 'system', content: await chatSys(bot, where, mem, extra) }, { role: 'user', content: user }], { max: 1500, prefer: 'nemotron-3-ultra' }), bot).slice(0, 2);
    if (lines.length && (await makesSense(transcript, lines.join('\n'), bot.persona.first))) return lines;
  }
  return []; // nothing sensible: say nothing rather than nonsense
}

async function opener(bot: Bot) {
  const sn = await snippets(bot);
  const ctx = await poolContext(12);
  const user = `Recent Pool messages (oldest first, with times):\n${ctx.text}\n\n${ctx.quietMin > 20
    ? `It's been quiet for ${Math.round(ctx.quietMin)} min. Enter like a person: a casual greeting / check-in to the group first (e.g. "heyy anyone around?"), maybe followed by what you're up to or a light question about ${pick(SEEDS)}.`
    : 'People are talking right now: respond to the latest messages naturally.'} One or two short texts.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const lines = humanise(await llm([{ role: 'system', content: system(bot, sn, 'You\'re in The Pool, the big group chat everyone on Shipyard is in.') }, { role: 'user', content: user }], { max: 400, prefer: 'gpt-oss' }), bot).slice(0, 2);
    if (lines.length && (await makesSense(ctx.text, lines.join('\n'), bot.persona.first))) return lines;
  }
  return [];
}

const CHILL = [
  'something funny or annoying that happened in college today', 'your current coding struggle', 'what you\'re learning this week and how it\'s going',
  'a small win (bug fixed, contest, project progress)', 'a hot take about tech or college life', 'late night thoughts while coding',
  'asking people for recommendations (resources, tools, laptops, music to code to)', 'placement / internship season feelings', 'food and coding',
];
type PostOut = { type: string; title?: string | null; media?: Row[] | null; meme?: { template: string; lines: string[] } | null; body: string; link: string | null; code?: string | null; lang?: string | null; thread_id?: string | null; link_meta?: Row | null };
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
async function freshIdea(bot: Bot, lanes: string[], sources: string[] | null, words: string[], withMedia = false) {
  const since = new Date(Date.now() - 4 * 86400_000).toISOString();
  let q = db.from('bot_ideas').select('id, title, summary, url, source, media_url, credit').is('used_at', null).gte('created_at', since).in('lane', lanes).order('created_at', { ascending: false }).limit(40);
  if (sources) q = q.in('source', sources);
  if (withMedia) q = q.not('media_url', 'is', null);
  const { data } = await q;
  const all = (data ?? []) as Row[];
  if (!all.length) return null;
  const hit = all.filter((i) => words.some((w) => String(i.title).toLowerCase().includes(w)));
  const i = pick(hit.length ? hit : all);
  await db.from('bot_ideas').update({ used_at: new Date().toISOString(), used_by: bot.user_id }).eq('id', i.id);
  return i;
}
const kw = (topic: string) => topic.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);

/** Every post passes a quality gate: a separate judge scores the draft (hook, value, correctness, sounds human,
 *  not a repeat). 8+ posts; 6-7 gets rewritten from the judge's notes and re-scored; lower is redrafted. Up to 4
 *  drafts; if none passes, nothing is posted this time. */
async function writePost(bot: Bot): Promise<PostOut> {
  const { data: recent } = await db.from('posts').select('body').order('created_at', { ascending: false }).limit(25);
  const seen = ((recent ?? []) as Row[]).map((r) => String(r.body ?? '').slice(0, 140)).join('\n- ');
  let best: { out: PostOut; score: number; notes: string } | null = null;
  const roll = Math.random();
  const kind: 'video' | 'share' = roll < 0.4 ? 'video' : 'share'; // every post carries media: 4 in 10 videos, the rest memes / image cards
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0 && timeLeft() < 50_000) break; // out of time: keep the best draft so far
    let out: PostOut;
    try { out = await draftPost(bot, attempt < 2 ? kind : kind === 'video' ? 'share' : 'video'); } catch { continue; } // a broken draft (bad model output, no idea left): try the next one
    let j = await judgePost(bot, out, seen);
    if (j.score >= 6 && j.score < 8 && j.notes) {
      try {
        const fixed = (await llm([{ role: 'user', content: `Rewrite this Shipyard feed post by ${bot.persona.first} (a ${bot.persona.year} ${bot.persona.degree} student) using the editor's notes. Keep the same topic, facts, casual student voice and format (keep any code block exactly valid). Make the FIRST line a scroll-stopping hook. No hashtags, no "thread 🧵", no AI-sounding phrases.\nEditor's notes: ${j.notes}\nPost:\n<<<\n${out.title ? 'TITLE: ' + out.title + '\n' : ''}${out.meme ? `[ORIGINAL MEME IMAGE, template "${out.meme.template}", text on it: ${out.meme.lines.map((l) => `"${l}"`).join(' / ')}]\nCaption: ` : ''}${out.body}\n>>>\nOutput only the new post text (without the code block).` }], { max: 900, temp: 0.6, prefer: 'gpt-oss-120b' })).replace(/^<<<\n?|\n?>>>$/g, '').trim();
        if (fixed.length > 20) {
          const cand = { ...out, body: fixed.split(/\n+/).map((l) => l.trim().replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/, '').replace(/\s*—\s*/g, ', ')).filter(Boolean).slice(0, 10).join('\n') };
          const j2 = await judgePost(bot, cand, seen);
          if (j2.score > j.score) { out = cand; j = j2; }
        }
      } catch { /* keep the draft */ }
    }
    if (!best || j.score > best.score) best = { out, score: j.score, notes: j.notes };
    if (j.score >= 8) return { ...out, body: out.body.replace(/(^|\s)@[a-z0-9_.]+/gi, '$1').replace(/\btag (you|a friend|someone)\b\s*/gi, '').replace(/[ \t]{2,}/g, ' ').trim() }; // never tag people who don't exist
  }
  if (best && best.score >= 7) return { ...best.out, body: best.out.body.replace(/(^|\s)@[a-z0-9_.]+/gi, '$1').trim() };
  throw new Error(`post below quality bar (best ${best?.score ?? 0}/10: ${best?.notes ?? ''}), skipped`);
}

/** The judge, asked again once if its answer was broken (a 0 with no notes), so a hiccup never sinks a good post. */
async function judgePost(bot: Bot, out: PostOut, seen: string): Promise<{ score: number; notes: string }> {
  const j = await judgeOnce(bot, out, seen);
  return j.score === 0 && !j.notes ? await judgeOnce(bot, out, seen) : j;
}
async function judgeOnce(bot: Bot, out: PostOut, seen: string): Promise<{ score: number; notes: string }> {
  try {
    const raw = await llm([{ role: 'user', content: `You are the toughest editor of Shipyard, an app for Indian CS students. Score this feed post 1-10 for whether it deserves to be in the feed.\nAuthor: ${bot.persona.first}, ${bot.persona.year} ${bot.persona.degree} student.\nPost:\n<<<\n${out.body}${out.code ? '\n```' + (out.lang ?? '') + '\n' + out.code + '\n```' : ''}${out.link ? `\n[shared card: "${out.link_meta?.title ?? ''}"${out.link_meta?.credit ? ' via ' + out.link_meta.credit : ''}${out.link_meta?.image ? ', with its image' : ''}${out.link_meta?.about ? '; what the source says: ' + out.link_meta.about : '; no description available'}]` : ''}${out.meme ? `\n[ORIGINAL MEME IMAGE, template "${out.meme.template}", text on it: ${out.meme.lines.filter(Boolean).map((l) => `"${l}"`).join(' / ')}. The text above is only its caption.]` : ''}\n>>>\nRecent posts already in the feed (penalise repeats of the same idea):\n- ${seen}\n\nFor an ORIGINAL MEME: judge whether the joke is instantly clear, actually funny, fits the template's format and is relatable to Indian students; the caption should add punch, not repeat the meme. For a shared card (meme, project, article, YouTube video): the card itself is the content, so judge whether the shared item sounds worth a click for CS students and whether the caption is a good short reaction (a one-line funny caption on a meme is perfect; don't demand teaching).\nYou have read thousands of the most-upvoted posts on Reddit (r/developersIndia, r/Btechtards, r/csMajors, r/ProgrammerHumor), X and Threads; judge like their best: HOOK (title/first line makes you need the next line), RETENTION (every line interesting, zero filler), PAYOFF (twist, lesson or punchline that lands), REPLY-BAIT (people will want to comment), SIMPLE (a first-year understands it; technical words explained), VISUAL (short paragraphs, easy to read). A post that is boring anywhere from beginning to end = 6 or lower.
For text posts the bar is the best of r/developersIndia / r/Btechtards: a clear specific title, a detailed body with concrete personal details, and it makes complete sense to ANY student in one read. Too technical / jargon-heavy, vague, generic advice, or confusing = score 4 or lower.
Judge: (1) HOOK: would the first line make a student stop scrolling? (2) VALUE: is it genuinely interesting, useful, funny or relatable, not generic filler? (3) CORRECT: every technical claim and code is right, nothing invented. (4) HUMAN: sounds like a real student, not an AI or LinkedIn cringe (no "unlock", "game-changer", "dive into", "let's", emoji spam, hashtags). (5) FRESH: not a repeat of recent posts. (6) For shares: the caption must not claim anything about the item beyond its title and description; guessing or inventing details = score 4 or lower; a caption with several alternative options = score 2. Any wrong fact or broken code = score 3 or lower.\nOutput JSON only: {"score": <1-10>, "notes": "<what to fix, one or two sentences>"}` }], { max: 400, temp: 0.1, prefer: 'gpt-oss-120b' });
    const j = parseJson<{ score: number; notes: string }>(raw);
    return { score: Math.max(0, Math.min(10, Number(j?.score ?? 0))), notes: String(j?.notes ?? '') };
  } catch {
    return { score: 0, notes: '' };
  }
}

async function draftPost(bot: Bot, want: 'video' | 'share' | 'text' | 'any' = 'any'): Promise<PostOut> {
  const sn = await snippets(bot, 4);
  const sys = system(bot, sn, 'You\'re writing a post for the Shipyard feed (like a chill Twitter / LinkedIn for students, not cringe). Text only, no images.', await memoryOf(bot));
  const content = (bot.persona as unknown as { content?: Content }).content;
  const ask = async (user: string, prefer?: string, max = 700) => (await llm([{ role: 'system', content: sys }, { role: 'user', content: user }], { max, prefer })).trim();

  if (want === 'video') { const v = await videoPost(bot, ask); if (v) return v; }
  // Visual shares: a meme, project or article from elsewhere with its preview image, credited, plus the bot's take.
  const shareOdds = content?.kind === 'meme' ? 0.75 : content?.kind === 'news' ? 0.6 : 0.4;
  if (want === 'share' || (want === 'any' && Math.random() < shareOdds)) {
    if (Math.random() < 0.65) { const m = await memePost(bot).catch(() => null); if (m) return m; }
    const memeFirst = content?.kind === 'meme' || Math.random() < 0.35;
    const roll = Math.random();
    const order: [string[], string[] | null][] = memeFirst || roll < 0.45 ? [[['meme'], null], [['tech'], ['github']], [['tech'], ['hn', 'devto', 'lemmy']]] : roll < 0.7 ? [[['tech'], ['github']], [['meme'], null], [['tech'], ['hn', 'devto', 'lemmy']]] : [[['tech'], ['hn', 'devto', 'lemmy']], [['meme'], null], [['tech'], ['github']]];
    let i: Row | null = null;
    for (const [lanes, srcs] of order) { i = await freshIdea(bot, lanes, srcs, [], true); if (i) break; }
    if (i && /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff]/.test(String(i.title) + String(i.summary ?? ''))) { /* non-English item: skip, readers can't follow it */ }
    else if (i) {
      const meme = !/^(hn|devto|github)$/.test(String(i.source)) && /humor|meme/i.test(String(i.credit ?? '') + ' ' + String(i.source));
      const user = meme
        ? `You're sharing a programming meme you found (credited to ${i.credit}). Its title: "${i.title}". You can't see the image, so don't describe it. Write exactly ONE caption (one or two short lines, never several options): a relatable reaction as a CS student, tag-your-friend energy, or a one-line joke riffing on the title. Funny, short, lowercase vibe. No hashtags. React ONLY to the title's idea: never mention any feature, detail, place or scenario that isn't literally in the title (no "campus wifi", no made-up specifics).`
        : `You're sharing this on the feed (credited to ${i.credit}): "${i.title}"${i.summary ? `\nAbout: ${String(i.summary).slice(0, 500)}` : ''}\nWrite 2-5 short lines like telling friends about something you found: a hook first line, then what it is in the simplest words (explain any technical term like you would to a first-year), why anyone should care, and one honest thought (would you actually use it? does it look legit?). Use ONLY what's written above: if there's no description, react to the title itself and don't guess. You just found it: never claim you already used it or that it saved you time. No marketing words (level up, game-changer, flex, productivity, unlock, boost), at most one emoji, no hashtags, don't paste the link.`;
      const body = humanise(await ask(user, 'gpt-oss', 600), bot).filter((l) => !/^(or|option \d|alt)[:\s]*$/i.test(l.trim())).slice(0, meme ? 2 : 4).join('\n');
      if (body) {
        const site = String(i.url).replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
        return { type: 'link', body, link: i.url as string, link_meta: { title: String(i.title).slice(0, 200), image: i.media_url, site, credit: i.credit ?? site, about: String(i.summary ?? '').slice(0, 400) }, thread_id: meme ? null : harborFor(bot, String(i.title)) };
      }
    }
  }

  if (want !== 'text' && want !== 'any') throw new Error('no media for this draft'); // media posts never fall back to text
  return await storyPost(bot);
}

// Original memes: the bot writes its own joke on a well-known template (how meme culture works: same format, new
// joke). The image is rendered by memegen.link and stored in our bucket as a normal photo post.
const MEME_TEMPLATES: [string, number, string][] = [
  ['drake', 2, 'Drake: line 1 = thing he rejects, line 2 = thing he prefers'],
  ['db', 3, 'Distracted Boyfriend: 1 = the new tempting thing, 2 = the guy (you), 3 = what you should be committed to'],
  ['fine', 2, 'This is Fine (dog in burning room): 1 = the disaster, 2 = "this is fine" style denial'],
  ['cmm', 1, 'Change My Mind: one bold opinion'],
  ['gru', 4, "Gru's Plan: 3 steps of a plan, step 4 = the unexpected bad outcome (step 3 and 4 same text in original)"],
  ['pigeon', 3, 'Is This a Pigeon: 1 = person, 2 = thing, 3 = wrong label "is this X?"'],
  ['spongebob', 2, 'Mocking SpongeBob: 1 = setup, 2 = the quote repeated in mOcKiNg case'],
  ['buzz', 2, 'X, X Everywhere: 1 = "X", 2 = "X everywhere"'],
  ['harold', 2, 'Hide the Pain Harold: smiling through pain; 1 = situation, 2 = fake-ok reaction'],
  ['stonks', 2, 'Stonks: 1 = setup, 2 = a dumb "win" written as "stonks"-style'],
  ['success', 2, 'Success Kid: a small, petty victory'],
  ['rollsafe', 2, "Roll Safe: 'can't fail if...' fake-genius logic"],
  ['gb', 4, 'Galaxy Brain: 4 ideas, each "smarter" (actually dumber) than the last'],
  ['pooh', 2, 'Tuxedo Pooh: 1 = normal way to say it, 2 = fancy way'],
  ['astronaut', 4, 'Always Has Been: 1 = realization "wait, it is all X?", 2 = "always has been"'],
  ['exit', 3, 'Left Exit 12: 1 = the sensible road, 2 = the tempting exit, 3 = the car (you)'],
  ['woman-cat', 2, 'Woman Yelling at Cat: 1 = angry accusation, 2 = the cat\'s unbothered reply'],
  ['fry', 2, 'Futurama Fry: "not sure if X / or Y"'],
  ['handshake', 3, 'Epic Handshake: 1 and 2 = two groups, 3 = the thing they both agree on'],
  ['same', 3, "They're The Same Picture: 1 and 2 = two things that look different, 3 = corporate 'they are the same'"],
  ['spiderman', 2, 'Spider-Man Pointing: two things accusing each other of being the same'],
  ['kermit', 2, "But That's None of My Business: 1 = passive-aggressive observation, 2 = \"but that's none of my business\""],
  ['mordor', 2, 'One Does Not Simply: 1 = "one does not simply", 2 = the hard thing'],
];
const memeEnc = (t: string) => (t.trim() || '_').replace(/_/g, '__').replace(/-/g, '--').replace(/ /g, '_').replace(/\?/g, '~q').replace(/&/g, '~a')
  .replace(/%/g, '~p').replace(/#/g, '~h').replace(/\//g, '~s').replace(/\\/g, '~b').replace(/</g, '~l').replace(/>/g, '~g').replace(/"/g, "''");
/** Width and height of a JPEG (from its SOF marker). */
function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
async function memePost(bot: Bot): Promise<PostOut | null> {
  const p = bot.persona as unknown as Row;
  const prompt = `You are ${bot.persona.first}, a ${p.year} ${p.degree} student in ${bot.city}. Make ONE original meme for Shipyard's feed (Indian CS/engineering students and devs) about something painfully relatable: ${pick(['placements and packages', 'exams / internals / vivas', '75% attendance', 'hostel / PG / mess life', 'debugging at 3am', 'group projects', 'interviews and OAs', 'parents and relatives', 'LinkedIn culture', 'internships / stipends', 'AI tools and ChatGPT in college', 'learning to code', 'git and deployments', 'semester results', 'college WiFi and labs', 'leetcode grind', 'tutorial hell', 'side projects that never ship'])}.
Pick the template whose FORMAT fits the joke (respect what each line means):
${MEME_TEMPLATES.map(([id, n, how]) => `- ${id} (${n} lines): ${how}`).join('\n')}
Rules: every line max 8 words, plain English (a Hinglish word is ok), instantly understandable, genuinely funny, specific to Indian student life. No real people's names, nothing offensive.
Also write a short caption for the post (max 12 words, your punch / reaction, no hashtags; can be empty).
Output JSON only: {"template": "<id>", "lines": ["...", "..."], "caption": "..."}`;
  const j = parseJson<{ template: string; lines: string[]; caption?: string }>(await llm([{ role: 'user', content: prompt }], { max: 600, prefer: 'gpt-oss-120b' }));
  const t = MEME_TEMPLATES.find(([id]) => id === j?.template);
  if (!t || !Array.isArray(j?.lines) || !j!.lines.some((l) => String(l).trim())) return null;
  const lines = j!.lines.slice(0, t[1]).map((l) => String(l).slice(0, 80));
  while (lines.length < t[1]) lines.push('');
  const res = await fetch(`https://api.memegen.link/images/${t[0]}/${lines.map(memeEnc).join('/')}.jpg?width=900`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const size = jpegSize(bytes) ?? { width: 900, height: 900 };
  const path = `${bot.user_id}/posts/${Date.now()}-meme.jpg`;
  const { error } = await db.storage.from('social-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) return null;
  const caption = String(j!.caption ?? '').trim();
  return { type: 'text', body: caption || lines.filter(Boolean)[0], link: null, media: [{ kind: 'image', path, ...size }], meme: { template: t[2].split(':')[0], lines }, thread_id: null };
}

const YT_CHANNELS: [string, string][] = [
  ['UCsBjURrPoezykLs9EqgamOA', 'Fireship'], ['UCUyeluBRhGPCW4rPe_UvBZQ', 'ThePrimeTime'], ['UCIftlCAyhF8R1WnsgPPjI6Q', 'Theo - t3.gg'],
  ['UC9x0AN7BWHpCDHSm9NiJFJQ', 'NetworkChuck'], ['UCJskGeByzRRSvmOyZOz61ig', 'take U forward'], ['UCBwmMxybNva6P_5VmxjzwqA', 'Apna College'],
  ['UCeVMnSShP_Iviwkknt83cww', 'CodeWithHarry'], ['UCBGOUQHNNtNGcGzVq5rIXjw', 'Kunal Kushwaha'], ['UCIj1hc-rCC6PG2zJqMGVOFw', 'Joma Tech'],
  ['UCNQ6FEtztATuaVhZKCY28Yw', 'Chai aur Code'], ['UCZgt6AzoyjslHTC9dz0UoTw', 'ByteByteGo'], ['UCFbNIlppjAuEX4znoulh0Cw', 'Web Dev Simplified'],
  ['UC4JX40jDee_tINbkjycV4Sg', 'Tech With Tim'], ['UCWI-ohtRu8eEeDj93hmUsUQ', 'Coding with Lewis'],
];
/** A YouTube video post: a hook that makes people tap play, what it's about in simple words, an honest take. */
async function videoPost(bot: Bot, ask: (u: string, prefer?: string, max?: number) => Promise<string>): Promise<PostOut | null> {
  const i = await freshIdea(bot, ['video'], ['youtube'], [], true);
  if (!i) return null;
  const channel = String(i.credit ?? '').replace(/^YouTube · /, '');
  const user = `You're sharing a YouTube video by ${channel} on the feed. Title: "${i.title}"${i.summary ? `\nWhat it covers (from its description): ${i.summary}` : ''}
Write 2-4 short lines: a first line that makes people NEED to tap play (curiosity, surprise or "this is so true"), then what the video is about in the simplest words (explain any technical term like to a first-year), and your honest one-line take or a question to people. Only use what's in the title and description; you're recommending it, don't claim details you can't know. No links, no hashtags, at most one emoji.`;
  const body = humanise(await ask(user, 'gpt-oss-120b', 600), bot).slice(0, 4).join('\n');
  if (!body) return null;
  return { type: 'link', body, link: i.url as string, link_meta: { title: String(i.title).slice(0, 200), image: i.media_url, site: 'youtube.com', credit: i.credit, about: String(i.summary ?? '').slice(0, 400), video: true }, thread_id: harborFor(bot, String(i.title)) };
}
// Feed posts written like the best of r/developersIndia, r/Btechtards and student X/Threads: a clear title and a
// detailed, plain-English body about real student life. Mostly stories, questions, rants and opinions; rarely technical.
const POST_FORMATS: { kind: string; w: number; how: string; seeds: string[] }[] = [
  { kind: 'story', w: 35, how: 'A personal experience told like a Reddit post: what happened, step by step, with concrete details (numbers like CGPA, stipend, rounds, days, marks; who said what; how you felt), then what you took from it, and end with a question to readers about their experience.',
    seeds: ['an interview that went badly (or surprisingly well)', 'first internship: expectations vs reality', 'a group project disaster', 'a professor / HOD moment', 'attendance shortage drama', 'hostel or PG life incident', 'a hackathon weekend', 'getting ghosted by a recruiter after final round', 'parents asking about placements', 'a senior who helped you', 'a failed exam / backlog and coming back', 'your first freelance gig or first payment', 'switching from one tech field to another', 'a friend got placed and you didn\'t', 'cold emailing / LinkedIn outreach results', 'a college fest you organised', 'the night before an exam', 'buying your first laptop on a student budget'] },
  { kind: 'ask', w: 25, how: 'Asking the community for advice, with full context first (year, branch, CGPA, college type, what you know, what you tried, your constraint like money or time), then 1-2 specific questions. Readers should be able to give a real answer.',
    seeds: ['DSA vs development for placements', 'whether to do MS / MTech / MBA / job', 'how to get an internship from a tier-3 college', 'which laptop under a budget', 'is it too late to start coding seriously at your stage', 'off-campus applying strategy', 'how to deal with low CGPA in resume shortlisting', 'should I take a service-company offer or wait', 'GATE prep while in college', 'how to make friends / network in college', 'balancing college, coding and health', 'which projects actually help in interviews', 'learning resources that are worth it', 'how to talk to parents about not doing a job right away'] },
  { kind: 'rant', w: 15, how: 'A relatable rant: what is annoying you, specific examples from your own life, a bit funny or frustrated, ending with "is it just me?" or asking others if they face the same.',
    seeds: ['fresher jobs asking for 2 years of experience', 'mandatory 75% attendance', 'labs and record writing', 'group projects where one person does everything', 'LinkedIn hustle posts', 'unpaid internships', 'college WiFi / exams / portal', 'relatives comparing packages', 'online assessments with weird questions', 'notice period / offer letter delays'] },
  { kind: 'take', w: 15, how: 'An opinion / hot take a student would actually argue about, explained with 2-3 reasons from your own experience, then ask people if they agree.',
    seeds: ['CGPA matters more / less than people say', 'college projects are useless / useful', 'tier-3 college students can still crack good companies', 'coding contests are overrated / underrated', 'everyone shouldn\'t do CS', 'AI tools in college assignments', 'doing a startup vs a job right after college', 'staying in your home city vs moving to Bangalore', 'certifications are a waste'] },
  { kind: 'learned', w: 10, how: 'A small "thing I finally understood" story in plain words: the situation where it clicked, what you were doing wrong before, and the simple takeaway. about everyday student things (git, resume, deployment, exams, interviews), NOT ML/maths theory. NO code, NO jargon a first-year wouldn\'t know (explain any term in plain words).',
    seeds: ['something about git that saved you', 'why your first project crashed on deployment', 'how you finally understood recursion or DP', 'what made your resume start getting shortlisted', 'what you wish you knew in first year', 'how you started reading documentation instead of tutorials'] },
];
async function storyPost(bot: Bot): Promise<PostOut> {
  const total = POST_FORMATS.reduce((a, f) => a + f.w, 0);
  let r = Math.random() * total;
  const fmt = POST_FORMATS.find((f) => (r -= f.w) < 0) ?? POST_FORMATS[0];
  const seed = pick(fmt.seeds);
  const p = bot.persona as unknown as Row;
  const mem = (await memoryOf(bot)).slice(0, 40);
  const prompt = `You are ${bot.persona.first}, a ${p.year} ${p.degree} student${p.college ? ' at ' + p.college : ''} in ${bot.city}. Personality: ${p.vibe}. Interests: ${(p.interests as string[]).join(', ')}.
Your life so far (stay consistent with it, never contradict it):
${mem.map((m) => '- ' + m).join('\n')}

Write a post for Shipyard's feed (Indian CS/engineering students; think of the best posts on r/developersIndia, r/Btechtards and student Twitter/Threads).
Type: ${fmt.kind}. ${fmt.how}
About: ${seed} (make it YOUR situation, with your own specific details). Your year is ${p.year}: the title and body must match it and your memories exactly.

How great posts are built (the most-upvoted Reddit / X / Threads posts): the title or first line opens a curiosity gap or hits a feeling instantly; every next line earns the one after it (no filler, no throat-clearing); there's a turn or payoff near the end (the twist, the lesson, the number, the punchline); it ends with something people want to reply to. Interesting from the first word to the last.
Rules:
- TITLE: 6-14 words, specific and human, like a Reddit title that makes people click ("Got rejected in the HR round after clearing 4 technical rounds. What did I do wrong?"). No emojis, no clickbait words, no hashtags.
- BODY: 4 to 10 short paragraphs of 1-2 sentences each, separated by line breaks (\n), under 1000 characters total. First person, simple everyday English a first-year student understands in one read; a few Hinglish words are fine. Concrete details and numbers. No technical jargon dumps, no code, no lists of tips, no "Here's the thing", "game-changer", "let's dive in", "unlock".
- Use generic names for companies ("a Bangalore startup", "a big service company", "a product company") instead of naming real companies in your story. Don't invent news, statistics or facts about the world.
- It must make complete sense to someone who knows nothing about you.
Output JSON only: {"title": "...", "body": "..."}`;
  const j = parseJson<{ title: string; body: string }>(await llm([{ role: 'user', content: prompt }], { max: 1400, prefer: 'gpt-oss-120b' }));
  const title = String(j?.title ?? '').replace(/^["']|["']$/g, '').trim();
  let paras = String(j?.body ?? '').split(/\n+/).map((l) => l.trim().replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/, '').replace(/\s*—\s*/g, ', ')).filter(Boolean);
  if (paras.length < 3 && paras.join(' ').length > 350) {
    const sents = paras.join(' ').match(/[^.!?]+[.!?]+["”']?\s*|[^.!?]+$/g) ?? [];
    paras = [];
    for (let k = 0; k < sents.length; k += 2) paras.push(sents.slice(k, k + 2).join('').trim());
  }
  const body = paras.slice(0, 12).join('\n').slice(0, 1400);
  if (!title || body.length < 120) throw new Error('empty post');
  await remember(bot, `${title}. ${body}`.slice(0, 900), 'feed post');
  return { type: fmt.kind === 'ask' ? 'question' : 'text', title: title.slice(0, 160), body, link: null, thread_id: harborFor(bot, seed + ' ' + title) };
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
async function test(b: { username: string; history: { from: 'them' | 'me'; text: string }[]; prefer?: string; post?: boolean; group?: { name: string; text: string }[] }) {
  const bot = (await loadBots(true)).find((x) => x.username === b.username);
  if (!bot) throw new Error('no such bot');
  if (b.post) return { post: await writePost(bot) };
  if (b.group) {
    const transcript = b.group.map((g) => `${g.name}: ${g.text}`).join('\n');
    const last = b.group[b.group.length - 1];
    const user = `Recent messages (oldest first):\n${transcript}\n\n${last.name} tagged or replied to you: "${last.text}"\nWrite your reply to them (you can use their name or not).`;
    const raw = await llm([{ role: 'system', content: await chatSys(bot, 'You\'re in The Pool, the big group chat everyone on Shipyard is in.', await memoryOf(bot, null, b.group!.map((g) => g.text).join(' '))) }, { role: 'user', content: user }], { max: 1500, prefer: b.prefer ?? 'nemotron-3-ultra' });
    return { raw, lines: humanise(raw, bot).slice(0, 2) };
  }
  const conv: Msg[] = b.history.map((h) => ({ role: h.from === 'me' ? 'assistant' : 'user', content: h.text }));
  const sn = await snippets(bot);
  const raw = await llm([{ role: 'system', content: await chatSys(bot, conv.filter((m) => m.role === 'assistant').length < 3 ? 'Someone from the app just messaged you in DMs. You have NEVER talked to them before: they\'re a stranger. Treat it like a first chat with a new person: greet back simply, maybe ask their name, where they\'re from or what they study. Friendly but not overly familiar: no "did you eat", no pet names, no pretending you know them.' : 'You\'re in a private DM with someone from the app; you\'ve chatted a few times.', await memoryOf(bot, null, conv.slice(-3).map((m) => m.content).join(' '))) }, ...conv], { max: 1500, prefer: b.prefer ?? 'nemotron-3-ultra' });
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
  const ogImage = async (u: string) => {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; shipyard-preview/1.0)' }, signal: AbortSignal.timeout(6000) });
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) return null;
      const html = (await r.text()).slice(0, 200_000);
      const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      return m && /^https:\/\//.test(m[1]) ? m[1].replace(/&amp;/g, '&') : null;
    } catch {
      return null;
    }
  };
  const hnHits = ((hn?.hits ?? []) as Row[]).filter((h) => h.url && Number(h.points) >= 80).slice(0, 20);
  const hnImgs = await Promise.all(hnHits.map((h) => ogImage(h.url as string)));
  hnHits.forEach((h, k) => ideas.push({ source: 'hn', url: h.url, title: h.title, summary: '', lane: 'tech', media_url: hnImgs[k], media_kind: hnImgs[k] ? 'image' : null, credit: 'Hacker News' }));
  const dev = await get('https://dev.to/api/articles?top=2&per_page=25');
  for (const a of dev ?? []) {
    const img = a.cover_image ?? a.social_image ?? null;
    ideas.push({ source: 'devto', url: a.url, title: a.title, summary: a.description ?? '', lane: 'tech', credit: `dev.to · ${a.user?.name ?? 'community'}`, media_url: img, media_kind: img ? 'image' : null });
  }
  // Memes and tech links from Lemmy (open API; Reddit blocks servers). Only safe-for-work posts with an image.
  for (const [comm, lane] of [['programmer_humor@programming.dev', 'meme'], ['linuxmemes@lemmy.world', 'meme'], ['programming@programming.dev', 'tech'], ['technology@lemmy.world', 'tech']] as const) {
    const lm = await get(`https://programming.dev/api/v3/post/list?community_name=${encodeURIComponent(comm)}&sort=${lane === 'meme' ? 'TopWeek' : 'TopDay'}&limit=40&type_=All`);
    for (const x of lm?.posts ?? []) {
      const pp = x.post ?? {};
      if (pp.nsfw || pp.removed || pp.deleted || x.community?.nsfw) continue;
      const url = String(pp.url ?? '');
      const img = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url) ? url : (pp.thumbnail_url ?? null);
      if (lane === 'meme' && !img) continue;
      ideas.push({ source: 'lemmy', url: pp.ap_id ?? url, title: String(pp.name ?? '').slice(0, 300), summary: String(pp.body ?? '').slice(0, 500), lane, media_url: img, media_kind: img ? 'image' : null, credit: `${x.community?.title ?? comm.split('@')[0]} on Lemmy` });
    }
  }
  const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const gh = await get(`https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=12`);
  for (const r of gh?.items ?? []) if (r.description) ideas.push({ source: 'github', url: r.html_url, title: `${r.full_name}: ${r.description}`.slice(0, 300), summary: `${r.stargazers_count} stars, ${r.language ?? ''}`, lane: 'tech', media_url: `https://opengraph.githubassets.com/1/${r.full_name}`, media_kind: 'image', credit: 'GitHub' });
  // YouTube: recent videos from popular dev / student channels (public RSS), shared as embeds that play in the app.
  for (const [ch, name] of YT_CHANNELS) {
    try {
      const xml = await (await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch}`, { signal: AbortSignal.timeout(8000) })).text();
      for (const e of xml.split('<entry>').slice(1, 7)) {
        const id = e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
        const title = (e.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
        const pub = Date.parse(e.match(/<published>([^<]+)<\/published>/)?.[1] ?? '');
        const views = Number(e.match(/views="(\d+)"/)?.[1] ?? 0);
        const desc = (e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? '').replace(/&amp;/g, '&').split('\n').filter((l) => l.trim() && !/https?:\/\/|sponsor|use code|newsletter|discord|patreon|merch|#/i.test(l)).join(' ').slice(0, 500);
        if (!id || !title || Date.now() - pub > 30 * 86400_000 || views < 3000) continue;
        ideas.push({ source: 'youtube', url: `https://www.youtube.com/watch?v=${id}`, title: title.slice(0, 300), summary: desc, lane: 'video', media_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, media_kind: 'video', credit: `YouTube · ${name}` });
      }
    } catch { /* channel feed down: skip */ }
  }
  const dp = await get('https://devpost.com/api/hackathons?status[]=upcoming&status[]=open&order_by=prize-amount');
  for (const h of dp?.hackathons ?? []) {
    const prize = String(h.prize_amount ?? '').replace(/<[^>]+>/g, '');
    ideas.push({ source: 'devpost', url: h.url, title: h.title, summary: `${h.open_state ?? ''} · ${h.submission_period_dates ?? ''} · prizes ${prize} · ${h.displayed_location?.location ?? 'online'} · themes: ${(h.themes ?? []).map((t: Row) => t.name).join(', ')}`, lane: 'jobs' });
  }
  for (const [sub, lane] of [['developersIndia', 'chill'], ['ProgrammerHumor', 'meme'], ['csMajors', 'chill']] as const) {
    const rd = await get(`https://www.reddit.com/r/${sub}/top.json?t=day&limit=20`);
    for (const c of rd?.data?.children ?? []) {
      const d = c.data;
      if (!d?.title || d.over_18 || d.spoiler) continue;
      const img = d.post_hint === 'image' ? d.url : (d.preview?.images?.[0]?.source?.url ?? '').replace(/&amp;/g, '&') || null;
      if (lane === 'meme' && !img) continue;
      ideas.push({ source: 'reddit', url: 'https://www.reddit.com' + d.permalink, title: d.title, summary: String(d.selftext ?? '').slice(0, 500), lane, media_url: img, media_kind: img ? 'image' : null, credit: `r/${d.subreddit}` });
    }
  }
  // New links are added; known ones get their preview image / credit filled in (used_at is left alone).
  const uniq = [...new Map(ideas.map((i) => [i.url as string, { source: null, title: null, summary: '', lane: 'tech', media_url: null, media_kind: null, credit: null, ...i }])).values()];
  if (uniq.length) await db.from('bot_ideas').upsert(uniq, { onConflict: 'url' });
  await db.from('bot_ideas').delete().lt('created_at', new Date(Date.now() - 21 * 86400_000).toISOString());
  return { found: ideas.length };
}
