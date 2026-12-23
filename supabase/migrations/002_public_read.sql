-- 002_public_read.sql
-- Public listing reads, service_role access and anon grants.
-- Safe to run more than once.

-- 1. Public profile view (no email or phone)
create or replace view public.public_profiles as
select id, name, avatar_url, sharescore, eligible_loans, area_id
from public.users;

grant select on public.public_profiles to anon, authenticated;

-- 2. service_role privileges (server-side code)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;
alter default privileges in schema public
  grant all on functions to service_role;

-- 3. anon / authenticated read grants (listing data only)
grant usage on schema public to anon, authenticated;

grant select on public.items,
                public.item_photos,
                public.availability_blocks,
                public.areas,
                public.categories,
                public.public_profiles
  to anon, authenticated;

-- 4. Public read policies
alter table public.items enable row level security;
drop policy if exists "public read active items" on public.items;
create policy "public read active items"
  on public.items for select
  to anon, authenticated
  using (status = 'active' or owner_id = auth.uid());

alter table public.item_photos enable row level security;
drop policy if exists "public read item photos" on public.item_photos;
create policy "public read item photos"
  on public.item_photos for select
  to anon, authenticated
  using (true);

alter table public.availability_blocks enable row level security;
drop policy if exists "public read availability blocks" on public.availability_blocks;
create policy "public read availability blocks"
  on public.availability_blocks for select
  to anon, authenticated
  using (true);

alter table public.areas enable row level security;
drop policy if exists "public read areas" on public.areas;
create policy "public read areas"
  on public.areas for select
  to anon, authenticated
  using (true);

alter table public.categories enable row level security;
drop policy if exists "public read categories" on public.categories;
create policy "public read categories"
  on public.categories for select
  to anon, authenticated
  using (true);

-- 5. Refresh Supabase's schema cache
notify pgrst, 'reload schema';