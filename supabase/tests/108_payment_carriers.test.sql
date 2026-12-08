-- ST-45 · the carriers named in the "pay by reload" help are public config.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select value from public.app_config where key = 'payment_carriers'),
  '["Dialog", "Airtel"]'::jsonb,
  'Dialog and Airtel offer Google Play mobile billing'
);
select is(
  (select is_public from public.app_config where key = 'payment_carriers'),
  true, 'public, so the app can show it'
);

-- Students can read it but not change it.
insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
update public.app_config set value = '[]' where key = 'payment_carriers';
reset role;
select is(
  (select value from public.app_config where key = 'payment_carriers'),
  '["Dialog", "Airtel"]'::jsonb, 'a student cannot change it'
);

select * from finish();
rollback;
