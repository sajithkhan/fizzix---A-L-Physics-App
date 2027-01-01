import type { Metadata } from 'next';
import type { FizzleSharePage } from '@fizzix/shared';
import { en } from '@/i18n/en';
import { anonClient } from '@/lib/shared-paper';
import { fizzleIntentUrl, loadFizzleShare } from '@/lib/fizzle-share';
import { RankBadge } from '@/components/rank/rank-badge';

// "Today's" changes at the day boundary: never cache the page.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: en.fizzleShare.pageTitle,
  // Shared by link only: keep it out of search engines.
  robots: { index: false, follow: false },
};

const button =
  'inline-flex h-11 items-center justify-center rounded-md px-5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2';

/**
 * ST-61 · a shared Fizzle result (web, like GU-01). A friend without the app sees who played
 * (first name only), the day, ✅ or ❌, the time and the place, and is asked to play today's
 * question in the app. Never the question or the answer. With the app installed, the link
 * opens the app's Fizzle instead (Android App Links), or "Play in the app" does.
 */
export default async function SharedFizzlePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const load = await loadFizzleShare(anonClient(), token);

  if (load.status === 'error') {
    return (
      <Shell>
        <h1 data-testid="fizzle-share-error" className="text-xl font-bold">
          {en.fizzleShare.errorTitle}
        </h1>
        <p className="text-slate-600 system-dark:text-slate-300">{en.fizzleShare.errorBody}</p>
      </Shell>
    );
  }

  const { page } = load;
  if (page.status !== 'open') {
    return (
      <Shell>
        <h1 data-testid="fizzle-share-gone" className="text-xl font-bold">
          {en.fizzleShare.goneTitle}
        </h1>
        <p className="text-slate-600 system-dark:text-slate-300">{en.fizzleShare.unknownBody}</p>
        <p className="text-slate-600 system-dark:text-slate-300">
          {en.fizzleShare.getAppBody(page.app_name)}
        </p>
        <GetApp page={page} />
      </Shell>
    );
  }

  const intent = fizzleIntentUrl(token, process.env.APP_SCHEME);
  return (
    <Shell>
      <section
        data-testid="fizzle-share"
        className="rounded-lg bg-brand p-5 text-center text-white"
        aria-labelledby="fizzle-share-title"
      >
        <h1 id="fizzle-share-title" data-testid="fizzle-share-title" className="text-xl font-bold">
          {en.fizzleShare.title(page.sender, page.day_number)}
        </h1>
        <div className="mt-2">
          <RankBadge rank={page.sender_rank} testId="fizzle-share-rank" />
        </div>
        <p data-testid="fizzle-share-result" className="mt-4 text-3xl font-extrabold">
          {page.timed_out
            ? en.fizzleShare.timedOut
            : page.is_correct
              ? en.fizzleShare.right(page.seconds)
              : en.fizzleShare.wrong(page.seconds)}
        </p>
        {page.is_correct && page.top_percent !== null ? (
          <p data-testid="fizzle-share-top" className="mt-2 text-base font-bold">
            {en.fizzleShare.top(page.top_percent)}
          </p>
        ) : null}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm leading-6 system-dark:border-slate-800 system-dark:bg-slate-900">
        <p data-testid="fizzle-share-body">
          {page.today
            ? en.fizzleShare.todayBody(page.app_name)
            : en.fizzleShare.pastBody(page.app_name)}
        </p>
        <p className="mt-2 text-slate-600 system-dark:text-slate-300">{en.fizzleShare.noAnswer}</p>
      </section>

      <div className="flex flex-col gap-3">
        {intent ? (
          <a
            data-testid="fizzle-share-open-app"
            href={intent}
            className={`${button} bg-brand text-white hover:opacity-90 focus-visible:ring-brand`}
          >
            {en.fizzleShare.openApp}
          </a>
        ) : null}
        <GetApp page={page} />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen system-dark:bg-slate-950 system-dark:text-slate-100">
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-5">
        {children}
      </main>
    </div>
  );
}

function GetApp({ page }: { page: FizzleSharePage }) {
  if (!page.download_url) return null;
  return (
    <a
      data-testid="fizzle-share-get-app"
      href={page.download_url}
      rel="noopener noreferrer"
      className={`${button} border-2 border-brand text-brand hover:bg-slate-100 focus-visible:ring-brand system-dark:border-white system-dark:text-white system-dark:hover:bg-slate-900`}
    >
      {en.fizzleShare.getApp(page.app_name)}
    </a>
  );
}
