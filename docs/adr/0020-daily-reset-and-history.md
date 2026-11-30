# ADR-0020: Daily reset and daily history

- Status: Accepted
- Date: 2026-11-30
- Story: ST-13

## Context

Targets reset every day at 00:00 Sri Lanka time, and yesterday's totals must be kept for
streaks and reports. A reset job that zeroes counters could fail or run late, and then
students would see yesterday's numbers.

## Decision

- No counter is stored or zeroed. "Done today" is always computed on the server from
  `attempts` since `private.colombo_day_start()`, so the reset happens at midnight by
  definition. Targets live in `daily_targets` and are never touched.
- `public.daily_history (user_id, day, unit_id, answered, daily_target)` keeps one row per
  student, day and unit. `snapshot_daily_history(day)` fills it; it is idempotent (re-running
  overwrites that day) and callable by `service_role` only. Students can only read their own
  rows (RLS, `select` grant only).
- pg_cron runs it at 18:35 UTC (00:05 Sri Lanka) for the day that just ended. If pg_cron is not
  available (plain local Postgres) only the schedule is skipped.
- The app reloads Home at midnight if it is open, and when it comes back to the front on a
  later day (`useDayChange`), because timers do not run while the phone sleeps.

## Consequences

- A missed nightly run loses nothing: `attempts` remain the source of truth and the job can be
  re-run for any past day.
- History rows are deleted with the account (cascade from `profiles`).
