/**
 * ADR-0042 · Release step: stores the hand-written explanations (content/explanations).
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... pnpm --filter @fizzix/diagrams write-explanations
 *
 * Runs after the past papers are imported and the redrawn diagrams applied, so every version
 * gets its explanation. No Claude API call. Writes a summary to GITHUB_STEP_SUMMARY. A
 * question that is not imported, or whose answer a reviewer changed, is listed and skipped;
 * database trouble stops the release (exit 1).
 */
import { createClient } from '@supabase/supabase-js';
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  batchHeader,
  readExplanations,
  writeAll,
  writeSummary,
  type WriteStatus,
} from './explanations.ts';

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}`);
    process.exit(2);
  }
  return value;
}

const content = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const items = readExplanations(join(content, 'explanations'), join(content, 'papers'));
const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
  // One release run = one batch an admin can roll back (AD-15).
  global: { headers: batchHeader('explanations', process.env.GITHUB_RUN_ID) },
});

const results = await writeAll(items, async (item) => {
  const { data, error } = await supabase.rpc('pipeline_set_explanation', {
    p_year: item.year,
    p_medium: item.medium,
    p_number: item.number,
    p_answer: item.answer,
    p_explanation: item.explanation,
    p_written_by: item.writtenBy,
    p_run_by: process.env.GITHUB_ACTOR ?? 'local',
  });
  if (error) throw new Error(error.message);
  return (data as { status: Exclude<WriteStatus, 'failed'> }).status;
});

const summary = writeSummary(results);
console.log(summary);
const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (summaryFile) appendFileSync(summaryFile, summary);
for (const r of results.filter((x) => x.status === 'answer_differs'))
  console.log(
    `::warning::Explanation ${r.year} ${r.medium} Q${r.number}: the answer was changed in review`,
  );
if (results.some((r) => r.status === 'failed')) process.exit(1);
