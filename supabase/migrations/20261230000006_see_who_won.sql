-- ST-38 · See who won (Screen 13, app)
-- The sender sees every friend who finished their challenge: both scores and times side by
-- side, who won (higher score; equal scores, faster time), and the XP the sender's set earned.
-- New results since the sender last looked are counted, so Home can say "a friend finished
-- your challenge" (an in-app notice; phone push is a later story).

alter table public.challenges add column results_seen_at timestamptz;

-- ---------------------------------------------------------------------------
-- get_my_challenges: my last 20 challenges, each with its finished plays (newest first).
-- ---------------------------------------------------------------------------
create or replace function public.get_my_challenges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_list jsonb;
  v_new integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(c.j order by c.created_at desc), '[]'::jsonb) into v_list
  from (
    select ch.created_at, jsonb_build_object(
      'id', ch.id,
      'created_at', ch.created_at,
      'expires_at', ch.expires_at,
      'expired', ch.expires_at <= now(),
      'unit', u.names,
      'score', ch.score,
      'total', ch.total,
      'seconds', ch.seconds,
      'xp', coalesce(r.correct_xp + r.speed_xp, 0),
      'results', coalesce((
        select jsonb_agg(jsonb_build_object(
          'nickname', p.nickname,
          'score', p.score,
          'seconds', p.seconds,
          -- From my side: did I beat this friend?
          'outcome', case
            when ch.score > p.score then 'won'
            when ch.score < p.score then 'lost'
            when ch.seconds < p.seconds then 'won'
            when ch.seconds > p.seconds then 'lost'
            else 'draw'
          end,
          'finished_at', p.finished_at,
          'new', ch.results_seen_at is null or p.finished_at > ch.results_seen_at
        ) order by p.finished_at desc)
        from (
          select * from public.challenge_plays p
          where p.challenge_id = ch.id and p.finished_at is not null
          order by p.finished_at desc
          limit 50
        ) p
      ), '[]'::jsonb)
    ) as j
    from public.challenges ch
    left join public.units u on u.id = ch.unit_id
    left join public.set_results r on r.set_id = ch.set_id
    where ch.user_id = v_uid
    order by ch.created_at desc
    limit 20
  ) c;

  select count(*) into v_new
  from public.challenge_plays p
  join public.challenges ch on ch.id = p.challenge_id
  where ch.user_id = v_uid
    and p.finished_at is not null
    and (ch.results_seen_at is null or p.finished_at > ch.results_seen_at);

  return jsonb_build_object('new_results', v_new, 'challenges', v_list);
end;
$$;
revoke all on function public.get_my_challenges() from public, anon;
grant execute on function public.get_my_challenges() to authenticated;

-- ---------------------------------------------------------------------------
-- mark_challenge_results_seen: I have looked at my results (clears the Home notice).
-- ---------------------------------------------------------------------------
create or replace function public.mark_challenge_results_seen()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.challenges set results_seen_at = now() where user_id = v_uid;
  return jsonb_build_object('seen', true);
end;
$$;
revoke all on function public.mark_challenge_results_seen() from public, anon;
grant execute on function public.mark_challenge_results_seen() to authenticated;
