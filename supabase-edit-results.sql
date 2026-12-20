-- Supabase SQL Editor: run before assigning the app_metadata owner flag.
-- Changes access rules only; does not change any rows in performances or judges.
begin;

alter table public.performances enable row level security;

-- Remove the old FOR ALL policy, which also permitted unrestricted updates.
drop policy if exists "write performances" on public.performances;

drop policy if exists "insert performances" on public.performances;
create policy "insert performances" on public.performances for insert
  to anon, authenticated with check (true);

-- Preserve the existing deletion behavior. Restricting it is a separate change.
drop policy if exists "delete performances" on public.performances;
create policy "delete performances" on public.performances for delete
  to anon, authenticated using (true);

-- A restrictive policy prevents another permissive UPDATE policy from granting access.
drop policy if exists "require dance score owner for update" on public.performances;
create policy "require dance score owner for update" on public.performances as restrictive for update
  to anon, authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'dance_score_owner' = 'true'::jsonb)
  with check ((select auth.jwt()) -> 'app_metadata' -> 'dance_score_owner' = 'true'::jsonb);

drop policy if exists "owner updates performance scores" on public.performances;
create policy "owner updates performance scores" on public.performances for update
  to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'dance_score_owner' = 'true'::jsonb)
  with check ((select auth.jwt()) -> 'app_metadata' -> 'dance_score_owner' = 'true'::jsonb);

-- Allow the owner to change scores, but not the performance identity or other columns.
revoke update on table public.performances from public, anon, authenticated;
revoke update (id, dog, class, date, scores, created_at) on public.performances
  from public, anon, authenticated;
grant update (scores) on public.performances to authenticated;

commit;
