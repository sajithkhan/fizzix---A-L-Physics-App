'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Input, Label } from '@/components/ui/field';
import { en } from '@/i18n/en';

/** The 6-digit authenticator code box shared by setup and sign-in. */
export function CodeForm({ onSubmit }: { onSubmit: (code: string) => Promise<boolean> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    const ok = await onSubmit(code.replace(/\s/g, ''));
    setBusy(false);
    if (!ok) setFailed(true);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <Label htmlFor="code">{en.mfa.code}</Label>
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      {failed && <Alert>{en.mfa.failed}</Alert>}
      <Button type="submit" className="w-full" disabled={busy}>
        {en.mfa.submit}
      </Button>
    </form>
  );
}
