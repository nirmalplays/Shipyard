-- Admin "reset style" also clears the card frame slot (added in 0037).
CREATE OR REPLACE FUNCTION public.admin_update_member(p_user text, p_change text, p_reason text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; v_reason text := left(btrim(coalesce(p_reason, '')), 300); newname text; what text;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  if length(v_reason) < 3 then raise exception 'Add a reason (kept in the audit log).' using errcode = 'P0001'; end if;
  if p_change = 'reset_name' then
    update profiles set name = 'Shipyard member' where id = p_user; what := 'display name';
  elsif p_change = 'reset_username' then
    newname := 'member_' || substr(md5(p_user || clock_timestamp()::text), 1, 8);
    update profiles set username = newname, handle_changed_at = null where id = p_user; what := '@handle';
  elsif p_change = 'reset_bio' then
    update profiles set bio = '' where id = p_user; what := 'bio';
  elsif p_change = 'remove_photo' then
    update profiles set avatar_path = null where id = p_user; what := 'profile photo';
  elsif p_change = 'reset_style' then
    update profiles set equipped_banner = null, equipped_frame = null, equipped_cover = null, equipped_colour = null,
      equipped_title = null, equipped_font = null, equipped_effect = null, equipped_card = null, banner_color = null where id = p_user;
    what := 'profile style';
  elsif p_change = 'make_admin' then
    if p.banned then raise exception 'Unban the member first.' using errcode = 'P0001'; end if;
    update profiles set is_admin = true where id = p_user;
  elsif p_change = 'remove_admin' then
    if p_user = uid then raise exception 'You can''t remove your own admin role.' using errcode = 'P0001'; end if;
    if (select count(*) from profiles where is_admin) <= 1 then raise exception 'Shipyard needs at least one admin.' using errcode = 'P0001'; end if;
    update profiles set is_admin = false where id = p_user;
  else
    raise exception 'Unknown change.' using errcode = 'P0001';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
    values (uid, 'user', p_user, p_user, 'admin_' || p_change, v_reason,
      jsonb_build_object('name', p.name, 'username', p.username, 'bio', p.bio, 'avatar_path', p.avatar_path));
  if what is not null then
    perform notify_user(p_user, 'shield', 'The moderators reset your ' || what || ': ' || v_reason || '. Please keep your profile within the Community Guidelines.', '/edit-profile');
  end if;
  return jsonb_build_object('ok', true, 'username', newname);
end $function$;
