-- 0068: Clips growth. Track shares and "joined a group from this clip" so the Clips feed can rank by what actually
-- grows the community, offer a "Join the creator's group" button on each clip, and tell creators when their clip
-- brings someone in. Also hides the duplicate 'Shipyard Team' title (title_team: no owners; v3_title_team stays).

update public.cosmetics set hidden = true where id = 'title_team';

create table if not exists public.clip_events (
  post_id    text not null references public.posts(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('share', 'join')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
alter table public.clip_events enable row level security; -- no policies: only the functions below touch it
drop policy if exists mfa_required on public.clip_events;
create policy mfa_required on public.clip_events as restrictive for all to authenticated using ((select public._mfa_ok())) with check ((select public._mfa_ok()));

-- Record that I shared a clip (once per person per clip).
create or replace function public.log_clip_share(p_post text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null or not public._mfa_ok() then raise exception 'not allowed'; end if;
  insert into clip_events (post_id, user_id, kind) values (p_post, uid, 'share') on conflict do nothing;
end $$;

-- Shares and joins per post, for ranking.
create or replace function public.clip_stats(p_ids text[]) returns table (post_id text, shares int, joins int)
language sql stable security definer set search_path = public as $$
  select e.post_id, count(*) filter (where e.kind = 'share')::int, count(*) filter (where e.kind = 'join')::int
  from clip_events e where e.post_id = any (p_ids[1:200]) group by e.post_id;
$$;

-- The creator's best public group that I'm not in yet (stack, then batch, then college), for the clip's Join button.
create or replace function public.clip_join_target(p_post text) returns table (id text, title text, kind text, members int)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.kind, (select count(*)::int from conversation_members m2 where m2.conversation_id = c.id)
  from posts p
  join conversation_members m on m.user_id = p.author_id
  join conversations c on c.id = m.conversation_id
  where p.id = p_post and c.kind in ('stack', 'batch', 'college') and public._mfa_ok()
    and not exists (select 1 from conversation_members x where x.conversation_id = c.id and x.user_id = auth.uid()::text)
  order by case c.kind when 'stack' then 0 when 'batch' then 1 else 2 end, c.created_at
  limit 1;
$$;

-- Join a public group from a clip: joins, counts it for the clip, and tells the creator.
create or replace function public.join_from_clip(p_post text, p_conv text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; who text; author text; gtitle text;
begin
  if uid is null or not public._mfa_ok() then raise exception 'not allowed'; end if;
  if not is_public_group(p_conv) then raise exception 'not allowed'; end if;
  select author_id into author from posts where id = p_post;
  if author is null then raise exception 'Clip not found.'; end if;
  select name into who from profiles where id = uid;
  select title into gtitle from conversations where id = p_conv;
  insert into conversation_members (conversation_id, user_id, last_read_at) values (p_conv, uid, now()) on conflict do nothing;
  if found then
    insert into messages (conversation_id, sender_id, type, body) values (p_conv, 'system', 'system', who || ' joined');
    insert into clip_events (post_id, user_id, kind) values (p_post, uid, 'join') on conflict do nothing;
    if author <> uid then
      insert into notifications (user_id, icon, text, href)
      values (author, '🎬', who || ' joined ' || coalesce(gtitle, 'your group') || ' from your clip', '/post/' || p_post);
    end if;
  end if;
end $$;

revoke execute on function public.log_clip_share(text), public.clip_stats(text[]), public.clip_join_target(text), public.join_from_clip(text, text) from public, anon;
grant execute on function public.log_clip_share(text), public.clip_stats(text[]), public.clip_join_target(text), public.join_from_clip(text, text) to authenticated;
