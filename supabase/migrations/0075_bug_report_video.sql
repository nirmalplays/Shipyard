-- Bug reports can carry one screen recording (picked from the gallery, up to 50 MB) next to the screenshots.
-- Idempotent.

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp']
where id = 'bug-reports';

alter table public.bug_reports add column if not exists video text;

-- Screenshots and the recording must be the reporter's own files.
create or replace function public.check_bug_report() returns trigger
language plpgsql as $$
declare p text;
begin
  foreach p in array coalesce(new.screenshots, '{}') loop
    if split_part(p, '/', 1) <> new.user_id then
      raise exception 'Screenshots must be uploaded from your own account.' using errcode = 'P0001';
    end if;
  end loop;
  if new.video is not null and split_part(new.video, '/', 1) <> new.user_id then
    raise exception 'Recordings must be uploaded from your own account.' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;
