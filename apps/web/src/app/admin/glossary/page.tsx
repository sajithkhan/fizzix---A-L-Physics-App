'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { GlossaryTerm } from '@fizzix/shared';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label, Textarea } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import {
  filterTerms,
  loadSetup,
  loadTerms,
  removeTerm,
  saveTerm,
  type GlossarySetup,
  type TermForm,
} from '@/lib/glossary';
import { useAccess } from '@/lib/use-access';
import { useIsAdmin } from '@/lib/use-is-admin';

/**
 * AD-10 · the glossary of exam terms: each concept with the word the real paper uses in every
 * exam medium. Staff read it; admins add, change and remove terms (the server checks and
 * audits). Generation prompts include it (pipeline/glossary).
 */
export default function GlossaryPage() {
  const { ready } = useAccess('ok');
  const isAdmin = useIsAdmin(ready);
  const [setup, setSetup] = useState<GlossarySetup | null>(null);
  const [rows, setRows] = useState<GlossaryTerm[] | null>(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<TermForm | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const [s, t] = await Promise.all([loadSetup(), loadTerms()]);
      if (!s.ok || !t.ok) {
        setError(en.glossaryErrors[!s.ok ? s.error : !t.ok ? t.error : 'unknown']);
        setRows([]);
        return;
      }
      setSetup(s.data);
      setRows(t.data);
    } catch {
      setError(en.glossaryErrors.offline);
      setRows([]);
    }
  }, []);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  function blank(): TermForm {
    return {
      id: null,
      concept: '',
      terms: Object.fromEntries((setup?.mediums ?? []).map((m) => [m.code, ''])),
      note: '',
    };
  }

  function start(next: TermForm) {
    setForm(next);
    setRemoving(null);
    setError(null);
    setNotice(null);
  }

  async function save() {
    if (!setup || !form) return;
    setBusy(true);
    setError(null);
    try {
      const result = await saveTerm(setup, form);
      if (!result.ok) {
        setError(en.glossaryErrors[result.error]);
        if (result.error === 'unknown_term') {
          setForm(null);
          await load();
        }
        return;
      }
      setForm(null);
      setNotice(en.glossary.saved);
      await load();
    } catch {
      setError(en.glossaryErrors.offline);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await removeTerm(id);
      if (!result.ok && result.error !== 'unknown_term') {
        setError(en.glossaryErrors[result.error]);
        return;
      }
      setRemoving(null);
      setNotice(result.ok ? en.glossary.removed : en.glossaryErrors.unknown_term);
      await load();
    } catch {
      setError(en.glossaryErrors.offline);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <Loading />;
  const shown = rows ? filterTerms(rows, search) : [];

  const editor = form && setup && (
    <Card className="flex flex-col gap-3" data-testid="glossary-form">
      <div>
        <Label htmlFor="glossary-concept">{en.glossary.concept}</Label>
        <Input
          id="glossary-concept"
          data-testid="glossary-concept"
          value={form.concept}
          maxLength={80}
          placeholder={en.glossary.conceptHint}
          onChange={(e) => setForm({ ...form, concept: e.target.value })}
        />
      </div>
      {setup.mediums.map((m) => (
        <div key={m.code}>
          <Label htmlFor={`glossary-term-${m.code}`}>
            {en.glossary.term(en.mediums[m.code] ?? m.name)}
          </Label>
          <Input
            id={`glossary-term-${m.code}`}
            data-testid={`glossary-term-${m.code}`}
            lang={m.code}
            value={form.terms[m.code] ?? ''}
            maxLength={120}
            onChange={(e) =>
              setForm({ ...form, terms: { ...form.terms, [m.code]: e.target.value } })
            }
          />
        </div>
      ))}
      <div>
        <Label htmlFor="glossary-note">{en.glossary.note}</Label>
        <Textarea
          id="glossary-note"
          data-testid="glossary-note"
          value={form.note}
          maxLength={300}
          rows={2}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>
          {en.glossary.cancel}
        </Button>
        <Button onClick={() => void save()} disabled={busy} data-testid="glossary-save">
          {en.glossary.save}
        </Button>
      </div>
    </Card>
  );

  return (
    <Shell>
      <Link href="/admin" className="mb-3 inline-block text-sm text-brand hover:underline">
        ← {en.students.back}
      </Link>
      <div className="mb-1 flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-xl font-semibold">
          {en.glossary.title}
          {rows && rows.length > 0 && (
            <span className="ml-2 text-sm font-normal text-slate-500">
              {en.glossary.count(rows.length)}
            </span>
          )}
        </h1>
        {isAdmin && setup && form === null && (
          <Button onClick={() => start(blank())} data-testid="glossary-add">
            {en.glossary.add}
          </Button>
        )}
      </div>
      <p className="mb-4 max-w-3xl text-sm text-slate-500">{en.glossary.body}</p>
      {!isAdmin && rows && (
        <p className="mb-4 text-sm text-slate-500" data-testid="glossary-read-only">
          {en.glossary.readOnly}
        </p>
      )}

      {notice && (
        <Alert tone="ok" className="mb-4" data-testid="glossary-notice">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert className="mb-4" data-testid="glossary-error">
          {error}
        </Alert>
      )}
      {form && form.id === null && <div className="mb-4">{editor}</div>}

      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        !error &&
        !form && (
          <Card className="text-center text-slate-500" data-testid="glossary-empty">
            {en.glossary.empty}
          </Card>
        )
      ) : (
        <>
          <Input
            aria-label={en.glossary.search}
            placeholder={en.glossary.search}
            className="mb-3 max-w-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="glossary-search"
          />
          {shown.length === 0 && (
            <Card className="text-center text-slate-500" data-testid="glossary-no-match">
              {en.glossary.noMatch}
            </Card>
          )}
          <div className="flex flex-col gap-2">
            {shown.map((r) =>
              form?.id === r.id ? (
                <div key={r.id}>{editor}</div>
              ) : (
                <Card key={r.id} data-testid="glossary-row" className="flex flex-wrap gap-3">
                  <div className="mr-auto min-w-60">
                    <p className="font-medium">{r.concept}</p>
                    <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                      {(setup?.mediums ?? []).map((m) => (
                        <div key={m.code} className="contents">
                          <dt className="text-slate-500">{en.mediums[m.code] ?? m.name}</dt>
                          <dd lang={m.code} data-testid={`glossary-row-${m.code}`}>
                            {r.terms[m.code] ?? '—'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {r.note && <p className="mt-1 text-xs text-slate-500">{r.note}</p>}
                  </div>
                  {isAdmin && removing !== r.id && (
                    <div className="flex items-start gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        data-testid="glossary-edit"
                        onClick={() =>
                          start({
                            id: r.id,
                            concept: r.concept,
                            terms: { ...r.terms },
                            note: r.note ?? '',
                          })
                        }
                      >
                        {en.glossary.edit}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        data-testid="glossary-remove"
                        onClick={() => {
                          setRemoving(r.id);
                          setForm(null);
                          setNotice(null);
                        }}
                      >
                        {en.glossary.remove}
                      </Button>
                    </div>
                  )}
                  {removing === r.id && (
                    <div role="alertdialog" className="flex w-full flex-col gap-2 sm:w-96">
                      <p className="text-sm">{en.glossary.confirmRemove(r.concept)}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setRemoving(null)} disabled={busy}>
                          {en.glossary.cancel}
                        </Button>
                        <Button
                          variant="danger"
                          onClick={() => void remove(r.id)}
                          disabled={busy}
                          data-testid="glossary-remove-yes"
                        >
                          {en.glossary.yesRemove}
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              ),
            )}
          </div>
        </>
      )}
    </Shell>
  );
}
