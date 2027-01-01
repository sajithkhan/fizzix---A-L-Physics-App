import { expect, test } from '@playwright/test';
import { fizzleShareToken } from './helpers';

// ST-61 · Share my Fizzle result: the page a friend without the app opens.
// AC1 It shows the day number, ✅ or ❌, the time and the place; never the question or answer.
// AC2 Its link opens today's Fizzle in the app, or this page on the web (as in GU-01).

test('a friend opens a shared Fizzle: who, the day, the result, and no question or answer', async ({
  page,
}) => {
  const token = await fizzleShareToken();
  await page.goto(`/f/${token}`);

  await expect(page.getByTestId('fizzle-share-title')).toHaveText(/^Kavi played Fizzle Day \d+$/);
  // ST-63: the sender's rank this season.
  await expect(page.getByTestId('fizzle-share-rank')).toHaveText(
    /^(Bronze|Silver|Gold|Diamond|Newton)$/,
  );
  await expect(page.getByTestId('fizzle-share-result')).toHaveText(
    /^(✅ Right in \d+ s|❌ Wrong, in \d+ s)$/,
  );
  await expect(page.getByTestId('fizzle-share-body')).toContainText("Play today's question");
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toHaveAttribute(
    'href',
    'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  );
  await expect(page.getByText('Raj')).toHaveCount(0);
  // No Tamil or Sinhala at all: the question, options and explanation never reach the page.
  await expect(page.locator('main')).not.toContainText(/[\u0B80-\u0BFF\u0D80-\u0DFF]/);
  await expect(page).toHaveTitle('Fizzle');
});

test('a wrong link says so, with the download button', async ({ page }) => {
  await page.goto('/f/AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByTestId('fizzle-share-gone')).toHaveText('This result is not available');
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toBeVisible();
  await page.goto('/f/not-a-token');
  await expect(page.getByTestId('fizzle-share-gone')).toBeVisible();
});
