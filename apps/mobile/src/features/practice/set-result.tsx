import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  optionText,
  xpToNextLevel,
  type ServedItem,
  type SetResult as SetResultData,
} from '@fizzix/shared';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import { ExplanationSheet } from './explanation-sheet';
import { ChallengeCard } from './challenge-card';

const STARS = [1, 2, 3];

/** The right option's text, or "the picture" for a picture option. */
function answerLabel(item: ServedItem | undefined, n: number, t: TFunction): string {
  if (!item) return '';
  const option = item.options[n - 1];
  return (option !== undefined ? optionText(option) : null) ?? t('practice.pictureOption');
}

/** "2 min 14 s" (or "45 s"), from the server's seconds. */
export function formatSeconds(seconds: number, t: TFunction): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? t('result.minSec', { m, s }) : t('result.sec', { s });
}

/**
 * ST-35 · See my set result as a game score (Screen 10). Everything here comes from the
 * server (finish_practice_set): score, time by its clock, 0-3 stars, XP earned (right answers
 * plus the speed bonus) and level progress. Each wrong answer opens its explanation.
 * ST-36: "Send challenge on WhatsApp" dares a friend to beat this score.
 */
export function SetResult(props: {
  result: SetResultData;
  items: ServedItem[];
  unitName: string;
  unitPosition: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { result, items, unitName, unitPosition } = props;
  const [open, setOpen] = useState<string | null>(null);
  const { level } = result;
  const toNext = xpToNextLevel(level);
  const openWrong = result.wrong.find((w) => w.item_id === open);
  const openItem = items.find((i) => i.item_id === open);

  return (
    <View testID="set-result" style={styles.gap}>
      <View style={[styles.scoreCard, { backgroundColor: colors.primary }]}>
        <Text accessibilityRole="header" style={[styles.label, { color: colors.onPrimary }]}>
          {t('result.title', { unit: unitName })}
        </Text>
        <Text
          testID="set-score"
          accessibilityLabel={t('result.scoreA11y', {
            correct: result.correct,
            total: result.total,
          })}
          style={[styles.score, { color: colors.onPrimary }]}
        >
          {t('result.score', { correct: result.correct, total: result.total })}
        </Text>
        <View
          testID="set-stars"
          accessible
          accessibilityLabel={t('result.starsA11y', { count: result.stars })}
          style={styles.stars}
        >
          {STARS.map((n) => (
            <Text
              key={n}
              testID={n <= result.stars ? 'set-star-on' : 'set-star-off'}
              style={[
                styles.star,
                { color: n <= result.stars ? colors.listenProgress : colors.listenTrack },
              ]}
            >
              ★
            </Text>
          ))}
        </View>
        <Text testID="set-time" style={[styles.label, { color: colors.onPrimary }]}>
          {t('result.time', { time: formatSeconds(result.seconds, t) })}
        </Text>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text testID="set-xp" style={[styles.xpTotal, { color: colors.text }]}>
          {t('result.xpTotal', { xp: result.xp.total })}
        </Text>
        <View style={styles.xpRow}>
          <Text testID="set-xp-correct" style={[styles.muted, { color: colors.textMuted }]}>
            {t('result.xpCorrect', { xp: result.xp.correct })}
          </Text>
          <Text testID="set-xp-speed" style={[styles.muted, { color: colors.textMuted }]}>
            {t('result.xpSpeed', { xp: result.xp.speed })}
          </Text>
        </View>
        <View style={styles.levelRow}>
          <Text testID="set-level" style={[styles.level, { color: colors.text }]}>
            {t('result.level', { level: level.level })}
          </Text>
          <Text testID="set-level-next" style={[styles.muted, { color: colors.textMuted }]}>
            {t('result.toNext', { xp: toNext, level: level.level + 1 })}
          </Text>
        </View>
        <View
          testID="set-level-bar"
          accessibilityRole="progressbar"
          accessibilityLabel={t('result.levelA11y', { level: level.level })}
          accessibilityValue={{ min: 0, max: level.xp_per_level, now: level.level_xp }}
          style={[styles.track, { backgroundColor: colors.surfaceBorder }]}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${Math.min(level.level_xp / level.xp_per_level, 1) * 100}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        </View>
      </View>

      <ChallengeCard
        setId={result.set_id}
        correct={result.correct}
        total={result.total}
        time={formatSeconds(result.seconds, t)}
        unitName={unitName}
        unitPosition={unitPosition}
      />

      {result.wrong.length > 0 ? (
        <View style={styles.gap}>
          <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
            {t('result.wrongTitle', { count: result.wrong.length })}
          </Text>
          {result.wrong.map((w) => {
            const item = items.find((i) => i.item_id === w.item_id);
            return (
              <Pressable
                key={w.item_id}
                testID={`set-wrong-${w.position}`}
                accessibilityRole="button"
                accessibilityLabel={t('result.wrongA11y', { n: w.position })}
                onPress={() => {
                  setOpen(w.item_id);
                  analytics.track('result_explanation_opened', { unit_position: unitPosition });
                }}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.wrongBorder },
                ]}
              >
                <Text style={[styles.rowNum, { color: colors.wrongText }]}>
                  {t('result.wrongNum', { n: w.position })}
                </Text>
                <View style={styles.rowBody}>
                  {item ? (
                    <Text numberOfLines={2} style={[styles.stem, { color: colors.text }]}>
                      {item.stem}
                    </Text>
                  ) : null}
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {t('result.wrongPick', {
                      picked: w.selected_option,
                      correct: w.correct_option,
                      text: answerLabel(item, w.correct_option, t),
                    })}
                  </Text>
                  <Text style={[styles.link, { color: colors.label }]}>{t('result.explain')}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text testID="set-all-right" style={[styles.muted, { color: colors.textMuted }]}>
          {t('result.allRight')}
        </Text>
      )}

      {openWrong && openItem ? (
        <ExplanationSheet
          visible
          item={openItem}
          result={{
            is_correct: false,
            correct_option: openWrong.correct_option,
            explanation: openWrong.explanation,
          }}
          picked={openWrong.selected_option}
          unitPosition={unitPosition}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  scoreCard: { borderRadius: radius.card, padding: space.lg, gap: 6, alignItems: 'center' },
  label: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  score: { fontSize: 44, fontWeight: '800' },
  stars: { flexDirection: 'row', gap: 6 },
  star: { fontSize: 32 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 8 },
  xpTotal: { fontSize: 20, fontWeight: '800' },
  xpRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  level: { fontSize: 15, fontWeight: '700' },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill },
  muted: { fontSize: 14, lineHeight: 20 },
  section: { fontSize: 17, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
  },
  rowNum: { fontSize: 15, fontWeight: '800', minWidth: 32 },
  rowBody: { flex: 1, gap: 4 },
  stem: { fontSize: 15, lineHeight: 22 },
  link: { fontSize: 14, fontWeight: '700' },
});
