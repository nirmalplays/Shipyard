-- The scheduling chat opens by itself once a 1:1 is scheduled (confirmed), for both people (2026-12-18). Before that,
-- while it's still a request, the mentor can open it early (0119).
create or replace function public._booking_chat_on_confirm() returns trigger
language plpgsql as $$
begin
  if new.status = 'confirmed' and not new.chat_open then new.chat_open := true; end if;
  return new;
end $$;
drop trigger if exists booking_chat_on_confirm on public.mentor_bookings;
create trigger booking_chat_on_confirm before insert or update of status on public.mentor_bookings
  for each row execute function public._booking_chat_on_confirm();
update public.mentor_bookings set chat_open = true where status = 'confirmed' and not chat_open;
