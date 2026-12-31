'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  GRANT_DAY_CHOICES,
  GRANT_REASON_MAX,
  type AdminStudentPayments,
  type AdminSubscription,
} from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label, Select } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import {
  colomboDate,
  endGrant,
  grantPremium,
  loadPayments,
  studentLabel,
} from '@/lib/admin-payments';
import { useAccess } from '@/lib/use-access';

/**
 * AD-14 · one student's payment history (Play, PayHere, agent and grants by hand), and Premium
 * by hand for support cases. Admins only; every grant and end is audited on the server.
 */
export default function StudentPaymentsPage() {
  const { ready } = useAccess('ok');
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<AdminStudentPayments | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [days, setDays] = useState<number>(30);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState<string | null>(null);
  const [endReason, setEndReason] = useState('');

  const load = useCallback(async () => {
    setError(null);
    const result = await loadPayments(id);
    if (!result.ok) {
      setError(en.paymentErrors[result.error]);
      return;
    }
    setData(result.data);
  }, [id]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  async function grant() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await grantPremium(id, days, reason);
    setBusy(false);
    setConfirming(false);
    if (!result.ok) {
      setError(en.paymentErrors[result.error]);
      return;
    }
    setReason('');
    setNotice(en.students.granted(colomboDate(result.data.period_end)));
    await load();
  }

  async function end(sub: AdminSubscription) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await endGrant(sub.id, endReason);
    setBusy(false);
    if (!result.ok) {
      setError(en.paymentErrors[result.error]);
      return;
    }
    setEnding(null);
    setEndReason('');
    setNotice(en.students.ended);
    await load();
  }

  if (!ready) return <Loading />;

  return (
    <Shell>
      <Link href="/admin/students" className="mb-3 inline-block text-sm text-brand hover:underline">
        ← {en.students.backToSearch}
      </Link>

      {error && (
        <Alert className="mb-4" data-testid="payments-error">
          {error}{' '}
          {!data && (
            <button className="underline" onClick={() => void load()}>
              {en.retry}
            </button>
          )}
        </Alert>
      )}
      {notice && (
        <Alert tone="ok" className="mb-4" data-testid="payments-notice">
          {notice}
        </Alert>
      )}

      {!data ? (
        !error && <Loading />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div>
            <h1 className="text-xl font-semibold">{studentLabel(data.student)}</h1>
            <p className="mb-4 text-sm text-slate-500">
              {[
                data.student.phone,
                data.student.exam_year ? `A/L ${data.student.exam_year}` : null,
                en.students.joined(colomboDate(data.student.joined_at)),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p
              className={`mb-4 inline-block rounded px-2 py-1 text-sm font-medium ${
                data.premium
                  ? 'bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-100'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
              data-testid="payments-plan"
            >
              {data.premium ? en.students.nowPremium : en.students.nowFree}
            </p>

            <h2 className="mb-2 font-semibold">{en.students.historyTitle}</h2>
            {data.subscriptions.length === 0 ? (
              <Card className="text-center text-slate-500" data-testid="history-empty">
                {en.students.historyEmpty}
              </Card>
            ) : (
              <Card className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    <tr>
                      <th className="px-3 py-2">{en.students.history.source}</th>
                      <th className="px-3 py-2">{en.students.history.plan}</th>
                      <th className="px-3 py-2">{en.students.history.status}</th>
                      <th className="px-3 py-2">{en.students.history.started}</th>
                      <th className="px-3 py-2">{en.students.history.until}</th>
                      <th className="px-3 py-2">{en.students.history.note}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.subscriptions.map((s) => (
                      <tr
                        key={s.id}
                        data-testid="history-row"
                        className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                      >
                        <td className="px-3 py-2">{en.students.sources[s.source]}</td>
                        <td className="px-3 py-2">{en.students.plans[s.plan]}</td>
                        <td className="px-3 py-2">{en.students.statuses[s.status]}</td>
                        <td className="whitespace-nowrap px-3 py-2">{colomboDate(s.created_at)}</td>
                        <td className="whitespace-nowrap px-3 py-2">{colomboDate(s.period_end)}</td>
                        <td className="px-3 py-2">{s.note ?? '—'}</td>
                        <td className="px-3 py-2">
                          {s.can_end && ending !== s.id && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEnding(s.id);
                                setEndReason('');
                              }}
                              data-testid="grant-end"
                            >
                              {en.students.end}
                            </Button>
                          )}
                          {ending === s.id && (
                            <div className="flex min-w-56 flex-col gap-2" role="alertdialog">
                              <Label htmlFor={`end-${s.id}`}>{en.students.endReason}</Label>
                              <Input
                                id={`end-${s.id}`}
                                data-testid="grant-end-reason"
                                value={endReason}
                                maxLength={GRANT_REASON_MAX}
                                onChange={(e) => setEndReason(e.target.value)}
                              />
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEnding(null)}
                                  disabled={busy}
                                >
                                  {en.students.cancel}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => void end(s)}
                                  disabled={busy}
                                  data-testid="grant-end-yes"
                                >
                                  {en.students.endYes}
                                </Button>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>

          <Card className="h-fit">
            <h2 className="mb-1 font-semibold">{en.students.grantTitle}</h2>
            <p className="mb-3 text-sm text-slate-500">{en.students.grantBody}</p>
            <Label htmlFor="grant-days">{en.students.days}</Label>
            <Select
              id="grant-days"
              data-testid="grant-days"
              className="mb-3"
              value={String(days)}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setConfirming(false);
              }}
            >
              {GRANT_DAY_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {en.students.dayChoice(n)}
                </option>
              ))}
            </Select>
            <Label htmlFor="grant-reason">{en.students.reason}</Label>
            <Input
              id="grant-reason"
              data-testid="grant-reason"
              className="mb-3"
              value={reason}
              maxLength={GRANT_REASON_MAX}
              onChange={(e) => {
                setReason(e.target.value);
                setConfirming(false);
              }}
            />
            {!confirming ? (
              <Button
                className="w-full"
                onClick={() => setConfirming(true)}
                disabled={busy}
                data-testid="grant"
              >
                {en.students.grant}
              </Button>
            ) : (
              <div role="alertdialog" className="flex flex-col gap-2">
                <p className="text-sm">
                  {en.students.grantConfirm(
                    en.students.dayChoice(days),
                    studentLabel(data.student),
                  )}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
                    {en.students.cancel}
                  </Button>
                  <Button
                    variant="success"
                    className="flex-1"
                    onClick={() => void grant()}
                    disabled={busy}
                    data-testid="grant-yes"
                  >
                    {en.students.grantYes}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </Shell>
  );
}
