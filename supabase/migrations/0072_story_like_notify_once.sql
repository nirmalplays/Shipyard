-- 0072: A story like notifies the author once per viewer and story. Before, like -> unlike -> like sent
-- "<name> liked your story." again on every re-like (unlike cleared liked_at, so the next like looked new).
-- like_notified_at remembers that the notification went out; everything else in like_story (0035) is unchanged.
alter table public.story_views add column if not exists like_notified_at timestamptz;
update public.story_views set like_notified_at = liked_at where liked_at is not null and like_notified_at is null;

create or replace function public.like_story(p_id uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; owner text; notified timestamptz; who text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select user_id into owner from stories where id = p_id and expires_at > now();
  if owner is null then raise exception 'This story has expired.' using errcode = 'P0001'; end if;
  if owner = uid then return; end if;
  if public.blocked_either(uid, owner) then return; end if;
  insert into story_views (story_id, viewer_id, liked_at) values (p_id, uid, case when p_on then now() end)
    on conflict (story_id, viewer_id) do update set liked_at = case when p_on then coalesce(story_views.liked_at, now()) end;
  if p_on then
    update story_views set like_notified_at = now()
      where story_id = p_id and viewer_id = uid and like_notified_at is null
      returning like_notified_at into notified;
    if notified is not null then
      select username into who from profiles where id = uid;
      perform notify_user(owner, 'heart', coalesce(who, 'Someone') || ' liked your story.', '/');
    end if;
  end if;
end $$;

revoke execute on function public.like_story(uuid, boolean) from public, anon;
grant execute on function public.like_story(uuid, boolean) to authenticated;
