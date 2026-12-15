// Networking.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'networking';
export const meta = { title: 'Networking', blurb: 'HTTP, DNS, TCP/UDP, TLS, ports and what happens when you hit enter on a URL.', skill_topic: 'networking', sort: 40 };

export const problems = [
  M('nw-q-tcp-udp', 'Transport', 'TCP vs UDP', 'easy', 'Which is true?',
    ['TCP guarantees ordered, reliable delivery; UDP does not, but has less overhead', 'UDP is always more secure', 'TCP is only for video', 'They are the same'], 0, 'Video calls and games often use UDP because a late packet is useless anyway.', { must_do: true }),
  M('nw-q-dns', 'DNS', 'What DNS does', 'easy', 'What does DNS do?',
    ['Turns a domain name into an IP address', 'Encrypts traffic', 'Speeds up downloads', 'Stores cookies'], 0, ''),
  M('nw-q-https', 'Security', 'What HTTPS adds', 'easy', 'What does HTTPS add over HTTP?',
    ['Encryption and proof of the server\'s identity (TLS)', 'Faster pages', 'Bigger requests', 'Caching'], 0, ''),
  M('nw-q-status-401-403', 'HTTP', '401 vs 403', 'medium', 'What is the difference between 401 and 403?',
    ['401: not signed in (or bad credentials); 403: signed in but not allowed', 'They are the same', '401 is a server error', '403 means not found'], 0, '', { must_do: true }),
  M('nw-q-status-5xx', 'HTTP', 'Status families', 'easy', 'A 5xx status code means:',
    ['The server failed to handle a valid request', 'The client sent a bad request', 'A redirect', 'Success'], 0, '2xx success, 3xx redirect, 4xx client error, 5xx server error.'),
  M('nw-q-idempotent', 'HTTP', 'Idempotent methods', 'medium', 'Which HTTP method is NOT idempotent by design?',
    ['POST', 'PUT', 'DELETE', 'GET'], 0, 'Repeating a PUT or DELETE leaves the same result; repeating a POST can create two records.'),
  M('nw-q-cors', 'Browser', 'CORS', 'medium', 'A browser blocks your frontend at app.com from reading an API at api.com. What fixes it?',
    ['The API sends Access-Control-Allow-Origin allowing app.com', 'The frontend sets a CORS header on its request', 'Switching to HTTP', 'Disabling JavaScript'], 0, 'CORS is enforced by the browser but granted by the server.'),
  M('nw-q-url-enter', 'Basics', 'Typing a URL', 'medium', 'Put the first steps in order after typing a URL: DNS lookup, TCP connection, TLS handshake, HTTP request.',
    ['DNS lookup → TCP connection → TLS handshake → HTTP request', 'TCP → DNS → HTTP → TLS', 'HTTP request → DNS → TLS → TCP', 'TLS → DNS → TCP → HTTP'], 0, ''),
  M('nw-q-cache-control', 'HTTP', 'Caching headers', 'medium', 'Which header tells browsers how long they may reuse a response without asking the server?',
    ['Cache-Control: max-age=...', 'Content-Type', 'Authorization', 'Accept-Language'], 0, ''),
  M('nw-q-websocket', 'Realtime', 'WebSockets', 'medium', 'Why use a WebSocket for a chat app instead of polling every second?',
    ['One open two-way connection lets the server push messages instantly with less overhead', 'WebSockets are encrypted and HTTP is not', 'Polling is not allowed by browsers', 'WebSockets cache messages'], 0, ''),
  M('nw-q-load-balancer', 'Infrastructure', 'Load balancers', 'easy', 'What does a load balancer do?',
    ['Spreads incoming requests across several servers', 'Compresses files', 'Stores the database', 'Resolves domain names'], 0, ''),
  M('nw-q-cdn', 'Infrastructure', 'CDNs', 'easy', 'Why serve images through a CDN?',
    ['Copies are served from servers near the user, so they load faster', 'It makes images smaller in pixels', 'It is required for HTTPS', 'It hides images from search engines'], 0, ''),
  T('nw-t-https-port', 'Ports', 'Default HTTPS port', 'easy', 'What is the default port for HTTPS?', ['443'], 'HTTP is 80.'),
  T('nw-t-ssh-port', 'Ports', 'Default SSH port', 'easy', 'What is the default port for SSH?', ['22'], ''),
  T('nw-t-status-created', 'HTTP', 'Created', 'easy', 'Which status code should an API return after successfully creating a resource with POST?', ['201', '201 Created'], ''),
  T('nw-t-status-not-found', 'HTTP', 'Not found', 'easy', 'Which status code means the resource does not exist?', ['404', '404 Not Found'], ''),
  T('nw-t-status-rate', 'HTTP', 'Too many requests', 'medium', 'Which status code means the client is being rate limited?', ['429', '429 Too Many Requests'], 'Often sent with a Retry-After header.'),
];
