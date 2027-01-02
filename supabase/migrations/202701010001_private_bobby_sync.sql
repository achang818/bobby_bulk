create table public.bobby_sync (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 5000000)
);

alter table public.bobby_sync enable row level security;
revoke all on public.bobby_sync from public, anon, authenticated;
grant select, insert, update (revision, payload) on public.bobby_sync to authenticated;

create policy own_read on public.bobby_sync for select to authenticated
  using ((select auth.uid()) = user_id);
create policy own_create on public.bobby_sync for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy own_update on public.bobby_sync for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
