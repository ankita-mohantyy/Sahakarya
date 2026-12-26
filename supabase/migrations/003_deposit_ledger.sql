create table if not exists public.deposit_ledger (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  entry_type text not null check (entry_type in ('hold', 'refund', 'deduct')),
  amount_paise integer not null check (amount_paise > 0),
  created_at timestamptz not null default now(),
  note text
);

create index if not exists deposit_ledger_booking_created_idx
  on public.deposit_ledger (booking_id, created_at);

create unique index if not exists deposit_ledger_one_hold_per_booking_idx
  on public.deposit_ledger (booking_id) where entry_type = 'hold';

alter table public.deposit_ledger enable row level security;

drop policy if exists "Booking participants and admins read deposit ledger" on public.deposit_ledger;
create policy "Booking participants and admins read deposit ledger"
  on public.deposit_ledger for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (
          b.borrower_id = (select auth.uid())
          or b.lender_id = (select auth.uid())
          or (select public.is_admin())
        )
    )
  );

grant select on public.deposit_ledger to authenticated;
grant all on public.deposit_ledger to service_role;

alter table public.bookings drop constraint if exists bookings_item_id_daterange_excl;
alter table public.bookings
  add constraint bookings_item_id_daterange_excl
  exclude using gist (
    item_id with =,
    daterange(start_date, end_date, '[]') with &&
  ) where (status in ('requested', 'confirmed', 'handed_over'));

notify pgrst, 'reload schema';
