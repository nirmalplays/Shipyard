-- Opportunities: jobs, internships, gigs, hackathons, hiring hackathons and bounties.
-- Owner decision: ANYONE can post, so every post runs through server-side scam rules. Our users are broke,
-- job-hunting students; pay-to-apply, "registration fee", Telegram-only recruiters, crypto and fake big-company
-- offers are the main harm. Risky posts are held for review (visible only to the poster and admins), 3 distinct
-- reports auto-hide a post, admins approve / remove / verify orgs.
-- Idempotent: scripts/migrate.mjs re-runs every migration.

-- ================================================================ tables
create table if not exists public.opportunities (
  id            text primary key default gen_random_uuid()::text,
  type          text not null check (type in ('job', 'internship', 'gig', 'hackathon', 'hiring_hackathon', 'bounty')),
  title         text not null,
  org_name      text not null,
  org_website   text,
  description   text not null,
  skills        text[] not null default '{}',
  city          text not null default '',
  work_mode     text not null default 'remote' check (work_mode in ('remote', 'hybrid', 'onsite')),
  comp_min      int check (comp_min is null or comp_min >= 0),
  comp_max      int check (comp_max is null or comp_max >= 0),
  currency      text not null default 'INR' check (currency in ('INR', 'USD', 'EUR')),
  comp_unit     text check (comp_unit is null or comp_unit in ('hour', 'month', 'year', 'project', 'prize')),
  is_paid       boolean generated always as (coalesce(comp_max, comp_min, 0) > 0) stored,
  experience    text not null default 'any' check (experience in ('any', 'fresher', 'junior', 'mid', 'senior')),
  apply_url     text,
  apply_email   text,
  deadline      timestamptz,
  starts_at     timestamptz,
  ends_at       timestamptz,
  team_min      int check (team_min is null or team_min between 1 and 10),
  team_max      int check (team_max is null or team_max between 1 and 10),
  poster_id     text not null references public.profiles(id) on delete cascade,
  status        text not null default 'open' check (status in ('open', 'review', 'closed', 'hidden', 'removed')),
  risk_flags    text[] not null default '{}',
  report_count  int not null default 0,
  verified_org  boolean not null default false,
  approved_at   timestamptz,
  reviewed_by   text,
  notified_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days'
);
create index if not exists opportunities_status_idx on public.opportunities(status, created_at desc);
create index if not exists opportunities_poster_idx on public.opportunities(poster_id, created_at desc);
create index if not exists opportunities_skills_idx on public.opportunities using gin (skills);

create table if not exists public.opportunity_saves (
  user_id        text not null references public.profiles(id) on delete cascade,
  opportunity_id text not null references public.opportunities(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

-- "I applied" tracker rows. Private to the user. Developer 6's career tracker reads them via my_opportunity_applies().
create table if not exists public.opportunity_applies (
  user_id        text not null references public.profiles(id) on delete cascade,
  opportunity_id text not null references public.opportunities(id) on delete cascade,
  status         text not null default 'applied' check (status in ('applied', 'interview', 'offer', 'rejected', 'ghosted', 'withdrawn')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);
create index if not exists opportunity_applies_opp_idx on public.opportunity_applies(opportunity_id);

create table if not exists public.opportunity_comments (
  id             text primary key default gen_random_uuid()::text,
  opportunity_id text not null references public.opportunities(id) on delete cascade,
  author_id      text not null references public.profiles(id) on delete cascade,
  body           text not null,
  created_at     timestamptz not null default now()
);
create index if not exists opportunity_comments_opp_idx on public.opportunity_comments(opportunity_id, created_at);

-- Hackathon "looking for team" posts.
create table if not exists public.opportunity_teams (
  id             text primary key default gen_random_uuid()::text,
  opportunity_id text not null references public.opportunities(id) on delete cascade,
  leader_id      text not null references public.profiles(id) on delete cascade,
  name           text not null,
  note           text not null default '',
  skills_needed  text[] not null default '{}',
  max_size       int not null default 4 check (max_size between 2 and 10),
  status         text not null default 'open' check (status in ('open', 'full')),
  created_at     timestamptz not null default now()
);
create index if not exists opportunity_teams_opp_idx on public.opportunity_teams(opportunity_id);
create table if not exists public.opportunity_team_members (
  team_id    text not null references public.opportunity_teams(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  status     text not null default 'requested' check (status in ('member', 'requested', 'declined')),
  message    text not null default '',
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- Who was told about which opportunity (dedupe + per-user daily cap).
create table if not exists public.opportunity_notifications (
  user_id        text not null references public.profiles(id) on delete cascade,
  opportunity_id text not null references public.opportunities(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);
create index if not exists opportunity_notifications_user_idx on public.opportunity_notifications(user_id, created_at desc);

-- Well-known companies scammers impersonate, with their real domains. Admins extend it.
create table if not exists public.opportunity_brands (
  brand   text primary key,
  domains text[] not null
);
insert into public.opportunity_brands (brand, domains) values
  ('google', '{google.com}'), ('microsoft', '{microsoft.com}'), ('amazon', '{amazon.com,amazon.in,amazon.jobs}'),
  ('meta', '{meta.com,metacareers.com}'), ('facebook', '{facebook.com,meta.com,metacareers.com}'), ('apple', '{apple.com}'),
  ('netflix', '{netflix.com}'), ('tcs', '{tcs.com}'), ('tata consultancy', '{tcs.com}'), ('infosys', '{infosys.com}'),
  ('wipro', '{wipro.com}'), ('accenture', '{accenture.com}'), ('deloitte', '{deloitte.com}'), ('ibm', '{ibm.com}'),
  ('oracle', '{oracle.com}'), ('flipkart', '{flipkart.com}'), ('zomato', '{zomato.com}'), ('swiggy', '{swiggy.com,swiggy.in}'),
  ('paytm', '{paytm.com}'), ('adobe', '{adobe.com}'), ('salesforce', '{salesforce.com}'), ('cognizant', '{cognizant.com}'),
  ('hcl', '{hcltech.com,hcl.com}'), ('capgemini', '{capgemini.com}'), ('tech mahindra', '{techmahindra.com}'),
  ('uber', '{uber.com}'), ('phonepe', '{phonepe.com}'), ('razorpay', '{razorpay.com}'), ('zoho', '{zoho.com}'),
  ('freshworks', '{freshworks.com}'), ('reliance', '{ril.com,jio.com,reliance.com}'), ('jio', '{jio.com,ril.com}'),
  ('airtel', '{airtel.com,airtel.in}'), ('nvidia', '{nvidia.com}'), ('intel', '{intel.com}'), ('samsung', '{samsung.com}'),
  ('linkedin', '{linkedin.com}'), ('openai', '{openai.com}'), ('anthropic', '{anthropic.com}')
on conflict (brand) do nothing;

-- ================================================================ helpers
create or replace function public.can_see_opportunity(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from opportunities o
    where o.id = p_id and (o.status in ('open', 'closed') or o.poster_id = auth.uid()::text or is_admin())
  )
$$;

/** Share of the post's skills that the user has (0-100), case-insensitive. Null when the post lists no skills. */
create or replace function public.opportunity_match(p_skills text[], p_stack text[]) returns int
language sql immutable set search_path = public as $$
  select case when coalesce(cardinality(p_skills), 0) = 0 then null
    else round(100.0 * (select count(*) from unnest(p_skills) s where lower(s) in (select lower(x) from unnest(coalesce(p_stack, '{}')) x))
               / cardinality(p_skills))::int end
$$;

create or replace function public.url_host(u text) returns text
language sql immutable set search_path = public as $$
  select nullif(lower(substring(coalesce(u, '') from '^[a-zA-Z]+://(?:[^@/]*@)?([^/:?#]+)')), '')
$$;

/**
 * Scam rules. Returns risk flags (empty = clean). Any flag holds the post for admin review.
 *  asks_payment, crypto, messenger_contact, short_link, unrealistic_pay, too_good, personal_email_brand, brand_domain_mismatch
 */
create or replace function public.opportunity_risk(
  p_type text, p_title text, p_org text, p_website text, p_description text, p_apply_url text, p_apply_email text,
  p_comp_max int, p_currency text, p_unit text, p_experience text
) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  txt text := lower(coalesce(p_title, '') || ' ' || coalesce(p_description, '') || ' ' || coalesce(p_apply_url, '') || ' ' || coalesce(p_apply_email, ''));
  flags text[] := '{}';
  monthly numeric;
  fx numeric := case p_currency when 'USD' then 85 when 'EUR' then 92 else 1 end;
  email_domain text := lower(split_part(coalesce(p_apply_email, ''), '@', 2));
  url_h text := url_host(p_apply_url);
  site_h text := url_host(p_website);
  b record;
  brand_hit boolean := false;
  domain_ok boolean;
  ats text[] := array['greenhouse.io', 'lever.co', 'myworkdayjobs.com', 'smartrecruiters.com', 'ashbyhq.com', 'linkedin.com',
                      'naukri.com', 'instahyre.com', 'wellfound.com', 'unstop.com', 'devfolio.co', 'hackerearth.com', 'internshala.com',
                      'workable.com', 'icims.com', 'taleo.net', 'successfactors.com', 'darwinbox.in', 'keka.com'];
begin
  -- 1. Asking applicants for money (the classic Indian job scam). "No registration fee" is fine.
  if txt ~* '(?<!no )(?<!zero )(?<!without )(?<!without any )\m(registration|training|joining|security|processing|application|onboarding|enrol+ment|kit|laptop|verification|documentation|interview|caution|refundable|admission)[ -]*(fee|fees|charge|charges|deposit|amount)\M'
     or txt ~* '\m(you|candidates?|applicants?|students?|interns?|selected)\M[^.]{0,30}\m(need|needs|have|has|must|should|required|are required|will need)\M\s+to\s+(pay|deposit|transfer)\M'
     or txt ~* '\m(pay|deposit|transfer)\M\s+(a\s+|the\s+|an\s+)?(one[- ]time\s+|small\s+|nominal\s+)?(fee|fees|deposit|registration|amount of)'
     or txt ~* '\mrefundable\M|pay to apply|pay-to-apply|security deposit|\mupi\M|\mupi id\M'
     or txt ~* '(?<!no )\mfees?\M[^.]{0,20}(rs\.?|inr|₹)\s*[0-9]'
     or txt ~* '(rs\.?|inr|₹)\s*[0-9][0-9,]*\s*(/-)?\s*(as\s+)?(registration|security|joining|training)?\s*fees?\M' then
    flags := array_append(flags, 'asks_payment');
  end if;
  -- 2. Crypto / wallets. Web3 hackathons may say "ethereum"; only wallet-draining phrases count for them.
  if p_type in ('job', 'internship', 'gig') and txt ~* '\m(crypto|cryptocurrency|bitcoin|btc|usdt|binance|wallet address|trading account|forex|airdrop|seed phrase|private key)\M' then
    flags := array_append(flags, 'crypto');
  elsif txt ~* '(seed phrase|private key|wallet address|send (usdt|btc|eth|bitcoin)|connect (your )?wallet to (claim|receive))' then
    flags := array_append(flags, 'crypto');
  end if;
  -- 3. Contact only over Telegram / WhatsApp / a phone number.
  if txt ~* '\m(telegram|whatsapp|whats app|signal app)\M' or txt ~ '(\+91[ -]?)?\m[6-9][0-9]{9}\M' then
    flags := array_append(flags, 'messenger_contact');
  end if;
  -- 4. Shortened links hide where you're really going (check_content already refuses bit.ly / tinyurl / t.me / wa.me).
  if (txt || ' ' || coalesce(lower(p_website), '')) ~* '(\m(t\.co|goo\.gl|forms\.gle|cutt\.ly|rb\.gy|is\.gd|shorturl\.at|tiny\.cc|ow\.ly|rebrand\.ly|s\.id|bitly\.com|shorte\.st|adf\.ly|linktr\.ee)/)' then
    flags := array_append(flags, 'short_link');
  end if;
  -- 5. Pay that's too good to be true (monthly INR equivalent).
  if p_comp_max is not null and p_unit in ('hour', 'month', 'year') then
    monthly := p_comp_max * fx * case p_unit when 'hour' then 160 when 'year' then 1.0 / 12 else 1 end;
    if (p_type = 'internship' and monthly > 150000)
       or (p_type in ('job', 'gig') and p_experience in ('any', 'fresher', 'junior') and monthly > 400000)
       or monthly > 1500000 then
      flags := array_append(flags, 'unrealistic_pay');
    end if;
  end if;
  if p_comp_max is not null and p_unit in ('project', 'prize') and p_comp_max * fx > 5000000 then
    flags := array_append(flags, 'unrealistic_pay');
  end if;
  -- 6. Guaranteed jobs, no interview, daily earnings, "task" work.
  if txt ~* '(no interview|without interview|direct (joining|selection)|100% (job|placement)|guaranteed (job|placement|income|selection|earning)|earn (up ?to )?(rs\.?|₹|inr)?\s*[0-9][0-9,]*k?\s*(per|/|a|every)\s*(day|daily)|daily (payout|payment|income|earning)|(part[ -]time|work from home)[^.]{0,40}(earn|income)|(like|subscribe|rating|review|prepaid)[^.]{0,15}tasks?\M|copy[ -]paste (job|work))' then
    flags := array_append(flags, 'too_good');
  end if;
  -- 7. Big company name with a personal email or a domain that isn't theirs.
  for b in select brand, domains from opportunity_brands loop
    if lower(coalesce(p_org, '')) ~ ('(^|[^a-z])' || b.brand || '($|[^a-z])') then
      brand_hit := true;
      if email_domain in ('gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'outlook.com', 'hotmail.com', 'live.com',
                          'rediffmail.com', 'protonmail.com', 'proton.me', 'icloud.com', 'ymail.com', 'aol.com', 'zohomail.com', 'mail.com', 'gmx.com') then
        flags := array_append(flags, 'personal_email_brand');
      end if;
      domain_ok := true;
      if email_domain <> '' and not exists (select 1 from unnest(b.domains) d where email_domain = d or email_domain like '%.' || d) then domain_ok := false; end if;
      if url_h is not null and not exists (select 1 from unnest(b.domains || ats) d where url_h = d or url_h like '%.' || d) then domain_ok := false; end if;
      if site_h is not null and not exists (select 1 from unnest(b.domains) d where site_h = d or site_h like '%.' || d) then domain_ok := false; end if;
      if not domain_ok and not 'personal_email_brand' = any(flags) then flags := array_append(flags, 'brand_domain_mismatch'); end if;
      exit;
    end if;
  end loop;
  return flags;
end $$;
revoke all on function public.opportunity_risk(text, text, text, text, text, text, text, int, text, text, text) from public, anon, authenticated;

/** Trusted posters skip the notification delay: admins, verified orgs, or accounts 7+ days old with 50+ Rep. */
create or replace function public.opportunity_trusted_poster(p_user text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin or (p.created_at < now() - interval '7 days' and p.rep >= 50) from profiles p where p.id = p_user), false)
      or exists (select 1 from opportunities o where o.poster_id = p_user and o.verified_org and o.status in ('open', 'closed'))
$$;
revoke all on function public.opportunity_trusted_poster(text) from public, anon, authenticated;

/** In-app notification to members whose stack matches. Max 3 a day per member, 300 members per post, once per post. */
create or replace function public.notify_opportunity_matches(p_opp text) returns int
language plpgsql security definer set search_path = public as $$
declare o opportunities; n int := 0; label text;
begin
  select * into o from opportunities where id = p_opp;
  if o.id is null or o.status <> 'open' or o.notified_at is not null or coalesce(cardinality(o.skills), 0) = 0 then return 0; end if;
  update opportunities set notified_at = now() where id = p_opp;
  label := case o.type when 'job' then 'job' when 'internship' then 'internship' when 'gig' then 'gig' when 'bounty' then 'bounty'
                       when 'hiring_hackathon' then 'hiring hackathon' else 'hackathon' end;
  with targets as (
    select p.id, opportunity_match(o.skills, p.stack) as m
    from profiles p
    where p.id <> o.poster_id and not p.banned and not p.is_seed
      and exists (select 1 from unnest(p.stack) s where lower(s) in (select lower(k) from unnest(o.skills) k))
      and not exists (select 1 from blocks b where b.blocker_id = p.id and b.blocked_id = o.poster_id)
      and (select count(*) from opportunity_notifications x where x.user_id = p.id and x.created_at > now() - interval '1 day') < 3
    order by m desc, p.last_seen_at desc nulls last
    limit 300
  ), ins as (
    insert into opportunity_notifications (user_id, opportunity_id) select id, o.id from targets
    on conflict do nothing returning user_id
  )
  insert into notifications (user_id, icon, text, href)
    select user_id, 'briefcase', 'New ' || label || ' that matches your stack: ' || left(o.title, 70) || ' at ' || left(o.org_name, 40), '/opportunities/' || o.id
    from ins;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.notify_opportunity_matches(text) from public, anon, authenticated;

-- ================================================================ RLS
alter table public.opportunities             enable row level security;
alter table public.opportunity_saves         enable row level security;
alter table public.opportunity_applies       enable row level security;
alter table public.opportunity_comments      enable row level security;
alter table public.opportunity_teams         enable row level security;
alter table public.opportunity_team_members  enable row level security;
alter table public.opportunity_notifications enable row level security;
alter table public.opportunity_brands        enable row level security;

-- Review / hidden / removed posts: only the poster and admins. All writes go through the RPCs below.
drop policy if exists opportunities_read on public.opportunities;
create policy opportunities_read on public.opportunities for select to authenticated
  using (status in ('open', 'closed') or poster_id = auth.uid()::text or public.is_admin());

drop policy if exists opportunity_saves_own on public.opportunity_saves;
create policy opportunity_saves_own on public.opportunity_saves for select to authenticated using (user_id = auth.uid()::text);

drop policy if exists opportunity_applies_own on public.opportunity_applies;
create policy opportunity_applies_own on public.opportunity_applies for select to authenticated using (user_id = auth.uid()::text);

drop policy if exists opportunity_comments_read on public.opportunity_comments;
create policy opportunity_comments_read on public.opportunity_comments for select to authenticated
  using (public.can_see_opportunity(opportunity_id));

drop policy if exists opportunity_teams_read on public.opportunity_teams;
create policy opportunity_teams_read on public.opportunity_teams for select to authenticated
  using (public.can_see_opportunity(opportunity_id));

drop policy if exists opportunity_team_members_read on public.opportunity_team_members;
create policy opportunity_team_members_read on public.opportunity_team_members for select to authenticated
  using (status = 'member' or user_id = auth.uid()::text
         or exists (select 1 from opportunity_teams t where t.id = team_id and t.leader_id = auth.uid()::text));

drop policy if exists opportunity_notifications_own on public.opportunity_notifications;
create policy opportunity_notifications_own on public.opportunity_notifications for select to authenticated using (user_id = auth.uid()::text);

drop policy if exists opportunity_brands_admin on public.opportunity_brands;
create policy opportunity_brands_admin on public.opportunity_brands for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ================================================================ posting
/**
 * Create (p_id null) or edit (p_id = your post) an opportunity. p is a JSON object:
 * type, title, org_name, org_website, description, skills[], city, work_mode, comp_min, comp_max, currency, comp_unit,
 * unpaid (bool), experience, apply_url, apply_email, deadline, starts_at, ends_at, team_min, team_max.
 * Returns {id, status, flags}.
 */
create or replace function public.post_opportunity(p jsonb, p_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  me profiles;
  old opportunities;
  v_type text := p->>'type';
  v_title text := btrim(coalesce(p->>'title', ''));
  v_org text := btrim(coalesce(p->>'org_name', ''));
  v_site text := nullif(btrim(coalesce(p->>'org_website', '')), '');
  v_desc text := btrim(coalesce(p->>'description', ''));
  v_skills text[];
  v_city text := btrim(coalesce(p->>'city', ''));
  v_mode text := coalesce(nullif(p->>'work_mode', ''), 'remote');
  v_min int := nullif(p->>'comp_min', '')::int;
  v_max int := nullif(p->>'comp_max', '')::int;
  v_cur text := coalesce(nullif(p->>'currency', ''), 'INR');
  v_unit text := nullif(p->>'comp_unit', '');
  v_unpaid boolean := coalesce((p->>'unpaid')::boolean, false);
  v_exp text := coalesce(nullif(p->>'experience', ''), 'any');
  v_url text := nullif(btrim(coalesce(p->>'apply_url', '')), '');
  v_email text := nullif(lower(btrim(coalesce(p->>'apply_email', ''))), '');
  v_deadline timestamptz := nullif(p->>'deadline', '')::timestamptz;
  v_starts timestamptz := nullif(p->>'starts_at', '')::timestamptz;
  v_ends timestamptz := nullif(p->>'ends_at', '')::timestamptz;
  v_tmin int := nullif(p->>'team_min', '')::int;
  v_tmax int := nullif(p->>'team_max', '')::int;
  v_hack boolean;
  v_flags text[];
  v_status text;
  v_expires timestamptz;
  v_id text;
  n int;
begin
  if uid is null then raise exception 'Sign in to post.' using errcode = 'P0001'; end if;
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Finish setting up your profile first.' using errcode = 'P0001'; end if;
  if me.banned then raise exception 'This account is banned.' using errcode = 'P0001'; end if;
  if me.suspended_until > now() or me.muted_until > now() then
    raise exception 'Your account can''t post right now.' using errcode = 'P0001';
  end if;

  -- validation
  if v_type is null or v_type not in ('job', 'internship', 'gig', 'hackathon', 'hiring_hackathon', 'bounty') then
    raise exception 'Pick a type: job, internship, gig, hackathon, hiring hackathon or bounty.' using errcode = 'P0001';
  end if;
  v_hack := v_type in ('hackathon', 'hiring_hackathon');
  if length(v_title) < 6 or length(v_title) > 120 then raise exception 'Title: 6 to 120 characters.' using errcode = 'P0001'; end if;
  if length(v_org) < 2 or length(v_org) > 80 then raise exception 'Organisation name: 2 to 80 characters.' using errcode = 'P0001'; end if;
  if length(v_desc) < 40 then raise exception 'Describe the work in at least 40 characters: what, who, how to apply.' using errcode = 'P0001'; end if;
  if length(v_desc) > 5000 then raise exception 'Description is too long (5,000 characters max).' using errcode = 'P0001'; end if;
  if v_site is not null and (v_site !~* '^https?://[^\s/$.?#][^\s]*$' or length(v_site) > 300) then
    raise exception 'Website must be a full link starting with https://' using errcode = 'P0001';
  end if;
  if v_url is not null and (v_url !~* '^https?://[^\s/$.?#][^\s]*$' or length(v_url) > 500) then
    raise exception 'Apply link must be a full link starting with https://' using errcode = 'P0001';
  end if;
  if v_email is not null and (v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(v_email) > 200) then
    raise exception 'That apply email doesn''t look right.' using errcode = 'P0001';
  end if;
  if v_url is null and v_email is null then raise exception 'Add an apply link or an apply email.' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct s), '{}') into v_skills
    from (select left(btrim(x), 30) s from jsonb_array_elements_text(coalesce(p->'skills', '[]'::jsonb)) x where btrim(x) <> '') q;
  if cardinality(v_skills) > 12 then raise exception 'Up to 12 skills.' using errcode = 'P0001'; end if;
  if length(v_city) > 60 then raise exception 'City is too long.' using errcode = 'P0001'; end if;
  if v_mode not in ('remote', 'hybrid', 'onsite') then raise exception 'Work mode: remote, hybrid or onsite.' using errcode = 'P0001'; end if;
  if v_mode <> 'remote' and v_city = '' then raise exception 'Add a city for hybrid or onsite work.' using errcode = 'P0001'; end if;
  if v_exp not in ('any', 'fresher', 'junior', 'mid', 'senior') then raise exception 'Unknown experience level.' using errcode = 'P0001'; end if;
  if v_cur not in ('INR', 'USD', 'EUR') then raise exception 'Currency: INR, USD or EUR.' using errcode = 'P0001'; end if;
  if v_min is not null and v_max is not null and v_min > v_max then raise exception 'Minimum pay is above the maximum.' using errcode = 'P0001'; end if;
  if v_max is null then v_max := v_min; end if;
  if (v_min is not null or v_max is not null) then
    if v_unit is null then raise exception 'Say whether the pay is per hour, month, year, project or prize.' using errcode = 'P0001'; end if;
    if v_unit not in ('hour', 'month', 'year', 'project', 'prize') then raise exception 'Unknown pay unit.' using errcode = 'P0001'; end if;
    if v_max > 100000000 then raise exception 'That amount is too large.' using errcode = 'P0001'; end if;
  elsif not v_hack and not v_unpaid then
    raise exception 'Add the pay or stipend range, or mark it as unpaid.' using errcode = 'P0001';
  end if;
  if v_unpaid then v_min := null; v_max := null; v_unit := null; end if;
  if v_deadline is not null and (v_deadline < now() or v_deadline > now() + interval '180 days') then
    raise exception 'Deadline must be in the next 6 months.' using errcode = 'P0001';
  end if;
  if v_hack then
    if v_starts is null or v_ends is null then raise exception 'Hackathons need a start and an end time.' using errcode = 'P0001'; end if;
    if v_ends <= v_starts then raise exception 'The hackathon must end after it starts.' using errcode = 'P0001'; end if;
    if v_ends < now() then raise exception 'That hackathon has already ended.' using errcode = 'P0001'; end if;
    if v_ends > now() + interval '240 days' or v_ends - v_starts > interval '90 days' then
      raise exception 'Hackathon dates look wrong (max 90 days long, within 8 months).' using errcode = 'P0001';
    end if;
    if v_tmin is not null and v_tmax is not null and v_tmin > v_tmax then raise exception 'Minimum team size is above the maximum.' using errcode = 'P0001'; end if;
    if coalesce(v_tmin, 1) not between 1 and 10 or coalesce(v_tmax, 1) not between 1 and 10 then raise exception 'Team size: 1 to 10.' using errcode = 'P0001'; end if;
  else
    v_starts := null; v_ends := null; v_tmin := null; v_tmax := null;
  end if;

  -- content filter (slurs, spam terms, t.me / wa.me / bit.ly links)
  perform check_content(v_title);
  perform check_content(v_org);
  perform check_content(v_desc);
  perform check_content(v_site);
  perform check_content(v_url);
  perform check_content(v_email);
  perform check_content(array_to_string(v_skills, ' '));
  perform check_content(v_city);

  v_flags := opportunity_risk(v_type, v_title, v_org, v_site, v_desc, v_url, v_email, v_max, v_cur, v_unit, v_exp);
  v_expires := case when v_hack then least(v_ends, now() + interval '240 days')
                    else least(coalesce(v_deadline, now() + interval '30 days'), now() + interval '30 days') end;

  if p_id is null then
    if me.created_at > now() - interval '24 hours' and not me.is_admin then
      raise exception 'New accounts can post opportunities after their first 24 hours.' using errcode = 'P0001';
    end if;
    select count(*) into n from opportunities where poster_id = uid and created_at > now() - interval '1 day';
    if n >= 5 then raise exception 'You can post 5 opportunities a day. Try again tomorrow.' using errcode = 'P0001'; end if;
    if exists (select 1 from opportunities where poster_id = uid and lower(title) = lower(v_title) and lower(org_name) = lower(v_org)
               and created_at > now() - interval '7 days') then
      raise exception 'You already posted this one this week.' using errcode = 'P0001';
    end if;
    v_status := case when cardinality(v_flags) > 0 then 'review' else 'open' end;
    insert into opportunities (type, title, org_name, org_website, description, skills, city, work_mode, comp_min, comp_max, currency,
                               comp_unit, experience, apply_url, apply_email, deadline, starts_at, ends_at, team_min, team_max,
                               poster_id, status, risk_flags, expires_at)
    values (v_type, v_title, v_org, v_site, v_desc, v_skills, v_city, v_mode, v_min, v_max, v_cur, v_unit, v_exp, v_url, v_email,
            v_deadline, v_starts, v_ends, v_tmin, v_tmax, uid, v_status, v_flags, v_expires)
    returning id into v_id;
    if v_status = 'review' then
      insert into notifications (user_id, icon, text, href)
        select id, 'shield', 'Opportunity held for review: ' || left(v_title, 70) || ' (' || array_to_string(v_flags, ', ') || ')', '/opportunities/' || v_id
        from profiles where is_admin and id <> uid;
    elsif opportunity_trusted_poster(uid) then
      perform notify_opportunity_matches(v_id);
    end if;
  else
    select * into old from opportunities where id = p_id for update;
    if old.id is null or old.poster_id <> uid then raise exception 'Not your post.' using errcode = 'P0001'; end if;
    if old.status in ('hidden', 'removed') then raise exception 'This post is under moderation and can''t be edited.' using errcode = 'P0001'; end if;
    select count(*) into n from moderation_actions where actor_id = uid and target_type = 'opportunity_edit' and created_at > now() - interval '1 day';
    if n >= 20 then raise exception 'Too many edits today.' using errcode = 'P0001'; end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, scope) values (uid, 'opportunity_edit', p_id, uid, 'edit', 'opportunities');
    -- Once flagged, a post stays in review until an admin approves it (editing the risky words out doesn't auto-publish).
    v_status := case
      when cardinality(v_flags) > 0 and not (old.approved_at is not null and v_flags <@ old.risk_flags) then 'review'
      when old.status = 'review' then 'review'
      else old.status end;
    update opportunities set type = v_type, title = v_title, org_name = v_org, org_website = v_site, description = v_desc, skills = v_skills,
      city = v_city, work_mode = v_mode, comp_min = v_min, comp_max = v_max, currency = v_cur, comp_unit = v_unit, experience = v_exp,
      apply_url = v_url, apply_email = v_email, deadline = v_deadline, starts_at = v_starts, ends_at = v_ends, team_min = v_tmin,
      team_max = v_tmax, status = v_status, risk_flags = v_flags,
      verified_org = case when lower(org_name) = lower(v_org) and coalesce(org_website, '') = coalesce(v_site, '') then verified_org else false end,
      expires_at = case when old.status = 'closed' then old.expires_at else v_expires end, updated_at = now()
    where id = p_id;
    v_id := p_id;
    if v_status = 'review' and old.status <> 'review' then
      insert into notifications (user_id, icon, text, href)
        select id, 'shield', 'Edited opportunity held for review: ' || left(v_title, 70), '/opportunities/' || v_id from profiles where is_admin and id <> uid;
    end if;
  end if;
  return jsonb_build_object('id', v_id, 'status', v_status, 'flags', to_jsonb(v_flags));
end $$;

/** Poster closes or reopens their own post. */
create or replace function public.set_opportunity_status(p_id text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare o opportunities;
begin
  select * into o from opportunities where id = p_id for update;
  if o.id is null or o.poster_id <> auth.uid()::text then raise exception 'Not your post.' using errcode = 'P0001'; end if;
  if p_status = 'closed' then
    if o.status not in ('open', 'review') then raise exception 'This post can''t be closed now.' using errcode = 'P0001'; end if;
    update opportunities set status = case when o.status = 'review' then 'removed' else 'closed' end, updated_at = now() where id = p_id;
  elsif p_status = 'open' then
    if o.status <> 'closed' then raise exception 'Only closed posts can be reopened.' using errcode = 'P0001'; end if;
    if coalesce(o.deadline, o.ends_at, now() + interval '1 day') < now() then raise exception 'The deadline has passed. Post a new one.' using errcode = 'P0001'; end if;
    update opportunities set status = 'open', updated_at = now(),
      expires_at = case when o.type in ('hackathon', 'hiring_hackathon') then o.ends_at
                        else least(coalesce(o.deadline, now() + interval '30 days'), now() + interval '30 days') end
    where id = p_id;
  else
    raise exception 'unknown status';
  end if;
end $$;

-- ================================================================ feed
create or replace function public.opportunity_feed(
  p_scope text default 'all', p_types text[] default null, p_mode text default null, p_city text default null,
  p_paid boolean default null, p_closing_soon boolean default false, p_match_only boolean default false,
  p_sort text default 'new', p_query text default null, p_id text default null, p_limit int default 50, p_offset int default 0
) returns table (
  id text, type text, title text, org_name text, org_website text, description text, skills text[], city text, work_mode text,
  comp_min int, comp_max int, currency text, comp_unit text, is_paid boolean, experience text, apply_url text, apply_email text,
  deadline timestamptz, starts_at timestamptz, ends_at timestamptz, team_min int, team_max int, poster_id text, status text,
  risk_flags text[], report_count int, verified_org boolean, created_at timestamptz, expires_at timestamptz,
  applicants int, comments int, teams int, saved boolean, my_apply text, match int,
  poster_name text, poster_username text, poster_rep int, poster_days int, poster_posts int, poster_removed int
)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, p.stack, p.is_admin from profiles p where p.id = auth.uid()::text
  ), base as (
    select o.*, opportunity_match(o.skills, (select stack from me)) as m
    from opportunities o
    where exists (select 1 from me)
      and (case
        when p_id is not null then o.id = p_id and (o.status in ('open', 'closed') or o.poster_id = (select id from me) or (select is_admin from me))
        when p_scope = 'mine' then o.poster_id = (select id from me)
        when p_scope = 'saved' then exists (select 1 from opportunity_saves s where s.opportunity_id = o.id and s.user_id = (select id from me))
             and (o.status in ('open', 'closed') or o.poster_id = (select id from me))
        when p_scope = 'applied' then exists (select 1 from opportunity_applies a where a.opportunity_id = o.id and a.user_id = (select id from me))
             and (o.status in ('open', 'closed') or o.poster_id = (select id from me))
        when p_scope = 'review' then (select is_admin from me) and o.status in ('review', 'hidden')
        else o.status = 'open' and o.expires_at > now()
          and not exists (select 1 from blocks b where b.blocker_id = (select id from me) and b.blocked_id = o.poster_id)
      end)
      and (p_types is null or cardinality(p_types) = 0 or o.type = any (p_types))
      and (p_mode is null or o.work_mode = p_mode)
      and (p_city is null or p_city = '' or o.city ilike '%' || p_city || '%')
      and (p_paid is null or o.is_paid = p_paid)
      and (not coalesce(p_closing_soon, false) or coalesce(o.deadline, o.expires_at) < now() + interval '7 days')
      and (p_query is null or p_query = '' or o.title ilike '%' || p_query || '%' or o.org_name ilike '%' || p_query || '%'
           or exists (select 1 from unnest(o.skills) k where k ilike '%' || p_query || '%'))
  )
  select o.id, o.type, o.title, o.org_name, o.org_website, o.description, o.skills, o.city, o.work_mode,
    o.comp_min, o.comp_max, o.currency, o.comp_unit, o.is_paid, o.experience, o.apply_url, o.apply_email,
    o.deadline, o.starts_at, o.ends_at, o.team_min, o.team_max, o.poster_id, o.status,
    case when o.poster_id = (select id from me) or (select is_admin from me) then o.risk_flags else '{}'::text[] end,
    case when o.poster_id = (select id from me) or (select is_admin from me) then o.report_count else 0 end,
    o.verified_org, o.created_at, o.expires_at,
    (select count(*)::int from opportunity_applies a where a.opportunity_id = o.id and a.status <> 'withdrawn'),
    (select count(*)::int from opportunity_comments c where c.opportunity_id = o.id),
    (select count(*)::int from opportunity_teams t where t.opportunity_id = o.id),
    exists (select 1 from opportunity_saves s where s.opportunity_id = o.id and s.user_id = (select id from me)),
    (select a.status from opportunity_applies a where a.opportunity_id = o.id and a.user_id = (select id from me)),
    o.m,
    p.name, p.username, p.rep, greatest(0, extract(day from now() - p.created_at))::int,
    (select count(*)::int from opportunities x where x.poster_id = o.poster_id and x.status in ('open', 'closed')),
    (select count(*)::int from opportunities x where x.poster_id = o.poster_id and x.status = 'removed' and x.reviewed_by is not null)
  from base o
  join profiles p on p.id = o.poster_id
  where (not coalesce(p_match_only, false) or coalesce(o.m, 0) > 0)
  order by
    case when p_sort = 'closing' then coalesce(o.deadline, o.expires_at) end asc nulls last,
    case when p_sort = 'match' then coalesce(o.m, -1) end desc nulls last,
    o.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ================================================================ engagement
create or replace function public.save_opportunity(p_id text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_see_opportunity(p_id) then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if p_on then
    if (select count(*) from opportunity_saves where user_id = auth.uid()::text) >= 500 then
      raise exception 'You have 500 saved. Clear some first.' using errcode = 'P0001';
    end if;
    insert into opportunity_saves (user_id, opportunity_id) values (auth.uid()::text, p_id) on conflict do nothing;
  else
    delete from opportunity_saves where user_id = auth.uid()::text and opportunity_id = p_id;
  end if;
end $$;

/** "I applied" + tracker status. p_status null removes the row. */
create or replace function public.mark_opportunity_applied(p_id text, p_status text default 'applied') returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; n int; o opportunities;
begin
  select * into o from opportunities where id = p_id;
  if o.id is null or not can_see_opportunity(p_id) then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if o.poster_id = uid then raise exception 'This is your own post.' using errcode = 'P0001'; end if;
  if p_status is null then
    delete from opportunity_applies where user_id = uid and opportunity_id = p_id;
    return;
  end if;
  if p_status not in ('applied', 'interview', 'offer', 'rejected', 'ghosted', 'withdrawn') then raise exception 'Unknown status.' using errcode = 'P0001'; end if;
  if not exists (select 1 from opportunity_applies where user_id = uid and opportunity_id = p_id) then
    select count(*) into n from opportunity_applies where user_id = uid and created_at > now() - interval '1 day';
    if n >= 50 then raise exception 'That''s 50 applications today. Come back tomorrow.' using errcode = 'P0001'; end if;
  end if;
  insert into opportunity_applies (user_id, opportunity_id, status) values (uid, p_id, p_status)
    on conflict (user_id, opportunity_id) do update set status = excluded.status, updated_at = now();
end $$;

/** For the career tracker (Developer 6): my applies with the post's key fields. Removed posts are kept so the tracker can warn. */
create or replace function public.my_opportunity_applies() returns table (
  opportunity_id text, status text, created_at timestamptz, updated_at timestamptz,
  type text, title text, org_name text, apply_url text, apply_email text, deadline timestamptz, opportunity_status text
)
language sql stable security definer set search_path = public as $$
  select a.opportunity_id, a.status, a.created_at, a.updated_at, o.type, o.title, o.org_name, o.apply_url, o.apply_email, o.deadline,
    case when o.status in ('hidden', 'review') then 'hidden' else o.status end
  from opportunity_applies a join opportunities o on o.id = a.opportunity_id
  where a.user_id = auth.uid()::text
  order by a.updated_at desc
$$;

create or replace function public.comment_opportunity(p_id text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles; o opportunities; b text := btrim(coalesce(p_body, '')); n int; cid text; f text[];
begin
  select * into me from profiles where id = uid;
  if me.id is null or me.banned or me.suspended_until > now() or me.muted_until > now() then
    raise exception 'Your account can''t comment right now.' using errcode = 'P0001';
  end if;
  select * into o from opportunities where id = p_id;
  if o.id is null or not can_see_opportunity(p_id) then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if o.status in ('hidden', 'removed') then raise exception 'Comments are closed on this post.' using errcode = 'P0001'; end if;
  if length(b) < 2 or length(b) > 1000 then raise exception 'Comments are 2 to 1,000 characters.' using errcode = 'P0001'; end if;
  perform check_content(b);
  if me.created_at > now() - interval '24 hours' and b ~* '(https?://|www\.)' then
    raise exception 'New accounts can share links after their first 24 hours.' using errcode = 'P0001';
  end if;
  -- Comments can't be used to run the scam the post filter would catch.
  f := opportunity_risk('job', '', '', null, b, null, null, null, 'INR', null, 'any');
  if f && array['asks_payment', 'crypto', 'messenger_contact', 'short_link', 'too_good'] then
    raise exception 'Comments can''t ask for money, mention crypto, or move people to Telegram, WhatsApp or phone. Keep it on Shipyard.' using errcode = 'P0001';
  end if;
  select count(*) into n from opportunity_comments where author_id = uid and created_at > now() - interval '1 minute';
  if n >= 5 then raise exception 'You''re commenting too fast. Try again in a minute.' using errcode = 'P0001'; end if;
  select count(*) into n from opportunity_comments where author_id = uid and created_at > now() - interval '1 day';
  if n >= 60 then raise exception 'Comment limit reached for today.' using errcode = 'P0001'; end if;
  insert into opportunity_comments (opportunity_id, author_id, body) values (p_id, uid, b) returning id into cid;
  if o.poster_id <> uid then
    perform notify_user(o.poster_id, 'message-circle', me.name || ' asked on ' || left(o.title, 60) || ': ' || left(b, 80), '/opportunities/' || p_id);
  end if;
  return cid;
end $$;

create or replace function public.delete_opportunity_comment(p_comment text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from opportunity_comments c where c.id = p_comment
    and (c.author_id = auth.uid()::text or is_admin()
         or exists (select 1 from opportunities o where o.id = c.opportunity_id and o.poster_id = auth.uid()::text));
  if not found then raise exception 'Can''t delete that comment.' using errcode = 'P0001'; end if;
end $$;

-- ================================================================ hackathon teams
create or replace function public.create_hackathon_team(p_opp text, p_name text, p_note text, p_skills text[], p_max int) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; o opportunities; n int; tid text; v_name text := btrim(coalesce(p_name, '')); v_note text := btrim(coalesce(p_note, ''));
begin
  select * into o from opportunities where id = p_opp;
  if o.id is null or o.status <> 'open' or o.type not in ('hackathon', 'hiring_hackathon') then
    raise exception 'Teams are for open hackathons.' using errcode = 'P0001';
  end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t do that right now.' using errcode = 'P0001';
  end if;
  if length(v_name) < 2 or length(v_name) > 40 then raise exception 'Team name: 2 to 40 characters.' using errcode = 'P0001'; end if;
  if length(v_note) > 500 then raise exception 'Keep the note under 500 characters.' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_skills), 0) > 8 then raise exception 'Up to 8 skills.' using errcode = 'P0001'; end if;
  if p_max is null or p_max < 2 or p_max > least(10, coalesce(o.team_max, 10)) then
    raise exception 'Team size must be 2 to %.', least(10, coalesce(o.team_max, 10)) using errcode = 'P0001';
  end if;
  perform check_content(v_name);
  perform check_content(v_note);
  perform check_content(array_to_string(p_skills, ' '));
  if exists (select 1 from opportunity_team_members m join opportunity_teams t on t.id = m.team_id
             where t.opportunity_id = p_opp and m.user_id = uid and m.status = 'member') then
    raise exception 'You''re already on a team for this hackathon.' using errcode = 'P0001';
  end if;
  select count(*) into n from opportunity_teams where leader_id = uid and created_at > now() - interval '1 day';
  if n >= 5 then raise exception 'Team limit reached for today.' using errcode = 'P0001'; end if;
  insert into opportunity_teams (opportunity_id, leader_id, name, note, skills_needed, max_size)
    values (p_opp, uid, v_name, v_note, coalesce((select array_agg(distinct left(btrim(s), 30)) from unnest(p_skills) s where btrim(s) <> ''), '{}'), p_max)
    returning id into tid;
  insert into opportunity_team_members (team_id, user_id, status) values (tid, uid, 'member');
  -- Pending requests elsewhere in the same hackathon are withdrawn.
  delete from opportunity_team_members m using opportunity_teams t
    where t.id = m.team_id and t.opportunity_id = p_opp and m.user_id = uid and m.status = 'requested';
  return tid;
end $$;

create or replace function public.request_join_team(p_team text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; t opportunity_teams; o opportunities; n int; who text; msg text := btrim(coalesce(p_message, ''));
begin
  select * into t from opportunity_teams where id = p_team;
  if t.id is null then raise exception 'Team not found.' using errcode = 'P0001'; end if;
  select * into o from opportunities where id = t.opportunity_id;
  if o.status <> 'open' then raise exception 'This hackathon isn''t open.' using errcode = 'P0001'; end if;
  if t.status <> 'open' then raise exception 'This team is full.' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t do that right now.' using errcode = 'P0001';
  end if;
  if length(msg) > 300 then raise exception 'Keep the note under 300 characters.' using errcode = 'P0001'; end if;
  perform check_content(msg);
  if exists (select 1 from opportunity_team_members m join opportunity_teams x on x.id = m.team_id
             where x.opportunity_id = t.opportunity_id and m.user_id = uid and m.status = 'member') then
    raise exception 'You''re already on a team for this hackathon.' using errcode = 'P0001';
  end if;
  if exists (select 1 from opportunity_team_members where team_id = p_team and user_id = uid and status = 'declined') then
    raise exception 'The team leader already answered your request.' using errcode = 'P0001';
  end if;
  select count(*) into n from opportunity_team_members where user_id = uid and status = 'requested' and created_at > now() - interval '1 day';
  if n >= 15 then raise exception 'Request limit reached for today.' using errcode = 'P0001'; end if;
  insert into opportunity_team_members (team_id, user_id, status, message) values (p_team, uid, 'requested', msg)
    on conflict (team_id, user_id) do nothing;
  if found then
    select name into who from profiles where id = uid;
    perform notify_user(t.leader_id, 'users', who || ' wants to join ' || t.name || ' for ' || left(o.title, 60), '/opportunities/' || o.id);
  end if;
end $$;

create or replace function public.respond_team_request(p_team text, p_user text, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare t opportunity_teams; n int;
begin
  select * into t from opportunity_teams where id = p_team for update;
  if t.id is null or t.leader_id <> auth.uid()::text then raise exception 'Only the team leader can answer requests.' using errcode = 'P0001'; end if;
  if not exists (select 1 from opportunity_team_members where team_id = p_team and user_id = p_user and status = 'requested') then
    raise exception 'No pending request from that member.' using errcode = 'P0001';
  end if;
  if p_accept then
    select count(*) into n from opportunity_team_members where team_id = p_team and status = 'member';
    if n >= t.max_size then raise exception 'Your team is full.' using errcode = 'P0001'; end if;
    if exists (select 1 from opportunity_team_members m join opportunity_teams x on x.id = m.team_id
               where x.opportunity_id = t.opportunity_id and m.user_id = p_user and m.status = 'member') then
      delete from opportunity_team_members where team_id = p_team and user_id = p_user;
      raise exception 'They already joined another team.' using errcode = 'P0001';
    end if;
    update opportunity_team_members set status = 'member' where team_id = p_team and user_id = p_user;
    delete from opportunity_team_members m using opportunity_teams x
      where x.id = m.team_id and x.opportunity_id = t.opportunity_id and m.user_id = p_user and m.status = 'requested';
    if n + 1 >= t.max_size then update opportunity_teams set status = 'full' where id = p_team; end if;
    perform notify_user(p_user, 'users', 'You''re in! ' || t.name || ' accepted your request.', '/opportunities/' || t.opportunity_id);
  else
    update opportunity_team_members set status = 'declined' where team_id = p_team and user_id = p_user;
    perform notify_user(p_user, 'users', t.name || ' went with someone else this time. Try another team.', '/opportunities/' || t.opportunity_id);
  end if;
end $$;

/** Leave a team (or cancel a request). The leader leaving disbands the team. */
create or replace function public.leave_hackathon_team(p_team text) returns void
language plpgsql security definer set search_path = public as $$
declare t opportunity_teams; uid text := auth.uid()::text;
begin
  select * into t from opportunity_teams where id = p_team;
  if t.id is null then raise exception 'Team not found.' using errcode = 'P0001'; end if;
  if t.leader_id = uid then
    insert into notifications (user_id, icon, text, href)
      select m.user_id, 'users', t.name || ' was disbanded by its leader.', '/opportunities/' || t.opportunity_id
      from opportunity_team_members m where m.team_id = p_team and m.status = 'member' and m.user_id <> uid;
    delete from opportunity_teams where id = p_team;
  else
    delete from opportunity_team_members where team_id = p_team and user_id = uid and status in ('member', 'requested');
    update opportunity_teams set status = 'open' where id = p_team and status = 'full';
  end if;
end $$;

/** Teams of one hackathon with members (and pending requests for the leader). */
create or replace function public.hackathon_teams(p_opp text) returns table (
  id text, name text, note text, skills_needed text[], max_size int, status text, leader_id text, created_at timestamptz,
  members jsonb, my_status text, requests jsonb
)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.note, t.skills_needed, t.max_size, t.status, t.leader_id, t.created_at,
    coalesce((select jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.name, 'username', p.username, 'stack', p.stack) order by m.created_at)
              from opportunity_team_members m join profiles p on p.id = m.user_id where m.team_id = t.id and m.status = 'member'), '[]'),
    (select m.status from opportunity_team_members m where m.team_id = t.id and m.user_id = auth.uid()::text),
    case when t.leader_id = auth.uid()::text then
      coalesce((select jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.name, 'username', p.username, 'stack', p.stack, 'message', m.message) order by m.created_at)
                from opportunity_team_members m join profiles p on p.id = m.user_id where m.team_id = t.id and m.status = 'requested'), '[]')
    else '[]'::jsonb end
  from opportunity_teams t
  where t.opportunity_id = p_opp and can_see_opportunity(p_opp)
  order by (t.status = 'open') desc, t.created_at desc
$$;

-- ================================================================ trust: poster info, reports, moderation
create or replace function public.opportunity_poster_trust(p_user text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'account_days', greatest(0, extract(day from now() - p.created_at))::int,
    'rep', p.rep,
    'posts', (select count(*) from opportunities o where o.poster_id = p.id and o.status in ('open', 'closed')),
    'removed', (select count(*) from opportunities o where o.poster_id = p.id and o.status = 'removed' and o.reviewed_by is not null),
    'verified_org', exists (select 1 from opportunities o where o.poster_id = p.id and o.verified_org and o.status in ('open', 'closed'))
  )
  from profiles p where p.id = p_user and auth.uid() is not null
$$;

/** Report an opportunity. 3 reports from distinct accounts (24 h+ old) hide it until an admin reviews it. */
create or replace function public.report_opportunity(p_id text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare r text := left(btrim(coalesce(p_reason, '')), 300);
begin
  if not can_see_opportunity(p_id) then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if length(r) < 3 then raise exception 'Pick a reason.' using errcode = 'P0001'; end if;
  insert into reports (reporter_id, target_type, target_id, reason) values (auth.uid()::text, 'opportunity', p_id, r);
end $$;

-- Works for reports filed through report_opportunity() and through the generic reports insert.
create or replace function public.on_opportunity_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare o opportunities; n int;
begin
  if new.target_type <> 'opportunity' then return new; end if;
  select * into o from opportunities where id = new.target_id;
  if o.id is null then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if o.poster_id = new.reporter_id then raise exception 'You can''t report your own post.' using errcode = 'P0001'; end if;
  if exists (select 1 from reports r where r.target_type = 'opportunity' and r.target_id = new.target_id
             and r.reporter_id = new.reporter_id and r.status = 'open' and r.id <> new.id) then
    raise exception 'You already reported this. An admin will look at it.' using errcode = 'P0001';
  end if;
  select count(distinct r.reporter_id) into n
    from reports r join profiles p on p.id = r.reporter_id
    where r.target_type = 'opportunity' and r.target_id = new.target_id and r.status = 'open'
      and p.created_at < now() - interval '24 hours' and not p.banned;
  update opportunities set report_count = n where id = o.id;
  if n >= 3 and o.status in ('open', 'review', 'closed') then
    update opportunities set status = 'hidden', updated_at = now() where id = o.id;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, scope)
      values ('system', 'opportunity', o.id, o.poster_id, 'auto_hide', n || ' reports', 'opportunities');
    perform notify_user(o.poster_id, 'shield', 'Your post "' || left(o.title, 60) || '" was hidden after several reports. An admin will review it.', '/opportunities/' || o.id);
    insert into notifications (user_id, icon, text, href)
      select id, 'shield', 'Auto-hidden after ' || n || ' reports: ' || left(o.title, 70), '/opportunities/' || o.id from profiles where is_admin;
  end if;
  return new;
end $$;
drop trigger if exists reports_opportunity on public.reports;
create trigger reports_opportunity after insert on public.reports for each row execute function public.on_opportunity_report();

/**
 * Admin actions: approve (publish; dismisses open reports), hide, remove (strike + -50 Rep, warns everyone who applied
 * or saved), remove_ban (scam: severe strike = ban, removes all their posts), verify_org / unverify_org.
 */
create or replace function public.moderate_opportunity(p_id text, p_action text, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare o opportunities; aid text; uid text := auth.uid()::text; note text := left(coalesce(nullif(btrim(p_note), ''), 'Broke the opportunity rules'), 200);
begin
  if not is_admin() then raise exception 'admins only'; end if;
  select * into o from opportunities where id = p_id for update;
  if o.id is null then raise exception 'Opportunity not found.' using errcode = 'P0001'; end if;
  if p_action = 'approve' then
    update opportunities set status = case when expires_at < now() then 'closed' else 'open' end, approved_at = now(), reviewed_by = uid,
      report_count = 0, updated_at = now() where id = p_id;
    update reports set status = 'dismissed', resolved_by = uid, resolved_at = now()
      where target_type = 'opportunity' and target_id = p_id and status = 'open';
    if o.status in ('review', 'hidden') then
      perform notify_user(o.poster_id, 'check', 'Your post "' || left(o.title, 60) || '" was approved and is live.', '/opportunities/' || p_id);
    end if;
    perform notify_opportunity_matches(p_id);
  elsif p_action = 'hide' then
    update opportunities set status = 'hidden', reviewed_by = uid, updated_at = now() where id = p_id;
  elsif p_action in ('remove', 'remove_ban') then
    update opportunities set status = 'removed', reviewed_by = uid, updated_at = now() where id = p_id;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, scope)
      values (uid, 'opportunity', p_id, o.poster_id, p_action, note, 'opportunities') returning id into aid;
    update reports set status = 'actioned', resolved_by = uid, resolved_at = now()
      where target_type = 'opportunity' and target_id = p_id and status = 'open';
    if o.status <> 'removed' then
      perform add_rep(o.poster_id, 'Opportunity removed by a moderator', -50, p_id);
      perform apply_strike(o.poster_id, 'Opportunity removed: ' || note, aid, p_action = 'remove_ban');
    end if;
    if p_action = 'remove_ban' then
      update opportunities set status = 'removed', reviewed_by = uid, updated_at = now()
        where poster_id = o.poster_id and status <> 'removed';
    end if;
    -- Warn everyone who applied or saved: if they paid anything, they should act now.
    insert into notifications (user_id, icon, text, href)
      select distinct u, 'shield', 'Safety alert: "' || left(o.title, 60) || '" at ' || left(o.org_name, 40)
        || ' was removed by our moderators. Never pay to apply. If you paid or shared documents, report it at cybercrime.gov.in or call 1930.', '/build'
      from (select user_id u from opportunity_applies where opportunity_id in
              (select id from opportunities where id = p_id or (p_action = 'remove_ban' and poster_id = o.poster_id))
            union select user_id from opportunity_saves where opportunity_id = p_id) x
      where u <> o.poster_id;
  elsif p_action = 'verify_org' then
    update opportunities set verified_org = true, reviewed_by = uid, updated_at = now() where id = p_id;
  elsif p_action = 'unverify_org' then
    update opportunities set verified_org = false, reviewed_by = uid, updated_at = now() where id = p_id;
  else
    raise exception 'unknown action';
  end if;
end $$;

-- ================================================================ jobs (pg_cron)
/** Every 30 minutes: close expired posts; notify matches for posts by newer accounts once they've been up 2 h with no reports. */
create or replace function public.opportunities_job() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  update opportunities set status = 'closed', updated_at = now() where status = 'open' and expires_at < now();
  get diagnostics n = row_count;
  for r in select id from opportunities
           where status = 'open' and notified_at is null and created_at < now() - interval '2 hours' and created_at > now() - interval '3 days'
             and report_count = 0
             and not exists (select 1 from reports x where x.target_type = 'opportunity' and x.target_id = opportunities.id and x.status = 'open')
           order by created_at limit 50 loop
    perform notify_opportunity_matches(r.id);
  end loop;
  return n;
end $$;
revoke all on function public.opportunities_job() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shipyard-opportunities';
    perform cron.schedule('shipyard-opportunities', '*/30 * * * *', 'select public.opportunities_job()');
  end if;
end $$;

-- ================================================================ reports target_type: allow 'opportunity' if a check constraint exists
do $$
declare def text; vals text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
    where conrelid = 'public.reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%target_type%' limit 1;
  if def is not null and def not ilike '%''opportunity''%' then
    select array_agg(distinct m[1]) into vals from regexp_matches(def, '''([a-z_]+)''', 'g') m;
    execute (select format('alter table public.reports drop constraint %I', conname) from pg_constraint
             where conrelid = 'public.reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%target_type%' limit 1);
    execute format('alter table public.reports add constraint reports_target_type_check check (target_type in (%s))',
                   (select string_agg(quote_literal(v), ', ') from unnest(vals || array['opportunity']) v));
  end if;
end $$;

-- ================================================================ grants
revoke all on function public.can_see_opportunity(text), public.opportunity_match(text[], text[]), public.url_host(text),
  public.post_opportunity(jsonb, text), public.set_opportunity_status(text, text),
  public.opportunity_feed(text, text[], text, text, boolean, boolean, boolean, text, text, text, int, int),
  public.save_opportunity(text, boolean), public.mark_opportunity_applied(text, text), public.my_opportunity_applies(),
  public.comment_opportunity(text, text), public.delete_opportunity_comment(text),
  public.create_hackathon_team(text, text, text, text[], int), public.request_join_team(text, text),
  public.respond_team_request(text, text, boolean), public.leave_hackathon_team(text), public.hackathon_teams(text),
  public.opportunity_poster_trust(text), public.report_opportunity(text, text), public.moderate_opportunity(text, text, text)
  from public, anon;
grant execute on function public.can_see_opportunity(text), public.opportunity_match(text[], text[]), public.url_host(text),
  public.post_opportunity(jsonb, text), public.set_opportunity_status(text, text),
  public.opportunity_feed(text, text[], text, text, boolean, boolean, boolean, text, text, text, int, int),
  public.save_opportunity(text, boolean), public.mark_opportunity_applied(text, text), public.my_opportunity_applies(),
  public.comment_opportunity(text, text), public.delete_opportunity_comment(text),
  public.create_hackathon_team(text, text, text, text[], int), public.request_join_team(text, text),
  public.respond_team_request(text, text, boolean), public.leave_hackathon_team(text), public.hackathon_teams(text),
  public.opportunity_poster_trust(text), public.report_opportunity(text, text), public.moderate_opportunity(text, text, text)
  to authenticated;
revoke all on function public.on_opportunity_report() from public, anon, authenticated;
