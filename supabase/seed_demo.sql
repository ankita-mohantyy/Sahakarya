-- DEMO DATA ONLY: fictional presentation data for Sahakarya Round 2.
-- This file MUST NOT be used for the real pilot or any production database.
-- Run after 001_init.sql and 002_public_read.sql.

create extension if not exists pgcrypto;

with demo_users(id, name, email, area_name, sharescore, eligible_loans) as (
  values
    ('10000000-0000-0000-0000-000000000001'::uuid, 'Asha Rao', 'asha.demo@sahakarya.test', 'Indiranagar', 82.00, 4),
    ('10000000-0000-0000-0000-000000000002'::uuid, 'Vikram Nair', 'vikram.demo@sahakarya.test', 'Koramangala', 74.00, 3),
    ('10000000-0000-0000-0000-000000000003'::uuid, 'Meera Iyer', 'meera.demo@sahakarya.test', 'HSR Layout', 91.00, 5),
    ('10000000-0000-0000-0000-000000000004'::uuid, 'Arjun Das', 'arjun.demo@sahakarya.test', 'Jayanagar', 68.00, 2),
    ('10000000-0000-0000-0000-000000000005'::uuid, 'Nisha Kapoor', 'nisha.demo@sahakarya.test', 'Whitefield', 88.00, 5),
    ('10000000-0000-0000-0000-000000000006'::uuid, 'Rahul Menon', 'rahul.demo@sahakarya.test', 'Indiranagar', 77.00, 3),
    ('10000000-0000-0000-0000-000000000007'::uuid, 'Priya Singh', 'priya.demo@sahakarya.test', 'Koramangala', 69.00, 2),
    ('10000000-0000-0000-0000-000000000008'::uuid, 'Kabir Bose', 'kabir.demo@sahakarya.test', 'HSR Layout', 63.00, 1)
)
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select
  u.id, 'authenticated', 'authenticated', u.email,
  crypt('Demo@12345', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('name', u.name),
  now(), now()
from demo_users u
on conflict (id) do update
set email = excluded.email,
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at);

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
select
  u.id, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', u.id::text, now(), now(), now()
from (
  select '10000000-0000-0000-0000-000000000001'::uuid id, 'asha.demo@sahakarya.test' email
  union all select '10000000-0000-0000-0000-000000000002', 'vikram.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000003', 'meera.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000004', 'arjun.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000005', 'nisha.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000006', 'rahul.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000007', 'priya.demo@sahakarya.test'
  union all select '10000000-0000-0000-0000-000000000008', 'kabir.demo@sahakarya.test'
) u
on conflict (provider, provider_id) do nothing;

insert into public.users (id, name, phone, email, area_id, is_verified, sharescore, eligible_loans, is_suspended, is_admin)
select u.id, u.name, '+91 90000 0000'::text, u.email,
       a.id, true, u.sharescore, u.eligible_loans, false,
       u.id = '10000000-0000-0000-0000-000000000001'::uuid
from (
  values
    ('10000000-0000-0000-0000-000000000001'::uuid, 'Asha Rao', 'asha.demo@sahakarya.test', 'Indiranagar', 82.00, 4),
    ('10000000-0000-0000-0000-000000000002'::uuid, 'Vikram Nair', 'vikram.demo@sahakarya.test', 'Koramangala', 74.00, 3),
    ('10000000-0000-0000-0000-000000000003'::uuid, 'Meera Iyer', 'meera.demo@sahakarya.test', 'HSR Layout', 91.00, 5),
    ('10000000-0000-0000-0000-000000000004'::uuid, 'Arjun Das', 'arjun.demo@sahakarya.test', 'Jayanagar', 68.00, 2),
    ('10000000-0000-0000-0000-000000000005'::uuid, 'Nisha Kapoor', 'nisha.demo@sahakarya.test', 'Whitefield', 88.00, 5),
    ('10000000-0000-0000-0000-000000000006'::uuid, 'Rahul Menon', 'rahul.demo@sahakarya.test', 'Indiranagar', 77.00, 3),
    ('10000000-0000-0000-0000-000000000007'::uuid, 'Priya Singh', 'priya.demo@sahakarya.test', 'Koramangala', 69.00, 2),
    ('10000000-0000-0000-0000-000000000008'::uuid, 'Kabir Bose', 'kabir.demo@sahakarya.test', 'HSR Layout', 63.00, 1)
) u(id, name, email, area_name, sharescore, eligible_loans)
join public.areas a on a.name = u.area_name
on conflict (id) do update set
  name = excluded.name, email = excluded.email, area_id = excluded.area_id,
  is_verified = excluded.is_verified, sharescore = excluded.sharescore,
  eligible_loans = excluded.eligible_loans, is_admin = excluded.is_admin;

with demo_items(n, id, owner_id, category_name, title, description, purchase_year, checklist, price_paise, deposit_paise, area_name, move_out, available_from) as (
  values
  (1,'20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Kitchen','Electric kettle','Compact 1.5 litre kettle, recently descaled.',2023,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Bring your own mug"}',2500,500,'Indiranagar',true,'2026-12-28'),
  (2,'20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Electronics','Steam iron','Lightweight steam iron with original box.',2022,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Small cosmetic scratch"}',3000,750,'Koramangala',true,'2026-12-30'),
  (3,'20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003','Furniture','Foldable study table','Portable desk for studying or laptop work.',2021,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Folds flat"}',5000,1500,'HSR Layout',true,'2027-01-02'),
  (4,'20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004','Tools','Cordless drill','Drill with two batteries and basic bit set.',2020,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Please recharge before return"}',6000,2000,'Jayanagar',false,null),
  (5,'20000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000005','Electronics','Room cooler','Compact water cooler for one room.',2022,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Power cord included"}',7000,2500,'Whitefield',true,'2027-01-05'),
  (6,'20000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000006','Travel','Cabin suitcase','56 cm cabin trolley in good condition.',2023,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Wheel locks work"}',4000,1000,'Indiranagar',false,null),
  (7,'20000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000007','Kitchen','Mixer grinder','Three-jar mixer grinder for short stays.',2021,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Large jar lid is spare"}',4500,1200,'Koramangala',false,null),
  (8,'20000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000008','Study','Ergonomic chair','Adjustable office chair with lumbar support.',2020,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Armrest adjusted"}',5500,1800,'HSR Layout',true,'2027-01-08'),
  (9,'20000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000009','Electronics','Projector','HD projector for movie nights and presentations.',2019,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":true,"notes":"Remote battery not included"}',8000,3000,'Jayanagar',false,null),
  (10,'20000000-0000-0000-0000-000000000010','10000000-0000-0000-0000-000000000010','Kitchen','Camping stove','Two-burner portable gas stove.',2022,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Cylinder not included"}',3500,1000,'Whitefield',true,'2027-01-10'),
  (11,'20000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000011','Tools','Angle grinder','Angle grinder with protective case and guard.',2019,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Bring your own disc"}',6500,2200,'Indiranagar',false,null),
  (12,'20000000-0000-0000-0000-000000000012','10000000-0000-0000-0000-000000000012','Furniture','Floor lamp','Warm LED floor lamp with dimmer.',2023,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"No bulb included"}',3000,750,'Koramangala',true,'2027-01-12'),
  (13,'20000000-0000-0000-0000-000000000013','10000000-0000-0000-0000-000000000013','Study','Bookshelf','Three-shelf compact bookshelf.',2020,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Easy to disassemble"}',4000,1200,'HSR Layout',false,null),
  (14,'20000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000014','Travel','Hiking backpack','60 litre trekking backpack.',2021,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Rain cover included"}',3500,1000,'Jayanagar',false,null),
  (15,'20000000-0000-0000-0000-000000000015','10000000-0000-0000-0000-000000000015','Kitchen','Pressure cooker','5 litre aluminium pressure cooker.',2018,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Gasket recently replaced"}',3000,900,'Whitefield',false,null),
  (16,'20000000-0000-0000-0000-000000000016','10000000-0000-0000-0000-000000000016','Electronics','Bluetooth speaker','Portable waterproof speaker.',2023,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"USB-C cable included"}',2500,500,'Indiranagar',true,'2027-01-15'),
  (17,'20000000-0000-0000-0000-000000000017','10000000-0000-0000-0000-000000000017','Tools','Hand tool kit','Socket and screwdriver set in case.',2022,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Full set"}',4500,1500,'Koramangala',false,null),
  (18,'20000000-0000-0000-0000-000000000018','10000000-0000-0000-0000-000000000018','Study','Drawing board','A3 adjustable drafting board.',2020,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Clips included"}',2500,750,'HSR Layout',true,'2027-01-18'),
  (19,'20000000-0000-0000-0000-000000000019','10000000-0000-0000-0000-000000000019','Furniture','Bean bag','Large indoor bean bag, washed cover.',2021,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Zipper has a spare pull"}',3500,1000,'Jayanagar',false,null),
  (20,'20000000-0000-0000-0000-000000000020','10000000-0000-0000-0000-000000000020','Travel','Tent','Two-person trekking tent.',2022,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Dry and packed"}',6000,2000,'Whitefield',true,'2027-01-20'),
  (21,'20000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000021','Kitchen','Juicer','Cold-press-style citrus juicer.',2023,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Compact design"}',3000,900,'Indiranagar',false,null),
  (22,'20000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000022','Electronics','Instant camera','Instant photo camera with close-up lens.',2022,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":true,"notes":"Film not included"}',5500,1800,'Koramangala',false,null),
  (23,'20000000-0000-0000-0000-000000000023','10000000-0000-0000-0000-000000000023','Tools','Laser level','Cross-line laser level with tripod.',2021,'{"works_fully":true,"scratches_or_dents":false,"missing_parts":false,"notes":"Rechargeable"}',4000,1200,'HSR Layout',true,'2027-01-22'),
  (24,'20000000-0000-0000-0000-000000000024','10000000-0000-0000-0000-000000000024','Furniture','Camping chair','Foldable padded chair with cup holder.',2022,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Carry pouch included"}',2000,600,'Jayanagar',false,null),
  (25,'20000000-0000-0000-0000-000000000025','10000000-0000-0000-0000-000000000025','Study','Standing desk converter','Desktop riser for laptop work.',2021,'{"works_fully":true,"scratches_or_dents":true,"missing_parts":false,"notes":"Gas springs checked"}',5000,1500,'Whitefield',true,'2027-01-25')
)
insert into public.items (id, owner_id, category_id, title, description, purchase_year, information, condition_overall, checklist, price_per_day_paise, deposit_paise, pickup_area_id, status, move_out_listing, available_from)
select d.id::uuid, d.owner_id::uuid, c.id, d.title, d.description, d.purchase_year,
       'Demo data: presentation listing only.', 'good', d.checklist::jsonb,
       d.price_paise, d.deposit_paise, a.id, 'active', d.move_out, d.available_from::date
from demo_items d
join public.categories c on c.name = d.category_name
join public.areas a on a.name = d.area_name
on conflict (id) do update set
  title = excluded.title, description = excluded.description,
  checklist = excluded.checklist, status = 'active',
  move_out_listing = excluded.move_out_listing, available_from = excluded.available_from;

with demo_bookings(n,id,item_id,borrower_id,lender_id,start_date,end_date) as (
  values
  (1,'30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','2026-11-01','2026-11-03'),
  (2,'30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','2026-11-05','2026-11-07'),
  (3,'30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000003','2026-11-08','2026-11-10'),
  (4,'30000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000004','2026-11-10','2026-11-12'),
  (5,'30000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000005','2026-11-13','2026-11-16'),
  (6,'30000000-0000-0000-0000-000000000006','20000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000006','2026-11-15','2026-11-18'),
  (7,'30000000-0000-0000-0000-000000000007','20000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000007','2026-11-18','2026-11-20'),
  (8,'30000000-0000-0000-0000-000000000008','20000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000008','2026-11-20','2026-11-23'),
  (9,'30000000-0000-0000-0000-000000000009','20000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','2026-11-22','2026-11-24'),
  (10,'30000000-0000-0000-0000-000000000010','20000000-0000-0000-0000-000000000010','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000005','2026-11-24','2026-11-27'),
  (11,'30000000-0000-0000-0000-000000000011','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','2026-12-01','2026-12-03'),
  (12,'30000000-0000-0000-0000-000000000012','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000002','2026-12-02','2026-12-05'),
  (13,'30000000-0000-0000-0000-000000000013','20000000-0000-0000-0000-000000000012','10000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000006','2026-12-04','2026-12-07'),
  (14,'30000000-0000-0000-0000-000000000014','20000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000004','2026-12-06','2026-12-09'),
  (15,'30000000-0000-0000-0000-000000000015','20000000-0000-0000-0000-000000000016','10000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000006','2026-12-08','2026-12-10')
)
insert into public.bookings (id,item_id,borrower_id,lender_id,start_date,end_date,days,rental_paise,renter_fee_paise,lender_commission_paise,deposit_paise,status)
select b.id::uuid,b.item_id::uuid,b.borrower_id::uuid,b.lender_id::uuid,b.start_date::date,b.end_date::date,
       b.end_date::date-b.start_date::date+1,
       i.price_per_day_paise*((b.end_date::date-b.start_date::date+1)),
       i.price_per_day_paise*((b.end_date::date-b.start_date::date+1))/10,
       i.price_per_day_paise*((b.end_date::date-b.start_date::date+1))/10,
       i.deposit_paise,'completed'
from demo_bookings b join public.items i on i.id=b.item_id
on conflict (id) do update set status='completed';

insert into public.impact_responses (booking_id,would_have_bought)
select id, (case
  when n in (1,3,5,6,9,11,14) then 'yes'
  when n in (2,4,8,12) then 'no'
  else 'not_sure'
end)::public.would_have_bought
from (
  values
  (1,'30000000-0000-0000-0000-000000000001'),(2,'30000000-0000-0000-0000-000000000002'),
  (3,'30000000-0000-0000-0000-000000000003'),(4,'30000000-0000-0000-0000-000000000004'),
  (5,'30000000-0000-0000-0000-000000000005'),(6,'30000000-0000-0000-0000-000000000006'),
  (7,'30000000-0000-0000-0000-000000000007'),(8,'30000000-0000-0000-0000-000000000008'),
  (9,'30000000-0000-0000-0000-000000000009'),(10,'30000000-0000-0000-0000-000000000010'),
  (11,'30000000-0000-0000-0000-000000000011'),(12,'30000000-0000-0000-0000-000000000012'),
  (13,'30000000-0000-0000-0000-000000000013'),(14,'30000000-0000-0000-0000-000000000014'),
  (15,'30000000-0000-0000-0000-000000000015')
) r(n,id)
on conflict (booking_id) do update set would_have_bought=excluded.would_have_bought;

insert into public.ratings (booking_id,rater_id,ratee_id,stars,comment)
select b.id,b.borrower_id,b.lender_id,
       (case b.n % 5 when 0 then 4 when 1 then 5 else 5 end),
       'Demo presentation rating.'
from (
  select '30000000-0000-0000-0000-000000000001'::uuid id,1 n,'10000000-0000-0000-0000-000000000002'::uuid borrower_id,'10000000-0000-0000-0000-000000000001'::uuid lender_id
  union all select '30000000-0000-0000-0000-000000000002',2,'10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002'
  union all select '30000000-0000-0000-0000-000000000003',3,'10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000003'
  union all select '30000000-0000-0000-0000-000000000004',4,'10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000004'
  union all select '30000000-0000-0000-0000-000000000005',5,'10000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000005'
  union all select '30000000-0000-0000-0000-000000000006',6,'10000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000006'
  union all select '30000000-0000-0000-0000-000000000007',7,'10000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000007'
  union all select '30000000-0000-0000-0000-000000000008',8,'10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000008'
  union all select '30000000-0000-0000-0000-000000000009',9,'10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001'
  union all select '30000000-0000-0000-0000-000000000010',10,'10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000005'
  union all select '30000000-0000-0000-0000-000000000011',11,'10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001'
  union all select '30000000-0000-0000-0000-000000000012',12,'10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000002'
  union all select '30000000-0000-0000-0000-000000000013',13,'10000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000006'
  union all select '30000000-0000-0000-0000-000000000014',14,'10000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000004'
  union all select '30000000-0000-0000-0000-000000000015',15,'10000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000006'
) b
on conflict (booking_id,rater_id) do update set stars=excluded.stars,comment=excluded.comment;

insert into public.damage_claims (id, booking_id, raised_by, description, claimed_amount_paise, status)
values
  ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000005','Demo claim: drill battery casing appears cracked after return.',200000,'open'),
  ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000001','Demo claim: projector lens cover is missing after checkout.',125000,'open')
on conflict (id) do update set status='open';
