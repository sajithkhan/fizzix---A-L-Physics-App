-- ST-39 · Rematch or reply (Screen 13, app)
-- "Rematch" starts a new set of new questions in the same unit (the practice set serves
-- questions not seen first), whose result sends a new challenge (ST-36). "Tell <friend>"
-- opens WhatsApp with the result. The app needs the challenge's unit id and position for
-- the rematch, so get_my_challenges returns them too. Nothing else changes.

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
      -- ST-39: a rematch starts a new set in the same unit.
      'unit_id', ch.unit_id,
      'unit_position', u.position,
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
