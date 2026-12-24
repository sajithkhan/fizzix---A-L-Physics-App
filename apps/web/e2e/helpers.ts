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
