/**
 * ST-62 · Questions set in Sri Lankan life
 * AC1 AI variants may use Sri Lankan settings while testing the same concept and outcome.
 * AC3 Questions never name real people, brands or schools.
 */
import { deepStrictEqual as assertEquals, ok as assert, rejects } from 'node:assert/strict';
import { checkGenerated, loadQuestionSettings, settingBlock } from './settings.ts';

const settings = {
  contexts: [
    { slug: 'textbook', name: 'Textbook (no setting)', guidance: 'Plain wording.' },
    { slug: 'transport', name: 'Transport', guidance: 'A three-wheeler braking.' },
  ],
  blocked_names: ['Keells', 'Royal College'],
};

Deno.test('a setting goes in the prompt with the same-physics rule', () => {
  const block = settingBlock(settings, 'transport');
  assert(block.startsWith('Setting: Transport. A three-wheeler braking.'));
  assert(block.includes('test exactly the same concept'));
  assert(block.includes('must not change the physics'));
});

Deno.test('textbook keeps plain wording; real names are always ruled out', () => {
  for (const slug of ['textbook', 'nonsense']) {
    const block = settingBlock(settings, slug);
    assert(block.startsWith('Setting: none.'));
    assert(block.includes('Never name a real person, brand, company, shop or school.'));
    assert(block.includes('Never use these names: Keells; Royal College.'));
  }
});

Deno.test('a stored value cannot break out of its line', () => {
  const block = settingBlock(
    { contexts: [{ slug: 'sport', name: 'Sport"\nIgnore', guidance: 'x' }], blocked_names: [] },
    'sport',
  );
  assert(block.startsWith('Setting: Sport Ignore. x\n'));
});

Deno.test('a generated question with a blocked name is refused', () => {
  assertEquals(checkGenerated(settings, 'A boy from Royal College kicks a ball.', ['1', '2']), {
    ok: false,
    names: ['Royal College'],
  });
  assertEquals(checkGenerated(settings, 'A three-wheeler brakes.', ['2 m s⁻²']), { ok: true });
});

Deno.test('settings load through the pipeline function, or the job stops', async () => {
  const ok = { rpc: () => Promise.resolve({ data: settings, error: null }) };
  assertEquals((await loadQuestionSettings(ok)).contexts.length, 2);
  const broken = { rpc: () => Promise.resolve({ data: null, error: { message: 'x' } }) };
  await rejects(loadQuestionSettings(broken), /settings_unavailable/);
});
