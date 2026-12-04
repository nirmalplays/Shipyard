-- 0067: Enforce two-factor on the server. If an account has a verified authenticator factor, its session must be at
-- assurance level aal2 (password + code) to read or write any public table. Accounts without 2FA are unaffected.
-- Restrictive policies AND with the existing permissive ones. (select ...) makes Postgres evaluate the check once per
-- statement, not per row.
create or replace function public._mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke execute on function public._mfa_ok() from public;
grant execute on function public._mfa_ok() to anon, authenticated;

do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity loop
    execute format('drop policy if exists mfa_required on public.%I', r.relname);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select public._mfa_ok())) with check ((select public._mfa_ok()))', r.relname);
  end loop;
end $$;
