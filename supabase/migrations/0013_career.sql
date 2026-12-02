-- 0013: Career toolkit (PRD: Interview Experience Vault, resume reviews, mock interviews, referrals, "Ready to hire").
-- Idempotent: safe to re-run. Every table has RLS; every write goes through a SECURITY DEFINER RPC that checks
-- auth.uid(), validates input, rate-limits and runs check_content() on user text.

-- ================================================================ profile flag
alter table public.profiles add column if not exists ready_to_hire boolean not null default false;

-- ================================================================ helpers (internal)
create or replace function public._career_uid() returns text
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Finish setting up your profile first.' using errcode = 'P0001'; end if;
  if p.banned or p.suspended_until > now() then
    raise exception 'Your account can''t do this right now.' using errcode = 'P0001';
  end if;
  return uid;
end $$;

/** Trims, length-checks and content-checks one piece of user text. */
create or replace function public._career_text(t text, maxlen int, label text default 'That') returns text
language plpgsql stable security definer set search_path = public as $$
begin
  t := btrim(coalesce(t, ''));
  if length(t) > maxlen then
    raise exception '% is too long (% characters max).', label, maxlen using errcode = 'P0001';
  end if;
  perform check_content(t);
  return t;
end $$;

/** Runs check_content on every string inside a JSON value. */
create or replace function public._career_check_json(j jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if j is null then return; end if;
  for v in select x #>> '{}' from jsonb_path_query(j, 'strict $.**') x where jsonb_typeof(x) = 'string' loop
    perform check_content(v);
  end loop;
end $$;

create or replace function public._career_url(u text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  u := btrim(coalesce(u, ''));
  if u = '' then return ''; end if;
  if length(u) > 500 then raise exception 'That link is too long.' using errcode = 'P0001'; end if;
  if u !~* '^https?://[^\s/$.?#][^\s]*$' and u !~ '^/career/resume\?u=[a-z0-9_.]{3,20}$' then
    raise exception 'Links must start with http:// or https://' using errcode = 'P0001';
  end if;
  perform check_content(u);
  return u;
end $$;

create or replace function public._career_arr(j jsonb, maxn int, label text) returns jsonb
language plpgsql immutable as $$
begin
  if j is null or jsonb_typeof(j) = 'null' then return '[]'::jsonb; end if;
  if jsonb_typeof(j) <> 'array' then raise exception '% must be a list.', label using errcode = 'P0001'; end if;
  if jsonb_array_length(j) > maxn then raise exception 'Up to % items in %.', maxn, label using errcode = 'P0001'; end if;
  return j;
end $$;

-- ================================================================ Ready to hire
create or replace function public.set_ready_to_hire(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  update profiles set ready_to_hire = coalesce(p_on, false) where id = uid;
  return coalesce(p_on, false);
end $$;

-- ================================================================ resumes
create table if not exists public.resumes (
  user_id      text primary key references public.profiles(id) on delete cascade,
  headline     text not null default '',
  summary      text not null default '',
  skills       text[] not null default '{}',
  experience   jsonb not null default '[]',   -- [{title, org, location, start, end, bullets: [text]}]
  projects     jsonb not null default '[]',   -- manual: [{title, url, description, stack}]
  project_ids  text[] not null default '{}',  -- Shipyard projects to include
  education    jsonb not null default '[]',   -- [{school, degree, start, end, score}]
  links        jsonb not null default '{}',   -- {github, linkedin, portfolio, email}
  achievements jsonb not null default '[]',   -- [text]
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.resumes enable row level security;

create table if not exists public.resume_reviews (
  id           text primary key default gen_random_uuid()::text,
  user_id      text not null references public.profiles(id) on delete cascade,
  reviewer_id  text references public.profiles(id) on delete set null,  -- null = open to any mentor or peer
  note         text not null default '',
  status       text not null default 'open' check (status in ('open', 'claimed', 'submitted', 'closed', 'cancelled')),
  helpful      boolean,
  rewarded     boolean not null default false,
  created_at   timestamptz not null default now(),
  claimed_at   timestamptz,
  submitted_at timestamptz,
  closed_at    timestamptz
);
create index if not exists resume_reviews_user_idx on public.resume_reviews(user_id);
create index if not exists resume_reviews_reviewer_idx on public.resume_reviews(reviewer_id);
alter table public.resume_reviews enable row level security;

create table if not exists public.resume_review_comments (
  id         text primary key default gen_random_uuid()::text,
  review_id  text not null references public.resume_reviews(id) on delete cascade,
  author_id  text not null references public.profiles(id) on delete cascade,
  section    text not null check (section in ('headline', 'summary', 'skills', 'experience', 'projects', 'education', 'links', 'achievements', 'general')),
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists resume_review_comments_review_idx on public.resume_review_comments(review_id, created_at);
alter table public.resume_review_comments enable row level security;

-- Referral requests are declared here because resume visibility depends on them.
create table if not exists public.referral_offers (
  id            text primary key default gen_random_uuid()::text,
  user_id       text not null references public.profiles(id) on delete cascade,
  company       text not null,
  roles         text not null default '',
  rules         text not null default '',
  monthly_limit int  not null default 5 check (monthly_limit between 1 and 20),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists referral_offers_one_active on public.referral_offers(user_id, lower(company)) where active;
alter table public.referral_offers enable row level security;

create table if not exists public.referral_requests (
  id          text primary key default gen_random_uuid()::text,
  offer_id    text not null references public.referral_offers(id) on delete cascade,
  seeker_id   text not null references public.profiles(id) on delete cascade,
  resume_link text not null default '',
  note        text not null default '',
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  response    text not null default '',
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  unique (offer_id, seeker_id)
);
create index if not exists referral_requests_seeker_idx on public.referral_requests(seeker_id);
alter table public.referral_requests enable row level security;

/** Who may read a resume: the owner, anyone if public, admins, reviewers of a live review request,
 *  and people the owner asked for a referral. */
create or replace function public.can_read_resume(owner text) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid()::text
    or coalesce((select is_public from resumes where user_id = owner), false)
    or public.is_admin()
    or exists (select 1 from resume_reviews r where r.user_id = owner and r.status in ('open', 'claimed', 'submitted')
               and (r.reviewer_id = auth.uid()::text or (r.reviewer_id is null and r.status = 'open')))
    or exists (select 1 from referral_requests q join referral_offers o on o.id = q.offer_id
               where q.seeker_id = owner and o.user_id = auth.uid()::text and q.status in ('pending', 'accepted'))
$$;

drop policy if exists resumes_read on public.resumes;
create policy resumes_read on public.resumes for select to authenticated using (public.can_read_resume(user_id));

create or replace function public.can_see_review(rid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from resume_reviews r where r.id = rid and (
    r.user_id = auth.uid()::text or r.reviewer_id = auth.uid()::text
    or (r.status = 'open' and r.reviewer_id is null) or public.is_admin()))
$$;
drop policy if exists resume_reviews_read on public.resume_reviews;
create policy resume_reviews_read on public.resume_reviews for select to authenticated using (public.can_see_review(id));
drop policy if exists resume_review_comments_read on public.resume_review_comments;
create policy resume_review_comments_read on public.resume_review_comments for select to authenticated
  using (exists (select 1 from resume_reviews r where r.id = review_id
                 and (r.user_id = auth.uid()::text or r.reviewer_id = auth.uid()::text or public.is_admin())));

/** Saves the whole resume (upsert). Text is content-checked; lists are size-capped. */
create or replace function public.save_resume(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); cur resumes; skills text[]; pids text[]; links jsonb;
begin
  select * into cur from resumes where user_id = uid;
  if cur.user_id is not null and cur.updated_at > now() - interval '1 second' then
    raise exception 'Saving too fast. Try again in a moment.' using errcode = 'P0001';
  end if;
  if length(p::text) > 40000 then raise exception 'Your resume is too long. Keep it to one or two pages.' using errcode = 'P0001'; end if;
  perform _career_check_json(p);
  select coalesce(array_agg(distinct left(btrim(s), 40)), '{}') into skills
    from jsonb_array_elements_text(_career_arr(p -> 'skills', 40, 'Skills')) s where btrim(s) <> '';
  -- Only projects you created or contributed to can be included.
  select coalesce(array_agg(distinct pr.id), '{}') into pids
    from jsonb_array_elements_text(_career_arr(p -> 'project_ids', 12, 'Projects')) x
    join projects pr on pr.id = x
    where pr.created_by = uid or exists (select 1 from project_contributors pc where pc.project_id = pr.id and pc.user_id = uid);
  links := case when jsonb_typeof(p -> 'links') = 'object' then p -> 'links' else '{}'::jsonb end;
  insert into resumes as r (user_id, headline, summary, skills, experience, projects, project_ids, education, links, achievements, updated_at)
  values (uid,
    _career_text(p ->> 'headline', 140, 'Headline'),
    _career_text(p ->> 'summary', 1200, 'Summary'),
    skills,
    _career_arr(p -> 'experience', 12, 'Experience'),
    _career_arr(p -> 'projects', 10, 'Projects'),
    pids,
    _career_arr(p -> 'education', 6, 'Education'),
    links,
    _career_arr(p -> 'achievements', 15, 'Achievements'),
    now())
  on conflict (user_id) do update set headline = excluded.headline, summary = excluded.summary, skills = excluded.skills,
    experience = excluded.experience, projects = excluded.projects, project_ids = excluded.project_ids,
    education = excluded.education, links = excluded.links, achievements = excluded.achievements, updated_at = now();
end $$;

create or replace function public.set_resume_public(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  if not exists (select 1 from resumes where user_id = uid) then
    raise exception 'Save your resume first.' using errcode = 'P0001';
  end if;
  update resumes set is_public = coalesce(p_on, false) where user_id = uid;
  return coalesce(p_on, false);
end $$;

/** Ask the community (or one person by username) to review your resume. One live request at a time, 3 a week. */
create or replace function public.request_resume_review(p_note text, p_reviewer text default null) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); rid text; rev text; n int; me_name text;
begin
  if not exists (select 1 from resumes where user_id = uid and (headline <> '' or summary <> '' or jsonb_array_length(experience) > 0 or array_length(project_ids, 1) > 0)) then
    raise exception 'Add a headline, summary or some experience before asking for a review.' using errcode = 'P0001';
  end if;
  if exists (select 1 from resume_reviews where user_id = uid and status in ('open', 'claimed', 'submitted')) then
    raise exception 'You already have a review in progress. Close it before asking again.' using errcode = 'P0001';
  end if;
  select count(*) into n from resume_reviews where user_id = uid and created_at > now() - interval '7 days';
  if n >= 3 then raise exception 'You can ask for 3 reviews a week.' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_reviewer, '')), '') is not null then
    select id into rev from profiles where username = lower(btrim(ltrim(p_reviewer, '@')));
    if rev is null then raise exception 'No member with that username.' using errcode = 'P0001'; end if;
    if rev = uid then raise exception 'Ask someone else to review your resume.' using errcode = 'P0001'; end if;
    if exists (select 1 from blocks where (blocker_id = rev and blocked_id = uid) or (blocker_id = uid and blocked_id = rev)) then
      raise exception 'You can''t ask this member.' using errcode = 'P0001';
    end if;
  end if;
  insert into resume_reviews (user_id, reviewer_id, note, status, claimed_at)
    values (uid, rev, _career_text(p_note, 500, 'Your note'), case when rev is null then 'open' else 'claimed' end,
            case when rev is null then null else now() end)
    returning id into rid;
  if rev is not null then
    select name into me_name from profiles where id = uid;
    perform notify_user(rev, '', me_name || ' asked you to review their resume.', '/career/resume?review=' || rid);
  end if;
  return rid;
end $$;

create or replace function public.claim_resume_review(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r resume_reviews; n int; me_name text;
begin
  select * into r from resume_reviews where id = p_id for update;
  if r.id is null or r.status <> 'open' or r.reviewer_id is not null then
    raise exception 'This review was already picked up.' using errcode = 'P0001';
  end if;
  if r.user_id = uid then raise exception 'You can''t review your own resume.' using errcode = 'P0001'; end if;
  select count(*) into n from resume_reviews where reviewer_id = uid and status = 'claimed';
  if n >= 3 then raise exception 'Finish your 3 open reviews first.' using errcode = 'P0001'; end if;
  update resume_reviews set reviewer_id = uid, status = 'claimed', claimed_at = now() where id = p_id;
  select name into me_name from profiles where id = uid;
  perform notify_user(r.user_id, '', me_name || ' is reviewing your resume.', '/career/resume');
end $$;

create or replace function public.comment_resume_review(p_id text, p_section text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r resume_reviews; n int; cid text; body text;
begin
  select * into r from resume_reviews where id = p_id;
  if r.id is null or not (r.reviewer_id = uid or r.user_id = uid) or r.status not in ('claimed', 'submitted') then
    raise exception 'You can''t comment on this review.' using errcode = 'P0001';
  end if;
  body := _career_text(p_body, 1500, 'Comment');
  if body = '' then raise exception 'Write a comment first.' using errcode = 'P0001'; end if;
  select count(*) into n from resume_review_comments where author_id = uid and created_at > now() - interval '10 minutes';
  if n >= 30 then raise exception 'You''re commenting too fast. Try again in a few minutes.' using errcode = 'P0001'; end if;
  insert into resume_review_comments (review_id, author_id, section, body) values (p_id, uid, p_section, body) returning id into cid;
  return cid;
end $$;

create or replace function public.submit_resume_review(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r resume_reviews; me_name text;
begin
  select * into r from resume_reviews where id = p_id for update;
  if r.id is null or r.reviewer_id is distinct from uid or r.status <> 'claimed' then
    raise exception 'You can''t submit this review.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from resume_review_comments where review_id = p_id and author_id = uid) then
    raise exception 'Leave at least one comment before submitting.' using errcode = 'P0001';
  end if;
  update resume_reviews set status = 'submitted', submitted_at = now() where id = p_id;
  select name into me_name from profiles where id = uid;
  perform notify_user(r.user_id, '', me_name || ' finished reviewing your resume.', '/career/resume');
end $$;

/** The owner closes a submitted review. "Helpful" gives the reviewer +15 Rep:
 *  at most 3 rewarded reviews a day per reviewer and once per reviewer/owner pair every 30 days. */
create or replace function public.close_resume_review(p_id text, p_helpful boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r resume_reviews; today_n int; pair_n int; reward boolean := false;
begin
  select * into r from resume_reviews where id = p_id for update;
  if r.id is null or r.user_id <> uid or r.status <> 'submitted' then
    raise exception 'You can''t close this review.' using errcode = 'P0001';
  end if;
  if coalesce(p_helpful, false) and r.reviewer_id is not null then
    select count(*) into today_n from rep_events where user_id = r.reviewer_id and action = 'Resume review accepted'
      and created_at > now() - interval '1 day';
    select count(*) into pair_n from resume_reviews where user_id = uid and reviewer_id = r.reviewer_id and rewarded
      and closed_at > now() - interval '30 days';
    if today_n < 3 and pair_n = 0 then
      perform add_rep(r.reviewer_id, 'Resume review accepted', 15, p_id);
      reward := true;
    end if;
  end if;
  update resume_reviews set status = 'closed', helpful = coalesce(p_helpful, false), rewarded = reward, closed_at = now() where id = p_id;
  return reward;
end $$;

create or replace function public.cancel_resume_review(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r resume_reviews;
begin
  select * into r from resume_reviews where id = p_id for update;
  if r.id is null then raise exception 'Review not found.' using errcode = 'P0001'; end if;
  if r.user_id = uid and r.status in ('open', 'claimed') then
    update resume_reviews set status = 'cancelled', closed_at = now() where id = p_id;
  elsif r.reviewer_id = uid and r.status = 'claimed' then
    -- A reviewer can hand it back to the community.
    update resume_reviews set reviewer_id = null, status = 'open', claimed_at = null where id = p_id;
  else
    raise exception 'You can''t cancel this review.' using errcode = 'P0001';
  end if;
end $$;

-- ================================================================ application tracker (private)
create table if not exists public.job_applications (
  id               text primary key default gen_random_uuid()::text,
  user_id          text not null references public.profiles(id) on delete cascade,
  company          text not null,
  role             text not null default '',
  link             text not null default '',
  stage            text not null default 'saved' check (stage in ('saved', 'applied', 'oa', 'interview', 'offer', 'rejected')),
  applied_on       date,
  notes            text not null default '',
  next_step        text not null default '',
  remind_on        date,
  source           text not null default 'manual' check (source in ('manual', 'opportunity')),
  source_id        text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  stage_changed_at timestamptz not null default now(),
  unique (user_id, source_id)
);
create index if not exists job_applications_user_idx on public.job_applications(user_id, updated_at desc);
alter table public.job_applications enable row level security;
drop policy if exists job_applications_own on public.job_applications;
create policy job_applications_own on public.job_applications for select to authenticated using (user_id = auth.uid()::text);

/** Creates (no id) or updates (own id) an application. 40 new ones a day. */
create or replace function public.save_application(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); aid text := nullif(p ->> 'id', ''); cur job_applications; n int;
  v_company text; v_role text; v_link text; v_stage text; v_notes text; v_next text; v_remind date; v_applied date;
  v_source text := coalesce(nullif(p ->> 'source', ''), 'manual'); v_source_id text := nullif(p ->> 'source_id', '');
begin
  v_company := _career_text(p ->> 'company', 100, 'Company');
  if v_company = '' then raise exception 'Add the company name.' using errcode = 'P0001'; end if;
  v_role := _career_text(p ->> 'role', 120, 'Role');
  v_link := _career_url(p ->> 'link');
  v_stage := coalesce(nullif(p ->> 'stage', ''), 'saved');
  if v_stage not in ('saved', 'applied', 'oa', 'interview', 'offer', 'rejected') then raise exception 'Unknown stage.' using errcode = 'P0001'; end if;
  v_notes := _career_text(p ->> 'notes', 2000, 'Notes');
  v_next := _career_text(p ->> 'next_step', 200, 'Next step');
  begin
    v_remind := nullif(p ->> 'remind_on', '')::date;
    v_applied := nullif(p ->> 'applied_on', '')::date;
  exception when others then
    raise exception 'Dates must look like 2026-12-31.' using errcode = 'P0001';
  end;
  if v_applied is null and v_stage <> 'saved' then v_applied := today_ist(); end if;
  if v_applied > today_ist() + 1 then raise exception 'The applied date can''t be in the future.' using errcode = 'P0001'; end if;
  if aid is null then
    select count(*) into n from job_applications where user_id = uid and created_at > now() - interval '1 day';
    if n >= 40 then raise exception 'You''ve added 40 applications today. Come back tomorrow.' using errcode = 'P0001'; end if;
    if v_source = 'opportunity' and v_source_id is not null
       and exists (select 1 from job_applications where user_id = uid and source_id = v_source_id) then
      select id into aid from job_applications where user_id = uid and source_id = v_source_id;
      return aid;
    end if;
    insert into job_applications (user_id, company, role, link, stage, applied_on, notes, next_step, remind_on, source, source_id)
      values (uid, v_company, v_role, v_link, v_stage, v_applied, v_notes, v_next, v_remind,
              case when v_source = 'opportunity' then 'opportunity' else 'manual' end, v_source_id)
      returning id into aid;
  else
    select * into cur from job_applications where id = aid and user_id = uid for update;
    if cur.id is null then raise exception 'Application not found.' using errcode = 'P0001'; end if;
    update job_applications set company = v_company, role = v_role, link = v_link, stage = v_stage,
      applied_on = v_applied, notes = v_notes, next_step = v_next, remind_on = v_remind, updated_at = now(),
      stage_changed_at = case when cur.stage <> v_stage then now() else cur.stage_changed_at end
      where id = aid;
  end if;
  return aid;
end $$;

create or replace function public.move_application(p_id text, p_stage text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  if p_stage not in ('saved', 'applied', 'oa', 'interview', 'offer', 'rejected') then raise exception 'Unknown stage.' using errcode = 'P0001'; end if;
  update job_applications set stage = p_stage, updated_at = now(), stage_changed_at = now(),
    applied_on = coalesce(applied_on, case when p_stage <> 'saved' then today_ist() end)
    where id = p_id and user_id = uid and stage <> p_stage;
end $$;

create or replace function public.delete_application(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  delete from job_applications where id = p_id and user_id = uid;
end $$;

/** Daily 09:00 IST: nudges people whose follow-up reminder is due today. */
create or replace function public.career_reminders_job() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, icon, text, href)
  select a.user_id, '', 'Follow up today: ' || a.company || coalesce(nullif(' · ' || a.role, ' · '), '')
           || case when a.next_step <> '' then ' — ' || a.next_step else '' end,
         '/career/applications'
  from job_applications a
  where a.remind_on = today_ist() and a.stage not in ('offer', 'rejected');
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shipyard-career-reminders';
    perform cron.schedule('shipyard-career-reminders', '30 3 * * *', 'select public.career_reminders_job()');
  end if;
end $$;

-- ================================================================ mock interviews
create table if not exists public.mock_volunteers (
  user_id    text primary key references public.profiles(id) on delete cascade,
  topics     text[] not null default '{}',
  levels     text[] not null default '{}',
  note       text not null default '',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mock_volunteers enable row level security;
drop policy if exists mock_volunteers_read on public.mock_volunteers;
create policy mock_volunteers_read on public.mock_volunteers for select to authenticated using (active or user_id = auth.uid()::text);

create table if not exists public.mock_requests (
  id              text primary key default gen_random_uuid()::text,
  user_id         text not null references public.profiles(id) on delete cascade,
  role            text not null,
  topic           text not null default '',
  level           text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  preferred_times text not null default '',
  note            text not null default '',
  target_id       text references public.profiles(id) on delete set null,  -- asked one volunteer directly
  status          text not null default 'open' check (status in ('open', 'matched', 'done', 'cancelled')),
  interviewer_id  text references public.profiles(id) on delete set null,
  conversation_id text references public.conversations(id) on delete set null,
  scheduled_at    timestamptz,
  created_at      timestamptz not null default now(),
  matched_at      timestamptz
);
create index if not exists mock_requests_status_idx on public.mock_requests(status, created_at desc);
alter table public.mock_requests enable row level security;
drop policy if exists mock_requests_read on public.mock_requests;
create policy mock_requests_read on public.mock_requests for select to authenticated using (
  user_id = auth.uid()::text or interviewer_id = auth.uid()::text or target_id = auth.uid()::text
  or (status = 'open' and target_id is null) or public.is_admin());

create table if not exists public.mock_feedback (
  request_id      text not null references public.mock_requests(id) on delete cascade,
  from_id         text not null references public.profiles(id) on delete cascade,
  to_id           text not null references public.profiles(id) on delete cascade,
  communication   int not null check (communication between 1 and 5),
  problem_solving int not null check (problem_solving between 1 and 5),
  technical       int not null check (technical between 1 and 5),
  overall         int not null check (overall between 1 and 5),
  notes           text not null default '',
  created_at      timestamptz not null default now(),
  primary key (request_id, from_id)
);
alter table public.mock_feedback enable row level security;
drop policy if exists mock_feedback_read on public.mock_feedback;
create policy mock_feedback_read on public.mock_feedback for select to authenticated
  using (from_id = auth.uid()::text or to_id = auth.uid()::text or public.is_admin());

create or replace function public.set_mock_volunteer(p_active boolean, p_topics text[], p_levels text[], p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); t text[]; l text[];
begin
  select coalesce(array_agg(distinct left(btrim(x), 40)), '{}') into t from unnest(coalesce(p_topics, '{}')) x where btrim(x) <> '';
  if array_length(t, 1) > 12 then raise exception 'Pick up to 12 topics.' using errcode = 'P0001'; end if;
  perform check_content(array_to_string(t, ' '));
  select coalesce(array_agg(distinct x), '{}') into l from unnest(coalesce(p_levels, '{}')) x where x in ('beginner', 'intermediate', 'advanced');
  if coalesce(p_active, false) and coalesce(array_length(t, 1), 0) = 0 then
    raise exception 'Add at least one topic you can interview on.' using errcode = 'P0001';
  end if;
  insert into mock_volunteers (user_id, topics, levels, note, active)
    values (uid, t, l, _career_text(p_note, 300, 'Note'), coalesce(p_active, false))
  on conflict (user_id) do update set topics = excluded.topics, levels = excluded.levels, note = excluded.note,
    active = excluded.active, updated_at = now();
end $$;

/** Post a mock interview request (open, or sent to one volunteer by username). Two live requests max, 5 a week. */
create or replace function public.create_mock_request(p_role text, p_topic text, p_level text, p_times text, p_note text, p_target text default null) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); n int; tgt text; rid text; v_role text; me_name text;
begin
  v_role := _career_text(p_role, 80, 'Role');
  if v_role = '' then raise exception 'Say which role you''re preparing for.' using errcode = 'P0001'; end if;
  if coalesce(p_level, '') not in ('beginner', 'intermediate', 'advanced') then raise exception 'Pick a level.' using errcode = 'P0001'; end if;
  select count(*) into n from mock_requests where user_id = uid and status in ('open', 'matched');
  if n >= 2 then raise exception 'You already have 2 mock interviews open. Finish or cancel one first.' using errcode = 'P0001'; end if;
  select count(*) into n from mock_requests where user_id = uid and created_at > now() - interval '7 days';
  if n >= 5 then raise exception 'You can post 5 mock interview requests a week.' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_target, '')), '') is not null then
    select id into tgt from profiles where username = lower(btrim(ltrim(p_target, '@')));
    if tgt is null or tgt = uid then raise exception 'Pick another member to interview you.' using errcode = 'P0001'; end if;
    if exists (select 1 from blocks where (blocker_id = tgt and blocked_id = uid) or (blocker_id = uid and blocked_id = tgt)) then
      raise exception 'You can''t ask this member.' using errcode = 'P0001';
    end if;
  end if;
  insert into mock_requests (user_id, role, topic, level, preferred_times, note, target_id)
    values (uid, v_role, _career_text(p_topic, 60, 'Topic'), p_level, _career_text(p_times, 200, 'Preferred times'),
            _career_text(p_note, 500, 'Note'), tgt)
    returning id into rid;
  if tgt is not null then
    select name into me_name from profiles where id = uid;
    perform notify_user(tgt, '', me_name || ' asked you for a mock interview (' || v_role || ').', '/career/interviews');
  end if;
  return rid;
end $$;

/** An interviewer accepts: both get a private chat (with calls) for the session. 5 accepts a day. */
create or replace function public.accept_mock_request(p_id text, p_when timestamptz default null) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r mock_requests; n int; cid text; me_name text;
begin
  select * into r from mock_requests where id = p_id for update;
  if r.id is null or r.status <> 'open' then raise exception 'This request was already taken.' using errcode = 'P0001'; end if;
  if r.user_id = uid then raise exception 'You can''t interview yourself.' using errcode = 'P0001'; end if;
  if r.target_id is not null and r.target_id <> uid then raise exception 'This request was sent to someone else.' using errcode = 'P0001'; end if;
  if exists (select 1 from blocks where (blocker_id = r.user_id and blocked_id = uid) or (blocker_id = uid and blocked_id = r.user_id)) then
    raise exception 'You can''t take this request.' using errcode = 'P0001';
  end if;
  if p_when is not null and (p_when < now() - interval '1 hour' or p_when > now() + interval '60 days') then
    raise exception 'Pick a time in the next 60 days.' using errcode = 'P0001';
  end if;
  select count(*) into n from mock_requests where interviewer_id = uid and matched_at > now() - interval '1 day';
  if n >= 5 then raise exception 'You''ve taken 5 mock interviews today. Thank you! Come back tomorrow.' using errcode = 'P0001'; end if;
  insert into conversations (kind, title, emoji, description, created_by)
    values ('dm', 'Mock interview · ' || r.role, '', 'Private mock interview room', uid) returning id into cid;
  insert into conversation_members (conversation_id, user_id, accepted) values (cid, r.user_id, true), (cid, uid, true);
  select name into me_name from profiles where id = uid;
  insert into messages (conversation_id, sender_id, type, body) values (cid, 'system', 'system',
    me_name || ' will run your mock interview for ' || r.role
    || case when p_when is not null then ' on ' || to_char(p_when at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST' else '. Agree on a time here' end
    || '. Start the call from Career → Mock interviews.');
  update mock_requests set status = 'matched', interviewer_id = uid, conversation_id = cid, scheduled_at = p_when, matched_at = now() where id = p_id;
  perform notify_user(r.user_id, '', me_name || ' accepted your mock interview request.', '/career/interviews');
  return cid;
end $$;

create or replace function public.schedule_mock(p_id text, p_when timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r mock_requests;
begin
  select * into r from mock_requests where id = p_id for update;
  if r.id is null or r.status <> 'matched' or uid not in (r.user_id, r.interviewer_id) then
    raise exception 'You can''t change this session.' using errcode = 'P0001';
  end if;
  if p_when is null or p_when < now() - interval '1 hour' or p_when > now() + interval '60 days' then
    raise exception 'Pick a time in the next 60 days.' using errcode = 'P0001';
  end if;
  update mock_requests set scheduled_at = p_when where id = p_id;
  perform notify_user(case when uid = r.user_id then r.interviewer_id else r.user_id end, '',
    'Mock interview set for ' || to_char(p_when at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST.', '/career/interviews');
end $$;

create or replace function public.cancel_mock_request(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r mock_requests;
begin
  select * into r from mock_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.' using errcode = 'P0001'; end if;
  if r.user_id = uid and r.status in ('open', 'matched') then
    update mock_requests set status = 'cancelled' where id = p_id;
    if r.interviewer_id is not null then
      perform notify_user(r.interviewer_id, '', 'A mock interview you accepted was cancelled.', '/career/interviews');
    end if;
  elsif r.interviewer_id = uid and r.status = 'matched' then
    -- The interviewer steps back; the request goes back on the board.
    update mock_requests set status = 'open', interviewer_id = null, target_id = null, matched_at = null, scheduled_at = null where id = p_id;
    perform notify_user(r.user_id, '', 'Your interviewer had to step back. Your request is open again.', '/career/interviews');
  elsif r.target_id = uid and r.status = 'open' then
    update mock_requests set target_id = null where id = p_id;  -- declined a direct ask: open it to everyone
  else
    raise exception 'You can''t cancel this.' using errcode = 'P0001';
  end if;
end $$;

/** Both sides rate each other after the session. A 4+ overall from the candidate gives the interviewer +30 Rep:
 *  at most 2 rewarded sessions a day per interviewer, once per pair per 7 days. */
create or replace function public.leave_mock_feedback(p_id text, p_comm int, p_ps int, p_tech int, p_overall int, p_notes text) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); r mock_requests; other text; today_n int; pair_n int; reward boolean := false;
begin
  select * into r from mock_requests where id = p_id for update;
  if r.id is null or r.status not in ('matched', 'done') or uid not in (r.user_id, coalesce(r.interviewer_id, '')) then
    raise exception 'You can''t rate this session.' using errcode = 'P0001';
  end if;
  if coalesce(r.scheduled_at, r.matched_at) > now() then
    raise exception 'You can leave feedback once the session has started.' using errcode = 'P0001';
  end if;
  if exists (select 1 from mock_feedback where request_id = p_id and from_id = uid) then
    raise exception 'You already left feedback.' using errcode = 'P0001';
  end if;
  other := case when uid = r.user_id then r.interviewer_id else r.user_id end;
  insert into mock_feedback (request_id, from_id, to_id, communication, problem_solving, technical, overall, notes)
    values (p_id, uid, other, p_comm, p_ps, p_tech, p_overall, _career_text(p_notes, 2000, 'Notes'));
  if uid = r.user_id and p_overall >= 4 then
    select count(*) into today_n from rep_events where user_id = r.interviewer_id and action = 'Mock interview rated 4+'
      and created_at > now() - interval '1 day';
    select count(*) into pair_n from rep_events e join mock_requests m on m.id = e.ref_id
      where e.user_id = r.interviewer_id and e.action = 'Mock interview rated 4+' and m.user_id = uid
      and e.created_at > now() - interval '7 days';
    if today_n < 2 and pair_n = 0 then
      perform add_rep(r.interviewer_id, 'Mock interview rated 4+', 30, p_id);
      reward := true;
    end if;
  end if;
  if (select count(*) from mock_feedback where request_id = p_id) >= 2 then
    update mock_requests set status = 'done' where id = p_id;
  end if;
  perform notify_user(other, '', 'You got feedback on your mock interview.', '/career/interviews');
  return reward;
end $$;

-- ================================================================ Interview Experience Vault
create table if not exists public.vault_entries (
  id           text primary key default gen_random_uuid()::text,
  author_id    text not null references public.profiles(id) on delete cascade,
  company      text not null,
  role         text not null,
  location     text not null default '',
  rounds       jsonb not null default '[]',  -- [{name, questions: [text], notes}]
  difficulty   int not null default 3 check (difficulty between 1 and 5),
  outcome      text not null default 'pending' check (outcome in ('offer', 'rejected', 'pending', 'withdrew', 'ghosted')),
  tips         text not null default '',
  is_anonymous boolean not null default false,
  helpful      int not null default 0,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists vault_entries_company_idx on public.vault_entries(lower(company));
alter table public.vault_entries enable row level security;
-- The base table is author + admin only (admins can trace anonymous entries). Everyone else reads through
-- vault_search(), which blanks the author of anonymous entries.
drop policy if exists vault_entries_read on public.vault_entries;
create policy vault_entries_read on public.vault_entries for select to authenticated using (author_id = auth.uid()::text or public.is_admin());

create table if not exists public.vault_votes (
  entry_id   text not null references public.vault_entries(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);
alter table public.vault_votes enable row level security;
drop policy if exists vault_votes_own on public.vault_votes;
create policy vault_votes_own on public.vault_votes for select to authenticated using (user_id = auth.uid()::text);

/** Post an interview experience. 3 a day, 10 a week. */
create or replace function public.post_vault_entry(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); n int; eid text; v_company text; v_role text; v_rounds jsonb; v_diff int;
begin
  select count(*) into n from vault_entries where author_id = uid and created_at > now() - interval '1 day';
  if n >= 3 then raise exception 'You can share 3 experiences a day.' using errcode = 'P0001'; end if;
  select count(*) into n from vault_entries where author_id = uid and created_at > now() - interval '7 days';
  if n >= 10 then raise exception 'You can share 10 experiences a week.' using errcode = 'P0001'; end if;
  v_company := _career_text(p ->> 'company', 80, 'Company');
  v_role := _career_text(p ->> 'role', 100, 'Role');
  if v_company = '' or v_role = '' then raise exception 'Add the company and the role.' using errcode = 'P0001'; end if;
  perform _career_arr(p -> 'rounds', 8, 'Rounds');
  perform _career_check_json(p -> 'rounds');
  select coalesce(jsonb_agg(jsonb_build_object(
      'name', left(btrim(coalesce(r ->> 'name', '')), 80),
      'questions', coalesce((select jsonb_agg(left(btrim(q), 600)) from jsonb_array_elements_text(
          case when jsonb_typeof(r -> 'questions') = 'array' then r -> 'questions' else '[]'::jsonb end) q where btrim(q) <> ''), '[]'::jsonb),
      'notes', left(btrim(coalesce(r ->> 'notes', '')), 1000))), '[]'::jsonb)
    into v_rounds from jsonb_array_elements(coalesce(p -> 'rounds', '[]'::jsonb)) r where jsonb_typeof(r) = 'object';
  if jsonb_array_length(v_rounds) = 0 then raise exception 'Add at least one round.' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(v_rounds) r where jsonb_array_length(r -> 'questions') > 15) then
    raise exception 'Up to 15 questions per round.' using errcode = 'P0001';
  end if;
  v_diff := coalesce(nullif(p ->> 'difficulty', '')::int, 3);
  if v_diff not between 1 and 5 then raise exception 'Difficulty is 1 to 5.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'outcome', 'pending') not in ('offer', 'rejected', 'pending', 'withdrew', 'ghosted') then
    raise exception 'Unknown outcome.' using errcode = 'P0001';
  end if;
  insert into vault_entries (author_id, company, role, location, rounds, difficulty, outcome, tips, is_anonymous)
    values (uid, v_company, v_role, _career_text(p ->> 'location', 80, 'Location'), v_rounds, v_diff,
            coalesce(p ->> 'outcome', 'pending'), _career_text(p ->> 'tips', 2000, 'Tips'), coalesce((p ->> 'is_anonymous')::boolean, false))
    returning id into eid;
  return eid;
end $$;

/** Browse/search the Vault. Anonymous entries never expose their author (except to the author). */
create or replace function public.vault_search(p_q text default '', p_company text default null, p_sort text default 'helpful',
  p_limit int default 30, p_offset int default 0)
returns table (id text, company text, role text, location text, rounds jsonb, difficulty int, outcome text, tips text,
  is_anonymous boolean, author_id text, author_name text, author_username text, helpful int, voted boolean, mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; q text := '%' || lower(btrim(coalesce(p_q, ''))) || '%';
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  return query
  select e.id, e.company, e.role, e.location, e.rounds, e.difficulty, e.outcome, e.tips, e.is_anonymous,
    case when e.is_anonymous and e.author_id <> uid then null else e.author_id end,
    case when e.is_anonymous and e.author_id <> uid then null else p.name end,
    case when e.is_anonymous and e.author_id <> uid then null else p.username end,
    e.helpful, exists (select 1 from vault_votes v where v.entry_id = e.id and v.user_id = uid), e.author_id = uid, e.created_at
  from vault_entries e join profiles p on p.id = e.author_id
  where (not e.hidden or e.author_id = uid)
    and (p_company is null or lower(e.company) = lower(p_company))
    and (q = '%%' or lower(e.company) like q or lower(e.role) like q or lower(e.tips) like q or lower(e.rounds::text) like q)
    and not (not e.is_anonymous and exists (select 1 from blocks b where b.blocker_id = uid and b.blocked_id = e.author_id))
  order by case when p_sort = 'new' then 0 else e.helpful end desc, e.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function public.vault_companies() returns table (company text, entries int)
language sql stable security definer set search_path = public as $$
  select min(company), count(*)::int from vault_entries where not hidden group by lower(company) order by count(*) desc, min(company) limit 40
$$;

create or replace function public.toggle_vault_helpful(p_id text) returns int
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); e vault_entries; n int;
begin
  select * into e from vault_entries where id = p_id and not hidden for update;
  if e.id is null then raise exception 'Entry not found.' using errcode = 'P0001'; end if;
  if e.author_id = uid then raise exception 'You can''t upvote your own experience.' using errcode = 'P0001'; end if;
  if exists (select 1 from vault_votes where entry_id = p_id and user_id = uid) then
    delete from vault_votes where entry_id = p_id and user_id = uid;
  else
    insert into vault_votes (entry_id, user_id) values (p_id, uid);
  end if;
  select count(*) into n from vault_votes where entry_id = p_id;
  update vault_entries set helpful = n where id = p_id;
  return n;
end $$;

/** Report an entry. Three open reports hide it until an admin looks. */
create or replace function public.report_vault_entry(p_id text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); n int; reason text;
begin
  if not exists (select 1 from vault_entries where id = p_id) then raise exception 'Entry not found.' using errcode = 'P0001'; end if;
  if exists (select 1 from reports where reporter_id = uid and target_type = 'vault_entry' and target_id = p_id) then
    raise exception 'You already reported this.' using errcode = 'P0001';
  end if;
  reason := left(coalesce(nullif(btrim(p_reason), ''), 'Other'), 200);
  insert into reports (reporter_id, target_type, target_id, reason) values (uid, 'vault_entry', p_id, reason);
  select count(*) into n from reports where target_type = 'vault_entry' and target_id = p_id and status = 'open';
  if n >= 3 then update vault_entries set hidden = true where id = p_id; end if;
end $$;

create or replace function public.delete_vault_entry(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  delete from vault_entries where id = p_id and (author_id = uid or is_admin());
end $$;

-- ================================================================ referrals board
drop policy if exists referral_offers_read on public.referral_offers;
create policy referral_offers_read on public.referral_offers for select to authenticated using (active or user_id = auth.uid()::text);
drop policy if exists referral_requests_read on public.referral_requests;
create policy referral_requests_read on public.referral_requests for select to authenticated using (
  seeker_id = auth.uid()::text or public.is_admin()
  or exists (select 1 from referral_offers o where o.id = offer_id and o.user_id = auth.uid()::text));

create or replace function public._referrals_used(p_offer text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from referral_requests where offer_id = p_offer and status = 'accepted'
    and (decided_at at time zone 'Asia/Kolkata') >= date_trunc('month', now() at time zone 'Asia/Kolkata')
$$;

/** Create (no id) or edit an offer. One active offer per company, 3 active offers, 5 new a day. */
create or replace function public.save_referral_offer(p_id text, p_company text, p_roles text, p_rules text, p_limit int) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); n int; oid text := nullif(p_id, ''); v_company text;
begin
  v_company := _career_text(p_company, 80, 'Company');
  if v_company = '' then raise exception 'Add the company.' using errcode = 'P0001'; end if;
  if coalesce(p_limit, 0) not between 1 and 20 then raise exception 'Monthly limit is 1 to 20.' using errcode = 'P0001'; end if;
  if oid is null then
    select count(*) into n from referral_offers where user_id = uid and active;
    if n >= 3 then raise exception 'You can have 3 active referral offers.' using errcode = 'P0001'; end if;
    select count(*) into n from referral_offers where user_id = uid and created_at > now() - interval '1 day';
    if n >= 5 then raise exception 'Too many offers today. Try tomorrow.' using errcode = 'P0001'; end if;
    if exists (select 1 from referral_offers where user_id = uid and active and lower(company) = lower(v_company)) then
      raise exception 'You already have an active offer for %.', v_company using errcode = 'P0001';
    end if;
    insert into referral_offers (user_id, company, roles, rules, monthly_limit)
      values (uid, v_company, _career_text(p_roles, 300, 'Roles'), _career_text(p_rules, 1000, 'Rules'), p_limit)
      returning id into oid;
  else
    update referral_offers set company = v_company, roles = _career_text(p_roles, 300, 'Roles'),
      rules = _career_text(p_rules, 1000, 'Rules'), monthly_limit = p_limit, updated_at = now()
      where id = oid and user_id = uid;
    if not found then raise exception 'Offer not found.' using errcode = 'P0001'; end if;
  end if;
  return oid;
end $$;

create or replace function public.close_referral_offer(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  update referral_offers set active = false, updated_at = now() where id = p_id and user_id = uid;
  update referral_requests set status = 'declined', response = 'This offer was closed.', decided_at = now()
    where offer_id = p_id and status = 'pending'
      and exists (select 1 from referral_offers o where o.id = p_id and o.user_id = uid);
end $$;

/** Ask for a referral. One request per offer per person (ever), 5 requests a day. */
create or replace function public.request_referral(p_offer text, p_resume_link text, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); o referral_offers; n int; rid text; v_link text; me_name text;
begin
  select * into o from referral_offers where id = p_offer;
  if o.id is null or not o.active then raise exception 'This offer is closed.' using errcode = 'P0001'; end if;
  if o.user_id = uid then raise exception 'That''s your own offer.' using errcode = 'P0001'; end if;
  if exists (select 1 from blocks where (blocker_id = o.user_id and blocked_id = uid) or (blocker_id = uid and blocked_id = o.user_id)) then
    raise exception 'You can''t request this referral.' using errcode = 'P0001';
  end if;
  if exists (select 1 from referral_requests where offer_id = p_offer and seeker_id = uid) then
    raise exception 'You already asked for this referral.' using errcode = 'P0001';
  end if;
  select count(*) into n from referral_requests where seeker_id = uid and created_at > now() - interval '1 day';
  if n >= 5 then raise exception 'You can ask for 5 referrals a day. Pick the ones that fit best.' using errcode = 'P0001'; end if;
  v_link := _career_url(p_resume_link);
  if v_link = '' then raise exception 'Add a link to your resume.' using errcode = 'P0001'; end if;
  insert into referral_requests (offer_id, seeker_id, resume_link, note)
    values (p_offer, uid, v_link, _career_text(p_note, 600, 'Note')) returning id into rid;
  select name into me_name from profiles where id = uid;
  perform notify_user(o.user_id, '', me_name || ' asked for a referral at ' || o.company || '.', '/career/referrals');
  return rid;
end $$;

create or replace function public.respond_referral(p_id text, p_accept boolean, p_response text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid(); q referral_requests; o referral_offers;
begin
  select * into q from referral_requests where id = p_id for update;
  select * into o from referral_offers where id = q.offer_id;
  if q.id is null or o.user_id <> uid then raise exception 'Request not found.' using errcode = 'P0001'; end if;
  if q.status <> 'pending' then raise exception 'You already answered this request.' using errcode = 'P0001'; end if;
  if coalesce(p_accept, false) and _referrals_used(o.id) >= o.monthly_limit then
    raise exception 'You''ve used all % referrals for this month.', o.monthly_limit using errcode = 'P0001';
  end if;
  update referral_requests set status = case when p_accept then 'accepted' else 'declined' end,
    response = _career_text(p_response, 500, 'Reply'), decided_at = now() where id = p_id;
  perform notify_user(q.seeker_id, '',
    case when p_accept then 'Your referral request at ' || o.company || ' was accepted.'
         else 'Your referral request at ' || o.company || ' was not taken up this time.' end, '/career/referrals');
end $$;

create or replace function public.withdraw_referral(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := _career_uid();
begin
  update referral_requests set status = 'withdrawn', decided_at = now() where id = p_id and seeker_id = uid and status = 'pending';
end $$;

/** The board: active offers with owner, how many referrals are left this month and my request status. */
create or replace function public.referral_board(p_q text default '')
returns table (id text, user_id text, name text, username text, company text, roles text, rules text, monthly_limit int,
  active boolean, used_this_month int, pending int, my_status text, my_request_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; q text := '%' || lower(btrim(coalesce(p_q, ''))) || '%';
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  return query
  select o.id, o.user_id, p.name, p.username, o.company, o.roles, o.rules, o.monthly_limit, o.active,
    _referrals_used(o.id),
    case when o.user_id = uid then (select count(*)::int from referral_requests r where r.offer_id = o.id and r.status = 'pending') end,
    (select r.status from referral_requests r where r.offer_id = o.id and r.seeker_id = uid),
    (select r.id from referral_requests r where r.offer_id = o.id and r.seeker_id = uid),
    o.created_at
  from referral_offers o join profiles p on p.id = o.user_id
  where (o.active or o.user_id = uid)
    and (q = '%%' or lower(o.company) like q or lower(o.roles) like q)
    and not exists (select 1 from blocks b where (b.blocker_id = uid and b.blocked_id = o.user_id) or (b.blocker_id = o.user_id and b.blocked_id = uid))
  order by (o.user_id = uid) desc, o.created_at desc
  limit 100;
end $$;

-- ================================================================ grants
do $$
declare f text;
begin
  -- Internal helpers: nobody calls them directly.
  foreach f in array array[
    'public._career_uid()', 'public._career_text(text, int, text)', 'public._career_check_json(jsonb)',
    'public._career_url(text)', 'public._career_arr(jsonb, int, text)', 'public._referrals_used(text)',
    'public.career_reminders_job()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  -- Public RPCs: signed-in members only.
  foreach f in array array[
    'public.set_ready_to_hire(boolean)', 'public.can_read_resume(text)', 'public.can_see_review(text)',
    'public.save_resume(jsonb)', 'public.set_resume_public(boolean)', 'public.request_resume_review(text, text)',
    'public.claim_resume_review(text)', 'public.comment_resume_review(text, text, text)', 'public.submit_resume_review(text)',
    'public.close_resume_review(text, boolean)', 'public.cancel_resume_review(text)',
    'public.save_application(jsonb)', 'public.move_application(text, text)', 'public.delete_application(text)',
    'public.set_mock_volunteer(boolean, text[], text[], text)', 'public.create_mock_request(text, text, text, text, text, text)',
    'public.accept_mock_request(text, timestamptz)', 'public.schedule_mock(text, timestamptz)', 'public.cancel_mock_request(text)',
    'public.leave_mock_feedback(text, int, int, int, int, text)',
    'public.post_vault_entry(jsonb)', 'public.vault_search(text, text, text, int, int)', 'public.vault_companies()',
    'public.toggle_vault_helpful(text)', 'public.report_vault_entry(text, text)', 'public.delete_vault_entry(text)',
    'public.save_referral_offer(text, text, text, text, int)', 'public.close_referral_offer(text)',
    'public.request_referral(text, text, text)', 'public.respond_referral(text, boolean, text)',
    'public.withdraw_referral(text)', 'public.referral_board(text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Tables: clients only read (RLS); all writes go through the RPCs above.
revoke insert, update, delete on public.resumes, public.resume_reviews, public.resume_review_comments, public.job_applications,
  public.mock_volunteers, public.mock_requests, public.mock_feedback, public.vault_entries, public.vault_votes,
  public.referral_offers, public.referral_requests from anon, authenticated;
revoke all on public.resumes, public.resume_reviews, public.resume_review_comments, public.job_applications,
  public.mock_volunteers, public.mock_requests, public.mock_feedback, public.vault_entries, public.vault_votes,
  public.referral_offers, public.referral_requests from anon;
