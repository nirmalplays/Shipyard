-- Security audit 2026-12-16. Postgres gives EXECUTE on every new function to PUBLIC, and PostgREST exposes every
-- function in `public` as /rest/v1/rpc/<name>. So internal SECURITY DEFINER helpers were callable by anyone holding
-- the public anon key, even signed out. Confirmed holes:
--   * _push(payload)               send any push notification to any member's phone
--   * _grant_founding_tester(uid)  hand out the locked Founding Tester title
--   * _study_person(me, them)      read anyone's Study Buddy profile
--   (+ _sync_verified, _check_auto_ambassador, _title_owned, _cosmetics_free, _study_locked_until, ...)
-- Internal helpers (name starts with "_") are now callable only by the database itself: triggers and other SECURITY
-- DEFINER functions run as the owner, so they keep working. Kept callable on purpose, because row-level policies,
-- the pre-request gate or SECURITY INVOKER functions run them as the member:
--   _mfa_ok (every mfa_required policy + the assess Edge Function), _view_once_window (chat-media storage policy),
--   _ip_check/_platform_check/_client_ip (ip_guard pre-request gate), _season_id/_season_start, _assess_payload/_assess_public.
-- Re-run this file after adding new "_" helpers: it is idempotent.

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname like '\_%'
      and pg_get_function_result(p.oid) <> 'trigger'
      and p.proname not in ('_mfa_ok', '_view_once_window', '_ip_check', '_platform_check', '_client_ip',
                            '_season_id', '_season_start', '_assess_payload', '_assess_public')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- Pin search_path on the functions the advisor flagged (stops a caller-controlled search_path from swapping objects).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('dedupe_badges', 'today_ist', 'me', 'protect_learning_fields', '_admin_media', '_assess_public',
        '_study_week', 'protect_profile_fields', 'stack_emoji', '_sync_goals', 'protect_consent_fields', '_career_arr',
        'check_bug_report', 'level_rank', 'check_post_media', 'check_avatar_path', 'protect_style_fields',
        'protect_reward_fields', 'ip_guard', '_client_ip', 'protect_admin_flag', 'b64url')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, extensions, pg_temp', f.sig);
  end loop;
end $$;
