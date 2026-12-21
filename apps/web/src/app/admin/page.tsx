'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  REVIEW_PAGE_SIZE,
  parseReviewQueue,
  reviewReason,
  type ReviewQueueRow,
} from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Select } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { errorCodeOf } from '@/lib/review';
import { filterArgs, loadFilters, saveFilters, type QueueFilters } from '@/lib/queue-filters';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/use-access';

type Filters = QueueFilters;

export default function QueuePage() {
  const { ready } = useAccess('ok');
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ReviewQueueRow[] | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setRows(null);
    const { data, error: rpcError } = await supabase().rpc('review_queue', {
      ...filterArgs(filters),
      p_limit: REVIEW_PAGE_SIZE,
      p_offset: page * REVIEW_PAGE_SIZE,
    });
    if (rpcError) {
      setError(en.errors[errorCodeOf(rpcError)]);
      setRows([]);
      return;
    }
    setRows(parseReviewQueue(data));
  }, [filters, page]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  useEffect(() => {
    if (!ready) return;
    void supabase()
      .from('past_papers')
      .select('year')
      .eq('kind', 'paper')
      .then(({ data }) => {
        const all = (data ?? []).map((r: { year: number }) => r.year);
        setYears([...new Set(all)].sort((a, b) => b - a));
      });
  }, [ready]);

  function change(next: Partial<Filters>) {
    setFilters((f) => {
      const updated = { ...f, ...next };
      saveFilters(updated);
      return updated;
    });
    setPage(0);
  }

  if (!ready) return <Loading />;
  const total = rows?.[0]?.total ?? 0;
  const filtered = Boolean(filters.reason || filters.medium || filters.year);
  const lastPage = Math.max(0, Math.ceil(total / REVIEW_PAGE_SIZE) - 1);

  return (
    <Shell>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-xl font-semibold">
          {en.queue.title}
          {rows && total > 0 && (
            <span className="ml-2 text-sm font-normal text-slate-500">{en.queue.total(total)}</span>
          )}
        </h1>
        <Select
          aria-label={en.queue.columns.reason}
          className="w-48"
          value={filters.reason}
          onChange={(e) => change({ reason: e.target.value as Filters['reason'] })}
        >
          <option value="">{en.queue.allReasons}</option>
          {reviewReason.options.map((r) => (
            <option key={r} value={r}>
              {en.reasons[r]}
            </option>
          ))}
        </Select>
        <Select
          aria-label={en.queue.columns.medium}
          className="w-40"
          value={filters.medium}
          onChange={(e) => change({ medium: e.target.value as Filters['medium'] })}
        >
          <option value="">{en.queue.allMediums}</option>
          <option value="ta">{en.mediums.ta}</option>
          <option value="si">{en.mediums.si}</option>
        </Select>
        <Select
          aria-label="Year"
          className="w-32"
          value={filters.year}
          onChange={(e) => change({ year: e.target.value })}
        >
          <option value="">{en.queue.allYears}</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </Select>
      </div>

      {error && (
        <Alert className="mb-4">
          {error}{' '}
          <button className="underline" onClick={() => void load()}>
            {en.retry}
          </button>
        </Alert>
      )}

      {rows === null ? (
        <Loading />
      ) : rows.length === 0 && !error ? (
        <Card className="text-center text-slate-500">
          {filtered ? en.queue.emptyFiltered : en.queue.empty}
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr>
                <th className="px-3 py-2">{en.queue.columns.paper}</th>
                <th className="px-3 py-2">{en.queue.columns.question}</th>
                <th className="px-3 py-2">{en.queue.columns.reason}</th>
                <th className="px-3 py-2">{en.queue.columns.medium}</th>
                <th className="px-3 py-2">{en.queue.columns.topic}</th>
                <th className="px-3 py-2">{en.queue.columns.level}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.question_id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <td className="whitespace-nowrap px-3 py-2">
                    {row.year ? `${row.year} · Q${row.paper_number}` : '—'}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/admin/review/${row.question_id}`}
                      className="line-clamp-2 text-brand hover:underline"
                      data-testid="queue-item"
                    >
                      {row.stem}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{row.reasons.map((r) => en.reasons[r]).join(', ')}</td>
                  <td className="px-3 py-2">{en.mediums[row.medium] ?? row.medium}</td>
                  <td className="px-3 py-2">{row.topic_code ?? '—'}</td>
                  <td className="px-3 py-2">{row.difficulty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {total > REVIEW_PAGE_SIZE && (
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            {en.queue.previous}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => p + 1)}
          >
            {en.queue.next}
          </Button>
        </div>
      )}
    </Shell>
  );
}
