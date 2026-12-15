// Graphs & Trees practice. Graphs come as edge lists or adjacency lists; trees as level-order arrays (null = no node),
// so every answer is plain data and runs in Python, JavaScript and TypeScript.
import { F, M, L } from '../coding-bank.mjs';
export const sheet = 'graphs';

const adj = (n, edges, dir = false) => { const g = Array.from({ length: n }, () => []); for (const [a, b] of edges) { g[a].push(b); if (!dir) g[b].push(a); } return g; };
// Builds {val,left,right} from a level-order array.
const tree = (arr) => { if (!arr.length || arr[0] === null) return null; const root = { val: arr[0], left: null, right: null }, q = [root]; let i = 1; while (q.length && i < arr.length) { const n = q.shift(); if (i < arr.length && arr[i] !== null) { n.left = { val: arr[i], left: null, right: null }; q.push(n.left); } i++; if (i < arr.length && arr[i] !== null) { n.right = { val: arr[i], left: null, right: null }; q.push(n.right); } i++; } return root; };
const TREE_NOTE = '\n\nThe tree is given in level order: index 0 is the root, then each node\'s left and right child in turn, with null for a missing child. (Build nodes from it, or work on the array directly.)';

export const problems = [
  // BFS / DFS
  F('gr-has-path', 'BFS & DFS', 'Is there a path?', 'easy', ['validPath', [['n', 'number'], ['edges', 'number[][]'], ['source', 'number'], ['dest', 'number']], 'boolean'],
    'An undirected graph has n nodes (0..n-1) and the given edges. Return true if you can get from source to dest.\n\nExample: 3, [[0,1],[1,2],[2,0]], 0, 2 → true', [[3, [[0, 1], [1, 2], [2, 0]], 0, 2], [6, [[0, 1], [0, 2], [3, 5], [5, 4], [4, 3]], 0, 5], [1, [], 0, 0]],
    (n, e, s, d) => { const g = adj(n, e), seen = new Set([s]), st = [s]; while (st.length) { const x = st.pop(); if (x === d) return true; for (const y of g[x]) if (!seen.has(y)) { seen.add(y); st.push(y); } } return false; }, { must_do: true }),
  F('gr-shortest-unweighted', 'BFS & DFS', 'Fewest hops', 'easy', ['fewestHops', [['n', 'number'], ['edges', 'number[][]'], ['source', 'number'], ['dest', 'number']], 'number'],
    'In an undirected graph, return the fewest edges on a path from source to dest, or -1 if unreachable.\n\nExample: 5, [[0,1],[1,2],[0,3],[3,4],[4,2]], 0, 2 → 2', [[5, [[0, 1], [1, 2], [0, 3], [3, 4], [4, 2]], 0, 2], [4, [[0, 1], [2, 3]], 0, 3], [2, [[0, 1]], 1, 1]],
    (n, e, s, d) => { const g = adj(n, e), dist = Array(n).fill(-1), q = [s]; dist[s] = 0; while (q.length) { const x = q.shift(); for (const y of g[x]) if (dist[y] < 0) { dist[y] = dist[x] + 1; q.push(y); } } return dist[d]; }),
  F('gr-flood-fill', 'BFS & DFS', 'Flood fill', 'easy', ['floodFill', [['image', 'number[][]'], ['r', 'number'], ['c', 'number'], ['color', 'number']], 'number[][]'],
    'Starting at (r, c), repaint that pixel and every connected pixel (up/down/left/right) of the same original colour with color. Return the new image.\n\nExample: [[1,1,1],[1,1,0],[1,0,1]], 1, 1, 2 → [[2,2,2],[2,2,0],[2,0,1]]', [[[[1, 1, 1], [1, 1, 0], [1, 0, 1]], 1, 1, 2], [[[0, 0, 0], [0, 0, 0]], 0, 0, 0], [[[0, 1], [1, 0]], 0, 1, 5]],
    (img, r, c, col) => { const g = img.map((x) => [...x]), o = g[r][c]; if (o === col) return g; const go = (i, j) => { if (i < 0 || j < 0 || i >= g.length || j >= g[0].length || g[i][j] !== o) return; g[i][j] = col; go(i + 1, j); go(i - 1, j); go(i, j + 1); go(i, j - 1); }; go(r, c); return g; }),
  F('gr-max-island', 'BFS & DFS', 'Biggest island', 'medium', ['maxAreaOfIsland', [['grid', 'number[][]']], 'number'],
    'grid has 1 for land and 0 for water. Land connects up/down/left/right. Return the area of the biggest island (0 if none).\n\nExample: [[1,1,0],[0,1,0],[0,0,1]] → 3', [[[[1, 1, 0], [0, 1, 0], [0, 0, 1]]], [[[0, 0], [0, 0]]], [[[1, 1, 0, 0, 0], [1, 1, 0, 0, 0], [0, 0, 0, 1, 1], [0, 0, 0, 1, 1]]]],
    (grid) => { const g = grid.map((x) => [...x]); let b = 0; const go = (i, j) => (i < 0 || j < 0 || i >= g.length || j >= g[0].length || g[i][j] !== 1 ? 0 : ((g[i][j] = 0), 1 + go(i + 1, j) + go(i - 1, j) + go(i, j + 1) + go(i, j - 1))); for (let i = 0; i < g.length; i++) for (let j = 0; j < g[0].length; j++) b = Math.max(b, go(i, j)); return b; }),
  F('gr-rotting', 'BFS & DFS', 'Rotting oranges', 'medium', ['orangesRotting', [['grid', 'number[][]']], 'number'],
    '0 = empty, 1 = fresh orange, 2 = rotten. Each minute, fresh oranges next to a rotten one (up/down/left/right) rot. Return the minutes until none are fresh, or -1 if some never rot.\n\nExample: [[2,1,1],[1,1,0],[0,1,1]] → 4', [[[[2, 1, 1], [1, 1, 0], [0, 1, 1]]], [[[2, 1, 1], [0, 1, 1], [1, 0, 1]]], [[[0, 2]]], [[[1]]]],
    (grid) => { const g = grid.map((x) => [...x]); let q = [], fresh = 0, t = 0; g.forEach((r, i) => r.forEach((v, j) => (v === 2 ? q.push([i, j]) : v === 1 ? fresh++ : 0))); while (q.length && fresh) { const nq = []; for (const [i, j] of q) for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (g[a]?.[b] === 1) { g[a][b] = 2; fresh--; nq.push([a, b]); } q = nq; t++; } return fresh ? -1 : t; }, { must_do: true }),
  F('gr-shortest-grid', 'BFS & DFS', 'Shortest path in a maze', 'medium', ['shortestPathMaze', [['maze', 'string[]']], 'number'],
    'Each string is a row: "." is open, "#" is a wall. Moving up/down/left/right, return the fewest steps from the top-left to the bottom-right cell, or -1.\n\nExample: ["..#", "#..", "..."] → 4', [[['..#', '#..', '...']], [['.#', '#.']], [['.']], [['....', '.##.', '....']]],
    (m) => { const R = m.length, C = m[0].length; if (m[0][0] === '#') return -1; const d = m.map((r) => [...r].map(() => -1)); d[0][0] = 0; const q = [[0, 0]]; while (q.length) { const [i, j] = q.shift(); for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < R && b < C && m[a][b] === '.' && d[a][b] < 0) { d[a][b] = d[i][j] + 1; q.push([a, b]); } } return d[R - 1][C - 1]; }),
  F('gr-bipartite', 'BFS & DFS', 'Two teams', 'medium', ['isBipartite', [['graph', 'number[][]']], 'boolean'],
    'graph[i] lists the neighbours of node i (undirected). Can the nodes be split into two teams so every edge joins different teams?\n\nExample: [[1,3],[0,2],[1,3],[0,2]] → true', [[[[1, 3], [0, 2], [1, 3], [0, 2]]], [[[1, 2, 3], [0, 2], [0, 1, 3], [0, 2]]], [[[]]], [[[1], [0], [3], [2]]]],
    (g) => { const col = Array(g.length).fill(-1); for (let s = 0; s < g.length; s++) { if (col[s] >= 0) continue; col[s] = 0; const q = [s]; while (q.length) { const x = q.shift(); for (const y of g[x]) { if (col[y] < 0) { col[y] = 1 - col[x]; q.push(y); } else if (col[y] === col[x]) return false; } } } return true; }),
  F('gr-surrounded', 'BFS & DFS', 'Capture surrounded regions', 'medium', ['solveRegions', [['board', 'string[][]']], 'string[][]'],
    'Flip every "O" that is not connected (up/down/left/right) to an "O" on the border into "X". Return the board.\n\nExample: [["X","X","X"],["X","O","X"],["X","X","O"]] → [["X","X","X"],["X","X","X"],["X","X","O"]]', [[[['X', 'X', 'X', 'X'], ['X', 'O', 'O', 'X'], ['X', 'X', 'O', 'X'], ['X', 'O', 'X', 'X']]], [[['X']]], [[['O', 'O'], ['O', 'O']]]],
    (b) => { const g = b.map((r) => [...r]), R = g.length, C = g[0].length; const keep = (i, j) => { if (i < 0 || j < 0 || i >= R || j >= C || g[i][j] !== 'O') return; g[i][j] = 'K'; keep(i + 1, j); keep(i - 1, j); keep(i, j + 1); keep(i, j - 1); }; for (let i = 0; i < R; i++) { keep(i, 0); keep(i, C - 1); } for (let j = 0; j < C; j++) { keep(0, j); keep(R - 1, j); } return g.map((r) => r.map((v) => (v === 'K' ? 'O' : 'X'))); }),

  // Topological sort
  F('gr-course-order', 'Topological Sort', 'Course order', 'medium', ['findOrder', [['n', 'number'], ['prerequisites', 'number[][]']], 'number[]'],
    '[a, b] means take b before a. Return an order to take all n courses. When several courses are available, take the smallest number first (so the answer is unique). Return [] if impossible.\n\nExample: 4, [[1,0],[2,0],[3,1],[3,2]] → [0, 1, 2, 3]', [[4, [[1, 0], [2, 0], [3, 1], [3, 2]]], [2, [[1, 0], [0, 1]]], [3, []], [5, [[0, 4], [1, 4], [2, 0], [2, 1]]]],
    (n, pre) => { const g = adj(n, pre.map(([a, b]) => [b, a]), true), ind = Array(n).fill(0); pre.forEach(([a]) => ind[a]++); const ready = [], out = []; ind.forEach((d, i) => !d && ready.push(i)); while (ready.length) { ready.sort((a, b) => a - b); const x = ready.shift(); out.push(x); for (const y of g[x]) if (--ind[y] === 0) ready.push(y); } return out.length === n ? out : []; }, { must_do: true }),
  F('gr-build-order', 'Topological Sort', 'Package build order', 'medium', ['buildOrder', [['deps', 'Record<string, string[]>']], 'string[]'],
    'deps maps each package to the packages it needs built first. Return a build order: when several are ready, pick the alphabetically smallest. Return [] if there is a cycle. Every package appears as a key.\n\nExample: {app:["ui","api"], ui:["core"], api:["core"], core:[]} → ["core","api","ui","app"]', [[{ app: ['ui', 'api'], ui: ['core'], api: ['core'], core: [] }], [{ a: ['b'], b: ['a'] }], [{ x: [], y: [] }]],
    (d) => { const ind = {}, users = {}; for (const k of Object.keys(d)) { ind[k] = d[k].length; users[k] ??= []; for (const p of d[k]) (users[p] ??= []).push(k); } const ready = Object.keys(ind).filter((k) => !ind[k]), out = []; while (ready.length) { ready.sort(); const x = ready.shift(); out.push(x); for (const u of users[x]) if (--ind[u] === 0) ready.push(u); } return out.length === Object.keys(d).length ? out : []; }),

  // Union-find
  F('gr-redundant', 'Union-Find', 'Redundant connection', 'medium', ['findRedundant', [['edges', 'number[][]']], 'number[]'],
    'A tree with nodes 1..n got one extra edge, making a cycle. Return the edge that can be removed so it is a tree again; if several work, return the one that appears last.\n\nExample: [[1,2],[1,3],[2,3]] → [2,3]', [[[[1, 2], [1, 3], [2, 3]]], [[[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]], [[[1, 2], [2, 3], [1, 3]]]],
    (e) => { const p = {}, f = (x) => (p[x] ??= x) === x ? x : (p[x] = f(p[x])); for (const [a, b] of e) { if (f(a) === f(b)) return [a, b]; p[f(a)] = f(b); } return []; }),
  F('gr-friend-circles', 'Union-Find', 'Number of provinces', 'medium', ['findCircleNum', [['m', 'number[][]']], 'number'],
    'm[i][j] = 1 means city i and city j are directly connected. A province is a group of connected cities. Return how many provinces there are.\n\nExample: [[1,1,0],[1,1,0],[0,0,1]] → 2', [[[[1, 1, 0], [1, 1, 0], [0, 0, 1]]], [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]], [[[1]]]],
    (m) => { const p = m.map((_, i) => i), f = (x) => (p[x] === x ? x : (p[x] = f(p[x]))); m.forEach((r, i) => r.forEach((v, j) => v && (p[f(i)] = f(j)))); return new Set(p.map((_, i) => f(i))).size; }),
  F('gr-accounts-emails', 'Union-Find', 'Merge accounts by email', 'hard', ['mergeAccountGroups', [['accounts', 'string[][]']], 'number'],
    'Each account is a list of emails. Two accounts belong to the same person if they share any email (directly or through other accounts). Return how many people there are.\n\nExample: [["a@x","b@x"],["c@x"],["b@x","d@x"]] → 2', [[[['a@x', 'b@x'], ['c@x'], ['b@x', 'd@x']]], [[['p'], ['p'], ['p']]], [[['1'], ['2'], ['3']]]],
    (acc) => { const p = acc.map((_, i) => i), f = (x) => (p[x] === x ? x : (p[x] = f(p[x]))), owner = {}; acc.forEach((a, i) => a.forEach((e) => { if (e in owner) p[f(i)] = f(owner[e]); else owner[e] = i; })); return new Set(p.map((_, i) => f(i))).size; }),

  // Shortest paths
  F('gr-dijkstra', 'Shortest Paths', 'Cheapest route', 'medium', ['cheapest', [['n', 'number'], ['roads', 'number[][]'], ['source', 'number'], ['dest', 'number']], 'number'],
    'roads[i] = [a, b, cost] is a two-way road. Return the lowest total cost from source to dest, or -1. Costs are positive (use Dijkstra).\n\nExample: 4, [[0,1,4],[0,2,1],[2,1,2],[1,3,1]], 0, 3 → 4', [[4, [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1]], 0, 3], [3, [[0, 1, 5]], 0, 2], [2, [[0, 1, 7]], 1, 0]],
    (n, r, s, d) => { const dist = Array(n).fill(Infinity); dist[s] = 0; for (let k = 0; k < n; k++) for (const [a, b, c] of r) { if (dist[a] + c < dist[b]) dist[b] = dist[a] + c; if (dist[b] + c < dist[a]) dist[a] = dist[b] + c; } return dist[d] === Infinity ? -1 : dist[d]; }, { must_do: true }),
  F('gr-network-delay', 'Shortest Paths', 'Signal reaches everyone', 'medium', ['networkDelay', [['times', 'number[][]'], ['n', 'number'], ['k', 'number']], 'number'],
    'times[i] = [u, v, w]: a signal from u reaches v after w (one-way). Nodes are 1..n. A signal starts at k. Return when every node has it, or -1 if some never do.\n\nExample: [[2,1,1],[2,3,1],[3,4,1]], 4, 2 → 2', [[[[2, 1, 1], [2, 3, 1], [3, 4, 1]], 4, 2], [[[1, 2, 1]], 2, 2], [[[1, 2, 1]], 2, 1]],
    (t, n, k) => { const d = Array(n + 1).fill(Infinity); d[k] = 0; for (let i = 0; i < n; i++) for (const [u, v, w] of t) if (d[u] + w < d[v]) d[v] = d[u] + w; const m = Math.max(...d.slice(1)); return m === Infinity ? -1 : m; }),
  F('gr-cheapest-k-stops', 'Shortest Paths', 'Cheapest flight within k stops', 'hard', ['cheapestFlight', [['n', 'number'], ['flights', 'number[][]'], ['src', 'number'], ['dst', 'number'], ['k', 'number']], 'number'],
    'flights[i] = [from, to, price] (one-way). Return the cheapest price from src to dst using at most k stops in between, or -1.\n\nExample: 4, [[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]], 0, 3, 1 → 700', [[4, [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]], 0, 3, 1], [3, [[0, 1, 100], [1, 2, 100], [0, 2, 500]], 0, 2, 1], [3, [[0, 1, 100], [1, 2, 100], [0, 2, 500]], 0, 2, 0]],
    (n, fl, s, d, k) => { let p = Array(n).fill(Infinity); p[s] = 0; for (let i = 0; i <= k; i++) { const q = [...p]; for (const [a, b, c] of fl) if (p[a] + c < q[b]) q[b] = p[a] + c; p = q; } return p[d] === Infinity ? -1 : p[d]; }),

  // Trees (as arrays)
  F('tr-max-depth', 'Trees', 'Depth of a tree', 'easy', ['maxDepth', [['tree', '(number | null)[]']], 'number'],
    'Return the number of levels in the binary tree (0 for an empty tree).' + TREE_NOTE + '\n\nExample: [3, 9, 20, null, null, 15, 7] → 3', [[[3, 9, 20, null, null, 15, 7]], [[]], [[1, null, 2]], [[1, 2, 3, 4, null, null, 5, 6]]],
    (a) => { const d = (n) => (n ? 1 + Math.max(d(n.left), d(n.right)) : 0); return d(tree(a)); }),
  F('tr-level-sums', 'Trees', 'Sum of each level', 'easy', ['levelSums', [['tree', '(number | null)[]']], 'number[]'],
    'Return the sum of each level, top to bottom.' + TREE_NOTE + '\n\nExample: [1, 2, 3, 4, 5, null, 6] → [1, 5, 15]', [[[1, 2, 3, 4, 5, null, 6]], [[]], [[7]], [[1, -2, 3, null, 4]]],
    (a) => { const out = []; let q = tree(a) ? [tree(a)] : []; while (q.length) { out.push(q.reduce((s, n) => s + n.val, 0)); q = q.flatMap((n) => [n.left, n.right].filter(Boolean)); } return out; }),
  F('tr-right-view', 'Trees', 'Right side view', 'medium', ['rightSideView', [['tree', '(number | null)[]']], 'number[]'],
    'Return the values you would see looking at the tree from the right: the last node of each level.' + TREE_NOTE + '\n\nExample: [1, 2, 3, null, 5, null, 4] → [1, 3, 4]', [[[1, 2, 3, null, 5, null, 4]], [[1, null, 3]], [[]], [[1, 2, 3, 4]]],
    (a) => { const out = []; let q = tree(a) ? [tree(a)] : []; while (q.length) { out.push(q[q.length - 1].val); q = q.flatMap((n) => [n.left, n.right].filter(Boolean)); } return out; }, { must_do: true }),
  F('tr-inorder', 'Trees', 'In-order traversal', 'easy', ['inorder', [['tree', '(number | null)[]']], 'number[]'],
    'Return the values in in-order (left subtree, node, right subtree).' + TREE_NOTE + '\n\nExample: [1, null, 2, 3] → [1, 3, 2]', [[[1, null, 2, 3]], [[]], [[4, 2, 6, 1, 3, 5, 7]]],
    (a) => { const o = [], go = (n) => { if (!n) return; go(n.left); o.push(n.val); go(n.right); }; go(tree(a)); return o; }),
  F('tr-is-bst', 'Trees', 'Is it a valid BST?', 'medium', ['isValidBST', [['tree', '(number | null)[]']], 'boolean'],
    'Return true if every node is greater than all values in its left subtree and smaller than all values in its right subtree.' + TREE_NOTE + '\n\nExample: [5, 1, 4, null, null, 3, 6] → false', [[[2, 1, 3]], [[5, 1, 4, null, null, 3, 6]], [[]], [[5, 4, 6, null, null, 3, 7]]],
    (a) => { const ok = (n, lo, hi) => !n || (n.val > lo && n.val < hi && ok(n.left, lo, n.val) && ok(n.right, n.val, hi)); return ok(tree(a), -Infinity, Infinity); }),
  F('tr-path-sum', 'Trees', 'Root-to-leaf path sum', 'easy', ['hasPathSum', [['tree', '(number | null)[]'], ['target', 'number']], 'boolean'],
    'Return true if some path from the root down to a leaf adds up to target.' + TREE_NOTE + '\n\nExample: [5,4,8,11,null,13,4,7,2,null,null,null,1], 22 → true', [[[5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1], 22], [[1, 2, 3], 5], [[], 0], [[1, 2], 1]],
    (a, t) => { const go = (n, s) => !!n && (!n.left && !n.right ? s + n.val === t : go(n.left, s + n.val) || go(n.right, s + n.val)); return go(tree(a), 0); }),
  F('tr-symmetric', 'Trees', 'Mirror image', 'easy', ['isSymmetric', [['tree', '(number | null)[]']], 'boolean'],
    'Return true if the tree is a mirror of itself around its centre.' + TREE_NOTE + '\n\nExample: [1, 2, 2, 3, 4, 4, 3] → true', [[[1, 2, 2, 3, 4, 4, 3]], [[1, 2, 2, null, 3, null, 3]], [[1]], [[]]],
    (a) => { const m = (x, y) => (!x && !y) || (!!x && !!y && x.val === y.val && m(x.left, y.right) && m(x.right, y.left)); const r = tree(a); return !r || m(r.left, r.right); }),
  F('tr-kth-smallest', 'Trees', 'Kth smallest in a BST', 'medium', ['kthSmallest', [['tree', '(number | null)[]'], ['k', 'number']], 'number'],
    'The tree is a binary search tree. Return its kth smallest value (k starts at 1).' + TREE_NOTE + '\n\nExample: [5, 3, 6, 2, 4, null, null, 1], 3 → 3', [[[3, 1, 4, null, 2], 1], [[5, 3, 6, 2, 4, null, null, 1], 3], [[2, 1, 3], 3]],
    (a, k) => { const o = [], go = (n) => { if (!n) return; go(n.left); o.push(n.val); go(n.right); }; go(tree(a)); return o[k - 1]; }),
  L('tr-lca-binary', 'Trees', 'Lowest common ancestor (binary tree)', 'medium', 'lowest-common-ancestor-of-a-binary-tree'),
  L('tr-construct', 'Trees', 'Build a tree from preorder and inorder', 'medium', 'construct-binary-tree-from-preorder-and-inorder-traversal'),
  L('tr-max-path', 'Trees', 'Binary tree maximum path sum', 'hard', 'binary-tree-maximum-path-sum'),

  M('gr-q-bfs-dfs', 'BFS & DFS', 'BFS or DFS?', 'easy', 'You need the fewest moves between two cells in an unweighted grid. Which search do you use?',
    ['Breadth-first search', 'Depth-first search', 'Binary search', 'Dijkstra with negative weights'], 0, 'BFS explores in rings of increasing distance, so the first time it reaches a cell is via a shortest path.'),
  M('gr-q-dijkstra-neg', 'Shortest Paths', 'Negative edges', 'medium', 'Why does Dijkstra\'s algorithm fail with negative edge weights?',
    ['It assumes a node\'s distance is final once it is taken from the queue', 'It cannot store negative numbers', 'It only works on trees', 'It is too slow'], 0, 'With negative edges a cheaper path can show up later through an unvisited node. Bellman-Ford handles negative weights.'),
  M('gr-q-topo', 'Topological Sort', 'Topological order exists when...', 'easy', 'A topological order of a directed graph exists exactly when:',
    ['The graph has no cycles', 'The graph is connected', 'Every node has an edge', 'The graph is undirected'], 0, 'A cycle means some task must come before itself, so no order works.'),
  M('gr-q-complexity', 'BFS & DFS', 'BFS complexity', 'medium', 'With V nodes and E edges stored as adjacency lists, what does BFS cost?',
    ['O(V + E)', 'O(V²)', 'O(E log V)', 'O(V · E)'], 0, 'Each node is queued once and each edge is looked at once (twice for undirected).'),
];
