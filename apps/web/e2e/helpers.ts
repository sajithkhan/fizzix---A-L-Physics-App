import { createHmac, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** RFC 6238 code for a base32 secret, as an authenticator app shows it. */
export function totp(secret: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) {
    const v = alphabet.indexOf(ch);
    if (v >= 0) bits += v.toString(2).padStart(5, '0');
  }
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, '0');
}

export function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is needed for the admin e2e tests');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function createUser(role: 'student' | 'reviewer' | 'admin') {
  const sb = admin();
  const email = `e2e-${role}-${randomUUID().slice(0, 8)}@example.test`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error('user not created');
  if (role !== 'student') {
    const { error: roleError } = await sb.from('profiles').update({ role }).eq('id', data.user.id);
    if (roleError) throw roleError;
  }
  return { id: data.user.id, email, password };
}

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj ' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

/** A registered paper for an unused year, and `count` draft questions from it. */
export async function seedDrafts(count: number) {
  const sb = admin();
  // A year no paper uses yet, so this test's queue holds only its own questions.
  const { data: used } = await sb.from('past_papers').select('year');
  const taken = new Set((used ?? []).map((r: { year: number }) => r.year));
  const year = Array.from({ length: 26 }, (_, i) => 1990 + i).find((y) => !taken.has(y));
  if (!year) throw new Error('no free test year left: reset the local database');
  const paperId = randomUUID();
  const path = `${year}/${paperId}.pdf`;
  const up = await sb.storage
    .from('past-papers')
    .upload(path, PDF, { contentType: 'application/pdf' });
  if (up.error) throw up.error;
  const reg = await sb.rpc('pipeline_register_past_paper', {
    p_id: paperId,
    p_year: year,
    p_medium: 'ta',
    p_kind: 'paper',
    p_path: path,
    p_sha256: randomUUID().replace(/-/g, '').padEnd(64, '0'),
    p_original_name: `${year}_ta_paper1.pdf`,
    p_size_bytes: PDF.length,
    p_run_by: 'e2e',
  });
  if (reg.error) throw reg.error;
  const ids: string[] = [];
  for (let n = 1; n <= count; n++) {
    const id = randomUUID();
    const res = await sb.rpc('pipeline_import_past_question', {
      p_question_id: id,
      p_paper_id: paperId,
      p_number: n,
      p_stem: `E2E ${year} கேள்வி ${n}: பின்வருவனவற்றில் எது சரியானது?`,
      p_options: ['அ', 'ஆ', 'இ', 'ஈ', 'உ'],
      p_diagram_path: null,
      p_correct_option: 3,
      p_topic_code: '1.3',
      p_difficulty: 1,
      p_prompt_version: 'e2e',
      p_model: 'e2e',
      p_run_by: 'e2e',
    });
    if (res.error) throw res.error;
    ids.push(id);
  }
  return { year, paperId, ids };
}

export async function questionState(id: string) {
  const sb = admin();
  const { data } = await sb
    .from('questions')
    .select(
      'status, difficulty, live_version_id, question_versions!question_versions_question_id_fkey(version, stem, question_keys(correct_option))',
    )
    .eq('id', id)
    .single();
  return data as unknown as {
    status: string;
    difficulty: number;
    live_version_id: string | null;
    question_versions: {
      version: number;
      stem: string;
      question_keys: { correct_option: number } | null;
    }[];
  };
}

/** Puts drafts live as they are, as if a reviewer had approved them earlier. */
export async function makeLive(ids: string[]) {
  const sb = admin();
  for (const id of ids) {
    const { data, error } = await sb
      .from('question_versions')
      .select('id')
      .eq('question_id', id)
      .order('version', { ascending: false })
      .limit(1)
      .single();
    if (error) throw error;
    const live = await sb
      .from('questions')
      .update({ status: 'live', live_version_id: (data as { id: string }).id })
      .eq('id', id);
    if (live.error) throw live.error;
    const closed = await sb
      .from('review_items')
      .update({ closed_at: new Date().toISOString(), outcome: 'approved' })
      .eq('question_id', id)
      .is('closed_at', null);
    if (closed.error) throw closed.error;
  }
}

/** A student's ST-21 report on the live version of a question. */
export async function reportError(
  questionId: string,
  userId: string,
  reason: 'wrong_answer' | 'unclear_explanation' | 'other',
  note: string | null,
) {
  const sb = admin();
  const { data, error } = await sb
    .from('questions')
    .select('live_version_id')
    .eq('id', questionId)
    .single();
  if (error) throw error;
  const res = await sb.from('error_reports').insert({
    user_id: userId,
    question_id: questionId,
    version_id: (data as { live_version_id: string }).live_version_id,
    reason,
    note,
  });
  if (res.error) throw res.error;
}

export async function reportStatuses(questionId: string): Promise<string[]> {
  const { data, error } = await admin()
    .from('error_reports')
    .select('status')
    .eq('question_id', questionId);
  if (error) throw error;
  return (data as { status: string }[]).map((r) => r.status).sort();
}

/** A student plays a set of the sample questions, finishes it and sends a challenge. */
export async function challengeToken(): Promise<string> {
  const student = await createUser('student');
  const sb = admin();
  const named = await sb
    .from('profiles')
    .update({ display_name: 'Arjun Kumar' })
    .eq('id', student.id);
  if (named.error) throw named.error;
  const { data: unit } = await sb.from('units').select('id').order('position').limit(1).single();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is needed for this test');
  const me = createClient(url, anonKey, { auth: { persistSession: false } });
  const signIn = await me.auth.signInWithPassword({
    email: student.email,
    password: student.password,
  });
  if (signIn.error) throw signIn.error;
  const set = await me.rpc('get_practice_set', {
    p_unit_id: (unit as { id: string }).id,
    p_size: 3,
  });
  if (set.error) throw set.error;
  for (const item of set.data.items as Array<{ item_id: string }>) {
    const answered = await me.rpc('submit_answer', { p_item_id: item.item_id, p_selected: 1 });
    if (answered.error) throw answered.error;
  }
  const finished = await me.rpc('finish_practice_set', { p_set_id: set.data.set_id });
  if (finished.error) throw finished.error;
  const challenge = await me.rpc('create_challenge', { p_set_id: set.data.set_id });
  if (challenge.error) throw challenge.error;
  return (challenge.data.url as string).split('/c/')[1]!;
}

/** AD-14 · a named student with a Google Play subscription that is on hold. */
export async function studentWithPlayHold() {
  const sb = admin();
  const student = await createUser('student');
  const username = `e2e_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const named = await sb
    .from('profiles')
    .update({ display_name: 'Kavi', username, exam_year: 2027 })
    .eq('id', student.id);
  if (named.error) throw named.error;
  const sub = await sb.from('subscriptions').insert({
    user_id: student.id,
    source: 'play',
    plan: 'monthly',
    status: 'on_hold',
    current_period_end: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    external_ref: `e2e-${randomUUID()}`,
  });
  if (sub.error) throw sub.error;
  return { ...student, username };
}

/** The audit actions written about a student's subscriptions, oldest first. */
export async function subscriptionAudit(userId: string): Promise<string[]> {
  const { data, error } = await admin()
    .from('audit_log')
    .select('action, details')
    .eq('entity', 'subscription')
    .order('id');
  if (error) throw error;
  return (data as { action: string; details: { user_id?: string } }[])
    .filter((r) => r.details.user_id === userId)
    .map((r) => r.action);
}

/** AD-15 · puts drafts live in one named release batch, as a release step would. */
export async function makeLiveInOneBatch(ids: string[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const run = `e2e-${randomUUID().slice(0, 8)}`;
  const sb = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-fizzix-batch': `release/${run}` } },
  });
  for (const id of ids) {
    const { data, error } = await sb
      .from('question_versions')
      .select('id')
      .eq('question_id', id)
      .order('version', { ascending: false })
      .limit(1)
      .single();
    if (error) throw error;
    const live = await sb
      .from('questions')
      .update({ status: 'live', live_version_id: (data as { id: string }).id })
      .eq('id', id);
    if (live.error) throw live.error;
  }
  return run;
}

/** AD-10 · what the pipeline gets for a prompt, and the audit trail of one glossary term. */
export async function promptGlossary(medium: string): Promise<{ concept: string; term: string }[]> {
  const { data, error } = await admin().rpc('pipeline_glossary', {
    p_subject: 'physics',
    p_medium: medium,
  });
  if (error) throw new Error(error.message);
  return data as { concept: string; term: string }[];
}

export async function glossaryAudit(concept: string): Promise<string[]> {
  const { data, error } = await admin()
    .from('audit_log')
    .select('action, details')
    .eq('entity', 'glossary_terms')
    .order('id');
  if (error) throw new Error(error.message);
  return (data as { action: string; details: { concept?: string } }[])
    .filter((a) => a.details.concept === concept)
    .map((a) => a.action);
}

/** ST-61 · a student named "Kavi Raj" plays today's Fizzle and shares it: the link's token. */
export async function fizzleShareToken(pick = 1): Promise<string> {
  const student = await createUser('student');
  const named = await admin()
    .from('profiles')
    .update({ display_name: 'Kavi Raj' })
    .eq('id', student.id);
  if (named.error) throw named.error;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is needed for this test');
  const me = createClient(url, anonKey, { auth: { persistSession: false } });
  const signIn = await me.auth.signInWithPassword({
    email: student.email,
    password: student.password,
  });
  if (signIn.error) throw signIn.error;
  const started = await me.rpc('start_fizzle');
  if (started.error) throw started.error;
  const answered = await me.rpc('answer_fizzle', { p_selected: pick });
  if (answered.error) throw answered.error;
  const shared = await me.rpc('share_fizzle');
  if (shared.error) throw shared.error;
  return (shared.data.url as string).split('/f/')[1]!;
}

/** ST-62 · a new version of a draft, told in a setting and naming `name` in its stem. */
export async function draftNaming(questionId: string, name: string, context = 'sport') {
  const sb = admin();
  const { data: last, error } = await sb
    .from('question_versions')
    .select('version')
    .eq('question_id', questionId)
    .order('version', { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  const inserted = await sb.from('question_versions').insert({
    question_id: questionId,
    version: (last as { version: number }).version + 1,
    stem: `${name} அணியின் மாணவன் ஒருவன் பந்தை மேலே எறிகிறான்.`,
    options: ['அ', 'ஆ', 'இ', 'ஈ', 'உ'],
    context_tag: context,
  });
  if (inserted.error) throw inserted.error;
}

/** ST-62 · the audit actions for one blocked name, oldest first. */
export async function blockedNameAudit(term: string): Promise<string[]> {
  const { data, error } = await admin()
    .from('audit_log')
    .select('action, details, created_at')
    .eq('entity', 'blocked_names')
    .order('created_at');
  if (error) throw error;
  return (data as { action: string; details: { term?: string } }[])
    .filter((a) => a.details.term === term)
    .map((a) => a.action);
}

/** ST-65 · a Premium student (username `username`) creates a squad; its invite code. */
export async function squadCode(name: string, username: string): Promise<string> {
  const student = await createUser('student');
  const sb = admin();
  const named = await sb
    .from('profiles')
    .update({ username, display_name: 'Arjun Secretname' })
    .eq('id', student.id);
  if (named.error) throw named.error;
  const premium = await sb.from('subscriptions').insert({
    user_id: student.id,
    source: 'play',
    plan: 'monthly',
    status: 'active',
    current_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    external_ref: `e2e-${randomUUID()}`,
  });
  if (premium.error) throw premium.error;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is needed for this test');
  const me = createClient(url, anonKey, { auth: { persistSession: false } });
  const signIn = await me.auth.signInWithPassword({
    email: student.email,
    password: student.password,
  });
  if (signIn.error) throw signIn.error;
  const created = await me.rpc('create_squad', { p_name: name, p_school: 'Jaffna Hindu' });
  if (created.error) throw created.error;
  return created.data.squad.code as string;
}
