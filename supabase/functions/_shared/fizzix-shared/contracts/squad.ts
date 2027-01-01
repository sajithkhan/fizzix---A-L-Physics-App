import { z } from 'zod';

/**
 * ST-64 · Create a squad (supabase/migrations/20270101000003_squads.sql, ADR-0058). A Premium
 * student creates a squad with a name and an optional school tag, becomes its captain and
 * shares an invite code and link. The captain removes members and hands the role on. A
 * student is in one squad at a time. Rows show usernames and roles only.
 */
export const SQUAD_NAME_MIN = 3;
export const SQUAD_NAME_MAX = 30;
export const SQUAD_SCHOOL_MIN = 2;
export const SQUAD_SCHOOL_MAX = 60;
/** 6 characters without look-alikes (no I, O, 0 or 1). */
export const SQUAD_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export const SquadRole = z.enum(['captain', 'member']);
export type SquadRole = z.infer<typeof SquadRole>;

export const SquadMember = z.object({
  member_id: z.string().uuid(),
  username: z.string().nullable(),
  role: SquadRole,
  joined_at: z.string(),
  is_me: z.boolean(),
});
export type SquadMember = z.infer<typeof SquadMember>;

export const MySquad = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  school: z.string().nullable(),
  code: z.string().regex(SQUAD_CODE),
  /** null when the brand has no share address yet. */
  link: z.string().url().nullable(),
  created_at: z.string(),
  my_role: SquadRole,
  member_count: z.number().int().min(1),
  members: z.array(SquadMember),
});
export type MySquad = z.infer<typeof MySquad>;

/** get_my_squad, create_squad, remove_squad_member and transfer_squad_captain all send this. */
export const SquadResponse = z.object({
  squad: MySquad.nullable(),
  /** Whether my plan lets me create a squad (the server decides again on create). */
  can_create: z.boolean(),
});
export type SquadResponse = z.infer<typeof SquadResponse>;

/** Spaces tidied, as the server saves it. */
export function tidySquadText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Characters the server refuses in a squad name or school tag (markup, links, handles).
const NOT_ALLOWED = /[<>{}[\]\\|^`"@#$%*=+/]|www\.|https?:/i;

/** Control characters (tabs, new lines and the rest) are refused too. */
function hasControl(text: string): boolean {
  return Array.from(text).some((c) => {
    const code = c.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });
}

/** The same shape checks the server makes before it looks for rude words. */
export function squadTextOk(text: string, min: number, max: number): boolean {
  const t = tidySquadText(text);
  return t.length >= min && t.length <= max && !NOT_ALLOWED.test(t) && !hasControl(t);
}

export const createSquadRequest = z.object({
  p_name: z
    .string()
    .transform(tidySquadText)
    .refine((t) => squadTextOk(t, SQUAD_NAME_MIN, SQUAD_NAME_MAX)),
  p_school: z
    .string()
    .transform(tidySquadText)
    .refine((t) => t === '' || squadTextOk(t, SQUAD_SCHOOL_MIN, SQUAD_SCHOOL_MAX))
    .transform((t) => (t === '' ? null : t))
    .nullable(),
});
export type CreateSquadRequest = z.infer<typeof createSquadRequest>;

/** "PNDA27" → "PND-A27": easier to read out and type. */
export function formatSquadCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

/** Whatever a friend typed ("pnd a27", "PND-A27") as the stored code, or null. */
export function parseSquadCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  return SQUAD_CODE.test(code) ? code : null;
}

/** Initials for the squad's badge: "Physics Pandas" → "PP". */
export function squadInitials(name: string): string {
  return tidySquadText(name)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
    .toUpperCase();
}

/** The WhatsApp invite: squad name, code and link (the app's text comes from the caller). */
export function squadInviteText(
  squad: Pick<MySquad, 'name' | 'code' | 'link'>,
  labels: { invite(name: string, code: string): string },
): string {
  const line = labels.invite(squad.name, formatSquadCode(squad.code));
  return squad.link ? `${line}\n${squad.link}` : line;
}

/**
 * ST-65 · what an invite link or code shows (public.get_squad_invite, signed in or not): the
 * squad's name and school tag, its captain's username and how many members it has. `me` is
 * there only when signed in.
 */
export const SquadInvite = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('unknown'),
    app_name: z.string().min(1),
    download_url: z.string().url().nullable(),
  }),
  z.object({
    status: z.literal('open'),
    app_name: z.string().min(1),
    download_url: z.string().url().nullable(),
    code: z.string().regex(SQUAD_CODE),
    name: z.string().min(1),
    school: z.string().nullable(),
    captain: z.string().nullable(),
    member_count: z.number().int().min(1),
    me: z
      .object({
        in_this_squad: z.boolean(),
        in_other_squad: z.boolean(),
        /** Whether my plan lets me join (the server decides again on join). */
        can_join: z.boolean(),
      })
      .nullable(),
  }),
]);
export type SquadInvite = z.infer<typeof SquadInvite>;

/**
 * ST-66 · Squad vs squad battle (public.get_squad_battles, create_squad_battle,
 * play_squad_battle; ADR-0060). Both squads get the same questions for 24 hours; each member
 * plays once on the server's clock. A side's score is the average of its best 10 members
 * (one decimal), counted only from plays that are over.
 */
export const BattleSide = z.object({
  squad_id: z.string().uuid(),
  name: z.string().min(1),
  members: z.number().int().min(0),
  played: z.number().int().min(0),
  score: z.number().nullable(),
});
export type BattleSide = z.infer<typeof BattleSide>;

export const SquadBattle = z.object({
  id: z.string().uuid(),
  /** The unit's names by medium (learning content); null when the unit is gone. */
  unit: z.record(z.string(), z.string()).nullable(),
  total: z.number().int().min(1),
  challenged_by_us: z.boolean(),
  created_at: z.string(),
  closes_at: z.string(),
  open: z.boolean(),
  /** True once every play that could still run is over: the outcome is settled. */
  final: z.boolean(),
  outcome: z.enum(['won', 'lost', 'draw']).nullable(),
  us: BattleSide,
  them: BattleSide,
  me: z.object({
    set_id: z.string().uuid().nullable(),
    started: z.boolean(),
    finished: z.boolean(),
    /** Only once my play is over. */
    score: z.number().int().nullable(),
    can_play: z.boolean(),
  }),
});
export type SquadBattle = z.infer<typeof SquadBattle>;

export const SquadBattles = z.object({ battles: z.array(SquadBattle) });
export type SquadBattles = z.infer<typeof SquadBattles>;

export const BattlePlay = z.object({ set_id: z.string().uuid() });
export type BattlePlay = z.infer<typeof BattlePlay>;

/** "7.8" for a side's score, or null when nobody on that side has finished. */
export function battleScore(score: number | null): string | null {
  return score === null ? null : score.toFixed(1);
}

/** Time left until a battle closes, as "06:12:45" (hours may pass 24 never: battles last 24 h). */
export function battleTimeLeft(closesAt: string, now: Date = new Date()): string {
  const left = Math.max(0, Math.floor((new Date(closesAt).getTime() - now.getTime()) / 1000));
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

/** The result card text to share (the app's words come from the caller). */
export function battleShareText(
  battle: Pick<SquadBattle, 'us' | 'them' | 'outcome'>,
  labels: {
    line(us: string, usScore: string, them: string, themScore: string): string;
    verdict: string;
  },
): string {
  const line = labels.line(
    battle.us.name,
    battleScore(battle.us.score) ?? '-',
    battle.them.name,
    battleScore(battle.them.score) ?? '-',
  );
  return `${labels.verdict}\n${line}`;
}

// ---------------------------------------------------------------------------
// ST-67 · Weekly squad league
// ---------------------------------------------------------------------------

export const CHEER_KINDS = ['fire', 'clap', 'trophy'] as const;
export type CheerKind = (typeof CHEER_KINDS)[number];

export const SquadCheers = z.object({
  counts: z.object({ fire: z.number().int(), clap: z.number().int(), trophy: z.number().int() }),
  mine: z.array(z.enum(CHEER_KINDS)),
});
export type SquadCheers = z.infer<typeof SquadCheers>;

export const LeagueRow = z.object({
  place: z.number().int().positive(),
  name: z.string().min(1),
  score: z.number(),
  is_mine: z.boolean(),
});
export type LeagueRow = z.infer<typeof LeagueRow>;

export const SquadLeague = z.object({
  locale: z.string(),
  week_start: z.string(),
  ends_at: z.string(),
  best_of: z.number().int().positive(),
  rows: z.array(LeagueRow),
  squad: z
    .object({
      name: z.string().min(1),
      in_this_medium: z.boolean(),
      place: z.number().int().positive().nullable(),
      score: z.number(),
      badges: z.array(
        z.object({ week: z.string(), place: z.number().int().min(1).max(3), score: z.number() }),
      ),
      cheers: SquadCheers,
    })
    .nullable(),
  last_week: z.array(LeagueRow),
});
export type SquadLeague = z.infer<typeof SquadLeague>;

/** "8.4" for a league score. */
export function leagueScore(score: number): string {
  return score.toFixed(1);
}

/** Time left in the league week, as days and hours: { days: 2, hours: 5 }. */
export function leagueTimeLeft(
  endsAt: string,
  now: Date = new Date(),
): { days: number; hours: number } {
  const left = Math.max(0, Math.floor((new Date(endsAt).getTime() - now.getTime()) / 3_600_000));
  return { days: Math.floor(left / 24), hours: left % 24 };
}
