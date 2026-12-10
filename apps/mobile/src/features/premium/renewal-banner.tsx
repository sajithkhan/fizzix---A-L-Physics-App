import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PlanSubscription } from '@fizzix/shared';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { dayLabel } from '@/lib/reset-date';
import { radius, space, useTheme } from '@/theme';
import { openPlaySubscriptions } from './billing';
import { loadPlan } from './plan';
import { restorePurchases } from './restore';
import { loadPurchaseContext } from './subscribe';

/**
 * ST-52 · on Home, only when a renewal payment failed: during Google's grace period
 * ("Reload to keep Premium", Premium still on) or after it (Premium paused, free plan,
 * progress kept). "Fix payment in Google Play" opens Play's page; coming back re-checks with
 * Google. Shows nothing otherwise. State comes from the server (Play notifications, ADR-0032).
 */
export function RenewalBanner() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [sub, setSub] = useState<PlanSubscription | null>(null);
  const awayInPlay = useRef(false);

  const load = useCallback(async () => {
    const result = await loadPlan();
    setSub(result.ok ? result.plan.subscription : null);
  }, []);

  useEffect(() => {
    void load();
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || !awayInPlay.current) return;
      awayInPlay.current = false;
      void restorePurchases().then(load);
    });
    return () => listener.remove();
  }, [load]);

  if (!sub || (sub.status !== 'grace' && sub.status !== 'on_hold')) return null;
  const grace = sub.status === 'grace';

  const fix = async () => {
    analytics.track('renewal_fix_opened', { status: sub.status });
    const ctx = await loadPurchaseContext();
    awayInPlay.current = await openPlaySubscriptions(ctx.ok ? ctx.context.product_id : null);
  };

  return (
    <View
      testID="renewal-banner"
      accessibilityRole="alert"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.danger }]}
    >
      <Text testID="renewal-banner-title" style={[styles.title, { color: colors.text }]}>
        {t(grace ? 'renewal.graceTitle' : 'renewal.holdTitle')}
      </Text>
      <Text testID="renewal-banner-body" style={[styles.body, { color: colors.textMuted }]}>
        {grace
          ? t('renewal.graceBody', { date: dayLabel(t, new Date(sub.period_end)) })
          : t('renewal.holdBody')}
      </Text>
      <TextButton testID="renewal-banner-fix" label={t('renewal.fix')} onPress={() => void fix()} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.xs },
  title: { fontSize: 16, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 21 },
});
