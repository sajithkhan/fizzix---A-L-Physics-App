import { expect, test, type Page } from '@playwright/test';
import { blockedNameAudit, createUser, draftNaming, seedDrafts, totp } from './helpers';

// ST-62 · Questions set in Sri Lankan life
// AC2 Each question carries a context tag; reviewers check the setting on the review page.
// AC3 Questions never name real people, brands or schools.
// (AC1, generating the variants, comes with AD-04; its prompt rules are in pipeline/settings.)

async function signInWithCode(page: Page, email: string, password: string) {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin\/mfa\/setup$/);
  const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
  await page.getByLabel('Code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { name: /Review queue/ })).toBeVisible();
}

test('an admin blocks a name; a question using it shows the setting and cannot be approved', async ({
  page,
}) => {
  const name = `Zephyrmart${Date.now().toString(36)}`;
  const adminUser = await createUser('admin');
  await signInWithCode(page, adminUser.email, adminUser.password);

  await page.getByTestId('nav-names').click();
  await expect(
    page.getByRole('heading', { name: 'Question settings and real names' }),
  ).toBeVisible();
  await expect(page.getByTestId('names-settings')).toContainText('Transport');

  await page.getByTestId('names-add').click();
  await page.getByTestId('names-term').fill('ab');
  await page.getByTestId('names-save').click();
  await expect(page.getByTestId('names-error')).toHaveText(
    'Write a name of 3 to 80 characters, letters and spaces only.',
  );
  await page.getByTestId('names-term').fill(`  ${name} `);
  await page.getByTestId('names-kind').selectOption('brand');
  await page.getByTestId('names-save').click();
  await expect(page.getByTestId('names-notice')).toHaveText('Saved.');
  const row = page.getByTestId('names-row').filter({ hasText: name });
  await expect(row).toContainText('Brand');

  const { ids } = await seedDrafts(1);
  await draftNaming(ids[0]!, name);
  await page.goto(`/admin/review/${ids[0]}`);
  await expect(page.getByTestId('review-setting')).toContainText('Setting: Sport');
  await expect(page.getByTestId('review-blocked-names')).toContainText(
    `Names a real person, brand or school: ${name}`,
  );
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeDisabled();

  await page.goto('/admin/names');
  await row.getByTestId('names-remove').click();
  await row.getByTestId('names-remove-yes').click();
  await expect(page.getByTestId('names-notice')).toHaveText('Removed.');
  expect(await blockedNameAudit(name)).toEqual(['blocked_name.added', 'blocked_name.removed']);
});

test('a reviewer reads the list but cannot change it', async ({ page }) => {
  const reviewer = await createUser('reviewer');
  await signInWithCode(page, reviewer.email, reviewer.password);
  await page.getByTestId('nav-names').click();
  await expect(page.getByTestId('names-read-only')).toHaveText('Only admins can change this list.');
  await expect(page.getByTestId('names-add')).toHaveCount(0);
});

// ST-64 · squad names are checked for rude words: admins keep them on the same list.
test('an admin adds a rude word to the list', async ({ page }) => {
  const word = `zonkword${Date.now().toString(36)}`;
  const adminUser = await createUser('admin');
  await signInWithCode(page, adminUser.email, adminUser.password);
  await page.getByTestId('nav-names').click();
  // A starting list of rude words is already there.
  await expect(page.getByTestId('names-row').filter({ hasText: 'bastard' })).toContainText(
    'Rude word',
  );

  await page.getByTestId('names-add').click();
  await page.getByTestId('names-term').fill(word);
  await page.getByTestId('names-kind').selectOption('word');
  await page.getByTestId('names-save').click();
  await expect(page.getByTestId('names-notice')).toHaveText('Saved.');
  const row = page.getByTestId('names-row').filter({ hasText: word });
  await expect(row).toContainText('Rude word');
  await row.getByTestId('names-remove').click();
  await row.getByTestId('names-remove-yes').click();
  await expect(page.getByTestId('names-notice')).toHaveText('Removed.');
});
