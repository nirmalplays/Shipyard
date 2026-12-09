-- Bug reports from inside the app: what happened, optional steps, up to 3 screenshots and basic device info.
-- Screenshots go to the PRIVATE "bug-reports" bucket under <user id>/...; only the reporter and admins can read them.
-- Idempotent.

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bug-reports', 'bug-reports', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists bug_reports_write on storage.objects;
create policy bug_reports_write on storage.objects for insert to authenticated
  with check (bucket_id = 'bug-reports' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists bug_reports_read on storage.objects;
create policy bug_reports_read on storage.objects for select to authenticated
  using (bucket_id = 'bug-reports' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
drop policy if exists bug_reports_delete on storage.objects;
create policy bug_reports_delete on storage.objects for delete to authenticated
  using (bucket_id = 'bug-reports' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));

-- ---------------------------------------------------------------- table
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default auth.uid()::text references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 10 and 4000),
  steps text check (steps is null or char_length(steps) <= 2000),
  screenshots text[] not null default '{}' check (cardinality(screenshots) <= 3),
  app_version text,
  device text,
  status text not null default 'open' check (status in ('open', 'fixed', 'closed')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bug_reports_status_idx on public.bug_reports (status, created_at desc);
create index if not exists bug_reports_user_idx on public.bug_reports (user_id, created_at desc);

alter table public.bug_reports enable row level security;

drop policy if exists bug_reports_insert on public.bug_reports;
create policy bug_reports_insert on public.bug_reports for insert to authenticated
  with check (user_id = auth.uid()::text and status = 'open' and admin_note is null);
drop policy if exists bug_reports_select on public.bug_reports;
create policy bug_reports_select on public.bug_reports for select to authenticated
  using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists bug_reports_admin_update on public.bug_reports;
create policy bug_reports_admin_update on public.bug_reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Screenshots must be the reporter's own files.
create or replace function public.check_bug_report() returns trigger
language plpgsql as $$
declare p text;
begin
  foreach p in array coalesce(new.screenshots, '{}') loop
    if split_part(p, '/', 1) <> new.user_id then
      raise exception 'Screenshots must be uploaded from your own account.' using errcode = 'P0001';
    end if;
  end loop;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists bug_reports_check on public.bug_reports;
create trigger bug_reports_check before insert or update on public.bug_reports
  for each row execute function public.check_bug_report();

-- At most 5 reports per member per hour, so the inbox stays readable.
create or replace function public.bug_report_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from bug_reports where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have sent a lot of reports in the last hour. Please try again a little later.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists bug_reports_rate on public.bug_reports;
create trigger bug_reports_rate before insert on public.bug_reports
  for each row execute function public.bug_report_rate();

grant select, insert, update on public.bug_reports to authenticated;

-- Admins get a notification for each new report; the reporter hears back when it is fixed or closed.
create or replace function public.bug_report_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into notifications (user_id, icon, text, href)
    select p.id, '🐞', 'New bug report: ' || left(regexp_replace(new.body, '\s+', ' ', 'g'), 80), '/bug-reports'
    from profiles p where p.is_admin and p.id <> new.user_id;
  elsif new.status is distinct from old.status and new.status in ('fixed', 'closed') then
    insert into notifications (user_id, icon, text, href)
    values (new.user_id, case when new.status = 'fixed' then '✅' else '🐞' end,
            case when new.status = 'fixed' then 'The bug you reported is fixed. Thanks for helping make Shipyard better!'
                 else 'Your bug report was reviewed and closed.' end
            || coalesce(' Note: ' || new.admin_note, ''), '/report-bug');
  end if;
  return new;
end $$;
drop trigger if exists bug_reports_notify on public.bug_reports;
create trigger bug_reports_notify after insert or update of status on public.bug_reports
  for each row execute function public.bug_report_notify();
