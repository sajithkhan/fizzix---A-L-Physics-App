import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { todayTotals, type MyTarget } from '@fizzix/shared';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-09 · the dashboard: MCQs done today out of the total daily target across all my units,
 * with a progress bar. Numbers come from the server (my_targets), so they include answers
 * from any unit as soon as Home is shown again.
 */
export function TodayCard({ targets }: { targets: readonly MyTarget[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { done, total, percent } = todayTotals(targets);
  return (
    <View testID="home-today" style={[styles.card, { backgroundColor: colors.primary }]}>
      <Text style={[styles.label, { color: colors.onPrimary }]}>{t('home.today.label')}</Text>
      <View style={styles.numbers}>
        <Text testID="home-today-done" style={[styles.done, { color: colors.onPrimary }]}>
          {done}
        </Text>
        <Text testID="home-today-total" style={[styles.total, { color: colors.onPrimary }]}>
          {t('home.today.ofTotal', { total })}
        </Text>
      </View>
      <View
        testID="home-today-progress"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('home.today.progressA11y', { done, total })}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={styles.track}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.accent }]} />
      </View>
      <Text testID="home-today-sub" style={[styles.sub, { color: colors.onPrimary }]}>
        {total > 0 && done >= total
          ? t('home.today.allDone')
          : t('home.today.units', { count: targets.length })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, paddingVertical: 18, paddingHorizontal: 20, gap: space.md },
  label: { fontSize: 14, opacity: 0.85 },
  numbers: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  done: { fontSize: 34, fontWeight: '700' },
  total: { fontSize: 20, fontWeight: '600', opacity: 0.85 },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: radius.pill },
  sub: { fontSize: 13, opacity: 0.85 },
});
