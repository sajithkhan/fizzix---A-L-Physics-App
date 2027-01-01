import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { squadCode } from './helpers';

// ST-65 · Join a squad: the page a friend without the app opens from an invite link.
// AC1 The link shows the squad name, the captain's username and the member count.

test('a friend opens a squad invite: name, captain, members and the code', async ({ page }) => {
  const username = `cap_${randomUUID().slice(0, 8)}`;
  const code = await squadCode('Physics Pandas', username);
  await page.goto(`/s/${code}`);

  await expect(page.getByTestId('squad-invite-title')).toHaveText('Join Physics Pandas');
  await expect(page.getByTestId('squad-invite-school')).toHaveText('Jaffna Hindu');
  await expect(page.getByTestId('squad-invite-meta')).toHaveText(`Captain: ${username} · 1 member`);
  await expect(page.getByTestId('squad-invite-code')).toHaveText(
    `Squad code ${code.slice(0, 3)}-${code.slice(3)}`,
  );
  await expect(page.getByTestId('squad-invite-open-app')).toHaveAttribute(
    'href',
    `intent://s/${code}#Intent;scheme=fizzix;end`,
  );
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toHaveAttribute(
    'href',
    'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  );
  // The captain's real name never shows.
  await expect(page.getByText('Secretname')).toHaveCount(0);
  await expect(page).toHaveTitle('Join a squad');
});

test('a wrong code says so, with the download button', async ({ page }) => {
  await page.goto('/s/ZZZZZZ');
  await expect(page.getByTestId('squad-invite-gone')).toHaveText('This squad is not available');
  await expect(page.getByRole('link', { name: 'Get Fizzix' })).toBeVisible();
  await page.goto('/s/not-a-code');
  await expect(page.getByTestId('squad-invite-gone')).toBeVisible();
});
