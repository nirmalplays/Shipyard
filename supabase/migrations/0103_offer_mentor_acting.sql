-- Volunteering to mentor (offer_mentor) with a 70%+ certificate takes over a seat held by an acting mentor.
CREATE OR REPLACE FUNCTION public.offer_mentor(p_topics text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; t text; lp text; v_role text; out jsonb := '[]'; eligible boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  -- Mentor standing: 300+ Rep and at least one certified topic at 85%+ (certified Skill Check, 0093).
  -- Since 0099: a certified score of 70%+ is enough (Rep no longer gates mentoring).
  eligible := exists (select 1 from skill_certs c where c.user_id = uid and c.pct >= 70 and c.taken_at > now() - interval '365 days');
  update profiles set mentor_status = case when eligible then 'mentor' when mentor_status = 'none' then 'offered' else mentor_status end where id = uid;
  foreach t in array coalesce(p_topics, '{}') loop
    if not exists (select 1 from skill_topics where id = t) then continue; end if;
    insert into mentor_offers (user_id, topic) values (uid, t) on conflict do nothing;
    v_role := case when public._mentor_eligible(uid, t) then 'mentor' when public._submentor_eligible(uid, t) then 'submentor' else null end;
    lp := null;
    if v_role = 'mentor' then
      -- An empty seat, or one held by an acting (uncertified) mentor: a certified volunteer takes it.
      select id into lp from learning_pods where topic = t and visibility = 'public' and (mentor_id is null or mentor_acting) order by mentor_id nulls first, letter limit 1;
      if lp is null and not exists (select 1 from learning_pods where topic = t and visibility = 'public') then lp := public._open_learning_pod(t); end if;
    elsif v_role = 'submentor' then
      select l.id into lp from learning_pods l where l.topic = t and l.visibility = 'public'
        and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'submentor') < 2 order by l.letter limit 1;
    end if;
    if lp is not null and v_role = 'mentor' then
      perform public._set_pod_mentor(lp, uid, false);
    elsif lp is not null and v_role is not null and not exists (select 1 from learning_members where pod_id = lp and user_id = uid and role in ('mentor', 'submentor')) then
      perform public._staff(lp, uid, v_role);
    end if;
    out := out || jsonb_build_array(jsonb_build_object('topic', t, 'role', coalesce(v_role, 'offered'), 'pod_id', lp));
  end loop;
  if eligible then update profiles set title = coalesce(nullif(title, ''), 'Mentor') where id = uid; end if;
  return out;
end $function$;
