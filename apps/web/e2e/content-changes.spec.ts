import { expect, test, type Page } from '@playwright/test';
import { createUser, makeLiveInOneBatch, questionState, seedDrafts, totp } from './helpers';

// AD-15 · Version and roll back content
// AC3 A whole batch can be rolled back to its previous versions in one action, logged in the
//     audit log. (AC1 and AC2, immutable versions and the version on each attempt, are covered
//     by the database tests.)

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

test('an admin rolls back a whole release batch in one action', async ({ page }) => {
  const { year, ids } = await seedDrafts(2);
  const run = await makeLiveInOneBatch(ids);
  expect((await questionState(ids[0]!)).status).toBe('live');

  const adminUser = await createUser('admin');
  await signInWithCode(page, adminUser.email, adminUser.password);
  await page.getByTestId('nav-changes').click();
  await expect(page.getByRole('heading', { name: 'Content changes' })).toBeVisible();

  const row = page.getByTestId('change-row').filter({ hasText: `release run ${run}` });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`2 questions · ${year} · Tamil`);

  await row.getByTestId('change-rollback').click();
  await expect(row.getByRole('alertdialog')).toContainText(
    'Put back the 2 changes from before this?',
  );
  await row.getByTestId('change-reason').fill('Went live too early');
  await row.getByTestId('change-rollback-yes').click();

  await expect(page.getByTestId('changes-notice')).toHaveText('Rolled back 2.');
  await expect(row.getByTestId('change-rolled-back')).toBeVisible();
  await expect(row.getByTestId('change-rollback')).toHaveCount(0);
  // The roll back is listed too, and can itself be undone.
  await expect(page.getByTestId('change-row').first()).toContainText('Roll back');

  for (const id of ids) expect((await questionState(id)).status).toBe('draft');

  // The questions wait in the review queue again.
  await page.goto('/admin');
  await page.getByLabel('Why').selectOption('rolled_back');
  await page.getByLabel('Year').selectOption(String(year));
  await expect(page.getByTestId('queue-item')).toHaveCount(2);
});

test('a reviewer cannot see or roll back content changes', async ({ page }) => {
  const reviewer = await createUser('reviewer');
  await signInWithCode(page, reviewer.email, reviewer.password);
  await expect(page.getByTestId('nav-changes')).toHaveCount(0);
  await page.goto('/admin/changes');
  await expect(page.getByTestId('changes-error')).toContainText('Only admins');
});
