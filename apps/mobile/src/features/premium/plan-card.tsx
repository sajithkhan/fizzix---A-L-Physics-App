import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatRupees, type MyPlan } from '@fizzix/shared';
import { PrimaryButton } from '@/components/primary-button';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { dayLabel } from '@/lib/reset-date';
import { radius, space, useTheme } from '@/theme';
import { openPlaySubscriptions } from './billing';
import { loadPlan } from './plan';
import { restorePurchases } from './restore';
import { RestoreButton } from './restore-button';
import { loadPurchaseContext } from './subscribe';
import { useRenewalReminder } from './use-renewal-reminder';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; plan: MyPlan };

/**
 * ST-46 · Settings › "Your plan": Free, or Premium with its renewal date. "Manage or cancel"
 * opens Google Play's subscriptions page (cancelling happens only there). When the student
 * comes back, the server checks the purchase with Google again, so a cancel shows at once:
 * "Premium until 8 Jan", no more charges. Every date and state comes from the server.
 */
export function PlanCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const awayInPlay = useRef(false);

  const load = useCallback(async () => {
    const result = await loadPlan();
    setState(result.ok ? { status: 'ready', plan: result.plan } : { status: 'error' });
  }, []);

  useEffect(() => {
    void load();
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || !awayInPlay.current) return;
      awayInPlay.current = false;
      void restorePurchases().then(load);
    });
    return () => sub.remove();
  }, [load]);

  const plan = state.status === 'ready' ? state.plan : null;
  useRenewalReminder(plan);

  const manage = async () => {
    analytics.track('subscription_manage_opened', {});
    const ctx = await loadPurchaseContext();
    awayInPlay.current = await openPlaySubscriptions(ctx.ok ? ctx.context.product_id : null);
  };

  const card = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
  ];

  if (state.status === 'loading') {
    return (
      <View testID="plan-loading" style={card}>
        <SkeletonBlock width="40%" height={18} />
        <SkeletonBlock width="70%" height={14} />
      </View>
    );
  }
  if (state.status === 'error' || !plan) {
    return (
      <View testID="plan-error" style={card}>
        <Text style={[styles.body, { color: colors.textMuted }]}>{t('plan.error')}</Text>
        <TextButton testID="plan-retry" label={t('states.retry')} onPress={() => void load()} />
      </View>
    );
  }

  const sub = plan.subscription;
  // ST-52: renewal still failing after the grace period: free plan, Premium paused.
  if (!plan.premium && sub?.status === 'on_hold') {
    return (
      <View testID="plan-card" style={card}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{t('plan.label')}</Text>
        <Text testID="plan-name" style={[styles.name, { color: colors.text }]}>
          {t('plan.free')}
        </Text>
        <Text testID="plan-detail" style={[styles.body, { color: colors.danger }]}>
          {t('plan.onHold')}
        </Text>
        <TextButton
          testID="plan-manage"
          label={t('plan.fixPayment')}
          onPress={() => void manage()}
        />
      </View>
    );
  }
  if (!plan.premium || !sub) {
    return (
      <View testID="plan-card" style={card}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{t('plan.label')}</Text>
        <Text testID="plan-name" style={[styles.name, { color: colors.text }]}>
          {t('plan.free')}
        </Text>
        <Text testID="plan-detail" style={[styles.body, { color: colors.textMuted }]}>
          {t('plan.freeDetail', {
            mcq: plan.free.mcq_per_unit,
            paper: plan.free.model_paper,
            photo: plan.free.photo,
          })}
        </Text>
        <PrimaryButton
          testID="settings-premium"
          label={t('plan.getPremium')}
          onPress={() => router.push('/premium')}
        />
        {/* ST-51: Premium bought on another phone and not showing here. */}
        <RestoreButton testID="plan-restore" onRestored={() => void load()} />
      </View>
    );
  }

  const date = dayLabel(t, new Date(sub.period_end));
  const price = formatRupees(plan.price_monthly_lkr);
  const detail =
    sub.source !== 'play'
      ? t('plan.until', { date })
      : sub.status === 'cancelled'
        ? t('plan.cancelled', { date })
        : sub.status === 'grace'
          ? t('plan.grace', { date })
          : t('plan.renews', { date, price });
  const action =
    sub.source !== 'play'
      ? null
      : sub.status === 'cancelled'
        ? t('plan.resubscribe')
        : sub.status === 'grace'
          ? t('plan.fixPayment')
          : t('plan.manage');

  return (
    <View testID="plan-card" style={card}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{t('plan.label')}</Text>
      <Text testID="plan-name" style={[styles.name, { color: colors.primary }]}>
        {t('plan.premium')}
      </Text>
      <Text
        testID="plan-detail"
        style={[styles.body, { color: sub.status === 'grace' ? colors.danger : colors.textMuted }]}
      >
        {detail}
      </Text>
      {action ? (
        <TextButton testID="plan-manage" label={action} onPress={() => void manage()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  name: { fontSize: 18, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 21 },
});
