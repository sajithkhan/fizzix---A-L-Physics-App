import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { daysFrom, unitName, type MyMistakes } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/empty-state';
import { ErrorMessage } from '@/components/error-message';
import { PrimaryButton } from '@/components/primary-button';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { useLocaleState } from '@/features/language/locale-context';
import { analytics } from '@/lib/analytics';
import { dayLabel } from '@/lib/reset-date';
import { radius, space, useTheme } from '@/theme';
import { loadMistakes, type MistakesError } from './mistakes';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: MistakesError }
  | { status: 'ready'; mine: MyMistakes };

/**
 * ST-68 · My mistakes. Every question I got wrong comes back after a day, then after longer
 * gaps each time I get it right, until it is learned (ADR-0062). The server keeps the dates;
 * this shows what is due today, what is waiting and what is learned, and starts a review set.
 */
export function MistakesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const shown = useRef(false);

  // Loads on every visit: a finished review moves questions to later days.
  const load = useCallback(async (quiet: boolean) => {
    if (!quiet) setState({ status: 'loading' });
    const res = await loadMistakes();
    if (res.ok) {
      setState({ status: 'ready', mine: res.value });
      if (!quiet) analytics.track('mistakes_viewed', { due: res.value.due });
    } else if (!quiet) {
      setState({ status: 'error', error: res.error });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(shown.current);
      shown.current = true;
    }, [load]),
  );

  return (
    <Screen testID="mistakes-screen">
      <View style={styles.header}>
        <TextButton
          testID="mistakes-back"
          label={t('mistakes.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('mistakes.title')}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {state.status === 'loading' ? (
        <View
          testID="mistakes-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={160} />
          <SkeletonBlock height={200} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="mistakes-error"
          message={t(`mistakes.errors.${state.error}`)}
          actionLabel={state.error === 'session_expired' ? undefined : t('states.retry')}
          onAction={state.error === 'session_expired' ? undefined : () => void load(false)}
        />
      ) : state.mine.due + state.mine.waiting + state.mine.learned === 0 ? (
        <EmptyState
          testID="mistakes-empty"
          title={t('mistakes.emptyTitle')}
          body={t('mistakes.emptyBody', { count: state.mine.learned_after })}
          actionLabel={t('mistakes.practise')}
          onAction={() => router.replace('/units')}
        />
      ) : (
        <Ready
          mine={state.mine}
          onStart={() => {
            analytics.track('review_start_tapped', { due: state.mine.due });
            router.push({ pathname: '/practice', params: { review: '1' } });
          }}
        />
      )}
    </Screen>
  );
}

function Ready({ mine, onStart }: { mine: MyMistakes; onStart(): void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const card = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
  ];

  const upcomingLabel = (day: string) =>
    daysFrom(mine.today, day) === 1
      ? t('mistakes.tomorrow')
      : dayLabel(t, new Date(`${day}T12:00:00+05:30`));

  return (
    <View style={styles.gap}>
      <View testID="mistakes-hero" style={[styles.hero, { backgroundColor: colors.primary }]}>
        <Text testID="mistakes-due" style={[styles.heroCount, { color: colors.onPrimary }]}>
          {mine.due}
        </Text>
        <Text style={[styles.heroText, { color: colors.onPrimary }]}>
          {mine.due > 0 ? t('mistakes.dueToday', { count: mine.due }) : t('mistakes.dueNone')}
        </Text>
        {mine.due > 0 ? (
          <PrimaryButton
            testID="mistakes-start"
            label={t('mistakes.start', { count: Math.min(mine.due, mine.set_size) })}
            onPress={onStart}
          />
        ) : null}
      </View>

      <View style={styles.stats}>
        <View testID="mistakes-waiting" style={[card, styles.stat]}>
          <Text style={[styles.statValue, { color: colors.text }]}>{mine.waiting}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>
            {t('mistakes.waiting')}
          </Text>
        </View>
        <View testID="mistakes-learned" style={[card, styles.stat]}>
          <Text style={[styles.statValue, { color: colors.success }]}>{mine.learned}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>
            {t('mistakes.learned')}
          </Text>
        </View>
      </View>

      {mine.items.length > 0 ? (
        <View testID="mistakes-list" style={card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('mistakes.dueList')}</Text>
          {mine.items.map((item, i) => (
            <View
              key={`${item.wrong_at}-${i}`}
              testID={`mistakes-item-${i}`}
              style={[
                styles.item,
                i > 0 && { borderTopColor: colors.surfaceBorder },
                i > 0 && styles.itemBorder,
              ]}
            >
              <Text style={[styles.unit, { color: colors.label }]}>
                {unitName(item.unit, medium, item.unit_position)}
              </Text>
              <Text numberOfLines={2} style={[styles.stem, { color: colors.text }]}>
                {item.stem}
              </Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {[
                  t('mistakes.step', { n: item.step, count: mine.learned_after }),
                  item.wrong_again
                    ? t('mistakes.wrongAgain')
                    : t('mistakes.wrongOn', { date: dayLabel(t, new Date(item.wrong_at)) }),
                ].join(' · ')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {mine.upcoming.length > 0 ? (
        <View testID="mistakes-upcoming" style={card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('mistakes.upcoming')}</Text>
          {mine.upcoming.map((u) => (
            <View key={u.day} testID={`mistakes-day-${u.day}`} style={styles.row}>
              <Text style={[styles.meta, { color: colors.text }]}>{upcomingLabel(u.day)}</Text>
              <Text style={[styles.meta, styles.bold, { color: colors.text }]}>
                {t('mistakes.questions', { count: u.count })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View testID="mistakes-how" style={[styles.note, { backgroundColor: colors.surface }]}>
        <Text style={[styles.meta, { color: colors.textMuted }]}>
          {t('mistakes.how', { count: mine.learned_after })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 44 },
  title: { fontSize: 18, fontWeight: '800' },
  gap: { gap: space.md },
  hero: { borderRadius: radius.card, padding: 20, alignItems: 'stretch', gap: 8 },
  heroCount: { fontSize: 44, fontWeight: '800', textAlign: 'center' },
  heroText: { fontSize: 15, textAlign: 'center', marginBottom: 4 },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 24, fontWeight: '800' },
  statLabel: { fontSize: 13 },
  card: { borderRadius: radius.card, borderWidth: 1, padding: 16, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  item: { paddingVertical: 10, gap: 4 },
  itemBorder: { borderTopWidth: 1 },
  unit: { fontSize: 12, fontWeight: '700' },
  stem: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 13, lineHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 28 },
  bold: { fontWeight: '800' },
  note: { borderRadius: radius.md, padding: 14 },
});
