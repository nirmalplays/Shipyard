-- 0066: _client_ip trusts only headers set by the proxies. cf-connecting-ip is written by Cloudflare in front of Supabase
-- (a client value is overwritten); the first X-Forwarded-For hop is client-controlled, so it is no longer used. If the
-- Cloudflare header is missing, fall back to the LAST X-Forwarded-For hop (appended by the nearest proxy).
create or replace function public._client_ip() returns text
language plpgsql stable as $$
declare h json; ip text; xff text[];
begin
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then return null;
  end;
  if h is null then return null; end if;
  ip := nullif(trim(h->>'cf-connecting-ip'), '');
  if ip is null then
    xff := string_to_array(coalesce(h->>'x-forwarded-for', ''), ',');
    if array_length(xff, 1) > 0 then ip := nullif(trim(xff[array_length(xff, 1)]), ''); end if;
  end if;
  return ip;
end $$;
