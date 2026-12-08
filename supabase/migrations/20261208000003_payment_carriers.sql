-- ST-45 · Pay the way I can (ADR-0029, amended). The mobile networks whose billing Google
-- Play offers for Fizzix, named in the Premium screen's "pay by reload" help. Market config,
-- not code: a white-label build in another country lists its own (or none).
insert into public.app_config (key, value, is_public) values
  ('payment_carriers', '["Dialog", "Airtel"]', true)
on conflict (key) do nothing;
