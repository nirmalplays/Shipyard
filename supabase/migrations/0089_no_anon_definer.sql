-- Security audit 2026-12-16, part 2. Root cause of 0088: Supabase's default privileges grant EXECUTE on every new
-- function in `public` to anon (signed-out visitors) and PUBLIC. Early migrations revoked that each time (security
-- test B-19); later ones forgot, so 30+ SECURITY DEFINER functions were callable without signing in.
--  1. Signed-out visitors and PUBLIC lose EXECUTE on every SECURITY DEFINER function in public. Members keep exactly
--     the access they had (re-granted explicitly to `authenticated` where they had it).
--     Exception: check_mfa_request is PostgREST's pre-request hook and runs for every request, signed in or not.
--  2. Future functions no longer default to anon/PUBLIC. They still default to `authenticated` so new RPCs work;
--     internal "_" helpers still need 0088 re-run (or an explicit revoke).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'EXECUTE') as members
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname <> 'check_mfa_request'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.members then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

alter default privileges for role postgres in schema public revoke execute on functions from public, anon;
