'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BLOCKED_NAME_KINDS, type BlockedName, type QuestionContext } from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label, Select } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { addName, loadContexts, loadNames, removeName, type NameForm } from '@/lib/blocked-names';
import { useAccess } from '@/lib/use-access';
import { useIsAdmin } from '@/lib/use-is-admin';

/**
 * ST-62 · the settings a question may be told in (read only here; they come from the
 * database), and the real people, brands and schools no question may name. Staff read both;
 * admins add and remove names (the server checks and audits). A question that uses a listed
 * name cannot go live, and generation prompts are told to avoid them (pipeline/settings).
 */
export default function NamesPage() {
  const { ready } = useAccess('ok');
  const isAdmin = useIsAdmin(ready);
  const [contexts, setContexts] = useState<QuestionContext[]>([]);
  const [rows, setRows] = useState<BlockedName[] | null>(null);
  const [form, setForm] = useState<NameForm | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const [c, n] = await Promise.all([loadContexts(), loadNames()]);
      if (!c.ok || !n.ok) {
        setError(en.namesErrors[!c.ok ? c.error : !n.ok ? n.error : 'unknown']);
        setRows([]);
        return;
      }
      setContexts(c.data);
      setRows(n.data);
    } catch {
      setError(en.namesErrors.offline);
      setRows([]);
    }
  }, []);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const result = await addName(form);
      if (!result.ok) {
        setError(en.namesErrors[result.error]);
        return;
      }
      setForm(null);
      setNotice(en.names.saved);
      await load();
    } catch {
      setError(en.namesErrors.offline);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await removeName(id);
      if (!result.ok && result.error !== 'unknown_name') {
        setError(en.namesErrors[result.error]);
        return;
      }
      setRemoving(null);
      setNotice(result.ok ? en.names.removed : en.namesErrors.unknown_name);
      await load();
    } catch {
      setError(en.namesErrors.offline);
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
      <h1 className="mb-1 text-xl font-semibold">{en.names.title}</h1>
      <p className="mb-4 max-w-3xl text-sm text-slate-500">{en.names.body}</p>

      {notice && (
        <Alert tone="ok" className="mb-4" data-testid="names-notice">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert className="mb-4" data-testid="names-error">
          {error}
        </Alert>
      )}

      {rows === null ? (
        <Loading />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="names-settings-title">
            <h2 id="names-settings-title" className="mb-2 font-semibold">
              {en.names.settings}
            </h2>
            <ul className="flex flex-col gap-2" data-testid="names-settings">
              {contexts.map((c) => (
                <li key={c.slug}>
                  <Card className="py-3">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-sm text-slate-500">{c.guidance}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="names-blocked-title">
            <div className="mb-2 flex items-end gap-3">
              <h2 id="names-blocked-title" className="mr-auto font-semibold">
                {en.names.blocked}
                {rows.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-slate-500">
                    {en.names.count(rows.length)}
                  </span>
                )}
              </h2>
              {isAdmin && form === null && (
                <Button
                  onClick={() => {
                    setForm({ term: '', kind: 'brand', note: '' });
                    setRemoving(null);
                    setError(null);
                    setNotice(null);
                  }}
                  data-testid="names-add"
                >
                  {en.names.add}
                </Button>
              )}
            </div>
            {!isAdmin && (
              <p className="mb-3 text-sm text-slate-500" data-testid="names-read-only">
                {en.names.readOnly}
              </p>
            )}

            {form && (
              <Card className="mb-3 flex flex-col gap-3" data-testid="names-form">
                <div>
                  <Label htmlFor="names-term">{en.names.term}</Label>
                  <Input
                    id="names-term"
                    data-testid="names-term"
                    value={form.term}
                    maxLength={80}
                    placeholder={en.names.termHint}
                    onChange={(e) => setForm({ ...form, term: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="names-kind">{en.names.kind}</Label>
                  <Select
                    id="names-kind"
                    data-testid="names-kind"
                    value={form.kind}
                    onChange={(e) => setForm({ ...form, kind: e.target.value as NameForm['kind'] })}
                  >
                    {BLOCKED_NAME_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {en.names.kinds[k]}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="names-note">{en.names.note}</Label>
                  <Input
                    id="names-note"
                    data-testid="names-note"
                    value={form.note}
                    maxLength={200}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                  />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>
                    {en.names.cancel}
                  </Button>
                  <Button onClick={() => void save()} disabled={busy} data-testid="names-save">
                    {en.names.save}
                  </Button>
                </div>
              </Card>
            )}

            {rows.length === 0 ? (
              !error &&
              !form && (
                <Card className="text-center text-slate-500" data-testid="names-empty">
                  {en.names.empty}
                </Card>
              )
            ) : (
              <ul className="flex flex-col gap-2">
                {rows.map((r) => (
                  <li key={r.id}>
                    <Card data-testid="names-row" className="flex flex-wrap items-start gap-3 py-3">
                      <div className="mr-auto">
                        <p className="font-medium">{r.term}</p>
                        <p className="text-sm text-slate-500">
                          {en.names.kinds[r.kind]}
                          {r.note ? ` · ${r.note}` : ''}
                        </p>
                      </div>
                      {isAdmin && removing !== r.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid="names-remove"
                          onClick={() => {
                            setRemoving(r.id);
                            setForm(null);
                            setNotice(null);
                          }}
                        >
                          {en.names.remove}
                        </Button>
                      )}
                      {removing === r.id && (
                        <div role="alertdialog" className="flex w-full flex-col gap-2">
                          <p className="text-sm">{en.names.confirmRemove(r.term)}</p>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              onClick={() => setRemoving(null)}
                              disabled={busy}
                            >
                              {en.names.cancel}
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() => void remove(r.id)}
                              disabled={busy}
                              data-testid="names-remove-yes"
                            >
                              {en.names.yesRemove}
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Shell>
  );
}
