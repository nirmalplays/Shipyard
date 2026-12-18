// Creates / refreshes the 14 persona accounts: auth user, profile (backdated a few months), avatar photo,
// bot_accounts row, Pool membership, and loads style snippets into bot_style.
// Usage: node scripts/bots/setup.mjs <avatarDir with <photo>.jpg> [style.json]
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { PERSONAS } from './personas.mjs';

const [avDir, stylePath] = process.argv.slice(2);
const env = Object.fromEntries((readFileSync('.env', 'utf8') + '\n' + readFileSync('.env.local', 'utf8')).split(/\r?\n/)
  .filter((l) => /^[A-Z_0-9]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const ref = 'kklbobgywdycxymfzkoz';
const keys = await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}` } })).json();
const service = keys.find((k) => k.name === 'service_role')?.api_key;
const H = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };
const BASE = `https://${ref}.supabase.co`;
const j = async (r) => { const t = await r.text(); if (!r.ok) throw new Error(r.status + ' ' + t.slice(0, 300)); return t ? JSON.parse(t) : null; };
const admin = (path, body, method = 'POST') => fetch(`${BASE}/auth/v1/admin/${path}`, { method, headers: H, body: body && JSON.stringify(body) }).then(j);
const rest = (path, body, method = 'POST', prefer = 'return=minimal') => fetch(`${BASE}/rest/v1/${path}`, { method, headers: { ...H, Prefer: prefer }, body: body && JSON.stringify(body) }).then(j);
const UP = 'resolution=merge-duplicates,return=minimal';
const COLORS = ['#7C5CFF', '#FF6B6B', '#22C55E', '#F59E0B', '#06B6D4', '#EC4899', '#8B5CF6', '#14B8A6'];

const list = await admin('users?per_page=1000', null, 'GET');
let i = 0;
for (const p of PERSONAS) {
  const email = `${p.username.replace(/[^a-z0-9]/g, '')}@members.shipyard-app.dev`;
  let u = list.users.find((x) => x.email === email);
  if (!u) u = await admin('users', { email, password: randomBytes(24).toString('base64url'), email_confirm: true });
  const id = u.id;
  const daysAgo = 60 + Math.floor(Math.random() * 120);
  const created = new Date(Date.now() - daysAgo * 86400000).toISOString();
  await rest('profiles', {
    id, username: p.username, name: p.name, role: p.role, bio: p.bio, city: p.city, grad_year: p.grad_year, stack: p.stack,
    experience: p.year === '2nd year' ? 'beginner' : 'intermediate', goal: p.year === 'final year' ? 'job' : 'internship',
    avatar_color: COLORS[i++ % COLORS.length], terms_version: '2026-12-09', terms_accepted_at: created,
    streak: 3 + Math.floor(Math.random() * 30), rep: 80 + Math.floor(Math.random() * 400),
  }, 'POST', UP);
  // Backdate (created_at isn't settable through the insert defaults on conflict).
  await rest(`profiles?id=eq.${id}`, { created_at: created }, 'PATCH');
  // Avatar
  const img = readFileSync(`${avDir}/${p.photo}.jpg`);
  const path = `${id}/avatar/${Date.now()}-0.jpg`;
  const up = await fetch(`${BASE}/storage/v1/object/social-media/${path}`, { method: 'POST', headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: img });
  if (!up.ok) throw new Error('upload ' + up.status + ' ' + (await up.text()));
  await rest(`profiles?id=eq.${id}`, { avatar_path: path }, 'PATCH');
  const { photo, username, name, role, bio, city, grad_year, stack, ...persona } = p;
  await rest('bot_accounts', { user_id: id, persona: { ...persona, first: name.split(' ')[0] }, posts_per_day: p.lane === 'chill' ? 1 : 2 }, 'POST', UP);
  await rest('conversation_members', { conversation_id: 'pool', user_id: id, accepted: true }, 'POST', 'resolution=ignore-duplicates,return=minimal');
  console.log('ok', p.username, id.slice(0, 8));
}

if (stylePath) {
  const st = JSON.parse(readFileSync(stylePath, 'utf8'));
  const rows = [];
  for (const s of st.snippets) rows.push({ flavour: s.flavour, snippet: s.text });
  await rest('bot_style?id=gt.0', null, 'DELETE', 'return=minimal').catch(() => {});
  for (let k = 0; k < rows.length; k += 300) await rest('bot_style', rows.slice(k, k + 300));
  console.log('style rows', rows.length);
}
