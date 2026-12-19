-- Bot memory v2: what a fact is about (facet), when it stops being true (valid_until), and the exact word / emoji a
-- member asked a bot never to use with them (ban). Kinds: core, said, user (facts), rule, dislike, correction, loop, tone.
alter table public.bot_memory add column if not exists facet text;
alter table public.bot_memory add column if not exists valid_until timestamptz;
alter table public.bot_memory add column if not exists ban text;
create index if not exists bot_memory_user_kind on public.bot_memory (about_user, kind) where about_user is not null;
