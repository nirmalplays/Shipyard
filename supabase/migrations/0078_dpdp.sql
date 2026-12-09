-- DPDP Act 2023 / DPDP Rules 2025 housekeeping:
--  1. Erasure: members (and admins, when deleting an account) can delete every file the member uploaded, so deleting an
--     account also wipes photos, videos, voice notes, files and bug-report attachments (the app removes them through
--     the Storage API before the account rows go; storage files can't be deleted from SQL).
--  2. Access: export_my_data() returns a copy of the member's personal data (Settings > Download my data).

-- ---------------------------------------------------------------- 1. erasure of uploaded files
drop policy if exists chat_media_delete on storage.objects;
create policy chat_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (split_part(name, '/', 2) = auth.uid()::text or public.is_admin()));
drop policy if exists social_media_delete on storage.objects;
create policy social_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'social-media' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));

/** Every file a member uploaded: [{bucket, name}]. For the member themself, or an admin deleting the account. */
create or replace function public.member_files(p_uid text) returns jsonb
language plpgsql stable security definer set search_path = public, storage as $$
begin
  if auth.uid() is null or (p_uid <> auth.uid()::text and not is_admin()) then raise exception 'Not allowed.' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'name', o.name))
    from storage.objects o
    where (o.bucket_id in ('social-media', 'bug-reports') and split_part(o.name, '/', 1) = p_uid)
       or (o.bucket_id = 'chat-media' and split_part(o.name, '/', 2) = p_uid)
       or o.owner_id = p_uid
  ), '[]'::jsonb);
end $$;
revoke all on function public.member_files(text) from public, anon;
grant execute on function public.member_files(text) to authenticated;

-- ---------------------------------------------------------------- 2. access: a copy of my data
/** Everything stored about the signed-in member, table by table (up to 5,000 newest rows each). */
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  uid text := auth.uid()::text;
  r record;
  rows jsonb;
  out jsonb;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  out := jsonb_build_object(
    'exported_at', now(),
    'notice', 'A copy of the personal data Shipyard holds about you (DPDP Act, 2023, section 11). Files you uploaded are listed by path; open them in the app.',
    'account', (select jsonb_build_object('email', email, 'created_at', created_at, 'last_sign_in_at', last_sign_in_at,
                  'sign_in_methods', raw_app_meta_data -> 'providers') from auth.users where id::text = uid),
    'profile', (select to_jsonb(p) from profiles p where p.id = uid));
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public'
      and c.column_name in ('user_id', 'author_id', 'sender_id', 'follower_id', 'reporter_id', 'requester_id', 'addressee_id', 'referrer_id', 'host_id', 'owner_id', 'created_by')
      and c.table_name not in ('profiles', 'staff', 'push_tokens', 'presence', 'ad_campaigns', 'invite_codes')
    order by c.table_name, c.column_name
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select * from public.%I where %I = $1 order by 1 desc limit 5000) x',
      r.table_name, r.column_name)
      into rows using uid;
    if jsonb_array_length(rows) > 0 then
      out := jsonb_set(out, array[r.table_name || case when r.column_name in ('user_id', 'author_id', 'sender_id') then '' else '.' || r.column_name end], rows);
    end if;
  end loop;
  out := out || jsonb_build_object('files', (select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_id, 'path', name, 'uploaded_at', created_at)), '[]'::jsonb)
    from storage.objects o where (o.bucket_id in ('social-media', 'bug-reports') and split_part(o.name, '/', 1) = uid)
      or (o.bucket_id = 'chat-media' and split_part(o.name, '/', 2) = uid)));
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

