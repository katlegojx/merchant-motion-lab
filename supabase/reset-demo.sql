-- Reset the demo shop in the clone (project rmknyuckyvpmexrerdjf).
-- Removes the rows from seed-demo.sql, then runs the seed again.
-- Never run this against the live project jtrazntehcwbwhlwanki.
begin;
delete from public.product_events where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.products where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.planogram where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.shop_settings where shop_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.store_members where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.team_invites where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.waste_records where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.analytics_events where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.telegram_chats where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.telegram_link_codes where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.profiles where store_id = '5ed1ba00-0000-4000-8000-000000000001';
delete from public.stores where id = '5ed1ba00-0000-4000-8000-000000000001';
delete from auth.identities where user_id in ('5ed1ba00-0000-4000-8000-000000000011', '5ed1ba00-0000-4000-8000-000000000012', '5ed1ba00-0000-4000-8000-000000000013');
delete from auth.users where id in ('5ed1ba00-0000-4000-8000-000000000011', '5ed1ba00-0000-4000-8000-000000000012', '5ed1ba00-0000-4000-8000-000000000013');
commit;
begin;

-- Public sign-up is blocked by the merchant_block_public_signup trigger.
-- Turn the invite switch on for this transaction only.
select set_config('app.staff_invite', 'on', true);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current
) values
  ('00000000-0000-0000-0000-000000000000', '5ed1ba00-0000-4000-8000-000000000011', 'authenticated', 'authenticated', 'owner@sediba.example', extensions.crypt('sediba-demo-2026', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Thandi Mokoena"}'::jsonb, '', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '5ed1ba00-0000-4000-8000-000000000012', 'authenticated', 'authenticated', 'manager@sediba.example', extensions.crypt('sediba-demo-2026', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Sipho Dlamini"}'::jsonb, '', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '5ed1ba00-0000-4000-8000-000000000013', 'authenticated', 'authenticated', 'staff@sediba.example', extensions.crypt('sediba-demo-2026', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Lerato Nkosi"}'::jsonb, '', '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.id in (
  '5ed1ba00-0000-4000-8000-000000000011',
  '5ed1ba00-0000-4000-8000-000000000012',
  '5ed1ba00-0000-4000-8000-000000000013'
)
and not exists (
  select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'
);

select set_config('app.staff_invite', 'off', true);

insert into public.stores (id, name)
values ('5ed1ba00-0000-4000-8000-000000000001', 'Sediba Express')
on conflict (id) do update set name = excluded.name;

insert into public.profiles (id, name, email, full_name, role, store_id) values
  ('5ed1ba00-0000-4000-8000-000000000011', 'Thandi Mokoena', 'owner@sediba.example', 'Thandi Mokoena', 'Owner', '5ed1ba00-0000-4000-8000-000000000001'),
  ('5ed1ba00-0000-4000-8000-000000000012', 'Sipho Dlamini', 'manager@sediba.example', 'Sipho Dlamini', 'Manager', '5ed1ba00-0000-4000-8000-000000000001'),
  ('5ed1ba00-0000-4000-8000-000000000013', 'Lerato Nkosi', 'staff@sediba.example', 'Lerato Nkosi', 'Staff', '5ed1ba00-0000-4000-8000-000000000001')
on conflict (id) do update
set name = excluded.name, email = excluded.email, full_name = excluded.full_name,
    role = excluded.role, store_id = excluded.store_id;

insert into public.store_members (store_id, user_id, role) values
  ('5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000011', 'owner'),
  ('5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000012', 'manager'),
  ('5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000013', 'staff')
on conflict (store_id, user_id) do update set role = excluded.role;

insert into public.shop_settings (shop_id) values ('5ed1ba00-0000-4000-8000-000000000001')
on conflict (shop_id) do nothing;

insert into public.products (id, store_id, name, barcode, size, category, quantity, price, expiry_date, status, created_by) values
  ('5ed1ba00-0000-4000-8000-000000000101', '5ed1ba00-0000-4000-8000-000000000001', 'Clover Full Cream Milk', '6001240100011', '1L', 'Dairy', 6, 21.99, current_date + 1, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000102', '5ed1ba00-0000-4000-8000-000000000001', 'Albany Superior White Bread', '6001240100028', '700g', 'Bakery', 3, 17.99, current_date + 2, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000103', '5ed1ba00-0000-4000-8000-000000000001', 'Lancewood Double Cream Yoghurt', '6001240100035', '1kg', 'Dairy', 1, 39.99, current_date + 4, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000104', '5ed1ba00-0000-4000-8000-000000000001', 'Rhodes Tomato Sauce', '6001240100042', '700ml', 'Other', 4, 32.99, current_date - 1, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000105', '5ed1ba00-0000-4000-8000-000000000001', 'Koo Baked Beans in Tomato', '6001240100059', '410g', 'Other', 9, 16.49, current_date + 300, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000106', '5ed1ba00-0000-4000-8000-000000000001', 'Coca-Cola Original', '6001240100066', '2L', 'Drinks', 12, 24.99, current_date + 120, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000107', '5ed1ba00-0000-4000-8000-000000000001', 'Brummer Wood Filler', '6001240100073', '250g', 'Household', 2, 49.99, current_date + 45, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011'),
  ('5ed1ba00-0000-4000-8000-000000000108', '5ed1ba00-0000-4000-8000-000000000001', 'Sunlight Dishwashing Liquid', '6001240100080', '750ml', 'Household', 5, 34.99, current_date + 200, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011')
on conflict (id) do update
set name = excluded.name, barcode = excluded.barcode, size = excluded.size,
    category = excluded.category, quantity = excluded.quantity, price = excluded.price,
    expiry_date = excluded.expiry_date, status = excluded.status, store_id = excluded.store_id;

insert into public.planogram (store_id, plan_json) values (
  '5ed1ba00-0000-4000-8000-000000000001',
  '{"fridges":[
    {"id":1,"name":"Fridge 1","slots":[
      {"row":1,"position":1,"productId":"","name":"Coke Original","size":"300 ml","facings":1,"unitsPerFacing":1},
      {"row":1,"position":2,"productId":"","name":"Coke No Sugar","size":"300 ml","facings":1,"unitsPerFacing":1},
      {"row":1,"position":3,"productId":"","name":"Coke Light","size":"300 ml","facings":1,"unitsPerFacing":1},
      {"row":1,"position":4,"productId":"","name":"Coke No Caffeine","size":"300 ml","facings":1,"unitsPerFacing":1},
      {"row":2,"position":1,"productId":"","name":"Coke Original","size":"440 ml","facings":1,"unitsPerFacing":1},
      {"row":2,"position":2,"productId":"","name":"Coke No Sugar","size":"440 ml","facings":1,"unitsPerFacing":1},
      {"row":2,"position":3,"productId":"","name":"Coke Light","size":"440 ml","facings":1,"unitsPerFacing":1},
      {"row":2,"position":4,"productId":"","name":"Coke No Caffeine","size":"440 ml","facings":1,"unitsPerFacing":1}
    ]},
    {"id":2,"name":"Fridge 2","slots":[]},
    {"id":3,"name":"Fridge 3","slots":[]},
    {"id":4,"name":"Fridge 4","slots":[]},
    {"id":5,"name":"Fridge 5","slots":[]},
    {"id":6,"name":"Fridge 6","slots":[]},
    {"id":7,"name":"Fridge 7","slots":[]},
    {"id":8,"name":"Fridge 8","slots":[]}
  ]}'::jsonb
)
on conflict (store_id) do update set plan_json = excluded.plan_json, updated_at = now();

insert into public.product_events (id, store_id, product_id, product_name, action, from_status, to_status, actor_id, actor_email, actor_name, amount, created_at) values
  ('5ed1ba00-0000-4000-8000-000000000201', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000101', 'Clover Full Cream Milk', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011', 'owner@sediba.example', 'Thandi Mokoena', 6, now() - interval '5 days'),
  ('5ed1ba00-0000-4000-8000-000000000202', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000102', 'Albany Superior White Bread', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011', 'owner@sediba.example', 'Thandi Mokoena', 3, now() - interval '5 days'),
  ('5ed1ba00-0000-4000-8000-000000000203', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000103', 'Lancewood Double Cream Yoghurt', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000011', 'owner@sediba.example', 'Thandi Mokoena', 1, now() - interval '4 days'),
  ('5ed1ba00-0000-4000-8000-000000000204', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000104', 'Rhodes Tomato Sauce', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000012', 'manager@sediba.example', 'Sipho Dlamini', 4, now() - interval '3 days'),
  ('5ed1ba00-0000-4000-8000-000000000205', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000105', 'Koo Baked Beans in Tomato', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000012', 'manager@sediba.example', 'Sipho Dlamini', 9, now() - interval '2 days'),
  ('5ed1ba00-0000-4000-8000-000000000206', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000106', 'Coca-Cola Original', 'add', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000013', 'staff@sediba.example', 'Lerato Nkosi', 12, now() - interval '2 days'),
  ('5ed1ba00-0000-4000-8000-000000000207', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000107', 'Brummer Wood Filler', 'count', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000013', 'staff@sediba.example', 'Lerato Nkosi', 2, now() - interval '1 day'),
  ('5ed1ba00-0000-4000-8000-000000000208', '5ed1ba00-0000-4000-8000-000000000001', '5ed1ba00-0000-4000-8000-000000000108', 'Sunlight Dishwashing Liquid', 'markdown', null, 'in-stock', '5ed1ba00-0000-4000-8000-000000000012', 'manager@sediba.example', 'Sipho Dlamini', 5, now() - interval '1 day')
on conflict (id) do nothing;

commit;
