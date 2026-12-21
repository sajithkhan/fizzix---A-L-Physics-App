/**
 * ADR-0038 · Stores the redrawn pictures and makes each one a new version of its question.
 *
 * For each redrawn question: find the imported past-paper question (year, medium, number),
 * render and upload its pictures under hashed names, then call pipeline_redraw_pictures, which
 * makes a new version that waits for review (live questions stay on their approved version).
 * Safe to re-run: stored pictures are kept, and the same drawings make no new version.
 * A question that cannot be redrawn (not imported yet, words where the drawing has a picture)
 * is reported and left as it is; the rest go on.
 */
import { diagramPath, optionPath, type Medium, type Picture, type Redraw } from './layout.ts';

export interface Deps {
  /** The imported question's id, or null when that paper's question is not imported. */
  findQuestion(year: number, medium: Medium, number: number): Promise<string | null>;
  /** Stores a picture; one already stored under the name is kept as it is. */
  upload(path: string, png: Uint8Array): Promise<void>;
  redraw(args: {
    questionId: string;
    diagramPath: string | null;
    optionPaths: Array<string | null> | null;
  }): Promise<{ created: boolean }>;
  render(svg: string): Uint8Array;
}

export type Outcome = 'new_version' | 'unchanged' | 'not_imported' | 'failed';

export interface Result {
  year: number;
  medium: Medium;
  number: number;
  outcome: Outcome;
  reason?: string;
}

/** Database and storage errors are reported by their code only, never with details. */
export function reasonOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return /^[a-z_]{3,40}$/.test(message) ? message : 'error';
}

/** Storage or database trouble, as opposed to a drawing that does not fit its question. */
export function isInfrastructure(reason: string | undefined): boolean {
  return ['question_query_failed', 'upload_failed', 'error', 'png_too_large'].includes(
    reason ?? '',
  );
}

export async function applyRedraw(r: Redraw, deps: Deps): Promise<Result> {
  const base = { year: r.year, medium: r.medium, number: r.number };
  try {
    const id = await deps.findQuestion(r.year, r.medium, r.number);
    if (!id) return { ...base, outcome: 'not_imported' };
    const store = async (path: string, p: Picture) => {
      await deps.upload(path, deps.render(p.svg));
      return path;
    };
    const diagram = r.diagram ? await store(diagramPath(id, r.diagram), r.diagram) : null;
    const options = r.options
      ? await Promise.all(r.options.map((p, i) => (p ? store(optionPath(id, i + 1, p), p) : null)))
      : null;
    const { created } = await deps.redraw({
      questionId: id,
      diagramPath: diagram,
      optionPaths: options,
    });
    return { ...base, outcome: created ? 'new_version' : 'unchanged' };
  } catch (error) {
    return { ...base, outcome: 'failed', reason: reasonOf(error) };
  }
}

export async function applyAll(redraws: Redraw[], deps: Deps): Promise<Result[]> {
  const results: Result[] = [];
  for (const r of redraws) results.push(await applyRedraw(r, deps));
  return results;
}

const MEDIUM_NAME: Record<Medium, string> = { ta: 'Tamil', si: 'Sinhala' };

export function summaryMarkdown(results: Result[]): string {
  const count = (o: Outcome) => results.filter((r) => r.outcome === o).length;
  const lines = [
    '### Redrawn past-paper diagrams',
    '',
    `- New versions waiting for review: ${count('new_version')}`,
    `- Already up to date: ${count('unchanged')}`,
    `- Not imported yet (skipped): ${count('not_imported')}`,
    `- Failed: ${count('failed')}`,
  ];
  const listed = results.filter((r) => r.outcome === 'not_imported' || r.outcome === 'failed');
  if (listed.length > 0) {
    lines.push('', '| Year | Medium | Question | Result |', '| --- | --- | --- | --- |');
    for (const r of listed) {
      lines.push(
        `| ${r.year} | ${MEDIUM_NAME[r.medium]} | ${r.number} | ${r.reason ?? r.outcome} |`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
}
