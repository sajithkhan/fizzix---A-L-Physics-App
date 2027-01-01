-- ST-68 · Review my mistakes (ADR-0062). A review set is a practice set of its own kind, answered
-- with submit_answer like practice (instant feedback). Its own migration: a new enum value cannot
-- be used in the transaction that adds it.
alter type public.set_kind add value if not exists 'review';
