-- AI Interviewer: one row per mock interview. Written only by the "interview" Edge Function (service role);
-- members can read and delete their own interviews, nothing else.
create table if not exists public.interviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles(id) on delete cascade,
  role        text not null,
  role_title  text not null,
  level       text not null,
  kind        text not null check (kind in ('full', 'technical', 'coding', 'behavioral')),
  lang        text not null default 'python',
  status      text not null default 'live' check (status in ('live', 'done', 'abandoned')),
  stage       text not null default 'intro',
  -- [{ who: 'ai' | 'me', text, code?, lang?, run?, at }]
  turns       jsonb not null default '[]',
  -- current coding task { title, prompt, language, starter, examples }
  task        jsonb,
  -- role context sent at start { blurb, topics }
  meta        jsonb not null default '{}',
  report      jsonb,
  score       int,
  created_at  timestamptz not null default now(),
  ended_at    timestamptz
);
create index if not exists interviews_user_idx on public.interviews (user_id, created_at desc);

alter table public.interviews enable row level security;
drop policy if exists interviews_read on public.interviews;
create policy interviews_read on public.interviews for select to authenticated using (user_id = auth.uid()::text);
drop policy if exists interviews_delete on public.interviews;
create policy interviews_delete on public.interviews for delete to authenticated using (user_id = auth.uid()::text);
revoke all on public.interviews from anon, public;
grant select, delete on public.interviews to authenticated;

alter table public.interviews add column if not exists meta jsonb not null default '{}';
