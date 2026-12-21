'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';
import { supabase } from '@/lib/supabase';

export function Shell({ children, signedIn = true }: { children: ReactNode; signedIn?: boolean }) {
  const router = useRouter();
  async function signOut() {
    await supabase().auth.signOut();
    router.replace('/admin/login');
  }
  return (
    <div className="min-h-full">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <span className="font-semibold">{en.appTitle}</span>
        {signedIn && (
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut className="size-4" aria-hidden /> {en.signOut}
          </Button>
        )}
      </header>
      <main className="mx-auto max-w-[1600px] p-4">{children}</main>
    </div>
  );
}

export function Loading() {
  return (
    <p className="p-8 text-center text-slate-500" role="status">
      {en.loading}
    </p>
  );
}
