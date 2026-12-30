import { devices, expect, test } from '@playwright/test';
import { admin, challengeToken } from './helpers';

// GU-02 · Play without installing, on a phone-sized browser.
// AC1 "Accept the challenge" starts the same questions in the same order, with a timer.
// AC2 Only a nickname is asked: no phone number or sign-in.
// AC3 Timer and score come from the server: a reload keeps the same clock and answers.
// GU-03 The result shows both scores and the winner; answers stay locked; sharing on WhatsApp.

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

  await expect(page.getByTestId('play-result')).toBeVisible();
  await expect(page.getByTestId('play-score')).toContainText(/[0-2] \/ 3/);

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
  await expect(page.getByTestId('play-score')).toContainText('0 / 3');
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

test('GU-03: both scores, the winner, locked answers and WhatsApp sharing', async ({ page }) => {
  const token = await challengeToken();
  // The sender's score to beat, as the server stored it.
  const { data: c } = await admin()
    .from('challenges')
    .select('score, seconds')
    .eq('token', token)
    .single();
  const sender = c as { score: number; seconds: number };

  await page.goto(`/c/${token}/play`);
  await page.getByTestId('play-nickname').fill('Kavi');
  await page.getByTestId('play-start').tap();
  await page.getByTestId('play-map-3').tap();
  await page.getByTestId('play-finish').tap();
  await page.getByTestId('play-confirm-ok').tap();

  // No answers given: 0 / 3. The sender wins unless they also got 0 and were slower.
  await expect(page.getByTestId('play-score')).toContainText('0 / 3');
  await expect(page.getByTestId('play-sender-score')).toContainText(`${sender.score} / 3`);
  await expect(page.getByTestId('play-sender-score')).toContainText('Arjun');
  await expect(page.getByTestId('play-outcome')).toHaveText(
    sender.score > 0 ? 'Arjun won this time' : /You won, Kavi!|Arjun won this time|draw/,
  );

  // Answers and explanations stay locked, with the app to unlock them.
  await expect(page.getByTestId('play-locked')).toContainText(
    'Answers and explanations are locked',
  );
  await expect(page.getByRole('link', { name: 'Download the app to unlock' })).toHaveAttribute(
    'href',
    'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  );
  await expect(page.getByText(/correct answer|சரியான விடை/i)).toHaveCount(0);

  // WhatsApp: my result, or a new challenge with the same link.
  const link = `/c/${token}`;
  const result = await page.getByTestId('play-share-result').getAttribute('href');
  expect(result).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(result!.split('text=')[1]!)).toMatch(
    new RegExp(
      `^I got 0/3 \\(\\d+:\\d\\d\\) in Arjun's Fizzix challenge and (won|lost|drew)! .*${link}$`,
    ),
  );
  const counter = await page.getByTestId('play-share-challenge').getAttribute('href');
  expect(decodeURIComponent(counter!.split('text=')[1]!)).toMatch(
    new RegExp(`Can you beat me\\? .*${link}$`),
  );

  // A reload shows the same result (the play is over).
  await page.reload();
  await expect(page.getByTestId('play-sender-score')).toContainText(`${sender.score} / 3`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
