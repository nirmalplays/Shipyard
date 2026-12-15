-- Practice questions come in formats that fit the topic, all checked on the member's device:
--   code   write a function; tests run it (Python / JavaScript / TypeScript)
--   sql    write a query against a small database; result rows are compared
--   web    write HTML/CSS; checks run against the rendered page (tests = [{ label, check }])
--   mcq    pick one option (tests = [{ options: [...], answer: <index> }])
--   typed  type a short answer, e.g. a command or a program's output (tests = [{ accept: [...], exact?: bool }])
-- explanation is shown after answering. Idempotent.
alter table public.coding_problems add column if not exists kind text not null default 'code';
alter table public.coding_problems drop constraint if exists coding_problems_kind_check;
alter table public.coding_problems add constraint coding_problems_kind_check check (kind in ('code', 'sql', 'web', 'mcq', 'typed'));
alter table public.coding_problems add column if not exists explanation text not null default '';
update public.coding_problems set kind = 'sql' where sheet_id = 'sql' and kind = 'code';
create index if not exists coding_problems_sheet_diff on public.coding_problems (sheet_id, difficulty) where live;
