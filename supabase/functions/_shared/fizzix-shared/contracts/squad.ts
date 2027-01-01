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
