/**
 * AD-02 · What a past-paper file is, from its name.
 *
 * The admin drops files into the past-papers inbox named like:
 *   2026_ta_paper1.pdf   2026_si_paper1.pdf   2026_answers.pdf
 * Common variants are accepted (sin, sinhala, tamil, phy, mcq, marking_scheme, upper case).
 * Only Paper I (the MCQ paper) is taken.
 */

export type Medium = 'ta' | 'si';
export type Kind = 'paper' | 'answers';

export type ParsedName =
  | { ok: true; year: number; medium: Medium | null; kind: Kind }
  | { ok: false; reason: 'bad_name' | 'bad_year' };

const MEDIUM = '(ta|tamil|si|sin|sinhala)';
const PAPER = new RegExp(
  `^(\\d{4})[_-]${MEDIUM}[_-](?:phy[_-])?(?:paper[_-]?1|p1|mcq)\\.pdf$`,
  'i',
);
const ANSWERS = new RegExp(
  `^(\\d{4})[_-](?:${MEDIUM}[_-])?(?:phy[_-])?(?:mcq[_-])?(?:answers|scheme|marking[_-]scheme)\\.pdf$`,
  'i',
);

function medium(word: string | undefined): Medium | null {
  if (!word) return null;
  return word.toLowerCase().startsWith('t') ? 'ta' : 'si';
}

/** `currentYear` is this year in Sri Lanka; next year's paper may be uploaded early. */
export function parsePaperName(name: string, currentYear: number): ParsedName {
  const paper = PAPER.exec(name);
  const answers = paper ? null : ANSWERS.exec(name);
  const match = paper ?? answers;
  if (!match) return { ok: false, reason: 'bad_name' };

  const year = Number(match[1]);
  if (year < 1990 || year > currentYear + 1) return { ok: false, reason: 'bad_year' };

  return { ok: true, year, medium: medium(match[2]), kind: paper ? 'paper' : 'answers' };
}
