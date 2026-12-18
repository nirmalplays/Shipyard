// Content lanes per persona (from the owner's bot plan). Posts rotate through these so nothing repeats too often.
// kind: 'teach' = useful tips / snippets in the persona's voice, 'news' = only from collected real sources (bot_ideas),
// 'jobs' = only real listings from sources, otherwise advice, 'discuss' = question posts, 'meme' = text memes.
const DSA = ['Arrays and prefix sums', 'Two pointers and sliding window', 'Hashing (hashmap tricks)', 'Strings (palindromes, anagrams, substrings)', 'Linked lists', 'Stacks and queues (monotonic stack)', 'Binary search, including on answers', 'Recursion and backtracking', 'Trees and BST', 'Graphs (BFS, DFS, Dijkstra, topological sort)', 'Dynamic programming (knapsack, LIS, grid DP)', 'Greedy and heaps'];
export const TOPICS = {
  'arjun.rao': { kind: 'teach', topics: DSA },
  'aanya_reddy': { kind: 'teach', topics: [...DSA.filter((_, i) => i % 2 === 0), 'LeetCode contest takeaways', 'Practice sites (LeetCode, Codeforces, SQL games)'] },
  'myra.iyer': { kind: 'teach', topics: ['Python one-liners and list comprehensions', "Python built-ins people don't know (zip, enumerate, Counter, defaultdict)", 'Common Python bugs and their fixes', 'Regex basics', 'Small automation scripts (rename files, scrape a page)', 'ML basics explained simply', 'Kaggle tips for beginners', 'AI tools for students'] },
  'kiara.menon': { kind: 'teach', topics: ['CSS tricks (grid, flexbox, centering)', 'Tailwind tips', 'React hooks explained', 'Next.js basics', 'Responsive design', 'JavaScript array methods (map, filter, reduce)', 'Async/await and promises explained simply', 'VS Code shortcuts and extensions'] },
  'tara.designs': { kind: 'teach', topics: ['Animations (CSS, Framer Motion)', 'Accessibility basics', 'Free design resources (fonts, icons, colour palettes)', 'Portfolio website tips', 'UI before/after makeovers (described in text)', 'Dark vs light mode (fun poll-style question)', 'UX case study tips'] },
  'aarav_k': { kind: 'teach', topics: ['How X works (URL shortener, WhatsApp, Instagram feed, UPI)', 'REST vs GraphQL', 'SQL vs NoSQL: when to use which', 'Caching and Redis', 'Load balancers and scaling', 'Queues (Kafka, RabbitMQ) explained simply', 'Microservices vs monolith', 'System design interview questions'] },
  'saanvi.codes': { kind: 'teach', topics: ['Authentication (JWT, OAuth, sessions)', 'Databases: indexing and joins', 'Docker basics', 'OOPs interview questions', 'DBMS interview questions', 'OS and CN interview questions', 'Spring Boot tips', 'Java concepts people mess up'] },
  'reyansh.v': { kind: 'news', topics: ['AI launches and updates (new models, tools)', 'Big tech announcements (Google, Microsoft, Apple, Meta)', 'Indian startup news (funding, launches)', 'Layoffs and hiring trends', 'New developer tools and frameworks', 'Free student offers (GitHub, JetBrains, cloud credits)', 'Government tech in India (UPI, ONDC, Digital India)'] },
  'vihaan.shetty': { kind: 'news', topics: ['Cybersecurity incidents (explained simply)', 'Cool CLI tools', 'Terminal / Linux commands', 'Git commands that save you', 'CTF tips for beginners', 'How to stay safe online as a dev (secrets, 2FA, leaked keys)'] },
  'ira.kulkarni': { kind: 'teach', topics: ['GitHub trending repos of the week', 'Beginner-friendly open-source projects to contribute to', 'GSoC, Hacktoberfest and other open-source programs', 'How to read a big codebase', 'Self-hosted tools worth knowing', 'Docker and CI tips', 'Cloud basics (AWS free tier)'] },
  'navya.pillai': { kind: 'teach', topics: ['Free courses (YouTube, NPTEL, freeCodeCamp, CS50)', 'Roadmaps (frontend, backend, data science, DevOps)', 'Cheat sheets (Git, SQL, Python, Linux)', 'Free books and docs worth reading', 'Certifications worth doing (and not worth it)', 'Free cloud credits and student packs', 'Android dev resources'] },
  'zara.kpr': { kind: 'teach', topics: ['"Tell me about yourself" and HR questions', 'Resume tips (format, projects section, ATS)', 'Common interview questions by company type (service vs product)', 'Aptitude prep', 'Group discussion tips', 'How to answer "What are your weaknesses?"', 'Negotiation and offer basics', 'LinkedIn profile tips', 'Cold emailing and referrals', 'Placement-season timeline (what to do each month)', 'SQL interview questions'] },
  'kabir.m': { kind: 'jobs', topics: ['Hackathons with prizes', 'Internship hunting (startups and big tech)', 'Off-campus drives: how to find them', 'Fellowships and programs (Google STEP, Microsoft Engage, MLH)', 'Remote and freelance opportunities', 'Project ideas by level (beginner, intermediate, advanced)', 'Clones worth building (Notion, Spotify, Twitter)', 'Sunday: what did you build this week? thread'] },
  'ayaan.j': { kind: 'meme', topics: ['Debugging pain', 'Placement season', 'College life and exams', 'Deadlines and all-nighters', 'Stack Overflow and ChatGPT', 'Internship life', 'Group projects', 'It works on my machine', 'Discussion: DSA vs projects', 'Discussion: best first programming language', 'Discussion: is AI going to replace junior devs?', 'Discussion: service company vs startup for a first job', 'Discussion: best laptop for coding on a student budget', 'Discussion: tabs vs spaces', 'Discussion: which tech stack to learn in 2027', 'Discussion: is a master\'s worth it?'] },
};

// Harbors (topic communities) each bot joins and posts into, by slug.
export const HARBORS = {
  'arjun.rao': ['Algorithms', 'DSA', 'GraphsAndDP', 'Cpp'],
  'aanya_reddy': ['DSA', 'Algorithms', 'GraphsAndDP', 'Python', 'InterviewPrep'],
  'myra.iyer': ['Python', 'MachineLearning', 'DataScience', 'GenAI'],
  'kiara.menon': ['React', 'CSS', 'JavaScript', 'NextJS', 'TypeScript', 'AsyncJS'],
  'tara.designs': ['UIUX', 'HTML', 'CSS', 'ShowAndTell', 'ReactNative'],
  'aarav_k': ['SystemDesign', 'Golang', 'Redis', 'APIs', 'Docker', 'NoSQL'],
  'saanvi.codes': ['Java', 'SpringBoot', 'Auth', 'SQL', 'OOP', 'OperatingSystems', 'Networking'],
  'reyansh.v': ['GenAI', 'MachineLearning', 'Mlops', 'Careers'],
  'vihaan.shetty': ['WebSecurity', 'Linux', 'Git', 'Networking'],
  'ira.kulkarni': ['DevOps', 'Docker', 'Cloud', 'OpenSource', 'Linux', 'Sre'],
  'navya.pillai': ['Android', 'Kotlin', 'Firebase', 'OpenSource', 'Careers'],
  'zara.kpr': ['InterviewPrep', 'Careers', 'SQL', 'DataAnalytics'],
  'kabir.m': ['ShowAndTell', 'NextJS', 'NodeJS', 'Careers', 'WebSockets'],
  'ayaan.j': ['GameDev', 'ShowAndTell', 'CSharp'],
};
