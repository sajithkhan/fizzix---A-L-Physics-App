'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CONTENT_BATCH_PAGE_SIZE, type ContentBatch } from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import {
  batchSummary,
  batchTitle,
  colomboDateTime,
  loadBatches,
  rollBack,
} from '@/lib/content-batches';
import { useAccess } from '@/lib/use-access';

/**
 * AD-15 · every action or release run that changed what students see, newest first, and
 * rolling one back in one action. Admins only; the server audits every roll back.
 */
export default function ContentChangesPage() {
  const { ready } = useAccess('ok');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ContentBatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const result = await loadBatches(page);
      if (!result.ok) {
        setError(en.changeErrors[result.error]);
        setRows([]);
        return;
      }
      setRows(result.data);
    } catch {
      setError(en.changeErrors.offline);
      setRows([]);
    }
  }, [page]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  async function confirm(batch: ContentBatch) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await rollBack(batch, reason);
      if (!result.ok) {
        setError(en.changeErrors[result.error]);
        if (result.error === 'batch_changed' || result.error === 'already_rolled_back') {
          setOpen(null);
          await load();
        }
        return;
      }
      setOpen(null);
      setReason('');
      setNotice(en.changes.done(result.data.restored, result.data.skipped));
      await load();
    } catch {
      setError(en.changeErrors.offline);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <Loading />;

  return (
    <Shell>
      <Link href="/admin" className="mb-3 inline-block text-sm text-brand hover:underline">
        ← {en.students.back}
      </Link>
      <h1 className="mb-1 text-xl font-semibold">{en.changes.title}</h1>
      <p className="mb-4 max-w-3xl text-sm text-slate-500">{en.changes.body}</p>

      {notice && (
        <Alert tone="ok" className="mb-4" data-testid="changes-notice">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert className="mb-4" data-testid="changes-error">
          {error}
        </Alert>
      )}

      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        !error && (
          <Card className="text-center text-slate-500" data-testid="changes-empty">
            {en.changes.empty}
          </Card>
        )
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((b) => (
            <Card key={b.id} data-testid="change-row" className="flex flex-wrap items-start gap-3">
              <div className="mr-auto min-w-60">
                <p className="font-medium">{batchTitle(b)}</p>
                <p className="text-sm text-slate-500">
                  {colomboDateTime(b.created_at)} · {batchSummary(b)}
                </p>
                {b.rolled_back_at && (
                  <p
                    className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-900/40 dark:text-amber-200"
                    data-testid="change-rolled-back"
                  >
                    {en.changes.rolledBack(colomboDateTime(b.rolled_back_at))}
                  </p>
                )}
              </div>
              {!b.rolled_back_at && open !== b.id && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpen(b.id);
                    setReason('');
                    setNotice(null);
                  }}
                  data-testid="change-rollback"
                >
                  {en.changes.rollBack}
                </Button>
              )}
              {open === b.id && (
                <div role="alertdialog" className="flex w-full flex-col gap-2 sm:w-96">
                  <p className="text-sm">{en.changes.confirm(b.changes)}</p>
                  <Label htmlFor={`reason-${b.id}`}>{en.changes.reason}</Label>
                  <Input
                    id={`reason-${b.id}`}
                    data-testid="change-reason"
                    value={reason}
                    maxLength={200}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setOpen(null)} disabled={busy}>
                      {en.changes.cancel}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => void confirm(b)}
                      disabled={busy}
                      data-testid="change-rollback-yes"
                    >
                      {en.changes.yes}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
          <div className="flex justify-between">
            <Button variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              {en.changes.newer}
            </Button>
            <Button
              variant="ghost"
              disabled={rows.length < CONTENT_BATCH_PAGE_SIZE}
              onClick={() => setPage((p) => p + 1)}
            >
              {en.changes.older}
            </Button>
          </div>
        </div>
      )}
    </Shell>
  );
}
