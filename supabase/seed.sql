insert into public.areas (name, city, pincode, lat, lng)
values
  ('Indiranagar', 'Bengaluru', '560038', 12.978400, 77.640800),
  ('Koramangala', 'Bengaluru', '560034', 12.935200, 77.624500),
  ('HSR Layout', 'Bengaluru', '560102', 12.912100, 77.644600),
  ('Jayanagar', 'Bengaluru', '560041', 12.925000, 77.583800),
  ('Whitefield', 'Bengaluru', '560066', 12.969800, 77.750000)
on conflict (name) do update
set city = excluded.city, pincode = excluded.pincode, lat = excluded.lat, lng = excluded.lng;

insert into public.categories (name, suggested_price_min, suggested_price_max, default_deposit_pct)
values
  ('Kitchen', 3000, 10000, 25),
  ('Tools', 5000, 20000, 30),
  ('Study', 2000, 8000, 20),
  ('Electronics', 5000, 30000, 35),
  ('Travel', 3000, 15000, 25),
  ('Furniture', 5000, 25000, 30)
on conflict (name) do update
set suggested_price_min = excluded.suggested_price_min,
    suggested_price_max = excluded.suggested_price_max,
    default_deposit_pct = excluded.default_deposit_pct;

insert into public.config (key, value)
values ('renter_fee_pct', '10'), ('lender_commission_pct', '10')
on conflict (key) do update set value = excluded.value;

insert into public.category_assumptions
  (category_id, avg_replacement_price_paise, co2e_kg_per_item, note)
select c.id, a.avg_replacement_price_paise, a.co2e_kg_per_item, a.note
from (values
  ('Kitchen', 500000, 18.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.'),
  ('Tools', 1200000, 35.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.'),
  ('Study', 300000, 12.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.'),
  ('Electronics', 1500000, 55.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.'),
  ('Travel', 800000, 28.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.'),
  ('Furniture', 1000000, 45.0, 'PLACEHOLDER estimate; replace with researched local replacement price and lifecycle emissions.')
) as a(name, avg_replacement_price_paise, co2e_kg_per_item, note)
join public.categories c on c.name = a.name
on conflict (category_id) do update
set avg_replacement_price_paise = excluded.avg_replacement_price_paise,
    co2e_kg_per_item = excluded.co2e_kg_per_item,
    note = excluded.note;
