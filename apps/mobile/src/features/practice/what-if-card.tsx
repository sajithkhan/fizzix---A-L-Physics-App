import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { answerText, type ServedItem, type SubmitAnswerResponse } from '@fizzix/shared';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-19 · the changes to the question that would make each wrong option right, cleaned:
 * never the right option, only keys 1–5, no empty text; in option order.
 */
export function whatIfs(result: SubmitAnswerResponse): { n: number; change: string }[] {
  const changes = result.explanation.what_if ?? {};
  return Object.entries(changes)
    .map(([key, change]) => ({ n: Number(key), change: change.trim() }))
    .filter(
      ({ n, change }) =>
        Number.isInteger(n) && n >= 1 && n <= 5 && n !== result.correct_option && change !== '',
    )
    .sort((a, b) => a.n - b.n);
}

/**
 * ST-19 · "What if…": one wrong option and the change that would make it right; buttons switch
 * to the others. Starts on the student's own wrong pick when it has one. All versions are
 * pre-generated and came with the explanation, so switching makes no call.
 */
export function WhatIfCard(props: {
  item: ServedItem;
  result: SubmitAnswerResponse;
  picked?: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { item, result, picked } = props;
  const list = whatIfs(result);
  const start = list.find((w) => w.n === picked)?.n ?? list[0]?.n;
  const [shown, setShown] = useState(start);
  const current = list.find((w) => w.n === shown);
  if (!current) return null;

  const option = (n: number) => `(${n}) ${answerText(item, n, t('practice.pictureOption'))}`;

  return (
    <View
      testID="what-if"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.warning }]}
    >
      <Text accessibilityRole="header" style={[styles.label, { color: colors.warning }]}>
        {t('whatIf.title')}
      </Text>
      <View accessibilityLiveRegion="polite" style={styles.gap}>
        <Text testID="what-if-question" style={[styles.question, { color: colors.text }]}>
          {t('whatIf.question', { option: option(current.n) })}
        </Text>
        <Text testID="what-if-change" style={[styles.change, { color: colors.textMuted }]}>
          {current.change}
        </Text>
      </View>
      {list.length > 1 ? (
        <View style={styles.buttons}>
          {list.map(({ n }) => {
            const selected = n === current.n;
            return (
              <Pressable
                key={n}
                testID={`what-if-${n}`}
                accessibilityRole="button"
                accessibilityLabel={t('whatIf.buttonA11y', { option: option(n) })}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  setShown(n);
                  analytics.track('what_if_switched', { option: n });
                }}
                style={({ pressed }) => [
                  styles.button,
                  selected
                    ? { backgroundColor: colors.warning, borderColor: colors.warning }
                    : { backgroundColor: colors.background, borderColor: colors.warning },
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.buttonText,
                    { color: selected ? colors.background : colors.warning },
                  ]}
                >
                  {t('whatIf.button', { n })}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: 10 },
  label: { fontSize: 13, fontWeight: '700' },
  gap: { gap: 6 },
  question: { fontSize: 15, fontWeight: '700', lineHeight: 23 },
  change: { fontSize: 15, lineHeight: 23 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 13, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
