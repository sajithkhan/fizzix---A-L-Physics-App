/**
 * ADR-0039 · Release step: imports the past papers read by hand (content/papers) as drafts.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... pnpm --filter @fizzix/diagrams import-papers
 *
 * Runs before "apply" in the staging release. No Claude API call. Writes a summary to
 * GITHUB_STEP_SUMMARY. A question the database refuses (invalid_topic, ...) is a warning;
 * storage or database trouble stops the release (exit 1). A year whose paper is not
 * registered yet is skipped and listed.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isInfrastructure } from './apply.ts';
import { readRedraws } from './layout.ts';
import { importAll, importSummary, PROMPT_VERSION, readHandPapers } from './papers.ts';
import { renderPng } from './render.ts';

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}`);
    process.exit(2);
  }
  return value;
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const questions = readHandPapers(join(root, '..', 'papers'), readRedraws(root));
const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = supabase.storage.from('question-images');

const results = await importAll(questions, {
  async findPaper(year, medium) {
    const { data, error } = await supabase
      .from('past_papers')
      .select('id')
      .eq('year', year)
      .eq('locale_code', medium)
      .eq('kind', 'paper')
      .is('duplicate_of', null)
      .order('uploaded_at')
      .limit(1);
    if (error) throw new Error('paper_query_failed');
    return (data?.[0] as { id: string } | undefined)?.id ?? null;
  },
  async findQuestion(year, medium, number) {
    const { data, error } = await supabase
      .from('questions')
      .select('id')
      .eq('source', 'past_paper')
      .eq('past_paper_year', year)
      .eq('locale_code', medium)
      .eq('past_paper_number', number)
      .limit(1);
    if (error) throw new Error('question_query_failed');
    return (data?.[0] as { id: string } | undefined)?.id ?? null;
  },
  async upload(path, png) {
    const { error } = await bucket.upload(path, png, { contentType: 'image/png', upsert: false });
    if (error) throw new Error('upload_failed');
  },
  async remove(paths) {
    await bucket.remove(paths);
  },
  async importQuestion(a) {
    const { data, error } = await supabase.rpc('pipeline_import_past_question', {
      p_question_id: a.questionId,
      p_paper_id: a.paperId,
      p_number: a.number,
      p_stem: a.stem,
      p_options: a.options,
      p_diagram_path: a.diagramPath,
      p_correct_option: a.answer,
      p_topic_code: a.topic,
      p_difficulty: a.difficulty,
      p_prompt_version: PROMPT_VERSION,
      p_model: a.readBy,
      p_run_by: process.env.GITHUB_ACTOR ?? 'local',
    });
    if (error) throw new Error(error.message);
    return { created: Boolean((data as { created?: boolean } | null)?.created) };
  },
  render: renderPng,
  newId: randomUUID,
});

const summary = importSummary(results);
console.log(summary);
const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (summaryFile) appendFileSync(summaryFile, summary);
const failed = results.filter((r) => r.outcome === 'failed');
for (const r of failed)
  console.log(`::warning::Hand-read ${r.year} ${r.medium} Q${r.number}: ${r.reason}`);
if (failed.some((r) => isInfrastructure(r.reason) || r.reason === 'paper_query_failed'))
  process.exit(1);
