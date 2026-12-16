-- 0099 follow-up: the old hand-over code (leave_learning, _fill_mentor, the governance job) can clear mentor_id or add a
-- second 'mentor' row. _ensure_pod_mentor now normalizes (one mentor, mentor_id in sync, acting = not certified) and runs
-- whenever mentor_id is cleared.

create or replace function public._ensure_pod_mentor(p_pod text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp learning_pods; cur text; cur_pct int; cand record; tname text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null or lp.visibility <> 'public' then return; end if;
  -- Normalize: exactly one 'mentor' row, matching learning_pods.mentor_id; "acting" = not certified.
  if lp.mentor_id is not null and exists (select 1 from learning_members where pod_id = p_pod and user_id = lp.mentor_id and role = 'mentor') then
    cur := lp.mentor_id;
  else
    select m.user_id into cur from learning_members m where m.pod_id = p_pod and m.role = 'mentor'
      order by coalesce(public._cert_pct(m.user_id, lp.topic), 0) desc limit 1;
  end if;
  if cur is not null then
    update learning_members set role = case when public._mentor_eligible(user_id, lp.topic) then 'submentor' else 'learner' end
      where pod_id = p_pod and role = 'mentor' and user_id <> cur;
    update conversation_members cm set role = case when public._mentor_eligible(cm.user_id, lp.topic) then 'submentor' else 'member' end
      where cm.conversation_id = lp.conversation_id and cm.role = 'mentor' and cm.user_id <> cur;
    if lp.mentor_id is distinct from cur or lp.mentor_acting = public._mentor_eligible(cur, lp.topic) then
      update learning_pods set mentor_id = cur, mentor_acting = not public._mentor_eligible(cur, lp.topic) where id = p_pod;
      select * into lp from learning_pods where id = p_pod;
    end if;
  end if;
  if cur is null then
    -- Never zero mentors: pick a random member, preferring people who have been in the chat lately.
    select m.user_id into cur from learning_members m join profiles p on p.id = m.user_id
      left join conversation_members cm on cm.conversation_id = lp.conversation_id and cm.user_id = m.user_id
      where m.pod_id = p_pod and not p.banned
      order by (cm.last_read_at > now() - interval '7 days') desc nulls last, random() limit 1;
    if cur is null then return; end if;   -- empty Pod
    perform public._set_pod_mentor(p_pod, cur, not public._mentor_eligible(cur, lp.topic));
    select * into lp from learning_pods where id = p_pod;
  end if;
  if exists (select 1 from pod_mentor_offers where pod_id = p_pod and status = 'pending') then return; end if;
  select * into cand from public._pod_candidate(p_pod);
  if cand.user_id is null then return; end if;
  cur_pct := case when lp.mentor_acting then null else public._cert_pct(cur, lp.topic) end;
  if cur_pct is not null and cand.pct < cur_pct + 5 then return; end if;
  insert into pod_mentor_offers (pod_id, user_id, pct) values (p_pod, cand.user_id, cand.pct)
    on conflict (pod_id, user_id) do update set pct = excluded.pct, status = 'pending', created_at = now(), decided_at = null;
  select name into tname from skill_topics where id = lp.topic;
  insert into notifications (user_id, icon, text, href)
    values (cand.user_id, 'trophy', 'You have the top ' || coalesce(tname, '') || ' score in your Pod (' || cand.pct || '%). Want to be its mentor?',
            '/learning/' || p_pod || '?offer=1');
end $$;

create or replace function public._on_pod_mentor_cleared() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  perform public._ensure_pod_mentor(new.id);
  return null;
end $$;
drop trigger if exists zz_pod_mentor_cleared on public.learning_pods;
create trigger zz_pod_mentor_cleared after update of mentor_id on public.learning_pods
  for each row when (new.mentor_id is null and old.mentor_id is not null) execute function public._on_pod_mentor_cleared();
revoke execute on function public._on_pod_mentor_cleared() from public, anon, authenticated;

select public._pod_mentor_sweep();
