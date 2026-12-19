// Edge Function "bots": drives the 14 community persona accounts. Called by pg_cron through public._bots_call():
//   ?action=tick     every 2 min: follow back, accept friend / message requests, reply to DMs, @mentions, replies and
//                    comments, Pool chatter when it's quiet (with the odd re-engagement tag), posts, comments, then sends
//                    whatever in bot_outbox is due. Replies are written at send time so they see the latest messages.
//   ?action=collect  twice an hour: fresh material for posts (HN, dev.to, GitHub, r/developersIndia) into bot_ideas.
//   ?action=test     dry runs, nothing sent or remembered: { username, history: [{from:'them'|'me', text, ago?}], rules?, facts? }
//                    -> a DM reply; { username, group: [{name, text}], mode?: 'join' } -> a Pool reply; { username, posts: n }
//                    -> n post attempts with plan, judge flags and score; { username, opener: true }; { username, comment: '<post>' }.
// Auth: header x-bots-secret must equal the BOTS_SECRET function secret (the same value is in vault as bots_secret).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { CHAT, CHECK, errs, JUDGE, llm, NOTES, parseJson, resetLlm, used, WRITE, type Msg } from './llm.ts';
import { awake, chatPrompt, today, goingOffline, humanise, istNow, minutesToWake, replyDelaySec, rightNow, voiceBlock, type Bot } from './persona.ts';
import { answersTease, botTease, breaksRule, chatNo, closer, DISCLOSE, firstWords, junk, langOf, low, notEnglish, overlap, rulesIn, sensitive, sincereAsk, slopCheck, stripBans, TEASE_BACK, tooSimilar, words } from './slop.ts';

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
    const out = action === 'post' ? await postRun() : action === 'collect' ? await collect() : action.startsWith('month') ? await newMonth(action === 'month_now') : action === 'pool' ? await watch() : action === 'chatter' ? await forceChatter(await req.json().catch(() => ({}))) : action === 'test' ? await test(await req.json()) : await tick();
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
/** A few real student exchanges that are about the same thing as the last message (style only). */
async function chatSamples(bot: Bot, about: string, n = 3) {
  if (!styleCache) styleCache = ((await db.from('bot_style').select('flavour, snippet').limit(2000)).data ?? []) as { flavour: string; snippet: string }[];
  const flavour = notEnglish(about) ? bot.persona.flavour : 'english';
  const q = words(about);
  return styleCache.filter((s) => { const ls = s.snippet.split('\n'); return s.flavour === flavour && ls.length >= 3 && ls.reduce((a, l) => a + l.length, 0) / ls.length < 45; })
    .map((s) => ({ s, n: [...words(s.snippet)].filter((w) => q.has(w)).length + Math.random() * 0.5 })).sort((a, b) => b.n - a.n).slice(0, 12)
    .sort(() => Math.random() - 0.5).slice(0, n).map((x) => x.s.snippet.split('\n').slice(0, 6).join('\n'));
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
type Mem = { facts: string[]; bans: string[]; dislikes: string[]; cool: boolean; known: number };
// What a question is about -> which part of the bot's life story answers it.
const FACETS: [RegExp, string[]][] = [
  [/\b(family|mom|mum|mother|dad|father|parents?|brother|sister|siblings?|grand\w+)\b/i, ['family']],
  [/\b(from|live|stay|hostel|pg|hometown|native|which (college|year|clg)|year|college|clg|stud(y|ying)|age|old are)\b/i, ['now']],
  [/\b(watch\w*|movies?|series|shows?|drama|anime|songs?|music|listen\w*|food|eat|ate|lunch|dinner|favou?rite|hobb\w+)\b/i, ['tastes']],
  [/\b(school|childhood|kid|12th|10th|jee|entrance)\b/i, ['school', 'childhood']],
  [/\b(laptop|phone|mac|windows|linux|device)\b/i, ['devices']],
  [/\b(single|gf|bf|girlfriend|boyfriend|dat(e|ing)|crush|cute|love|marry)\b/i, ['romance']],
  [/\b(why (cs|coding)|start\w* (coding|programming)|get into|got into)\b/i, ['coding']],
  [/\b(friends?|bestie|roommates?|college life|fest)\b/i, ['college']],
  [/\b(placements?|package|internships?|offers?|jobs?|interviews?|up ?to|going on|new|this week|plans?|exams?)\b/i, ['this_month', 'limits']],
];
/** What the bot should have in mind for this reply: what this person asked of it, what it knows about them, what it told
 *  them, and only the parts of its own life the chat is about (docs/bots-voice-playbook.md 15.7). */
async function recall(bot: Bot, user?: string | null, query = ''): Promise<Mem> {
  const { data } = await db.from('bot_memory').select('id, fact, about_user, kind, facet, ban, valid_until').eq('bot_id', bot.user_id).neq('kind', 'core_old')
    .or(user ? `about_user.is.null,about_user.eq.${user}` : 'about_user.is.null').order('id', { ascending: false }).limit(500);
  const rows = ((data ?? []) as Row[]).filter((r) => !r.valid_until || Date.parse(r.valid_until as string) > Date.now());
  const q = words(query);
  const score = (r: Row) => [...words(String(r.fact))].filter((w) => q.has(w)).length;
  const best = (list: Row[], n: number, min = 0) => list.map((r, i) => ({ r, s: score(r) - i * 0.001 })).filter((x) => x.s > min - 0.5).sort((a, b) => b.s - a.s).slice(0, n).map((x) => String(x.r.fact));
  const theirs = rows.filter((r) => user && r.about_user === user);
  const of = (k: string) => theirs.filter((r) => r.kind === k);
  const about = of('user');
  const cool = of('tone').some((r) => r.fact === 'cool');
  const bans = [...new Set([...of('rule').map((r) => String(r.ban ?? '')).filter(Boolean), ...about.flatMap((r) => rulesIn(String(r.fact)))])];
  const dislikes = of('dislike').slice(0, 5).map((r) => String(r.fact));
  const core = rows.filter((r) => r.kind === 'core'), said = rows.filter((r) => r.kind === 'said' && !r.about_user);
  const want = new Set(FACETS.filter(([r]) => r.test(query)).flatMap(([, f]) => f));
  const facts = [
    ...of('rule').slice(0, 5).map((r) => 'This person asked you to: ' + r.fact),
    ...(dislikes.length ? ["Don't bring up with them: " + dislikes.join('; ')] : []),
    ...(cool ? ["You're a bit cold with this person today because they crossed a line. Very short replies, no flirting."] : []),
    ...of('correction').slice(0, 3).map((r) => 'They corrected you: ' + r.fact),
    ...best(about, 6), ...of('loop').slice(0, 2).map((r) => 'Unfinished between you two (mention at most once, only if it fits): ' + r.fact),
    ...best(said, 4, 1),
    ...core.filter((r) => want.has(String(r.facet))).slice(0, 6).map((r) => String(r.fact)),
    ...best(core.filter((r) => r.facet !== 'timetable'), 3, 1),
  ];
  return { facts: [...new Set(facts)].slice(0, 18), bans, dislikes, cool, known: theirs.length };
}
/** After a bot speaks: note what it said about its life, what the other person told it, and above all how they asked to be
 *  talked to. Runs on the small models, best-effort. */
async function remember(bot: Bot, where: string, transcript: string, user: string, theirName: string) {
  try {
    const { data: have } = await db.from('bot_memory').select('fact, kind').eq('bot_id', bot.user_id).or(`about_user.eq.${user},and(about_user.is.null,kind.eq.said)`).order('id', { ascending: false }).limit(60);
    const known = ((have ?? []) as Row[]).map((r) => String(r.fact));
    const me = bot.persona.first;
    type Notes = { self_said?: string[]; user_facts?: string[]; user_rules?: { rule: string; ban?: string | null }[]; user_dislikes?: string[]; corrections?: string[]; open_loops?: string[]; tone?: string | null };
    const j = parseJson<Notes>(await llm([{ role: 'user', content: `You maintain the memory of ${me}, a student on Shipyard, about this conversation.
Conversation (${where}, oldest first):
${transcript}

What ${me} already remembers about ${theirName} (don't repeat these):
${known.slice(0, 25).map((k) => '- ' + k).join('\n') || '- nothing'}

Extract only things worth remembering a week from now. JSON only:
{"self_said": ["<new concrete fact ${me} stated about their own life, third person, ending with (told ${theirName})>"],
 "user_facts": ["<fact ${theirName} shared about themselves: name, city, college, year, job, projects, plans, likes; starts with ${theirName}>"],
 "user_rules": [{"rule": "<how ${theirName} wants to be talked to>", "ban": "<the exact single word or emoji never to use with them, or null>"}],
 "user_dislikes": ["<topic ${theirName} refused, deflected, or got annoyed about>"],
 "corrections": ["<something ${theirName} corrected ${me} on, stated as the correct fact>"],
 "open_loops": ["<something unfinished that would be natural to follow up on later>"],
 "tone": "cool" or null}
Rules:
- Only concrete facts. Not jokes, moods, sarcasm, hypotheticals, or what someone is doing this minute.
- user_rules only when ${theirName} told ${me} how to talk. tone is "cool" only if ${theirName} asked something sexual or creepy and ${me} refused.
- Never store sensitive details: health, religion, caste, sexual matters, phone numbers, addresses.
- Use [] or null when nothing fits. Most of the time everything is empty.` }], { models: NOTES, max: 900, temp: 0.1, json: true })) ?? {};
    const list = (a: unknown) => (Array.isArray(a) ? a : []).filter((f): f is string => typeof f === 'string' && f.length > 5 && !sensitive(f)).filter((f) => !tooSimilar(f, known, 0.7)).slice(0, 4);
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
    const row = (fact: string, kind: string, extra: Row = {}) => ({ bot_id: bot.user_id, fact: fact.slice(0, 300), about_user: user, kind, ban: null, valid_until: null, ...extra });
    const rows = [
      ...list(j.self_said).map((f) => row(f, 'said', { about_user: null })), ...list(j.user_facts).map((f) => row(f, 'user')),
      ...list(j.user_dislikes).map((f) => row(f, 'dislike')), ...list(j.corrections).map((f) => row(f, 'correction')),
      ...list(j.open_loops).slice(0, 1).map((f) => row(f, 'loop', { valid_until: day(14) })),
      ...(Array.isArray(j.user_rules) ? j.user_rules : []).filter((r) => typeof r?.rule === 'string' && r.rule.length > 4 && !tooSimilar(r.rule, known, 0.7)).slice(0, 3)
        .map((r) => row(r.rule, 'rule', { ban: typeof r.ban === 'string' && /^\S{2,14}$/u.test(r.ban) && r.ban !== 'null' ? r.ban.toLowerCase() : null })),
      ...(j.tone === 'cool' ? [row('cool', 'tone', { valid_until: day(1) })] : []),
    ];
    if (rows.length) await db.from('bot_memory').insert(rows);
  } catch { /* memory is best-effort */ }
}
/** "drop the bro word", "english pls": kept the moment it's said, not when the notes are next written. */
async function keepRules(bot: Bot, user: string, rules: string[], have: string[]) {
  const fresh = rules.filter((r) => !have.includes(r));
  if (fresh.length) await db.from('bot_memory').insert(fresh.map((b) => ({ bot_id: bot.user_id, about_user: user, kind: 'rule', ban: b, fact: b === 'lang:en' ? 'talk only in English' : b === 'emoji:all' ? 'not use emoji' : `never say "${b}"` })));
}
/** Once a month a bot's life moves on: exams end, an interview happens, a project ships. Drafts only (kind 'core_draft');
 *  an admin approves them on the Bots page. `again` drafts even if this month already has facts. */
async function newMonth(again: boolean) {
  const ist = new Date(Date.now() + 5.5 * 3600_000), y = ist.getUTCFullYear(), m = ist.getUTCMonth();
  const monthStart = new Date(Date.UTC(y, m, 1) - 5.5 * 3600_000).toISOString(), until = new Date(Date.UTC(y, m + 1, 10) - 5.5 * 3600_000).toISOString();
  const { data, error } = await db.from('bot_memory').select('bot_id, fact, kind, facet, created_at').in('kind', ['core', 'core_draft']).order('id').limit(1000);
  if (error) throw new Error(error.message);
  const all = (data ?? []) as Row[];
  const todo = (await loadBots()).filter((b) => !all.some((r) => r.bot_id === b.user_id && (r.kind === 'core_draft' || (!again && r.facet === 'this_month' && (r.created_at as string) >= monthStart))));
  let drafted = 0;
  const one = async (b: BotX) => {
    const mine = all.filter((r) => r.bot_id === b.user_id && r.kind === 'core'), old = mine.filter((r) => r.facet === 'this_month').slice(-6).map((r) => String(r.fact));
    const life = mine.filter((r) => ['college', 'coding', 'now', 'family'].includes(String(r.facet))).slice(0, 14).map((r) => String(r.fact));
    const j = parseJson<{ facts?: string[] }>(await llm([{ role: 'user', content: `${today()}
${b.persona.first} is a fictional ${b.persona.year ?? ''} ${b.persona.degree ?? ''} student in India.
Their life:
${life.map((f) => '- ' + f).join('\n')}
What was going on last month:
${old.map((f) => '- ' + f).join('\n') || '- nothing noted'}

Write what is going on with them this month: 3 or 4 short facts, third person, one sentence each. Move last month's threads forward in a believable, ordinary way (exams end, a result comes, a project is handed in or is still late). Small things, nothing dramatic. No illness, death, romance, politics or religion disputes. Never name a real company, product result, person or exact salary. Don't contradict their life.
JSON only: {"facts": ["..."]}` }], { models: WRITE, max: 700, temp: 0.7, json: true }));
    const facts = (Array.isArray(j?.facts) ? j!.facts : []).filter((f): f is string => typeof f === 'string' && f.length > 15 && f.length < 260 && !sensitive(f) && !junk(f)).slice(0, 4);
    if (facts.length < 2) return;
    const { error: bad } = await db.from('bot_memory').insert(facts.map((fact) => ({ bot_id: b.user_id, fact, kind: 'core_draft', facet: 'this_month', valid_until: until })));
    if (!bad) drafted++;
  };
  for (let i = 0; i < todo.length && timeLeft() > 45_000; i += 2) await Promise.all(todo.slice(i, i + 2).map((b) => one(b).catch(() => {})));
  return { drafted, left: todo.length - drafted };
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
      // Two or more members talking to each other: leave them to it.
      if (new Set(list.slice(0, i + 1).filter((x) => !isBot(x.sender_id as string) && Date.parse(x.created_at as string) > Date.now() - 10 * 60_000).map((x) => x.sender_id)).size >= 2) continue;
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

  // Posts: a daily total (setting posts_per_day_total, default 12) spread evenly over 8 AM - midnight IST.
  // Each tick checks whether we're behind the even pace; if so one awake bot posts, the one furthest below its
  // share (bot weight = posts_per_day, 0 = never posts). At least 20 min between posts across all bots.
  const now = Date.now();
  if (!fast) {
    // A posting plan (setting post_plan: [{from, to, count}]) overrides the daily pace while one of its windows is open.
    const plan = (Array.isArray(S.post_plan) ? S.post_plan : []) as { from: string; to: string; count: number }[];
    const win = plan.find((w) => Date.parse(w.from) <= now && now < Date.parse(w.to));
    let total = Math.max(0, Math.min(200, Number(S.posts_per_day_total ?? 12)));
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
      const gapMin = Math.min(45, Math.max(8, ((win ? (Date.parse(win.to) - Date.parse(win.from)) / 60_000 : 960) / total) * 0.6));
      if (rows.length < due && rows.length < total && !pending && now - lastAt > gapMin * 60_000) {
        const count = new Map<string, number>();
        for (const r of rows) count.set(r.bot_id as string, (count.get(r.bot_id as string) ?? 0) + 1);
        const weightSum = bots.reduce((x, b) => x + (b.posts_per_day || 0), 0) || 1;
        const cands = bots.filter((b) => b.posts_per_day > 0 && awake(b)) // a plan changes how many posts there are, never who posts in their sleep
         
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

  // Pool chatter when the Pool has been quiet (9 AM - 1 AM IST), max 7 sessions a day: members should carry the Pool, not bots.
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
  if (!fast && !chatted && S.pool_chatter !== false && !silentHour && inbox.pool_pending === 0 && inbox.chatter_today < 7 && (hour >= 9 || hour < 1) && quietFor > quietMin && Math.random() < 0.3) {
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
/** One look at a draft before it's sent: does it follow the chat, contradict the bot's life or the clock, make things up,
 *  or claim to know something it can't? Returns what's wrong, or null. */
async function review(bot: Bot, context: string, draft: string, facts: string[], group: boolean): Promise<string | null> {
  try {
    const me = bot.persona.first;
    const out = await llm([{ role: 'user', content: `You check a chat message before ${me} sends it. ${me} is a ${bot.persona.year} ${bot.persona.degree} student in ${bot.city}.
Right now: ${rightNow(bot)}
What ${me} knows:
${facts.map((f) => '- ' + f).join('\n') || '- nothing special'}

Chat (oldest first):
${context}

Draft from ${me}: "${draft}"

Set ok to false ONLY for a clear problem:
- it doesn't make sense as a reply to the last message, or answers the wrong person
- it contradicts the facts above, something ${me} said earlier in the chat, or the current time of day
- it states a made-up checkable fact: news, a release, a date, a statistic, company info, or a show / app / event that may not exist
- technical help in it is wrong
${group ? `- it claims ${me} saw, shared or attended something in another person's life, or lectures someone about how to behave\n` : ''}- it refers to an earlier conversation or event that isn't in the chat or the facts
Short, plain, boring, lazy, uncertain or playful is perfectly fine: ok is true. Small talk about ${me}'s own day is fine.
JSON only: {"ok": true or false, "why": "<short>"}` }], { models: CHECK, max: 700, temp: 0, json: true });
    const j = parseJson<{ ok: boolean; why?: string }>(out);
    return j && j.ok === false ? String(j.why ?? 'does not fit the chat') : null;
  } catch {
    return null; // checker out of quota: the code checks still ran
  }
}

// ---------------------------------------------------------------- chatter
let dryRun: string[] | null = null;
/** Awake and not in a busy spell. */
const free = (b: Bot) => awake(b) && !((b as BotX).busy_until && Date.parse((b as BotX).busy_until!) > Date.now());
/** The latest lines of all bots (Pool), so nobody repeats an opener, a joke or a phrase, their own or another bot's. */
async function recentBotLines(n = 50) {
  const { data } = await db.from('bot_outbox').select('body').in('kind', ['pool', 'chat']).not('ref', 'is', null).order('sent_at', { ascending: false }).limit(n);
  return ((data ?? []) as Row[]).map((m) => String(m.body ?? '')).filter(Boolean);
}
/** Everything this bot has said or posted anywhere since yesterday: one story is told once. */
async function saidToday(bot: Bot) {
  const { data } = await db.from('bot_outbox').select('body').eq('bot_id', bot.user_id).not('ref', 'is', null).gte('sent_at', new Date(Date.now() - 20 * 3600_000).toISOString()).order('sent_at', { ascending: false }).limit(60);
  return ((data ?? []) as Row[]).map((m) => String(m.body ?? '')).filter(Boolean);
}
/** Something from this bot's own world that it hasn't brought up in the last 4 days. */
async function ownTopic(bot: Bot) {
  const { data } = await db.from('bot_outbox').select('meta').eq('bot_id', bot.user_id).not('meta->>topic', 'is', null).gte('created_at', new Date(Date.now() - 4 * 86_400_000).toISOString()).limit(100);
  const used = new Set(((data ?? []) as Row[]).map((r) => String((r.meta as Row).topic)));
  const all = bot.persona.voice?.topics ?? bot.persona.interests;
  const left = all.filter((t) => !used.has(t));
  return pick(left.length ? left : all);
}
/** How many times this bot really answered this member. Below 2 = strangers: no tagging. */
async function exchanges(bot: string, user: string) {
  const { count } = await db.from('bot_outbox').select('id', { count: 'exact', head: true }).eq('bot_id', bot).eq('target_user', user).not('ref', 'is', null).in('kind', ['dm', 'pool', 'chat']);
  return count ?? 0;
}

/** A tiny moment between two or three bots in the Pool. With `focus`, somebody real is around with few others: if one of
 *  the bots truly knows them, it may ask one small thing; otherwise it's just the group being alive. */
async function chatter(bots: Bot[], inbox: Row, S: Record<string, unknown>, focus?: Row | null) {
  const up = bots.filter(free).sort(() => Math.random() - 0.5);
  if (up.length < 2) return 0;
  let cast = up.slice(0, Math.random() < 0.75 ? 2 : 3);
  let tag: Row | null = null;
  let why = '';
  const tagFor = async (m: Row) => {
    for (const b of up) {
      if ((await exchanges(b.user_id, m.id as string)) < 2) continue;
      const mem = await recall(b, m.id as string, 'exam interview internship project college plans');
      const first = String(m.name).split(' ')[0];
      const about = mem.facts.filter((f) => f.includes(first) && !/told /.test(f)).slice(0, 4);
      if (mem.cool || !about.length) continue;
      cast = [b, ...up.filter((x) => x !== b).slice(0, 1)];
      tag = m;
      why = about.join(' | ');
      return;
    }
  };
  const back = (inbox.reengage as Row[]) ?? [];
  if (focus) { if (Math.random() < 0.4) await tagFor(focus); }
  else if (S.reengage !== false && Number(inbox.reengaged_today) < Number(S.reengage_per_day ?? 3) && back.length && Math.random() < 0.4) await tagFor(back[0]);
  const said = await recentBotLines();
  const topic = await ownTopic(cast[0]);
  const ctx = await poolContext(10);
  const own = (await recall(cast[0], null, topic + ' ' + (cast[0].persona.voice?.topics ?? []).join(' '))).facts.filter((f) => !/told /.test(f)).slice(0, 6);
  const t_ = tag as Row | null;
  const [a, b2, c3] = cast.map((b) => b.persona.first);
  const prompt = `Write a tiny moment in "The Pool", a group chat on an app for Indian CS students. Recent messages, for context only:
${ctx.text}

People:
${cast.map((b) => `- ${b.persona.first}: ${b.persona.year} student in ${b.city}. ${b.persona.vibe}. Types: ${b.persona.voice?.typing ?? 'lowercase, short'} Right now: ${rightNow(b)}\n  sounds like: ${(b.persona.voice?.chat_examples ?? []).slice(0, 5).map((x) => `"${x}"`).join(' / ')}`).join('\n')}

They know each other only from this app: different colleges, different cities. Nobody has seen anything in the other's life.
${a} drops something small that just happened to them, to do with: ${topic}. It's a statement, not a question to the group.${own.length ? `\n(true things about ${a}, don't contradict them: ${own.join(' | ')})` : ''}
${b2} reacts like a person: a short reaction, their own related thing, or a mild disagreement.
${c3 ? `${c3} adds one line.\n` : ''}${t_ ? `In the last message ${a} asks @${t_.username} one short simple question, the way you'd ask someone you've talked to before. What ${a} knows about them: ${why}. Use only that.\n` : ''}2 to 4 messages in total. It just stops: it doesn't wrap up, conclude, or ask the group anything.
Each person sounds like their own lines above. Mostly under 12 words a message. Plain and a bit boring is good. No emoji. Nothing that could be checked and found false.
${said.length ? `Already said lately, pick something different:\n${said.slice(0, 20).map((x) => '- ' + x.slice(0, 80).replace(/\n/g, ' ')).join('\n')}\n` : ''}
JSON only: {"messages": [{"who": "<first name>", "text": "<message>"}]}`;
  const lines = parseJson<{ messages: { who: string; text: string }[] }>(await llm([{ role: 'user', content: prompt }], { models: CHAT, max: 1500, temp: 0.8, json: true }))?.messages;
  if (!Array.isArray(lines) || lines.length < 2) { dryRun?.push('(no json)'); return 0; }
  const session = crypto.randomUUID();
  let t = rnd(5, 40);
  const rows: Row[] = [];
  for (const l of lines.slice(0, 4)) {
    const b = cast.find((c) => c.persona.first.toLowerCase() === String(l.who).toLowerCase().trim());
    const text = b ? humanise(String(l.text ?? ''), b).join(' ') : '';
    if (!b || !text) { dryRun?.push('(unknown speaker)'); return 0; }
    const tags = text.match(/@[a-z0-9_.]+/gi) ?? [];
    const bad = junk(text) ?? chatNo(text) ?? slopCheck(text, 'chat').why[0] ?? (text.length > 140 ? 'too long' : null)
      ?? (tags.some((x) => !t_ || x.replace(/\.$/, '') !== '@' + t_.username) ? 'tags someone' : null) ?? (tooSimilar(text, [...said, ...(await saidToday(b))]) ? 'already said' : null);
    if (bad) { dryRun?.push(`(dropped: ${bad}: ${text})`); return 0; }
    const tagged = !!t_ && text.includes('@' + t_.username);
    rows.push({ bot_id: b.user_id, kind: 'pool', conversation_id: 'pool', body: text.slice(0, 600), send_at: later(t), target_user: tagged ? t_!.id : null,
      meta: { session, ...(rows.length ? {} : { topic }), ...(focus ? { focus: focus.id } : {}), ...(tagged && !focus ? { reengage: t_!.id } : {}) } });
    t += rnd(10, 60) + text.length * 1.1;
  }
  const end = rows[rows.length - 1];
  if (/\?\s*$/.test(String(end.body)) && !end.target_user) rows.pop(); // never ends on a question to the room
  if (rows.length < 2) { dryRun?.push('(too short)'); return 0; }
  const shown = rows.map((r) => `${cast.find((c) => c.user_id === r.bot_id)!.persona.first}: ${r.body}`);
  dryRun?.push(...shown);
  const wrong = await review(cast[0], '(The chat has been quiet. A few people start a new small exchange.)', shown.join(' / ') + ' (a short exchange between these people)', own, true);
  if (wrong) { dryRun?.push(`(rejected: ${wrong})`); return 0; }
  if (!dryRun) await db.from('bot_outbox').insert(rows);
  return rows.length;
}

const FOCUS_RULE = "Few people are around, so be easy to talk to. React to what they actually said or say something small about your own day. Don't quiz them about their stack, college or projects.";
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
    // A scripted chat goes out strictly in order: two runs at once used to send the answer before the question.
    const session = (o.meta as Row | null)?.session as string | undefined;
    if (session) {
      const { data: ahead } = await db.from('bot_outbox').select('id, sent_at').eq('meta->>session', session).eq('cancelled', false).is('ref', null).is('error', null).lt('send_at', o.send_at as string);
      if (((ahead ?? []) as Row[]).some((a) => !a.sent_at || Date.now() - Date.parse(a.sent_at as string) < 3 * 60_000)) continue;
    }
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
      if (r.again) { await db.from('bot_outbox').update({ sent_at: null, send_at: later(r.again) }).eq('id', o.id); continue; }
      await db.from('bot_outbox').update({ ref: r.ref ?? null, body: r.body ?? o.body, sent_at: new Date().toISOString(), meta: { ...((o.meta as Row) ?? {}), ...(r.meta ?? {}), done: true } }).eq('id', o.id);
      if (r.ref || o.kind === 'follow') sent++;
    } catch (e) {
      await db.from('bot_outbox').update({ error: (e as Error).message.slice(0, 500) }).eq('id', o.id);
    }
  }
  return sent;
}

type Done = { ref?: string | null; body?: string; meta?: Row; again?: number };
/** The owner and Shipyard Support get answers right away: no sleep hours, no reply budget, no long waits. */
async function isInstant(user: unknown) {
  const { data } = await db.from('bot_settings').select('value').eq('key', 'instant_users').maybeSingle();
  return ((data?.value as string[]) ?? []).includes(user as string);
}
/** Wait until the member has stopped typing in bursts, so several quick messages get one answer. Null = already answered. */
async function settle(conv: string, bot: Bot, instant: boolean): Promise<string | null> {
  const end = Date.now() + (instant ? 8_000 : 45_000), calm = instant ? 3_000 : 22_000;
  while (true) {
    const { data: m } = await db.from('messages').select('id, sender_id, created_at').eq('conversation_id', conv).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!m || m.sender_id === bot.user_id) return null;
    const left = calm - (Date.now() - Date.parse(m.created_at));
    if (left <= 0 || Date.now() > end || timeLeft() < 50_000) return m.id;
    await sleep(Math.min(left + 100, 5000));
  }
}
async function perform(bot: Bot, o: Row): Promise<Done> {
  const meta = (o.meta ?? {}) as Row;
  switch (o.kind) {
    case 'follow': {
      if (meta.friend) await db.rpc('_bots_accept_friend', { p_bot: bot.user_id, p_from: o.target_user });
      const { error } = await db.from('follows').upsert({ follower_id: bot.user_id, following_id: o.target_user }, { onConflict: 'follower_id,following_id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      return {};
    }
    case 'dm': {
      const user = o.target_user as string;
      if (meta.gen === 'opener') {
        const { data: p } = await db.from('profiles').select('name, username, role').eq('id', user).maybeSingle();
        if (!p) return { body: '' };
        const d = await firstDm(bot, p, user, String(meta.reason ?? ''));
        if (!d.lines.length) return { body: '', meta: d.meta };
        const { data: cid, error: ce } = await db.rpc('_bots_open_dm', { p_bot: bot.user_id, p_user: user });
        if (ce || !cid) throw new Error(ce?.message ?? 'no dm');
        return { ref: await say(bot, cid as string, d.lines, null), body: d.lines.join('\n'), meta: d.meta };
      }
      const conv = o.conversation_id as string;
      const instant = await isInstant(user);
      // Another run is already writing to this person: come back when it's done, so one burst never gets two answers.
      const { data: busyRow } = await db.from('bot_outbox').select('id').eq('kind', 'dm').eq('conversation_id', conv).eq('bot_id', bot.user_id).neq('id', o.id).is('ref', null).is('error', null).eq('cancelled', false)
        .is('meta->>done', null).gte('sent_at', new Date(Date.now() - 100_000).toISOString()).limit(1);
      if (busyRow?.length) return { again: instant ? 4 : 20 };
      await db.from('conversation_members').update({ accepted: true }).eq('conversation_id', conv).eq('user_id', bot.user_id);
      const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conv);
      const offline = !instant && goingOffline(bot);
      const busy = !instant && !offline && (count ?? 0) >= 10 && Math.random() < 0.05;
      const extra = offline || busy ? `You have to go right after this message (${offline ? "it's late, going to sleep" : 'something came up'}). Answer what they said, then say bye in a couple of words.` : '';
      let out: Draft = { lines: [], meta: {} };
      for (let round = 0; round < 3; round++) {
        const newest = await settle(conv, bot, instant);
        if (!newest) return { body: '', meta: { skip: 'already answered' } };
        out = await replyInChat(bot, conv, 'dm', { extra, instant });
        const { data: now } = await db.from('messages').select('id').eq('conversation_id', conv).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (now?.id === newest || timeLeft() < 45_000) break; // they wrote more while we were thinking: read it and start over
      }
      await db.from('bot_outbox').update({ cancelled: true }).eq('kind', 'dm').eq('conversation_id', conv).eq('bot_id', bot.user_id).is('sent_at', null).neq('id', o.id);
      if (!out.lines.length) return { body: '', meta: out.meta };
      const ref = await say(bot, conv, out.lines, null);
      if (offline || busy) await db.from('bot_accounts').update({ busy_until: new Date(Date.now() + (offline ? minutesToWakeAfter(bot) : rnd(25, 120)) * 60_000).toISOString() }).eq('user_id', bot.user_id);
      await remember(bot, 'private DM', `${out.transcript}\n${bot.persona.first}: ${out.lines.join(' / ')}`, user, out.name ?? 'them');
      return { ref, body: out.lines.join('\n'), meta: out.meta };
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
      const conv = o.conversation_id as string, user = (o.target_user as string) ?? null;
      const focusUser = (meta.focus as string) ?? (user && meta.gen && (await focusActive(user)) ? user : null);
      const extra = focusUser && meta.gen ? FOCUS_RULE : '';
      let out: Draft;
      let replyTo = (o.reply_to_id as string) ?? null;
      if (meta.gen === 'reply' && user) {
        const instant = await isInstant(user);
        // Several quick messages to the same bot get one answer, to the newest of them.
        const { data: twins } = await db.from('bot_outbox').select('id, reply_to_id, meta').eq('bot_id', bot.user_id).eq('conversation_id', conv).eq('target_user', user).eq('meta->>gen', 'reply').is('sent_at', null).eq('cancelled', false).order('id', { ascending: false });
        if (twins?.length) {
          await db.from('bot_outbox').update({ cancelled: true }).in('id', twins.map((t) => t.id));
          meta.msg = (twins[0].meta as Row).msg;
          replyTo = (twins[0].reply_to_id as string) ?? replyTo;
        }
        // Nobody answers every single message. Tagging the bot always works; otherwise it takes about 4 in 10.
        const hourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
        const { data: lately } = await db.from('messages').select('id, body').eq('conversation_id', conv).eq('sender_id', user).is('deleted_at', null).gte('created_at', hourAgo).limit(300);
        const theirs = (lately ?? []) as Row[];
        const tagged = new RegExp('@' + bot.username.replace('.', '\\.') + '(?![a-z0-9_.])', 'i').test(String(theirs.find((m) => m.id === meta.msg)?.body ?? ''));
        const { count: answered } = await db.from('bot_outbox').select('id', { count: 'exact', head: true }).eq('bot_id', bot.user_id).eq('conversation_id', conv).eq('target_user', user).not('ref', 'is', null).gte('sent_at', hourAgo);
        if (!instant && !tagged && theirs.length >= 4 && (answered ?? 0) / theirs.length >= 0.4) return { body: '', meta: { skip: 'reply budget' } };
        out = await replyInChat(bot, conv, 'group', { replyTo: meta.msg as string, extra, instant });
      } else if (meta.gen === 'join') out = await replyInChat(bot, conv, 'join', { extra });
      else if (meta.write) out = await opener(bot);
      else out = { lines: [o.body as string], meta: {} };
      if (!out.lines.length) return { body: '', meta: out.meta };
      const ref = await say(bot, conv, out.lines, replyTo);
      const other = user ?? out.user;
      if (meta.gen && other) await remember(bot, 'group chat', `${out.transcript}\n${bot.persona.first}: ${out.lines.join(' / ')}`, other, out.name ?? 'them');
      // For someone who's nearly alone in the Pool, now and then a second bot considers chiming in (and usually passes).
      if (focusUser && meta.gen === 'reply' && Math.random() < 0.2) {
        const more = [...byIdGlobal.values()].filter((b) => b.user_id !== bot.user_id && b.persona.kind !== 'companion' && free(b));
        if (more.length) await db.from('bot_outbox').insert({ bot_id: pick(more).user_id, kind: 'pool', conversation_id: 'pool', target_user: focusUser, meta: { gen: 'join', focus: focusUser }, send_at: later(rnd(40, 110)) });
      }
      return { ref, body: out.lines.join('\n'), meta: out.meta };
    }
    case 'post': {
      const own = meta.write === false && o.body;
      if (!own && !awake(bot)) return { body: '', meta: { skip: 'asleep' } };
      const w = own ? null : await writePost(bot);
      const p: PostOut = w ? w.out : { type: 'text', body: o.body as string };
      const { data, error } = await db.from('posts').insert({ author_id: bot.user_id, type: p.type, title: p.title ?? null, media: p.media ?? null, body: p.body, link_meta: p.link_meta ?? null, thread_id: p.thread_id ?? null }).select('id').single();
      if (error) throw new Error(error.message);
      await db.from('bot_accounts').update({ last_post_at: new Date().toISOString() }).eq('user_id', bot.user_id);
      await db.rpc('_bots_touch', { p_bot: bot.user_id });
      return { ref: data.id, body: whole(p), meta: w ? { plan: w.plan, score: w.score, flags: w.flags } : {} };
    }
    case 'comment': {
      const c = await writeComment(bot, o.post_id as string, (meta.parent as string) ?? null);
      if (!c) return { body: '', meta: { skip: 'nothing to add' } };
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
type Draft = { lines: string[]; meta: Row; transcript?: string; name?: string; user?: string | null };
type Line = { id: string; uid: string; name: string; text: string; at: number; to?: string };
type Job = { mode: 'dm' | 'group' | 'join'; msgs: Line[]; target?: Line; place: string; extra?: string; instant?: boolean; mem?: Mem; others?: string[]; dry?: boolean };
type Rules = { context: string; facts: string[]; mem: Mem; theirs: string; mine: string[]; avoid: string[]; must?: boolean; group?: boolean; temp?: number; appTalk?: boolean; speak?: string | null; unknown?: string | null };

/** Ask for a message, check it in code, then have it reviewed. One problem = write it again with the problem named;
 *  still wrong = say nothing. Raw model text is never sent. */
async function compose(bot: Bot, sys: string, turns: Msg[], o: Rules): Promise<{ lines: string[]; meta: Row }> {
  const notes: string[] = [];
  let mean = '';
  let last: string[] = [];
  for (let k = 0; k < (o.must ? 3 : 2); k++) {
    if (timeLeft() < 22_000) break;
    const nudge: Msg[] = notes.length ? [{ role: 'user', content: `(Your last draft${last.length ? ` "${last.join(' / ')}"` : ''} can't be sent: ${notes[notes.length - 1]}. Write a different reply. Same JSON.)` }] : [];
    const raw = await llm([{ role: 'system', content: sys }, ...turns, ...nudge], { models: CHAT, max: 1200, temp: k ? 0.5 : o.temp ?? 0.7, json: true });
    const j = parseJson<{ they_mean?: string; skip?: boolean; reply?: string[] | string }>(raw);
    if (!j || Array.isArray(j)) { notes.push('it was not valid JSON'); last = []; continue; }
    mean = String(j.they_mean ?? '').slice(0, 300);
    if (j.skip === true) {
      if (!o.must) return { lines: [], meta: { they_mean: mean, skip: 'no reply needed', ...(notes.length ? { slop: notes } : {}) } };
      notes.push('this person does expect a reply, even a tiny one');
      last = [];
      continue;
    }
    const asked = (Array.isArray(j.reply) ? j.reply : [j.reply ?? '']).map(String).join('\n').replace(/\s*—\s*/g, '\n'); // a dash becomes two texts, the way people send it
    const lines = humanise(asked, bot).slice(0, /[{};]/.test(asked) ? 5 : 3);
    const text = lines.join('\n');
    last = lines;
    if (!text) { notes.push('it was empty'); continue; }
    const tags = (text.match(/@[a-z0-9_.]+/gi) ?? []).map((t) => t.slice(1).replace(/\.$/, '').toLowerCase());
    const twin = tooSimilar(text, o.avoid);
    // An explanation they asked for may list things or end on a question; only the hard phrases count there.
    const slop = slopCheck(text, 'chat').why.filter((w) => !(w.startsWith('soft:') && /\b(explain|what('?s| is| are)|how (do|does|to)|why (do|does|is)|difference)\b/i.test(o.theirs)));
    const problem = junk(text) ?? chatNo(text) ?? breaksRule(text, o.mem.bans)
      ?? (botTease(o.theirs) && answersTease(text) ? 'they are only teasing. laugh at it or tease back, without any yes or no' : null)
      ?? (o.unknown && !/\b(don'?t|dont|do not|no|idk|not|can'?t|english|what|wdym|translat\w*)\b/i.test(text) ? `they wrote in ${o.unknown}, which you don't know. just say you don't know ${o.unknown}` : null)
      ?? (o.speak && k < 2 && !notEnglish(text) && !langOf(text) ? `they wrote in ${o.speak} and you speak it, so answer in ${o.speak} typed in English letters` : null)
      ?? (notEnglish(text) && !notEnglish(o.theirs) ? 'they wrote in English, so write in plain English' : null)
      ?? (tags.some((t) => t !== 'shipyard.support') ? "don't tag people" : null)
      ?? (tags.length && !o.appTalk ? "don't mention @shipyard.support, nobody has an app problem" : null)
      ?? (/\?/.test(text) && o.mem.dislikes.some((d) => overlap(text, d).inter >= 1) ? `they don't want to talk about: ${o.mem.dislikes.join(', ')}` : null)
      ?? (o.mem.cool && text.split(/\s+/).length > 9 ? 'too chatty for someone who crossed a line; a few words at most' : null)
      ?? (twin ? `almost the same was already said: "${twin.slice(0, 80)}"` : null)
      ?? (slop.length ? `it sounds written, not typed (${slop.join(', ')}). say it plainer and shorter` : null)
      ?? (k === 0 && /\?\s*$/m.test(text) && o.mine.slice(-3).some((m) => /\?\s*$/m.test(m)) ? "you just asked them something. don't ask another question, only react or answer" : null)
      ?? (tags.length ? null : await review(bot, o.context, text, o.facts, !!o.group)); // pointing to Support needs no second opinion
    if (problem) { notes.push(problem); continue; }
    return { lines, meta: { they_mean: mean, ...(notes.length ? { slop: notes } : {}) } };
  }
  // Only a banned word left standing: take it out rather than go silent.
  const clean = last.map((l) => stripBans(l, o.mem.bans)).filter(Boolean), c = clean.join('\n');
  if (c && breaksRule(last.join('\n'), o.mem.bans) && !breaksRule(c, o.mem.bans) && !junk(c) && !chatNo(c)) return { lines: clean, meta: { they_mean: mean, slop: notes } };
  if (o.must && botTease(o.theirs)) return { lines: [pick(TEASE_BACK.filter((t) => !o.mine.includes(t)))], meta: { they_mean: mean, slop: notes } };
  return { lines: [], meta: { they_mean: mean, skip: 'no good draft', slop: notes } };
}

const EMPTY: Mem = { facts: [], bans: [], dislikes: [], cool: false, known: 0 };
const IN_JSON = 'JSON only: {"they_mean": "", "skip": false, "reply": ["<message>"]}';
/** The last 10 messages give the context; the last one is what gets answered. */
async function think(bot: Bot, job: Job): Promise<Draft> {
  const { mode } = job;
  const msgs = job.msgs.slice(-10);
  const target = job.target ?? msgs[msgs.length - 1];
  const me = bot.persona.first;
  const own = job.msgs.filter((m) => m.uid === bot.user_id).map((m) => m.text);
  const burst: Line[] = []; // everything they wrote since the bot last spoke
  for (let i = msgs.length - 1; i >= 0 && msgs[i].uid !== bot.user_id; i--) if (msgs[i].uid === target.uid) burst.unshift(msgs[i]);
  const theirs = (mode === 'dm' ? burst : [target]).map((m) => m.text).join('\n');
  const transcript = msgs.map((m) => `${m === target && mode === 'group' ? '>>> ' : ''}[${agoText(new Date(m.at).toISOString())}] ${m.uid === bot.user_id ? me + ' (you)' : m.name}${m.to ? ` (replying to ${m.to})` : ''}: ${m.text.slice(0, 400)}`).join('\n');
  const back = { transcript, name: target.name, user: target.uid };
  // Asked sincerely whether it's a person: always the honest line, in code, so no model can fumble it. Jokes don't count.
  if (mode !== 'join' && sincereAsk(theirs)) {
    const line = DISCLOSE.find((d) => !own.slice(-6).some((x) => x.toLowerCase().includes(d.slice(0, 30)))) ?? 'ya, still ai-written replies on this account';
    return { lines: [line], meta: { they_mean: 'sincerely asking if this is a real person', disclosed: true }, ...back };
  }
  const mem = job.mem ?? await recall(bot, target.uid, msgs.slice(-3).map((m) => m.text).join(' '));
  const rules = mode === 'join' ? [] : [...new Set(job.msgs.filter((m) => m.uid === target.uid).flatMap((m) => rulesIn(m.text)))];
  if (rules.length && !job.dry) await keepRules(bot, target.uid, rules, mem.bans);
  mem.bans = [...new Set([...mem.bans, ...rules])];
  const facts = [...mem.facts, ...(job.others ?? [])];
  const earlier = job.dry ? [] : await saidToday(bot);
  const recentOwn = own.slice(-4);
  const lang = mode === 'join' || mem.bans.includes('lang:en') ? null : langOf(theirs);
  const knows = !!lang && (bot.persona.languages ?? ['English', 'Hindi']).includes(lang);
  const appTalk = /\b(app|shipyard|notif\w*|login|log(ged|s|ging)? (me )?(in|out)|crash\w*|glitch\w*|not working)\b/i.test(theirs);
  const extra = [job.extra ?? '',
    lang ? (knows ? `They wrote in ${lang} and you speak it: reply in ${lang} typed in English letters, simple and short, mixed with English the way students do.` : `They wrote in ${lang}, which you don't know: tell them that casually in English.`) : '',
    botTease(theirs) ? "They're teasing you about being a bot. Act offended for fun, laugh, or tease them back. Don't answer it: no yes, no no, nothing about what you are." : '',
    low(theirs) ? "They sound really down. Be warm and take it seriously: say you're sorry it's like that and ask what happened. No advice, no jokes, no 'it's fine'. If it sounds like more than a bad day, gently say to talk to someone they trust or iCall (9152987821)." : '',
    appTalk ? "If they have a problem with this app: just tell them to message @shipyard.support, they'll sort it. Don't guess the cause or a fix." : '',
    recentOwn.length ? `Your own last messages here: ${recentOwn.map((x) => `"${x.slice(0, 80).replace(/\n/g, ' / ')}"`).join(', ')}. Stay consistent with them and don't repeat their words.` : '',
    mem.bans.length ? `This person asked you: ${mem.bans.map((b) => (b === 'lang:en' ? 'English only' : b === 'emoji:all' ? 'no emoji' : `never say "${b}"`)).join(', ')}.` : ''].filter(Boolean).join('\n');
  const sys = chatPrompt(bot, job.place, facts, extra, await chatSamples(bot, theirs, 3));
  const base: Rules = { context: transcript, facts, mem, theirs, mine: own, avoid: [...own.slice(-12), ...earlier.filter((t) => t.length > 25)], appTalk, speak: knows ? lang : null, unknown: lang && !knows ? lang : null };
  if (mode === 'dm') {
    const turns: Msg[] = [];
    let prev = 0;
    for (const m of msgs) {
      const role = m.uid === bot.user_id ? 'assistant' : 'user';
      const gap = role === 'user' && prev && m.at - prev > 3 * 3600_000 ? `(${Math.round((m.at - prev) / 3600_000)}h later)\n` : '';
      prev = m.at;
      const l = turns[turns.length - 1];
      if (l && l.role === role) l.content += '\n' + gap + m.text;
      else turns.push({ role, content: gap + m.text });
    }
    if (turns[0].role === 'assistant') turns.unshift({ role: 'user', content: '(chat started)' });
    return { ...(await compose(bot, sys, turns, { ...base, must: !closer(burst[burst.length - 1]?.text ?? '') })), ...back };
  }
  const user = mode === 'join'
    ? `Chat, oldest first:
${transcript}

You're reading this. Would a normal person jump in here? Only if you have something small and real to add to the LAST few messages: a quick reaction, a one-line answer to a question nobody answered, or "same" with one detail from your own life.
If it's clearly between other people, or you have nothing, skip. Skipping is the normal choice.
Don't greet, don't summarise, don't ask the group a question, don't change the topic.`
    : `Chat, oldest first. "(you)" is you. "(replying to X)" shows who was talking to whom.
${transcript}

The message marked >>> is from ${target.name} and is for you. The other lines are only there so you understand the context.
Reply to that message only. Other lines may be other people's side conversations; leave them alone.
If they just said hi or tagged you, say hi back in a few words.`;
  // The whole Pool's recent lines count as already said, so two people never make the same remark.
  const heard = [...(job.dry ? [] : await recentBotLines(50)), ...msgs.filter((m) => m !== target).map((m) => m.text)];
  return { ...(await compose(bot, sys, [{ role: 'user', content: user }], { ...base, avoid: [...base.avoid, ...heard], group: true, must: mode === 'group' && (job.instant || !closer(theirs)), temp: mode === 'join' ? 0.8 : 0.7 })), ...back };
}

const PLACE = {
  pool: 'The Pool, the big group chat everyone on Shipyard (a student app) is in.',
  dm: (name: string, username: string, role: string, mine: number) => mine < 3
    ? `Private DM. ${name} (@${username}${role ? ', into ' + role : ''}) messaged you. You've never talked before, they're a stranger from the app. Be normal: short and friendly, not excited. Don't ask personal questions yet.`
    : `Private DM with ${name} (@${username}). You've chatted a few times. You can be relaxed, but only reference things that are actually in this chat or in what you know about them.`,
};
async function replyInChat(bot: Bot, conv: string, mode: Job['mode'], o: { replyTo?: string; extra?: string; instant?: boolean } = {}): Promise<Draft> {
  const { data: raw } = await db.from('messages').select('id, sender_id, type, body, code, media, created_at, reply_to_id')
    .eq('conversation_id', conv).is('deleted_at', null).not('type', 'in', '(welcome,system)').order('created_at', { ascending: false }).limit(40);
  const rows = ((raw ?? []) as Row[]).reverse();
  if (!rows.length) return { lines: [], meta: {} };
  const who_ = await names(rows.map((m) => m.sender_id as string));
  const nameOf = (id: unknown) => (id === bot.user_id ? 'you' : who_.get(id as string)?.name?.split(' ')[0] ?? 'someone');
  const by = new Map(rows.map((m) => [m.id, m]));
  let msgs: Line[] = rows.map((m) => ({ id: m.id as string, uid: m.sender_id as string, name: nameOf(m.sender_id), text: msgText(m), at: Date.parse(m.created_at as string), to: m.reply_to_id && by.get(m.reply_to_id) ? nameOf(by.get(m.reply_to_id)!.sender_id) : undefined })).filter((m) => m.text);
  if (!msgs.length) return { lines: [], meta: {} };
  let target: Line | undefined;
  if (mode === 'group') {
    target = msgs.find((m) => m.id === o.replyTo);
    if (!target) return { lines: [], meta: { skip: 'message is gone' } };
    const i = msgs.indexOf(target);
    if (msgs.length - 1 - i > 6) msgs = msgs.slice(0, i + 4); // an older message: keep it inside the 10 lines of context
  }
  if (mode === 'join') {
    target = [...msgs].reverse().find((m) => !byIdGlobal.has(m.uid));
    if (!target) return { lines: [], meta: { skip: 'nobody to join' } };
  }
  if (mode === 'dm' && msgs[msgs.length - 1].uid === bot.user_id) return { lines: [], meta: { skip: 'already answered' } };
  let place = PLACE.pool;
  if (mode === 'dm') {
    const other = who_.get(msgs[msgs.length - 1].uid);
    place = PLACE.dm(other?.name ?? 'Someone', other?.username ?? '', other?.role ?? '', msgs.filter((m) => m.uid === bot.user_id).length);
  } else if (conv !== 'pool') {
    const { data: c } = await db.from('conversations').select('title').eq('id', conv).maybeSingle();
    place = `The group chat "${c?.title ?? ''}" on Shipyard, a student app.`;
  }
  // What a bot knows about another bot is only what that one said in this chat.
  const others = mode === 'dm' ? [] : [...new Set(msgs.slice(-6).map((m) => m.uid))].filter((u) => u !== bot.user_id && byIdGlobal.has(u)).slice(0, 2).map((u) => `${nameOf(u)}: you only know them from this group chat, nothing beyond what they wrote here`);
  return await think(bot, { mode, msgs, target, place, extra: o.extra, instant: o.instant, others });
}

/** One line into a quiet Pool: something from the bot's own day, never about the room. */
async function opener(bot: Bot): Promise<Draft> {
  const ctx = await poolContext(8);
  const topic = await ownTopic(bot);
  const own = (await recall(bot, null, topic)).facts.slice(0, 6);
  const avoid = [...(await recentBotLines()), ...(await saidToday(bot))];
  const r = await compose(bot, chatPrompt(bot, PLACE.pool, own), [{ role: 'user', content: `Last few messages, for context only:
${ctx.text}

Drop one message into the group like a person does when they open the app and type something. It's a statement about your own day or a thought you just had, not a question to the group and not a greeting to everyone.
It's about something small and specific, to do with: ${topic}.

Examples of the energy (not the content):
- "the wifi in my hostel is a crime"
- "finally got my first green on codeforces after 2 weeks"
- "my teammate just pushed to main without pulling. we are at war"

${IN_JSON}` }], { context: `(The chat has been quiet. ${bot.persona.first} starts a new topic with a line about their own day.)`, facts: own, mem: { ...EMPTY }, theirs: '', mine: [], avoid, group: true, temp: 0.8 });
  return { lines: r.lines.slice(0, 1), meta: { ...r.meta, topic } };
}
async function firstDm(bot: Bot, p: Row, user: string | null, reason: string): Promise<Draft> {
  const mem = user ? await recall(bot, user, reason) : { ...EMPTY };
  if (mem.cool) return { lines: [], meta: { skip: 'cool' } };
  const r = await compose(bot, chatPrompt(bot, 'A private DM you are starting.', mem.facts), [{ role: 'user', content: `You're about to send the first DM to ${p.name} (@${p.username}${p.role ? ', into ' + p.role : ''}). Reason: ${reason}.
Write the one message you'd actually send. Short and normal, 3 to 12 words, connected to the reason. Only mention things written in the reason.
Good: "hey thanks for the follow, you do android too?" / "hey, you're the one from the pool earlier right"
Not salesy, not flirty, no compliments about them, nothing about the app.
${IN_JSON}` }], { context: `(no messages yet. ${bot.persona.first} writes first because: ${reason})`, facts: mem.facts, mem, theirs: '', mine: [], avoid: user ? await saidToday(bot) : [], temp: 0.8 });
  return { lines: r.lines.slice(0, 1), meta: r.meta };
}

// ---------------------------------------------------------------- posts
type Shape = 'reddit' | 'oneliner' | 'short' | 'mini_story' | 'meme' | 'lane';
type Plan = { shape: Shape; kind?: string; question: boolean; emoji: boolean; topic: string };
type PostOut = { type: string; title?: string | null; media?: Row[] | null; meme?: { template: string; lines: string[] } | null; body: string; thread_id?: string | null; link_meta?: Row | null };
type Harbor = { id: string; slug: string; name: string };
type Verdict = { score: number; flags: string[]; fix: string };
const contentOf = (bot: Bot) => (bot.persona as unknown as { content?: { kind?: string; topics?: string[] } }).content;
const kw = (topic: string) => topic.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
/** The Harbor that clearly matches a topic, or none. */
function harborFor(bot: Bot, topic: string): string | null {
  const hs = ((bot.persona as unknown as { harbors?: Harbor[] }).harbors ?? []);
  const q = kw(topic);
  let best: Harbor | null = null, score = 0;
  for (const h of hs) {
    const sc = kw(h.name + ' ' + h.slug.replace(/([a-z])([A-Z])/g, '$1 $2')).filter((w) => q.some((x) => x.startsWith(w) || w.startsWith(x))).length;
    if (sc > score) { score = sc; best = h; }
  }
  return best?.id ?? null;
}

/** The mix, in % of posts (owner's numbers, 2026-12-20): Reddit-style 40, X-style 15 (oneliner + short), the rest shared out. */
const MIX: [Shape, number][] = [['reddit', 40], ['oneliner', 9], ['short', 6], ['mini_story', 10], ['meme', 22], ['lane', 13]];
const REDDIT: Record<string, { w: number; how: string; topics: string[] }> = {
  ask: { w: 30, how: 'Ask one specific thing people can actually answer, after giving your real situation (year, branch, what you tried).', topics: ['dsa or development first', 'off campus applying', 'which laptop on a student budget', 'starting late', 'low cgpa and shortlisting', 'taking the safe offer or waiting', 'gate alongside college', 'balancing college and coding', 'which projects to keep on a resume', 'explaining your career plan to parents', 'making friends in college as a quiet person'] },
  rant: { w: 25, how: 'Rant about the specific thing, with one real example of it happening to you. End however you want.', topics: ['fresher jobs asking for 2 years of experience', '75% attendance', 'lab records written by hand', 'one person doing the whole group project', 'linkedin posts', 'unpaid internships', 'the college portal', 'relatives comparing packages', 'weird questions in online assessments', 'hostel or pg food', 'compulsory guest lectures'] },
  take: { w: 20, how: 'Pick a side and give your 2 reasons from your own experience. End with "change my mind" or just stop.', topics: ['cgpa', 'college projects', 'tier 3 colleges', 'coding contests', 'everyone doing cs', 'using ai for assignments', 'startup or job after college', 'moving to bangalore', 'certificates', 'hackathons'] },
  story: { w: 25, how: 'Tell what happened in order, with the real details (who said what, how long, how much). Stop when the story is over, no moral.', topics: ['an interview that went badly', 'a group project falling apart', 'a viva that went sideways', 'attendance shortage', 'a hackathon weekend', 'getting ghosted by a recruiter', 'a senior who helped you', 'a failed exam', 'your first laptop', 'a friend getting placed before you', 'the night before an exam', 'something that happened on the way to college'] },
};
const JOB_TOPIC = /placement|placed|offer|interview|recruiter|shortlist|resume|package|off campus|online assess|fresher jobs|job/i;
/** Whichever kind of post is furthest behind its share this week; never more than two of a kind in a row. */
async function planPost(bot: Bot, taken: Plan[] = []): Promise<Plan> {
  const { data } = await db.from('bot_outbox').select('meta').eq('kind', 'post').not('ref', 'is', null).not('meta->plan', 'is', null).gte('sent_at', new Date(Date.now() - 7 * 86_400_000).toISOString()).order('sent_at', { ascending: false }).limit(200);
  const past = [...taken, ...((data ?? []) as Row[]).map((r) => (r.meta as Row).plan as Plan)];
  const n = past.length;
  const teaches = contentOf(bot)?.kind === 'teach'; // news and job posts need a live source, so they're never written from memory
  const shape = MIX.filter(([s]) => !(past[0]?.shape === s && past[1]?.shape === s) && !(s === 'lane' && !teaches))
    .map(([s, pct]) => ({ s, gap: ((n + 1) * pct) / 100 - past.filter((p) => p.shape === s).length + Math.random() * (pct / 25) })).sort((a, b) => b.gap - a.gap)[0].s;
  const used = new Set(past.map((p) => p.topic));
  const fresh = (list: string[]) => { const l = list.filter((t) => !used.has(t)); return pick(l.length ? l : list); };
  let topic: string, kind: string | undefined;
  if (shape === 'reddit') {
    let r = Math.random() * 100;
    kind = Object.keys(REDDIT).find((k) => (r -= REDDIT[k].w) < 0) ?? 'story';
    const early = /1st|2nd/.test(bot.persona.year);
    topic = fresh(REDDIT[kind].topics.filter((t) => !early || !JOB_TOPIC.test(t)));
  } else topic = fresh((shape === 'lane' ? contentOf(bot)?.topics : null) ?? bot.persona.voice?.topics ?? bot.persona.interests);
  const last = past.slice(0, 20);
  const qShare = last.filter((p) => p.question).length / Math.max(1, last.length);
  return { shape, kind, topic, question: kind === 'ask' || (shape !== 'meme' && qShare < 0.22 && Math.random() < 0.15), emoji: Math.random() < [0, 0.12, 0.25][bot.persona.emoji ?? 1] };
}

const tidy = (t: string) => t.replace(/^```\w*\n?|\n?```$/g, '').trim().replace(/^["“]([\s\S]*)["”]$/, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/[\u2010\u2011]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u202f\u00a0]/g, ' ').trim();
const noEmoji = (t: string) => t.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/ +$/gm, '').trim();
function voiced(t: string, bot: Bot, plan: Plan) {
  t = tidy(t);
  if (!plan.emoji) t = noEmoji(t) || t;
  if (/lowercase/i.test(bot.persona.voice?.typing ?? '')) t = t.split('\n').map((l) => l.replace(/^([A-Z])(?![A-Z0-9])/, (c) => c.toLowerCase()).replace(/([.!?] )([A-Z])(?![A-Z0-9])/g, (_, a, b) => a + b.toLowerCase()).replace(/\bI\b(?!\/)/g, 'i')).join('\n');
  return t.replace(/(^|\s)@[a-z][a-z0-9_.]*\b(?!\()/g, '$1').replace(/ {2,}/g, ' ').trim(); // no tags, but @RequestBody stays
}
async function draft(bot: Bot, plan: Plan, note = ''): Promise<PostOut> {
  if (plan.shape === 'meme') { const m = await memePost(bot, plan); if (!m) throw new Error('no meme this time'); return m; }
  const mem = await recall(bot, null, plan.topic + ' ' + (plan.kind ?? ''));
  const { data: mine } = await db.from('bot_memory').select('fact').eq('bot_id', bot.user_id).eq('kind', 'core').in('facet', ['now', 'this_month']).or(`valid_until.is.null,valid_until.gt.${new Date().toISOString()}`).limit(8);
  const basics = ((mine ?? []) as Row[]).map((r) => String(r.fact));
  const life = [...new Set([...basics.filter((f) => !f.startsWith('This month')), ...basics.filter((f) => f.startsWith('This month')).sort(() => Math.random() - 0.5).slice(0, 1), ...mem.facts.slice(0, 4)])].map((f) => '- ' + f).join('\n');
  const q = plan.question ? 'End with one real, specific question you want people to answer.' : 'Do NOT end with a question. Just stop after your last thought.';
  const e = plan.emoji ? 'You can use one emoji if it fits.' : 'No emoji.';
  const v = voiceBlock(bot, 'post');
  const tail = `It's ${today()}.
${istNow().hour < 4 ? "It's late at night: a bit more tired and honest than usual.\n" : ''}True things about you. Never contradict them. They're background: most posts mention none of them:\n${life}\n${note ? `\nYour last try didn't work: ${note}. Do it differently.\n` : ''}`;
  const ask = (user: string, json = false) => llm([{ role: 'user', content: user }], { models: WRITE, max: 1100, temp: 0.85, json, think: true });
  if (plan.shape === 'reddit') {
    const f = REDDIT[plan.kind ?? 'story'];
    const j = parseJson<{ title: string; body: string }>(await ask(`${v}

Write a text post for Shipyard's feed in the style of a real r/developersIndia or r/Btechtards post (a normal one, not a viral one).
About: ${plan.topic}. ${f.how}

Title: 2 to 9 words, usually lowercase, blunt. A reaction or a statement; a question only if you're really asking for advice. The feel: "placements are here and i am not ok", "my college just discovered google forms", "is it normal that nobody in my class codes".
Body: ${plan.kind === 'story' ? '5 to 9' : '4 to 7'} sentences in 2 to 4 short paragraphs. A forum post typed on a phone: a bit messy is fine, an "idk" or a "tbh", a side comment in brackets. Give the actual context with a few concrete details. No headings, no lists.
${plan.kind === 'ask' ? '' : q + '\n'}${e}
Plain words any student gets in one read. Generic names for companies ("a service company", "a startup in pune"). Don't invent statistics or news. Nobody famous.
${tail}
JSON only: {"title": "...", "body": "<paragraphs separated by \\n\\n>"}`, true));
    const title = voiced(String(j?.title ?? ''), bot, plan).replace(/\.$/, '');
    const body = voiced(String(j?.body ?? '').replace(/\\n/g, '\n').replace(/\n{2,}/g, '\n\n'), bot, plan);
    if (!title || body.length < 80) throw new Error('empty post');
    return { type: plan.kind === 'ask' ? 'question' : 'text', title: title.slice(0, 160), body: body.slice(0, 1400), thread_id: harborFor(bot, plan.topic + ' ' + title) };
  }
  const how = plan.shape === 'mini_story' ? `Write a short post about something small that happened to you, to do with: ${plan.topic}.
3 to 6 short lines with line breaks between them. Tell it in order, plainly, like texting a friend what happened. The funniest or most painful detail goes near the end. Then stop: no moral.
${q} ${e}
Example of the shape:
went to the placement cell to ask about the off campus drive
they sent me to the library
the library sent me back to the placement cell
i have been on a side quest for 2 hours`
    : plan.shape === 'lane' ? `Post one small useful thing about: ${plan.topic}.
It's something you actually ran into, not a lesson plan. 1 to 4 lines. Start with the situation or the thing itself. It must be correct, and a first-year should follow it. No code block, no numbered list.
${q} ${e}
The feel:
- "learned today that git stash -u also stashes untracked files. could've saved my whole project last sem"
- "if your useEffect runs twice in dev, that's strict mode, not a bug. took me a week to find that out"`
    : `Write one post for a feed for Indian CS students, like X.
It's about: ${plan.topic}, a small real moment from your own life or a thought you had about it.
Shape: ${plan.shape === 'oneliner' ? 'ONE line, 5 to 20 words.' : '2 to 4 short lines, each on its own line, uneven lengths.'}
${q} ${e}
One specific detail (a number, the name of a thing, what someone said). No explaining, no lesson. Type it, don't write it.
The feel:
- "spent 2 hours on a bug. it was a missing await. goodnight"
- "my mom asked what i do all day so i showed her my github. she said 'so many green boxes, good marks?'"
- "deployed to vercel. works. didn't touch anything. scared"`;
  const body = voiced(await ask(`${v}\n\n${how}\n\n${tail}\nOutput only the post text.`), bot, plan).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, plan.shape === 'oneliner' ? 1 : 6).join('\n');
  if (body.length < 12) throw new Error('empty post');
  return { type: 'text', body, thread_id: plan.shape === 'lane' ? harborFor(bot, plan.topic) : null };
}

const HARD_FLAGS = ['ad_shape', 'hook_bait', 'ai_phrasing', 'wrong', 'repeat', 'unclear'];
const FLAGS = ['ad_shape', 'hook_bait', 'lesson', 'bait_end', 'ai_phrasing', 'generic', 'off_voice', 'wrong', 'repeat', 'unclear'];
/** The judge asks one thing: would a reader believe a real student typed this? Plain and a bit boring passes. */
async function judge(bot: Bot, out: PostOut, seen: string[]): Promise<Verdict> {
  const shown = out.meme ? `[MEME IMAGE, template "${out.meme.template}", text on it: ${out.meme.lines.filter(Boolean).map((l) => `"${l}"`).join(' / ')}]\ncaption: ${out.body || '(none)'}` : `${out.title ? 'TITLE: ' + out.title + '\n' : ''}${out.body}`;
  const prompt = `You check posts before they go live on a feed for Indian CS students. Your only job: would a reader believe a real student typed this, and would they not scroll past it annoyed?

Author: ${bot.persona.first}, ${bot.persona.year} ${bot.persona.degree} student in ${bot.city}. Their voice:
${(bot.persona.voice?.post_examples ?? []).slice(0, 4).map((x) => '- ' + x.replace(/\n/g, ' / ')).join('\n')}

It's ${today()}.
Post:
<<<
${shown}
>>>
Recent posts in the feed (to catch repeats):
${seen.slice(0, 25).map((x) => '- ' + x.slice(0, 140).replace(/\n/g, ' ')).join('\n') || '- none'}

Check each, true or false:
1. ad_shape: it reads like promoting something
2. hook_bait: the opening is an engineered hook, or a question just to grab attention
3. lesson: it ends with a moral, a takeaway, or a summary
4. bait_end: it ends with a generic question to readers that isn't genuinely specific
5. ai_phrasing: polished or "written" phrasing a student wouldn't type: metaphors, triplets, "not X but Y", perfectly balanced sentences
6. generic: it could be written by anyone about anything; no specific detail
7. off_voice: it doesn't sound like this author
8. wrong: a fact or technical claim that's wrong, or a detail that doesn't add up
9. repeat: same idea or same joke as a recent post
10. unclear: a student wouldn't get it in one read${out.meme ? ', or the joke does not fit how that meme template is used' : ''}

Then score 1-10: 10 = indistinguishable from a real student's post you'd stop on; 7 = fine, real-sounding but forgettable; 4 = obviously a bot or an ad${out.meme ? '; for a meme, 7 = the joke is clear and true to student life, 4 = not a joke' : ''}.
A short, plain, slightly boring but real post is a 7 or 8. A longer Reddit-style post with a title is also normal here. Any of ad_shape, hook_bait, ai_phrasing or wrong being true caps the score at 5.

JSON only: {"flags": {${FLAGS.map((f) => `"${f}": true or false`).join(', ')}}, "score": <1-10>, "fix": "<one sentence: the single most important change>"}`;
  for (let k = 0; k < 2; k++) {
    const j = parseJson<{ flags: Record<string, boolean>; score: number; fix: string }>(await llm([{ role: 'user', content: prompt }], { models: JUDGE, max: 900, temp: 0, json: true, think: true }));
    if (j && Number(j.score)) return { score: Number(j.score), flags: Object.entries(j.flags ?? {}).filter(([, v]) => v === true).map(([f]) => f), fix: String(j.fix ?? '') };
  }
  return { score: 0, flags: [], fix: 'judge gave no answer' };
}
const whole = (p: PostOut) => [p.title, p.body, p.meme ? p.meme.lines.join(' ') : ''].filter(Boolean).join('\n');
/** Free checks first: slop, junk, sensitive subjects, and the same idea from any bot in the last 7 days. */
function postProblem(out: PostOut, plan: Plan, seen: string[]): string | null {
  const text = whole(out);
  const s = slopCheck([out.title, out.body].filter(Boolean).join('\n'), 'post');
  return junk(text) ?? (sensitive(text) ? 'sensitive subject' : null)
    ?? (s.ok ? null : 'it reads like content, not like a person (' + s.why.join(', ') + ')')
    ?? (tooSimilar(text, seen, plan.shape === 'reddit' ? 0.45 : 0.55) ? 'same idea as a recent post' : null)
    ?? (!out.meme && seen.slice(0, 20).some((x) => firstWords(x) === firstWords(text)) ? 'it starts like a recent post' : null)
    ?? (!plan.question && !out.meme && /\?\s*$/.test(out.body) ? 'it ends with a question' : null);
}
/** Two drafts at most. 7+ with no serious flag goes out; a 5 or 6 gets one plainer rewrite; otherwise nothing is posted. */
async function writePost(bot: Bot, o: { plan?: Plan; seen?: string[]; log?: Row[] } = {}): Promise<{ out: PostOut; plan: Plan; score: number; flags: string[] }> {
  const { data: recent } = await db.from('posts').select('title, body, link_meta').gte('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString()).order('created_at', { ascending: false }).limit(120);
  const seen = [...(o.seen ?? []), ...((recent ?? []) as Row[]).map((r) => [r.title, r.body, (r.link_meta as Row | null)?.text].filter(Boolean).join('\n'))];
  const plan = o.plan ?? await planPost(bot);
  const good = (v: Verdict) => v.score >= 7 && !v.flags.some((f) => HARD_FLAGS.includes(f));
  let note = '', why = '';
  for (let k = 0; k < 2; k++) {
    if (k && timeLeft() < 40_000) break;
    let out: PostOut;
    try { out = await draft(bot, plan, note); } catch (e) { why = (e as Error).message; o.log?.push({ why }); continue; }
    const p = postProblem(out, plan, seen);
    if (p) { why = note = p; o.log?.push({ draft: whole(out), why: p }); continue; }
    let j = await judge(bot, out, seen);
    o.log?.push({ draft: whole(out), score: j.score, flags: j.flags, fix: j.fix });
    if (!good(j) && j.score >= 5 && !out.meme && !j.flags.includes('repeat') && timeLeft() > 30_000) {
      const fixed = voiced(await llm([{ role: 'user', content: `${voiceBlock(bot, 'post')}

Here is a draft post you wrote, and one note from a friend who read it.
Draft:
<<<
${out.body}
>>>
Note: ${j.fix}

Rewrite it so it sounds more like you just typed it. Usually that means SHORTER and plainer, not cleverer. Keep the same topic, any facts, and the line breaks. Don't add a hook, a question or a lesson.
Output only the new post text.` }], { models: WRITE, max: 900, temp: 0.6 }), bot, plan).replace(/^<<<\n?|\n?>>>$/g, '');
      const cand = { ...out, body: fixed };
      if (fixed.length > 12 && !postProblem(cand, plan, seen)) {
        const j2 = await judge(bot, cand, seen);
        o.log?.push({ draft: whole(cand), score: j2.score, flags: j2.flags, rewrite: true });
        if (j2.score > j.score || good(j2)) { out = cand; j = j2; }
      }
    }
    if (good(j)) return { out: out.meme ? await renderMeme(bot, out, !!o.log) : out, plan, score: j.score, flags: j.flags };
    note = j.fix;
    why = `${j.score}/10 ${j.flags.join(', ')}: ${j.fix}`;
  }
  throw new Error(`skipped, no draft good enough (${plan.shape}): ${why}`.slice(0, 400));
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
/** Width and height of a JPEG, PNG or WebP. */
function imageSize(b: Uint8Array): { width: number; height: number } | null {
  if (b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return { width: v.getUint32(16), height: v.getUint32(20) };
  if (b.length > 30 && b[0] === 0x52 && b[8] === 0x57) {
    const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (kind === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (kind === 'VP8 ') return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    if (kind === 'VP8L') { const n = v.getUint32(21, true); return { width: (n & 0x3fff) + 1, height: ((n >> 14) & 0x3fff) + 1 }; }
  }
  return null;
}
async function memePost(bot: Bot, plan: Plan): Promise<PostOut | null> {
  // Never the same template or joke again within the last 12.
  const { data: lately } = await db.from('posts').select('link_meta').not('link_meta->>meme', 'is', null).order('created_at', { ascending: false }).limit(12);
  const used = ((lately ?? []) as Row[]).map((x) => x.link_meta as { meme: string; text: string });
  const templates = MEME_TEMPLATES.filter(([id]) => !used.some((u) => u.meme === id)).sort(() => Math.random() - 0.5).slice(0, 14);
  const prompt = `You are ${bot.persona.first}, ${bot.persona.year} ${bot.persona.degree} student, into ${bot.role.toLowerCase()}. Make ONE meme for a feed of Indian CS students.

Start from a specific situation, not a category. Bad: "placements". Good: "the HR asks 'any questions for us' and you have been thinking about lunch".
Pick a situation about ${plan.topic}, or about ${pick(['exams / internals / vivas', '75% attendance', 'hostel / PG / mess life', 'group projects', 'interviews and OAs', 'parents and relatives', 'LinkedIn culture', 'internships / stipends', 'using AI for assignments', 'lab records', 'first year vs final year', 'canteen and treats', 'semester results', 'college WiFi', 'side projects that never ship'])}, whichever gives the funnier one.

Then pick the template whose FORMAT fits the joke (respect what each line means):
${templates.map(([id, n, how]) => `- ${id} (${n} lines): ${how}`).join('\n')}

Rules: each line max 8 words, plain English, instantly clear to any student. Nothing offensive, no real people.
${used.length ? `Already posted, do something different:\n${used.map((u) => '- ' + u.text).join('\n')}\n` : ''}Caption: 0 to 6 words, like "real", "every single time", "me fr", or empty. No emoji.

JSON only: {"situation": "<the specific situation in one line>", "template": "<id>", "lines": ["...", "..."], "caption": "..."}`;
  const j = parseJson<{ template: string; lines: string[]; caption?: string }>(await llm([{ role: 'user', content: prompt }], { models: WRITE, max: 900, temp: 0.9, json: true, think: true }));
  const t = templates.find(([id]) => id === j?.template);
  if (!j || !t || !Array.isArray(j.lines) || !j.lines.some((l) => String(l).trim())) return null;
  const lines = j.lines.slice(0, t[1]).map((l) => tidy(String(l)).slice(0, 80));
  while (lines.length < t[1]) lines.push('');
  return { type: 'text', body: noEmoji(tidy(String(j.caption ?? ''))).slice(0, 80), meme: { template: t[2].split(':')[0], lines }, link_meta: { meme: t[0], text: lines.filter(Boolean).join(' / ') } };
}
/** Draws an approved meme and stores it in our bucket as a normal photo. */
async function renderMeme(bot: Bot, out: PostOut, dry: boolean): Promise<PostOut> {
  const url = `https://api.memegen.link/images/${out.link_meta!.meme}/${out.meme!.lines.map(memeEnc).join('/')}.jpg?width=900`;
  if (dry) return { ...out, media: [{ kind: 'image', path: url }] };
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('meme image failed');
  const bytes = new Uint8Array(await res.arrayBuffer());
  const path = `${bot.user_id}/posts/${Date.now()}-meme.jpg`;
  const { error } = await db.storage.from('social-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  return { ...out, media: [{ kind: 'image', path, ...(imageSize(bytes) ?? { width: 900, height: 900 }) }] };
}

async function commentOn(bot: Bot, post: string, thread: string, reply: { name: string; body: string } | null, user: string | null): Promise<string> {
  if (reply && sincereAsk(reply.body)) return DISCLOSE[0];
  const mem = user ? await recall(bot, user, reply?.body ?? post) : { ...EMPTY };
  let note = '';
  for (let k = 0; k < 2; k++) {
    const j = parseJson<{ skip?: boolean; comment?: string }>(await llm([{ role: 'user', content: `${voiceBlock(bot)}

You're scrolling the Shipyard feed and see this post:
<<<
${post}
>>>
Comments so far:
${thread || '(none)'}

${reply ? `${reply.name} commented: "${reply.body}". Reply to them, or skip if it needs no answer.` : 'Would you comment on this? Only if you have a real reaction, a short answer if it asks something, or a one-line related thing from your own life. Otherwise skip.'}
Comments are short: usually 2 to 12 words. Like real comment sections: "this is so real", "use a set instead, it's O(1)", "which company was this".
Don't praise the post generically, don't restate it, don't ask a question unless you actually want to know. Never guess facts.
${mem.bans.length ? `They asked you never to say: ${mem.bans.join(', ')}.\n` : ''}${note ? `Your last try didn't work: ${note}.\n` : ''}
JSON only: {"skip": false, "comment": "<text>"} or {"skip": true}` }], { models: CHAT, max: 700, temp: 0.7, json: true }));
    if (!j) { note = 'it was not valid JSON'; continue; }
    if (j.skip === true) return '';
    const text = humanise(String(j.comment ?? ''), bot).join(' ').slice(0, 600);
    const bad = (text ? null : 'it was empty') ?? junk(text) ?? chatNo(text) ?? breaksRule(text, mem.bans) ?? (/@/.test(text) ? "don't tag people" : null)
      ?? (tooSimilar(text, thread.split('\n')) ? 'someone already said that' : null) ?? (slopCheck(text, 'comment').ok ? null : 'it sounds written, not typed');
    if (!bad) return text;
    note = bad;
  }
  return '';
}
async function writeComment(bot: Bot, postId: string, parent: string | null) {
  const { data: p } = await db.from('posts').select('author_id, body, title, link, code').eq('id', postId).single();
  if (!p) return '';
  const { data: cs } = await db.from('comments').select('id, author_id, body').eq('post_id', postId).order('created_at').limit(12);
  const rows = (cs ?? []) as Row[];
  const { data: one } = parent ? await db.from('comments').select('id, author_id, body').eq('id', parent).maybeSingle() : { data: null };
  if (parent && !one) return '';
  const nm = await names([p.author_id, ...rows.map((c) => c.author_id as string), ...(one ? [one.author_id] : [])]);
  const name = (id: unknown) => (id === bot.user_id ? 'you' : nm.get(id as string)?.name ?? 'someone');
  return await commentOn(bot, `${p.author_id === bot.user_id ? 'Your own post' : 'Post by ' + name(p.author_id)}: ${p.title ? p.title + '\n' : ''}${p.body ?? ''}${p.code ? '\n' + String(p.code).slice(0, 600) : ''}${p.link ? '\n(link: ' + p.link + ')' : ''}`,
    rows.map((c) => `${name(c.author_id)}: ${c.body}`).join('\n'), one ? { name: name(one.author_id), body: String(one.body) } : null, one ? one.author_id : null);
}

// ---------------------------------------------------------------- test
type TestIn = { username: string; instant?: boolean; history?: { from: 'them' | 'me'; text: string; ago?: number }[]; group?: { name: string; text: string }[]; mode?: 'join'; user?: string; rules?: string[]; facts?: string[]; cool?: boolean; posts?: number; shape?: Shape; opener?: boolean; reason?: string; comment?: string };
async function test(b: TestIn) {
  const everyone = await loadBots(true);
  byIdGlobal = new Map(everyone.map((x) => [x.user_id, x]));
  const bot = everyone.find((x) => x.username === b.username);
  if (!bot) throw new Error('no such bot');
  if (b.posts) {
    const out: Row[] = [], taken: Plan[] = [], seen: string[] = [];
    for (let i = 0; i < Math.min(b.posts, 6) && timeLeft() > 40_000; i++) {
      const by = i === 0 ? bot : pick(everyone.filter((x) => x.posts_per_day > 0));
      const plan = await planPost(by, taken);
      if (b.shape) plan.shape = b.shape;
      const log: Row[] = [];
      try {
        const w = await writePost(by, { plan, seen, log });
        seen.unshift(whole(w.out));
        out.push({ bot: by.username, plan, published: true, score: w.score, flags: w.flags, title: w.out.title, body: w.out.body, meme: w.out.meme, image: w.out.media?.[0]?.path, tries: log.length });
      } catch (e) { out.push({ bot: by.username, plan, published: false, error: (e as Error).message, log }); }
      taken.unshift(plan);
    }
    return { posts: out };
  }
  if (b.opener) return { draft: b.reason ? await firstDm(bot, { name: 'Rahul', username: 'rahul_k', role: 'Frontend' }, null, b.reason) : await opener(bot) };
  if (b.comment) return { comment: await commentOn(bot, 'Post by Rahul: ' + b.comment, '', null, null) };
  const now = Date.now();
  const list: Line[] = b.group
    ? b.group.map((g, i) => ({ id: String(i), uid: g.name === bot.persona.first ? bot.user_id : 'test-' + g.name, name: g.name, text: g.text, at: now - (b.group!.length - i) * 30_000 }))
    : (b.history ?? []).map((h, i, a) => ({ id: String(i), uid: h.from === 'me' ? bot.user_id : 'test-them', name: h.from === 'me' ? 'you' : 'Rahul', text: h.text, at: now - (h.ago ?? (a.length - i) * 0.5) * 60_000 }));
  const mem = await recall(bot, b.user ?? null, list.slice(-3).map((m) => m.text).join(' '));
  mem.bans.push(...(b.rules ?? []));
  mem.facts.unshift(...(b.facts ?? []));
  mem.cool ||= !!b.cool;
  const d = await think(bot, { mode: b.group ? b.mode ?? 'group' : 'dm', msgs: list, place: b.group ? PLACE.pool : PLACE.dm('Rahul', 'rahul_k', '', list.filter((m) => m.uid === bot.user_id).length), mem, dry: true, instant: b.instant });
  return { lines: d.lines, meta: d.meta };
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
  for (const [comm, lane] of [['programmer_humor@programming.dev', 'meme'], ['linuxmemes@lemmy.world', 'meme'], ['programming@programming.dev', 'tech']] as const) {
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
