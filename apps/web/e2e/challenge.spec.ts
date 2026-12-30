import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { admin, createUser } from './helpers';

// GU-01 · Open a challenge link: the page a friend without the app opens.
// AC1 It shows the sender's first name, "VS", the score and time to beat, the unit and 3 rules.
// AC2 An expired or invalid link shows a friendly message and a download button.

/** A student plays a set of the sample questions, finishes it and sends a challenge. */
async function challengeToken(): Promise<string> {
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

test('a friend opens a challenge: who, the score and time to beat, the unit and the rules', async ({
  page,
}) => {
  const token = await challengeToken();
  await page.goto(`/c/${token}`);

  await expect(page.getByTestId('challenge-title')).toHaveText('Arjun challenged you!');
  await expect(page.getByTestId('challenge')).toContainText('VS');
  await expect(page.getByTestId('challenge-score')).toHaveText(/^[0-3] \/ 3$/);
  await expect(page.getByTestId('challenge-time')).toHaveText(/^in \d+:\d\d$/);
  // The unit name is learning content, in the medium (Tamil by default).
  await expect(page.getByTestId('challenge-unit')).toHaveText(/[\u0B80-\u0BFF]/);
  await expect(page.getByTestId('challenge-rules').locator('li')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toHaveAttribute(
    'href',
    'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  );
  // First name only: no surname, and no questions or answers on the page.
  await expect(page.getByText('Kumar')).toHaveCount(0);
  await expect(page.getByText(/correct answer|சரியான விடை/i)).toHaveCount(0);
  await expect(page).toHaveTitle('Challenge');
});

test('an expired or wrong link says so, with the download button', async ({ page }) => {
  const token = await challengeToken();
  const expired = await admin()
    .from('challenges')
    .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
    .eq('token', token);
  if (expired.error) throw expired.error;

  await page.goto(`/c/${token}`);
  await expect(page.getByTestId('challenge-gone')).toHaveText('This challenge is not available');
  await expect(page.getByTestId('challenge-gone-body')).toHaveText(/expired/);
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toBeVisible();

  await page.goto('/c/AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByTestId('challenge-gone-body')).toHaveText(/wrong or incomplete/);
  await page.goto('/c/not-a-token');
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toBeVisible();
});
