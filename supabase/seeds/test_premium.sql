-- TEST PREMIUM ACCOUNTS — local, CI and STAGING only. NEVER apply to production.
--
-- Loaded by `supabase start` / `db reset` and by the staging release
-- (`supabase db push --include-seed`). A production release must not pass --include-seed.
-- These phone numbers are test-OTP numbers (supabase/config.toml, code 123456). Their accounts
-- get Premium for testing; signing up with one later also gets it (migration 20261226000001).
--   0770000099  Premium tester (staging)
--   0770000023  Premium, for the ST-64 squad end-to-end flow
-- 0770000001 stays a free account, to test the free limits.

insert into public.app_config (key, value, is_public)
values ('test_premium_phones', '["94770000099", "94770000023"]', false)
on conflict (key) do update set value = excluded.value;

select private.sync_test_premium();
