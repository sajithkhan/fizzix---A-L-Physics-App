-- GU-03 · See the result and get the app (Screen 13, web)
-- The friend's result now carries both scores and who won, worked out on the server:
-- the higher score wins; with equal scores the faster time wins; equal both is a draw.
-- Answers and explanations stay locked in the browser: nothing here adds them.

create or replace function private.play_result_json(p_play public.challenge_plays)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'nickname', p_play.nickname,
    'score', p_play.score,
    'total', c.total,
    'seconds', p_play.seconds,
    -- First name only, as on the invite (GU-01).
    'sender', (select nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), '')
               from public.profiles p where p.id = c.user_id),
    'sender_score', c.score,
    'sender_seconds', c.seconds,
    'outcome', case
      when p_play.score is null then null
      when p_play.score > c.score then 'won'
      when p_play.score < c.score then 'lost'
      when p_play.seconds < c.seconds then 'won'
      when p_play.seconds > c.seconds then 'lost'
      else 'draw'
    end
  )
  from public.challenges c
  where c.id = p_play.challenge_id;
$$;
revoke all on function private.play_result_json(public.challenge_plays) from public, anon, authenticated;
