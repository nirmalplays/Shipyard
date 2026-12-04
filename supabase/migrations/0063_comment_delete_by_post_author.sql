-- 0063: The post's author (and admins) can delete comments on their post, not just the comment's own author. Idempotent.
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated using (
  author_id = auth.uid()::text
  or exists (select 1 from posts p where p.id = comments.post_id and p.author_id = auth.uid()::text)
  or public.is_admin()
);
