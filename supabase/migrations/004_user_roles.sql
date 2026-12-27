-- Safe to apply more than once.

alter table public.users
  add column if not exists role text not null default 'both';

update public.users
set role = 'both'
where role is null or role not in ('borrower', 'lender', 'both');

alter table public.users
  alter column role set default 'both',
  alter column role set not null;

alter table public.users
  drop constraint if exists users_role_check;
alter table public.users
  add constraint users_role_check check (role in ('borrower', 'lender', 'both'));

create or replace function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, name, phone, email, area_id, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone'),
    new.email,
    nullif(new.raw_user_meta_data ->> 'area_id', '')::uuid,
    case
      when new.raw_user_meta_data ->> 'role' in ('borrower', 'lender', 'both')
        then new.raw_user_meta_data ->> 'role'
      else 'both'
    end
  );
  return new;
end;
$$;

revoke update on table public.users from authenticated;
grant update (name, phone, avatar_url, area_id, role) on table public.users to authenticated;

drop policy if exists "Owners create listings" on public.items;
create policy "Owners create listings"
  on public.items for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid()) and u.role in ('lender', 'both')
    )
  );

drop policy if exists "Owners and admins update listings" on public.items;
create policy "Owners and admins update listings"
  on public.items for update to authenticated
  using (
    (owner_id = (select auth.uid()) or (select public.is_admin()))
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid()) and u.role in ('lender', 'both')
    )
  )
  with check (
    (owner_id = (select auth.uid()) or (select public.is_admin()))
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid()) and u.role in ('lender', 'both')
    )
  );

drop policy if exists "Owners and admins delete listings" on public.items;
create policy "Owners and admins delete listings"
  on public.items for delete to authenticated
  using (
    (owner_id = (select auth.uid()) or (select public.is_admin()))
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid()) and u.role in ('lender', 'both')
    )
  );

drop policy if exists "Borrowers create bookings for listed items" on public.bookings;
create policy "Borrowers create bookings for listed items"
  on public.bookings for insert to authenticated
  with check (
    borrower_id = (select auth.uid())
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid()) and u.role in ('borrower', 'both')
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.owner_id = lender_id and i.owner_id <> (select auth.uid())
    )
  );

-- Booking changes go through server routes that verify the acting participant.
revoke update on table public.bookings from authenticated;

drop policy if exists "Booking participants raise claims" on public.damage_claims;
create policy "Booking participants raise claims"
  on public.damage_claims for insert to authenticated
  with check (
    raised_by = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.lender_id = (select auth.uid())
    )
  );

drop policy if exists "Participants add their own condition records" on public.condition_records;
create policy "Participants add their own condition records"
  on public.condition_records for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid()))
    )
  );

drop policy if exists "Booking participants add condition photos" on public.condition_photos;
create policy "Booking participants add condition photos"
  on public.condition_photos for insert to authenticated
  with check (
    exists (
      select 1
      from public.condition_records cr
      join public.bookings b on b.id = cr.booking_id
      where cr.id = record_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid()))
    )
  );

drop policy if exists "Booking participants upload condition image objects" on storage.objects;
create policy "Booking participants upload condition image objects"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'condition-photos'
    and exists (
      select 1
      from public.condition_records cr
      join public.bookings b on b.id = cr.booking_id
      where cr.id::text = (storage.foldername(name))[1]
        and cr.submitted_by = (select auth.uid())
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid()))
    )
  );

-- Promote an existing account manually in Supabase:
-- update public.users set is_admin = true
-- where id = (select id from auth.users where email = 'ADMIN_EMAIL_HERE');

notify pgrst, 'reload schema';
