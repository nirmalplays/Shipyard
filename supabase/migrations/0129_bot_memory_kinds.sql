-- Bot memory gets kinds: 'core' = the persona's backstory (family, childhood, friends, past events),
-- 'said' = something the bot told someone (with who), 'user' = something a member told the bot about themselves.
alter table public.bot_memory add column if not exists kind text not null default 'said';
create index if not exists bot_memory_bot_kind on public.bot_memory (bot_id, kind);
create index if not exists bot_memory_bot_user on public.bot_memory (bot_id, about_user);
