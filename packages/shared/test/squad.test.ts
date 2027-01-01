import {
  SquadLeague,
  leagueScore,
  leagueTimeLeft,
  SquadBattles,
  SquadInvite,
  battleScore,
  battleShareText,
  battleTimeLeft,
  SquadResponse,
  createSquadRequest,
  formatSquadCode,
  isErrorCode,
  parseSquadCode,
  squadInitials,
  squadInviteText,
  squadTextOk,
} from '../src/index.ts';

const squad = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  code: 'PNDA27',
  link: 'https://fizzix.example/s/PNDA27',
  created_at: '2027-01-01T10:00:00Z',
  my_role: 'captain',
  member_count: 2,
  members: [
    {
      member_id: '22222222-2222-4222-8222-222222222222',
      username: 'arjun_27',
      role: 'captain',
      joined_at: '2027-01-01T10:00:00Z',
      is_me: true,
    },
    {
      member_id: '33333333-3333-4333-8333-333333333333',
      username: 'kavi_s',
      role: 'member',
      joined_at: '2027-01-01T11:00:00Z',
      is_me: false,
    },
  ],
};

describe('ST-64 squad contract', () => {
  it('reads no squad and a squad', () => {
    expect(SquadResponse.parse({ squad: null, can_create: false }).squad).toBeNull();
    expect(SquadResponse.parse({ squad, can_create: true }).squad?.members).toHaveLength(2);
  });

  it('refuses a code with look-alike characters', () => {
    expect(
      SquadResponse.safeParse({ squad: { ...squad, code: 'PND0I1' }, can_create: true }).success,
    ).toBe(false);
  });

  it('checks a name the way the server does', () => {
    expect(squadTextOk('  Physics   Pandas ', 3, 30)).toBe(true);
    expect(squadTextOk('இயற்பியல் புலிகள்', 3, 30)).toBe(true);
    expect(squadTextOk('ab', 3, 30)).toBe(false);
    expect(squadTextOk('a'.repeat(31), 3, 30)).toBe(false);
    expect(squadTextOk('Join www.spam.lk', 3, 30)).toBe(false);
    expect(squadTextOk('<b>Pandas</b>', 3, 30)).toBe(false);
  });

  it('tidies the create request', () => {
    expect(createSquadRequest.parse({ p_name: ' Physics  Pandas ', p_school: '  ' })).toEqual({
      p_name: 'Physics Pandas',
      p_school: null,
    });
    expect(createSquadRequest.safeParse({ p_name: 'PP', p_school: null }).success).toBe(false);
    expect(createSquadRequest.safeParse({ p_name: 'Pandas', p_school: 'x' }).success).toBe(false);
  });

  it('shows and reads the invite code', () => {
    expect(formatSquadCode('PNDA27')).toBe('PND-A27');
    expect(parseSquadCode(' pnd-a27 ')).toBe('PNDA27');
    expect(parseSquadCode('pnd a27')).toBe('PNDA27');
    expect(parseSquadCode('PND-A2')).toBeNull();
    expect(parseSquadCode('PNO-A27')).toBeNull();
  });

  it('makes initials and the invite text', () => {
    expect(squadInitials('Physics Pandas')).toBe('PP');
    expect(squadInitials('newton')).toBe('N');
    const text = squadInviteText(squad, { invite: (n, c) => `Join ${n}: ${c}` });
    expect(text).toBe('Join Physics Pandas: PND-A27\nhttps://fizzix.example/s/PNDA27');
    expect(squadInviteText({ ...squad, link: null }, { invite: (n, c) => `${n} ${c}` })).toBe(
      'Physics Pandas PND-A27',
    );
  });

  it('knows the squad error codes', () => {
    for (const code of ['name_not_allowed', 'already_in_squad', 'not_captain', 'unknown_member'])
      expect(isErrorCode(code)).toBe(true);
  });
});

describe('ST-65 squad invite contract', () => {
  const open = {
    status: 'open',
    app_name: 'Fizzix',
    download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
    code: 'PNDA27',
    name: 'Physics Pandas',
    school: null,
    captain: 'arjun_27',
    member_count: 14,
    me: null,
  };
  it('reads an open invite, signed out and signed in', () => {
    expect(SquadInvite.parse(open).status).toBe('open');
    const mine = SquadInvite.parse({
      ...open,
      me: { in_this_squad: false, in_other_squad: true, can_join: true },
    });
    expect(mine.status === 'open' && mine.me?.in_other_squad).toBe(true);
  });
  it('reads an unknown code', () => {
    expect(
      SquadInvite.parse({ status: 'unknown', app_name: 'Fizzix', download_url: null }).status,
    ).toBe('unknown');
  });
  it('knows the join error codes', () => {
    expect(isErrorCode('unknown_squad')).toBe(true);
    expect(isErrorCode('not_in_squad')).toBe(true);
  });
});

describe('ST-66 squad battle contract', () => {
  const side = (name: string, score: number | null) => ({
    squad_id: '11111111-1111-4111-8111-111111111111',
    name,
    members: 14,
    played: 11,
    score,
  });
  const battle = {
    id: '22222222-2222-4222-8222-222222222222',
    unit: { ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව', en: 'Mechanics' },
    total: 10,
    challenged_by_us: true,
    created_at: '2027-01-01T10:00:00Z',
    closes_at: '2027-01-02T10:00:00Z',
    open: true,
    final: false,
    outcome: null,
    us: side('Physics Pandas', 7.8),
    them: side('Newton Ninjas', 7.2),
    me: { set_id: null, started: false, finished: false, score: null, can_play: true },
  };
  it('reads a battle', () => {
    expect(SquadBattles.parse({ battles: [battle] }).battles[0]?.us.score).toBe(7.8);
  });
  it('formats scores and the time left', () => {
    expect(battleScore(7)).toBe('7.0');
    expect(battleScore(null)).toBeNull();
    expect(battleTimeLeft('2027-01-02T10:00:00Z', new Date('2027-01-02T03:47:15Z'))).toBe(
      '06:12:45',
    );
    expect(battleTimeLeft('2027-01-02T10:00:00Z', new Date('2027-01-03T00:00:00Z'))).toBe(
      '00:00:00',
    );
  });
  it('makes the share text', () => {
    expect(
      battleShareText(
        { ...battle, outcome: 'won' },
        { line: (a, x, b, y) => `${a} ${x} - ${y} ${b}`, verdict: 'We won!' },
      ),
    ).toBe('We won!\nPhysics Pandas 7.8 - 7.2 Newton Ninjas');
  });
  it('knows the battle error codes', () => {
    for (const c of ['own_squad', 'other_medium', 'battle_open', 'unknown_battle', 'battle_closed'])
      expect(isErrorCode(c)).toBe(true);
  });
});

describe('ST-67 weekly squad league', () => {
  const league = {
    locale: 'ta',
    week_start: '2026-12-28',
    ends_at: '2027-01-03T18:30:00+00:00',
    best_of: 10,
    rows: [{ place: 1, name: 'Batti Brainiacs', score: 8.4, is_mine: false }],
    squad: {
      name: 'Physics Pandas',
      in_this_medium: true,
      place: null,
      score: 0,
      badges: [{ week: '2026-12-21', place: 3, score: 7.8 }],
      cheers: { counts: { fire: 2, clap: 0, trophy: 1 }, mine: ['fire'] },
    },
    last_week: [],
  };

  it('parses the league', () => {
    expect(SquadLeague.parse(league).rows[0]!.name).toBe('Batti Brainiacs');
    expect(SquadLeague.parse({ ...league, squad: null }).squad).toBeNull();
  });

  it('refuses an unknown cheer or a badge outside the top 3', () => {
    const bad = { ...league.squad, cheers: { counts: league.squad.cheers.counts, mine: ['love'] } };
    expect(SquadLeague.safeParse({ ...league, squad: bad }).success).toBe(false);
    const badge = { ...league.squad, badges: [{ week: '2026-12-21', place: 4, score: 1 }] };
    expect(SquadLeague.safeParse({ ...league, squad: badge }).success).toBe(false);
  });

  it('formats scores and the time left', () => {
    expect(leagueScore(15)).toBe('15.0');
    expect(leagueTimeLeft('2027-01-03T18:30:00Z', new Date('2027-01-01T15:00:00Z'))).toEqual({
      days: 2,
      hours: 3,
    });
    expect(leagueTimeLeft('2027-01-01T00:00:00Z', new Date('2027-01-01T15:00:00Z'))).toEqual({
      days: 0,
      hours: 0,
    });
  });
});
