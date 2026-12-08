-- ST-44 · Subscribe to Premium through Google Play. Premium opens only after the server has
-- checked the purchase with Google (verify-purchase), which records it here.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

-- Product and base plan are public config.
select is(
  (select jsonb_object_agg(key, value) from public.app_config
   where key in ('play_product_id', 'play_base_plan_id') and is_public),
  '{"play_product_id": "premium", "play_base_plan_id": "monthly"}'::jsonb,
  'the Play product is "premium" with one base plan, "monthly"'
);

-- play_purchase_context: what the app needs to start a purchase.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  public.play_purchase_context() - 'account_id',
  '{"product_id": "premium", "base_plan_id": "monthly", "premium": false}'::jsonb,
  'product, base plan, not Premium yet'
);
select is(
  public.play_purchase_context() ->> 'account_id',
  encode(sha256(convert_to('11111111-1111-1111-1111-111111111111', 'UTF8')), 'hex'),
  'the account id is the sha-256 of the student id (no raw id sent to Google)'
);
select isnt(
  public.play_purchase_context() ->> 'account_id',
  '11111111-1111-1111-1111-111111111111',
  'never the raw id'
);

-- A student cannot write a subscription or call the recording function.
select throws_ok(
  $$ insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
     values ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '1 month', 'x') $$,
  '42501', null, 'students cannot grant themselves Premium'
);
select throws_ok(
  $$ select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
       repeat('a', 64), 'active', now() + interval '1 month') $$,
  '42501', null, 'students cannot call edge_record_play_subscription'
);

select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.play_purchase_context() $$, '28000', 'not_authenticated', 'needs a signed-in student');
reset role;

select ok(
  not has_function_privilege('anon', 'public.play_purchase_context()', 'execute'),
  'anon cannot call play_purchase_context'
);
select ok(
  has_function_privilege('service_role', 'public.edge_record_play_subscription(uuid, text, public.subscription_status, timestamptz)', 'execute'),
  'the Edge Function (service role) can record a purchase'
);

-- Recording a verified purchase opens Premium.
select is(
  public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
    repeat('a', 64), 'active', now() + interval '1 month'),
  true, 'a verified active purchase opens Premium'
);
select is(
  (select count(*)::int from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'),
  1, 'one row, stored by token hash'
);

-- Verifying the same token again updates the row instead of adding one.
select is(
  public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
    repeat('a', 64), 'active', now() + interval '2 months'),
  true, 'same token again: still Premium'
);
select is(
  (select count(*)::int from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'),
  1, 'still one row'
);

-- The same token cannot be claimed by another student.
select throws_ok(
  $$ select public.edge_record_play_subscription('22222222-2222-2222-2222-222222222222',
       repeat('a', 64), 'active', now() + interval '1 month') $$,
  '23505', 'purchase_in_use', 'a token bought on one account cannot open Premium on another'
);

-- Google says expired: Premium closes.
select is(
  public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
    repeat('a', 64), 'expired', now() - interval '1 minute'),
  false, 'expired purchase: no Premium'
);

-- Malformed input is refused.
select throws_ok(
  $$ select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
       'raw-purchase-token', 'active', now() + interval '1 month') $$,
  '22023', 'invalid_input', 'only a sha-256 hash is stored, never a raw token'
);

-- With Premium, play_purchase_context says so.
select public.edge_record_play_subscription('22222222-2222-2222-2222-222222222222',
  repeat('b', 64), 'active', now() + interval '1 month');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((public.play_purchase_context() ->> 'premium')::boolean, true, 'Premium student: premium true');

select * from finish();
rollback;
