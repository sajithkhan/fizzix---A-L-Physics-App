import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { admin, createUser } from './helpers';

// ST-33 · Share the paper on WhatsApp: the page a friend opens from the link.
// AC2 The shared paper has questions only, no answers. It carries the app name and download link.
// AC3 A friend opening the link sees the questions and is told answers and explanations are in
//     the app.

/** A Premium student makes a paper from the sample questions and shares it; the token. */
async function sharedPaperToken(): Promise<string> {
  const student = await createUser('student');
  const sb = admin();
  const sub = await sb.from('subscriptions').insert({
    user_id: student.id,
    source: 'play',
    plan: 'monthly',
    status: 'active',
    current_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    external_ref: `e2e-${student.id}`,
  });
  if (sub.error) throw sub.error;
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
  const made = await me.rpc('create_model_paper', {
    p_units: [{ unit_id: (unit as { id: string }).id, count: 5 }],
  });
  if (made.error) throw made.error;
  const share = await me.rpc('create_paper_share', { p_set_id: made.data.set_id });
  if (share.error) throw share.error;
  return (share.data.url as string).split('/p/')[1]!;
}

test('a friend opens a shared paper: questions only, and where to get the app', async ({
  page,
}) => {
  const token = await sharedPaperToken();
  await page.goto(`/p/${token}`);

  await expect(page.getByTestId('shared-paper')).toBeVisible();
  await expect(page.getByTestId('shared-title')).toHaveText('Fizzix model paper');
  await expect(page.getByTestId('shared-meta')).toHaveText(/^\d+ MCQs · \d+ min$/);
  // The questions are in the student's medium (Tamil by default). Other tests may have made
  // their own questions live, so check the script rather than a particular question.
  await expect(page.getByTestId('shared-q-1')).toContainText(/[\u0B80-\u0BFF]/);
  await expect(page.getByTestId('shared-q-5')).toBeVisible();
  await expect(page.getByTestId('shared-q-1').locator('ol > li')).toHaveCount(5);

  await expect(page.getByTestId('shared-app')).toContainText(
    'Answers and explanations are in the Fizzix app.',
  );
  await expect(
    page.getByTestId('shared-app').getByRole('link', { name: 'Get Fizzix' }),
  ).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=lk.fizzix.app');
  // No answers: nothing marks a right option, and the page says nothing about explanations
  // beyond pointing to the app.
  await expect(page.getByText(/correct answer|சரியான விடை/i)).toHaveCount(0);
  await expect(page).toHaveTitle('Model paper');
});

test('a wrong link says the paper is not available', async ({ page }) => {
  await page.goto('/p/AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByTestId('shared-gone')).toHaveText('This paper is not available');
  await page.goto('/p/not-a-token');
  await expect(page.getByTestId('shared-gone')).toBeVisible();
});
