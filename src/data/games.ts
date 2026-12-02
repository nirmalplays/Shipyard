// Daily game bank (docs/prd.md module 8, docs/ui-motion-spec.md "Daily mini games").
// Used by the database seed (answers go to the server-only game_answers table) and by demo mode.

export interface OutputPuzzle {
  id: string;
  lang: string;
  code: string;
  options: string[];
  answer: string; // index as string
}
export interface BugPuzzle {
  id: string;
  lang: string;
  lines: string[];
  hint: string;
  answer: string; // buggy line index as string
}

export const OUTPUT_BANK: OutputPuzzle[] = [
  { id: 'out-01', lang: 'js', code: "console.log(typeof null)", options: ['"null"', '"object"', '"undefined"', 'TypeError'], answer: '1' },
  { id: 'out-02', lang: 'js', code: "console.log([1, 2, 3].map(String).join('') + 1)", options: ['124', '1231', '7', 'NaN'], answer: '1' },
  { id: 'out-03', lang: 'js', code: "console.log(0.1 + 0.2 === 0.3)", options: ['true', 'false', 'undefined', 'NaN'], answer: '1' },
  { id: 'out-04', lang: 'py', code: "x = [1, 2, 3]\ny = x\ny.append(4)\nprint(len(x))", options: ['3', '4', 'Error', 'None'], answer: '1' },
  { id: 'out-05', lang: 'js', code: "let a = [3, 1, 10];\na.sort();\nconsole.log(a[0])", options: ['1', '3', '10', 'undefined'], answer: '0' },
  { id: 'out-06', lang: 'py', code: "print('ab' * 3 == 'ababab')", options: ['True', 'False', 'Error', 'ababab'], answer: '0' },
  { id: 'out-07', lang: 'js', code: "console.log('5' - 2 + '2')", options: ['32', '5', '52', 'NaN'], answer: '0' },
  { id: 'out-08', lang: 'js', code: "const o = { a: 1 };\nconst { a, b = a + 1 } = o;\nconsole.log(b)", options: ['undefined', '1', '2', 'TypeError'], answer: '2' },
  { id: 'out-09', lang: 'py', code: "print(sorted('dcba')[0])", options: ["'a'", "'d'", "['a']", 'Error'], answer: '0' },
  { id: 'out-10', lang: 'js', code: "console.log([...'hey'].reverse().join(''))", options: ['hey', 'yeh', 'h,e,y', 'Error'], answer: '1' },
];

export const BUG_BANK: BugPuzzle[] = [
  {
    id: 'bug-01',
    lang: 'js',
    hint: 'Should return the sum of the array.',
    lines: ['function sum(nums) {', '  let total = 0;', '  for (let i = 0; i <= nums.length; i++) {', '    total += nums[i];', '  }', '  return total;', '}'],
    answer: '2',
  },
  {
    id: 'bug-02',
    lang: 'js',
    hint: 'Should only fetch when the user id changes.',
    lines: ['useEffect(() => {', '  fetchUser(id).then(setUser);', '}, [user]);'],
    answer: '2',
  },
  {
    id: 'bug-03',
    lang: 'py',
    hint: 'Should return True if the word is a palindrome.',
    lines: ['def is_pal(word):', '    w = word.lower()', '    return w == w[::1]'],
    answer: '2',
  },
  {
    id: 'bug-04',
    lang: 'js',
    hint: 'Should wait for every request to finish.',
    lines: ['async function loadAll(ids) {', '  const out = [];', '  ids.forEach(async (id) => {', '    out.push(await get(id));', '  });', '  return out;', '}'],
    answer: '2',
  },
  {
    id: 'bug-05',
    lang: 'js',
    hint: 'Should copy the object without changing the original.',
    lines: ['function withName(user, name) {', '  const copy = user;', '  copy.name = name;', '  return copy;', '}'],
    answer: '1',
  },
  {
    id: 'bug-06',
    lang: 'py',
    hint: 'Each call should start with an empty list.',
    lines: ['def add(item, items=[]):', '    items.append(item)', '    return items'],
    answer: '0',
  },
  {
    id: 'bug-07',
    lang: 'js',
    hint: 'Should compare the values, not just loosely.',
    lines: ['function isZero(x) {', '  if (x == 0) return true;', '  return false;', '}', "isZero('') // should be false"],
    answer: '1',
  },
  {
    id: 'bug-08',
    lang: 'sql',
    hint: 'Should count users per city.',
    lines: ['SELECT city, COUNT(*)', 'FROM users', 'WHERE COUNT(*) > 0', 'GROUP BY city;'],
    answer: '2',
  },
];

/** Stackle: 5-letter tech words. */
export const STACKLE_WORDS = [
  'REACT', 'ARRAY', 'CACHE', 'QUERY', 'STACK', 'MUTEX', 'DEBUG', 'ASYNC', 'CLASS', 'PROXY',
  'TOKEN', 'REGEX', 'SCOPE', 'FETCH', 'MERGE', 'ROUTE', 'HOOKS', 'STATE', 'PROPS', 'NODES',
  'LINUX', 'SHELL', 'PARSE', 'BYTES', 'FLOAT', 'TUPLE', 'YIELD', 'AWAIT', 'CONST', 'SWIFT',
  'GRAPH', 'HEAPS', 'QUEUE', 'INDEX', 'LOGIC', 'PIXEL', 'FRAME', 'FLASK', 'REDIS', 'NGINX',
  'CLOUD', 'BUILD', 'PATCH', 'CLONE', 'OAUTH', 'SLICE', 'LOOPS', 'MODEL', 'ERROR', 'VALUE',
];

/** Same puzzle for everyone today: rotate by days since 2026-01-01 in IST. */
export function dayIndex(now = Date.now()) {
  const ist = new Date(now + 5.5 * 3600_000);
  const start = Date.UTC(2026, 0, 1);
  return Math.floor((Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - start) / 86_400_000);
}
export function todaysPuzzles(now = Date.now()) {
  const d = Math.max(0, dayIndex(now));
  return {
    output: OUTPUT_BANK[d % OUTPUT_BANK.length],
    bug: BUG_BANK[d % BUG_BANK.length],
    stackle: STACKLE_WORDS[d % STACKLE_WORDS.length],
  };
}

/** Wordle-style marks: g = right spot, y = in the word, x = not in the word. */
export function scoreStackle(guess: string, answer: string) {
  const g = guess.toUpperCase();
  const a = answer.toUpperCase();
  const res = ['x', 'x', 'x', 'x', 'x'];
  const pool: string[] = [];
  for (let i = 0; i < 5; i++) {
    if (g[i] === a[i]) res[i] = 'g';
    else pool.push(a[i]);
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'g') continue;
    const k = pool.indexOf(g[i]);
    if (k >= 0) {
      res[i] = 'y';
      pool.splice(k, 1);
    }
  }
  return res.join('');
}

export function pointsFor(solved: boolean, seconds: number) {
  if (!solved || seconds < 3) return 0;
  return 10 + Math.max(0, 10 - Math.floor(seconds / 15));
}
