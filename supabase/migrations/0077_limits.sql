-- Upload sizes, video lengths and posting rate limits, modelled on Instagram's public limits:
--   photos are resized to 1080 px wide in the app (Instagram's size) and a post holds up to 10 photos or 1 video;
--   a story video is up to 60 s (Instagram's per-story length), a post / Clip video up to 90 s (Instagram's original Reels cap);
--   up to 100 stories a day (Instagram's limit), and follow limits in the range Instagram enforces against spam.
-- Files: 50 MB per file in posts/stories and chat. Per member: at most 60 uploads an hour and 500 MB of uploads a day.

-- ---------------------------------------------------------------- file size caps
update storage.buckets set file_size_limit = 52428800 where id in ('social-media', 'chat-media');

-- ---------------------------------------------------------------- posts: 10 photos or 1 video (<= 90 s); 10 an hour, 30 a day
create or replace function public.check_post_media() returns trigger
language plpgsql as $$
declare el jsonb; n int; videos int := 0;
begin
  if new.media is null or new.media = 'null'::jsonb then new.media := null; return new; end if;
  if jsonb_typeof(new.media) <> 'array' then raise exception 'Bad media.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(new.media);
  if n = 0 then new.media := null; return new; end if;
  if n > 10 then raise exception 'Up to 10 photos per post.' using errcode = 'P0001'; end if;
  for el in select * from jsonb_array_elements(new.media) loop
    if (el->>'kind') not in ('image', 'video') then raise exception 'Photos and videos only.' using errcode = 'P0001'; end if;
    if split_part(coalesce(el->>'path', ''), '/', 1) <> new.author_id then
      raise exception 'Media must be uploaded from your own account.' using errcode = 'P0001';
    end if;
    if el->>'kind' = 'video' then
      videos := videos + 1;
      if coalesce((el->>'duration_ms')::numeric, 0) > 91000 then raise exception 'Videos can be up to 90 seconds.' using errcode = 'P0001'; end if;
    end if;
  end loop;
  if videos > 0 and n > 1 then raise exception 'A post can have one video, or up to 10 photos.' using errcode = 'P0001'; end if;
  return new;
end $$;

create or replace function public.guard_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; today int;
begin
  perform check_content(new.body);
  perform check_content(new.code);
  perform check_content(new.link);
  select count(*) into recent from posts where author_id = new.author_id and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'You''ve posted a lot this hour. Try again later.' using errcode = 'P0001';
  end if;
  select count(*) into today from posts where author_id = new.author_id and created_at > now() - interval '24 hours';
  if today >= 30 then
    raise exception 'You''ve reached today''s limit of 30 posts. Try again tomorrow.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- stories: video <= 60 s; 30 an hour, 100 a day
create or replace function public.guard_story() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; today int;
begin
  if new.kind = 'video' and coalesce(new.duration_ms, 0) > 61000 then
    raise exception 'Story videos can be up to 60 seconds.' using errcode = 'P0001';
  end if;
  select count(*) into recent from stories where user_id = new.user_id and created_at > now() - interval '1 hour';
  if recent >= 30 then raise exception 'You''ve added a lot of stories this hour. Try again later.' using errcode = 'P0001'; end if;
  select count(*) into today from stories where user_id = new.user_id and created_at > now() - interval '24 hours';
  if today >= 100 then raise exception 'You''ve reached today''s limit of 100 stories.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists stories_guard on public.stories;
create trigger stories_guard before insert on public.stories for each row execute function public.guard_story();

-- ---------------------------------------------------------------- follows: 60 an hour, 200 a day
create or replace function public.guard_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; today int;
begin
  if auth.uid() is null then return new; end if; -- server jobs (no signed-in member) skip the limit
  select count(*) into recent from follows where follower_id = new.follower_id and created_at > now() - interval '1 hour';
  if recent >= 60 then raise exception 'You''re following people too fast. Try again in a while.' using errcode = 'P0001'; end if;
  select count(*) into today from follows where follower_id = new.follower_id and created_at > now() - interval '24 hours';
  if today >= 200 then raise exception 'You''ve reached today''s limit of 200 follows.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists follows_guard on public.follows;
create trigger follows_guard before insert on public.follows for each row execute function public.guard_follow();

-- ---------------------------------------------------------------- uploads: 60 files an hour, 500 MB a day per member
create or replace function public.guard_upload() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare recent int; bytes bigint;
begin
  if new.bucket_id not in ('social-media', 'chat-media') or new.owner_id is null then return new; end if;
  select count(*) into recent from storage.objects
    where owner_id = new.owner_id and bucket_id in ('social-media', 'chat-media') and created_at > now() - interval '1 hour';
  if recent >= 60 then raise exception 'You''ve uploaded a lot this hour. Try again later.' using errcode = 'P0001'; end if;
  select coalesce(sum((metadata->>'size')::bigint), 0) into bytes from storage.objects
    where owner_id = new.owner_id and bucket_id in ('social-media', 'chat-media') and created_at > now() - interval '24 hours';
  if bytes >= 524288000 then raise exception 'You''ve reached today''s upload limit (500 MB). Try again tomorrow.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists objects_guard_upload on storage.objects;
create trigger objects_guard_upload before insert on storage.objects for each row execute function public.guard_upload();
