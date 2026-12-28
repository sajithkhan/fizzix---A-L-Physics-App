import type { Metadata } from 'next';
import { optionText, unitName, type SharedPaper } from '@fizzix/shared';
import { en } from '@/i18n/en';
import { anonClient, loadSharedPaper } from '@/lib/shared-paper';

// Picture links are signed per visit, and a paper can expire: never cache the page.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Model paper',
  // A student's paper is shared by link only: keep it out of search engines.
  robots: { index: false, follow: false },
};

/**
 * ST-33 · a model paper a student shared on WhatsApp. Anyone with the link sees the
 * questions (no answers or explanations), the app name and where to get the app.
 */
export default async function SharedPaperPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const load = await loadSharedPaper(anonClient(), token);

  if (load.status !== 'ready') {
    const gone = load.status === 'gone';
    return (
      <div className="min-h-screen system-dark:bg-slate-950">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-3 p-6 system-dark:text-slate-100">
          <h1 data-testid={gone ? 'shared-gone' : 'shared-error'} className="text-xl font-bold">
            {gone ? en.shared.goneTitle : en.shared.errorTitle}
          </h1>
          <p className="text-slate-600 system-dark:text-slate-300">
            {gone ? en.shared.goneBody : en.shared.errorBody}
          </p>
        </main>
      </div>
    );
  }

  const { paper, pictures } = load;
  return (
    <div className="min-h-screen system-dark:bg-slate-950 system-dark:text-slate-100">
      <main className="mx-auto max-w-2xl p-4 pb-16 sm:p-8" data-testid="shared-paper">
        <AppBanner paper={paper} />

        <article
          lang={paper.medium}
          className="mt-6 rounded-lg border border-slate-200 bg-white p-5 system-dark:border-slate-800 system-dark:bg-slate-900"
        >
          <header className="border-b-2 border-slate-900 pb-3 text-center system-dark:border-slate-100">
            <h1 data-testid="shared-title" className="text-lg font-bold" lang="en">
              {en.shared.title(paper.app_name)}
            </h1>
            <p
              data-testid="shared-meta"
              className="text-sm text-slate-600 system-dark:text-slate-300"
              lang="en"
            >
              {en.shared.meta(paper.total, paper.minutes)}
            </p>
          </header>

          <section className="border-b border-dashed border-slate-300 py-3 system-dark:border-slate-700">
            <h2 className="sr-only" lang="en">
              {en.shared.units}
            </h2>
            <ul className="space-y-1 text-sm">
              {paper.units.map((u, i) => (
                <li
                  key={i}
                  data-testid={`shared-unit-${i + 1}`}
                  className="flex justify-between gap-3"
                >
                  <span>{unitName(u.names, paper.medium)}</span>
                  <span className="text-slate-500" lang="en">
                    {en.shared.questionsCount(u.count)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <ol className="space-y-6 pt-4">
            {paper.items.map((item) => (
              <li
                key={item.position}
                data-testid={`shared-q-${item.position}`}
                className="space-y-2"
              >
                <p className="leading-7">
                  <span className="font-bold">{item.position}. </span>
                  {item.stem}
                </p>
                {item.diagram_path ? (
                  <Picture
                    src={pictures[item.diagram_path]}
                    alt={en.shared.diagramAlt(item.position)}
                    className="max-h-72"
                  />
                ) : null}
                <ol className="space-y-1 pl-4">
                  {item.options.map((option, i) => {
                    const text = optionText(option);
                    return (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-semibold">({i + 1})</span>
                        {text !== null ? (
                          <span>{text}</span>
                        ) : (
                          <Picture
                            src={typeof option === 'string' ? undefined : pictures[option.image]}
                            alt={en.shared.optionAlt(item.position, i + 1)}
                            className="max-h-32"
                          />
                        )}
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ol>
        </article>

        <AppBanner paper={paper} bottom />
      </main>
    </div>
  );
}

function AppBanner({ paper, bottom = false }: { paper: SharedPaper; bottom?: boolean }) {
  return (
    <aside
      data-testid={bottom ? 'shared-app-bottom' : 'shared-app'}
      className={`${bottom ? 'mt-6' : ''} flex flex-col gap-3 rounded-lg bg-brand p-4 text-white sm:flex-row sm:items-center sm:justify-between`}
    >
      <p className="text-sm leading-6">{en.shared.answersInApp(paper.app_name)}</p>
      {paper.download_url ? (
        <a
          href={paper.download_url}
          rel="noopener noreferrer"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-white px-4 text-sm font-bold text-brand hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {en.shared.getApp(paper.app_name)}
        </a>
      ) : null}
    </aside>
  );
}

function Picture({
  src,
  alt,
  className,
}: {
  src: string | undefined;
  alt: string;
  className: string;
}) {
  if (!src) {
    return (
      <span
        className="inline-block rounded border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500"
        lang="en"
      >
        {en.shared.pictureMissing}
      </span>
    );
  }
  // Signed Supabase Storage links: plain <img>, no image optimiser in between.
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img src={src} alt={alt} className={`${className} w-auto rounded bg-white object-contain`} />
  );
}
