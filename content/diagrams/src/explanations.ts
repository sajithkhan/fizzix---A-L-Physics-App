/**
 * AD-05 · Explanations written by hand, stored without the Claude API (ADR-0042).
 *
 *   content/explanations/<year>.json   for each past-paper question and medium: the theory and
 *                                      key formula, numbered steps, one reason per wrong
 *                                      option and a "what if" for each wrong option
 *
 * The staging release stores each one with pipeline_set_explanation. The database writes it
 * only while the question still has the answer it was written for, and the same text again
 * changes nothing, so the step is safe to re-run.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Medium, MEDIUMS } from './layout.ts';

const SCRIPT: Record<Medium, RegExp> = { ta: /[\u0B80-\u0BFF]/, si: /[\u0D80-\u0DFF]/ };
const FILE = /^((19|20)[0-9]{2})\.json$/;

export interface Explanation {
  theory: string;
  formula?: string;
  steps: string[];
  wrong_options: Record<string, string>;
  what_if?: Record<string, string>;
}

export interface HandExplanation {
  year: number;
  medium: Medium;
  number: number;
  answer: number;
  explanation: Explanation;
  writtenBy: string;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/**
 * Reads and checks one year's file. `answers` (number → answer) comes from that year's
 * content/papers file when there is one: an explanation must be for the official answer.
 * Throws with the place and the reason on the first mistake.
 */
export function parseExplanations(
  year: number,
  data: unknown,
  answers: Map<number, number> | null,
): HandExplanation[] {
  const fail = (where: string, why: string): never => {
    throw new Error(`${year}${where}: ${why}`);
  };
  if (!isObject(data)) fail('', 'not an object');
  const d = data as Json;
  if (d.year !== year) fail('', 'year does not match the file name');
  if (typeof d.written_by !== 'string' || !/^[a-z0-9][a-z0-9 .-]{1,59}$/.test(d.written_by))
    fail('', 'written_by must name who wrote it');
  if (!Array.isArray(d.questions) || d.questions.length === 0) fail('', 'no questions');

  const seen = new Set<number>();
  const out: HandExplanation[] = [];
  for (const q of d.questions as unknown[]) {
    if (!isObject(q)) fail('', 'a question is not an object');
    const { number, answer } = q as Json;
    if (!Number.isInteger(number) || (number as number) < 1 || (number as number) > 60)
      fail('', 'a question number is not 1 to 60');
    const at = ` Q${number}`;
    if (seen.has(number as number)) fail(at, 'appears twice');
    seen.add(number as number);
    if (!Number.isInteger(answer) || (answer as number) < 1 || (answer as number) > 5)
      fail(at, 'answer is not 1 to 5');
    const official = answers?.get(number as number);
    if (answers && official === undefined) fail(at, 'is not in that year’s paper');
    if (official !== undefined && official !== answer)
      fail(at, `answer ${answer} is not the marking scheme’s ${official}`);
    const wrong = [1, 2, 3, 4, 5].filter((n) => n !== answer).map(String);

    let mediums = 0;
    for (const medium of MEDIUMS) {
      const e = (q as Json)[medium];
      if (e === undefined) continue;
      mediums++;
      const here = `${at} ${medium}`;
      if (!isObject(e)) fail(here, 'not an object');
      const x = e as Json;
      const extra = Object.keys(x).filter(
        (k) => !['theory', 'formula', 'steps', 'wrong_options', 'what_if'].includes(k),
      );
      if (extra.length > 0) fail(here, `unknown part ${extra[0]}`);
      if (!isText(x.theory) || x.theory.trim().length < 10) fail(here, 'theory is missing');
      if (x.formula !== undefined && !isText(x.formula)) fail(here, 'formula is empty');
      if (!Array.isArray(x.steps) || x.steps.length < 1 || x.steps.length > 30)
        fail(here, 'needs 1 to 30 steps');
      if (!(x.steps as unknown[]).every(isText)) fail(here, 'a step is empty');
      for (const part of ['wrong_options', 'what_if'] as const) {
        const parts = x[part];
        if (part === 'what_if' && parts === undefined) continue;
        if (!isObject(parts)) fail(here, `${part} is missing`);
        const keys = Object.keys(parts as Json).sort();
        if (part === 'wrong_options' && keys.join() !== wrong.join())
          fail(here, `wrong_options must cover exactly options ${wrong.join(', ')}`);
        if (keys.some((k) => !wrong.includes(k))) fail(here, `${part} names the right answer`);
        if (!Object.values(parts as Json).every(isText)) fail(here, `a ${part} entry is empty`);
      }
      const all = [x.theory, ...(x.steps as string[]), ...Object.values(x.wrong_options as Json)];
      if (!all.some((t) => SCRIPT[medium].test(t as string)))
        fail(here, `is not written in the ${medium === 'ta' ? 'Tamil' : 'Sinhala'} script`);
      out.push({
        year,
        medium,
        number: number as number,
        answer: answer as number,
        explanation: x as unknown as Explanation,
        writtenBy: d.written_by as string,
      });
    }
    if (mediums === 0) fail(at, 'has no medium');
  }
  return out;
}

/** Every year's explanations, checked against that year's hand-read paper when it exists. */
export function readExplanations(dir: string, papersDir: string): HandExplanation[] {
  if (!existsSync(dir)) return [];
  const out: HandExplanation[] = [];
  for (const file of readdirSync(dir).sort()) {
    const match = FILE.exec(file);
    if (!match) continue;
    const year = Number(match[1]);
    const paper = join(papersDir, file);
    let answers: Map<number, number> | null = null;
    if (existsSync(paper)) {
      const p = JSON.parse(readFileSync(paper, 'utf8')) as {
        questions: { number: number; answer: number }[];
      };
      answers = new Map(p.questions.map((q) => [q.number, q.answer]));
    }
    out.push(
      ...parseExplanations(year, JSON.parse(readFileSync(join(dir, file), 'utf8')), answers),
    );
  }
  return out;
}

export type WriteStatus = 'written' | 'unchanged' | 'not_found' | 'answer_differs' | 'failed';
export interface WriteResult {
  year: number;
  medium: Medium;
  number: number;
  status: WriteStatus;
  reason?: string;
}

export async function writeAll(
  items: HandExplanation[],
  set: (item: HandExplanation) => Promise<Exclude<WriteStatus, 'failed'>>,
): Promise<WriteResult[]> {
  const results: WriteResult[] = [];
  for (const item of items) {
    const base = { year: item.year, medium: item.medium, number: item.number };
    try {
      results.push({ ...base, status: await set(item) });
    } catch (error) {
      results.push({ ...base, status: 'failed', reason: (error as Error).message });
    }
  }
  return results;
}

export function writeSummary(results: WriteResult[]): string {
  const count = (s: WriteStatus) => results.filter((r) => r.status === s).length;
  const list = (s: WriteStatus) =>
    results
      .filter((r) => r.status === s)
      .map((r) => `${r.year} ${r.medium} Q${r.number}${r.reason ? ` (${r.reason})` : ''}`)
      .join(', ');
  const lines = [
    '### Hand-written explanations',
    '',
    `- Written: ${count('written')}`,
    `- Already up to date: ${count('unchanged')}`,
    `- Question not imported yet: ${count('not_found')}${count('not_found') ? ` (${list('not_found')})` : ''}`,
    `- Answer changed by a reviewer, not written: ${count('answer_differs')}${count('answer_differs') ? ` (${list('answer_differs')})` : ''}`,
    `- Failed: ${count('failed')}${count('failed') ? ` (${list('failed')})` : ''}`,
  ];
  return lines.join('\n') + '\n';
}

/**
 * AD-15 · names this run's batch of content changes, so an admin can roll the whole run back
 * in one action (ADR-0052). The server honours it only from the service role.
 */
export function batchHeader(
  kind: string,
  runId: string | undefined = process.env.GITHUB_RUN_ID,
  now: number = Date.now(),
): Record<string, string> {
  const run = runId && /^[A-Za-z0-9._-]{1,60}$/.test(runId) ? runId : `local-${now}`;
  return { 'x-fizzix-batch': `${kind}/${run}` };
}
