import type { Metadata } from 'next';
import { formatSquadCode, type SquadInvite } from '@fizzix/shared';
import { en } from '@/i18n/en';
import { anonClient } from '@/lib/shared-paper';
import { loadSquadInvite, squadIntentUrl } from '@/lib/squad-invite';

// Member counts change: never cache the page.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: en.squadInvite.pageTitle,
  // Shared by link only: keep it out of search engines.
  robots: { index: false, follow: false },
};

const button =
  'inline-flex h-11 items-center justify-center rounded-md px-5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2';

/**
 * ST-65 · a squad invite link (web). A friend without the app sees the squad's name and school,
 * its captain and how many members it has, with the code, and is asked to join in the app.
 * With the app installed, the link opens the app's invite screen instead (Android App Links),
 * or "Join in the app" does.
 */
export default async function SquadInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const load = await loadSquadInvite(anonClient(), code);

  if (load.status === 'error') {
    return (
      <Shell>
        <h1 data-testid="squad-invite-error" className="text-xl font-bold">
          {en.squadInvite.errorTitle}
        </h1>
        <p className="text-slate-600 system-dark:text-slate-300">{en.squadInvite.errorBody}</p>
      </Shell>
    );
  }

  const { invite } = load;
  if (invite.status !== 'open') {
    return (
      <Shell>
        <h1 data-testid="squad-invite-gone" className="text-xl font-bold">
          {en.squadInvite.goneTitle}
        </h1>
        <p className="text-slate-600 system-dark:text-slate-300">{en.squadInvite.unknownBody}</p>
        <GetApp invite={invite} />
      </Shell>
    );
  }

  const intent = squadIntentUrl(invite.code, process.env.APP_SCHEME);
  return (
    <Shell>
      <section
        data-testid="squad-invite"
        className="rounded-lg bg-brand p-5 text-center text-white"
        aria-labelledby="squad-invite-title"
      >
        <h1 id="squad-invite-title" data-testid="squad-invite-title" className="text-xl font-bold">
          {en.squadInvite.title(invite.name)}
        </h1>
        {invite.school ? (
          <p data-testid="squad-invite-school" className="mt-1 text-sm">
            {invite.school}
          </p>
        ) : null}
        <p data-testid="squad-invite-meta" className="mt-3 text-base font-bold">
          {[
            invite.captain ? en.squadInvite.captain(invite.captain) : null,
            en.squadInvite.members(invite.member_count),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p data-testid="squad-invite-code" className="mt-2 text-sm tracking-wide">
          {en.squadInvite.code(formatSquadCode(invite.code))}
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm leading-6 system-dark:border-slate-800 system-dark:bg-slate-900">
        <p data-testid="squad-invite-body">{en.squadInvite.body(invite.app_name)}</p>
        <p className="mt-2 text-slate-600 system-dark:text-slate-300">{en.squadInvite.codeHint}</p>
      </section>

      <div className="flex flex-col gap-3">
        {intent ? (
          <a
            data-testid="squad-invite-open-app"
            href={intent}
            className={`${button} bg-brand text-white hover:opacity-90 focus-visible:ring-brand`}
          >
            {en.squadInvite.openApp}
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

function GetApp({ invite }: { invite: SquadInvite }) {
  if (!invite.download_url) return null;
  return (
    <a
      data-testid="squad-invite-get-app"
      href={invite.download_url}
      rel="noopener noreferrer"
      className={`${button} border-2 border-brand text-brand hover:bg-slate-100 focus-visible:ring-brand system-dark:border-white system-dark:text-white system-dark:hover:bg-slate-900`}
    >
      {en.squadInvite.getApp(invite.app_name)}
    </a>
  );
}
