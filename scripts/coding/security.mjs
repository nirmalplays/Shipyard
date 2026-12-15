// Web security.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'security';
export const meta = { title: 'Web Security', blurb: 'XSS, SQL injection, CSRF, passwords, tokens and secrets: the basics every developer needs.', skill_topic: 'security', sort: 44 };

export const problems = [
  M('se-q-sqli', 'Injection', 'Stopping SQL injection', 'easy', 'What is the right way to stop SQL injection?',
    ['Parameterised queries (placeholders), never string-built SQL', 'Removing quotes from input', 'Hiding error messages', 'Using POST instead of GET'], 0, '', { must_do: true }),
  M('se-q-xss', 'XSS', 'Cross-site scripting', 'easy', 'What is XSS?',
    ['An attacker gets their script to run in other users\' browsers on your site', 'A database crash', 'A slow server', 'Stealing the server\'s password file'], 0, 'Escape output by default (frameworks like React do) and avoid inserting raw HTML.'),
  M('se-q-hash', 'Passwords', 'Storing passwords', 'easy', 'How should passwords be stored?',
    ['Hashed with a slow, salted algorithm like bcrypt or Argon2', 'Encrypted with a key in the code', 'Plain text in a private table', 'Hashed with plain MD5'], 0, '', { must_do: true }),
  M('se-q-csrf', 'CSRF', 'CSRF', 'medium', 'What does a CSRF attack abuse?',
    ['The browser automatically sending the victim\'s cookies to your site from another site\'s request', 'Weak passwords', 'Open ports', 'Unescaped HTML'], 0, 'SameSite cookies and CSRF tokens defend against it.'),
  M('se-q-jwt-storage', 'Tokens', 'Where to keep tokens', 'medium', 'What is the main risk of keeping an auth token in localStorage?',
    ['Any script that runs on the page (for example through XSS) can read it', 'It expires immediately', 'It is sent to every site', 'It is too small'], 0, 'httpOnly cookies cannot be read by scripts, but then you need CSRF protection.'),
  M('se-q-secrets', 'Secrets', 'Secrets in code', 'easy', 'You accidentally pushed an API key to a public repo. What do you do first?',
    ['Revoke or rotate the key immediately', 'Delete the commit and hope', 'Make the repo private and keep the key', 'Rename the variable'], 0, 'Assume it was copied the moment it went public; bots scan GitHub constantly.'),
  M('se-q-least-privilege', 'Principles', 'Least privilege', 'easy', 'The principle of least privilege means:',
    ['Give every user, service and key only the access it needs', 'Give admins every permission', 'Use the fewest passwords', 'Allow guest access'], 0, ''),
  M('se-q-idor', 'Access control', 'IDOR', 'medium', 'Changing /api/invoices/101 to /api/invoices/102 shows someone else\'s invoice. What is missing?',
    ['A server-side check that the invoice belongs to the signed-in user', 'HTTPS', 'A longer id', 'Rate limiting'], 0, 'Never trust ids from the client without an ownership check (or row-level security).'),
  M('se-q-https-only', 'Transport', 'Mixed content', 'easy', 'Why should login forms only be served over HTTPS?',
    ['Otherwise anyone on the network can read the password in transit', 'HTTPS pages rank lower', 'Browsers forbid forms on HTTP', 'It makes the form shorter'], 0, ''),
  M('se-q-rate-login', 'Auth', 'Brute force', 'medium', 'What best defends a login endpoint against password guessing?',
    ['Rate limiting and lockouts per account and IP, plus 2FA', 'A longer username', 'Hiding the login page', 'Using GET for login'], 0, ''),
  T('se-t-header-csp', 'Headers', 'Name the header', 'medium', 'Which HTTP response header tells the browser which sources of scripts, styles and images a page may load? (Full header name.)', ['Content-Security-Policy'], 'A strict CSP is a strong second layer against XSS.'),
];
