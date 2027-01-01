import type { Metadata } from 'next';
import { clockTime, unitName, type ChallengeInvite } from '@fizzix/shared';
import { en } from '@/i18n/en';
import { anonClient } from '@/lib/shared-paper';
import { appIntentUrl, loadChallenge } from '@/lib/challenge';
import { RankBadge } from '@/components/rank/rank-badge';

// A challenge can expire at any moment: never cache the page.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: en.challenge.pageTitle,
  // Shared by link only: keep it out of search engines.
  robots: { index: false, follow: false },
};

const button =
  'inline-flex h-11 items-center justify-center rounded-md px-5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2';

/**
 * GU-01 · Open a challenge link (Screen 12, web). A friend without the app sees who challenged
 * them (first name only), "VS", the score and time to beat, the unit and three short rules.
 * An expired or wrong link says so kindly, with the download button. With the app installed,
 * the link opens the app instead (Android App Links), or "Open in the app" does.
 * GU-02: "Accept the challenge" plays it here in the browser with a nickname only.
 */
export default async function ChallengePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const load = await loadChallenge(anonClient(), token);

  if (load.status === 'error') {
    return (
      <Shell>
        <h1 data-testid="challenge-error" className="text-xl font-bold">
          {en.challenge.errorTitle}
        </h1>
        <p className="text-slate-600 system-dark:text-slate-300">{en.challenge.errorBody}</p>
      </Shell>
    );
  }

  const { invite } = load;
  if (invite.status !== 'open') {
    return (
      <Shell>
        <h1 data-testid="challenge-gone" className="text-xl font-bold">
          {en.challenge.goneTitle}
        </h1>
        <p data-testid="challenge-gone-body" className="text-slate-600 system-dark:text-slate-300">
          {invite.status === 'expired' ? en.challenge.expiredBody : en.challenge.unknownBody}
        </p>
        <p className="text-slate-600 system-dark:text-slate-300">
          {en.challenge.getAppBody(invite.app_name)}
        </p>
        <GetApp invite={invite} />
      </Shell>
    );
  }

  const intent = appIntentUrl(token, process.env.APP_SCHEME);
  return (
    <Shell>
      <section
        data-testid="challenge"
        className="rounded-lg bg-brand p-5 text-center text-white"
        aria-labelledby="challenge-title"
      >
        <h1 id="challenge-title" data-testid="challenge-title" className="text-xl font-bold">
          {en.challenge.invited(invite.sender)}
        </h1>
        <div className="mt-2">
          <RankBadge rank={invite.sender_rank} testId="challenge-rank" />
        </div>
        <div className="mt-4 flex items-center justify-center gap-4">
          <div className="min-w-24">
            <p className="text-sm opacity-90">{invite.sender ?? en.challenge.friend}</p>
            <p
              data-testid="challenge-score"
              aria-label={en.challenge.scoreLabel(invite.score, invite.total)}
              className="text-4xl font-extrabold"
            >
              {en.challenge.score(invite.score, invite.total)}
            </p>
            <p data-testid="challenge-time" className="text-sm opacity-90">
              {en.challenge.time(clockTime(invite.seconds))}
            </p>
          </div>
          <p aria-hidden className="text-2xl font-black">
            {en.challenge.vs}
          </p>
          <div className="min-w-24">
            <p className="text-sm opacity-90">{en.challenge.you}</p>
            <p className="text-4xl font-extrabold">?</p>
            <p className="text-sm opacity-90">&nbsp;</p>
          </div>
        </div>
        <p className="mt-3 text-sm">
          <span className="sr-only">{en.challenge.unit}: </span>
          <span data-testid="challenge-unit" lang={invite.medium}>
            {invite.unit ? unitName(invite.unit, invite.medium) : ''}
          </span>
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 system-dark:border-slate-800 system-dark:bg-slate-900">
        <h2 className="font-bold">{en.challenge.rulesTitle}</h2>
        <ol
          data-testid="challenge-rules"
          className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6"
        >
          {en.challenge.rules(invite.total).map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
      </section>

      <div className="flex flex-col gap-3">
        <a
          data-testid="challenge-accept"
          href={`/c/${token}/play`}
          className={`${button} bg-brand text-white hover:opacity-90 focus-visible:ring-brand`}
        >
          {en.challenge.accept}
        </a>
        {intent ? (
          <a
            data-testid="challenge-open-app"
            href={intent}
            className={`${button} border-2 border-brand text-brand hover:bg-slate-100 focus-visible:ring-brand system-dark:border-white system-dark:text-white system-dark:hover:bg-slate-900`}
          >
            {en.challenge.openApp}
          </a>
        ) : null}
        <GetApp invite={invite} />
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

function GetApp({ invite }: { invite: ChallengeInvite }) {
  if (!invite.download_url) return null;
  return (
    <a
      data-testid="challenge-get-app"
      href={invite.download_url}
      rel="noopener noreferrer"
      className={`${button} border-2 border-brand text-brand hover:bg-slate-100 focus-visible:ring-brand system-dark:border-white system-dark:text-white system-dark:hover:bg-slate-900`}
    >
      {en.challenge.getApp(invite.app_name)}
    </a>
  );
}
