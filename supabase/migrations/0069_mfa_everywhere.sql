-- 0069: Close the 2FA gaps left by 0067 (which covered direct table access only).
-- 1) Every database API request (tables AND rpc functions, including security-definer ones that skip RLS) now passes a
--    PostgREST pre-request check: a 2FA account that hasn't entered its code is refused.
-- 2) Stored files (chat media, posts, avatars) get the same restrictive rule on storage.objects.
-- Accounts without 2FA, anonymous visitors and the service role are unaffected (_mfa_ok() is true for them).

grant execute on function public._mfa_ok() to service_role;

create or replace function public.check_mfa_request() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._mfa_ok() then
    raise exception 'Two-factor code required. Open Shipyard and enter the code from your authenticator app.'
      using errcode = '42501';
  end if;
end $$;
revoke execute on function public.check_mfa_request() from public;
grant execute on function public.check_mfa_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.check_mfa_request';
notify pgrst, 'reload config';

drop policy if exists mfa_required on storage.objects;
create policy mfa_required on storage.objects as restrictive for all to authenticated
  using ((select public._mfa_ok())) with check ((select public._mfa_ok()));
