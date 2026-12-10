import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatRupees, toPlanLimit, type MyPlan } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { TextButton } from '@/components/text-button';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { analytics } from '@/lib/analytics';
import { dayLabel } from '@/lib/reset-date';
import { radius, space, useTheme } from '@/theme';
import { loadPlan, type PlanError } from './plan';
import { SubscribeBox } from './subscribe-box';
import { PayHelp } from './pay-help';
import { RestoreButton } from './restore-button';
import { loadPaymentCarriers } from './subscribe';
import { useSubscribe } from './use-subscribe';
import { useRenewalReminder } from './use-renewal-reminder';

type State =
  { status: 'loading' } | { status: 'error'; error: PlanError } | { status: 'ready'; plan: MyPlan };

/**
 * Screen 7 · Premium. ST-43: opens when a free monthly allowance runs out (`reason`, and for
 * questions the `unit`), or from Settings. Says which allowance ran out and when it comes
 * back (the 1st of next month, Sri Lanka time), compares Free with Premium and shows the
 * monthly price. Every number comes
 * from the server (public.my_plan). Closing (✕ or "Not now") returns to where the student was.
 * ST-44: Subscribe buys the monthly plan with Google Play; Premium opens after the server
 * has confirmed the purchase with Google.
 */
export function PremiumScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ reason?: string; unit?: string }>();
  const unitName = typeof params.unit === 'string' ? params.unit.trim() : '';
  const reason = toPlanLimit(params.reason);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [carriers, setCarriers] = useState<string[]>([]);
  useEffect(() => {
    void loadPaymentCarriers().then(setCarriers);
  }, []);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ status: 'loading' });
    const result = await loadPlan();
    busy.current = false;
    setState(
      result.ok ? { status: 'ready', plan: result.plan } : { status: 'error', error: result.error },
    );
  }, []);

  const tracked = useRef(false);
  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    analytics.track('premium_viewed', { reason: reason ?? 'menu' });
    void load();
  }, [load, reason]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const plan = state.status === 'ready' ? state.plan : null;
  // ST-44: Google Play opens only for a student who is not Premium yet. After the server
  // confirms a purchase, the plan is loaded again from the server.
  const justBought = useRef(false);
  const buy = useSubscribe({
    enabled: plan?.premium === false,
    onPremium: () => {
      justBought.current = true;
      void load();
    },
  });
  // ST-46: right after buying, ask once to allow the "renews in 3 days" reminder.
  useRenewalReminder(plan, justBought.current);

  return (
    <Screen testID="premium-screen">
      <View style={styles.top}>
        <Pressable
          testID="premium-close"
          accessibilityRole="button"
          accessibilityLabel={t('premium.close')}
          hitSlop={12}
          onPress={close}
          style={[
            styles.close,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text style={[styles.closeText, { color: colors.text }]}>✕</Text>
        </Pressable>
      </View>

      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('premium.title')}
      </Text>

      {state.status === 'loading' ? (
        <View
          testID="premium-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={64} />
          <SkeletonBlock height={180} />
          <SkeletonBlock height={52} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="premium-error"
          message={t(`premium.errors.${state.error}`)}
          actionLabel={state.error === 'session_expired' ? undefined : t('states.retry')}
          onAction={state.error === 'session_expired' ? undefined : () => void load()}
        />
      ) : plan ? (
        <>
          {plan.premium ? (
            <View
              testID="premium-active"
              style={[
                styles.card,
                { backgroundColor: colors.correctBg, borderColor: colors.correctBorder },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.correctText }]}>
                {t('premium.active')}
              </Text>
              {plan.subscription ? (
                <Text
                  testID="premium-active-until"
                  style={[styles.body, { color: colors.correctText }]}
                >
                  {t(plan.subscription.renews ? 'premium.activeRenews' : 'premium.activeUntil', {
                    date: dayLabel(t, new Date(plan.subscription.period_end)),
                  })}
                </Text>
              ) : null}
            </View>
          ) : reason ? (
            <View
              testID="premium-reason"
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.warning },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {reason === 'mcq'
                  ? t(unitName ? 'premium.reason.mcq' : 'premium.reason.mcqNoUnit', {
                      limit: plan.free.mcq_per_unit,
                      unit: unitName,
                    })
                  : t(`premium.reason.${reason}`)}
              </Text>
              <Text testID="premium-reset" style={[styles.body, { color: colors.textMuted }]}>
                {t(reason === 'mcq' ? 'premium.reset' : 'premium.resetOther', {
                  date: dayLabel(t, new Date(plan.resets_at)),
                })}
              </Text>
            </View>
          ) : (
            <Text style={[styles.body, { color: colors.textMuted }]}>
              {t('premium.intro', {
                mcq: plan.free.mcq_per_unit,
                paper: plan.free.model_paper,
                photo: plan.free.photo,
              })}
            </Text>
          )}

          <View
            testID="premium-compare"
            style={[
              styles.table,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}
          >
            <View style={[styles.row, styles.headRow, { borderColor: colors.surfaceBorder }]}>
              <Text style={[styles.feature, styles.head, { color: colors.textMuted }]} />
              <Text style={[styles.cell, styles.head, { color: colors.textMuted }]}>
                {t('premium.free')}
              </Text>
              <Text style={[styles.cell, styles.head, { color: colors.primary }]}>
                {t('premium.premium')}
              </Text>
            </View>
            <CompareRow
              testID="premium-row-mcq"
              feature={t('premium.rows.mcq')}
              free={t('premium.mcqFree', { count: plan.free.mcq_per_unit })}
              premium={t('premium.unlimited')}
            />
            <CompareRow
              testID="premium-row-paper"
              feature={t('premium.rows.paper')}
              free={t('premium.paperFree', { count: plan.free.model_paper })}
              premium={t('premium.paperPremium')}
            />
            <CompareRow
              testID="premium-row-photo"
              feature={t('premium.rows.photo')}
              free={t('premium.perMonth', { count: plan.free.photo })}
              premium={t('premium.perDay', { count: plan.premium_photo })}
            />
            <CompareRow
              testID="premium-row-report"
              feature={t('premium.rows.report')}
              free={t('premium.no')}
              premium={t('premium.yes')}
              last
            />
          </View>

          {plan.premium ? null : (
            <>
              <SubscribeBox
                price={formatRupees(plan.price_monthly_lkr)}
                state={buy.state}
                onSubscribe={() => void buy.subscribe()}
                onRetry={buy.retry}
              />
              {/* ST-45: pay from mobile balance, with a 3-step reload help. */}
              <PayHelp carriers={carriers} amount={formatRupees(plan.price_monthly_lkr)} />
              {/* ST-51: bought before (e.g. on another phone) but Premium not showing. */}
              <RestoreButton testID="premium-restore" onRestored={() => void load()} />
            </>
          )}
        </>
      ) : null}

      <View style={styles.footer}>
        <TextButton testID="premium-later" label={t('premium.notNow')} onPress={close} />
      </View>
    </Screen>
  );
}

function CompareRow(props: {
  testID: string;
  feature: string;
  free: string;
  premium: string;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={props.testID}
      accessible
      accessibilityLabel={`${props.feature}: ${props.free} / ${props.premium}`}
      style={[styles.row, !props.last && styles.rowLine, { borderColor: colors.surfaceBorder }]}
    >
      <Text style={[styles.feature, { color: colors.text }]}>{props.feature}</Text>
      <Text style={[styles.cell, { color: colors.textMuted }]}>{props.free}</Text>
      <Text style={[styles.cell, styles.premiumCell, { color: colors.text }]}>{props.premium}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end' },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 18, fontWeight: '700' },
  title: { fontSize: 26, fontWeight: '800' },
  gap: { gap: space.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.xs },
  cardTitle: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 21 },
  table: { borderWidth: 1, borderRadius: radius.card, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.sm },
  rowLine: { borderBottomWidth: 1 },
  headRow: { borderBottomWidth: 1 },
  head: { fontSize: 13, fontWeight: '700' },
  feature: { flex: 1.3, fontSize: 14, fontWeight: '600' },
  cell: { flex: 1, fontSize: 13, lineHeight: 18 },
  premiumCell: { fontWeight: '700' },
  footer: { alignItems: 'center', paddingTop: space.sm },
});
