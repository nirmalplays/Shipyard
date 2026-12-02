// Creates (or resets) a ready-to-use admin account: email already confirmed, profile done, placed in a Pod
// and groups, admin + Pool moderator. Nothing is stored in the repo; the password is only passed in here.
// Usage: npm run db:create-admin -- admin@example.com "password" ["Display Name"] [username]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const [email, password, name = 'Shipyard Support', username = 'shipyard.support'] = process.argv.slice(2);
if (!email?.includes('@') || !password || password.length < 6) {
  console.error('Usage: npm run db:create-admin -- admin@example.com "password (6+ chars)" ["Display Name"] [username]');
  process.exit(1);
}

const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  await c.query('begin');
  await c.query('create extension if not exists pgcrypto with schema extensions');
  let uid = (await c.query(`select id from auth.users where lower(email) = lower($1)`, [email])).rows[0]?.id;
  if (uid) {
    await c.query(
      `update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()), banned_until = null, updated_at = now() where id = $1`,
      [uid, password],
    );
    console.log('Account existed: password reset and email confirmed.');
  } else {
    uid = (
      await c.query(
        `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
           raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
           confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, reauthentication_token)
         values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', lower($1),
           extensions.crypt($2, extensions.gen_salt('bf')), now(),
           '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '')
         returning id`,
        [email, password],
      )
    ).rows[0].id;
    await c.query(
      `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1::text::uuid, $1::text, jsonb_build_object('sub', $1::text, 'email', lower($2::text), 'email_verified', true), 'email', now(), now(), now())`,
      [uid, email],
    );
    console.log('Account created with the email already confirmed.');
  }

  const has = (await c.query(`select 1 from profiles where id = $1`, [uid])).rowCount;
  if (!has) {
    await c.query(
      `insert into profiles (id, username, name, role, stack, experience, goal, city, college, status_tag, bio, title)
       values ($1, $2, $3, 'Shipyard team', '{}', 'advanced', 'job', 'Chennai', '', 'Here to help',
               'Shipyard support. Questions, reports or ideas: message us here.', 'Shipyard Support')`,
      [uid, username, name],
    );
  }
  await c.query(`update profiles set is_admin = true, is_pool_mod = true where id = $1`, [uid]);

  // Place into a Pod + groups exactly like a normal signup (runs as that user).
  const placed = (await c.query(`select 1 from conversation_members m join conversations cv on cv.id = m.conversation_id where m.user_id = $1 and cv.kind = 'pod'`, [uid])).rowCount;
  if (!placed) {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]);
    await c.query('set local role authenticated');
    await c.query('select place_new_member()');
    await c.query('reset role');
  }
  await c.query('commit');
  console.log(`Ready: ${email} is an admin and Pool moderator (profile @${username}). Sign in with it in the app.`);
} catch (e) {
  await c.query('rollback').catch(() => {});
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
