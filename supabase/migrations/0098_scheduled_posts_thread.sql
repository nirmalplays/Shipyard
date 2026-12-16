-- Scheduled posts keep the Harbor they were written for (payload.thread_id), and a failed one links to the drafts list.
create or replace function public._publish_due_posts() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare d post_drafts; v_post text; n int := 0;
begin
  for d in select * from post_drafts where status = 'scheduled' and publish_at <= now() order by publish_at limit 50 for update skip locked loop
    begin
      if exists (select 1 from profiles where id = d.author_id and (banned or coalesce(suspended_until, now() - interval '1 second') > now())) then
        raise exception 'Your account can''t post right now.';
      end if;
      insert into posts (author_id, type, title, body, code, lang, link, media, thread_id)
      values (d.author_id, coalesce(nullif(d.payload->>'type', ''), 'text'), nullif(d.payload->>'title', ''), coalesce(d.payload->>'body', ''),
              nullif(d.payload->>'code', ''), nullif(d.payload->>'lang', ''), nullif(d.payload->>'link', ''),
              case when jsonb_typeof(d.payload->'media') = 'array' and jsonb_array_length(d.payload->'media') > 0 then d.payload->'media' end,
              nullif(d.payload->>'thread_id', ''))
      returning id into v_post;
      update post_drafts set status = 'published', post_id = v_post, updated_at = now() where id = d.id;
      insert into notifications (user_id, icon, text, href) values (d.author_id, 'send', 'Your scheduled post is live.', '/post/' || v_post);
      n := n + 1;
    exception when others then
      update post_drafts set status = 'failed', error = left(sqlerrm, 200), updated_at = now() where id = d.id;
      insert into notifications (user_id, icon, text, href) values (d.author_id, 'alert-triangle', 'Your scheduled post couldn''t go out: ' || left(sqlerrm, 120), '/compose?drafts=1');
    end;
  end loop;
  return n;
end $$;
revoke execute on function public._publish_due_posts() from public, anon, authenticated;
