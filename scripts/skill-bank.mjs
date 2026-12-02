// Skill Check question bank. SERVER-ONLY: seeded into skill_questions / skill_answers by scripts/migrate.mjs.
// Never import this from src/ (answers must not ship in the app bundle).
// Each question: [prompt, code or '', options[4], index of the right option]

export const TOPICS = [
  { id: 'js_basics', name: 'JavaScript basics', stacks: ['React', 'React Native', 'Node.js', 'Next.js'] },
  { id: 'async_js', name: 'Async JavaScript', stacks: ['React', 'React Native', 'Node.js', 'Next.js'] },
  { id: 'react_hooks', name: 'React hooks', stacks: ['React', 'React Native', 'Next.js'] },
  { id: 'node_api', name: 'Node and APIs', stacks: ['Node.js', 'Next.js'] },
  { id: 'sql', name: 'SQL and databases', stacks: ['Node.js', 'Django', 'Python', 'Java', 'Go'] },
  { id: 'python', name: 'Python basics', stacks: ['Python', 'Django', 'ML / AI'] },
  { id: 'flutter', name: 'Flutter and Dart', stacks: ['Flutter'] },
  { id: 'java', name: 'Java basics', stacks: ['Java'] },
  { id: 'ml_basics', name: 'ML basics', stacks: ['ML / AI'] },
  { id: 'ui_ux', name: 'UI and UX basics', stacks: ['UI/UX'] },
  { id: 'devops', name: 'DevOps basics', stacks: ['DevOps', 'Go'] },
  { id: 'dsa_arrays', name: 'Arrays and strings', stacks: ['DSA', '*'] },
  { id: 'dsa_algo', name: 'Algorithms and complexity', stacks: ['DSA', 'Java', 'Go'] },
  { id: 'git', name: 'Git and tooling', stacks: ['*'] },
];

export const QUESTIONS = {
  js_basics: [
    ['What does this log?', "console.log(typeof [])", ['"array"', '"object"', '"list"', '"undefined"'], 1],
    ['Which declaration cannot be reassigned?', '', ['var', 'let', 'const', 'function'], 2],
    ['What is the result?', "console.log(2 + '2')", ['4', '"22"', 'NaN', 'TypeError'], 1],
    ['Which method returns a NEW array with only matching items?', '', ['forEach', 'map', 'filter', 'reduce'], 2],
  ],
  async_js: [
    ['What prints first?', "setTimeout(() => console.log('a'), 0);\nPromise.resolve().then(() => console.log('b'));\nconsole.log('c');", ['a', 'b', 'c', 'They print together'], 2],
    ['What does an async function always return?', '', ['A value', 'A Promise', 'undefined', 'A callback'], 1],
    ['Which runs several promises in parallel and fails fast?', '', ['Promise.all', 'Promise.any', 'Promise.race', 'for await'], 0],
    ['Where can you use `await` without an async function?', '', ['Nowhere', 'Inside loops', 'At the top level of an ES module', 'Inside callbacks'], 2],
  ],
  react_hooks: [
    ['Why does an effect run twice in development with StrictMode?', '', ['A bug in React', 'React mounts, unmounts and remounts to surface missing cleanups', 'The dependency array is empty', 'State changed twice'], 1],
    ['Which hook keeps a value across renders WITHOUT causing a re-render?', '', ['useState', 'useRef', 'useMemo', 'useEffect'], 1],
    ['What should go in the dependency array?', '', ['Nothing, ever', 'Every reactive value the effect reads', 'Only props', 'Only state setters'], 1],
    ['What is wrong here?', "if (loggedIn) {\n  const [name, setName] = useState('');\n}", ['Nothing', 'Hooks must not be called conditionally', 'useState needs a number', 'setName is unused'], 1],
  ],
  node_api: [
    ['Which HTTP status means "created"?', '', ['200', '201', '204', '302'], 1],
    ['What does `app.use(express.json())` do?', '', ['Serves JSON files', 'Parses JSON request bodies', 'Sends JSON responses', 'Validates JSON'], 1],
    ['Where should secrets like API keys live?', '', ['In the repo', 'In environment variables', 'In the frontend bundle', 'In a comment'], 1],
    ['Which method is idempotent?', '', ['POST', 'PUT', 'PATCH (always)', 'None'], 1],
  ],
  sql: [
    ['Which JOIN keeps every row from the left table?', '', ['INNER JOIN', 'LEFT JOIN', 'CROSS JOIN', 'SELF JOIN'], 1],
    ['Which clause filters AFTER grouping?', '', ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], 1],
    ['What does an index mainly speed up?', '', ['Inserts', 'Lookups and filtering', 'Backups', 'Deletes of whole tables'], 1],
    ['What does COUNT(*) count?', '', ['Non-null values', 'Rows', 'Distinct values', 'Columns'], 1],
  ],
  python: [
    ['What is the output?', 'print(len({1, 1, 2}))', ['3', '2', '1', 'Error'], 1],
    ['Which is immutable?', '', ['list', 'dict', 'tuple', 'set'], 2],
    ['What does this give?', 'print([x * 2 for x in range(3)])', ['[0, 2, 4]', '[2, 4, 6]', '[0, 1, 2]', 'Error'], 0],
    ['How do you read a dict key safely with a default?', '', ['d[key]', 'd.get(key, default)', 'd.key', 'd.find(key)'], 1],
  ],
  flutter: [
    ['Which widget rebuilds when its state changes?', '', ['StatelessWidget', 'StatefulWidget', 'Container', 'Text'], 1],
    ['What does `const` on a widget constructor help with?', '', ['Nothing', 'Skips rebuilding identical widgets', 'Makes it stateful', 'Adds animation'], 1],
    ['Which is a state-management library?', '', ['Riverpod', 'Gradle', 'Dio', 'Hive'], 0],
    ['What does `await` need in Dart?', '', ['A Stream', 'A Future inside an async function', 'An Isolate', 'Nothing'], 1],
  ],
  java: [
    ['What does `==` compare for two String objects?', '', ['Their text', 'Their references', 'Their length', 'Their hash'], 1],
    ['Which collection keeps keys sorted?', '', ['HashMap', 'TreeMap', 'ArrayList', 'HashSet'], 1],
    ['What does `final` on a variable mean?', '', ['It is static', 'It can be assigned once', 'It is private', 'It is thread-safe'], 1],
    ['Which is checked at compile time?', '', ['RuntimeException', 'IOException', 'NullPointerException', 'ArithmeticException'], 1],
  ],
  ml_basics: [
    ['Your model scores 99% on training data and 60% on test data. This is...', '', ['Underfitting', 'Overfitting', 'Data leakage only', 'Perfect'], 1],
    ['Which is a classification metric?', '', ['MSE', 'F1 score', 'R squared', 'MAE'], 1],
    ['Why split data into train and test sets?', '', ['Speed', 'To measure how it does on unseen data', 'To save memory', 'It is optional'], 1],
    ['Gradient descent moves weights...', '', ['Randomly', 'Against the gradient of the loss', 'Along the gradient', 'Only once'], 1],
  ],
  ui_ux: [
    ['Minimum comfortable touch target on mobile?', '', ['24 px', 'About 44 px', '80 px', '12 px'], 1],
    ['Good text contrast for body copy (WCAG AA)?', '', ['2:1', '4.5:1', '1.5:1', 'Any'], 1],
    ['What is a user flow?', '', ['A colour palette', 'The steps a user takes to finish a task', 'A font', 'A database'], 1],
    ['Why show an empty state?', '', ['Decoration', 'Tell people what goes here and what to do next', 'Hide errors', 'Required by law'], 1],
  ],
  devops: [
    ['What does a Dockerfile describe?', '', ['A database', 'How to build a container image', 'A git branch', 'A DNS record'], 1],
    ['CI usually runs on every...', '', ['Week', 'Push or pull request', 'Release only', 'Deploy only'], 1],
    ['Which is a reverse proxy?', '', ['Nginx', 'Postgres', 'Redis', 'Kafka'], 0],
    ['Where should production logs go?', '', ['Nowhere', 'A central log service', 'The frontend', 'Email'], 1],
  ],
  dsa_arrays: [
    ['Time to read arr[i] in an array?', '', ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'], 0],
    ['Best approach for "longest substring without repeating characters"?', '', ['Nested loops', 'Sliding window with a set or map', 'Sorting', 'Recursion only'], 1],
    ['Two pointers on a SORTED array to find a pair summing to k costs...', '', ['O(n^2)', 'O(n)', 'O(n log n)', 'O(1)'], 1],
    ['What does this return?', "'hello'.split('').reverse().join('')", ['hello', 'olleh', 'h,e,l,l,o', 'Error'], 1],
  ],
  dsa_algo: [
    ['Binary search needs the data to be...', '', ['Unique', 'Sorted', 'Small', 'Numbers only'], 1],
    ['Average time of quicksort?', '', ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'], 1],
    ['Which structure gives the next smallest item fastest?', '', ['Queue', 'Min-heap', 'Stack', 'Linked list'], 1],
    ['BFS on an unweighted graph finds...', '', ['The longest path', 'The shortest path in edges', 'A cycle only', 'A spanning tree only'], 1],
  ],
  git: [
    ['Which command makes a new branch and switches to it?', '', ['git branch -d', 'git switch -c name', 'git merge name', 'git push'], 1],
    ['You committed a secret by mistake. First step?', '', ['Delete the file', 'Revoke or rotate the secret', 'Force push', 'Ignore it'], 1],
    ['What does `git pull` do?', '', ['Uploads commits', 'Fetches and merges remote changes', 'Deletes a branch', 'Creates a tag'], 1],
    ['What is .gitignore for?', '', ['Hiding commits', 'Files git should not track', 'Ignoring errors', 'Private branches'], 1],
  ],
};
