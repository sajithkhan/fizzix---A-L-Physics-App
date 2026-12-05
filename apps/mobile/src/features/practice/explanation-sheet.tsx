import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { ServedItem, SubmitAnswerResponse } from '@fizzix/shared';
import { TextButton } from '@/components/text-button';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-17 · Read a step-by-step explanation (Screen 5). Opens over the question with the
 * correct answer, the theory with its key formula, and numbered steps. The explanation came
 * with the server's reply to the answer (stored and checked content, never a live AI call),
 * so it opens instantly and works offline. Android Back closes it.
 */
export function ExplanationSheet(props: {
  visible: boolean;
  item: ServedItem;
  result: SubmitAnswerResponse;
  onClose(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { visible, item, result, onClose } = props;
  const { theory, formula, steps } = result.explanation;
  const answer = `(${result.correct_option}) ${item.options[result.correct_option - 1] ?? ''}`;
  const hasTheory = Boolean(theory || formula);
  const hasSteps = Boolean(steps && steps.length > 0);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        testID="explanation"
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.background }]}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.top}>
            <TextButton testID="explanation-back" label={t('explanation.back')} onPress={onClose} />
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

          {hasTheory ? (
            <View
              testID="explanation-theory"
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
              ]}
            >
              <Text accessibilityRole="header" style={[styles.label, { color: colors.label }]}>
                {t('explanation.theory')}
              </Text>
              {theory ? <Text style={[styles.body, { color: colors.text }]}>{theory}</Text> : null}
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
                  style={styles.step}
                >
                  <View style={[styles.stepNo, { backgroundColor: colors.primary }]}>
                    <Text style={[styles.stepNoText, { color: colors.onPrimary }]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.stepText, { color: colors.text }]}>{step}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {!hasTheory && !hasSteps ? (
            <Text testID="explanation-missing" style={[styles.body, { color: colors.textMuted }]}>
              {t('explanation.missing')}
            </Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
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
  step: { flexDirection: 'row', gap: 12, paddingVertical: 6, alignItems: 'flex-start' },
  stepNo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNoText: { fontSize: 13, fontWeight: '700' },
  stepText: { flex: 1, fontSize: 15, lineHeight: 24 },
});
