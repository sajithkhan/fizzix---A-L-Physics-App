'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ExternalLink, X } from 'lucide-react';
import { ReviewDetail, questionImagePaths, type QuestionOption } from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label, Select, Textarea } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import {
  buildSaveRequest,
  draftFrom,
  errorCodeOf,
  isEdited,
  setOption,
  type ReviewDraft,
} from '@/lib/review';
import { filterArgs, loadFilters } from '@/lib/queue-filters';
import { PAST_PAPERS_BUCKET, signedImages, signedUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { loadTopics, type TopicChoice } from '@/lib/syllabus';
import { useAccess } from '@/lib/use-access';
import { cn } from '@/lib/utils';

type Doc = 'scan' | 'scheme';

export default function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { ready } = useAccess('ok');
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<Record<Doc, string | null>>({ scan: null, scheme: null });
  const [doc, setDoc] = useState<Doc>('scan');
  const [topics, setTopics] = useState<TopicChoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const { data, error: rpcError } = await supabase().rpc('review_detail', { p_question_id: id });
    if (rpcError) {
      setError(en.errors[errorCodeOf(rpcError)]);
      return;
    }
    const parsed = ReviewDetail.safeParse(data);
    if (!parsed.success) {
      setError(en.errors.unknown);
      return;
    }
    const d = parsed.data;
    setDetail(d);
    setDraft(draftFrom(d));
    const [imgs, scan, scheme] = await Promise.all([
      signedImages(
        questionImagePaths({ diagram_path: d.version.diagram_path, options: d.version.options }),
      ),
      signedUrl(PAST_PAPERS_BUCKET, d.scan_path),
      signedUrl(PAST_PAPERS_BUCKET, d.scheme_path),
    ]);
    setImages(imgs);
    setDocs({ scan, scheme });
  }, [id]);

  useEffect(() => {
    if (!ready) return;
    void load();
    void loadTopics().then(setTopics);
  }, [ready, load]);

  const edited = useMemo(
    () => (detail && draft ? isEdited(detail, draft) : false),
    [detail, draft],
  );

  useEffect(() => {
    if (!edited) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [edited]);

  async function goToNext() {
    const { data } = await supabase().rpc('review_queue', {
      ...filterArgs(loadFilters()),
      p_limit: 1,
      p_offset: 0,
    });
    const next = Array.isArray(data)
      ? (data[0] as { question_id?: string } | undefined)
      : undefined;
    router.push(next?.question_id ? `/admin/review/${next.question_id}` : '/admin');
  }

  async function act(fn: string, args: Record<string, unknown>, done: string) {
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabase().rpc(fn, args);
    setBusy(false);
    if (rpcError) {
      const code = errorCodeOf(rpcError);
      setError(en.errors[code]);
      if (code === 'version_changed') await load();
      return;
    }
    setNotice(done);
    setRejecting(false);
    await goToNext();
  }

  function approve() {
    if (!detail) return;
    void act(
      'review_approve',
      { p_question_id: detail.question_id, p_version_id: detail.version.id },
      en.review.done.live,
    );
  }

  function saveAndApprove() {
    if (!detail || !draft) return;
    const built = buildSaveRequest(detail, draft);
    if (!built.ok) {
      setError(en.errors[built.error]);
      return;
    }
    void act('review_save_and_approve', built.request, en.review.done.live);
  }

  function reject() {
    if (!detail) return;
    if (note.trim().length < 3) {
      setError(en.errors.invalid_note);
      return;
    }
    void act(
      'review_reject',
      { p_question_id: detail.question_id, p_version_id: detail.version.id, p_note: note.trim() },
      en.review.done.rejected,
    );
  }

  if (!ready) return <Loading />;
  if (!detail || !draft) {
    return (
      <Shell>
        {error ? (
          <Alert>
            {error}{' '}
            <Link href="/admin" className="underline">
              {en.review.back}
            </Link>
          </Alert>
        ) : (
          <Loading />
        )}
      </Shell>
    );
  }

  const docUrl = docs[doc];
  const update = (next: Partial<ReviewDraft>) => setDraft((d) => (d ? { ...d, ...next } : d));

  return (
    <Shell>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin">
            <ArrowLeft className="size-4" aria-hidden /> {en.review.back}
          </Link>
        </Button>
        <h1 className="text-lg font-semibold">
          {detail.year ? `${detail.year} · Q${detail.paper_number}` : detail.source} ·{' '}
          {en.mediums[detail.medium] ?? detail.medium}
        </h1>
        <span className="text-sm text-slate-500">
          {en.review.version(detail.version.number)}
          {detail.version.model ? ` · ${en.review.readBy(detail.version.model)}` : ''}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* The scan, beside the editable question */}
        <Card className="flex min-h-[70vh] flex-col p-2">
          <div className="mb-2 flex items-center gap-2">
            {(['scan', 'scheme'] as const).map((d) => (
              <Button
                key={d}
                size="sm"
                variant={doc === d ? 'default' : 'outline'}
                onClick={() => setDoc(d)}
                disabled={!docs[d]}
              >
                {d === 'scan' ? en.review.scan : en.review.scheme}
              </Button>
            ))}
            {docUrl && (
              <a
                href={docUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="ml-auto inline-flex items-center gap-1 text-sm text-brand hover:underline"
              >
                {en.review.openScan} <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
          {docUrl ? (
            <iframe
              title={doc === 'scan' ? en.review.scan : en.review.scheme}
              src={docUrl}
              className="min-h-[65vh] w-full flex-1 rounded border-0 bg-slate-100"
            />
          ) : (
            <p className="p-6 text-center text-sm text-slate-500">{en.review.noScan}</p>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="space-y-1">
            <h2 className="text-sm font-semibold">{en.review.flags}</h2>
            <ul className="text-sm">
              {detail.items.map((item) => (
                <li key={item.reason}>
                  {en.reasons[item.reason]}
                  {Object.keys(item.details).length > 0 && (
                    <span className="text-slate-500"> · {JSON.stringify(item.details)}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          {detail.context && detail.context.slug !== 'textbook' && (
            <Card className="space-y-1" data-testid="review-setting">
              <h2 className="text-sm font-semibold">{en.review.setting(detail.context.name)}</h2>
              <p className="text-sm text-slate-700 dark:text-slate-300">{en.review.settingCheck}</p>
            </Card>
          )}

          {detail.blocked_names.length > 0 && (
            <Card
              className="space-y-1 border-red-300 dark:border-red-800"
              data-testid="review-blocked-names"
              role="alert"
            >
              <h2 className="text-sm font-semibold text-red-800 dark:text-red-300">
                {en.review.blockedNames(detail.blocked_names)}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {en.review.blockedNamesFix}
              </p>
            </Card>
          )}

          {detail.reports.length > 0 && (
            <Card className="space-y-2" data-testid="student-reports">
              <h2 className="text-sm font-semibold">{en.review.reports(detail.reports.length)}</h2>
              {detail.status === 'in_review' && (
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  {en.review.hiddenNotice}
                </p>
              )}
              <ul className="space-y-1 text-sm">
                {detail.reports.map((report, i) => (
                  <li key={i}>
                    <span className="font-medium">{en.reportReasons[report.reason]}</span>
                    <span className="text-slate-500">
                      {' '}
                      · {en.review.reportVersion(report.version)} ·{' '}
                      {new Date(report.created_at).toLocaleDateString('en-GB', {
                        timeZone: 'Asia/Colombo',
                      })}
                    </span>
                    <p lang={detail.medium} className="text-slate-700 dark:text-slate-300">
                      {report.note ?? <span className="text-slate-400">{en.review.noNote}</span>}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">{en.review.reportsClose}</p>
            </Card>
          )}

          <Card className="space-y-4">
            <div>
              <Label htmlFor="stem">{en.review.stem}</Label>
              <Textarea
                id="stem"
                lang={detail.medium}
                rows={5}
                value={draft.stem}
                onChange={(e) => update({ stem: e.target.value })}
              />
            </div>

            {detail.version.diagram_path && images[detail.version.diagram_path] && (
              <div>
                <Label>{en.review.diagram}</Label>
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img
                  src={images[detail.version.diagram_path]}
                  alt={en.review.diagram}
                  className="max-h-64 rounded border border-slate-200 bg-white"
                />
              </div>
            )}

            <fieldset>
              <legend className="mb-1 text-sm font-medium">
                {en.review.options} · {en.review.answer}
              </legend>
              <div className="space-y-2">
                {draft.options.map((option: QuestionOption, i: number) => {
                  const n = i + 1;
                  const correct = draft.correctOption === n;
                  return (
                    <div
                      key={n}
                      className={cn(
                        'flex items-center gap-2 rounded-md p-1',
                        correct && 'bg-green-50 ring-1 ring-ok dark:bg-green-950',
                      )}
                    >
                      <input
                        type="radio"
                        name="answer"
                        aria-label={`${en.review.answer}: ${n}`}
                        checked={correct}
                        onChange={() => update({ correctOption: n })}
                        className="size-4 accent-[var(--color-ok)]"
                      />
                      <span className="w-6 text-sm font-medium">({n})</span>
                      {typeof option === 'string' ? (
                        <Input
                          aria-label={en.review.option(n)}
                          lang={detail.medium}
                          value={option}
                          onChange={(e) =>
                            update({ options: setOption(draft.options, i, e.target.value) })
                          }
                        />
                      ) : images[option.image] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                        <img
                          src={images[option.image]}
                          alt={`${en.review.pictureOption} ${n}`}
                          className="max-h-24 rounded border border-slate-200 bg-white"
                        />
                      ) : (
                        <span className="text-sm text-slate-500">{en.review.pictureOption}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="topic">{en.review.topic}</Label>
                <Select
                  id="topic"
                  value={draft.topicCode}
                  onChange={(e) => update({ topicCode: e.target.value })}
                >
                  {!topics.some((t) => t.code === draft.topicCode) && (
                    <option value={draft.topicCode}>{draft.topicCode || '—'}</option>
                  )}
                  {topics.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="level">{en.review.level}</Label>
                <Select
                  id="level"
                  value={String(draft.difficulty)}
                  onChange={(e) => update({ difficulty: Number(e.target.value) as 1 | 2 | 3 })}
                >
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </Select>
              </div>
            </div>
          </Card>

          <Card className="space-y-2">
            <h2 className="text-sm font-semibold">{en.review.explanation}</h2>
            <Explanation detail={detail} />
          </Card>

          {error && <Alert>{error}</Alert>}
          {notice && <Alert tone="ok">{notice}</Alert>}
          {edited && <Alert tone="info">{en.review.edited}</Alert>}

          {rejecting ? (
            <Card className="space-y-2">
              <Label htmlFor="note">{en.review.rejectNote}</Label>
              <Textarea
                id="note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex gap-2">
                <Button variant="danger" disabled={busy} onClick={reject}>
                  {en.review.confirmReject}
                </Button>
                <Button variant="outline" onClick={() => setRejecting(false)}>
                  {en.review.cancel}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="flex flex-wrap gap-2">
              {edited ? (
                <Button variant="success" disabled={busy} onClick={saveAndApprove}>
                  <Check className="size-4" aria-hidden /> {en.review.saveAndApprove}
                </Button>
              ) : (
                <Button
                  variant="success"
                  disabled={
                    busy || detail.correct_option === null || detail.blocked_names.length > 0
                  }
                  onClick={approve}
                >
                  <Check className="size-4" aria-hidden /> {en.review.approve}
                </Button>
              )}
              <Button variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
                <X className="size-4" aria-hidden /> {en.review.reject}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Explanation({ detail }: { detail: ReviewDetail }) {
  const e = detail.explanation;
  const empty = !e.theory && !e.formula && !(e.steps && e.steps.length);
  if (empty) return <p className="text-sm text-slate-500">{en.review.noExplanation}</p>;
  return (
    <div lang={detail.medium} className="space-y-2 text-sm">
      {e.theory && <p>{e.theory}</p>}
      {e.formula && <p className="font-mono">{e.formula}</p>}
      {e.steps && (
        <ol className="list-decimal pl-5">
          {e.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
