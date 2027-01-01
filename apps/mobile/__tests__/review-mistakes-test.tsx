/**
 * ST-68 · Review my mistakes (spaced repetition, Screen 19)
 *
 * AC1 Every question I answer wrong goes into "My mistakes", in my exam medium.
 * AC2 It comes back 1 day later; each right review pushes it to 3, then 7, then 14 days; a wrong
 *     review starts again from 1 day.
 * AC3 After 3 right reviews in a row it is learned and leaves the list.
 * AC4 When any are due today, Home shows "Review X mistakes"; tapping starts a review set of up
 *     to 10 due questions, oldest first, on the normal MCQ screen.
 * AC5 My mistakes shows due today, waiting and learned, the due questions with their unit, and
 *     what is coming up.
 * AC6 Review answers count toward my daily total, streak and free limit; due dates come from the
 *     server, never from the phone's clock.
 * AC7 An edited question is reviewed in its newest live version; a retired one leaves the list.
 * The schedule, the free limit and AC1/2/3/6/7 are decided on the server
 * (supabase/tests/145_review_mistakes.test.sql); here: what the student sees and starts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions, type FakeError } from '../test-utils/fake-backend';

type Json = Record<string, unknown>;
const UNIT = { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' };
const UNIT2 = { en: 'Electricity', ta: 'மின்னியல்', si: 'විද්‍යුතය' };
const itemId = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const mine = (over: Json = {}): Json => ({
  today: '2027-01-01',
  learned_after: 3,
  set_size: 10,
  due: 2,
  waiting: 3,
  learned: 4,
  items: [
    {
      unit: UNIT,
      unit_position: 2,
      stem: 'ஒரு பந்து மேல்நோக்கி எறியப்படுகிறது.',
      step: 1,
      wrong_at: '2026-12-30T10:00:00Z',
      wrong_again: false,
    },
    {
      unit: UNIT2,
      unit_position: 5,
      stem: 'ஒரு கம்பியின் தடை யாது?',
      step: 2,
      wrong_at: '2026-12-31T10:00:00Z',
      wrong_again: true,
    },
  ],
  upcoming: [
    { day: '2027-01-02', count: 1 },
    { day: '2027-01-08', count: 2 },
  ],
  ...over,
});

const reviewSet = (): Json => ({
  set_id: '30000000-0000-4000-8000-000000000068',
  premium: false,
  items: [1, 2].map((n) => ({
    item_id: itemId(n),
    position: n,
    stem: `மீளாய்வு ${n}`,
    options: ['1', '2', '3', '4', '5'],
    diagram_path: null,
    difficulty: 1,
    source: 'ai_variant',
  })),
  units: [
    { item_id: itemId(1), names: UNIT, position: 2 },
    { item_id: itemId(2), names: UNIT2, position: 5 },
  ],
});

type Handler = (name: string, args?: unknown) => { data: unknown; error: FakeError | null };
const ok =
  (my: Json = mine(), set: Json = reviewSet(), setError?: FakeError): Handler =>
  (name) =>
    name === 'get_my_mistakes'
      ? { data: my, error: null }
      : setError
        ? { data: null, error: setError }
        : { data: set, error: null };

async function open(mistakes: Handler, path = '/mistakes', opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, mistakes, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: path });
  return { ...backend, router: app };
}

const rpcNames = (calls: { rpc: Array<[string, unknown]> }) => calls.rpc.map(([n]) => n);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-68 AC5: the My mistakes screen', () => {
  it('shows due today, waiting, learned, the due questions with their unit and what comes up', async () => {
    await open(ok());
    expect(await screen.findByTestId('mistakes-due')).toHaveTextContent('2');
    expect(screen.getByTestId('mistakes-hero')).toHaveTextContent('2 questions to review today', {
      exact: false,
    });
    expect(screen.getByTestId('mistakes-waiting')).toHaveTextContent(/3.*Coming back later/);
    expect(screen.getByTestId('mistakes-learned')).toHaveTextContent(/4.*Learned/);
    expect(screen.getByTestId('mistakes-item-0')).toHaveTextContent(
      /பொறிமுறை.*ஒரு பந்து.*Review 1 of 3 · Wrong on 30 Dec/,
    );
    expect(screen.getByTestId('mistakes-item-1')).toHaveTextContent(
      /மின்னியல்.*Review 2 of 3 · Wrong again/,
    );
    expect(screen.getByTestId('mistakes-day-2027-01-02')).toHaveTextContent(/Tomorrow.*1 question/);
    expect(screen.getByTestId('mistakes-day-2027-01-08')).toHaveTextContent(/8 Jan.*2 questions/);
    expect(screen.getByTestId('mistakes-how')).toHaveTextContent('right 3 times in a row', {
      exact: false,
    });
    expect(analytics.events()).toContainEqual({ name: 'mistakes_viewed', props: { due: 2 } });
  });

  it('with nothing due today says so and offers no review', async () => {
    await open(ok(mine({ due: 0, items: [] })));
    expect(await screen.findByTestId('mistakes-hero')).toHaveTextContent(en.mistakes.dueNone, {
      exact: false,
    });
    expect(screen.queryByTestId('mistakes-start')).toBeNull();
    expect(screen.queryByTestId('mistakes-list')).toBeNull();
  });

  it('with no mistakes at all shows the empty state, which opens the units', async () => {
    await open(ok(mine({ due: 0, waiting: 0, learned: 0, items: [], upcoming: [] })));
    expect(await screen.findByTestId('mistakes-empty')).toHaveTextContent(en.mistakes.emptyTitle, {
      exact: false,
    });
    await fireEvent.press(screen.getByText(en.mistakes.practise));
    expect(await screen.findByTestId('units-screen')).toBeTruthy();
  });

  it('shows an error with retry', async () => {
    let fail = true;
    await open((name) =>
      fail ? { data: null, error: { message: 'boom', code: 'XX000' } } : ok()(name),
    );
    expect(await screen.findByTestId('mistakes-error')).toHaveTextContent(
      en.mistakes.errors.internal,
    );
    fail = false;
    await fireEvent.press(screen.getByText(en.states.retry));
    expect(await screen.findByTestId('mistakes-due')).toHaveTextContent('2');
  });
});

describe('ST-68 AC4: Home and the review set', () => {
  it('Home shows how many mistakes are due today and opens My mistakes', async () => {
    await open(ok(), '/home');
    await waitFor(() =>
      expect(screen.getByTestId('home-mistakes-hint')).toHaveTextContent(
        '2 mistakes to review today',
      ),
    );
    await fireEvent.press(screen.getByTestId('home-mistakes'));
    expect(await screen.findByTestId('mistakes-screen')).toBeTruthy();
  });

  it('Home shows the plain hint when nothing is due', async () => {
    await open(ok(mine({ due: 0, items: [] })), '/home');
    expect(await screen.findByTestId('home-mistakes-hint')).toHaveTextContent(
      en.home.mistakesHint,
      { exact: false },
    );
  });

  it('starts a review set on the MCQ screen, each question with its own unit', async () => {
    const { calls } = await open(ok());
    await fireEvent.press(await screen.findByTestId('mistakes-start'));
    expect(await screen.findByTestId('practice-stem')).toHaveTextContent('மீளாய்வு 1');
    expect(rpcNames(calls)).toContain('start_review_set');
    expect(rpcNames(calls)).not.toContain('get_practice_set');
    expect(screen.getByTestId('practice-topbar')).toHaveTextContent(/Review my mistakes.*1 \/ 2/);
    expect(screen.getByTestId('practice-tag-unit')).toHaveTextContent('பொறிமுறை');

    await fireEvent.press(screen.getByTestId('practice-option-3'));
    expect(rpcNames(calls)).toContain('submit_answer');
    await fireEvent.press(await screen.findByTestId('practice-next'));
    expect(await screen.findByTestId('practice-tag-unit')).toHaveTextContent('மின்னியல்');
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    await fireEvent.press(await screen.findByTestId('practice-next'));

    expect(await screen.findByTestId('practice-score')).toHaveTextContent('You got 1 of 2 right.');
    expect(screen.getByTestId('practice-review-note')).toHaveTextContent(en.practice.reviewDone, {
      exact: false,
    });
    // A review set has no game result and no "Practise again".
    expect(rpcNames(calls)).not.toContain('finish_practice_set');
    expect(screen.queryByTestId('practice-again')).toBeNull();
    expect(analytics.events()).toContainEqual({
      name: 'review_finished',
      props: { size: 2, correct: 1 },
    });

    await fireEvent.press(screen.getByText(en.practice.backToMistakes));
    expect(await screen.findByTestId('mistakes-screen')).toBeTruthy();
  });

  it('a review question offers no "similar question" (it has no unit set)', async () => {
    await open(ok());
    await fireEvent.press(await screen.findByTestId('mistakes-start'));
    await fireEvent.press(await screen.findByTestId('practice-option-3'));
    await fireEvent.press(await screen.findByTestId('practice-explain'));
    await screen.findByTestId('explanation');
    expect(screen.queryByTestId('explanation-similar')).toBeNull();
  });

  it('when nothing is due any more, says so and goes back', async () => {
    await open(ok(mine(), reviewSet(), { message: 'no_due', code: 'P0002' }));
    await fireEvent.press(await screen.findByTestId('mistakes-start'));
    expect(await screen.findByTestId('practice-no-due')).toHaveTextContent(
      en.practice.errors.no_due,
      { exact: false },
    );
  });

  it('when the free questions are used up, Premium opens', async () => {
    await open(ok(mine(), reviewSet(), { message: 'free_limit_reached', code: 'P0402' }));
    await fireEvent.press(await screen.findByTestId('mistakes-start'));
    expect(await screen.findByTestId('premium-screen')).toBeTruthy();
  });
});
