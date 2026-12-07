/**
 * ST-59 · Loading, offline, empty, error and limit states
 *
 * AC1 Loading uses skeleton placeholders, not blank screens; anything over 10 s offers a retry.
 * AC2 Offline shows a banner; downloaded sets and audio keep working; answers sync later.
 *     (The banner is here; the offline answer queue and downloads ship with ST-15 / ST-24.)
 * AC3 Empty states say what to do next, with a button.
 * AC4 Errors use plain words and a next step, never codes (see also i18n-test.ts).
 * AC5 Daily-limit and paywall states explain the limit and when it resets.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { render } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import type { ReactNode } from 'react';
import { createI18n } from '@/i18n';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { EmptyState } from '@/components/empty-state';
import { ErrorMessage } from '@/components/error-message';
import { LimitState } from '@/components/limit-state';
import { ScreenSkeleton } from '@/components/skeleton';
import en from '@/i18n/en.json';
import { fakeBackend } from '../test-utils/fake-backend';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const netinfo = require('@react-native-community/netinfo') as {
  __setState(s: { isConnected?: boolean | null; isInternetReachable?: boolean | null }): void;
};

async function renderUi(node: ReactNode) {
  const i18n = createI18n();
  return render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  netinfo.__setState({ isConnected: true, isInternetReachable: true });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AC1 loading', () => {
  it('the skeleton is announced as loading, not a blank screen', async () => {
    await renderUi(<ScreenSkeleton />);
    const skeleton = screen.getByTestId('screen-skeleton');
    expect(skeleton).toHaveAccessibleName(en.common.loading);
    expect(skeleton).toHaveProp('accessibilityState', { busy: true });
  });

  it('the entry screen shows a skeleton, then a retry after 10 s; retry tries again', async () => {
    jest.useFakeTimers();
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    const backend = fakeBackend({ completed: true });
    let release: () => void = () => {};
    const stalled = new Promise<void>((resolve) => (release = resolve));
    const auth = backend.client.auth as { getSession(): Promise<unknown> };
    const realGet = auth.getSession.bind(auth);
    const getSession = jest.spyOn(auth, 'getSession').mockImplementation(async () => {
      await stalled;
      return realGet();
    });

    await renderRouter('src/app', { initialUrl: '/' });
    expect(await screen.findByTestId('screen-skeleton')).toBeOnTheScreen();
    expect(screen.queryByTestId('entry-slow')).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(9_000);
    });
    expect(screen.queryByTestId('entry-slow')).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(1_500);
    });
    expect(screen.getByTestId('entry-slow')).toHaveTextContent(en.states.slow);

    const callsBefore = getSession.mock.calls.length;
    await fireEvent.press(screen.getByTestId('entry-slow-action'));
    expect(screen.queryByTestId('entry-slow')).toBeNull();
    expect(getSession.mock.calls.length).toBeGreaterThan(callsBefore);

    await act(async () => {
      release();
    });
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
  });
});

describe('AC2 offline', () => {
  it('shows a banner while offline and hides it when back online', async () => {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    fakeBackend({ completed: true });
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/' });
    await screen.findByTestId('home-screen');
    expect(screen.queryByTestId('offline-banner')).toBeNull();

    await act(async () => netinfo.__setState({ isConnected: false }));
    expect(screen.getByTestId('offline-banner')).toHaveTextContent(en.common.offline);

    await act(async () => netinfo.__setState({ isConnected: true }));
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('connected but no internet also counts as offline', async () => {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'si');
    await renderRouter('src/app', { initialUrl: '/' });
    await screen.findByTestId('language-screen').catch(() => undefined);
    await act(async () => netinfo.__setState({ isConnected: true, isInternetReachable: false }));
    expect(screen.getByTestId('offline-banner')).toHaveTextContent(en.common.offline);
  });
});

describe('AC3 empty states', () => {
  it('say what to do next, with a button', async () => {
    const onAction = jest.fn();
    await renderUi(
      <EmptyState testID="empty" title="T" body="B" actionLabel="Go" onAction={onAction} />,
    );
    expect(screen.getByRole('header')).toHaveTextContent('T');
    expect(screen.getByText('B')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('empty-action'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('AC4 errors', () => {
  it('offer a next step when one is given', async () => {
    const onAction = jest.fn();
    await renderUi(
      <ErrorMessage
        testID="err"
        message={en.states.slow}
        actionLabel={en.states.retry}
        onAction={onAction}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(en.states.slow);
    await fireEvent.press(screen.getByRole('button', { name: en.states.retry }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('AC5 limit and paywall', () => {
  // 21:15 Sri Lanka time on 28 Nov (15:45 UTC): free questions come back on 1 Dec.
  const now = new Date('2026-11-28T15:45:00Z');

  it('free limit (ST-43): the monthly allowance per unit, when it renews, other units', async () => {
    const strings = en;
    const onUpgrade = jest.fn();
    await renderUi(
      <LimitState
        testID="limit"
        kind="free_limit"
        limit={5}
        unitName="Mechanics"
        now={now}
        onUpgrade={onUpgrade}
      />,
    );
    expect(screen.getByRole('header')).toHaveTextContent(strings.states.free_limit.title);
    expect(
      screen.getByText(
        'Free plan: 5 questions a month in each unit. Mechanics gets new ones on 1 Dec. ' +
          "Other units still have theirs. Don't want to wait? Get Premium.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('limit-upgrade'));
    expect(onUpgrade).toHaveBeenCalledTimes(1);
  });

  it('free limit near midnight on the 31st uses the Sri Lanka date', async () => {
    // 31 Dec 18:45 UTC = 1 Jan 00:15 in Colombo: the next renewal is 1 Feb.
    await renderUi(
      <LimitState
        testID="limit"
        kind="free_limit"
        limit={5}
        now={new Date('2026-12-31T18:45:00Z')}
      />,
    );
    expect(
      screen.getByText(
        'Free plan: 5 questions a month in each unit. This unit gets new ones on 1 Feb. ' +
          'Other units still have theirs.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('limit-upgrade')).toBeNull();
  });

  it('paywall explains what Premium opens', async () => {
    await renderUi(<LimitState testID="pay" kind="premium_required" onUpgrade={() => {}} />);
    expect(screen.getByRole('header')).toHaveTextContent(en.states.premium_required.title);
    expect(screen.getByText(en.states.premium_required.body)).toBeOnTheScreen();
    expect(screen.getByTestId('pay-upgrade')).toHaveTextContent(en.states.upgrade);
  });
});
