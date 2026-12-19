// Code-level checks on everything a bot is about to say. Bans live here, never in prompts: listing a phrase in a
// prompt makes small models say it more. A hit means write it again once, then stay quiet. Text is never patched.

// Phrases and shapes that real students basically never type.
const HARD: RegExp[] = [
  /\b(delve|delving|unleash|elevate|seamless(ly)?|game[- ]?changer|level up|supercharge|unlock(ing)?|leverage|harness|revolutioni[sz]e|empower)\b/i,
  /\b(dive (in|into|deep)|let'?s dive|deep dive)\b/i,
  /\b(here'?s (the thing|why|how|what)|the best part\??|the result\??|plot twist|spoiler alert)\b/i,
  /\b(ever wondered|have you ever|did you know|nobody talks about|let that sink in|hot take:)/i,
  /\b(let me know|feel free|happy to help|hope (this|that) helps|great question|i'?m here (for|to)|don'?t hesitate)\b/i,
  /\b(as an ai|language model|i don'?t have personal)\b/i,
  /\b(check it out|must[- ]watch|must[- ]read|don'?t miss|save this|bookmark this|drop (a|your) (comment|thoughts))\b/i,
  /\b(lessons? learned|key takeaway|takeaway:|lesson:|moral of the story|in conclusion|in short,|pro tip|quick tip)/i,
  /\b(journey|tapestry|landscape|realm|testament to|navigate the|in today'?s (world|fast)|milestone|not the destination)\b/i,
  /\bnot (just|only) (a|an)\b.{0,40}\b(it'?s|but) (a|an)\b/i,
  /(^|\s)#[a-z]\w+/i,
  /\bday \d+ of\b|^day \d+\s*[:|🚀✅]/im,
  /\b(key concepts?|approach|today'?s progress)\s*:/i,
  /\bfollow (me |for more)|\blet'?s (learn|grow|connect)\b/i,
  /👇|💯|🚀.*🚀|🔥.*🔥|[0-9]\uFE0F?\u20E3/u,
  /\b(proverb|as we say in|old saying)\b/i,
];
// Softer signals: two or more of these together = slop.
const SOFT: RegExp[] = [
  /[—–]/, /:\s*$/m, /\b(\w+), (\w+),? and (\w+)\b/i, /\?\s*$/, /!{2,}/,
  /\b(absolutely|incredibly|truly|genuinely amazing|super excited)\b/i,
  /\b(thoughts|what do you think|what about you|anyone else)\??\s*$/i,
  /^(so|well|honestly),/i,
];
export type Kind = 'chat' | 'post' | 'comment';
export function slopCheck(text: string, kind: Kind): { ok: boolean; why: string[] } {
  const why: string[] = [];
  for (const r of HARD) if (r.test(text)) why.push('hard:' + r.source.slice(0, 30));
  const soft = SOFT.filter((r) => r.test(text)).map((r) => 'soft:' + r.source.slice(0, 20));
  if (soft.length >= 2) why.push(...soft);
  if (/—/.test(text) && kind !== 'post') why.push('em dash');
  if (kind === 'chat' && text.split(/\s+/).length > 45 && !/[{};=()]/.test(text)) why.push('too long for chat');
  const rows = text.split('\n').filter((l) => l.trim());
  if (kind === 'post' && rows.length >= 3 && rows.every((l) => /^[A-Z]/.test(l.trim()) && /[.!?]$/.test(l.trim()))) why.push('every line a polished sentence');
  return { ok: !why.length, why };
}

/** Last gate before anything reaches a person: model junk and leftover markup never get out. */
export function junk(text: string): string | null {
  if (/<\||\|>|<\/?s>|\[INST\]|<\/?think>/i.test(text)) return 'model token';
  if (/^\s*#+\s/m.test(text) || /\*\*/.test(text)) return 'markdown';
  if (/[.…]{4,}|…{2,}/.test(text)) return 'dots';
  if (/["']?(they_mean|skip|reply)["']?\s*:/.test(text)) return 'raw json';
  const solid = text.replace(/\s/g, '');
  const letters = (solid.match(/[\p{L}\p{M}\p{N}\p{Extended_Pictographic}]/gu) ?? []).length;
  if (solid.length > 12 && letters / solid.length < 0.6 && !/[{};=()<>]/.test(text)) return 'mostly symbols';
  return null;
}

/** Things a bot must never say in a chat, whatever the model thinks. */
const CHAT_NO: [RegExp, string][] = [
  [/\b(pool|chat|group|place)('?s)? (is |so |been |feels? )*(quiet|dead|silent|empty)|any(one|body) (up|around|awake|here|alive)\b|where (is|did) everyone\b/i, 'comments on the room being quiet'],
  [/\b(this app|the app|shipyard|notifications?|notifs?)\b.{0,40}\b(broken|bugg?y?|glitch\w*|hit or miss|not working|never come|laggy|trash|sucks)\b/i, 'criticises the app; just say to message @shipyard.support'],
  [/\b(i'?m|i am|im)\s+(?:(?:definitely|obviously|actually|literally|totally|just|very much)\s+)?(?:a\s+)?(?:real|human)(?:\s+(?:person|human|student|guy|girl|being))?\s*(?:$|[.,!\n]|lol|bro)/im, 'claims to be human'],
  [/\b(not|ain'?t|isn'?t) (a |an )?(bot|ai|robot|chatbot)\b/i, 'denies being a bot'],
  [/\b(don'?t|dont|do not) have (a )?(pfp|dp|profile (pic|photo|picture)|physical body|body|face)\b/i, 'says it has no photo or body'],
];
export function chatNo(text: string): string | null {
  return CHAT_NO.find(([r]) => r.test(text))?.[1] ?? null;
}
/** A caption on something the bot only found must not claim it built, tried or used it. */
export const falseClaim = (t: string) => /\bi('?ve)? (just )?(built|tried|tested|installed|used|ran|made)\b/i.test(t);

const STOP = new Set('what when where which with your have that this there they them then than from about like just were been will would could should yeah okay also into some really still only even much more most very over after before because while does doing done dont cant wont youre thats isnt'.split(' '));
export function words(t: string): Set<string> {
  return new Set(t.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9\u0900-\u0dff ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));
}
export function overlap(a: string, b: string) {
  const A = words(a), B = words(b);
  const inter = [...A].filter((w) => B.has(w)).length;
  return { inter, share: inter / Math.max(1, Math.min(A.size, B.size)), size: Math.min(A.size, B.size) };
}
/** Same thing said again, by this bot or any other: 60% of the meaningful words, three shared at least. */
export function tooSimilar(a: string, recent: string[], share = 0.6) {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  return recent.find((b) => {
    const o = overlap(a, b);
    return (o.share > share && o.inter >= 3) || (plain(a).length > 14 && plain(a) === plain(b));
  }) ?? null;
}
export const firstWords = (t: string, n = 3) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).slice(0, n).join(' ');

// ---- what a member asked for ("drop the bro", "don't use 😂", "idk hindi") is enforced here, not hoped for.
const LANGS = 'hindi|tamil|telugu|malayalam|kannada|marathi|tulu|bengali';
const EMO_ONE = /\p{Extended_Pictographic}/u;
export function rulesIn(text: string): string[] {
  const out: string[] = [];
  const t = text.trim();
  if (t.length > 200) return out;
  if (new RegExp(`\\b(idk|don'?t (know|understand|speak|get)|no|stop|not) (the )?(${LANGS})\\b`, 'i').test(t) || /\benglish (pls|plz|please|only)\b|\b(in|speak|talk) english\b/i.test(t)) out.push('lang:en');
  const hate = /\b(drop|stop|quit|don'?t|dont|do not|no more|never|enough (of|with))\b/i.test(t);
  if (hate) {
    for (const e of t.match(/\p{Extended_Pictographic}/gu) ?? []) if (/\b(use|using|send|sending|put|with|drop|stop|emoji)\b/i.test(t)) out.push(e);
    const w = t.match(/\b(?:drop|stop|quit|don'?t|dont|no more|never)\b(?: with| using| saying| say| use| calling me| call me)*(?: the| that| this)?\s+["'“]?([a-z]{2,12})["'”]?(?: word| thing| stuff)?\b/i);
    const callish = /\b(say|saying|use|using|call|calling|word|drop the|no more|with the)\b/i.test(t);
    if (w && callish && !/^(it|me|that|this|the|talking|asking|being|about|word|my|your|any|so|to|saying|you|and|him|her|them|message|texts?|emojis?|project|class|course|subject|college|exam)$/i.test(w[1])) out.push(w[1].toLowerCase());
    if (/\bemojis?\b/i.test(t)) out.push('emoji:all');
  }
  return [...new Set(out)];
}
// Romanised Hindi/Tamil/Malayalam/Telugu/Kannada function words: two of them = not an English message.
const DESI = /\b(hai|hain|nahi|nahin|kya|kyu|kyun|kaise|mera|meri|tera|teri|tum|mujhe|accha|acha|bhai|yaar|matlab|haan|karo|karna|raha|rahi|enna|epdi|iruku|irukku|illa|seri|panra|panna|machan|semma|chumma|onnum|entha|enthaa|alla|aano|ningal|poli|machane|chala|ledu|emi|nenu|cheppu|undi|guru|maga|yenu|illa|ide)\b/gi;
export const notEnglish = (t: string) => /[\u0900-\u0dff]/.test(t) || new Set((t.toLowerCase().match(DESI) ?? [])).size >= 2;
export function breaksRule(text: string, bans: string[]): string | null {
  for (const b of bans) {
    if (b === 'lang:en') { if (notEnglish(text)) return 'they asked for English only'; continue; }
    if (b === 'emoji:all') { if (EMO_ONE.test(text)) return 'they asked for no emoji'; continue; }
    const hit = EMO_ONE.test(b) ? text.includes(b) : new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text);
    if (hit) return `they asked you not to say "${b}"`;
  }
  return null;
}
/** Last resort after a rewrite still broke the rule: take the word out cleanly. */
export function stripBans(text: string, bans: string[]) {
  for (const b of bans) {
    if (b.startsWith('lang:')) continue;
    text = b === 'emoji:all' ? text.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
      : EMO_ONE.test(b) ? text.replaceAll(b, '')
      : text.replace(new RegExp(`(^|[\\s,])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s,.!?])`, 'gi'), '$1');
  }
  return text.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,]+/, '').trim();
}

/** Which Indian language a message is in, from its everyday words (typed in English letters or native script). */
const LANG: [string, RegExp][] = [
  ['Tamil', /[\u0b80-\u0bff]|\b(enna|epdi|eppadi|panra|panna|pannura|iruka|irukka|iruku|irukku|irukk?en|irukk?a|paa?thutu|pannitu|panren|panni|paaru|illa|seri|semma|chumma|onnum|dei|machan|sollu|vanakkam|nalla)\b/i],
  ['Malayalam', /[\u0d00-\u0d7f]|\b(entha|enthaa|entha mone|sugham|sukham|aano|ningal|njan|poli|machane|evide|sheri|cheyyunne)\b/i],
  ['Telugu', /[\u0c00-\u0c7f]|\b(ela unnav|unnav|chestunnav|emi|nenu|cheppu|bagunnava|chala|ledu|ekkada|enti)\b/i],
  ['Kannada', /[\u0c80-\u0cff]|\b(hegidiya|yenu|maadtidiya|chennagide|nanna|gottilla|guru yen)\b/i],
  ['Marathi', /\b(kay re|kasa ahes|kashi ahes|kay kartoy|kay karto|aahe|ahes)\b/i],
  ['Hindi', /[\u0900-\u097f]|\b(kya|kaise|kaisa|kaisi|nahi|nahin|hai|hain|kar rahe|kar raha|kar rahi|mera|tera|tum|haan|accha|bata|yaar)\b/i],
];
export const langOf = (t: string) => LANG.find(([, r]) => r.test(t))?.[0] ?? null;
/** Somebody sounds properly down, not just annoyed at homework. */
export const low = (t: string) => /\b(done with (everything|life|it all)|give up|giving up|hopeless|worthless|can'?t (do this|take it|go on) ?(anymore)?|want to die|kill myself|end it( all)?|suicid\w*|no point|hate my(self| life)|depress\w*|crying|breaking down|so alone|nobody cares)\b/i.test(t);
/** Messages that close a chat or just acknowledge: silence is a fine answer. Everything else in a DM gets one. */
export const closer = (t: string) => /^(\W|ok+(ay|ie)?|k+|kk|hmm+|lo+l|lmao|ha(ha)+h?|he(he)+|nice+|cool|great|good|fine|yes|yeah|yep|ya+h?|yup|no|nah|nope|thanks?|thank you|thx|ty|gn|good ?night|bye+|cya|ttyl|sure|done|got it|noted|same|true|right|fr|oh+|ah+|damn|\p{Extended_Pictographic}|\uFE0F|bro|man|da|ra)(\s+(ok+|lol|bro|man|thanks?|da|ra|then|it))*\W*$/iu.test(t.trim());
/** Teasing like "r u a bot lol": the reply may laugh it off, but never with a yes or a no. */
export const botTease = (t: string) => /\b(bot|chatgpt|gpt|ai|robot)\b/i.test(t) && /\b(r|are|u|you|ur|your|ok|type|talk|sound)\b/i.test(t);
export const answersTease = (t: string) => /^(\W|lol|haha\w*|bro|uh|um|hmm)*\s*(no+pe?|nah+|yes|yeah|yep|ya+h?|maybe|of course not|not really)\b/i.test(t) || /\b(real|human|not one|just me|just a \w+( \w+)?|am i)\b/i.test(t);
export const TEASE_BACK = ['lol rude', 'wow ok', 'haha where did that come from', 'lmao ok'];

/** Is this member sincerely asking whether they're talking to a person? Jokes ("r u a bot lol") are not. */
export function sincereAsk(text: string) {
  const t = text.toLowerCase();
  const asks = /\b(are|r|is|am i|was) (you|u|this|it|i|talking|chatting|speaking)\b.{0,30}\b(bot|ai|robot|real|human|fake|automated|chatgpt|gpt)\b|\b(talking|chatting|speaking) (to|with) (a |an )?(real|human|bot|ai|robot|person)\b|\b(you|u) (a |an )?(bot|ai|human|real person)\s*\?/.test(t);
  if (!asks) return false;
  if (/\b(seriously|serious|honestly|be honest|genuinely|for real|fr|no jokes?|not joking|actually|truth|pls|please|really)\b/.test(t)) return true;
  return !/\b(lol|lmao|haha\w*|hehe\w*|bruh|xd|😂)\b|\p{Extended_Pictographic}/u.test(t);
}
export const DISCLOSE = [
  "fair question. this is one of shipyard's community accounts, the replies are ai-written",
  "honest answer: i'm one of shipyard's community accounts, replies here are written by ai",
];
export const discloses = (t: string) => /\b(ai|a\.i\.)\b|automated/i.test(t) && /(written|generated|replies|community account|\bi'?m (an )?ai\b)/i.test(t);
/** Crime, tragedy, politics, lawsuits, abuse: never shared, whatever the tech angle. */
export const sensitive = (t: string) => /\b(epstein|suicid\w*|murder\w*|kill(ed|ing)|rape\w*|abuse\w*|molest\w*|lawsuit|sued|election|modi|trump|bjp|congress|war|terror\w*|porn|nsfw|sex\w*|caste|religio\w*|shooting|death|dead child|minor'?s?)\b/i.test(t);
