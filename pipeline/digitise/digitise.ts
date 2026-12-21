/**
 * AD-03 · Digitise one year of past papers (ADR-0036).
 *
 *   marking scheme  → the Paper I answer key (page by page, until 50 answers)
 *   each medium     → every MCQ: text, five options, diagram and picture-option boxes
 *   one medium      → topic and difficulty for each number (the same question in both)
 *   each question   → crop its pictures, store them, import it as a DRAFT
 *
 * Nothing reaches students here: AD-07 checks and AD-08 review come first. Anything doubtful
 * (a disputed answer, four options, the wrong script) is reported and left out, never guessed.
 * Re-running skips the questions already imported, before any picture is cut.
 * Storage, the database, the renderer and the model are passed in, so this is tested offline.
 */
import { type Block, imageBlock } from './claude.ts';
import { ANSWER_KEY_PROMPT, EXTRACT_PROMPT, TAG_PROMPT } from './prompts.ts';
import { boxToRect, type Renderer } from './render.ts';
import {
  AnswerKeyReply,
  type Box,
  type KeyEntry,
  PageReply,
  type ReadQuestion,
  TagReply,
} from './schema.ts';

export const QUESTIONS_PER_PAPER = 50;
export const CROP_DPI = 200;
export const MAX_PAPER_PAGES = 24;
export const MAX_KEY_PAGES = 16;

export type Medium = 'ta' | 'si';

export interface PaperRow {
  id: string;
  year: number;
  locale_code: Medium | null;
  kind: 'paper' | 'answers';
  storage_path: string;
  duplicate_of: string | null;
  uploaded_at: string;
}

export interface ImportArgs {
  question_id: string;
  paper_id: string;
  number: number;
  stem: string;
  options: Array<string | { image: string }>;
  diagram_path: string | null;
  correct_option: number;
  topic: string;
  difficulty: 1 | 2 | 3;
  prompt_version: string;
  model: string;
}

export interface Deps {
  papers(year: number): Promise<PaperRow[]>;
  /** Downloads a stored paper; returns the local file. */
  download(storagePath: string): Promise<string>;
  existingNumbers(paperId: string): Promise<Set<number>>;
  uploadImage(path: string, bytes: Uint8Array): Promise<void>;
  removeImages(paths: string[]): Promise<void>;
  importQuestion(args: ImportArgs): Promise<{ created: boolean }>;
  renderer: Renderer;
  ask(content: Block[]): Promise<unknown>;
  /** Syllabus topics, code ("2.3") → English name. */
  topics: Map<string, string>;
  newId(): string;
  model: string;
}

export type Problem = { number?: number; page?: number; reason: string };

export interface MediumReport {
  found: number;
  imported: number;
  ready: number;
  alreadyThere: number;
  problems: Problem[];
}

export interface YearReport {
  year: number;
  status: 'done' | 'skipped' | 'failed';
  reason?: string;
  answers: number;
  disputed: number[];
  media: Partial<Record<Medium, MediumReport>>;
}

const SCRIPT: Record<Medium, RegExp> = { ta: /[\u0B80-\u0BFF]/, si: /[\u0D80-\u0DFF]/ };
const MEDIUM_NAME: Record<Medium, 'Tamil' | 'Sinhala'> = { ta: 'Tamil', si: 'Sinhala' };

type Placed = { page: number; box: Box };
export interface Gathered {
  number: number;
  stem: string;
  options: Array<{ text: string } | { figure: Placed }>;
  diagram: Placed | null;
  continues: boolean;
}

/** The first upload of each kind (duplicates are flagged by AD-02 and ignored here). */
export function pickPapers(rows: PaperRow[]) {
  const first = (kind: 'paper' | 'answers', medium: Medium | null) =>
    rows
      .filter(
        (r) =>
          r.kind === kind &&
          r.duplicate_of === null &&
          (kind === 'answers' || r.locale_code === medium),
      )
      .sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at))[0];
  return { answers: first('answers', null), ta: first('paper', 'ta'), si: first('paper', 'si') };
}

/** Joins a question's parts read on consecutive pages. */
export function gather(into: Map<number, Gathered>, read: ReadQuestion, page: number): void {
  const options = read.options.map((o) =>
    'text' in o ? { text: o.text } : { figure: { page, box: o.figure } },
  );
  const prev = into.get(read.number);
  if (!prev) {
    into.set(read.number, {
      number: read.number,
      stem: read.stem.trim(),
      options,
      diagram: read.diagram ? { page, box: read.diagram } : null,
      continues: read.continues ?? false,
    });
    return;
  }
  const more = read.stem.trim();
  if (more) prev.stem = prev.stem ? `${prev.stem}\n${more}` : more;
  prev.options = [...prev.options, ...options].slice(0, 5);
  prev.diagram ??= read.diagram ? { page, box: read.diagram } : null;
  prev.continues = read.continues ?? false;
}

/** Single answer, or why it cannot be used. */
export function keyAnswer(entry: KeyEntry | undefined): number | 'no_answer' | 'disputed_answer' {
  if (entry === undefined) return 'no_answer';
  if (typeof entry === 'number') return entry;
  if (Array.isArray(entry)) return entry.length === 1 ? entry[0]! : 'disputed_answer';
  return 'disputed_answer';
}

async function readAnswerKey(deps: Deps, pdf: string): Promise<Map<number, KeyEntry>> {
  const answers = new Map<number, KeyEntry>();
  const pages = Math.min(await deps.renderer.pageCount(pdf), MAX_KEY_PAGES);
  for (let page = 1; page <= pages && answers.size < QUESTIONS_PER_PAPER; page++) {
    const image = imageBlock(await deps.renderer.modelImage(pdf, page), 'image/jpeg');
    const reply = AnswerKeyReply.safeParse(
      await safeAsk(deps, [image, { type: 'text', text: ANSWER_KEY_PROMPT.text }]),
    );
    if (!reply.success || !reply.data.found) continue;
    for (const [n, a] of Object.entries(reply.data.answers)) {
      const num = Number(n);
      if (num >= 1 && num <= QUESTIONS_PER_PAPER && !answers.has(num)) answers.set(num, a);
    }
  }
  return answers;
}

async function safeAsk(deps: Deps, content: Block[]): Promise<unknown> {
  try {
    return await deps.ask(content);
  } catch (e) {
    // An HTTP failure after retries stops the run; a reply that is not JSON skips the page.
    if (e instanceof SyntaxError || (e instanceof Error && e.message === 'no_json')) return null;
    throw e;
  }
}

async function readQuestions(deps: Deps, pdf: string, medium: Medium, problems: Problem[]) {
  const found = new Map<number, Gathered>();
  const pages = Math.min(await deps.renderer.pageCount(pdf), MAX_PAPER_PAGES);
  let last: Gathered | undefined;
  for (let page = 1; page <= pages; page++) {
    const image = imageBlock(await deps.renderer.modelImage(pdf, page), 'image/jpeg');
    const reply = PageReply.safeParse(
      await safeAsk(deps, [
        image,
        { type: 'text', text: EXTRACT_PROMPT.text(MEDIUM_NAME[medium]) },
      ]),
    );
    if (!reply.success) {
      problems.push({ page, reason: 'page_not_read' });
      continue;
    }
    if (reply.data.page === 'other' && found.size > 0) break;
    if (reply.data.page !== 'mcq') continue;
    for (const q of reply.data.questions) {
      gather(found, q, page);
      last = found.get(q.number);
    }
    if (found.size >= QUESTIONS_PER_PAPER && !last?.continues) break;
  }
  return found;
}

async function tagQuestions(
  deps: Deps,
  questions: Map<number, Gathered>,
): Promise<Map<number, { topic: string; difficulty: 1 | 2 | 3 }>> {
  const tags = new Map<number, { topic: string; difficulty: 1 | 2 | 3 }>();
  if (questions.size === 0) return tags;
  const topics = [...deps.topics].map(([code, name]) => `${code}: ${name}`).join('\n');
  const list = [...questions.values()]
    .sort((a, b) => a.number - b.number)
    .map((q) => {
      const opts = q.options
        .map((o, i) => `(${i + 1}) ${'text' in o ? o.text : '[drawing]'}`)
        .join('  ');
      return `${q.number}. ${q.stem}${q.diagram ? ' [has a diagram]' : ''}\n   ${opts}`;
    })
    .join('\n');
  const reply = TagReply.safeParse(
    await safeAsk(deps, [{ type: 'text', text: TAG_PROMPT.text(topics, list) }]),
  );
  if (!reply.success) return tags;
  for (const t of reply.data.tags) {
    if (deps.topics.has(t.topic)) tags.set(t.number, { topic: t.topic, difficulty: t.difficulty });
  }
  return tags;
}

async function importOne(
  deps: Deps,
  pdf: string,
  paper: PaperRow,
  q: Gathered,
  answer: number,
  tag: { topic: string; difficulty: 1 | 2 | 3 },
): Promise<'imported' | 'already_there'> {
  const id = deps.newId();
  const uploaded: string[] = [];
  const cut = async (placed: Placed, name: string) => {
    const size = await deps.renderer.pageSize(pdf, placed.page);
    const bytes = await deps.renderer.crop(
      pdf,
      placed.page,
      CROP_DPI,
      boxToRect(placed.box, size, CROP_DPI),
    );
    const path = `${id}/${name}.png`;
    await deps.uploadImage(path, bytes);
    uploaded.push(path);
    return path;
  };
  try {
    const diagramPath = q.diagram ? await cut(q.diagram, 'diagram') : null;
    const options: Array<string | { image: string }> = [];
    for (const [i, o] of q.options.entries()) {
      options.push('text' in o ? o.text : { image: await cut(o.figure, `option-${i + 1}`) });
    }
    const res = await deps.importQuestion({
      question_id: id,
      paper_id: paper.id,
      number: q.number,
      stem: q.stem,
      options,
      diagram_path: diagramPath,
      correct_option: answer,
      topic: tag.topic,
      difficulty: tag.difficulty,
      prompt_version: EXTRACT_PROMPT.version,
      model: deps.model,
    });
    if (!res.created) {
      await deps.removeImages(uploaded);
      return 'already_there';
    }
    return 'imported';
  } catch (e) {
    if (uploaded.length) await deps.removeImages(uploaded).catch(() => {});
    throw e;
  }
}

const KNOWN = /^(invalid_[a-z_]+|paper_not_found|file_not_found|id_in_use)$/;
const code = (e: unknown) =>
  e instanceof Error && KNOWN.test(e.message) ? e.message : 'import_failed';

export async function digitiseYear(
  year: number,
  deps: Deps,
  opts: { dryRun?: boolean } = {},
): Promise<YearReport> {
  const report: YearReport = { year, status: 'done', answers: 0, disputed: [], media: {} };
  const papers = pickPapers(await deps.papers(year));
  if (!papers.answers) return { ...report, status: 'failed', reason: 'no_marking_scheme' };
  const media = (['ta', 'si'] as const).filter((m) => papers[m]);
  if (media.length === 0) return { ...report, status: 'failed', reason: 'no_question_paper' };

  const existing = new Map<Medium, Set<number>>();
  for (const m of media) existing.set(m, await deps.existingNumbers(papers[m]!.id));
  if (media.every((m) => existing.get(m)!.size >= QUESTIONS_PER_PAPER)) {
    return { ...report, status: 'skipped', reason: 'already_digitised' };
  }

  const key = await readAnswerKey(deps, await deps.download(papers.answers.storage_path));
  report.answers = key.size;
  report.disputed = [...key]
    .filter(([, a]) => keyAnswer(a) === 'disputed_answer')
    .map(([n]) => n)
    .sort((a, b) => a - b);
  if (key.size === 0) return { ...report, status: 'failed', reason: 'answer_key_not_found' };

  const read = new Map<
    Medium,
    { pdf: string; questions: Map<number, Gathered>; problems: Problem[] }
  >();
  for (const m of media) {
    const pdf = await deps.download(papers[m]!.storage_path);
    const problems: Problem[] = [];
    read.set(m, { pdf, questions: await readQuestions(deps, pdf, m, problems), problems });
  }
  // Tag from one medium; the same number is the same question in both.
  const tagSource = read.get('ta')?.questions.size ? read.get('ta')! : read.get(media[0]!)!;
  const tags = await tagQuestions(deps, tagSource.questions);

  for (const m of media) {
    const { pdf, questions, problems } = read.get(m)!;
    const paper = papers[m]!;
    const r: MediumReport = {
      found: questions.size,
      imported: 0,
      ready: 0,
      alreadyThere: 0,
      problems,
    };
    report.media[m] = r;
    for (let n = 1; n <= QUESTIONS_PER_PAPER; n++) {
      if (existing.get(m)!.has(n)) {
        r.alreadyThere++;
        continue;
      }
      const q = questions.get(n);
      const answer = keyAnswer(key.get(n));
      const tag = tags.get(n);
      const reason = !q
        ? 'not_found'
        : typeof answer !== 'number'
          ? answer
          : q.options.length !== 5
            ? 'options_not_5'
            : q.stem.length < 5
              ? 'no_stem'
              : !SCRIPT[m].test(q.stem)
                ? 'wrong_script'
                : !tag
                  ? 'no_topic'
                  : null;
      if (reason) {
        problems.push({ number: n, reason });
        continue;
      }
      if (opts.dryRun) {
        r.ready++;
        continue;
      }
      try {
        const done = await importOne(deps, pdf, paper, q!, answer as number, tag!);
        if (done === 'imported') r.imported++;
        else r.alreadyThere++;
      } catch (e) {
        problems.push({ number: n, reason: code(e) });
      }
    }
  }
  return report;
}

/**
 * Every year in turn. A year that fails is reported with the reason and the next one still
 * runs, so one bad scan does not hide the others' results. Errors that will fail every year
 * (a refused key, no credit) stop the rest, which are reported as not run.
 */
export async function digitiseYears(
  years: number[],
  run: (year: number) => Promise<YearReport>,
  onYear: (r: YearReport) => void = () => {},
): Promise<YearReport[]> {
  const reports: YearReport[] = [];
  let stopped: string | null = null;
  for (const year of years) {
    let report: YearReport;
    if (stopped) {
      report = {
        year,
        status: 'failed',
        reason: `not run (${stopped})`,
        answers: 0,
        disputed: [],
        media: {},
      };
    } else {
      try {
        report = await run(year);
      } catch (e) {
        const reason = e instanceof Error ? e.message : 'failed';
        report = { year, status: 'failed', reason, answers: 0, disputed: [], media: {} };
        if (/claude_http_(401|403)|credit balance/i.test(reason)) stopped = reason.split(':')[0]!;
      }
    }
    reports.push(report);
    onYear(report);
  }
  return reports;
}

const REASON_TEXT: Record<string, string> = {
  not_found: 'not found in the paper',
  no_answer: 'no answer in the marking scheme',
  disputed_answer: 'the scheme accepts several answers',
  options_not_5: 'not five options read',
  no_stem: 'question text not read',
  wrong_script: 'text not in the paper’s script',
  no_topic: 'no topic chosen',
  page_not_read: 'page could not be read',
};

/** Job summary: one block per year. No secrets, no personal data. */
export function summaryMarkdown(
  reports: YearReport[],
  usage: { input_tokens: number; output_tokens: number },
): string {
  const lines = ['## Digitise past papers', ''];
  for (const y of reports) {
    if (y.status !== 'done') {
      lines.push(
        `### ${y.year}: ${y.status === 'skipped' ? 'already done' : 'not done'} (${y.reason})`,
        '',
      );
      continue;
    }
    lines.push(
      `### ${y.year}`,
      '',
      `Answer key: ${y.answers} of ${QUESTIONS_PER_PAPER} read` +
        (y.disputed.length ? `, several answers accepted for ${y.disputed.join(', ')}` : ''),
      '',
    );
    lines.push(
      '| Medium | Found | Imported | Ready (dry run) | Already there | Left out |',
      '| --- | --- | --- | --- | --- | --- |',
    );
    for (const m of ['ta', 'si'] as const) {
      const r = y.media[m];
      if (!r) continue;
      const left = r.problems.filter((p) => p.number !== undefined).length;
      lines.push(
        `| ${MEDIUM_NAME[m]} | ${r.found} | ${r.imported} | ${r.ready} | ${r.alreadyThere} | ${left} |`,
      );
    }
    for (const m of ['ta', 'si'] as const) {
      const problems = y.media[m]?.problems ?? [];
      if (!problems.length) continue;
      lines.push('', `${MEDIUM_NAME[m]}:`);
      for (const p of problems) {
        const where = p.number !== undefined ? `Q${p.number}` : `page ${p.page}`;
        lines.push(`- ${where}: ${REASON_TEXT[p.reason] ?? p.reason}`);
      }
    }
    lines.push('');
  }
  lines.push(`Model tokens: ${usage.input_tokens} in, ${usage.output_tokens} out.`, '');
  return lines.join('\n');
}
