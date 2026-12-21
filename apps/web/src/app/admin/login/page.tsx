'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Alert, Card, Input, Label } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/use-access';

export default function LoginPage() {
  const router = useRouter();
  const { ready } = useAccess('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (signInError) {
      setError(
        typeof navigator !== 'undefined' && !navigator.onLine ? en.errors.offline : en.login.failed,
      );
      return;
    }
    router.replace('/admin');
  }

  if (!ready) return <Loading />;
  return (
    <Shell signedIn={false}>
      <Card className="mx-auto mt-16 max-w-sm">
        <h1 className="mb-4 text-lg font-semibold">{en.login.title}</h1>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label htmlFor="email">{en.login.email}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="password">{en.login.password}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" disabled={busy}>
            {en.login.submit}
          </Button>
        </form>
      </Card>
    </Shell>
  );
}
