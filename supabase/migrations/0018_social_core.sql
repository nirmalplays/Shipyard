-- 0018: Core social features a real network needs.
--   * Media storage for posts, stories and profile photos (public bucket "social-media", owner-only uploads).
--   * Photos (up to 4) or one video on posts; edit (marked "edited") and delete your own posts.
--   * Stories: photo or video, live for 24 hours, viewers list for the author, hidden from blocked people.
--   * Unsend a chat message within 24 hours ("This message was deleted", like WhatsApp).
--   * Profile photos.
-- Idempotent.

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-media', 'social-media', true, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists social_media_write on storage.objects;
create policy social_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'social-media' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists social_media_delete on storage.objects;
create policy social_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'social-media' and split_part(name, '/', 1) = auth.uid()::text);

-- ---------------------------------------------------------------- profile photos
alter table public.profiles add column if not exists avatar_path text;
create or replace function public.check_avatar_path() returns trigger
language plpgsql as $$
begin
  if new.avatar_path is not null and new.avatar_path <> '' and split_part(new.avatar_path, '/', 1) <> new.id then
    raise exception 'Profile photos must be uploaded from your own account.' using errcode = 'P0001';
  end if;
  if new.avatar_path = '' then new.avatar_path := null; end if;
  return new;
end $$;
drop trigger if exists profiles_avatar_path on public.profiles;
create trigger profiles_avatar_path before insert or update of avatar_path on public.profiles
  for each row execute function public.check_avatar_path();

-- ---------------------------------------------------------------- posts: media, edit, delete
alter table public.posts add column if not exists edited_at timestamptz;

/** media = [{kind: 'image'|'video', path: '<author>/...', width?, height?, duration_ms?}]: up to 4 images or 1 video. */
create or replace function public.check_post_media() returns trigger
language plpgsql as $$
declare el jsonb; n int; videos int := 0;
begin
  if new.media is null or new.media = 'null'::jsonb then new.media := null; return new; end if;
  if jsonb_typeof(new.media) <> 'array' then raise exception 'Bad media.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(new.media);
  if n = 0 then new.media := null; return new; end if;
  if n > 4 then raise exception 'Up to 4 photos per post.' using errcode = 'P0001'; end if;
  for el in select * from jsonb_array_elements(new.media) loop
    if (el->>'kind') not in ('image', 'video') then raise exception 'Photos and videos only.' using errcode = 'P0001'; end if;
    if split_part(coalesce(el->>'path', ''), '/', 1) <> new.author_id then
      raise exception 'Media must be uploaded from your own account.' using errcode = 'P0001';
    end if;
    if el->>'kind' = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 0 and n > 1 then raise exception 'A post can have one video, or up to 4 photos.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists posts_check_media on public.posts;
create trigger posts_check_media before insert on public.posts for each row execute function public.check_post_media();

/** Edit your own post's title and text (marked "edited"). Removed posts can't be edited back. */
create or replace function public.edit_post(p_id text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p posts; t text := nullif(trim(coalesce(p_title, '')), ''); b text := trim(coalesce(p_body, ''));
begin
  select * into p from posts where id = p_id;
  if p.id is null then raise exception 'Post not found.'; end if;
  if p.author_id <> uid then raise exception 'You can only edit your own posts.' using errcode = 'P0001'; end if;
  if p.body like 'Removed by %' then raise exception 'Removed posts can''t be edited.' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t edit posts right now.' using errcode = 'P0001';
  end if;
  if t is not null and length(t) > 300 then raise exception 'Titles are 300 characters max.' using errcode = 'P0001'; end if;
  if length(b) > 10000 then raise exception 'Posts are 10,000 characters max.' using errcode = 'P0001'; end if;
  if b = '' and t is null and p.media is null then raise exception 'A post needs some text.' using errcode = 'P0001'; end if;
  perform check_content(coalesce(t, '') || ' ' || b);
  update posts set title = case when p.title is null then null else coalesce(t, p.title) end, body = b, edited_at = now() where id = p_id;
end $$;

/** Delete your own post (comments, votes and saves go with it). Admins use the moderation console instead. */
create or replace function public.delete_post(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p posts;
begin
  select * into p from posts where id = p_id;
  if p.id is null then return; end if;
  if p.author_id <> uid then raise exception 'You can only delete your own posts.' using errcode = 'P0001'; end if;
  delete from posts where id = p_id;
  if p.thread_id is not null then
    begin perform mod_recount_thread(p.thread_id); exception when undefined_function then null; end;
  end if;
end $$;

-- ---------------------------------------------------------------- chat: unsend
alter table public.messages add column if not exists deleted_at timestamptz;
create or replace function public.unsend_message(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; m messages;
begin
  select * into m from messages where id = p_id;
  if m.id is null then raise exception 'Message not found.'; end if;
  if m.sender_id <> uid then raise exception 'You can only delete your own messages.' using errcode = 'P0001'; end if;
  if m.deleted_at is not null then return; end if;
  if m.created_at < now() - interval '24 hours' then raise exception 'Messages can be deleted for everyone within 24 hours.' using errcode = 'P0001'; end if;
  update messages set type = 'text', body = 'This message was deleted', code = null, lang = null, poll = null,
    media = null, media_url = null, reactions = '{}', deleted_at = now() where id = p_id;
end $$;

-- ---------------------------------------------------------------- stories
create table if not exists public.stories (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles(id) on delete cascade,
  media_path  text not null,
  kind        text not null check (kind in ('image', 'video')),
  caption     text not null default '',
  duration_ms int,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);
create index if not exists stories_live_idx on public.stories (expires_at desc, user_id);
create table if not exists public.story_views (
  story_id  uuid not null references public.stories(id) on delete cascade,
  viewer_id text not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
-- Block check as a definer function: the viewer can't read a block someone else placed on them.
create or replace function public.blocked_either(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke execute on function public.blocked_either(text, text) from public, anon;
grant execute on function public.blocked_either(text, text) to authenticated;
drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories for select to authenticated
  using (expires_at > now() and not public.blocked_either(auth.uid()::text, user_id)
    and not exists (select 1 from profiles p where p.id = user_id and p.banned));
drop policy if exists stories_delete on public.stories;
create policy stories_delete on public.stories for delete to authenticated using (user_id = auth.uid()::text);
drop policy if exists story_views_read on public.story_views;
create policy story_views_read on public.story_views for select to authenticated
  using (viewer_id = auth.uid()::text or exists (select 1 from stories s where s.id = story_id and s.user_id = auth.uid()::text));

create or replace function public.post_story(p_path text, p_kind text, p_caption text default '', p_duration_ms int default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; n int; sid uuid; cap text := trim(coalesce(p_caption, ''));
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t post stories right now.' using errcode = 'P0001';
  end if;
  if p_kind not in ('image', 'video') then raise exception 'Stories are photos or videos.' using errcode = 'P0001'; end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> uid then raise exception 'Upload the story from your own account.' using errcode = 'P0001'; end if;
  if length(cap) > 200 then raise exception 'Captions are 200 characters max.' using errcode = 'P0001'; end if;
  if cap <> '' then perform check_content(cap); end if;
  select count(*) into n from stories where user_id = uid and created_at > now() - interval '24 hours';
  if n >= 30 then raise exception 'You can post 30 stories a day.' using errcode = 'P0001'; end if;
  insert into stories (user_id, media_path, kind, caption, duration_ms)
    values (uid, p_path, p_kind, cap, least(greatest(coalesce(p_duration_ms, 0), 0), 60000)) returning id into sid;
  return sid;
end $$;

create or replace function public.view_story(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; owner text;
begin
  select user_id into owner from stories where id = p_id and expires_at > now();
  if owner is null or owner = uid then return; end if;
  insert into story_views (story_id, viewer_id) values (p_id, uid) on conflict do nothing;
end $$;

/** The author's viewers list for one story. */
create or replace function public.story_viewers(p_id uuid) returns table (user_id text, name text, username text, viewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not exists (select 1 from stories st where st.id = p_id and st.user_id = auth.uid()::text) then raise exception 'Only the author can see viewers.'; end if;
  return query select p.id, p.name, p.username, v.viewed_at from story_views v join profiles p on p.id = v.viewer_id
    where v.story_id = p_id order by v.viewed_at desc;
end $$;

do $$
declare t text;
begin
  foreach t in array array['stories'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function public.edit_post(text, text, text), public.delete_post(text), public.unsend_message(text),
  public.post_story(text, text, text, int), public.view_story(uuid), public.story_viewers(uuid) from public, anon;
grant execute on function public.edit_post(text, text, text), public.delete_post(text), public.unsend_message(text),
  public.post_story(text, text, text, int), public.view_story(uuid), public.story_viewers(uuid) to authenticated;
