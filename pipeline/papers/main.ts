/**
 * AD-02 · Register past papers: entry point for the "Register past papers" workflow.
 *
 *   deno run --allow-env --allow-net --allow-write papers/main.ts [--dry-run]
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the workflow reads the key with the
 * Supabase CLI at run time; it is never stored in the repo). Writes a summary table to
 * GITHUB_STEP_SUMMARY when set. Exits 1 if a file could not be recorded.
 */
import { createClient } from '@supabase/supabase-js';
import { type PaperStore, registerInbox, type Registrar, summaryMarkdown } from './register.ts';

const BUCKET = 'past-papers';

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    console.error(`Missing ${name}`);
    Deno.exit(2);
  }
  return value;
}

const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = supabase.storage.from(BUCKET);

const store: PaperStore = {
  async list() {
    const { data, error } = await bucket.list('inbox', { limit: 1000 });
    if (error) throw new Error('list_failed');
    return data
      .filter((o) => o.id !== null && !o.name.startsWith('.'))
      .map((o) => ({ name: o.name, size: Number(o.metadata?.size ?? 0) }));
  },
  async download(path) {
    const { data, error } = await bucket.download(path);
    if (error || !data) throw new Error('download_failed');
    return new Uint8Array(await data.arrayBuffer());
  },
  async move(from, to) {
    const { error } = await bucket.move(from, to);
    if (error) throw new Error('move_failed');
  },
};

const register: Registrar = async (a) => {
  const { data, error } = await supabase.rpc('pipeline_register_past_paper', {
    p_id: a.id,
    p_year: a.year,
    p_medium: a.medium,
    p_kind: a.kind,
    p_path: a.path,
    p_sha256: a.sha256,
    p_original_name: a.originalName,
    p_size_bytes: a.sizeBytes,
    p_run_by: a.runBy,
  });
  if (error) throw new Error(error.message);
  return data;
};

const colomboYear = Number(
  new Intl.DateTimeFormat('en', { timeZone: 'Asia/Colombo', year: 'numeric' }).format(new Date()),
);

const results = await registerInbox({
  store,
  register,
  newId: () => crypto.randomUUID(),
  year: colomboYear,
  runBy: Deno.env.get('GITHUB_ACTOR') ?? 'local',
  dryRun: Deno.args.includes('--dry-run'),
});

const summary = summaryMarkdown(results);
console.log(summary);
const summaryFile = Deno.env.get('GITHUB_STEP_SUMMARY');
if (summaryFile) await Deno.writeTextFile(summaryFile, summary, { append: true });

if (results.some((r) => r.status === 'failed')) Deno.exit(1);
