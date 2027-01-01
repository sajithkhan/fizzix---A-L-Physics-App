import { expect, test } from '@playwright/test';
import { admin, challengeToken } from './helpers';

// GU-01 · Open a challenge link: the page a friend without the app opens.
// AC1 It shows the sender's first name, "VS", the score and time to beat, the unit and 3 rules.
// AC2 An expired or invalid link shows a friendly message and a download button.

test('a friend opens a challenge: who, the score and time to beat, the unit and the rules', async ({
  page,
}) => {
  const token = await challengeToken();
  await page.goto(`/c/${token}`);

  await expect(page.getByTestId('challenge-title')).toHaveText('Arjun challenged you!');
  // ST-63: the sender's rank this season.
  await expect(page.getByTestId('challenge-rank')).toHaveText(
    /^(Bronze|Silver|Gold|Diamond|Newton)$/,
  );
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
