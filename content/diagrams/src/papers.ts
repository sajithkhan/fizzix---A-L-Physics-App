/**
 * ADR-0039 · Past papers read by hand, imported without the Claude API.
 *
 *   content/papers/<year>.json   every question's text, options, answer, topic and difficulty,
 *                                in Tamil and Sinhala, read from the paper and the official
 *                                marking scheme
 *   content/diagrams/<year>/…    its pictures, redrawn as SVG (ADR-0038)
 *
 * An option written as null is a picture option: its drawing is option-N.svg in the
 * question's diagrams folder. A question's diagram is its diagram.svg, when there is one.
 * Each question is imported as a DRAFT with pipeline_import_past_question, exactly like a
 * digitised one, so it waits for review before any student sees it. Its pictures are stored
 * under the hashed names of ADR-0038, so the redraw step later finds nothing to change.
 * Safe to re-run: a question already imported (by hand or by digitise) is skipped.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reasonOf } from './apply.ts';
import {
  diagramPath,
  optionPath,
  type Medium,
  MEDIUMS,
  type Picture,
  type Redraw,
} from './layout.ts';

export const PROMPT_VERSION = 'hand.v1';
const SCRIPT: Record<Medium, RegExp> = { ta: /[\u0B80-\u0BFF]/, si: /[\u0D80-\u0DFF]/ };
const MEDIUM_NAME: Record<Medium, string> = { ta: 'Tamil', si: 'Sinhala' };
const FILE = /^((19|20)[0-9]{2})\.json$/;

export interface HandQuestion {
  year: number;
  medium: Medium;
  number: number;
  stem: string;
  /** Words, or the redrawn picture of that option. */
  options: Array<string | Picture>;
  diagram: Picture | null;
  answer: number;
  topic: string;
  difficulty: 1 | 2 | 3;
  readBy: string;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/**
 * Reads and checks one year's file. Throws with the place and the reason on the first
 * mistake, so a wrong file fails the tests in the pull request, not the release.
 */
export function parseYear(year: number, data: unknown, redraws: Redraw[]): HandQuestion[] {
  const fail = (where: string, why: string): never => {
    throw new Error(`${year}${where}: ${why}`);
  };
  if (!isObject(data)) fail('', 'not an object');
  const d = data as Json;
  if (d.year !== year) fail('', 'year does not match the file name');
  if (typeof d.read_by !== 'string' || !/^[a-z0-9][a-z0-9 .-]{1,59}$/.test(d.read_by))
    fail('', 'read_by must name who read it (a model id)');
  if (!Array.isArray(d.questions) || d.questions.length === 0) fail('', 'no questions');

  const drawings = new Map<string, Redraw>(
    redraws.filter((r) => r.year === year).map((r) => [`${r.medium}/${r.number}`, r]),
  );
  const seen = new Set<number>();
  const out: HandQuestion[] = [];
  for (const q of d.questions as unknown[]) {
    if (!isObject(q)) fail('', 'a question is not an object');
    const n = (q as Json).number;
    if (!isInt(n, 1, 60)) fail('', 'a question number is not 1 to 60');
    const at = ` Q${n}`;
    if (seen.has(n as number)) fail(at, 'appears twice');
    seen.add(n as number);
    const { answer, topic, difficulty } = q as Json;
    if (!isInt(answer, 1, 5)) fail(at, 'answer must be 1 to 5');
    if (typeof topic !== 'string' || !/^[0-9]{1,2}\.[0-9]{1,2}$/.test(topic))
      fail(at, 'topic must be a syllabus code like 2.3');
    if (!isInt(difficulty, 1, 3)) fail(at, 'difficulty must be 1, 2 or 3');
    const media = MEDIUMS.filter((m) => (q as Json)[m] !== undefined);
    if (media.length === 0) fail(at, 'has neither ta nor si');

    for (const m of media) {
      const where = `${at} ${m}`;
      const body = (q as Json)[m];
      if (!isObject(body)) fail(where, 'not an object');
      const { stem, options } = body as Json;
      if (typeof stem !== 'string' || stem.trim().length < 5 || stem.length > 4000)
        fail(where, 'stem must be 5 to 4000 characters');
      if (!SCRIPT[m].test(stem as string)) fail(where, `stem is not in ${MEDIUM_NAME[m]}`);
      if (!Array.isArray(options) || options.length !== 5) fail(where, 'needs five options');
      const drawn = drawings.get(`${m}/${n}`);
      const opts = (options as unknown[]).map((o, i): string | Picture => {
        const picture = drawn?.options?.[i] ?? null;
        if (o === null) {
          return (
            picture ??
            fail(where, `option ${i + 1} is a picture but option-${i + 1}.svg is missing`)
          );
        }
        if (typeof o !== 'string' || o.trim().length === 0 || o.length > 1000)
          fail(where, `option ${i + 1} must be words (1 to 1000 characters) or null`);
        if (picture)
          fail(where, `option ${i + 1} has words and a drawing: write null to use the drawing`);
        return (o as string).trim();
      });
      out.push({
        year,
        medium: m,
        number: n as number,
        stem: (stem as string).trim(),
        options: opts,
        diagram: drawn?.diagram ?? null,
        answer: answer as number,
        topic: topic as string,
        difficulty: difficulty as 1 | 2 | 3,
        readBy: d.read_by as string,
      });
    }
  }
  return out.sort(
    (a, b) => a.year - b.year || a.medium.localeCompare(b.medium) || a.number - b.number,
  );
}

/** Every content/papers/<year>.json, checked against the drawings. */
export function readHandPapers(root: string, redraws: Redraw[]): HandQuestion[] {
  const out: HandQuestion[] = [];
  for (const name of readdirSync(root).sort()) {
    if (!name.endsWith('.json')) continue;
    const f = FILE.exec(name);
    if (!f) throw new Error(`unexpected file: ${name}`);
    out.push(
      ...parseYear(Number(f[1]), JSON.parse(readFileSync(join(root, name), 'utf8')), redraws),
    );
  }
  return out;
}

export interface ImportDeps {
  /** The registered question paper for that year and medium, or null. */
  findPaper(year: number, medium: Medium): Promise<string | null>;
  /** The imported question's id, or null when it is not imported yet. */
  findQuestion(year: number, medium: Medium, number: number): Promise<string | null>;
  upload(path: string, png: Uint8Array): Promise<void>;
  remove(paths: string[]): Promise<void>;
  importQuestion(args: {
    questionId: string;
    paperId: string;
    number: number;
    stem: string;
    options: Array<string | { image: string }>;
    diagramPath: string | null;
    answer: number;
    topic: string;
    difficulty: number;
    readBy: string;
  }): Promise<{ created: boolean }>;
  render(svg: string): Uint8Array;
  newId(): string;
}

export type ImportOutcome = 'imported' | 'already_there' | 'no_paper' | 'failed';
export interface ImportResult {
  year: number;
  medium: Medium;
  number: number;
  outcome: ImportOutcome;
  reason?: string;
}

export async function importHand(q: HandQuestion, deps: ImportDeps): Promise<ImportResult> {
  const base = { year: q.year, medium: q.medium, number: q.number };
  const uploaded: string[] = [];
  try {
    const paperId = await deps.findPaper(q.year, q.medium);
    if (!paperId) return { ...base, outcome: 'no_paper' };
    // Checked first, so a question already there costs no upload.
    if (await deps.findQuestion(q.year, q.medium, q.number))
      return { ...base, outcome: 'already_there' };
    const id = deps.newId();
    const store = async (path: string, p: Picture) => {
      await deps.upload(path, deps.render(p.svg));
      uploaded.push(path);
      return path;
    };
    const diagram = q.diagram ? await store(diagramPath(id, q.diagram), q.diagram) : null;
    const options: Array<string | { image: string }> = [];
    for (const [i, o] of q.options.entries()) {
      options.push(typeof o === 'string' ? o : { image: await store(optionPath(id, i + 1, o), o) });
    }
    const { created } = await deps.importQuestion({
      questionId: id,
      paperId,
      number: q.number,
      stem: q.stem,
      options,
      diagramPath: diagram,
      answer: q.answer,
      topic: q.topic,
      difficulty: q.difficulty,
      readBy: q.readBy,
    });
    if (!created) {
      await deps.remove(uploaded);
      return { ...base, outcome: 'already_there' };
    }
    return { ...base, outcome: 'imported' };
  } catch (error) {
    if (uploaded.length) await deps.remove(uploaded).catch(() => {});
    return { ...base, outcome: 'failed', reason: reasonOf(error) };
  }
}

export async function importAll(qs: HandQuestion[], deps: ImportDeps): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (const q of qs) results.push(await importHand(q, deps));
  return results;
}

/** Job summary: counts per year and medium, then each question that needs a look. */
export function importSummary(results: ImportResult[]): string {
  const lines = ['## Hand-read past papers', ''];
  if (results.length === 0) return [...lines, 'No hand-read papers yet.', ''].join('\n');
  lines.push(
    '| Year | Medium | Imported | Already there | No paper registered | Failed |',
    '| --- | --- | --- | --- | --- | --- |',
  );
  const groups = new Map<string, ImportResult[]>();
  for (const r of results) {
    const k = `${r.year} ${r.medium}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  for (const [k, rs] of groups) {
    const [year, medium] = k.split(' ') as [string, Medium];
    const count = (o: ImportOutcome) => rs.filter((r) => r.outcome === o).length;
    lines.push(
      `| ${year} | ${MEDIUM_NAME[medium]} | ${count('imported')} | ${count('already_there')} | ${count('no_paper')} | ${count('failed')} |`,
    );
  }
  const failed = results.filter((r) => r.outcome === 'failed');
  if (failed.length) {
    lines.push('', 'Not imported:');
    for (const r of failed)
      lines.push(`- ${r.year} ${MEDIUM_NAME[r.medium]} Q${r.number}: ${r.reason}`);
  }
  lines.push('');
  return lines.join('\n');
}
