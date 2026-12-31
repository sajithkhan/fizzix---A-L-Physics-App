-- AD-15 · a question taken off live by a roll back goes back to the review queue under its own
-- reason (ADR-0052). On its own migration: a new enum value cannot be used in the transaction
-- that adds it.
alter type public.review_reason add value if not exists 'rolled_back';
