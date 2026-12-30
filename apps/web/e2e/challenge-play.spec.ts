import { devices, expect, test } from '@playwright/test';
import { admin, challengeToken } from './helpers';

// GU-02 · Play without installing, on a phone-sized browser.
// AC1 "Accept the challenge" starts the same questions in the same order, with a timer.
// AC2 Only a nickname is asked: no phone number or sign-in.
// AC3 Timer and score come from the server: a reload keeps the same clock and answers.

test.use({ ...devices['Pixel 7'], hasTouch: true });

async function order(token: string): Promise<string[]> {
  const sb = admin();
  const { data: c } = await sb.from('challenges').select('set_id').eq('token', token).single();
  const { data: items } = await sb
    .from('practice_set_items')
    .select('position, question_versions(stem)')
    .eq('set_id', (c as { set_id: string }).set_id)
    .order('position');
  return (items as unknown as Array<{ question_versions: { stem: { ta: string } | string } }>).map(
    (i) => {
      const stem = i.question_versions.stem;
      return typeof stem === 'string' ? stem : stem.ta;
    },
  );
}

test('a friend accepts with a nickname, answers on a phone and gets a score', async ({ page }) => {
  const token = await challengeToken();

  await page.goto(`/c/${token}`);
  await page.getByTestId('challenge-accept').tap();
  await expect(page).toHaveURL(new RegExp(`/c/${token}/play$`));

  // Only a nickname; a phone number is refused by the server's rule.
  await expect(page.locator('input')).toHaveCount(1);
  await page.getByTestId('play-nickname').fill('0771234567');
  await page.getByTestId('play-start').tap();
  await expect(page.getByTestId('play-nickname-error')).toContainText('No links or phone numbers');

  await page.getByTestId('play-nickname').fill('Kavi');
  await page.getByTestId('play-start').tap();
  await expect(page.getByTestId('play-count')).toHaveText('1 / 3');
  await expect(page.getByTestId('play-timer')).toHaveText(/⏱ 5:\d\d/);

  // Nothing on the page fits wider than the phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Same questions, same order as the sender's set.
  const stems = await order(token);
  await expect(page.getByTestId('play-stem')).toHaveText(stems[0]!);
  await page.getByTestId('play-option-2').tap();
  await expect(page.getByTestId('play-option-2')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('play-next').tap();
  await expect(page.getByTestId('play-stem')).toHaveText(stems[1]!);
  await page.getByTestId('play-option-1').tap();
  await expect(page.getByTestId('play-map-2')).toHaveAccessibleName('Question 2, answered');

  // A reload resumes the same play: answers kept, first blank question open.
  await page.reload();
  await expect(page.getByTestId('play-count')).toHaveText('3 / 3');
  await expect(page.getByTestId('play-stem')).toHaveText(stems[2]!);
  await page.getByTestId('play-map-1').tap();
  await expect(page.getByTestId('play-option-2')).toHaveAttribute('aria-checked', 'true');

  // No answer is shown while playing.
  await expect(page.getByText(/correct|சரியான/i)).toHaveCount(0);

  await page.getByTestId('play-map-3').tap();
  await page.getByTestId('play-finish').tap();
  await expect(page.getByTestId('play-confirm')).toContainText('1 question has no answer');
  await page.getByTestId('play-confirm-ok').tap();

  await expect(page.getByTestId('play-result')).toContainText('Well played, Kavi!');
  await expect(page.getByTestId('play-score')).toHaveText(/^[0-2] \/ 3$/);
  await expect(page.getByTestId('play-time')).toHaveText(/^in \d+:\d\d$/);
  await expect(page.getByRole('link', { name: /Get Fizzix/ })).toBeVisible();

  // The server kept the nickname and the score it counted.
  const { data: plays } = await admin()
    .from('challenge_plays')
    .select('nickname, score, finished_at');
  expect(plays?.some((p) => p.nickname === 'Kavi' && p.finished_at !== null)).toBe(true);
});

test('time up: the server ends the play and shows the score', async ({ page }) => {
  const token = await challengeToken();
  await page.goto(`/c/${token}/play`);
  await page.getByTestId('play-nickname').fill('Nila');
  await page.getByTestId('play-start').tap();
  await expect(page.getByTestId('play-count')).toHaveText('1 / 3');

  // Move the start back past the limit, as if the time ran out.
  const moved = await admin()
    .from('challenge_plays')
    .update({ started_at: new Date(Date.now() - 3600_000).toISOString() })
    .eq('nickname', 'Nila')
    .is('finished_at', null);
  if (moved.error) throw moved.error;

  await page.getByTestId('play-option-3').tap();
  await expect(page.getByTestId('play-time-up')).toHaveText('Time is up.');
  await expect(page.getByTestId('play-score')).toHaveText('0 / 3');
});

test('an expired challenge cannot be played', async ({ page }) => {
  const token = await challengeToken();
  await admin()
    .from('challenges')
    .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
    .eq('token', token);
  await page.goto(`/c/${token}/play`);
  await expect(page.getByTestId('play-gone')).toHaveText('This challenge is not available');
});
