/**
 * True when a request never reached the server (no connection, DNS, timeout): the student
 * should check their internet. Anything else is a server-side problem, shown as "Something
 * went wrong", never as "No internet" (the staging sign-up bug that ADR-0017 fixed).
 */
export function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { name?: unknown; status?: unknown; message?: unknown };
  const message = typeof e.message === 'string' ? e.message : '';
  return (
    e.name === 'AuthRetryableFetchError' ||
    e.name === 'FunctionsFetchError' ||
    e.name === 'TypeError' ||
    e.status === 0 ||
    /network request failed|failed to fetch|network error/i.test(message)
  );
}

/** A screen-level failure: either no connection, or the server failed. */
export type LoadError = 'network' | 'internal';

export function toLoadError(error: unknown): LoadError {
  return isNetworkError(error) ? 'network' : 'internal';
}
