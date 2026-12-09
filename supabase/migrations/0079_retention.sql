-- DPDP retention (needs owner approval before applying): IP addresses, moderation records and reports older than
-- one year are deleted every night. The DPDP Rules ask for logs to be kept at least a year; the Privacy Policy promises no longer.

-- ---------------------------------------------------------------- 3. retention
create or replace function public.retention_job() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from member_ips where last_seen < now() - interval '1 year';
  delete from moderation_actions where created_at < now() - interval '1 year';
  if to_regclass('public.reports') is not null then
    execute $q$delete from reports where created_at < now() - interval '1 year'$q$;
  end if;
end $$;
revoke all on function public.retention_job() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'shipyard-retention') then perform cron.unschedule('shipyard-retention'); end if;
  perform cron.schedule('shipyard-retention', '40 20 * * *', 'select public.retention_job()');
end $$;
