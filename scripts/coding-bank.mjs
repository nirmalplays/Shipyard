// Coding sheets content, written for Shipyard. Imported by scripts/import-coding.mjs.
// Runnable function problems carry a reference solution (ref, JavaScript). The importer runs it on every test's args
// to fill in the expected answers, so no expected value is typed by hand. ref never leaves this file.
// Link-out problems (link) are well-known practice problems on LeetCode, tracked with Solved / Revisit ticks.
//
// F(id, topic, title, difficulty, signature, statement, testArgs, ref, options)
//   signature: [entry, [[param, tsType], ...], returnTsType]   entry is camelCase (Python gets snake_case)
// L(id, topic, title, difficulty, leetcodeSlug, options)

export const SHEETS = [
  { id: 'dsa', title: 'DSA Interview Sheet', blurb: 'The patterns that come up in coding rounds, topic by topic. Solve most of them right here.', kind: 'dsa', sort: 1 },
  { id: 'python', title: 'Python', blurb: 'Strings, lists, dicts, comprehensions and classic Python tasks.', kind: 'practice', skill_topic: 'python', sort: 10, langs: ['python'] },
  { id: 'javascript', title: 'JavaScript', blurb: 'Arrays, objects, strings and the utility functions frontend rounds ask for.', kind: 'practice', skill_topic: 'js_basics', sort: 11, langs: ['javascript', 'typescript'] },
  { id: 'typescript', title: 'TypeScript', blurb: 'Typed data handling: records, unions, generics in practice.', kind: 'practice', skill_topic: 'typescript', sort: 12, langs: ['typescript'] },
  { id: 'async_js', title: 'Async JavaScript', blurb: 'Promises, async/await, retries, limits and ordering.', kind: 'practice', skill_topic: 'async_js', sort: 13, langs: ['javascript', 'typescript'] },
  { id: 'sql', title: 'SQL', blurb: 'Joins, grouping, subqueries and window functions on real little databases.', kind: 'practice', skill_topic: 'sql', sort: 14, langs: ['sql'] },
  { id: 'arrays', title: 'Arrays & Strings', blurb: 'Two pointers, sliding windows, prefix sums and hashing.', kind: 'practice', skill_topic: 'dsa_arrays', sort: 15, langs: ['python', 'javascript', 'typescript'] },
  { id: 'algorithms', title: 'Algorithms', blurb: 'Sorting, binary search, recursion, greedy and dynamic programming.', kind: 'practice', skill_topic: 'dsa_algo', sort: 16, langs: ['python', 'javascript', 'typescript'] },
  { id: 'graphs', title: 'Graphs & Trees', blurb: 'BFS, DFS, shortest paths, union-find and trees as arrays.', kind: 'practice', skill_topic: 'dsa_graphs', sort: 17, langs: ['python', 'javascript', 'typescript'] },
];

export const F = (id, topic, title, difficulty, sig, statement, args, ref, o = {}) => ({ type: 'fn', id, topic, title, difficulty, sig, statement, args, ref, ...o });
// Non-coding formats (see 0083_practice_kinds.sql).
// M: multiple choice. answer is the index of the right option.
export const M = (id, topic, title, difficulty, statement, options, answer, explanation, o = {}) => ({ type: 'mcq', id, topic, title, difficulty, statement, options, answer, explanation, ...o });
// T: typed answer (a command, an output). accept lists every answer that counts; compared ignoring case and extra spaces unless exact.
export const T = (id, topic, title, difficulty, statement, accept, explanation, o = {}) => ({ type: 'typed', id, topic, title, difficulty, statement, accept, explanation, ...o });
// W: HTML/CSS. checks are JS expressions run against the rendered page (doc = document, win = window), true = pass.
// ref is a correct answer, used by scripts/verify-web.mjs to prove the checks pass on it and fail on the starter.
export const W = (id, topic, title, difficulty, statement, starter, checks, ref, o = {}) => ({ type: 'web', id, topic, title, difficulty, statement, starter, checks, ref, ...o });
export const L = (id, topic, title, difficulty, slug, o = {}) => ({ type: 'link', id, topic, title, difficulty, url: `https://leetcode.com/problems/${slug}/`, ...o });

// ---------------------------------------------------------------- DSA
export const DSA = [
  // Basics
  F('digit-sum', 'Basics', 'Sum of digits', 'easy', ['digitSum', [['n', 'number']], 'number'],
    'Given a non-negative integer n, return the sum of its digits.\n\nExample: n = 4071 → 12', [[4071], [0], [9], [123456789], [1000]],
    (n) => String(n).split('').reduce((a, d) => a + +d, 0)),
  F('gcd', 'Basics', 'Greatest common divisor', 'easy', ['gcd', [['a', 'number'], ['b', 'number']], 'number'],
    'Return the greatest common divisor of two positive integers a and b.\n\nExample: a = 48, b = 18 → 6', [[48, 18], [7, 13], [100, 75], [1, 1], [270, 192]],
    (a, b) => { while (b) [a, b] = [b, a % b]; return a; }, { must_do: true }),
  F('is-prime', 'Basics', 'Is it prime?', 'easy', ['isPrime', [['n', 'number']], 'boolean'],
    'Return true if n is a prime number, otherwise false. n can be 0 or 1.\n\nExample: n = 29 → true', [[29], [1], [2], [0], [91], [97], [7919]],
    (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; }),
  F('fizzbuzz', 'Basics', 'FizzBuzz', 'easy', ['fizzBuzz', [['n', 'number']], 'string[]'],
    'Return a list of strings for 1..n: "Fizz" for multiples of 3, "Buzz" for multiples of 5, "FizzBuzz" for both, otherwise the number itself as a string.\n\nExample: n = 5 → ["1","2","Fizz","4","Buzz"]', [[5], [15], [1]],
    (n) => Array.from({ length: n }, (_, i) => { const k = i + 1; return k % 15 === 0 ? 'FizzBuzz' : k % 3 === 0 ? 'Fizz' : k % 5 === 0 ? 'Buzz' : String(k); })),
  F('palindrome-number', 'Basics', 'Palindrome number', 'easy', ['isPalindromeNumber', [['n', 'number']], 'boolean'],
    'Return true if the integer n reads the same forwards and backwards. Negative numbers are never palindromes.\n\nExample: n = 1221 → true', [[1221], [-121], [10], [0], [12321], [123]],
    (n) => n >= 0 && String(n) === String(n).split('').reverse().join('')),

  // Arrays
  F('two-sum', 'Arrays', 'Two sum', 'easy', ['twoSum', [['nums', 'number[]'], ['target', 'number']], 'number[]'],
    'Return the indices [i, j] (i < j) of the two numbers in nums that add up to target. There is exactly one answer.\n\nExample: nums = [2, 7, 11, 15], target = 9 → [0, 1]', [[[2, 7, 11, 15], 9], [[3, 2, 4], 6], [[3, 3], 6], [[-1, -2, -3, -4, -5], -8], [[1, 5, 9, 14], 23]],
    (nums, t) => { const m = new Map(); for (let i = 0; i < nums.length; i++) { if (m.has(t - nums[i])) return [m.get(t - nums[i]), i]; m.set(nums[i], i); } return []; },
    { must_do: true, hints: ['For each number, the partner you need is target - number.', 'A hash map from value to index finds the partner in O(1).'] }),
  F('max-subarray', 'Arrays', 'Maximum subarray sum', 'medium', ['maxSubarray', [['nums', 'number[]']], 'number'],
    'Return the largest sum of any non-empty contiguous part of nums.\n\nExample: nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4] → 6 (the part [4, -1, 2, 1])', [[[-2, 1, -3, 4, -1, 2, 1, -5, 4]], [[1]], [[5, 4, -1, 7, 8]], [[-3, -1, -2]], [[2, -1, 2, -1, 2]]],
    (nums) => { let best = nums[0], cur = 0; for (const x of nums) { cur = Math.max(x, cur + x); best = Math.max(best, cur); } return best; },
    { must_do: true, hints: ['Keep the best sum of a part that ends at the current position.', 'Either extend the previous part or start fresh at this number.'] }),
  F('best-time-stock', 'Arrays', 'Best time to buy and sell', 'easy', ['maxProfit', [['prices', 'number[]']], 'number'],
    'prices[i] is a share price on day i. Buy on one day and sell on a later day. Return the best profit, or 0 if no profit is possible.\n\nExample: prices = [7, 1, 5, 3, 6, 4] → 5', [[[7, 1, 5, 3, 6, 4]], [[7, 6, 4, 3, 1]], [[2, 4, 1]], [[3, 3, 5, 0, 0, 3, 1, 4]], [[1]]],
    (p) => { let lo = Infinity, best = 0; for (const x of p) { lo = Math.min(lo, x); best = Math.max(best, x - lo); } return best; }, { must_do: true }),
  F('move-zeroes', 'Arrays', 'Move zeroes to the end', 'easy', ['moveZeroes', [['nums', 'number[]']], 'number[]'],
    'Return nums with every 0 moved to the end, keeping the order of the other numbers.\n\nExample: [0, 1, 0, 3, 12] → [1, 3, 12, 0, 0]', [[[0, 1, 0, 3, 12]], [[0]], [[1, 2, 3]], [[0, 0, 1]], [[4, 0, 5, 0, 0, 6]]],
    (n) => [...n.filter((x) => x !== 0), ...n.filter((x) => x === 0)]),
  F('product-except-self', 'Arrays', 'Product of everything else', 'medium', ['productExceptSelf', [['nums', 'number[]']], 'number[]'],
    'Return an array where position i holds the product of every number in nums except nums[i]. Try it without division.\n\nExample: [1, 2, 3, 4] → [24, 12, 8, 6]', [[[1, 2, 3, 4]], [[-1, 1, 0, -3, 3]], [[2, 3]], [[5, 1, 1, 2]]],
    (n) => n.map((_, i) => n.reduce((a, x, j) => (j === i ? a : a * x), 1)).map((x) => (Object.is(x, -0) ? 0 : x)), { must_do: true, hints: ['Product of everything to the left times product of everything to the right.'] }),
  F('rotate-array', 'Arrays', 'Rotate an array', 'medium', ['rotate', [['nums', 'number[]'], ['k', 'number']], 'number[]'],
    'Return nums rotated to the right by k steps. k can be larger than the length.\n\nExample: nums = [1, 2, 3, 4, 5, 6, 7], k = 3 → [5, 6, 7, 1, 2, 3, 4]', [[[1, 2, 3, 4, 5, 6, 7], 3], [[-1, -100, 3, 99], 2], [[1, 2], 5], [[1], 0]],
    (n, k) => { const r = k % n.length; return [...n.slice(n.length - r), ...n.slice(0, n.length - r)]; }),
  F('majority-element', 'Arrays', 'Majority element', 'easy', ['majorityElement', [['nums', 'number[]']], 'number'],
    'One number appears more than half the time in nums. Return it.\n\nExample: [2, 2, 1, 1, 1, 2, 2] → 2', [[[3, 2, 3]], [[2, 2, 1, 1, 1, 2, 2]], [[1]], [[6, 5, 5]]],
    (n) => { let c = null, k = 0; for (const x of n) { if (k === 0) c = x; k += x === c ? 1 : -1; } return c; }),
  F('merge-sorted', 'Arrays', 'Merge two sorted arrays', 'easy', ['mergeSorted', [['a', 'number[]'], ['b', 'number[]']], 'number[]'],
    'a and b are sorted ascending. Return one sorted array with all their numbers.\n\nExample: a = [1, 4, 7], b = [2, 3, 9] → [1, 2, 3, 4, 7, 9]', [[[1, 4, 7], [2, 3, 9]], [[], [1]], [[1, 1], [1]], [[-5, 0], [-6, 10]]],
    (a, b) => [...a, ...b].sort((x, y) => x - y)),
  F('contains-duplicate', 'Arrays', 'Contains duplicate', 'easy', ['containsDuplicate', [['nums', 'number[]']], 'boolean'],
    'Return true if any value appears at least twice in nums.\n\nExample: [1, 2, 3, 1] → true', [[[1, 2, 3, 1]], [[1, 2, 3, 4]], [[]], [[1, 1, 1, 3, 3, 4, 3, 2, 4, 2]]],
    (n) => new Set(n).size !== n.length),
  L('trapping-rain-water', 'Arrays', 'Trapping rain water', 'hard', 'trapping-rain-water', { must_do: true }),
  L('next-permutation', 'Arrays', 'Next permutation', 'medium', 'next-permutation'),

  // Strings
  F('valid-anagram', 'Strings', 'Valid anagram', 'easy', ['isAnagram', [['s', 'string'], ['t', 'string']], 'boolean'],
    'Return true if t uses exactly the same letters as s, the same number of times.\n\nExample: s = "listen", t = "silent" → true', [['listen', 'silent'], ['rat', 'car'], ['a', 'ab'], ['', ''], ['anagram', 'nagaram']],
    (s, t) => s.split('').sort().join('') === t.split('').sort().join(''), { must_do: true }),
  F('reverse-words', 'Strings', 'Reverse the words', 'medium', ['reverseWords', [['s', 'string']], 'string'],
    'Return the words of s in reverse order, joined by single spaces. s may have extra spaces anywhere.\n\nExample: "  the sky  is blue " → "blue is sky the"', [['the sky is blue'], ['  hello world  '], ['a good   example'], ['one']],
    (s) => s.trim().split(/\s+/).reverse().join(' ')),
  F('longest-common-prefix', 'Strings', 'Longest common prefix', 'easy', ['longestCommonPrefix', [['strs', 'string[]']], 'string'],
    'Return the longest prefix shared by every string in strs, or "" if there is none.\n\nExample: ["flower", "flow", "flight"] → "fl"', [[['flower', 'flow', 'flight']], [['dog', 'racecar', 'car']], [['alone']], [['interview', 'internet', 'interval']]],
    (a) => { let p = a[0]; for (const s of a) while (!s.startsWith(p)) p = p.slice(0, -1); return p; }),
  F('valid-parentheses', 'Strings', 'Valid brackets', 'easy', ['isValid', [['s', 'string']], 'boolean'],
    's contains only ()[]{} characters. Return true if every bracket is closed by the same type, in the right order.\n\nExample: "([]{})" → true, "(]" → false', [['()'], ['()[]{}'], ['(]'], ['([)]'], ['{[]}'], ['(('], ['']],
    (s) => { const st = [], m = { ')': '(', ']': '[', '}': '{' }; for (const ch of s) { if (m[ch]) { if (st.pop() !== m[ch]) return false; } else st.push(ch); } return st.length === 0; }, { must_do: true }),
  F('first-unique-char', 'Strings', 'First unique character', 'easy', ['firstUniqChar', [['s', 'string']], 'number'],
    'Return the index of the first character that appears only once in s, or -1.\n\nExample: "loveleetcode" → 2', [['leetcode'], ['loveleetcode'], ['aabb'], ['z']],
    (s) => { for (let i = 0; i < s.length; i++) if (s.indexOf(s[i]) === s.lastIndexOf(s[i])) return i; return -1; }),
  F('valid-palindrome', 'Strings', 'Valid palindrome', 'easy', ['isPalindrome', [['s', 'string']], 'boolean'],
    'Ignoring case and every character that is not a letter or digit, return true if s reads the same both ways.\n\nExample: "A man, a plan, a canal: Panama" → true', [['A man, a plan, a canal: Panama'], ['race a car'], [' '], ['No lemon, no melon']],
    (s) => { const t = s.toLowerCase().replace(/[^a-z0-9]/g, ''); return t === t.split('').reverse().join(''); }),
  L('minimum-window-substring', 'Strings', 'Minimum window substring', 'hard', 'minimum-window-substring'),

  // Hashing
  F('group-anagrams', 'Hashing', 'Group anagrams', 'medium', ['groupAnagrams', [['strs', 'string[]']], 'string[][]'],
    'Group the words that are anagrams of each other. Inside each group, sort the words alphabetically. The groups can be in any order.\n\nExample: ["eat","tea","tan","ate","nat","bat"] → [["ate","eat","tea"],["nat","tan"],["bat"]]', [[['eat', 'tea', 'tan', 'ate', 'nat', 'bat']], [['']], [['a']], [['abc', 'bca', 'xyz', 'cab', 'zyx']]],
    (a) => { const m = new Map(); for (const w of a) { const k = w.split('').sort().join(''); m.set(k, [...(m.get(k) ?? []), w]); } return [...m.values()].map((g) => g.sort()); }, { unordered: true, must_do: true }),
  F('top-k-frequent', 'Hashing', 'Top K frequent numbers', 'medium', ['topKFrequent', [['nums', 'number[]'], ['k', 'number']], 'number[]'],
    'Return the k most frequent numbers, most frequent first. Break ties by the smaller number first.\n\nExample: nums = [1, 1, 1, 2, 2, 3], k = 2 → [1, 2]', [[[1, 1, 1, 2, 2, 3], 2], [[1], 1], [[4, 4, 5, 5, 6], 2], [[3, 0, 1, 0], 1]],
    (n, k) => { const m = new Map(); for (const x of n) m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, k).map((e) => e[0]); }),
  F('longest-consecutive', 'Hashing', 'Longest consecutive run', 'medium', ['longestConsecutive', [['nums', 'number[]']], 'number'],
    'Return the length of the longest run of consecutive integers you can make from nums (order in nums does not matter). Aim for O(n).\n\nExample: [100, 4, 200, 1, 3, 2] → 4 (1, 2, 3, 4)', [[[100, 4, 200, 1, 3, 2]], [[0, 3, 7, 2, 5, 8, 4, 6, 0, 1]], [[]], [[1, 2, 0, 1]]],
    (n) => { const s = new Set(n); let best = 0; for (const x of s) if (!s.has(x - 1)) { let y = x; while (s.has(y + 1)) y++; best = Math.max(best, y - x + 1); } return best; }),

  // Two pointers
  F('three-sum', 'Two Pointers', 'Three sum', 'medium', ['threeSum', [['nums', 'number[]']], 'number[][]'],
    'Return every distinct triplet [a, b, c] from nums with a + b + c = 0. Write each triplet in increasing order; the list can be in any order.\n\nExample: [-1, 0, 1, 2, -1, -4] → [[-1, -1, 2], [-1, 0, 1]]', [[[-1, 0, 1, 2, -1, -4]], [[0, 1, 1]], [[0, 0, 0]], [[-2, 0, 1, 1, 2]]],
    (n) => { const a = [...n].sort((x, y) => x - y), out = new Set(); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) for (let k = j + 1; k < a.length; k++) if (a[i] + a[j] + a[k] === 0) out.add(JSON.stringify([a[i], a[j], a[k]])); return [...out].map((x) => JSON.parse(x)); },
    { unordered: true, must_do: true, hints: ['Sort first. Fix one number, then use two pointers on the rest.'] }),
  F('container-most-water', 'Two Pointers', 'Container with most water', 'medium', ['maxArea', [['height', 'number[]']], 'number'],
    'height[i] is the height of a wall at position i. Pick two walls; the water between them is (distance) × (shorter wall). Return the most water possible.\n\nExample: [1, 8, 6, 2, 5, 4, 8, 3, 7] → 49', [[[1, 8, 6, 2, 5, 4, 8, 3, 7]], [[1, 1]], [[4, 3, 2, 1, 4]], [[1, 2, 1]]],
    (h) => { let b = 0; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) b = Math.max(b, (j - i) * Math.min(h[i], h[j])); return b; }),
  F('remove-duplicates-sorted', 'Two Pointers', 'Remove duplicates from a sorted array', 'easy', ['removeDuplicates', [['nums', 'number[]']], 'number[]'],
    'nums is sorted. Return the distinct values, still sorted.\n\nExample: [0, 0, 1, 1, 1, 2, 2, 3] → [0, 1, 2, 3]', [[[0, 0, 1, 1, 1, 2, 2, 3]], [[1, 1, 2]], [[]], [[5]]],
    (n) => n.filter((x, i) => i === 0 || x !== n[i - 1])),

  // Sliding window
  F('longest-substring-no-repeat', 'Sliding Window', 'Longest substring without repeats', 'medium', ['lengthOfLongestSubstring', [['s', 'string']], 'number'],
    'Return the length of the longest part of s with no repeated character.\n\nExample: "abcabcbb" → 3 ("abc")', [['abcabcbb'], ['bbbbb'], ['pwwkew'], [''], ['dvdf']],
    (s) => { let best = 0; for (let i = 0; i < s.length; i++) { const seen = new Set(); for (let j = i; j < s.length && !seen.has(s[j]); j++) { seen.add(s[j]); best = Math.max(best, j - i + 1); } } return best; }, { must_do: true }),
  F('max-sum-window', 'Sliding Window', 'Best sum of k in a row', 'easy', ['maxSumWindow', [['nums', 'number[]'], ['k', 'number']], 'number'],
    'Return the largest sum of k consecutive numbers in nums (k ≤ length).\n\nExample: nums = [2, 1, 5, 1, 3, 2], k = 3 → 9', [[[2, 1, 5, 1, 3, 2], 3], [[1, 9, -1, -2, 7, 3, -1, 2], 4], [[5], 1], [[-3, -2, -1], 2]],
    (n, k) => { let b = -Infinity; for (let i = 0; i + k <= n.length; i++) b = Math.max(b, n.slice(i, i + k).reduce((a, x) => a + x, 0)); return b; }),
  F('min-subarray-len', 'Sliding Window', 'Shortest part reaching a target', 'medium', ['minSubArrayLen', [['target', 'number'], ['nums', 'number[]']], 'number'],
    'nums holds positive integers. Return the length of the shortest contiguous part whose sum is at least target, or 0 if none.\n\nExample: target = 7, nums = [2, 3, 1, 2, 4, 3] → 2', [[7, [2, 3, 1, 2, 4, 3]], [4, [1, 4, 4]], [11, [1, 1, 1, 1, 1, 1, 1, 1]], [15, [1, 2, 3, 4, 5]]],
    (t, n) => { let b = 0; for (let i = 0; i < n.length; i++) { let s = 0; for (let j = i; j < n.length; j++) { s += n[j]; if (s >= t) { if (!b || j - i + 1 < b) b = j - i + 1; break; } } } return b; }),
  L('sliding-window-maximum', 'Sliding Window', 'Sliding window maximum', 'hard', 'sliding-window-maximum'),

  // Binary search
  F('binary-search', 'Binary Search', 'Binary search', 'easy', ['search', [['nums', 'number[]'], ['target', 'number']], 'number'],
    'nums is sorted with distinct values. Return the index of target, or -1. Aim for O(log n).\n\nExample: nums = [-1, 0, 3, 5, 9, 12], target = 9 → 4', [[[-1, 0, 3, 5, 9, 12], 9], [[-1, 0, 3, 5, 9, 12], 2], [[5], 5], [[1, 3], 3]],
    (n, t) => n.indexOf(t), { must_do: true }),
  F('search-insert', 'Binary Search', 'Search insert position', 'easy', ['searchInsert', [['nums', 'number[]'], ['target', 'number']], 'number'],
    'nums is sorted with distinct values. Return the index of target, or the index where it would go to keep nums sorted.\n\nExample: nums = [1, 3, 5, 6], target = 2 → 1', [[[1, 3, 5, 6], 5], [[1, 3, 5, 6], 2], [[1, 3, 5, 6], 7], [[1, 3, 5, 6], 0]],
    (n, t) => { const i = n.findIndex((x) => x >= t); return i < 0 ? n.length : i; }),
  F('integer-sqrt', 'Binary Search', 'Integer square root', 'easy', ['mySqrt', [['x', 'number']], 'number'],
    'Return the square root of the non-negative integer x, rounded down, without using a built-in square root.\n\nExample: x = 8 → 2', [[4], [8], [0], [1], [2147395599]],
    (x) => Math.floor(Math.sqrt(x))),
  F('min-rotated', 'Binary Search', 'Minimum in a rotated sorted array', 'medium', ['findMin', [['nums', 'number[]']], 'number'],
    'A sorted array of distinct numbers was rotated at some point (e.g. [0,1,2,4,5,6,7] → [4,5,6,7,0,1,2]). Return its smallest number in O(log n).\n\nExample: [3, 4, 5, 1, 2] → 1', [[[3, 4, 5, 1, 2]], [[4, 5, 6, 7, 0, 1, 2]], [[11, 13, 15, 17]], [[2, 1]]],
    (n) => Math.min(...n)),
  F('koko-bananas', 'Binary Search', 'Slowest eating speed', 'medium', ['minEatingSpeed', [['piles', 'number[]'], ['h', 'number']], 'number'],
    'piles[i] bananas are in pile i. Each hour you eat up to k bananas from one pile (a smaller pile still takes the whole hour). Return the smallest k that finishes every pile within h hours.\n\nExample: piles = [3, 6, 7, 11], h = 8 → 4', [[[3, 6, 7, 11], 8], [[30, 11, 23, 4, 20], 5], [[30, 11, 23, 4, 20], 6], [[1], 1]],
    (p, h) => { let lo = 1, hi = Math.max(...p); while (lo < hi) { const m = Math.floor((lo + hi) / 2); const t = p.reduce((a, x) => a + Math.ceil(x / m), 0); if (t <= h) hi = m; else lo = m + 1; } return lo; }, { hints: ['If speed k works, any faster speed works too. Binary search on k.'] }),
  L('median-two-sorted', 'Binary Search', 'Median of two sorted arrays', 'hard', 'median-of-two-sorted-arrays'),

  // Sorting
  F('sort-colors', 'Sorting', 'Sort 0s, 1s and 2s', 'medium', ['sortColors', [['nums', 'number[]']], 'number[]'],
    'nums holds only 0, 1 and 2. Return it sorted in one pass, without a sort function.\n\nExample: [2, 0, 2, 1, 1, 0] → [0, 0, 1, 1, 2, 2]', [[[2, 0, 2, 1, 1, 0]], [[2, 0, 1]], [[0]], [[1, 1, 1]]],
    (n) => [...n].sort((a, b) => a - b)),
  F('merge-intervals', 'Sorting', 'Merge overlapping intervals', 'medium', ['merge', [['intervals', 'number[][]']], 'number[][]'],
    'Merge every overlapping [start, end] interval and return the result sorted by start. Touching intervals like [1,4] and [4,5] merge.\n\nExample: [[1,3],[2,6],[8,10],[15,18]] → [[1,6],[8,10],[15,18]]', [[[[1, 3], [2, 6], [8, 10], [15, 18]]], [[[1, 4], [4, 5]]], [[[5, 7], [1, 2]]], [[[1, 10], [2, 3], [4, 5]]]],
    (iv) => { const a = iv.map((x) => [...x]).sort((x, y) => x[0] - y[0]), out = []; for (const x of a) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push(x); } return out; }, { must_do: true }),
  F('kth-largest', 'Sorting', 'Kth largest number', 'medium', ['findKthLargest', [['nums', 'number[]'], ['k', 'number']], 'number'],
    'Return the kth largest number in nums (counting duplicates).\n\nExample: nums = [3, 2, 1, 5, 6, 4], k = 2 → 5', [[[3, 2, 1, 5, 6, 4], 2], [[3, 2, 3, 1, 2, 4, 5, 5, 6], 4], [[1], 1]],
    (n, k) => [...n].sort((a, b) => b - a)[k - 1]),

  // Stack & queue
  F('daily-temperatures', 'Stack & Queue', 'Days until warmer', 'medium', ['dailyTemperatures', [['temps', 'number[]']], 'number[]'],
    'For each day, return how many days you wait for a warmer temperature, or 0 if it never comes.\n\nExample: [73, 74, 75, 71, 69, 72, 76, 73] → [1, 1, 4, 2, 1, 1, 0, 0]', [[[73, 74, 75, 71, 69, 72, 76, 73]], [[30, 40, 50, 60]], [[30, 60, 90]], [[50, 40, 30]]],
    (t) => t.map((x, i) => { for (let j = i + 1; j < t.length; j++) if (t[j] > x) return j - i; return 0; }), { must_do: true, hints: ['Keep a stack of days still waiting for a warmer one.'] }),
  F('eval-rpn', 'Stack & Queue', 'Evaluate postfix notation', 'medium', ['evalRPN', [['tokens', 'string[]']], 'number'],
    'Evaluate an expression in reverse Polish notation. Operators are + - * /, and division rounds toward zero.\n\nExample: ["2","1","+","3","*"] → 9', [[['2', '1', '+', '3', '*']], [['4', '13', '5', '/', '+']], [['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+']]],
    (tk) => { const s = []; for (const t of tk) { if ('+-*/'.includes(t) && t.length === 1) { const b = s.pop(), a = s.pop(); s.push(t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : Math.trunc(a / b)); } else s.push(+t); } return s[0]; }),
  F('next-greater', 'Stack & Queue', 'Next greater element', 'medium', ['nextGreater', [['nums', 'number[]']], 'number[]'],
    'For each number, return the first larger number to its right, or -1.\n\nExample: [4, 5, 2, 25] → [5, 25, 25, -1]', [[[4, 5, 2, 25]], [[13, 7, 6, 12]], [[1, 2, 3]], [[3, 2, 1]]],
    (n) => n.map((x, i) => n.slice(i + 1).find((y) => y > x) ?? -1)),
  L('largest-rectangle-histogram', 'Stack & Queue', 'Largest rectangle in a histogram', 'hard', 'largest-rectangle-in-histogram'),
  L('lru-cache', 'Stack & Queue', 'LRU cache', 'medium', 'lru-cache', { must_do: true }),

  // Linked list (link-out: linked lists need node classes)
  L('reverse-linked-list', 'Linked List', 'Reverse a linked list', 'easy', 'reverse-linked-list', { must_do: true }),
  L('linked-list-cycle', 'Linked List', 'Detect a cycle', 'easy', 'linked-list-cycle'),
  L('merge-two-lists', 'Linked List', 'Merge two sorted lists', 'easy', 'merge-two-sorted-lists'),
  L('remove-nth-from-end', 'Linked List', 'Remove the nth node from the end', 'medium', 'remove-nth-node-from-end-of-list'),
  L('merge-k-lists', 'Linked List', 'Merge k sorted lists', 'hard', 'merge-k-sorted-lists'),

  // Trees (link-out)
  L('max-depth-tree', 'Trees', 'Maximum depth of a binary tree', 'easy', 'maximum-depth-of-binary-tree'),
  L('invert-tree', 'Trees', 'Invert a binary tree', 'easy', 'invert-binary-tree'),
  L('level-order', 'Trees', 'Level order traversal', 'medium', 'binary-tree-level-order-traversal', { must_do: true }),
  L('validate-bst', 'Trees', 'Validate a binary search tree', 'medium', 'validate-binary-search-tree'),
  L('lca-bst', 'Trees', 'Lowest common ancestor in a BST', 'medium', 'lowest-common-ancestor-of-a-binary-search-tree'),
  L('diameter-tree', 'Trees', 'Diameter of a binary tree', 'easy', 'diameter-of-binary-tree'),
  L('serialize-tree', 'Trees', 'Serialize and deserialize a binary tree', 'hard', 'serialize-and-deserialize-binary-tree'),

  // Recursion & backtracking
  F('subsets', 'Recursion & Backtracking', 'All subsets', 'medium', ['subsets', [['nums', 'number[]']], 'number[][]'],
    'nums has distinct numbers. Return every subset (including the empty one). Write each subset in increasing order; the list can be in any order.\n\nExample: [1, 2, 3] → [[], [1], [2], [3], [1,2], [1,3], [2,3], [1,2,3]]', [[[1, 2, 3]], [[0]], [[3, 1]]],
    (n) => { const a = [...n].sort((x, y) => x - y), out = []; for (let m = 0; m < 1 << a.length; m++) out.push(a.filter((_, i) => m & (1 << i))); return out; }, { unordered: true, must_do: true }),
  F('permutations', 'Recursion & Backtracking', 'All permutations', 'medium', ['permute', [['nums', 'number[]']], 'number[][]'],
    'nums has distinct numbers. Return every ordering of them, in any order.\n\nExample: [1, 2, 3] → [[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]', [[[1, 2, 3]], [[0, 1]], [[1]]],
    (n) => { const out = [], go = (p, rest) => { if (!rest.length) out.push(p); rest.forEach((x, i) => go([...p, x], rest.filter((_, j) => j !== i))); }; go([], n); return out; }, { unordered: true }),
  F('generate-parentheses', 'Recursion & Backtracking', 'Generate balanced brackets', 'medium', ['generateParenthesis', [['n', 'number']], 'string[]'],
    'Return every string of n pairs of balanced round brackets, in any order.\n\nExample: n = 3 → ["((()))","(()())","(())()","()(())","()()()"]', [[3], [1], [2], [4]],
    (n) => { const out = [], go = (s, o, c) => { if (s.length === 2 * n) return out.push(s); if (o < n) go(s + '(', o + 1, c); if (c < o) go(s + ')', o, c + 1); }; go('', 0, 0); return out; }, { unordered: true }),
  L('n-queens', 'Recursion & Backtracking', 'N-Queens', 'hard', 'n-queens'),
  L('word-search', 'Recursion & Backtracking', 'Word search', 'medium', 'word-search'),

  // Graphs
  F('count-islands', 'Graphs', 'Number of islands', 'medium', ['numIslands', [['grid', 'string[][]']], 'number'],
    'grid is a map of "1" (land) and "0" (water). Land connects up, down, left and right. Return the number of islands.\n\nExample: [["1","1","0"],["0","1","0"],["0","0","1"]] → 2', [[[['1', '1', '0', '0', '0'], ['1', '1', '0', '0', '0'], ['0', '0', '1', '0', '0'], ['0', '0', '0', '1', '1']]], [[['1', '1', '1'], ['0', '1', '0'], ['1', '1', '1']]], [[['0']]]],
    (g) => { const G = g.map((r) => [...r]); let n = 0; const sink = (i, j) => { if (i < 0 || j < 0 || i >= G.length || j >= G[0].length || G[i][j] !== '1') return; G[i][j] = '0'; sink(i + 1, j); sink(i - 1, j); sink(i, j + 1); sink(i, j - 1); }; for (let i = 0; i < G.length; i++) for (let j = 0; j < G[0].length; j++) if (G[i][j] === '1') { n++; sink(i, j); } return n; }, { must_do: true }),
  F('connected-components', 'Graphs', 'Connected groups', 'medium', ['countComponents', [['n', 'number'], ['edges', 'number[][]']], 'number'],
    'There are n people numbered 0..n-1. Each [a, b] in edges means a and b know each other. Return how many separate groups there are.\n\nExample: n = 5, edges = [[0,1],[1,2],[3,4]] → 2', [[5, [[0, 1], [1, 2], [3, 4]]], [5, [[0, 1], [1, 2], [2, 3], [3, 4]]], [3, []], [4, [[2, 3]]]],
    (n, e) => { const p = [...Array(n).keys()], f = (x) => (p[x] === x ? x : (p[x] = f(p[x]))); for (const [a, b] of e) p[f(a)] = f(b); return new Set(p.map((_, i) => f(i))).size; }),
  F('course-schedule', 'Graphs', 'Can you finish every course?', 'medium', ['canFinish', [['numCourses', 'number'], ['prerequisites', 'number[][]']], 'boolean'],
    'Courses are numbered 0..numCourses-1. [a, b] means you must take b before a. Return true if you can finish every course.\n\nExample: 2, [[1,0],[0,1]] → false', [[2, [[1, 0]]], [2, [[1, 0], [0, 1]]], [4, [[1, 0], [2, 1], [3, 2]]], [3, [[0, 1], [1, 2], [2, 0]]]],
    (n, pre) => { const ind = Array(n).fill(0), adj = Array.from({ length: n }, () => []); for (const [a, b] of pre) { adj[b].push(a); ind[a]++; } const q = ind.flatMap((d, i) => (d ? [] : [i])); let seen = 0; while (q.length) { const x = q.shift(); seen++; for (const y of adj[x]) if (--ind[y] === 0) q.push(y); } return seen === n; }, { must_do: true }),
  L('word-ladder', 'Graphs', 'Word ladder', 'hard', 'word-ladder'),
  L('clone-graph', 'Graphs', 'Clone a graph', 'medium', 'clone-graph'),
  L('network-delay', 'Graphs', 'Network delay time', 'medium', 'network-delay-time'),

  // Greedy
  F('jump-game', 'Greedy', 'Jump game', 'medium', ['canJump', [['nums', 'number[]']], 'boolean'],
    'From index i you can jump up to nums[i] steps forward. Starting at index 0, return true if you can reach the last index.\n\nExample: [2, 3, 1, 1, 4] → true', [[[2, 3, 1, 1, 4]], [[3, 2, 1, 0, 4]], [[0]], [[2, 0, 0]]],
    (n) => { let far = 0; for (let i = 0; i < n.length; i++) { if (i > far) return false; far = Math.max(far, i + n[i]); } return true; }),
  F('assign-cookies', 'Greedy', 'Hand out cookies', 'easy', ['findContentChildren', [['greed', 'number[]'], ['cookies', 'number[]']], 'number'],
    'Child i is happy with a cookie of size at least greed[i]. Each child gets at most one cookie. Return the most children you can make happy.\n\nExample: greed = [1, 2, 3], cookies = [1, 1] → 1', [[[1, 2, 3], [1, 1]], [[1, 2], [1, 2, 3]], [[10, 9, 8, 7], [5, 6, 7, 8]]],
    (g, s) => { const a = [...g].sort((x, y) => x - y), b = [...s].sort((x, y) => x - y); let i = 0; for (const c of b) if (i < a.length && c >= a[i]) i++; return i; }),

  // Heaps
  F('last-stone', 'Heaps', 'Last stone weight', 'easy', ['lastStoneWeight', [['stones', 'number[]']], 'number'],
    'Each turn, smash the two heaviest stones x ≤ y: if equal both vanish, otherwise a stone of y - x remains. Return the last stone weight, or 0.\n\nExample: [2, 7, 4, 1, 8, 1] → 1', [[[2, 7, 4, 1, 8, 1]], [[1]], [[3, 3]], [[10, 4, 2, 10]]],
    (st) => { const a = [...st]; while (a.length > 1) { a.sort((x, y) => x - y); const y = a.pop(), x = a.pop(); if (y !== x) a.push(y - x); } return a[0] ?? 0; }),
  L('median-data-stream', 'Heaps', 'Find the median from a data stream', 'hard', 'find-median-from-data-stream'),

  // Dynamic programming
  F('climbing-stairs', 'Dynamic Programming', 'Climbing stairs', 'easy', ['climbStairs', [['n', 'number']], 'number'],
    'You climb 1 or 2 steps at a time. Return how many different ways there are to reach step n.\n\nExample: n = 3 → 3', [[2], [3], [5], [10], [30]],
    (n) => { let a = 1, b = 1; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; return a; }, { must_do: true }),
  F('house-robber', 'Dynamic Programming', 'House robber', 'medium', ['rob', [['nums', 'number[]']], 'number'],
    'nums[i] is the money in house i. You cannot take from two neighbouring houses. Return the most money you can take.\n\nExample: [2, 7, 9, 3, 1] → 12', [[[1, 2, 3, 1]], [[2, 7, 9, 3, 1]], [[5]], [[2, 1, 1, 2]]],
    (n) => { let a = 0, b = 0; for (const x of n) [a, b] = [b, Math.max(b, a + x)]; return b; }, { must_do: true }),
  F('coin-change', 'Dynamic Programming', 'Fewest coins', 'medium', ['coinChange', [['coins', 'number[]'], ['amount', 'number']], 'number'],
    'Return the fewest coins (any number of each denomination) that add up to amount, or -1 if it cannot be done.\n\nExample: coins = [1, 2, 5], amount = 11 → 3', [[[1, 2, 5], 11], [[2], 3], [[1], 0], [[186, 419, 83, 408], 6249]],
    (c, amt) => { const d = Array(amt + 1).fill(Infinity); d[0] = 0; for (let i = 1; i <= amt; i++) for (const x of c) if (x <= i) d[i] = Math.min(d[i], d[i - x] + 1); return d[amt] === Infinity ? -1 : d[amt]; }, { must_do: true }),
  F('lis', 'Dynamic Programming', 'Longest increasing subsequence', 'medium', ['lengthOfLIS', [['nums', 'number[]']], 'number'],
    'Return the length of the longest strictly increasing subsequence (not necessarily contiguous).\n\nExample: [10, 9, 2, 5, 3, 7, 101, 18] → 4', [[[10, 9, 2, 5, 3, 7, 101, 18]], [[0, 1, 0, 3, 2, 3]], [[7, 7, 7]], [[4]]],
    (n) => { const d = n.map(() => 1); for (let i = 0; i < n.length; i++) for (let j = 0; j < i; j++) if (n[j] < n[i]) d[i] = Math.max(d[i], d[j] + 1); return Math.max(0, ...d); }),
  F('unique-paths', 'Dynamic Programming', 'Unique grid paths', 'medium', ['uniquePaths', [['m', 'number'], ['n', 'number']], 'number'],
    'A robot starts top-left in an m × n grid and moves only right or down. Return how many paths reach the bottom-right.\n\nExample: m = 3, n = 7 → 28', [[3, 7], [3, 2], [1, 1], [10, 10]],
    (m, n) => { const d = Array(n).fill(1); for (let i = 1; i < m; i++) for (let j = 1; j < n; j++) d[j] += d[j - 1]; return d[n - 1]; }),
  F('lcs', 'Dynamic Programming', 'Longest common subsequence', 'medium', ['longestCommonSubsequence', [['a', 'string'], ['b', 'string']], 'number'],
    'Return the length of the longest sequence of characters that appears, in order, in both a and b.\n\nExample: a = "abcde", b = "ace" → 3', [['abcde', 'ace'], ['abc', 'abc'], ['abc', 'def'], ['bsbininm', 'jmjkbkjkv']],
    (a, b) => { const d = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }),
  F('edit-distance', 'Dynamic Programming', 'Edit distance', 'hard', ['minDistance', [['a', 'string'], ['b', 'string']], 'number'],
    'Return the fewest single-character inserts, deletes or replacements that turn a into b.\n\nExample: a = "horse", b = "ros" → 3', [['horse', 'ros'], ['intention', 'execution'], ['', 'abc'], ['same', 'same']],
    (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] : 1 + Math.min(d[i - 1][j], d[i][j - 1], d[i - 1][j - 1]); return d[a.length][b.length]; }),

  // Bits
  F('single-number', 'Bit Manipulation', 'The number without a pair', 'easy', ['singleNumber', [['nums', 'number[]']], 'number'],
    'Every number in nums appears twice except one. Return it, using O(1) extra space.\n\nExample: [4, 1, 2, 1, 2] → 4', [[[2, 2, 1]], [[4, 1, 2, 1, 2]], [[1]], [[-3, 7, 7]]],
    (n) => n.reduce((a, x) => a ^ x, 0), { hints: ['x XOR x = 0, and x XOR 0 = x.'] }),
  F('count-bits', 'Bit Manipulation', 'Count the 1 bits', 'easy', ['hammingWeight', [['n', 'number']], 'number'],
    'Return how many 1 bits the binary form of the non-negative integer n has.\n\nExample: n = 11 (1011) → 3', [[11], [128], [0], [2147483645]],
    (n) => n.toString(2).split('').filter((c) => c === '1').length),
];

// ---------------------------------------------------------------- Python basics (Python only)
export const PYTHON = [
  F('py-reverse-string', 'Strings', 'Reverse a string', 'easy', ['reverseString', [['s', 'string']], 'string'],
    'Return s reversed. In Python, slicing does this in one step.\n\nExample: "shipyard" → "draypihs"', [['shipyard'], [''], ['a'], ['racecar']], (s) => s.split('').reverse().join('')),
  F('py-word-count', 'Dictionaries', 'Count the words', 'easy', ['wordCount', [['text', 'string']], 'Record<string, number>'],
    'Return a dict mapping each lowercase word in text to how many times it appears. Words are split on spaces.\n\nExample: "to be or not to be" → {"to": 2, "be": 2, "or": 1, "not": 1}', [['to be or not to be'], ['Hello hello HELLO'], ['one']],
    (t) => { const m = {}; for (const w of t.toLowerCase().split(/\s+/).filter(Boolean)) m[w] = (m[w] ?? 0) + 1; return m; }),
  F('py-flatten', 'Lists', 'Flatten a list of lists', 'easy', ['flatten', [['lists', 'number[][]']], 'number[]'],
    'Return one list with every number from the inner lists, in order. Try a list comprehension.\n\nExample: [[1, 2], [3], [], [4, 5]] → [1, 2, 3, 4, 5]', [[[[1, 2], [3], [], [4, 5]]], [[]], [[[7]]]], (l) => l.flat()),
  F('py-dedupe', 'Lists', 'Remove duplicates, keep order', 'easy', ['dedupe', [['items', 'number[]']], 'number[]'],
    'Return items without repeats, keeping the first time each value appears.\n\nExample: [3, 1, 3, 2, 1] → [3, 1, 2]', [[[3, 1, 3, 2, 1]], [[]], [[5, 5, 5]], [[1, 2, 3]]], (l) => [...new Set(l)]),
  F('py-even-squares', 'Comprehensions', 'Squares of the even numbers', 'easy', ['evenSquares', [['nums', 'number[]']], 'number[]'],
    'Return the squares of the even numbers in nums, in order, using one list comprehension.\n\nExample: [1, 2, 3, 4] → [4, 16]', [[[1, 2, 3, 4]], [[]], [[-2, 5, 6]]], (n) => n.filter((x) => x % 2 === 0).map((x) => x * x)),
  F('py-leap-year', 'Basics', 'Leap year', 'easy', ['isLeap', [['year', 'number']], 'boolean'],
    'A year is a leap year if it divides by 4, except years dividing by 100, unless they also divide by 400.\n\nExample: 2000 → true, 1900 → false', [[2000], [1900], [2024], [2023]], (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0),
  F('py-invert-dict', 'Dictionaries', 'Swap keys and values', 'easy', ['invert', [['d', 'Record<string, string>']], 'Record<string, string>'],
    'Return a new dict where each value becomes a key and each key becomes its value. Values are unique.\n\nExample: {"a": "x", "b": "y"} → {"x": "a", "y": "b"}', [[{ a: 'x', b: 'y' }], [{}], [{ one: '1' }]],
    (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [v, k]))),
  F('py-caesar', 'Strings', 'Caesar cipher', 'medium', ['caesar', [['text', 'string'], ['shift', 'number']], 'string'],
    'Shift every letter of text forward by shift places in the alphabet, wrapping z → a and keeping case. Leave other characters alone.\n\nExample: "Hello, World!", 3 → "Khoor, Zruog!"', [['Hello, World!', 3], ['xyz', 2], ['abc', 26], ['Shipyard 2026', 13]],
    (t, s) => t.replace(/[a-z]/gi, (ch) => { const b = ch <= 'Z' ? 65 : 97; return String.fromCharCode(((ch.charCodeAt(0) - b + s) % 26 + 26) % 26 + b); })),
  F('py-factorial', 'Basics', 'Factorial', 'easy', ['factorial', [['n', 'number']], 'number'],
    'Return n! (n × (n-1) × ... × 1), with 0! = 1.\n\nExample: 5 → 120', [[5], [0], [1], [10]], (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }),
  F('py-char-freq', 'Dictionaries', 'Most common letter', 'easy', ['mostCommon', [['s', 'string']], 'string'],
    'Return the letter that appears most in s (ignore case and non-letters; answer in lowercase). On a tie, return the one that comes first in the alphabet.\n\nExample: "Mississippi" → "i"', [['Mississippi'], ['aabbb'], ['Zebra zoo!'], ['abc']],
    (s) => { const m = {}; for (const c of s.toLowerCase().replace(/[^a-z]/g, '')) m[c] = (m[c] ?? 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]; }),
];

// ---------------------------------------------------------------- JavaScript basics (JavaScript + TypeScript)
export const JAVASCRIPT = [
  F('js-capitalize', 'Strings', 'Capitalize every word', 'easy', ['capitalizeWords', [['s', 'string']], 'string'],
    'Return s with the first letter of every space-separated word in upper case and the rest unchanged.\n\nExample: "hello shipyard team" → "Hello Shipyard Team"', [['hello shipyard team'], ['a'], ['already Done'], ['']],
    (s) => s.split(' ').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ')),
  F('js-chunk', 'Arrays', 'Split an array into chunks', 'easy', ['chunk', [['arr', 'number[]'], ['size', 'number']], 'number[][]'],
    'Return arr split into groups of size (the last group can be smaller).\n\nExample: [1, 2, 3, 4, 5], 2 → [[1, 2], [3, 4], [5]]', [[[1, 2, 3, 4, 5], 2], [[], 3], [[1, 2, 3], 3], [[1, 2, 3], 5]],
    (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; }),
  F('js-deep-flatten', 'Arrays', 'Flatten nested arrays', 'medium', ['deepFlatten', [['arr', 'unknown[]']], 'unknown[]'],
    'arr can contain arrays nested to any depth. Return one flat array of all the values, in order (without using .flat(Infinity)).\n\nExample: [1, [2, [3, [4]], 5]] → [1, 2, 3, 4, 5]', [[[1, [2, [3, [4]], 5]]], [[]], [[[[]]]], [[['a'], 'b', [['c']]]]],
    (a) => a.flat(Infinity)),
  F('js-count-by', 'Objects', 'Count by a key', 'easy', ['countBy', [['items', '{ type: string }[]']], 'Record<string, number>'],
    'items are objects with a type. Return an object mapping each type to how many items have it.\n\nExample: [{type:"bug"},{type:"feat"},{type:"bug"}] → {bug: 2, feat: 1}', [[[{ type: 'bug' }, { type: 'feat' }, { type: 'bug' }]], [[]], [[{ type: 'x' }]]],
    (a) => a.reduce((m, x) => ({ ...m, [x.type]: (m[x.type] ?? 0) + 1 }), {})),
  F('js-camel-case', 'Strings', 'kebab-case to camelCase', 'easy', ['toCamel', [['s', 'string']], 'string'],
    'Turn a kebab-case string into camelCase.\n\nExample: "background-color" → "backgroundColor"', [['background-color'], ['a-b-c'], ['single'], ['border-top-left-radius']],
    (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase())),
  F('js-range', 'Arrays', 'Build a range', 'easy', ['range', [['start', 'number'], ['end', 'number'], ['step', 'number']], 'number[]'],
    'Return numbers from start up to but not including end, going up by step (step > 0).\n\nExample: 0, 10, 3 → [0, 3, 6, 9]', [[0, 10, 3], [5, 5, 1], [1, 4, 1], [2, 3, 5]],
    (a, b, s) => { const o = []; for (let x = a; x < b; x += s) o.push(x); return o; }),
  F('js-group-by', 'Objects', 'Group people by city', 'medium', ['groupByCity', [['people', '{ name: string; city: string }[]']], 'Record<string, string[]>'],
    'Return an object mapping each city to the names of the people in it, in the order they appear.\n\nExample: [{name:"Asha",city:"Pune"},{name:"Ravi",city:"Delhi"},{name:"Meera",city:"Pune"}] → {Pune: ["Asha","Meera"], Delhi: ["Ravi"]}', [[[{ name: 'Asha', city: 'Pune' }, { name: 'Ravi', city: 'Delhi' }, { name: 'Meera', city: 'Pune' }]], [[]]],
    (p) => p.reduce((m, x) => ({ ...m, [x.city]: [...(m[x.city] ?? []), x.name] }), {})),
  F('js-max-by', 'Arrays', 'Highest scorer', 'easy', ['topScorer', [['players', '{ name: string; score: number }[]']], 'string'],
    'Return the name of the player with the highest score. On a tie, the one who appears first wins.\n\nExample: [{name:"a",score:3},{name:"b",score:9}] → "b"', [[[{ name: 'a', score: 3 }, { name: 'b', score: 9 }]], [[{ name: 'x', score: 5 }, { name: 'y', score: 5 }]], [[{ name: 'solo', score: 0 }]]],
    (p) => p.reduce((b, x) => (x.score > b.score ? x : b)).name),
  F('js-unique-sorted', 'Arrays', 'Unique and sorted', 'easy', ['uniqueSorted', [['nums', 'number[]']], 'number[]'],
    'Return the distinct numbers in nums sorted ascending. Watch out: the default .sort() compares as strings.\n\nExample: [10, 2, 10, 1] → [1, 2, 10]', [[[10, 2, 10, 1]], [[]], [[-1, -10, 5, 5]]],
    (n) => [...new Set(n)].sort((a, b) => a - b)),
  F('js-pick', 'Objects', 'Pick some keys', 'easy', ['pick', [['obj', 'Record<string, unknown>'], ['keys', 'string[]']], 'Record<string, unknown>'],
    'Return a new object with only the given keys that exist in obj.\n\nExample: {a: 1, b: 2, c: 3}, ["a", "c", "z"] → {a: 1, c: 3}', [[{ a: 1, b: 2, c: 3 }, ['a', 'c', 'z']], [{}, ['a']], [{ x: null }, ['x']]],
    (o, k) => Object.fromEntries(k.filter((x) => x in o).map((x) => [x, o[x]]))),
];

// ---------------------------------------------------------------- SQL (SQLite)
export const SQL_SETUP = `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept_id INTEGER REFERENCES departments(id), salary INTEGER NOT NULL, manager_id INTEGER, hired_on TEXT NOT NULL);
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), ordered_on TEXT NOT NULL);
CREATE TABLE order_items (order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES products(id), qty INTEGER NOT NULL);
INSERT INTO departments VALUES (1,'Engineering'),(2,'Design'),(3,'Sales'),(4,'Support');
INSERT INTO employees VALUES
 (1,'Asha Rao',1,95000,NULL,'2021-03-01'),(2,'Ravi Kumar',1,72000,1,'2022-07-15'),(3,'Meera Iyer',1,88000,1,'2023-01-09'),
 (4,'Kabir Shah',2,64000,NULL,'2022-02-20'),(5,'Zoya Khan',2,69000,4,'2023-11-02'),(6,'Arjun Nair',3,58000,NULL,'2020-09-14'),
 (7,'Diya Menon',3,61000,6,'2023-05-30'),(8,'Vikram Das',3,58000,6,'2024-01-08'),(9,'Neha Joshi',1,99000,1,'2024-04-01');
INSERT INTO customers VALUES (1,'Anil','Pune'),(2,'Bhavna','Delhi'),(3,'Chetan','Pune'),(4,'Deepa','Chennai'),(5,'Eshan','Delhi');
INSERT INTO products VALUES (1,'Keyboard','Hardware',2500),(2,'Mouse','Hardware',900),(3,'Monitor','Hardware',14000),(4,'Course: SQL','Learning',1999),(5,'Course: React','Learning',2999),(6,'Sticker pack','Merch',199),(7,'Webcam','Hardware',3200),(8,'Course: DSA','Learning',2499);
INSERT INTO orders VALUES (1,1,'2026-01-05'),(2,1,'2026-01-20'),(3,2,'2026-02-03'),(4,3,'2026-02-14'),(5,1,'2026-03-01'),(6,4,'2026-03-09'),(7,2,'2026-03-22');
INSERT INTO order_items VALUES (1,1,1),(1,2,2),(2,4,1),(3,3,1),(3,6,5),(4,5,2),(5,2,1),(5,6,3),(6,4,1),(6,5,1),(7,1,2);
`;

export const S = (id, topic, title, difficulty, statement, ref, o = {}) => ({ type: 'sql', id, topic, title, difficulty, statement, ref, ...o });
export const SQL = [
  S('sql-high-earners', 'Basics', 'High earners', 'easy', 'List the name and salary of every employee earning more than 70000, highest salary first.', 'SELECT name, salary FROM employees WHERE salary > 70000 ORDER BY salary DESC;', { ordered: true }),
  S('sql-hired-2023', 'Basics', 'Hired in 2023', 'easy', 'List the names of employees hired during 2023, in the order they joined. (hired_on is a YYYY-MM-DD text date.)', "SELECT name FROM employees WHERE hired_on BETWEEN '2023-01-01' AND '2023-12-31' ORDER BY hired_on;", { ordered: true }),
  S('sql-headcount', 'Grouping', 'Headcount per department', 'easy', 'For every department, show its name and how many employees it has. Include departments with nobody (count 0).', 'SELECT d.name, COUNT(e.id) FROM departments d LEFT JOIN employees e ON e.dept_id = d.id GROUP BY d.id;', { must_do: true }),
  S('sql-avg-above', 'Grouping', 'Well-paid departments', 'medium', 'Show the name and average salary of departments whose average salary is above 65000.', 'SELECT d.name, AVG(e.salary) FROM departments d JOIN employees e ON e.dept_id = d.id GROUP BY d.id HAVING AVG(e.salary) > 65000;'),
  S('sql-top-per-dept', 'Grouping', 'Top salary in each department', 'medium', 'For each department that has employees, show the department name and its highest salary.', 'SELECT d.name, MAX(e.salary) FROM departments d JOIN employees e ON e.dept_id = d.id GROUP BY d.id;'),
  S('sql-second-highest', 'Subqueries', 'Second highest salary', 'medium', 'Return a single value: the second highest distinct salary in the company.', 'SELECT MAX(salary) FROM employees WHERE salary < (SELECT MAX(salary) FROM employees);', { must_do: true }),
  S('sql-earn-more-than-manager', 'Joins', 'Earning more than their manager', 'medium', 'List the names of employees who earn more than their manager (manager_id points to another employee).', 'SELECT e.name FROM employees e JOIN employees m ON e.manager_id = m.id WHERE e.salary > m.salary;', { must_do: true }),
  S('sql-never-ordered', 'Joins', 'Customers who never ordered', 'easy', 'List the names of customers who have never placed an order.', 'SELECT name FROM customers WHERE id NOT IN (SELECT customer_id FROM orders);', { must_do: true }),
  S('sql-spend-per-customer', 'Joins', 'Total spend per customer', 'medium', 'Show each customer who ordered and their total spend (qty × price across all their orders), biggest spender first.', 'SELECT c.name, SUM(oi.qty * p.price) AS total FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id GROUP BY c.id ORDER BY total DESC;', { ordered: true }),
  S('sql-repeat-customers', 'Grouping', 'Repeat customers', 'easy', 'List the names of customers with at least 2 orders.', 'SELECT c.name FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id HAVING COUNT(*) >= 2;'),
  S('sql-never-sold', 'Joins', 'Products nobody bought', 'easy', 'List the names of products that appear in no order.', 'SELECT name FROM products WHERE id NOT IN (SELECT product_id FROM order_items);'),
  S('sql-best-seller', 'Grouping', 'Best-selling product', 'medium', 'Show the name of the product with the most units sold and that number of units.', 'SELECT p.name, SUM(oi.qty) AS units FROM products p JOIN order_items oi ON oi.product_id = p.id GROUP BY p.id ORDER BY units DESC LIMIT 1;', { ordered: true }),
  S('sql-monthly-revenue', 'Dates', 'Revenue by month', 'medium', "Show each month (as 'YYYY-MM') and its revenue (qty × price), earliest month first. In SQLite, strftime('%Y-%m', date) gives the month.", "SELECT strftime('%Y-%m', o.ordered_on) AS month, SUM(oi.qty * p.price) FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id GROUP BY month ORDER BY month;", { ordered: true }),
  S('sql-rank-in-dept', 'Window Functions', 'Salary rank inside each department', 'hard', 'For every employee show name, department id and their salary rank within their department (1 = highest; equal salaries share a rank). Order by department id, then rank, then name.', 'SELECT name, dept_id, RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rnk FROM employees ORDER BY dept_id, rnk, name;', { ordered: true, must_do: true }),
  S('sql-running-total', 'Window Functions', 'Running order count', 'hard', 'List every order id with its date and the running number of orders placed up to and including that date, in date order.', 'SELECT id, ordered_on, COUNT(*) OVER (ORDER BY ordered_on) FROM orders ORDER BY ordered_on;', { ordered: true }),
];
