-- Rich link previews (2026-12-18): a shared link can carry {title, image, site, credit} so the feed shows a preview
-- card (image + title + "via r/ProgrammerHumor") like Reddit / X / WhatsApp, always linking to the original.
alter table public.posts add column if not exists link_meta jsonb;
