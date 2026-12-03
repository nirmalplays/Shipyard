-- 0035: story likes (double-tap a story to like it, like Instagram). A like is stored on the member's story_views row,
-- so liking also counts as a view. The author sees likes in the viewers list and gets one notification per like.
alter table public.story_views add column if not exists liked_at timestamptz;

create or replace function public.like_story(p_id uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; owner text; was timestamptz; who text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select user_id into owner from stories where id = p_id and expires_at > now();
  if owner is null then raise exception 'This story has expired.' using errcode = 'P0001'; end if;
  if owner = uid then return; end if;
  if public.blocked_either(uid, owner) then return; end if;
  select liked_at into was from story_views where story_id = p_id and viewer_id = uid;
  insert into story_views (story_id, viewer_id, liked_at) values (p_id, uid, case when p_on then now() end)
    on conflict (story_id, viewer_id) do update set liked_at = case when p_on then coalesce(story_views.liked_at, now()) end;
  if p_on and was is null then
    select username into who from profiles where id = uid;
    perform notify_user(owner, 'heart', coalesce(who, 'Someone') || ' liked your story.', '/');
  end if;
end $$;

-- The viewers list now says who liked. The return type changes, so the old function is dropped first.
drop function if exists public.story_viewers(uuid);
create function public.story_viewers(p_id uuid) returns table (user_id text, name text, username text, viewed_at timestamptz, liked boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not exists (select 1 from stories st where st.id = p_id and st.user_id = auth.uid()::text) then raise exception 'Only the author can see viewers.'; end if;
  return query select p.id, p.name, p.username, v.viewed_at, v.liked_at is not null from story_views v join profiles p on p.id = v.viewer_id
    where v.story_id = p_id order by (v.liked_at is not null) desc, v.viewed_at desc;
end $$;

revoke execute on function public.like_story(uuid, boolean), public.story_viewers(uuid) from public, anon;
grant execute on function public.like_story(uuid, boolean), public.story_viewers(uuid) to authenticated;
