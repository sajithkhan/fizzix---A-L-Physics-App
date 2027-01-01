-- ST-66 · Squad vs squad battle (ADR-0060). A member's battle play is a practice set of its own
-- kind, sat like a model paper (server clock, answers saved without feedback, attempts and
-- explanations only at the end). Its own migration: a new enum value cannot be used in the
-- transaction that adds it.
alter type public.set_kind add value if not exists 'squad_battle';
