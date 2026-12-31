-- ST-60 · Fizzle: one daily question for everyone (ADR-0054).
-- A Fizzle play is a one-question practice set of its own kind, so the attempt, the
-- explanation audio and error reports work as for any answered question. Its own migration:
-- a new enum value cannot be used in the transaction that adds it.
alter type public.set_kind add value if not exists 'fizzle';
