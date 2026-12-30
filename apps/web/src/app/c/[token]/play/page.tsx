import type { Metadata } from 'next';
import { en } from '@/i18n/en';
import { anonClient } from '@/lib/shared-paper';
import { loadChallenge } from '@/lib/challenge';
import { ChallengePlayer } from '@/components/challenge/challenge-player';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: en.play.pageTitle,
  robots: { index: false, follow: false },
};

/**
 * GU-02 · Play without installing (Screens 12 and 4, web). A friend enters a nickname and
 * answers the same questions in the same order, with the server's timer. Mobile first.
 */
export default async function PlayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const load = await loadChallenge(anonClient(), token);
  const invite = load.status === 'ready' ? load.invite : null;
  const open = invite?.status === 'open' ? invite : null;

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 system-dark:bg-slate-950 system-dark:text-slate-100">
      {open ? (
        <ChallengePlayer
          token={token}
          appName={open.app_name}
          downloadUrl={open.download_url}
          sender={open.sender}
          total={open.total}
        />
      ) : (
        <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-5">
          <h1 data-testid="play-gone" className="text-xl font-bold">
            {load.status === 'error' ? en.challenge.errorTitle : en.challenge.goneTitle}
          </h1>
          <p className="text-slate-600 system-dark:text-slate-300">
            {load.status === 'error'
              ? en.challenge.errorBody
              : invite?.status === 'expired'
                ? en.challenge.expiredBody
                : en.challenge.unknownBody}
          </p>
          {invite?.download_url ? (
            <a
              href={invite.download_url}
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center rounded-md bg-brand px-5 text-sm font-bold text-white"
            >
              {en.challenge.getApp(invite.app_name)}
            </a>
          ) : null}
        </main>
      )}
    </div>
  );
}
