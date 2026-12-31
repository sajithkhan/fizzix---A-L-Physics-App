import { expect, test, type Page } from '@playwright/test';
import { createUser, glossaryAudit, promptGlossary, totp } from './helpers';

// AD-10 · Manage languages and glossary
// AC1 The glossary maps each concept to its Tamil and Sinhala exam term. It is fed into every
//     generation prompt (the prompt text itself is covered by pipeline/glossary tests).
// AC2 Questions in one or both mediums, each student sees only their own: covered by the
//     database tests (96_browse_units, 102_similar_question) and the app's medium tests.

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

test('an admin adds, changes and removes an exam term', async ({ page }) => {
  const concept = `electromotive force ${Date.now().toString(36)}`;
  const adminUser = await createUser('admin');
  await signInWithCode(page, adminUser.email, adminUser.password);
  await page.getByTestId('nav-glossary').click();
  await expect(page.getByRole('heading', { name: /Exam terms/ })).toBeVisible();

  // Every medium needs its term.
  await page.getByTestId('glossary-add').click();
  await page.getByTestId('glossary-concept').fill(concept);
  await page.getByTestId('glossary-term-ta').fill('மின்னியக்க விசை');
  await page.getByTestId('glossary-save').click();
  await expect(page.getByTestId('glossary-error')).toHaveText(
    'Write the term for every medium (up to 120 characters each).',
  );

  await page.getByTestId('glossary-term-si').fill('විද්‍යුත් ගාමක බලය');
  await page.getByTestId('glossary-note').fill('A cell, not "voltage"');
  await page.getByTestId('glossary-save').click();
  await expect(page.getByTestId('glossary-notice')).toHaveText('Saved.');

  await page.getByTestId('glossary-search').fill(concept);
  const row = page.getByTestId('glossary-row');
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('glossary-row-ta')).toHaveText('மின்னியக்க விசை');
  await expect(row.getByTestId('glossary-row-si')).toHaveText('විද්‍යුත් ගාමක බලය');

  // The generation pipeline gets the term of the medium it writes in.
  expect(await promptGlossary('si')).toContainEqual({ concept, term: 'විද්‍යුත් ගාමක බලය' });

  // The same concept cannot be added twice.
  await page.getByTestId('glossary-add').click();
  await page.getByTestId('glossary-concept').fill(concept.toUpperCase());
  await page.getByTestId('glossary-term-ta').fill('விசை');
  await page.getByTestId('glossary-term-si').fill('බලය');
  await page.getByTestId('glossary-save').click();
  await expect(page.getByTestId('glossary-error')).toHaveText(
    'This concept is already in the glossary.',
  );
  await page.getByRole('button', { name: 'Cancel' }).click();

  await row.getByTestId('glossary-edit').click();
  await page.getByTestId('glossary-term-ta').fill('மின்னியக்கவிசை');
  await page.getByTestId('glossary-save').click();
  await expect(page.getByTestId('glossary-notice')).toHaveText('Saved.');
  await page.getByTestId('glossary-search').fill(concept);
  await expect(row.getByTestId('glossary-row-ta')).toHaveText('மின்னியக்கவிசை');

  await row.getByTestId('glossary-remove').click();
  await expect(row.getByRole('alertdialog')).toContainText(`Remove "${concept}"`);
  await row.getByTestId('glossary-remove-yes').click();
  await expect(page.getByTestId('glossary-notice')).toHaveText('Removed.');
  expect(await promptGlossary('si')).not.toContainEqual(expect.objectContaining({ concept }));

  expect(await glossaryAudit(concept)).toEqual([
    'glossary.added',
    'glossary.changed',
    'glossary.removed',
  ]);
});

test('a reviewer reads the glossary but cannot change it', async ({ page }) => {
  const reviewer = await createUser('reviewer');
  await signInWithCode(page, reviewer.email, reviewer.password);
  await page.getByTestId('nav-glossary').click();
  await expect(page.getByTestId('glossary-read-only')).toHaveText(
    'Only admins can change the glossary.',
  );
  await expect(page.getByTestId('glossary-add')).toHaveCount(0);
  await expect(page.getByTestId('glossary-edit')).toHaveCount(0);
});
