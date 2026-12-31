'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { AdminStudentRow } from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { findStudents, studentLabel } from '@/lib/admin-payments';
import { useAccess } from '@/lib/use-access';

/** AD-14 · find a student by username or phone number, to see their payments. Admins only. */
export default function StudentsPage() {
  const { ready } = useAccess('ok');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<AdminStudentRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await findStudents(query);
    setBusy(false);
    if (!result.ok) {
      setError(en.paymentErrors[result.error]);
      setRows(null);
      return;
    }
    setRows(result.data);
  }

  if (!ready) return <Loading />;

  return (
    <Shell>
      <Link href="/admin" className="mb-3 inline-block text-sm text-brand hover:underline">
        ← {en.students.back}
      </Link>
      <h1 className="mb-4 text-xl font-semibold">{en.students.title}</h1>

      <Card className="mb-4 max-w-xl">
        <form onSubmit={(e) => void search(e)} className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Label htmlFor="student-query">{en.students.searchLabel}</Label>
            <Input
              id="student-query"
              data-testid="student-query"
              value={query}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy} data-testid="student-search">
            {en.students.search}
          </Button>
          <p className="w-full text-xs text-slate-500">{en.students.searchHint}</p>
        </form>
      </Card>

      {error && (
        <Alert className="mb-4" data-testid="payments-error">
          {error}
        </Alert>
      )}
      {busy && <Loading />}

      {!busy && rows && rows.length === 0 && (
        <Card className="text-center text-slate-500" data-testid="students-empty">
          {en.students.none}
        </Card>
      )}

      {!busy && rows && rows.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr>
                <th className="px-3 py-2">{en.students.columns.student}</th>
                <th className="px-3 py-2">{en.students.columns.phone}</th>
                <th className="px-3 py-2">{en.students.columns.examYear}</th>
                <th className="px-3 py-2">{en.students.columns.plan}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr
                  key={s.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <td className="px-3 py-2">
                    <Link
                      href={`/admin/students/${s.id}`}
                      className="text-brand hover:underline"
                      data-testid="student-row"
                    >
                      {studentLabel(s)}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{s.phone ?? '—'}</td>
                  <td className="px-3 py-2">{s.exam_year ?? '—'}</td>
                  <td className="px-3 py-2">
                    {s.premium ? en.students.premium : en.students.free}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </Shell>
  );
}
