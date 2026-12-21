/**
 * AD-03 · Digitise past papers: entry point for the "Digitise past papers" workflow.
 *
 *   deno run ... digitise/main.ts --years 2026 [--dry-run]
 *   --years takes one year (2026), a range (2016-2026) or "all" (every registered year).
 *
 * Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (read at run time by the workflow, masked)
 * and ANTHROPIC_API_KEY (a GitHub Actions secret). CLAUDE_MODEL picks the model.
 * Writes a summary to GITHUB_STEP_SUMMARY. Exits 1 if a year failed.
 */
import { createClient } from '@supabase/supabase-js';
import { claudeClient } from './claude.ts';
import { digitiseYear, digitiseYears, type PaperRow, summaryMarkdown } from './digitise.ts';
import { popplerRenderer } from './render.ts';

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    console.error(`Missing ${name}`);
    Deno.exit(2);
  }
  return value;
}

function arg(name: string): string | undefined {
  const i = Deno.args.indexOf(name);
  return i >= 0 ? Deno.args[i + 1] : undefined;
}

const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const model = Deno.env.get('CLAUDE_MODEL') || 'claude-opus-5-5';
const claude = claudeClient({ apiKey: env('ANTHROPIC_API_KEY'), model });
const tmp = await Deno.makeTempDir({ prefix: 'digitise-' });

const { data: paperRows, error: papersError } = await supabase
  .from('past_papers')
  .select('id, year, locale_code, kind, storage_path, duplicate_of, uploaded_at');
if (papersError) throw new Error('papers_query_failed');
const allPapers = (paperRows ?? []) as PaperRow[];

const { data: topicRows, error: topicsError } = await supabase
  .from('topics')
  .select('position, names, in_syllabus, units!inner(position)')
  .eq('in_syllabus', true);
if (topicsError) throw new Error('topics_query_failed');
const topics = new Map<string, string>(
  (topicRows ?? []).map(
    (t: {
      position: number;
      names: { en?: string };
      units: { position: number } | { position: number }[];
    }) => {
      const unit = Array.isArray(t.units) ? t.units[0]! : t.units;
      return [`${unit.position}.${t.position}`, t.names.en ?? ''];
    },
  ),
);

const yearsArg = arg('--years') ?? '';
const registered = [...new Set(allPapers.map((p) => p.year))].sort((a, b) => b - a);
const years =
  yearsArg === 'all'
    ? registered
    : /^\d{4}-\d{4}$/.test(yearsArg)
      ? registered.filter(
          (y) => y >= Number(yearsArg.slice(0, 4)) && y <= Number(yearsArg.slice(5)),
        )
      : /^\d{4}$/.test(yearsArg)
        ? [Number(yearsArg)]
        : [];
if (years.length === 0) {
  console.error('Give --years: 2026, 2016-2026 or all');
  Deno.exit(2);
}

const bucket = supabase.storage.from('question-images');
const reports = await digitiseYears(
  years,
  (year) =>
    digitiseYear(
      year,
      {
        papers: (y) => Promise.resolve(allPapers.filter((p) => p.year === y)),
        async download(path) {
          const { data, error } = await supabase.storage.from('past-papers').download(path);
          if (error || !data) throw new Error('download_failed');
          const file = `${tmp}/${path.replaceAll('/', '_')}`;
          await Deno.writeFile(file, new Uint8Array(await data.arrayBuffer()));
          return file;
        },
        async existingNumbers(paperId) {
          const { data, error } = await supabase
            .from('questions')
            .select('past_paper_number')
            .eq('past_paper_id', paperId);
          if (error) throw new Error('existing_query_failed');
          return new Set(
            (data ?? []).map((r: { past_paper_number: number }) => r.past_paper_number),
          );
        },
        async uploadImage(path, bytes) {
          const { error } = await bucket.upload(path, bytes, {
            contentType: 'image/png',
            upsert: false,
          });
          if (error) throw new Error('upload_failed');
        },
        async removeImages(paths) {
          await bucket.remove(paths);
        },
        async importQuestion(a) {
          const { data, error } = await supabase.rpc('pipeline_import_past_question', {
            p_question_id: a.question_id,
            p_paper_id: a.paper_id,
            p_number: a.number,
            p_stem: a.stem,
            p_options: a.options,
            p_diagram_path: a.diagram_path,
            p_correct_option: a.correct_option,
            p_topic_code: a.topic,
            p_difficulty: a.difficulty,
            p_prompt_version: a.prompt_version,
            p_model: a.model,
            p_run_by: Deno.env.get('GITHUB_ACTOR') ?? 'local',
          });
          if (error) throw new Error(error.message);
          return { created: Boolean((data as { created?: boolean }).created) };
        },
        renderer: popplerRenderer(tmp),
        ask: (content) => claude.ask(content),
        topics,
        newId: () => crypto.randomUUID(),
        model,
      },
      { dryRun: Deno.args.includes('--dry-run') },
    ),
  (r) => console.log(`${r.year}: ${r.status}${r.reason ? ` (${r.reason})` : ''}`),
);

await Deno.remove(tmp, { recursive: true });
const summary = summaryMarkdown(reports, claude.usage);
console.log(summary);
const summaryFile = Deno.env.get('GITHUB_STEP_SUMMARY');
if (summaryFile) await Deno.writeTextFile(summaryFile, summary, { append: true });
if (reports.some((r) => r.status === 'failed')) Deno.exit(1);
