import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { nextBusinessDayStart } from '@fizzix/shared';

/**
 * ST-13 · calls `onNewDay` when the business day (Asia/Colombo) changes while the screen is
 * open: at midnight if the app is in front, or when it comes back to the front on a later
 * day (timers do not run while the phone sleeps).
 */
export function useDayChange(onNewDay: () => void, now: () => Date = () => new Date()) {
  const callback = useRef(onNewDay);
  callback.current = onNewDay;

  useEffect(() => {
    let dayEnds = nextBusinessDayStart(now()).getTime();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = () => {
      if (now().getTime() >= dayEnds) {
        dayEnds = nextBusinessDayStart(now()).getTime();
        callback.current();
      }
      schedule();
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      // A second past midnight, so the server agrees it is the new day.
      timer = setTimeout(check, Math.max(1000, dayEnds - now().getTime() + 1000));
    };

    schedule();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
    // `now` is a test seam; it does not change between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
