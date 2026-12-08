// Vercel Routing Middleware for the admin website. Copied into dist-admin/ before each deploy.
// Every request needs HTTP Basic credentials: the browser shows its own password box and the admin site's files
// are not served until the password is right. The password lives in the ADMIN_GATE_PASSWORD env var of the
// shipyard-admin Vercel project (never in this repo). Any username works. Signing in to the console afterwards
// still needs an admin account.
export const config = { matcher: '/:path*' };

function same(a, b) {
  // Constant-time compare so response time doesn't leak how much of the password matched.
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default function middleware(request) {
  const want = process.env.ADMIN_GATE_PASSWORD;
  // No password configured: stay closed instead of open.
  if (!want) return new Response('Admin site is locked.', { status: 503 });
  const header = request.headers.get('authorization') || '';
  if (header.startsWith('Basic ')) {
    try {
      const decoded = atob(header.slice(6));
      const pass = decoded.slice(decoded.indexOf(':') + 1);
      if (same(pass, want)) return undefined; // let the request through
    } catch {
      // fall through to the challenge
    }
  }
  return new Response('Password required.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Shipyard admin", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}
