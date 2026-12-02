-- 0015: Interview Vault entries (career, 0013) in the moderation console (0012): preview in the queue, remove
-- (hide) with a strike, restore on an approved appeal. Dismissing every report on an auto-hidden entry shows it again.
-- Idempotent.

create or replace function public.mod_target_info(p_type text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; o jsonb;
begin
  if p_type = 'post' then
    select jsonb_build_object('author', p.author_id, 'title', p.title,
        'preview', coalesce(nullif(p.body, ''), p.code, p.link, ''),
        'context', case when t.id is not null then 't/' || t.slug else 'Feed post' end,
        'href', '/post/' || p.id, 'thread_id', p.thread_id)
      into v from posts p left join threads t on t.id = p.thread_id where p.id = p_id;
  elsif p_type = 'comment' then
    select jsonb_build_object('author', cm.author_id, 'title', null, 'preview', cm.body,
        'context', 'Comment on "' || left(coalesce(p.title, p.body, ''), 60) || '"',
        'href', '/post/' || cm.post_id, 'thread_id', p.thread_id)
      into v from comments cm left join posts p on p.id = cm.post_id where cm.id = p_id;
  elsif p_type = 'message' then
    select jsonb_build_object('author', m.sender_id, 'title', null,
        'preview', coalesce(nullif(m.body, ''), m.code, case when m.media_url is not null or m.media is not null then '[media]' end, ''),
        'context', case when cv.kind = 'dm' then 'Direct message' else 'In ' || coalesce(cv.title, 'a chat') end,
        'href', case when cv.kind = 'dm' or cv.id is null then null else '/chat/' || cv.id end)
      into v from messages m left join conversations cv on cv.id = m.conversation_id where m.id = p_id;
  elsif p_type = 'user' then
    select jsonb_build_object('author', u.id, 'title', u.name || ' (@' || u.username || ')', 'preview', coalesce(u.bio, ''),
        'context', 'Profile', 'href', '/profile/' || u.id)
      into v from profiles u where u.id = p_id;
  elsif p_type = 'group' then
    select jsonb_build_object('author', cv.created_by, 'title', cv.title, 'preview', coalesce(cv.description, ''),
        'context', 'Group', 'href', '/chat/' || cv.id)
      into v from conversations cv where cv.id = p_id;
  elsif p_type = 'thread' then
    select jsonb_build_object('author', t.created_by, 'title', 't/' || t.slug, 'preview', t.description,
        'context', 'Thread', 'href', '/thread/' || t.id)
      into v from threads t where t.id = p_id;
  elsif p_type = 'opportunity' then
    o := mod_opportunity_info(p_id);
    if o is not null then
      v := jsonb_build_object('author', o->>'author', 'title', o->>'title', 'preview', o->>'body',
        'context', coalesce(nullif(o->>'org', ''), 'Opportunity'), 'href', '/opportunities/' || p_id, 'status', o->>'status');
    end if;
  elsif p_type = 'vault_entry' then
    select jsonb_build_object('author', ve.author_id, 'title', ve.company || ' · ' || ve.role,
        'preview', left(coalesce(nullif(ve.tips, ''), ve.rounds::text), 400),
        'context', 'Interview Vault' || case when ve.is_anonymous then ' (posted anonymously)' else '' end,
        'href', '/career/vault')
      into v from vault_entries ve where ve.id = p_id;
  end if;
  return coalesce(v, jsonb_build_object('author', null, 'title', null, 'preview', '[deleted]', 'context', p_type, 'href', null, 'missing', true));
end $$;

create or replace function public.mod_tombstone(p_type text, p_id text, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare snap jsonb; o jsonb; s text;
begin
  if p_type = 'post' then
    select jsonb_build_object('type', type, 'title', title, 'body', body, 'code', code, 'lang', lang, 'link', link, 'media', media, 'pinned', pinned)
      into snap from posts where id = p_id;
    if snap is null then return null; end if;
    update posts set type = 'text', title = case when title is null then null else '[removed]' end, body = p_text,
      code = null, lang = null, link = null, media = null, pinned = false where id = p_id;
  elsif p_type = 'comment' then
    select jsonb_build_object('body', body) into snap from comments where id = p_id;
    if snap is null then return null; end if;
    update comments set body = p_text where id = p_id;
  elsif p_type = 'message' then
    select jsonb_build_object('type', type, 'body', body, 'code', code, 'lang', lang, 'poll', poll, 'media_url', media_url, 'media', media)
      into snap from messages where id = p_id;
    if snap is null then return null; end if;
    update messages set type = case when type in ('system', 'welcome') then type else 'text' end, body = p_text,
      code = null, lang = null, poll = null, media_url = null, media = null where id = p_id;
  elsif p_type = 'user' then
    select jsonb_build_object('bio', bio) into snap from profiles where id = p_id;
    if snap is null then return null; end if;
    update profiles set bio = '' where id = p_id;
  elsif p_type = 'group' then
    select jsonb_build_object('description', description) into snap from conversations where id = p_id;
    if snap is null then return null; end if;
    update conversations set description = p_text where id = p_id;
  elsif p_type = 'thread' then
    select jsonb_build_object('description', description) into snap from threads where id = p_id;
    if snap is null then return null; end if;
    update threads set description = p_text where id = p_id;
  elsif p_type = 'opportunity' then
    o := mod_opportunity_info(p_id);
    if o is null then return null; end if;
    s := mod_set_opportunity_status(p_id, array['removed', 'hidden', 'rejected', 'closed']);
    if s is null then
      raise exception 'This opportunity couldn''t be hidden automatically. Ban or suspend the poster instead.' using errcode = 'P0001';
    end if;
    snap := jsonb_build_object('status', o->>'status');
  elsif p_type = 'vault_entry' then
    select jsonb_build_object('hidden', hidden) into snap from vault_entries where id = p_id;
    if snap is null then return null; end if;
    update vault_entries set hidden = true where id = p_id;
  else
    raise exception 'Remove isn''t available for % reports. Dismiss it or act on the account.', p_type using errcode = 'P0001';
  end if;
  return snap;
end $$;

create or replace function public.mod_restore(p_type text, p_id text, snap jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if snap is null then return; end if;
  if p_type = 'post' then
    update posts set type = coalesce(snap->>'type', 'text'), title = snap->>'title', body = coalesce(snap->>'body', ''),
      code = snap->>'code', lang = snap->>'lang', link = snap->>'link', media = nullif(snap->'media', 'null'::jsonb),
      pinned = coalesce((snap->>'pinned')::boolean, false) where id = p_id;
  elsif p_type = 'comment' then
    update comments set body = coalesce(snap->>'body', '') where id = p_id;
  elsif p_type = 'message' then
    update messages set type = coalesce(snap->>'type', 'text'), body = coalesce(snap->>'body', ''), code = snap->>'code',
      lang = snap->>'lang', poll = nullif(snap->'poll', 'null'::jsonb), media_url = snap->>'media_url',
      media = nullif(snap->'media', 'null'::jsonb) where id = p_id;
  elsif p_type = 'user' then
    update profiles set bio = coalesce(snap->>'bio', '') where id = p_id;
  elsif p_type = 'group' then
    update conversations set description = coalesce(snap->>'description', '') where id = p_id;
  elsif p_type = 'thread' then
    update threads set description = coalesce(snap->>'description', '') where id = p_id;
  elsif p_type = 'opportunity' and snap->>'status' is not null then
    perform mod_set_opportunity_status(p_id, array[snap->>'status']);
  elsif p_type = 'vault_entry' then
    update vault_entries set hidden = coalesce((snap->>'hidden')::boolean, false) where id = p_id;
  end if;
end $$;

create or replace function public.vault_unhide_on_dismiss() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.target_type = 'vault_entry' and new.status = 'dismissed' and old.status = 'open'
     and not exists (select 1 from reports r where r.target_type = 'vault_entry' and r.target_id = new.target_id and r.status in ('open', 'actioned'))
     and not exists (select 1 from moderation_actions ma where ma.target_type = 'vault_entry' and ma.target_id = new.target_id
                     and ma.snapshot is not null and ma.reversed_at is null) then
    update vault_entries set hidden = false where id = new.target_id;
  end if;
  return new;
end $$;
drop trigger if exists reports_vault_unhide on public.reports;
create trigger reports_vault_unhide after update of status on public.reports for each row execute function public.vault_unhide_on_dismiss();

revoke all on function public.mod_target_info(text, text), public.mod_tombstone(text, text, text), public.mod_restore(text, text, jsonb),
  public.vault_unhide_on_dismiss() from public, anon, authenticated;
