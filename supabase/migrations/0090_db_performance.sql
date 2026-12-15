-- Performance audit 2026-12-16 (Supabase performance advisor). Behaviour does not change; queries get cheaper.
--  1. 0087 added messages_sender_created_idx, identical to the existing messages_sender_idx: drop it.
--  2. Row-level policies that call auth.uid()/auth.jwt()/auth.role() directly re-run them for EVERY row scanned.
--     Wrapping them as (select auth.uid()) lets Postgres evaluate them once per query (Supabase's documented fix).
--  3. Index every foreign key that has no index starting with its columns: speeds joins and the cascades that run
--     when an account is deleted (DPDP erasure).
-- Idempotent: safe to re-run after new policies or foreign keys are added.

drop index if exists public.messages_sender_created_idx;

do $$
declare p record; q text; w text; stmt text;
begin
  for p in
    select schemaname, tablename, policyname, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ '(?<!SELECT )auth\.(uid|jwt|role)\(\)' or coalesce(with_check, '') ~ '(?<!SELECT )auth\.(uid|jwt|role)\(\)')
  loop
    q := regexp_replace(p.qual, '(?<!SELECT )auth\.(uid|jwt|role)\(\)', '(SELECT auth.\1())', 'g');
    w := regexp_replace(p.with_check, '(?<!SELECT )auth\.(uid|jwt|role)\(\)', '(SELECT auth.\1())', 'g');
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if q is not null then stmt := stmt || format(' using (%s)', q); end if;
    if w is not null then stmt := stmt || format(' with check (%s)', w); end if;
    execute stmt;
  end loop;
end $$;

do $$
declare fk record; cols text; name text;
begin
  for fk in
    select c.conrelid, c.conrelid::regclass as tbl, c.conname, c.conkey
    from pg_constraint c
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey)
  loop
    select string_agg(quote_ident(a.attname), ', ' order by k.ord) into cols
    from unnest(fk.conkey) with ordinality k(attnum, ord)
    join pg_attribute a on a.attrelid = fk.conrelid and a.attnum = k.attnum;
    name := left(fk.conname, 55) || '_ix';
    execute format('create index if not exists %I on %s (%s)', name, fk.tbl, cols);
  end loop;
end $$;
