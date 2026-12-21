'use client';

import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/field';
import { CodeForm } from '@/components/admin/code-form';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/use-access';

export default function MfaVerifyPage() {
  const router = useRouter();
  const { ready } = useAccess('mfa-verify');

  async function verify(code: string) {
    const sb = supabase();
    const { data: factors } = await sb.auth.mfa.listFactors();
    const factor = (factors?.totp ?? []).find((f) => f.status === 'verified');
    if (!factor) return false;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) return false;
    router.replace('/admin');
    return true;
  }

  if (!ready) return <Loading />;
  return (
    <Shell>
      <Card className="mx-auto mt-16 max-w-sm space-y-3">
        <h1 className="text-lg font-semibold">{en.mfa.verifyTitle}</h1>
        <p className="text-sm">{en.mfa.verifyBody}</p>
        <CodeForm onSubmit={verify} />
      </Card>
    </Shell>
  );
}
