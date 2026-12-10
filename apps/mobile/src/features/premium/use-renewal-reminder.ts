import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { formatRupees, type MyPlan } from '@fizzix/shared';
import { dayLabel } from '@/lib/reset-date';
import { syncRenewalReminder } from './reminder';

/**
 * ST-46 / ST-52 · keeps the "renews in 3 days" and "renews tomorrow" reminders in step with the plan the server returned:
 * scheduled for a renewing Play subscription, removed after cancelling. Asks for permission
 * only right after a purchase (`ask`), never on its own.
 */
export function useRenewalReminder(plan: MyPlan | null, ask = false) {
  const { t } = useTranslation();
  const sub = plan?.subscription ?? null;
  const key = plan
    ? `${plan.premium}|${sub?.status}|${sub?.period_end}|${sub?.renews}|${ask}`
    : null;

  useEffect(() => {
    if (!plan) return;
    void syncRenewalReminder(
      plan.premium ? sub : null,
      (days) => ({
        title: t(days === 1 ? 'plan.reminder.titleTomorrow' : 'plan.reminder.title'),
        body: sub
          ? t('plan.reminder.body', {
              price: formatRupees(plan.price_monthly_lkr),
              date: dayLabel(t, new Date(sub.period_end)),
            })
          : '',
      }),
      { askPermission: ask },
    );
    // Re-sync only when what the reminder depends on changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
