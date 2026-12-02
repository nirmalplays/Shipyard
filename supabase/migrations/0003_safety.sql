-- Trust & safety (PRD: "Trust, safety, moderation and app store requirements"):
-- auto-filters, rate limits, and an admin moderation queue.

alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.reports add column if not exists resolved_by text;
alter table public.reports add column if not exists resolved_at timestamptz;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()::text), false)
$$;

-- Users must not be able to promote themselves to admin.
create or replace function public.protect_admin_flag() returns trigger
language plpgsql as $$
begin
  if new.is_admin is distinct from old.is_admin and current_user = 'authenticated' then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_admin on public.profiles;
create trigger profiles_protect_admin before update on public.profiles for each row execute function public.protect_admin_flag();

-- ---------------------------------------------------------------- content filter
create table if not exists public.blocked_terms (
  term text primary key,
  kind text not null default 'slur' check (kind in ('slur', 'spam'))
);
alter table public.blocked_terms enable row level security;
drop policy if exists blocked_terms_admin on public.blocked_terms;
create policy blocked_terms_admin on public.blocked_terms for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Starter list; admins extend it. Matched as whole words, case-insensitive.
insert into public.blocked_terms (term, kind) values
  ('nigger', 'slur'), ('faggot', 'slur'), ('retard', 'slur'), ('chutiya', 'slur'), ('madarchod', 'slur'),
  ('bhenchod', 'slur'), ('randi', 'slur'), ('kys', 'slur'),
  ('free crypto', 'spam'), ('earn money fast', 'spam'), ('work from home and earn', 'spam'),
  ('guaranteed placement', 'spam'), ('paid course discount', 'spam')
on conflict do nothing;

/** Raises with a friendly message if text breaks the content rules. */
create or replace function public.check_content(txt text) returns void
language plpgsql stable security definer set search_path = public as $$
declare t text;
begin
  if txt is null or length(txt) = 0 then return; end if;
  for t in select term from blocked_terms loop
    if lower(txt) ~ ('(^|[^a-z])' || regexp_replace(lower(t), '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '($|[^a-z])') then
      raise exception 'Your message breaks the community guidelines and wasn''t sent.' using errcode = 'P0001';
    end if;
  end loop;
  -- Shortened/obfuscated links and WhatsApp/Telegram group invites are a classic spam vector.
  if txt ~* '(bit\.ly|tinyurl\.com|t\.me/|chat\.whatsapp\.com|wa\.me/)' then
    raise exception 'Shortened links and group invites aren''t allowed. Share the full link instead.' using errcode = 'P0001';
  end if;
  if length(txt) > 5000 then
    raise exception 'That''s too long (5,000 characters max).' using errcode = 'P0001';
  end if;
end $$;

-- ---------------------------------------------------------------- rate limits + filters (triggers)
create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; dup int;
begin
  if new.sender_id in ('system', 'bot') then return new; end if;
  perform check_content(new.body);
  perform check_content(new.code);
  select count(*) into recent from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if recent >= 20 then
    raise exception 'You''re sending messages too fast. Take a breath and try again in a minute.' using errcode = 'P0001';
  end if;
  select count(*) into dup from messages
    where sender_id = new.sender_id and body = new.body and length(new.body) > 0 and created_at > now() - interval '2 minutes';
  if dup >= 3 then
    raise exception 'Looks like you''re repeating the same message. Please don''t spam.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages for each row execute function public.guard_message();

create or replace function public.guard_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  perform check_content(new.body);
  perform check_content(new.code);
  perform check_content(new.link);
  select count(*) into recent from posts where author_id = new.author_id and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'You''ve posted a lot this hour. Try again later.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_guard on public.posts;
create trigger posts_guard before insert on public.posts for each row execute function public.guard_post();

create or replace function public.guard_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  perform check_content(new.body);
  select count(*) into recent from comments where author_id = new.author_id and created_at > now() - interval '1 minute';
  if recent >= 10 then
    raise exception 'You''re commenting too fast. Try again in a minute.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before insert on public.comments for each row execute function public.guard_comment();

create or replace function public.guard_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  perform check_content(new.message);
  select count(*) into recent from squad_applications where user_id = new.user_id and created_at > now() - interval '1 day';
  if recent >= 15 then
    raise exception 'You''ve applied to 15 roles today. Come back tomorrow, and pick roles that fit.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists applications_guard on public.squad_applications;
create trigger applications_guard before insert on public.squad_applications for each row execute function public.guard_application();

-- Profiles (bio, name) and wins go through the same filter.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform check_content(new.name);
  perform check_content(new.bio);
  perform check_content(new.username);
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update of name, bio, username on public.profiles for each row execute function public.guard_profile();

create or replace function public.guard_win() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform check_content(new.text);
  return new;
end $$;
drop trigger if exists wins_guard on public.wins;
create trigger wins_guard before insert on public.wins for each row execute function public.guard_win();

-- Reports: max 30 a day per user (stops report-bombing).
create or replace function public.guard_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  select count(*) into recent from reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day';
  if recent >= 30 then raise exception 'Report limit reached for today.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists reports_guard on public.reports;
create trigger reports_guard before insert on public.reports for each row execute function public.guard_report();

-- ---------------------------------------------------------------- moderation queue (admins)
drop policy if exists reports_admin_read on public.reports;
create policy reports_admin_read on public.reports for select to authenticated using (public.is_admin());

/** Returns open reports with a preview of the reported content (admins only). */
create or replace function public.moderation_queue() returns table (
  id text, target_type text, target_id text, reason text, status text, created_at timestamptz,
  reporter text, author_id text, author_name text, preview text, report_count bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admins only'; end if;
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at,
         rp.name,
         coalesce(m.sender_id, p.author_id, c.author_id, u.id) as author_id,
         coalesce(mp.name, pp.name, cp.name, u.name, cv.title) as author_name,
         coalesce(m.body, p.body, c.body, u.bio, cv.description, '[deleted]') as preview,
         (select count(*) from reports r2 where r2.target_id = r.target_id and r2.status = 'open')
  from reports r
  left join profiles rp on rp.id = r.reporter_id
  left join messages m on r.target_type = 'message' and m.id = r.target_id
  left join profiles mp on mp.id = m.sender_id
  left join posts p on r.target_type = 'post' and p.id = r.target_id
  left join profiles pp on pp.id = p.author_id
  left join comments c on r.target_type = 'comment' and c.id = r.target_id
  left join profiles cp on cp.id = c.author_id
  left join profiles u on r.target_type = 'user' and u.id = r.target_id
  left join conversations cv on r.target_type = 'group' and cv.id = r.target_id
  where r.status = 'open'
  order by r.created_at desc;
end $$;

/** Admin action on a report: 'dismiss' or 'remove' (deletes the content, -50 Rep to its author). */
create or replace function public.moderate(p_report text, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; author text;
begin
  if not is_admin() then raise exception 'admins only'; end if;
  select * into r from reports where id = p_report;
  if r.id is null then raise exception 'report not found'; end if;
  if p_action = 'remove' then
    if r.target_type = 'message' then
      delete from messages where id = r.target_id returning sender_id into author;
    elsif r.target_type = 'post' then
      delete from posts where id = r.target_id returning author_id into author;
    elsif r.target_type = 'comment' then
      delete from comments where id = r.target_id returning author_id into author;
    elsif r.target_type = 'user' then
      update profiles set bio = '' where id = r.target_id returning id into author;
    end if;
    if author is not null and author not in ('system', 'bot') then
      perform add_rep(author, 'Content removed for spam or abuse', -50, r.target_id);
      perform notify_user(author, '🛡️', 'A moderator removed something you shared for breaking the community guidelines (-50 Rep).', '/settings');
    end if;
    update reports set status = 'actioned', resolved_by = auth.uid()::text, resolved_at = now()
      where target_id = r.target_id and status = 'open';
  elsif p_action = 'dismiss' then
    update reports set status = 'dismissed', resolved_by = auth.uid()::text, resolved_at = now() where id = p_report;
  else
    raise exception 'unknown action';
  end if;
end $$;

grant execute on function public.is_admin(), public.moderation_queue(), public.moderate(text, text) to authenticated;
revoke execute on function public.moderation_queue(), public.moderate(text, text) from anon;
revoke execute on function public.check_content(text) from public, anon;
