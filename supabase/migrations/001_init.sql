create extension if not exists btree_gist with schema extensions;

create type public.condition_overall as enum ('like_new', 'good', 'fair');
create type public.item_status as enum ('active', 'paused', 'deleted');
create type public.item_photo_kind as enum ('listing');
create type public.availability_block_reason as enum ('booked', 'owner_blocked');
create type public.booking_status as enum (
  'requested', 'confirmed', 'handed_over', 'returned', 'completed', 'cancelled', 'disputed'
);
create type public.condition_stage as enum ('checkout', 'return');
create type public.damage_claim_status as enum ('open', 'approved_full', 'approved_partial', 'rejected');
create type public.would_have_bought as enum ('yes', 'no', 'not_sure');

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  city text not null,
  pincode text,
  lat numeric(9, 6),
  lng numeric(9, 6)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  suggested_price_min integer not null check (suggested_price_min >= 0),
  suggested_price_max integer not null check (suggested_price_max >= suggested_price_min),
  default_deposit_pct integer not null check (default_deposit_pct between 0 and 100)
);

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  phone text,
  email text,
  avatar_url text,
  area_id uuid references public.areas (id) on delete set null,
  is_verified boolean not null default false,
  sharescore numeric(5, 2) not null default 50 check (sharescore between 0 and 100),
  eligible_loans integer not null default 0 check (eligible_loans >= 0),
  is_suspended boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  title text not null,
  description text not null default '',
  manufactured_on date,
  purchase_year integer check (purchase_year is null or purchase_year between 1900 and 3000),
  information text,
  condition_overall public.condition_overall not null,
  checklist jsonb not null default '{}'::jsonb,
  price_per_day_paise integer not null check (price_per_day_paise >= 0),
  deposit_paise integer not null default 0 check (deposit_paise >= 0),
  pickup_area_id uuid not null references public.areas (id),
  status public.item_status not null default 'active',
  move_out_listing boolean not null default false,
  available_from date,
  created_at timestamptz not null default now()
);

create table public.item_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  url text not null,
  kind public.item_photo_kind not null default 'listing',
  created_at timestamptz not null default now()
);

create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason public.availability_block_reason not null,
  check (end_date >= start_date)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id),
  borrower_id uuid not null references public.users (id),
  lender_id uuid not null references public.users (id),
  start_date date not null,
  end_date date not null,
  days integer not null check (days > 0),
  rental_paise integer not null check (rental_paise >= 0),
  renter_fee_paise integer not null default 0 check (renter_fee_paise >= 0),
  lender_commission_paise integer not null default 0 check (lender_commission_paise >= 0),
  deposit_paise integer not null default 0 check (deposit_paise >= 0),
  status public.booking_status not null default 'requested',
  payment_ref text,
  deposit_ref text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (borrower_id <> lender_id),
  exclude using gist (
    item_id with =,
    daterange(start_date, end_date, '[]') with &&
  ) where (status in ('confirmed', 'handed_over'))
);

create table public.condition_records (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  stage public.condition_stage not null,
  submitted_by uuid not null references public.users (id),
  checklist jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);

create table public.condition_photos (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.condition_records (id) on delete cascade,
  url text not null,
  taken_at timestamptz not null default now()
);

create table public.damage_claims (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  raised_by uuid not null references public.users (id),
  description text not null,
  claimed_amount_paise integer not null check (claimed_amount_paise >= 0),
  status public.damage_claim_status not null default 'open',
  approved_amount_paise integer check (approved_amount_paise is null or approved_amount_paise >= 0),
  reviewer_id uuid references public.users (id),
  reviewer_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  rater_id uuid not null references public.users (id),
  ratee_id uuid not null references public.users (id),
  stars integer not null check (stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (booking_id, rater_id),
  check (rater_id <> ratee_id)
);

create table public.impact_responses (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  would_have_bought public.would_have_bought not null,
  created_at timestamptz not null default now()
);

create table public.category_assumptions (
  category_id uuid primary key references public.categories (id) on delete cascade,
  avg_replacement_price_paise integer not null check (avg_replacement_price_paise >= 0),
  co2e_kg_per_item numeric(10, 3) not null check (co2e_kg_per_item >= 0),
  note text not null
);

create table public.config (
  key text primary key,
  value text not null
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users (id) on delete set null,
  entity text not null,
  entity_id uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index users_area_id_idx on public.users (area_id);
create index items_owner_id_idx on public.items (owner_id);
create index items_category_id_idx on public.items (category_id);
create index items_pickup_area_id_idx on public.items (pickup_area_id);
create index items_status_idx on public.items (status);
create index item_photos_item_id_idx on public.item_photos (item_id);
create index availability_blocks_item_dates_idx on public.availability_blocks (item_id, start_date, end_date);
create index bookings_borrower_id_idx on public.bookings (borrower_id);
create index bookings_lender_id_idx on public.bookings (lender_id);
create index bookings_item_dates_idx on public.bookings (item_id, start_date, end_date);
create index condition_records_booking_stage_idx on public.condition_records (booking_id, stage);
create index condition_photos_record_id_idx on public.condition_photos (record_id);
create index damage_claims_booking_id_idx on public.damage_claims (booking_id);
create index ratings_ratee_id_idx on public.ratings (ratee_id);
create index audit_log_actor_id_idx on public.audit_log (actor_id);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users
    where id = (select auth.uid())
      and is_admin
      and not is_suspended
  );
$$;

create function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, name, phone, email, area_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone'),
    new.email,
    nullif(new.raw_user_meta_data ->> 'area_id', '')::uuid
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_user_profile();

create function public.protect_user_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() and (
    new.is_admin is distinct from old.is_admin
    or new.sharescore is distinct from old.sharescore
    or new.eligible_loans is distinct from old.eligible_loans
    or new.is_suspended is distinct from old.is_suspended
    or new.is_verified is distinct from old.is_verified
  ) then
    raise exception 'Only an admin can change protected profile fields';
  end if;
  return new;
end;
$$;

create trigger protect_user_privileged_fields
  before update on public.users
  for each row execute function public.protect_user_privileged_fields();

create function public.require_condition_photos_for_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  should_validate boolean := false;
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' then
      should_validate := true;
    else
      should_validate := old.status is distinct from 'completed';
    end if;
  end if;

  if should_validate then
    if not exists (
      select 1
      from public.condition_records cr
      join public.condition_photos cp on cp.record_id = cr.id
      where cr.booking_id = new.id and cr.stage = 'checkout'
    ) or not exists (
      select 1
      from public.condition_records cr
      join public.condition_photos cp on cp.record_id = cr.id
      where cr.booking_id = new.id and cr.stage = 'return'
    ) then
      raise exception 'A completed booking requires checkout and return records with photos';
    end if;
  end if;
  return new;
end;
$$;

create trigger require_condition_photos_for_completion
  before insert or update of status on public.bookings
  for each row execute function public.require_condition_photos_for_completion();

alter table public.users enable row level security;
alter table public.areas enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.item_photos enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.bookings enable row level security;
alter table public.condition_records enable row level security;
alter table public.condition_photos enable row level security;
alter table public.damage_claims enable row level security;
alter table public.ratings enable row level security;
alter table public.impact_responses enable row level security;
alter table public.category_assumptions enable row level security;
alter table public.config enable row level security;
alter table public.audit_log enable row level security;

create policy "Profiles are readable by owner and admins"
  on public.users for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "Users update their own profile"
  on public.users for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));
create policy "Admins manage profiles"
  on public.users for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Areas are publicly readable"
  on public.areas for select to anon, authenticated using (true);
create policy "Admins manage areas"
  on public.areas for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Categories are publicly readable"
  on public.categories for select to anon, authenticated using (true);
create policy "Admins manage categories"
  on public.categories for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Owners and admins read all listing states"
  on public.items for select to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "Owners create listings"
  on public.items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Owners and admins update listings"
  on public.items for update to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()))
  with check (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "Owners and admins delete listings"
  on public.items for delete to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()));

create view public.listings_public
with (security_barrier = true)
as
select
  id,
  category_id,
  title,
  description,
  manufactured_on,
  purchase_year,
  information,
  condition_overall,
  checklist,
  price_per_day_paise,
  deposit_paise,
  pickup_area_id,
  status,
  move_out_listing,
  available_from,
  created_at
from public.items
where status = 'active';

revoke select on public.items from anon, authenticated;
grant select on public.items to authenticated;
grant select on public.listings_public to anon, authenticated;

create policy "Listing photos are publicly readable"
  on public.item_photos for select to anon, authenticated using (true);
create policy "Listing owners manage listing photos"
  on public.item_photos for all to authenticated
  using (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid()))
    or (select public.is_admin())
  )
  with check (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid()))
    or (select public.is_admin())
  );

create policy "Booking participants read availability blocks"
  on public.availability_blocks for select to authenticated
  using (
    exists (
      select 1 from public.items i
      where i.id = item_id and (i.owner_id = (select auth.uid()) or (select public.is_admin()))
    )
  );
create policy "Item owners manage availability blocks"
  on public.availability_blocks for all to authenticated
  using (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid()))
    or (select public.is_admin())
  )
  with check (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = (select auth.uid()))
    or (select public.is_admin())
  );

create policy "Booking participants and admins read bookings"
  on public.bookings for select to authenticated
  using (
    borrower_id = (select auth.uid()) or lender_id = (select auth.uid())
    or (select public.is_admin())
  );
create policy "Borrowers create bookings for listed items"
  on public.bookings for insert to authenticated
  with check (
    borrower_id = (select auth.uid())
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.owner_id = lender_id and i.owner_id <> (select auth.uid())
    )
  );
create policy "Booking participants and admins update bookings"
  on public.bookings for update to authenticated
  using (
    borrower_id = (select auth.uid()) or lender_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    borrower_id = (select auth.uid()) or lender_id = (select auth.uid())
    or (select public.is_admin())
  );
create policy "Admins delete bookings"
  on public.bookings for delete to authenticated
  using ((select public.is_admin()));

create policy "Booking participants and admins read condition records"
  on public.condition_records for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );
create policy "Participants add their own condition records"
  on public.condition_records for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );

create policy "Booking participants and admins read condition photos"
  on public.condition_photos for select to authenticated
  using (
    exists (
      select 1
      from public.condition_records cr
      join public.bookings b on b.id = cr.booking_id
      where cr.id = record_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );
create policy "Booking participants add condition photos"
  on public.condition_photos for insert to authenticated
  with check (
    exists (
      select 1
      from public.condition_records cr
      join public.bookings b on b.id = cr.booking_id
      where cr.id = record_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );

create policy "Claim participants and admins read claims"
  on public.damage_claims for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and (
        b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
        or (select public.is_admin())
      )
    )
  );
create policy "Booking participants raise claims"
  on public.damage_claims for insert to authenticated
  with check (
    raised_by = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid()))
    )
  );
create policy "Admins review claims"
  on public.damage_claims for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Booking participants and admins read ratings"
  on public.ratings for select to authenticated
  using (
    rater_id = (select auth.uid()) or ratee_id = (select auth.uid())
    or (select public.is_admin())
  );
create policy "Participants add their own ratings"
  on public.ratings for insert to authenticated
  with check (
    rater_id = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.status = 'completed'
        and (
          (b.borrower_id = (select auth.uid()) and b.lender_id = ratee_id)
          or (b.lender_id = (select auth.uid()) and b.borrower_id = ratee_id)
        )
    )
  );

create policy "Booking participants and admins read impact responses"
  on public.impact_responses for select to authenticated
  using (
    exists (
      select 1 from public.bookings b where b.id = booking_id
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );
create policy "Borrowers add impact responses"
  on public.impact_responses for insert to authenticated
  with check (
    exists (
      select 1 from public.bookings b where b.id = booking_id
        and b.borrower_id = (select auth.uid()) and b.status = 'completed'
    )
  );

create policy "Category assumptions are publicly readable"
  on public.category_assumptions for select to anon, authenticated using (true);
create policy "Admins manage category assumptions"
  on public.category_assumptions for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins read config"
  on public.config for select to authenticated using ((select public.is_admin()));
create policy "Admins manage config"
  on public.config for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins read audit log"
  on public.audit_log for select to authenticated using ((select public.is_admin()));
create policy "Admins write audit log"
  on public.audit_log for insert to authenticated
  with check (actor_id = (select auth.uid()) or (select public.is_admin()));

insert into storage.buckets (id, name, public)
values ('listing-photos', 'listing-photos', true),
       ('condition-photos', 'condition-photos', false)
on conflict (id) do update set public = excluded.public;

create policy "Listing image objects are public"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'listing-photos');
create policy "Listing owners upload listing image objects"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and exists (
      select 1 from public.items i
      where i.id::text = (storage.foldername(name))[1]
        and i.owner_id = (select auth.uid())
    )
  );
create policy "Listing owners delete listing image objects"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'listing-photos'
    and exists (
      select 1 from public.items i
      where i.id::text = (storage.foldername(name))[1]
        and (i.owner_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

create policy "Booking participants and admins read condition image objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'condition-photos'
    and exists (
      select 1
      from public.condition_records cr
      join public.bookings b on b.id = cr.booking_id
      where cr.id::text = (storage.foldername(name))[1]
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );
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
        and (b.borrower_id = (select auth.uid()) or b.lender_id = (select auth.uid())
          or (select public.is_admin()))
    )
  );

grant usage on schema public to anon, authenticated;
grant select on public.areas, public.categories, public.item_photos, public.category_assumptions to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
