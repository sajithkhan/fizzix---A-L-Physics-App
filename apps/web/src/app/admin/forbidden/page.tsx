'use client';

import { Card } from '@/components/ui/field';
import { Loading, Shell } from '@/components/admin/shell';
import { en } from '@/i18n/en';
import { useAccess } from '@/lib/use-access';

export default function ForbiddenPage() {
  const { ready } = useAccess('forbidden');
  if (!ready) return <Loading />;
  return (
    <Shell>
      <Card className="mx-auto mt-16 max-w-md">
        <h1 className="mb-2 text-lg font-semibold">{en.forbidden.title}</h1>
        <p className="text-sm">{en.forbidden.body}</p>
      </Card>
    </Shell>
  );
}
