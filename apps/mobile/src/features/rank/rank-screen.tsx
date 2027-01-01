import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { rankProgress, type MyRank } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import { loadMyRank, type RankError } from './rank';

type MonthIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

type State =
  { status: 'loading' } | { status: 'error'; error: RankError } | { status: 'ready'; rank: MyRank };

/**
 * ST-63 · My rank (Screen 16). This month's season and the days left, my rank, my points and
 * how many to the next rank, the ranks with their starting points, how points are earned, and
 * that a new season drops everyone one rank. Everything is counted on the server.
 */
export function RankScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await loadMyRank();
    setState(res.ok ? { status: 'ready', rank: res.value } : { status: 'error', error: res.error });
    if (res.ok) analytics.track('rank_viewed', { rank: res.value.tier.slug });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen testID="rank-screen">
      <View style={styles.header}>
        <TextButton testID="rank-back" label={t('rank.back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('rank.title')}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {state.status === 'loading' ? (
        <View
          testID="rank-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={220} />
          <SkeletonBlock height={200} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="rank-error"
          message={t(`rank.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : (
        <Ready rank={state.rank} />
      )}
    </Screen>
  );
}

/** "1,240": points as the design shows them. */
const number = (n: number) => n.toLocaleString('en-US');

function Ready({ rank }: { rank: MyRank }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const month = t(`dates.months.${(Number(rank.season.slice(5, 7)) - 1) as MonthIndex}`);
  const progress = rankProgress(rank);

  return (
    <View style={styles.gap}>
      <View testID="rank-hero" style={[styles.hero, { backgroundColor: colors.primary }]}>
        <Text testID="rank-season" style={[styles.heroSub, { color: colors.onPrimary }]}>
          {t('rank.season', { month, count: rank.days_left })}
        </Text>
        <View style={[styles.shield, { backgroundColor: rank.tier.colour }]} />
        <Text testID="rank-name" style={[styles.rankName, { color: colors.onPrimary }]}>
          {rank.tier.name}
        </Text>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={
            rank.next
              ? t('rank.progressA11y', { points: rank.points, next: rank.next.name })
              : t('rank.topA11y', { points: rank.points })
          }
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
          style={styles.progressBox}
        >
          <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
            <View
              style={[
                styles.fill,
                { width: `${Math.round(progress * 100)}%`, backgroundColor: rank.tier.colour },
              ]}
            />
          </View>
          <View style={styles.progressText}>
            <Text testID="rank-points" style={[styles.heroSub, { color: colors.onPrimary }]}>
              {t('rank.points', { points: number(rank.points) })}
            </Text>
            <Text testID="rank-to-next" style={[styles.heroSub, { color: colors.onPrimary }]}>
              {rank.next
                ? t('rank.toNext', {
                    name: rank.next.name,
                    points: number(rank.next.min_points - rank.points),
                  })
                : t('rank.top')}
            </Text>
          </View>
        </View>
      </View>

      <View
        testID="rank-tiers"
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('rank.tiersTitle')}</Text>
        {rank.tiers.map((tier) => {
          const mine = tier.slug === rank.tier.slug;
          return (
            <View
              key={tier.slug}
              testID={`rank-tier-${tier.slug}`}
              accessible
              accessibilityLabel={
                mine
                  ? t('rank.tierMineA11y', { name: tier.name, points: tier.min_points })
                  : t('rank.tierA11y', { name: tier.name, points: tier.min_points })
              }
              style={[styles.tierRow, mine && { backgroundColor: colors.highlightRowBg }]}
            >
              <View style={styles.tierName}>
                <View style={[styles.mark, { backgroundColor: tier.colour }]} />
                <Text
                  style={[
                    styles.tierText,
                    { color: mine ? colors.label : colors.text },
                    mine && styles.bold,
                  ]}
                >
                  {mine ? t('rank.youAreHere', { name: tier.name }) : tier.name}
                </Text>
              </View>
              <Text style={[styles.tierText, { color: mine ? colors.label : colors.textMuted }]}>
                {t('rank.from', { points: number(tier.min_points) })}
              </Text>
            </View>
          );
        })}
      </View>

      <View
        testID="rank-rules"
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('rank.rulesTitle')}</Text>
        {(
          [
            ['correct', rank.rules.correct],
            ['hard', rank.rules.hard],
            ['fizzle', rank.rules.fizzle],
            ['challengeWin', rank.rules.challenge_win],
          ] as const
        ).map(([key, points]) => (
          <View key={key} style={styles.ruleRow}>
            <Text style={[styles.tierText, { color: colors.text }]}>{t(`rank.rules.${key}`)}</Text>
            <Text style={[styles.tierText, styles.bold, { color: colors.success }]}>
              {`+${points}`}
            </Text>
          </View>
        ))}
      </View>

      <View testID="rank-drop-note" style={[styles.note, { backgroundColor: colors.dangerBg }]}>
        <Text style={[styles.noteText, { color: colors.warning }]}>{t('rank.dropNote')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 44 },
  title: { fontSize: 18, fontWeight: '800' },
  gap: { gap: space.md },
  hero: { borderRadius: radius.card, padding: 20, alignItems: 'center', gap: 10 },
  heroSub: { fontSize: 13 },
  shield: { width: 64, height: 72, borderRadius: 18, borderWidth: 3, borderColor: '#FFFFFF' },
  rankName: { fontSize: 32, fontWeight: '800' },
  progressBox: { alignSelf: 'stretch', gap: 6 },
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%' },
  progressText: { flexDirection: 'row', justifyContent: 'space-between' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: 16, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  tierRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: 10,
  },
  tierName: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 14, height: 14, borderRadius: 4 },
  tierText: { fontSize: 14 },
  bold: { fontWeight: '800' },
  ruleRow: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 28 },
  note: { borderRadius: radius.md, padding: 14 },
  noteText: { fontSize: 13, lineHeight: 20 },
});
