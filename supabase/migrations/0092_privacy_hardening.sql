-- Security audit 2026-12-16, part 3.
--  1. Relationship lookups: any signed-in member could ask "are X and Y friends / in a Pod together / has X blocked Y"
--     about two OTHER people. are_friends, share_pod and is_active_member are only used inside server functions, so
--     members lose direct access. blocked_either is used by the Stories policy with the viewer's own id: that policy now
--     uses blocked_with_me(other), which can only answer about the caller, and blocked_either becomes internal.
--  2. Chat attachments: apps, installers, scripts and web pages can't be uploaded to chat-media (they're the files used
--     to trick people). Documents, images, audio, video, code files and archives still work.

create or replace function public.blocked_with_me(p_other text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from blocks
    where (blocker_id = auth.uid()::text and blocked_id = p_other) or (blocker_id = p_other and blocked_id = auth.uid()::text));
$$;
revoke execute on function public.blocked_with_me(text) from public, anon;
grant execute on function public.blocked_with_me(text) to authenticated;

drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories for select to authenticated
  using (expires_at > now() and not public.blocked_with_me(user_id)
    and not exists (select 1 from profiles p where p.id = user_id and p.banned));

revoke execute on function public.blocked_either(text, text) from public, anon, authenticated;
revoke execute on function public.are_friends(text, text) from public, anon, authenticated;
revoke execute on function public.share_pod(text, text) from public, anon, authenticated;
revoke execute on function public.is_active_member(text) from public, anon, authenticated;

drop policy if exists chat_media_no_exec on storage.objects;
create policy chat_media_no_exec on storage.objects as restrictive for insert to authenticated
  with check (
    bucket_id <> 'chat-media'
    or lower(name) !~ '\.(apk|aab|xapk|exe|msi|bat|cmd|com|scr|pif|ps1|vbs|vbe|wsf|hta|jar|dll|sh|html?|xhtml|svg|js|mjs)$'
  );
