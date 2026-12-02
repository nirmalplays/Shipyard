-- 0014: Record acceptance of the Terms, Privacy Policy and Community Guidelines (proof of consent, DPDP Act).
alter table public.profiles add column if not exists terms_version text;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;

create table if not exists public.consent_log (
  id bigserial primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now()
);
alter table public.consent_log enable row level security;
drop policy if exists consent_log_own on public.consent_log;
create policy consent_log_own on public.consent_log for select to authenticated using (user_id = auth.uid()::text);

-- The only way to set terms_version / terms_accepted_at.
create or replace function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_version is null or length(p_version) > 20 then raise exception 'Invalid version.'; end if;
  update profiles set terms_version = p_version, terms_accepted_at = now() where id = uid;
  if not found then raise exception 'Create your profile first.'; end if;
  insert into consent_log (user_id, version) values (uid, p_version);
end $$;

-- Clients cannot write these columns directly (insert or update); only accept_terms can.
create or replace function public.protect_consent_fields() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.terms_version := null; new.terms_accepted_at := null;
    else
      new.terms_version := old.terms_version; new.terms_accepted_at := old.terms_accepted_at;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_consent_fields on public.profiles;
create trigger protect_consent_fields before insert or update on public.profiles for each row execute function public.protect_consent_fields();

revoke all on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;
