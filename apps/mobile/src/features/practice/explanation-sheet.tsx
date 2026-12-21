import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { answerText, type ServedItem, type SubmitAnswerResponse } from '@fizzix/shared';
import { TextButton } from '@/components/text-button';
import { PrimaryButton } from '@/components/primary-button';
import { radius, space, useTheme } from '@/theme';
import { WhatIfCard, whatIfs } from './what-if-card';
import { ReportForm } from './report-form';
import { ListenCard } from './listen-card';
import { activePart, useExplanationAudio } from './use-explanation-audio';
import { useOfflineAudio } from './use-offline-audio';

/**
 * ST-17 · Read a step-by-step explanation (Screen 5). Opens over the question with the
 * correct answer, the theory with its key formula, numbered steps, and (ST-18) a one-line
 * reason for each wrong option, "Your answer" marked, (ST-19) "What if…", (ST-20) a similar
 * question and (ST-21) "Found a mistake? Report it". The explanation came
 * with the server's reply to the answer (stored and checked content, never a live AI call),
 * so it opens instantly and works offline. Android Back closes it.
 *
 * ST-22: "Listen" reads it aloud in the question's medium, part by part, highlighting the
 * part being read (theory, each step, each wrong option). The audio is fetched on the first ▶
 * and stops when the explanation closes.
 */
export function ExplanationSheet(props: {
  visible: boolean;
  item: ServedItem;
  result: SubmitAnswerResponse;
  /** The option the student picked, to mark "Your answer" among the wrong ones. */
  picked?: number;
  onClose(): void;
  /** ST-20: "Try a similar question". */
  onSimilar?(): void;
  /** ST-21: for the report, and analytics. */
  unitPosition?: number;
  /** ST-24: the set's answered items, whose audio "Offline" saves (default: this one). */
  setItemIds?: string[];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { visible, item, result, picked, onClose, onSimilar, unitPosition = 0 } = props;
  const setItemIds = props.setItemIds?.length ? props.setItemIds : [item.item_id];
  const [reporting, setReporting] = useState(false);
  const { audio, toggle, speed, cycleSpeed } = useExplanationAudio(
    item.item_id,
    visible && !reporting,
  );
  const { offline, saveOffline } = useOfflineAudio(setItemIds, visible && !reporting);
  const active = activePart(audio);
  const lit = {
    backgroundColor: colors.highlightBg,
    borderColor: colors.highlightBorder,
    borderWidth: 2,
  };
  // Android Back: from the report form back to the explanation, then to the question.
  const back = () => (reporting ? setReporting(false) : onClose());
  const { theory, formula, steps } = result.explanation;
  const wrong = wrongReasons(result);
  const answer = `(${result.correct_option}) ${answerText(item, result.correct_option, t('practice.pictureOption'))}`;
  const hasTheory = Boolean(theory || formula);
  const hasSteps = Boolean(steps && steps.length > 0);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back}>
      <SafeAreaView
        testID="explanation"
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.background }]}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {reporting ? (
            <ReportForm
              itemId={item.item_id}
              unitPosition={unitPosition}
              onDone={() => setReporting(false)}
            />
          ) : (
            <>
              <View style={styles.top}>
                <TextButton
                  testID="explanation-back"
                  label={t('explanation.back')}
                  onPress={onClose}
                />
              </View>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {t('explanation.title')}
              </Text>

              <View
                style={[
                  styles.answer,
                  { backgroundColor: colors.correctBg, borderColor: colors.correctBorder },
                ]}
              >
                <Text
                  testID="explanation-answer"
                  style={[styles.answerText, { color: colors.correctText }]}
                >
                  {t('explanation.answer', { answer })}
                </Text>
              </View>

              <ListenCard
                audio={audio}
                onToggle={toggle}
                speed={speed}
                onSpeed={cycleSpeed}
                offline={offline}
                onOffline={() => void saveOffline()}
              />

              {hasTheory ? (
                <View
                  testID="explanation-theory"
                  accessibilityState={{ selected: active?.part === 'theory' }}
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
                    active?.part === 'theory' && lit,
                  ]}
                >
                  <Text accessibilityRole="header" style={[styles.label, { color: colors.label }]}>
                    {t('explanation.theory')}
                  </Text>
                  {theory ? (
                    <Text style={[styles.body, { color: colors.text }]}>{theory}</Text>
                  ) : null}
                  {formula ? (
                    <Text
                      testID="explanation-formula"
                      accessibilityLabel={t('explanation.formulaA11y', { formula })}
                      style={[
                        styles.formula,
                        { backgroundColor: colors.glyph, color: colors.glyphText },
                      ]}
                    >
                      {formula}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {hasSteps ? (
                <View
                  testID="explanation-steps"
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
                  ]}
                >
                  <Text accessibilityRole="header" style={[styles.label, { color: colors.label }]}>
                    {t('explanation.steps')}
                  </Text>
                  {steps!.map((step, i) => (
                    <View
                      key={i}
                      testID={`explanation-step-${i + 1}`}
                      accessible
                      accessibilityLabel={t('explanation.stepA11y', { n: i + 1, step })}
                      accessibilityState={{
                        selected: active?.part === 'step' && active.ref === i + 1,
                      }}
                      style={[
                        styles.step,
                        active?.part === 'step' &&
                          active.ref === i + 1 && {
                            backgroundColor: colors.highlightRowBg,
                            borderColor: colors.highlightBorder,
                          },
                      ]}
                    >
                      <View style={[styles.stepNo, { backgroundColor: colors.primary }]}>
                        <Text style={[styles.stepNoText, { color: colors.onPrimary }]}>
                          {i + 1}
                        </Text>
                      </View>
                      <Text style={[styles.stepText, { color: colors.text }]}>{step}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {wrong.length > 0 ? (
                <View
                  testID="explanation-wrong"
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
                    active?.part === 'wrong_option' && lit,
                  ]}
                >
                  <Text
                    accessibilityRole="header"
                    style={[styles.label, { color: colors.wrongBorder }]}
                  >
                    {t('explanation.wrongTitle')}
                  </Text>
                  {wrong.map(({ n, reason }, i) => {
                    const option = `(${n}) ${answerText(item, n, t('practice.pictureOption'))}`;
                    const mine = picked === n;
                    const reading = active?.part === 'wrong_option' && active.ref === n;
                    return (
                      <View
                        key={n}
                        testID={`explanation-wrong-${n}`}
                        accessible
                        accessibilityLabel={[
                          t('explanation.wrongA11y', { option, reason }),
                          mine ? t('explanation.yourAnswer') : '',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        accessibilityState={{ selected: reading }}
                        style={[
                          styles.wrongItem,
                          i > 0 && { borderTopWidth: 1, borderTopColor: colors.surfaceBorder },
                          reading && {
                            backgroundColor: colors.highlightRowBg,
                            borderRadius: radius.xs,
                          },
                        ]}
                      >
                        <View style={styles.wrongHead}>
                          <Text style={[styles.wrongOption, { color: colors.text }]}>{option}</Text>
                          {mine ? (
                            <Text
                              style={[
                                styles.mine,
                                { color: colors.wrongText, backgroundColor: colors.wrongBg },
                              ]}
                            >
                              {t('explanation.yourAnswer')}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={[styles.wrongReason, { color: colors.textMuted }]}>
                          {reason}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <WhatIfCard item={item} result={result} picked={picked} />

              {onSimilar ? (
                <PrimaryButton
                  testID="explanation-similar"
                  label={t('explanation.similar')}
                  onPress={onSimilar}
                />
              ) : null}

              {!hasTheory && !hasSteps && wrong.length === 0 && whatIfs(result).length === 0 ? (
                <Text
                  testID="explanation-missing"
                  style={[styles.body, { color: colors.textMuted }]}
                >
                  {t('explanation.missing')}
                </Text>
              ) : null}

              <TextButton
                testID="explanation-report"
                label={t('explanation.report')}
                onPress={() => setReporting(true)}
              />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/**
 * ST-18 · reasons for the wrong options, in option order. The right option never appears,
 * keys outside 1–5 and empty reasons are ignored.
 */
export function wrongReasons(result: SubmitAnswerResponse): { n: number; reason: string }[] {
  const reasons = result.explanation.wrong_options ?? {};
  return Object.entries(reasons)
    .map(([key, reason]) => ({ n: Number(key), reason: reason.trim() }))
    .filter(
      ({ n, reason }) =>
        Number.isInteger(n) && n >= 1 && n <= 5 && n !== result.correct_option && reason !== '',
    )
    .sort((a, b) => a.n - b.n);
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: space.xl, gap: space.lg },
  top: { alignItems: 'flex-start', marginTop: -space.md },
  title: { fontSize: 22, fontWeight: '700' },
  answer: { borderWidth: 1, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 16 },
  answerText: { fontSize: 16, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: 10 },
  label: { fontSize: 13, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 25 },
  formula: {
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: radius.xs,
    overflow: 'hidden',
  },
  step: {
    flexDirection: 'row',
    gap: 12,
    padding: 6,
    alignItems: 'flex-start',
    borderRadius: radius.xs,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  stepNo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNoText: { fontSize: 13, fontWeight: '700' },
  stepText: { flex: 1, fontSize: 15, lineHeight: 24 },
  wrongItem: { gap: 4, paddingTop: 10, paddingBottom: 4, paddingHorizontal: 6 },
  wrongHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  wrongOption: { fontSize: 14, fontWeight: '700' },
  mine: {
    fontSize: 11,
    fontWeight: '700',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    overflow: 'hidden',
  },
  wrongReason: { fontSize: 14, lineHeight: 22 },
});
