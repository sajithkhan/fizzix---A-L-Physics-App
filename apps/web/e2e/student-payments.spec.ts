import { expect, test, type Page } from '@playwright/test';
import { createUser, studentWithPlayHold, subscriptionAudit, totp } from './helpers';

// AD-14 · Keep subscriptions in sync from every source
// AC1 Each record has a source, plan, status and expiry date.
// AC5 I can view a student's payment history and grant Premium by hand for support cases.
// (AC2-AC4, Play notifications, acknowledging and the server deciding Premium, are ST-44/ST-52.)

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

test('an admin finds a student, sees their payments and gives and ends Premium', async ({
  page,
}) => {
  const student = await studentWithPlayHold();
  const adminUser = await createUser('admin');
  await signInWithCode(page, adminUser.email, adminUser.password);

  await page.getByTestId('nav-students').click();
  await expect(page.getByRole('heading', { name: 'Students and payments' })).toBeVisible();

  // Too short a search is stopped before it reaches the server.
  await page.getByTestId('student-query').fill('e2');
  await page.getByTestId('student-search').click();
  await expect(page.getByTestId('payments-error')).toContainText('at least 3 characters');

  await page.getByTestId('student-query').fill(student.username);
  await page.getByTestId('student-search').click();
  const row = page.getByTestId('student-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`Kavi (@${student.username})`);
  await row.click();

  // AC1 + AC5: the history shows the Play record with its source, plan and status.
  await expect(page.getByTestId('payments-plan')).toHaveText('On the free plan now');
  const history = page.getByTestId('history-row');
  await expect(history).toHaveCount(1);
  await expect(history.first()).toContainText('Google Play');
  await expect(history.first()).toContainText('Monthly');
  await expect(history.first()).toContainText('On hold');
  await expect(history.first().getByTestId('grant-end')).toHaveCount(0);

  // A grant needs a reason, then a confirmation.
  await page.getByTestId('grant-days').selectOption('30');
  await page.getByTestId('grant-reason').fill('ok');
  await page.getByTestId('grant').click();
  await page.getByTestId('grant-yes').click();
  await expect(page.getByTestId('payments-error')).toContainText('5 to 200 characters');

  await page.getByTestId('grant-reason').fill('Paid by bank transfer, ref 1234');
  await page.getByTestId('grant').click();
  await expect(page.getByRole('alertdialog')).toContainText(
    `Give 30 days of Premium to Kavi (@${student.username})?`,
  );
  await page.getByTestId('grant-yes').click();
  await expect(page.getByTestId('payments-notice')).toContainText('Premium given until');
  await expect(page.getByTestId('payments-plan')).toHaveText('On Premium now');
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText('By hand');
  await expect(history.first()).toContainText('Paid by bank transfer, ref 1234');

  // Ending the grant puts the student back on the free plan.
  await history.first().getByTestId('grant-end').click();
  await page.getByTestId('grant-end-reason').fill('Payment bounced');
  await page.getByTestId('grant-end-yes').click();
  await expect(page.getByTestId('payments-notice')).toHaveText('The grant has ended.');
  await expect(page.getByTestId('payments-plan')).toHaveText('On the free plan now');
  await expect(history.first()).toContainText('Ended');

  expect(await subscriptionAudit(student.id)).toEqual(['premium_granted', 'premium_grant_ended']);
});

test('a reviewer cannot see students or payments', async ({ page }) => {
  const reviewer = await createUser('reviewer');
  await signInWithCode(page, reviewer.email, reviewer.password);
  await expect(page.getByTestId('nav-students')).toHaveCount(0);

  await page.goto('/admin/students');
  await page.getByTestId('student-query').fill('kavi');
  await page.getByTestId('student-search').click();
  await expect(page.getByTestId('payments-error')).toContainText('Only admins');
});
