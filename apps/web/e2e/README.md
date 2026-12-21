# Admin panel end-to-end tests (Playwright)

They run against the local Supabase stack and a production build of `apps/web`.

```bash
supabase start                                   # from the repo root
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from `supabase status`>
export SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY from `supabase status`>  # tests only
pnpm --filter @fizzix/web build
pnpm --filter @fizzix/web e2e
```

The tests create their own reviewer, student and draft questions (in a year no real paper
uses), so they can run on a stack that already has data. The service-role key is used only by
the test helpers, never by the panel.
