-- Past-paper diagrams redrawn as clean pictures (ADR-0038). A redrawn picture is a new question
-- version that waits in the review queue under its own reason. On its own migration: a new enum
-- value cannot be used in the transaction that adds it.
alter type public.review_reason add value if not exists 'new_diagram';
