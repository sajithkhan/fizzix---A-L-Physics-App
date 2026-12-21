/**
 * ADR-0038 · Release step: stores the redrawn past-paper diagrams as new question versions.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... pnpm --filter @fizzix/diagrams apply
 *
 * The staging release reads the service key at run time (masked, never stored). Writes a
 * summary to GITHUB_STEP_SUMMARY. A question whose drawing does not fit the imported question
 * (option_is_text, ...) is a warning for the reviewer to look at; storage or database
 * trouble stops the release (exit 1). A question that is not imported yet is skipped.
 */
import { createClient } from '@supabase/supabase-js';
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAll, isInfrastructure, summaryMarkdown } from './apply.ts';
import { readRedraws } from './layout.ts';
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
const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = supabase.storage.from('question-images');

const results = await applyAll(readRedraws(root), {
  async findQuestion(year, medium, number) {
    const { data, error } = await supabase
      .from('questions')
      .select('id')
      .eq('source', 'past_paper')
      .eq('past_paper_year', year)
      .eq('locale_code', medium)
      .eq('past_paper_number', number)
      .limit(2);
    if (error) throw new Error('question_query_failed');
    if ((data ?? []).length > 1) throw new Error('more_than_one_question');
    return (data?.[0] as { id: string } | undefined)?.id ?? null;
  },
  async upload(path, png) {
    const { error } = await bucket.upload(path, png, { contentType: 'image/png', upsert: false });
    // Same name, same drawing: a picture stored by an earlier release is kept.
    if (error && !/exists|duplicate/i.test(error.message)) throw new Error('upload_failed');
  },
  async redraw({ questionId, diagramPath, optionPaths }) {
    const { data, error } = await supabase.rpc('pipeline_redraw_pictures', {
      p_question_id: questionId,
      p_diagram_path: diagramPath,
      p_option_paths: optionPaths,
      p_run_by: process.env.GITHUB_ACTOR ?? 'local',
    });
    if (error) throw new Error(error.message);
    return { created: Boolean((data as { created?: boolean } | null)?.created) };
  },
  render: renderPng,
});

const summary = summaryMarkdown(results);
console.log(summary);
const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (summaryFile) appendFileSync(summaryFile, summary);
const failed = results.filter((r) => r.outcome === 'failed');
for (const r of failed)
  console.log(`::warning::Redraw ${r.year} ${r.medium} Q${r.number}: ${r.reason}`);
if (failed.some((r) => isInfrastructure(r.reason))) process.exit(1);
