import { expect, test, type Page } from '@playwright/test';
import {
  createUser,
  makeLive,
  questionState,
  reportError,
  reportStatuses,
  seedDrafts,
  totp,
} from './helpers';

// AD-09 · Handle student error reports
// AC1 Reports from ST-21 are listed by question, most reports first.
// AC2 A question with 3 or more open reports is hidden from new sets until reviewed.
// AC3 Fixing it closes all its reports.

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

test('a reviewer works through student reports, most reported first', async ({ page }) => {
  const { year, ids } = await seedDrafts(2);
  await makeLive(ids);
  const [s1, s2, s3] = await Promise.all([
    createUser('student'),
    createUser('student'),
    createUser('student'),
  ]);
  // Q2 gets one report, Q1 gets three (so it is hidden from new sets).
  await reportError(ids[1]!, s1.id, 'unclear_explanation', null);
  await reportError(ids[0]!, s1.id, 'wrong_answer', 'Answer should be (4)');
  await reportError(ids[0]!, s2.id, 'wrong_answer', null);
  await reportError(ids[0]!, s3.id, 'other', 'Option 5 is cut off');
  expect((await questionState(ids[0]!)).status).toBe('in_review');
  expect((await questionState(ids[1]!)).status).toBe('live');

  const reviewer = await createUser('reviewer');
  await signInWithCode(page, reviewer.email, reviewer.password);

  // AC1: grouped by question, most reports first.
  await page.getByLabel('Why').selectOption('student_reports');
  await page.getByLabel('Year').selectOption(String(year));
  const items = page.getByTestId('queue-item');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText(`E2E ${year} கேள்வி 1`);
  const counts = page.getByTestId('queue-reports');
  await expect(counts.first()).toContainText('3');
  await expect(counts.first()).toContainText('Hidden');
  await expect(counts.nth(1)).toHaveText('1');

  // The question shows what the students said, never who they are.
  await items.first().click();
  await expect(page).toHaveURL(new RegExp(`/admin/review/${ids[0]}$`));
  const reports = page.getByTestId('student-reports');
  await expect(reports).toContainText('3 student reports');
  await expect(reports).toContainText('out of new sets');
  await expect(reports).toContainText('Answer should be (4)');
  await expect(reports).toContainText('Option 5 is cut off');
  await expect(reports).not.toContainText(s1.email);

  // AC3: correcting it closes all three reports as fixed and puts it back in sets.
  await page.getByLabel('Correct answer: 4').check();
  await page.getByRole('button', { name: 'Save and approve' }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/review/${ids[1]}$`));
  expect(await reportStatuses(ids[0]!)).toEqual(['fixed', 'fixed', 'fixed']);
  expect((await questionState(ids[0]!)).status).toBe('live');

  // Nothing wrong with Q2: approving it unchanged dismisses its report.
  await expect(page.getByTestId('student-reports')).toContainText('1 student report');
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page).not.toHaveURL(new RegExp(`/admin/review/${ids[1]}$`));
  expect(await reportStatuses(ids[1]!)).toEqual(['dismissed']);

  await page.goto('/admin');
  await expect(page.getByText('Nothing matches these filters.')).toBeVisible();
});
