import { expect, test, type Page } from '@playwright/test';
import { createUser, questionState, seedDrafts, totp } from './helpers';

// AD-08 · Review queue
// AC1 Each item shows the question, its answer, the explanation and why it is here (and its scan).
// AC2 Approve, edit and approve, or reject. Only approved items reach students.
// Plus: only reviewers, only after two-step sign-in.

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a student cannot open the review panel', async ({ page }) => {
  const student = await createUser('student');
  await signIn(page, student.email, student.password);
  await expect(page).toHaveURL(/\/admin\/forbidden$/);
  await expect(page.getByRole('heading', { name: 'No access' })).toBeVisible();
});

test('a reviewer sets up two-step sign-in, then approves, corrects and rejects', async ({
  page,
}) => {
  const { year, ids } = await seedDrafts(3);
  const reviewer = await createUser('reviewer');

  // Two-step sign-in is required before the queue opens.
  await signIn(page, reviewer.email, reviewer.password);
  await expect(page).toHaveURL(/\/admin\/mfa\/setup$/);
  const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
  await page.getByLabel('Code').fill('000000');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText(
    'That code did not work',
  );
  await page.getByLabel('Code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { name: /Review queue/ })).toBeVisible();

  // AC1: the queue, filtered to this paper's year.
  await page.getByLabel('Year').selectOption(String(year));
  const items = page.getByTestId('queue-item');
  await expect(items).toHaveCount(3);
  // Approving all at once is for admins only.
  await expect(page.getByRole('button', { name: /Approve all/ })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'New from past paper' }).first()).toBeVisible();

  // Question 1: approve as it is.
  await items.first().click();
  await expect(page).toHaveURL(new RegExp(`/admin/review/${ids[0]}$`));
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue(
    new RegExp(`E2E ${year} கேள்வி 1`),
  );
  await expect(page.getByTitle('Question paper')).toBeVisible();
  await expect(page.getByText('No explanation yet')).toBeVisible();
  await expect(page.getByLabel('Correct answer: 3')).toBeChecked();
  await page.getByRole('button', { name: 'Approve' }).click();

  // It moves on to the next question in the queue.
  await expect(page).toHaveURL(new RegExp(`/admin/review/${ids[1]}$`));
  expect((await questionState(ids[0]!)).status).toBe('live');

  // Question 2: correct the answer, an option and the level, then save and approve.
  await page.getByLabel('Correct answer: 4').check();
  await page.getByLabel('Option (5)').fill('ஊ');
  await page.getByLabel('Level').selectOption('2');
  await expect(page.getByText('You have unsaved changes.')).toBeVisible();
  await page.getByRole('button', { name: 'Save and approve' }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/review/${ids[2]}$`));
  const corrected = await questionState(ids[1]!);
  expect(corrected.status).toBe('live');
  expect(corrected.difficulty).toBe(2);
  const v2 = corrected.question_versions.find((v) => v.version === 2);
  expect(v2?.question_keys?.correct_option).toBe(4);

  // Question 3: reject, with a reason.
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByRole('button', { name: 'Reject question' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('Write a reason');
  await page.getByLabel('Why reject?').fill('Diagram missing from the scan');
  await page.getByRole('button', { name: 'Reject question' }).click();
  await expect(page).not.toHaveURL(new RegExp(`/admin/review/${ids[2]}$`));
  const rejected = await questionState(ids[2]!);
  expect(rejected.status).toBe('rejected');
  expect(rejected.live_version_id).toBeNull();

  // This paper's queue is now empty.
  await page.goto('/admin');
  await page.getByLabel('Year').selectOption(String(year));
  await expect(page.getByText('Nothing matches these filters.')).toBeVisible();

  // Next sign-in asks for the code again.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, reviewer.email, reviewer.password);
  await expect(page).toHaveURL(/\/admin\/mfa$/);
});

test('an admin approves a whole paper at once', async ({ page }) => {
  const { year, ids } = await seedDrafts(3);
  const owner = await createUser('admin');

  await signIn(page, owner.email, owner.password);
  await expect(page).toHaveURL(/\/admin\/mfa\/setup$/);
  const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
  await page.getByLabel('Code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { name: /Review queue/ })).toBeVisible();

  await page.getByLabel('Year').selectOption(String(year));
  await expect(page.getByTestId('queue-item')).toHaveCount(3);

  // It asks first, and Cancel changes nothing.
  await page.getByRole('button', { name: 'Approve all 3' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Approve all 3 questions');
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect((await questionState(ids[0]!)).status).toBe('draft');

  await page.getByRole('button', { name: 'Approve all 3' }).click();
  await page.getByRole('button', { name: 'Yes, approve 3' }).click();
  await expect(page.getByRole('status')).toContainText('Approved 3');
  await expect(page.getByText('Nothing matches these filters.')).toBeVisible();
  for (const id of ids) expect((await questionState(id)).status).toBe('live');
});
