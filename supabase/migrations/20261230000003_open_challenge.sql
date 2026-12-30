-- GU-01 · Open a challenge link (Screen 12).
--
-- A friend opens the challenge link (in the app, or on the web page when the app is not
-- installed). get_challenge says who challenged them (first name only), the score and time to
-- beat, the unit and the number of questions. It works for anyone with the link (anon too):
-- the token is 128 random bits. It never returns questions, answers, ids, a phone number,
-- a username or a full name. An unknown or expired link returns only the app's name and
-- download link, so the page can say so kindly and offer the app.

create or replace function public.get_challenge(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_brand public.brand_config;
  v_challenge public.challenges;
  v_first text;
  v_medium text;
  v_names jsonb;
begin
  select * into v_brand from public.brand_config b where b.is_default;

  if p_token is not null and p_token ~ '^[A-Za-z0-9_-]{22}$' then
    select * into v_challenge from public.challenges c where c.token = p_token;
  end if;
  if v_challenge.id is null or v_challenge.expires_at <= now() then
    return jsonb_build_object(
      'status', case when v_challenge.id is null then 'unknown' else 'expired' end,
      'app_name', v_brand.app_name,
      'download_url', v_brand.download_url
    );
  end if;

  -- First name only: the first word of the display name (no surname, username or phone).
  select nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), '') into v_first
  from public.profiles p where p.id = v_challenge.user_id;

  select min(q.locale_code) into v_medium
  from public.practice_set_items i
  join public.questions q on q.id = i.question_id
  where i.set_id = v_challenge.set_id;

  select u.names into v_names from public.units u where u.id = v_challenge.unit_id;

  return jsonb_build_object(
    'status', 'open',
    'app_name', v_brand.app_name,
    'download_url', v_brand.download_url,
    'sender', v_first,
    'score', v_challenge.score,
    'total', v_challenge.total,
    'seconds', v_challenge.seconds,
    'unit', v_names,
    'medium', v_medium,
    'expires_at', v_challenge.expires_at
  );
end;
$$;
revoke all on function public.get_challenge(text) from public;
grant execute on function public.get_challenge(text) to anon, authenticated;
