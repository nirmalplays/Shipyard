-- Coding sheets + playground. Sheets group problems by topic (like an interview prep sheet). A problem is either
-- runnable inside Shipyard (statement, starter code per language, test cases, checked on the member's device) or a
-- link-out to a well-known practice problem elsewhere. Members tick problems Solved / Revisit; progress is private.
-- Problems are written for Shipyard (source 'Shipyard'). Idempotent.

create table if not exists public.coding_sheets (
  id          text primary key,                 -- 'dsa', 'sql', 'python', ...
  title       text not null,
  blurb       text not null default '',
  kind        text not null default 'dsa' check (kind in ('dsa', 'language', 'sql')),
  sort        int not null default 0,
  live        boolean not null default true
);

create table if not exists public.coding_problems (
  id           text primary key,                -- slug
  sheet_id     text not null references public.coding_sheets(id) on delete cascade,
  topic        text not null,
  subtopic     text not null default '',
  title        text not null,
  difficulty   text not null check (difficulty in ('easy', 'medium', 'hard')),
  sort         int not null default 0,
  must_do      boolean not null default false,
  statement    text not null default '',        -- markdown-ish plain text; empty for link-out problems
  -- runnable problems: { python: { starter }, javascript: { starter }, typescript: { starter } } or { sql: { starter } }
  langs        jsonb not null default '{}'::jsonb,
  -- function problems: entry = function name; tests = [{ args: [...], expect: ... }]
  -- sql problems: setup = schema + data SQL; tests = [{ expect_rows: [[...]], ordered: bool }]
  entry        text not null default 'solve',
  setup        text not null default '',
  tests        jsonb not null default '[]'::jsonb,
  hints        jsonb not null default '[]'::jsonb,
  external_url text,                            -- link-out practice (LeetCode etc.)
  source       text not null default 'Shipyard',
  live         boolean not null default true,
  created_at   timestamptz not null default now()
);
create index if not exists coding_problems_sheet on public.coding_problems (sheet_id, sort);

create table if not exists public.coding_progress (
  user_id     text not null references public.profiles(id) on delete cascade,
  problem_id  text not null references public.coding_problems(id) on delete cascade,
  status      text not null check (status in ('solved', 'revisit', 'attempted')),
  language    text,
  code        text check (code is null or length(code) <= 20000),
  solved_at   timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, problem_id)
);

alter table public.coding_sheets enable row level security;
alter table public.coding_problems enable row level security;
alter table public.coding_progress enable row level security;

drop policy if exists coding_sheets_read on public.coding_sheets;
create policy coding_sheets_read on public.coding_sheets for select to authenticated using (live or is_admin());
drop policy if exists coding_problems_read on public.coding_problems;
create policy coding_problems_read on public.coding_problems for select to authenticated using (live or is_admin());
drop policy if exists coding_progress_own on public.coding_progress;
create policy coding_progress_own on public.coding_progress for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

/** Ticks a problem (or clears it with p_status = null). Keeps solved_at from the first solve. */
create or replace function public.set_coding_progress(p_problem text, p_status text, p_language text default null, p_code text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_status is null then delete from coding_progress where user_id = uid and problem_id = p_problem; return; end if;
  if p_status not in ('solved', 'revisit', 'attempted') then raise exception 'Bad status.' using errcode = 'P0001'; end if;
  insert into coding_progress (user_id, problem_id, status, language, code, solved_at)
  values (uid, p_problem, p_status, p_language, left(p_code, 20000), case when p_status = 'solved' then now() end)
  on conflict (user_id, problem_id) do update set
    status = case when coding_progress.status = 'solved' and excluded.status = 'attempted' then 'solved' else excluded.status end,
    language = coalesce(excluded.language, coding_progress.language),
    code = coalesce(excluded.code, coding_progress.code),
    solved_at = coalesce(coding_progress.solved_at, excluded.solved_at),
    updated_at = now();
end $$;
revoke all on function public.set_coding_progress(text, text, text, text) from public, anon;
grant execute on function public.set_coding_progress(text, text, text, text) to authenticated;

/** Sheets with my progress: [{id, title, blurb, kind, total, solved, revisit}] */
create or replace function public.coding_sheet_summary() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'blurb', s.blurb, 'kind', s.kind,
      'total', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live),
      'runnable', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live and p.langs <> '{}'::jsonb),
      'solved', (select count(*) from coding_progress g join coding_problems p on p.id = g.problem_id
                 where p.sheet_id = s.id and g.user_id = auth.uid()::text and g.status = 'solved'),
      'revisit', (select count(*) from coding_progress g join coding_problems p on p.id = g.problem_id
                 where p.sheet_id = s.id and g.user_id = auth.uid()::text and g.status = 'revisit'))
    order by s.sort), '[]'::jsonb)
  from coding_sheets s where s.live
$$;
revoke all on function public.coding_sheet_summary() from public, anon;
grant execute on function public.coding_sheet_summary() to authenticated;
