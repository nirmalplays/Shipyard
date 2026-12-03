-- 0034: daily games fairness.
--  - A correct answer always scores the base 10 points. Very fast solves (under 2 s) are still flagged and lose the
--    speed bonus and their place in the "faster than X%" ranking, but no longer score 0 (a quick, honest tap on a
--    4-line puzzle was showing "Solved, +0 points").
--  - start_game returns the answer once the member has finished, so the app can show the right line or option.
--  - Plays that were solved but zeroed by the old rule get their 10 points back. Idempotent.

create or replace function public.finish_game(p_game text, p_solved boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; gp game_plays; secs_f numeric; secs int; pts int := 0; beat numeric; total int; faster int; v_flag boolean := false; ans text;
begin
  select * into gp from game_plays where game_id = p_game and user_id = uid for update;
  secs_f := extract(epoch from now() - gp.started_at);
  secs := greatest(1, round(secs_f)::int);
  if p_solved then
    if secs_f < 2 then
      v_flag := true;           -- too fast to be read: base points only, kept out of the speed ranking
      pts := 10;
    else
      pts := 10 + greatest(0, 10 - secs / 15);
    end if;
  end if;
  update game_plays set solved = p_solved, finished = true, seconds = secs, points = pts, flagged = v_flag, finished_at = now()
    where game_id = p_game and user_id = uid;
  if pts > 0 then
    update profiles set game_points = game_points + pts,
      game_streak = case when last_game_date = today_ist() then game_streak when last_game_date = today_ist() - 1 then game_streak + 1 else 1 end,
      last_game_date = today_ist() where id = uid;
  end if;
  select count(*), count(*) filter (where seconds > secs) into total, faster from game_plays where game_id = p_game and solved and not flagged;
  beat := case when total > 1 and p_solved and not v_flag then round(100.0 * faster / (total - 1)) else null end;
  select answer into ans from game_answers where game_id = p_game;
  return jsonb_build_object('solved', p_solved, 'seconds', secs, 'points', pts, 'beat_pct', beat, 'players', total, 'answer', ans);
end $$;

create or replace function public.start_game(p_type text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; g games; gp game_plays; ans text;
begin
  select * into g from games where type = p_type and play_date = today_ist();
  if g.id is null then
    -- Rotate deterministically through the puzzle bank so every member gets the same puzzle today.
    select * into g from games where type = p_type
      order by id offset (today_ist() - date '2026-01-01') % greatest(1, (select count(*) from games where type = p_type)) limit 1;
  end if;
  if g.id is null then raise exception 'No puzzle today.'; end if;
  insert into game_plays (game_id, user_id) values (g.id, uid) on conflict do nothing;
  select * into gp from game_plays where game_id = g.id and user_id = uid;
  if gp.finished then select answer into ans from game_answers where game_id = g.id; end if;
  return jsonb_build_object('game_id', g.id, 'type', g.type, 'puzzle', g.puzzle, 'guesses', gp.guesses,
    'solved', gp.solved, 'finished', gp.finished, 'points', gp.points, 'seconds', gp.seconds, 'answer', ans);
end $$;

-- Give back the points the old rule took from honest fast solves.
with fixed as (
  update game_plays set points = 10
  where solved and flagged and points = 0
  returning user_id
)
update profiles p set game_points = p.game_points + 10 * f.n
from (select user_id, count(*) n from fixed group by user_id) f
where p.id = f.user_id;
