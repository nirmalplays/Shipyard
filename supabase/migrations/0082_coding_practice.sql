-- Practice by topic: a coding sheet can be a topic practice bank (kind 'practice') tied to a Skill Check topic
-- (skill_topics.id), so "practice Python" means coding questions you run and check, not only multiple choice.
-- coding_refs keeps each problem's reference solutions; no member can read them (RLS on, no policies). Idempotent.

alter table public.coding_sheets drop constraint if exists coding_sheets_kind_check;
alter table public.coding_sheets add constraint coding_sheets_kind_check check (kind in ('dsa', 'language', 'sql', 'practice'));
alter table public.coding_sheets add column if not exists skill_topic text;

create table if not exists public.coding_refs (
  problem_id text not null references public.coding_problems(id) on delete cascade,
  lang       text not null,
  code       text not null,
  primary key (problem_id, lang)
);
alter table public.coding_refs enable row level security;

/** Sheets with my progress and per-difficulty counts. */
create or replace function public.coding_sheet_summary() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'blurb', s.blurb, 'kind', s.kind, 'skill_topic', s.skill_topic,
      'total', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live),
      'runnable', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live and p.langs <> '{}'::jsonb),
      'easy', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live and p.difficulty = 'easy'),
      'medium', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live and p.difficulty = 'medium'),
      'hard', (select count(*) from coding_problems p where p.sheet_id = s.id and p.live and p.difficulty = 'hard'),
      'solved', (select count(*) from coding_progress g join coding_problems p on p.id = g.problem_id
                 where p.sheet_id = s.id and p.live and g.user_id = auth.uid()::text and g.status = 'solved'),
      'revisit', (select count(*) from coding_progress g join coding_problems p on p.id = g.problem_id
                 where p.sheet_id = s.id and p.live and g.user_id = auth.uid()::text and g.status = 'revisit'))
    order by s.sort), '[]'::jsonb)
  from coding_sheets s where s.live
$$;
revoke all on function public.coding_sheet_summary() from public, anon;
grant execute on function public.coding_sheet_summary() to authenticated;
