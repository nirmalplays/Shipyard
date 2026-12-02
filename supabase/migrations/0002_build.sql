-- Build module on Supabase: squads, openings, applications, tasks, links, endorsements, projects.
-- Writes that cross ownership (apply, accept, endorse, ship, upvote) go through SECURITY DEFINER RPCs.

create or replace function public.is_squad_member(sq text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from squad_members where squad_id = sq and user_id = auth.uid()::text)
$$;

create or replace function public.notify_user(uid text, p_icon text, p_text text, p_href text) returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, icon, text, href) values (uid, p_icon, p_text, p_href)
$$;
revoke execute on function public.notify_user(text, text, text, text) from public, anon, authenticated;

-- Tasks: any squad member may add, move and assign tasks (replaces the 'for all' policy with explicit ones).
drop policy if exists tasks_members on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated with check (public.is_squad_member(squad_id));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_squad_member(squad_id)) with check (public.is_squad_member(squad_id));
create policy tasks_delete on public.tasks for delete to authenticated using (public.is_squad_member(squad_id));

-- Moving the first task kicks a forming squad into 'building'.
create or replace function public.squad_building_on_task() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'todo' then
    update squads set status = 'building' where id = new.squad_id and status = 'forming';
  end if;
  return new;
end $$;
drop trigger if exists tasks_squad_building on public.tasks;
create trigger tasks_squad_building after update on public.tasks for each row execute function public.squad_building_on_task();

create or replace function public.create_squad(
  p_name text, p_emoji text, p_description text, p_idea_type text, p_stack text[], p_openings jsonb
) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; sid text; cid text; o jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if length(trim(p_name)) < 2 then raise exception 'name too short'; end if;
  insert into conversations(kind, title, emoji, description, created_by)
    values ('squad', trim(p_name), coalesce(nullif(p_emoji, ''), '🚀'), p_description, uid) returning id into cid;
  insert into squads(name, emoji, description, idea_type, owner_id, conversation_id, stack)
    values (trim(p_name), coalesce(nullif(p_emoji, ''), '🚀'), p_description, p_idea_type, uid, cid, coalesce(p_stack, '{}'))
    returning id into sid;
  update conversations set squad_id = sid where id = cid;
  insert into conversation_members(conversation_id, user_id, role, last_read_at) values (cid, uid, 'captain', now());
  insert into squad_members(squad_id, user_id, role_title) values (sid, uid, 'Founder');
  for o in select * from jsonb_array_elements(coalesce(p_openings, '[]')) loop
    insert into squad_openings(squad_id, role_needed, skills, commitment)
      values (sid, o->>'role', coalesce((select array_agg(x) from jsonb_array_elements_text(o->'skills') x), '{}'), coalesce(o->>'commitment', ''));
  end loop;
  insert into tasks(squad_id, title, assignee_id) values (sid, 'Write a one-page brief', uid);
  insert into tasks(squad_id, title) values (sid, 'Pick the stack and set up the repo');
  insert into messages(conversation_id, sender_id, type, body) values (cid, 'system', 'system', 'Squad ' || trim(p_name) || ' created 🚀');
  return sid;
end $$;

create or replace function public.apply_to_opening(p_opening text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; sq squads; op squad_openings; who text;
begin
  select * into op from squad_openings where id = p_opening;
  if op.id is null or op.status <> 'open' then raise exception 'This role is no longer open'; end if;
  select * into sq from squads where id = op.squad_id;
  if exists (select 1 from squad_members where squad_id = sq.id and user_id = uid) then raise exception 'Already in this squad'; end if;
  insert into squad_applications(opening_id, user_id, message) values (p_opening, uid, coalesce(p_message, ''))
    on conflict (opening_id, user_id) do nothing;
  select name into who from profiles where id = uid;
  perform notify_user(sq.owner_id, '📥', who || ' applied for ' || op.role_needed || ' in ' || sq.name, '/squad/' || sq.id);
end $$;

create or replace function public.respond_to_application(p_opening text, p_user text, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; sq squads; op squad_openings; who text;
begin
  select * into op from squad_openings where id = p_opening;
  select * into sq from squads where id = op.squad_id;
  if sq.owner_id is distinct from uid then raise exception 'Only the squad owner can respond'; end if;
  if not p_accept then
    update squad_applications set status = 'declined' where opening_id = p_opening and user_id = p_user;
    perform notify_user(p_user, '🙏', sq.name || ' went with someone else for ' || op.role_needed || '. Keep going!', '/build');
    return;
  end if;
  update squad_applications set status = 'accepted' where opening_id = p_opening and user_id = p_user;
  update squad_openings set status = 'filled' where id = p_opening;
  insert into squad_members(squad_id, user_id, role_title) values (sq.id, p_user, op.role_needed) on conflict do nothing;
  insert into conversation_members(conversation_id, user_id) values (sq.conversation_id, p_user) on conflict do nothing;
  select name into who from profiles where id = p_user;
  insert into messages(conversation_id, sender_id, type, body)
    values (sq.conversation_id, 'system', 'system', who || ' joined as ' || op.role_needed);
  perform notify_user(p_user, '✅', 'You’re in! ' || sq.name || ' accepted you as ' || op.role_needed, '/squad/' || sq.id);
end $$;

create or replace function public.add_squad_link(p_squad text, p_label text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_squad_member(p_squad) then raise exception 'not a member'; end if;
  update squads set links = links || jsonb_build_array(jsonb_build_object('label', p_label, 'url', p_url)) where id = p_squad;
end $$;

create or replace function public.endorse(p_squad text, p_to text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; who text;
begin
  if p_to = uid then raise exception 'You can’t endorse yourself'; end if;
  if not is_squad_member(p_squad) or not exists (select 1 from squad_members where squad_id = p_squad and user_id = p_to)
    then raise exception 'Both people must be in the squad'; end if;
  if exists (select 1 from endorsements where squad_id = p_squad and from_user_id = uid and to_user_id = p_to)
    then raise exception 'You already endorsed them for this squad'; end if;
  insert into endorsements(from_user_id, to_user_id, squad_id, text) values (uid, p_to, p_squad, p_text);
  perform add_rep(p_to, 'Peer endorsement', 20, p_squad);
  select name into who from profiles where id = uid;
  perform notify_user(p_to, '⭐', who || ' endorsed you: “' || left(p_text, 80) || '” (+20 Rep)', '/profile/' || p_to);
end $$;

-- Ship a project: page + contributors + ship log + win + 100 Rep for every contributor.
create or replace function public.publish_project(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; pid text; c jsonb; sq text := nullif(p->>'squad_id', ''); title text := p->>'title';
begin
  if uid is null then raise exception 'not signed in'; end if;
  if sq is not null and not is_squad_member(sq) then raise exception 'Only squad members can ship this squad'; end if;
  insert into projects(squad_id, title, tagline, description, emoji, live_url, repo_url, stack, created_by)
    values (sq, title, coalesce(p->>'tagline', ''), coalesce(p->>'description', ''), coalesce(p->>'emoji', '🚀'),
            nullif(p->>'live_url', ''), nullif(p->>'repo_url', ''),
            coalesce((select array_agg(x) from jsonb_array_elements_text(p->'stack') x), '{}'), uid)
    returning id into pid;
  for c in select * from jsonb_array_elements(coalesce(p->'contributors', '[]')) loop
    -- Only real squad members (or yourself for a solo project) can be credited.
    if (c->>'user_id') = uid or (sq is not null and exists (select 1 from squad_members where squad_id = sq and user_id = c->>'user_id')) then
      insert into project_contributors(project_id, user_id, role) values (pid, c->>'user_id', coalesce(c->>'role', 'Contributor'))
        on conflict do nothing;
      perform add_rep(c->>'user_id', 'Shipped a squad project', 100, pid);
      if (c->>'user_id') <> uid then
        perform notify_user(c->>'user_id', '🚢', title || ' shipped! +100 Rep', '/project/' || pid);
      end if;
    end if;
  end loop;
  if not exists (select 1 from project_contributors where project_id = pid and user_id = uid) then
    insert into project_contributors(project_id, user_id, role) values (pid, uid, 'Builder');
    perform add_rep(uid, 'Shipped a squad project', 100, pid);
  end if;
  if sq is not null then update squads set status = 'shipped' where id = sq; end if;
  insert into posts(author_id, type, body, project_id, squad_id)
    values (uid, 'shiplog', '🚢 Shipped ' || coalesce(p->>'emoji', '🚀') || ' ' || title || ': ' || coalesce(p->>'tagline', ''), pid, sq);
  insert into wins(user_id, type, text) values (uid, 'shipped', 'Shipped ' || title);
  perform notify_user(uid, '🚢', title || ' is live. +100 Rep to every contributor', '/project/' || pid);
  return pid;
end $$;

create or replace function public.toggle_project_upvote(p_project text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  update projects set upvotes = case when uid = any(upvotes) then array_remove(upvotes, uid) else upvotes || uid end
    where id = p_project;
end $$;

grant execute on function public.create_squad(text, text, text, text, text[], jsonb), public.apply_to_opening(text, text),
  public.respond_to_application(text, text, boolean), public.add_squad_link(text, text, text), public.endorse(text, text, text),
  public.publish_project(jsonb), public.toggle_project_upvote(text), public.is_squad_member(text) to authenticated;
revoke execute on function public.create_squad(text, text, text, text, text[], jsonb), public.apply_to_opening(text, text),
  public.respond_to_application(text, text, boolean), public.add_squad_link(text, text, text), public.endorse(text, text, text),
  public.publish_project(jsonb), public.toggle_project_upvote(text) from anon;

-- Account deletion also removes the user's squads' chats and any project left with no contributors.
-- Open groups they created stay (other people use them).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.conversations where id in (select conversation_id from public.squads where owner_id = uid);
  delete from public.conversations c where c.kind = 'dm'
    and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = uid);
  delete from public.messages where sender_id = uid;
  delete from public.profiles where id = uid;
  delete from public.projects p where not exists (select 1 from public.project_contributors c where c.project_id = p.id);
  delete from auth.users where id = auth.uid();
end $$;

-- Stack groups get an emoji that matches the stack (was always ⚛️).
create or replace function public.stack_emoji(s text) returns text language sql immutable as $$
  select case s when 'React' then '⚛️' when 'React Native' then '📱' when 'Flutter' then '🦋' when 'Node.js' then '🟩'
    when 'Python' then '🐍' when 'Java' then '☕' when 'Go' then '🐹' when 'Django' then '🎸' when 'Next.js' then '▲'
    when 'ML / AI' then '🧠' when 'DevOps' then '⚙️' when 'UI/UX' then '🎨' when 'DSA' then '🧮' else '💻' end
$$;
update public.conversations set emoji = public.stack_emoji(split_part(title, ' Gang', 1)) where kind = 'stack';

-- Applications are only visible to the applicant and the squad owner.
drop policy if exists applications_read on public.squad_applications;
create policy applications_read on public.squad_applications for select to authenticated using (
  user_id = auth.uid()::text
  or exists (select 1 from squad_openings o join squads s on s.id = o.squad_id
             where o.id = opening_id and s.owner_id = auth.uid()::text)
);

do $$
declare t text;
begin
  foreach t in array array['squads','squad_members','squad_openings','squad_applications','tasks','projects','project_contributors','endorsements'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
