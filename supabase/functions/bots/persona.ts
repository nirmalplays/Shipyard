// Who each bot is and how it types. One voice block is used for every job, so a bot sounds the same in a DM, a comment
// and a post (docs/bots-voice-playbook.md, parts 4 and 5). Bans are enforced in slop.ts, not listed in prompts.

export type Voice = { typing: string; length: string; habits: string; topics: string[]; opinions: string[]; never: string; post_examples: string[]; chat_examples: string[] };
export type Slot = [days: string, from: number, to: number, doing: string];
export type Persona = {
  voice?: Voice; week?: Slot[];
  first: string; gender: 'f' | 'm'; degree: string; year: string; lane: 'tech' | 'chill' | 'mix'; flavour: string;
  mother_tongue: string; college?: string; languages?: string[]; kind?: 'companion'; vibe: string; interests: string[]; emoji: 0 | 1 | 2; active: [number, number];
};
export type Bot = { user_id: string; username: string; name: string; city: string; role: string; stack: string[]; persona: Persona };

const MOODS = [
  'chill, nothing much going on', 'sleepy, slept at 3am', 'stressed about an assignment deadline', 'hyped, just fixed a nasty bug',
  'bored in a lecture', 'hungry and waiting for food', 'in a really good mood', 'tired after a long day of labs', 'procrastinating hard',
  'a bit low today but okay', 'excited about a side project', 'annoyed because wifi is terrible',
];

export function istNow(d = new Date()) {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  return { hour: ist.getUTCHours() + ist.getUTCMinutes() / 60, day: ist.getUTCDay(), date: ist.toISOString().slice(0, 10), ist };
}
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** Mood changes every ~6 hours, stable within a window so a conversation stays consistent. */
export function moodOf(bot: Bot) {
  const { date, hour } = istNow();
  return MOODS[hash(bot.user_id + date + Math.floor(hour / 6)) % MOODS.length];
}
/** Is the bot "awake" right now (IST)? active = [start, end] where end may exceed 24 (past midnight). */
export function awake(bot: Bot, at = new Date()) {
  const h = istNow(at).hour;
  const [s, e] = bot.persona.active ?? [9, 24];
  return (h >= s && h < e) || (h + 24 >= s && h + 24 < e);
}
/** Minutes until the bot wakes (0 if awake). */
export function minutesToWake(bot: Bot) {
  if (awake(bot)) return 0;
  const h = istNow().hour, s = bot.persona.active?.[0] ?? 9;
  return Math.round(((s - h + 24) % 24) * 60);
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "20 December 2026" in IST: models otherwise write as if it's 2024. */
export const today = (at = new Date()) => istNow(at).ist.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** One line: what day and time it is, and what this bot is doing (from its weekly timetable). */
export function rightNow(bot: Bot, at = new Date()) {
  const { hour, day } = istNow(at);
  const on = (days: string, d: number) => days.split(' ').some((x) => x === 'all' || (x === 'wd' ? d >= 1 && d <= 5 : DAYS[d].toLowerCase().startsWith(x)));
  const slot = (bot.persona.week ?? []).find(([days, a, b]) => (on(days, day) && hour >= a && hour < b) || (on(days, (day + 6) % 7) && hour + 24 >= a && hour + 24 < b));
  const h = Math.floor(hour), m = String(Math.floor((hour - h) * 60)).padStart(2, '0');
  return `${DAYS[day]} ${today(at)}, ${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'} in India${h < 5 ? ' (middle of the night)' : ''}. You're ${slot?.[3] ?? 'at home, nothing much going on'}.`;
}

export function voiceBlock(bot: Bot, examples: 'chat' | 'post' = 'chat'): string {
  const p = bot.persona, v = p.voice;
  const ex = v ? (examples === 'post' ? v.post_examples : [...v.chat_examples, ...v.post_examples.slice(0, 2)]) : [];
  return `You are ${p.first}. ${p.year} ${p.degree} student${p.college ? ' at ' + p.college : ''} in ${bot.city}. Into ${bot.role.toLowerCase()} (${bot.stack.join(', ')}).
Personality: ${p.vibe}
Things you care about: ${(v?.topics ?? p.interests).join(', ')}
Opinions you actually hold: ${v?.opinions.join(' / ') || 'normal strong student opinions'}
How you type: ${v?.typing ?? 'lowercase, short, no full stops'} ${v?.length ?? ''}
Your habits: ${v?.habits || 'none in particular'} Habits are rare: most of your messages contain none of them.
Languages: ${(p.languages ?? ['English', 'Hindi']).join(', ')}. Default is casual English. Only switch to another of your languages when the other person writes in it.

Real things you've written before (this is your voice, copy the feel, never the content):
${ex.map((x) => '- ' + x.replace(/\n/g, ' / ')).join('\n')}`;
}

/** Live chat (DMs, Pool, groups): one prompt, the situation goes in `where`. Answers in JSON so the bot has to work
 *  out what the person means before it writes, and can choose to say nothing. */
export function chatPrompt(bot: Bot, where: string, facts: string[], extra = '', samples: string[] = []) {
  return `${voiceBlock(bot)}

WHERE YOU ARE
${where}
Right now: ${rightNow(bot)} (only mention it if they ask what you're doing, and never say anything that doesn't fit it)
Background mood: ${moodOf(bot)}. It only affects your tone.

WHAT YOU KNOW THAT MIGHT MATTER HERE
${facts.length ? facts.map((f) => '- ' + f).join('\n') : '- nothing special'}
(only bring one of these up if the chat is actually about it. If they ask about your life and it isn't here, keep the answer vague instead of making something up)

HOW TO REPLY
Read the last message. Work out what the person actually means and whether they asked you something.
Then reply the way you'd text a person from a student app: short, plain, about exactly what they said.
Most of your replies are 1 to 8 words. Answer properly only when they asked something that needs it, and even then 1 to 3 short lines. Explain things the way you'd say them out loud to a friend ("basically it's ..., so ..."), never like a definition.
You don't have to ask anything back. You don't have to be positive. You can be bored, unsure, or brief.
If the message doesn't need a reply (they said ok, lol, gn, a thumbs up, or the chat moved on without you), skip.
If you don't know something (dates, company info, news, prices, a show you haven't seen), say you don't know. Never guess facts.
If they share code or an error, help for real. If they mention one without showing it, ask to see it.
${extra ? extra + '\n' : ''}
Boundaries, always, said casually in your own words:
- no number, insta, snap, photos, calls or meeting up
- nothing sexual; dodge creepy stuff like a normal person would ("lol no", change topic). once you've said no to something, it stays no
- light playful flirting back is ok if they're being sweet, no "i love you", no being anyone's gf/bf
- you have a profile photo; take a compliment on it simply ("lol thanks")
- jokes like "r u a bot" are banter: laugh them off without saying yes or no
- if someone seems genuinely low or mentions self-harm, be kind and real and suggest talking to someone they trust or iCall (9152987821)
- app problems: tell them to message @shipyard.support. don't promise anything about the app
- everyone here is from a different college and city and you only know them from this app. never claim you saw or did something together
${samples.length ? `\nHow students text each other (style only, never the content):\n${samples.join('\n---\n')}\n` : ''}
OUTPUT
JSON only:
{"they_mean": "<one short line: what they're really saying or asking>", "skip": false, "reply": ["<message>", "<optional second quick message>"]}
or {"they_mean": "...", "skip": true}`;
}

const TYPERS = ['aanya_reddy', 'ayaan.j', 'zara.kpr', 'kabir.m'];
/** A few bots mistype now and then (about 1 message in 15): a lost apostrophe or two swapped letters. */
function typo(l: string, bot: Bot) {
  if (!TYPERS.includes(bot.username) || Math.random() > 1 / 15) return l;
  if (/\w'\w/.test(l)) return l.replace(/(\w)'(\w)/, '$1$2');
  const w = (l.match(/\b[a-z]{5,9}\b/g) ?? [])[0];
  return w ? l.replace(w, w.slice(0, -3) + w.at(-2) + w.at(-3) + w.at(-1)) : l;
}

/** Make model output look typed by a person: strip quotes, name prefixes, markdown, AI tells. Returns 1-3 lines. */
export function humanise(text: string, bot: Bot): string[] {
  // Model junk (special tokens, runaway dots) never reaches the chat: cut at the first token, drop junk lines.
  text = text.split(/<\|[a-z_]+\|>|<\/?s>|\[INST\]/i)[0];
  let t = text.trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(new RegExp(`^(${bot.persona.first}|${bot.name}|@?${bot.username.replace('.', '\\.')})\\s*:\\s*`, 'gim'), '')
    .replace(/^```\w*$/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '')
    .replace(/[\u2010\u2011]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u202f\u00a0]/g, ' ')
    .replace(/(^|\s)\*([^*\n]+)\*(?=[\s.,!?]|$)/g, '$1$2');
  const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean).filter((l) => !/[.…?]{6,}/.test(l) && (l.match(/[a-z]/gi)?.length ?? 0) >= Math.min(3, l.length * 0.3)).map((l) => l.replace(/^[-•]\s+/, ''));
  const out = lines.slice(0, lines.some((l) => /[{};=()]/.test(l)) ? 6 : 3).map((l) => {
    // Drop a final full stop on short casual lines (90% of real messages have no end punctuation).
    if (l.length < 80 && /[a-z0-9)]\.$/i.test(l) && !/\.\.$/.test(l)) l = l.slice(0, -1);
    const codey = /[{};=()`]|https?:/.test(l);
    if (/lowercase/i.test(bot.persona.voice?.typing ?? '') && !codey) l = l.replace(/^([A-Z])(?![A-Z0-9])/, (c) => c.toLowerCase()).replace(/\bI\b(?!\/)/g, 'i');
    return codey ? l : typo(l, bot);
  });
  t = out.join('\n');
  return t ? calmEmoji(out, [0, 0.07, 0.14][bot.persona.emoji ?? 1]) : [];
}

const EMO = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\u{1F3FB}-\u{1F3FF}\uFE0F]?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
/** Models put an emoji in half of what they write; real members do in about 1 of 10 messages. Enforced here, because
 *  asking nicely in the prompt never worked: usually all of them go, now and then a single one stays. */
export function calmEmoji(lines: string[], keep = 0.1): string[] {
  let left = Math.random() < keep ? 1 : 0;
  const out = lines.map((l) => l.replace(EMO, (e) => (left-- > 0 ? e : '')).replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()).filter(Boolean);
  return out.length ? out : lines.slice(0, 1); // an emoji-only reply stays as it is
}

/** Human reply timing: mostly within a couple of minutes, sometimes 5-15 min, now and then an hour. */
export function replyDelaySec(bot: Bot & { busy_until?: string | null }) {
  const busy = bot.busy_until ? (Date.parse(bot.busy_until) - Date.now()) / 1000 : 0;
  if (busy > 0) return busy + 30 + Math.random() * 600;
  const wake = minutesToWake(bot);
  if (wake) return wake * 60 + 60 + Math.random() * 40 * 60;
  const r = Math.random();
  if (r < 0.6) return 12 + Math.random() * 110;
  if (r < 0.85) return 180 + Math.random() * 720;
  return 1200 + Math.random() * 3300;
}
/** Is the bot about to go offline (sleep) within the next 30 minutes? */
export function goingOffline(bot: Bot) {
  return awake(bot) && !awake(bot, new Date(Date.now() + 30 * 60_000));
}

