// System design.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'system_design';
export const meta = { title: 'System Design', blurb: 'Scaling, caching, databases, queues and the trade-offs interviewers ask about.', skill_topic: 'system_design', sort: 43 };

export const problems = [
  M('sd-q-horizontal', 'Scaling', 'Scale out vs up', 'easy', 'What is horizontal scaling?',
    ['Adding more machines', 'Buying a bigger machine', 'Adding columns to a table', 'Compressing data'], 0, 'Vertical scaling is a bigger machine; it is simpler but has a ceiling.', { must_do: true }),
  M('sd-q-stateless', 'Scaling', 'Stateless servers', 'medium', 'Why keep web servers stateless (no session data in their memory)?',
    ['Any server can handle any request, so you can add or remove servers freely', 'It uses less CPU', 'It avoids needing a database', 'It is required by HTTP'], 0, 'Keep sessions in a shared store (like Redis) or in signed tokens.'),
  M('sd-q-cache-aside', 'Caching', 'Cache-aside', 'medium', 'In the cache-aside pattern, what happens on a cache miss?',
    ['The app reads from the database, then stores the result in the cache', 'The cache loads every table at startup', 'The request fails', 'The database writes to the cache automatically'], 0, ''),
  M('sd-q-invalidation', 'Caching', 'Stale caches', 'medium', 'A user updates their profile but still sees the old one. A common fix is:',
    ['Delete (invalidate) the cached profile when it is updated', 'Never cache anything', 'Cache for a year', 'Restart the server'], 0, 'A short TTL limits how stale data can get.'),
  M('sd-q-sql-nosql', 'Databases', 'SQL or NoSQL?', 'medium', 'Which situation fits a relational (SQL) database best?',
    ['Orders, payments and inventory that need transactions and joins', 'Storing huge volumes of loosely structured logs', 'A cache of computed pages', 'Real-time sensor streams only'], 0, ''),
  M('sd-q-replica', 'Databases', 'Read replicas', 'medium', 'What do read replicas help with?',
    ['Spreading read traffic across copies of the database', 'Faster writes', 'Smaller storage', 'Stronger consistency'], 0, 'Replicas lag slightly, so a user may not see their own write instantly if reads go to a replica.'),
  M('sd-q-sharding', 'Databases', 'Sharding', 'hard', 'What is a major downside of sharding a database by user id?',
    ['Queries across many users (and cross-shard joins) become hard', 'Reads become slower for one user', 'It needs fewer servers', 'It removes the need for backups'], 0, ''),
  M('sd-q-queue', 'Messaging', 'Message queues', 'medium', 'Sending a welcome email makes sign-up slow. What helps?',
    ['Put the email job on a queue and let a worker send it in the background', 'Send the email twice', 'Skip sign-up validation', 'Make the database bigger'], 0, 'Queues also absorb spikes and let you retry failed jobs.'),
  M('sd-q-cap', 'Distributed systems', 'CAP theorem', 'hard', 'During a network partition, the CAP theorem says a distributed system must choose between:',
    ['Consistency and availability', 'Speed and cost', 'Security and availability', 'Latency and throughput'], 0, ''),
  M('sd-q-rate-limit', 'APIs', 'Rate limiting', 'medium', 'Which algorithm allows short bursts but limits the average rate?',
    ['Token bucket', 'Round robin', 'Binary search', 'Bubble sort'], 0, ''),
  M('sd-q-url-shortener', 'Case studies', 'URL shortener IDs', 'medium', 'For a URL shortener, which way of making short codes avoids collisions without checking the database every time?',
    ['Encode a unique, increasing id in base62', 'Pick 4 random letters', 'Use the first 6 characters of the URL', 'Use the current second'], 0, ''),
  M('sd-q-idempotency', 'APIs', 'Payment retries', 'hard', 'A mobile client retries a "pay" request after a timeout. How do you avoid charging twice?',
    ['The client sends an idempotency key, and the server returns the first result for repeated keys', 'Ask the user to wait longer', 'Disable retries in the app', 'Charge and refund later'], 0, ''),
  M('sd-q-latency-numbers', 'Basics', 'Latency', 'medium', 'Roughly order these from fastest to slowest: memory read, SSD read, network round trip across continents.',
    ['Memory → SSD → cross-continent round trip', 'SSD → memory → network', 'Network → SSD → memory', 'All about the same'], 0, 'Nanoseconds, then tens to hundreds of microseconds, then over 100 milliseconds.'),
  T('sd-t-p99', 'Basics', 'Tail latency', 'medium', 'What do people call the response time that 99% of requests are faster than? (Short form.)', ['p99', 'P99'], 'Tail latencies matter because one page often makes many requests.'),
];
