// Career Playground: roles people train for, each as a skill tree over Skill Check topics (skill_topics ids).
// Tiers are learned in order: Foundations -> Core -> Advanced. Mastery per topic comes from topic_mastery (every test).

export interface RoleTier {
  name: 'Foundations' | 'Core' | 'Advanced';
  topics: string[];
}
export interface Role {
  id: string;
  title: string;
  group: 'Engineering' | 'Data and AI' | 'Infrastructure' | 'Product and design' | 'Customer-facing';
  blurb: string;
  aliases: string[];
  tiers: RoleTier[];
}

const R = (
  id: string,
  title: string,
  group: Role['group'],
  blurb: string,
  aliases: string[],
  f: string[],
  c: string[],
  a: string[],
): Role => ({ id, title, group, blurb, aliases, tiers: [{ name: 'Foundations', topics: f }, { name: 'Core', topics: c }, { name: 'Advanced', topics: a }] });

export const ROLES: Role[] = [
  R('sde', 'Software Engineer (SDE)', 'Engineering', 'Product companies and service majors: DSA rounds, CS fundamentals, then design.',
    ['sde', 'software developer', 'software engineer', 'swe', 'developer', 'programmer', 'graduate engineer'],
    ['dsa_arrays', 'dsa_algo', 'oop', 'git'], ['dsa_graphs', 'sql', 'os', 'networking'], ['system_design', 'testing', 'caching']),
  R('frontend', 'Frontend Engineer', 'Engineering', 'Interfaces people touch: JavaScript, React, performance and accessibility.',
    ['frontend', 'front end', 'ui developer', 'react developer', 'web developer'],
    ['html', 'css', 'js_basics', 'git'], ['react_hooks', 'typescript', 'async_js', 'web_perf'], ['nextjs', 'testing', 'security']),
  R('backend', 'Backend Engineer', 'Engineering', 'APIs, databases and the systems behind every app.',
    ['backend', 'back end', 'api developer', 'server developer'],
    ['node_api', 'sql', 'git', 'networking'], ['api_design', 'auth', 'caching', 'nosql'], ['system_design', 'docker', 'security', 'websockets']),
  R('fullstack', 'Full-Stack Developer', 'Engineering', 'Ship whole features end to end, front to database.',
    ['full stack', 'fullstack', 'mern', 'mean'],
    ['html', 'css', 'js_basics', 'sql'], ['react_hooks', 'node_api', 'api_design', 'auth'], ['nextjs', 'system_design', 'docker', 'caching']),
  R('java_backend', 'Java Backend Developer', 'Engineering', 'Spring Boot services, the backbone of banks, product and service companies.',
    ['java developer', 'spring', 'spring boot', 'java backend'],
    ['java', 'oop', 'sql', 'git'], ['spring', 'api_design', 'auth', 'dsa_algo'], ['system_design', 'caching', 'docker']),
  R('python_backend', 'Python Backend Developer', 'Engineering', 'Django and API work, often next to data and AI teams.',
    ['python developer', 'django', 'flask', 'fastapi'],
    ['python', 'sql', 'git', 'oop'], ['django', 'api_design', 'auth', 'nosql'], ['caching', 'docker', 'system_design']),
  R('android', 'Android Developer', 'Engineering', 'Kotlin and Jetpack apps for the world’s biggest mobile platform.',
    ['android', 'kotlin developer', 'mobile developer'],
    ['kotlin', 'oop', 'git'], ['android', 'api_design', 'sql'], ['testing', 'security', 'system_design']),
  R('mobile_cross', 'Mobile Developer (React Native / Flutter)', 'Engineering', 'One codebase, both stores: React Native or Flutter.',
    ['react native', 'flutter', 'cross platform', 'mobile app developer'],
    ['js_basics', 'oop', 'git'], ['react_native', 'flutter', 'api_design'], ['testing', 'auth', 'web_perf']),
  R('ios', 'iOS Developer', 'Engineering', 'Swift apps for iPhone and iPad.',
    ['ios', 'swift', 'iphone developer'],
    ['oop', 'git', 'dsa_arrays'], ['ios', 'api_design', 'sql'], ['testing', 'security']),
  R('embedded', 'Embedded / Systems Engineer', 'Engineering', 'Close to the metal: C, C++, operating systems and performance.',
    ['embedded', 'systems engineer', 'firmware', 'c developer', 'c++ developer'],
    ['c_lang', 'cpp', 'os'], ['dsa_algo', 'linux', 'networking'], ['rust', 'system_design']),
  R('qa_sdet', 'QA / SDET', 'Engineering', 'Test automation and quality: the engineers who keep releases safe.',
    ['qa', 'sdet', 'tester', 'test engineer', 'automation engineer'],
    ['js_basics', 'git', 'sql'], ['testing', 'api_design', 'linux'], ['devops', 'web_perf', 'security']),
  R('web3', 'Blockchain Developer', 'Engineering', 'Smart contracts and the security mindset they need.',
    ['web3', 'blockchain', 'solidity', 'smart contract'],
    ['js_basics', 'dsa_arrays', 'git'], ['web3', 'security', 'api_design'], ['system_design', 'auth']),

  R('fde', 'Forward Deployed Engineer', 'Customer-facing', 'Engineer who sits with customers: integrates the product into their systems, debugs live, ships fixes fast.',
    ['forward deployed', 'fde', 'deployment strategist', 'field engineer', 'deployed engineer'],
    ['python', 'sql', 'api_design', 'git'], ['customer_eng', 'auth', 'linux', 'networking'], ['system_design', 'cloud', 'data_analytics', 'genai']),
  R('solutions_eng', 'Solutions / Sales Engineer', 'Customer-facing', 'Explain, demo and design solutions with customers before and after the sale.',
    ['solutions engineer', 'sales engineer', 'solutions architect', 'pre-sales', 'technical consultant'],
    ['api_design', 'sql', 'networking'], ['customer_eng', 'auth', 'cloud'], ['product_sense', 'system_design', 'security']),
  R('dev_advocate', 'Developer Advocate', 'Customer-facing', 'Teach developers your platform: docs, demos, talks and community.',
    ['developer advocate', 'devrel', 'developer relations', 'technical evangelist'],
    ['js_basics', 'api_design', 'git'], ['customer_eng', 'node_api', 'product_sense'], ['genai', 'cloud']),

  R('devops', 'DevOps Engineer', 'Infrastructure', 'Pipelines, containers and cloud: getting code to production safely.',
    ['devops', 'build engineer', 'release engineer', 'platform engineer'],
    ['linux', 'git', 'networking'], ['docker', 'devops', 'cloud'], ['sre', 'security', 'system_design']),
  R('sre', 'Site Reliability Engineer', 'Infrastructure', 'Keep production up: monitoring, incidents and scaling.',
    ['sre', 'site reliability', 'production engineer', 'reliability'],
    ['linux', 'networking', 'os'], ['sre', 'docker', 'cloud', 'devops'], ['system_design', 'caching']),
  R('cloud', 'Cloud Engineer', 'Infrastructure', 'Design and run workloads on AWS, GCP and Azure.',
    ['cloud', 'aws', 'azure', 'gcp', 'cloud architect'],
    ['linux', 'networking', 'git'], ['cloud', 'docker', 'devops'], ['security', 'sre', 'system_design']),
  R('security', 'Security Engineer', 'Infrastructure', 'Find and fix weaknesses before attackers do.',
    ['security', 'cybersecurity', 'appsec', 'pentester', 'security analyst'],
    ['networking', 'linux', 'os'], ['security', 'auth', 'api_design'], ['cloud', 'system_design']),

  R('data_analyst', 'Data Analyst', 'Data and AI', 'Turn data into decisions: SQL, statistics and dashboards.',
    ['data analyst', 'business analyst', 'bi analyst', 'analytics'],
    ['sql', 'statistics', 'data_analytics'], ['python', 'data_science'], ['product_sense', 'ml_basics']),
  R('data_scientist', 'Data Scientist', 'Data and AI', 'Models and experiments that answer real business questions.',
    ['data scientist', 'data science'],
    ['python', 'statistics', 'sql'], ['data_science', 'ml_basics', 'data_analytics'], ['genai', 'mlops']),
  R('data_engineer', 'Data Engineer', 'Data and AI', 'Pipelines and warehouses that every analyst depends on.',
    ['data engineer', 'etl', 'big data'],
    ['sql', 'python', 'linux'], ['nosql', 'data_analytics', 'cloud', 'docker'], ['system_design', 'caching', 'devops']),
  R('ml_engineer', 'ML Engineer', 'Data and AI', 'Train, ship and run machine learning in production.',
    ['ml engineer', 'machine learning engineer', 'mle'],
    ['python', 'statistics', 'dsa_algo'], ['ml_basics', 'data_science', 'mlops'], ['genai', 'cloud', 'system_design']),
  R('ai_engineer', 'AI Engineer (LLM apps)', 'Data and AI', 'Build products on LLMs: prompts, RAG, agents and evaluation.',
    ['ai engineer', 'llm', 'genai', 'gen ai', 'prompt engineer', 'rag'],
    ['python', 'api_design', 'git'], ['genai', 'node_api', 'nosql'], ['mlops', 'system_design', 'security']),

  R('pm', 'Product Manager (Tech)', 'Product and design', 'Decide what to build and why, with data and engineers.',
    ['product manager', 'pm', 'apm', 'associate product manager', 'product'],
    ['product_sense', 'statistics'], ['data_analytics', 'sql', 'ui_ux'], ['system_design', 'customer_eng']),
  R('uiux', 'UI/UX Designer', 'Product and design', 'Design experiences people understand at first glance.',
    ['ui ux', 'ux designer', 'ui designer', 'product designer', 'designer'],
    ['ui_ux', 'html', 'css'], ['product_sense', 'web_perf'], ['react_hooks']),
];

export const roleById = (id: string | null | undefined) => ROLES.find((r) => r.id === id) ?? null;

/** Best matches for whatever the member types ("forward deployed", "fde", "react"...). */
export function searchRoles(q: string): Role[] {
  const s = q.trim().toLowerCase();
  if (!s) return ROLES;
  const score = (r: Role) => {
    const hay = [r.title.toLowerCase(), ...r.aliases];
    if (hay.some((h) => h === s)) return 3;
    if (hay.some((h) => h.startsWith(s) || s.startsWith(h))) return 2;
    if (hay.some((h) => h.includes(s) || s.split(/\s+/).every((w) => h.includes(w)))) return 1;
    return 0;
  };
  return ROLES.map((r) => [r, score(r)] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);
}

export const MASTERED = 75;
export const GETTING_THERE = 50;
export type NodeState = 'new' | 'weak' | 'growing' | 'mastered';
export const nodeState = (pct: number | undefined): NodeState =>
  pct === undefined ? 'new' : pct >= MASTERED ? 'mastered' : pct >= GETTING_THERE ? 'growing' : 'weak';

/** Topics for the role check: all Foundations and Core topics, up to 8. */
export const roleCheckTopics = (r: Role) => [...r.tiers[0].topics, ...r.tiers[1].topics].slice(0, 8);

/** Coding sheets that drill a topic, when there is one. */
export const CODE_SHEET: Record<string, string> = {
  dsa_arrays: 'arrays', dsa_algo: 'algorithms', dsa_graphs: 'graphs', async_js: 'async_js', css: 'css', devops: 'devops',
  docker: 'docker', git: 'git', html: 'html', js_basics: 'javascript', linux: 'linux', networking: 'networking', oop: 'oop',
  os: 'os', python: 'python', react_hooks: 'react', security: 'security', sql: 'sql', system_design: 'system_design',
  testing: 'testing', typescript: 'typescript',
};
