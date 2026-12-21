'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Card } from '@/components/ui/field';
import { CodeForm } from '@/components/admin/code-form';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { supabase } from '@/lib/supabase';
import { useAccess } from '@/lib/use-access';

type Enrolment = { factorId: string; qr: string; secret: string };

export default function MfaSetupPage() {
  const router = useRouter();
  const { ready } = useAccess('mfa-setup');
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    (async () => {
      const sb = supabase();
      // A setup left half-done earlier is replaced, so the code on screen is always current.
      const { data: factors } = await sb.auth.mfa.listFactors();
      for (const f of factors?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified')
          await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrolError } = await sb.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator app',
      });
      if (!live) return;
      if (enrolError || !data) setError(true);
      else setEnrolment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
    return () => {
      live = false;
    };
  }, [ready]);

  async function verify(code: string) {
    if (!enrolment) return false;
    const { error: verifyError } = await supabase().auth.mfa.challengeAndVerify({
      factorId: enrolment.factorId,
      code,
    });
    if (verifyError) return false;
    router.replace('/admin');
    return true;
  }

  if (!ready) return <Loading />;
  return (
    <Shell>
      <Card className="mx-auto mt-10 max-w-md space-y-4">
        <h1 className="text-lg font-semibold">{en.mfa.setupTitle}</h1>
        <p className="text-sm">{en.mfa.setupBody}</p>
        {error && <Alert>{en.errors.unknown}</Alert>}
        {enrolment && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- an inline SVG data URL from Supabase */}
            <img
              src={enrolment.qr}
              alt=""
              width={192}
              height={192}
              className="mx-auto rounded bg-white p-2"
            />
            <div className="text-sm">
              <span className="text-slate-500">{en.mfa.secretLabel}: </span>
              <code data-testid="totp-secret" className="break-all">
                {enrolment.secret}
              </code>
            </div>
            <CodeForm onSubmit={verify} />
          </>
        )}
      </Card>
    </Shell>
  );
}
