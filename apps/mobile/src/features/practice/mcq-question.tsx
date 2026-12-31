import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { answerText, optionText, type ServedItem, type SubmitAnswerResponse } from '@fizzix/shared';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme, type Palette } from '@/theme';
import { submitAnswer, type AnswerError } from './practice';
import { ExplanationSheet } from './explanation-sheet';
import { QuestionPicture } from './question-picture';
import { useQuestionPictures } from './question-pictures';

type Answer =
  | { status: 'open'; error?: Exclude<AnswerError, 'already_answered'> }
  | { status: 'sending'; picked: number }
  | { status: 'done'; picked: number; result: SubmitAnswerResponse }
  /** The server already has an answer for this question (e.g. a reply was lost). */
  | { status: 'locked' }
  /** ST-60: the Fizzle's time ran out before a pick. */
  | { status: 'timedOut'; result: SubmitAnswerResponse };

/**
 * ST-15 · one MCQ with instant feedback (Screen 4). Five numbered options like the A/L paper.
 * Tapping one sends it; the server records the attempt and only then says whether it was
 * right. The correct option turns green with ✓, a wrong pick red with ✗ (never colour
 * alone), the options lock, and a short message gives the result. Tags: unit, level, source.
 */
export function McqQuestion(props: {
  item: ServedItem;
  unitName: string;
  unitPosition: number;
  /** ST-16: called once the question locks (its result, or null if the server already had one). */
  onAnswered?(result: SubmitAnswerResponse | null): void;
  /** ST-20: open one more question like this one (from the explanation). */
  onSimilar?(): void;
  /** ST-43: this month's free questions in the unit ran out (the server refused this answer). */
  onLimitReached?(): void;
  /** ST-24: the set's answered items, for "Offline" in the explanation. */
  setItemIds?: string[];
  /** ST-60: sends the pick another way (the Fizzle's timed answer); default submit_answer. */
  submit?(option: number): ReturnType<typeof submitAnswer>;
  /** ST-60: open already answered (null pick = the time ran out). */
  initial?: { picked: number | null; result: SubmitAnswerResponse };
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { item, unitName, unitPosition, onAnswered, onSimilar, onLimitReached } = props;
  const [answer, setAnswer] = useState<Answer>(() =>
    props.initial
      ? props.initial.picked === null
        ? { status: 'timedOut', result: props.initial.result }
        : { status: 'done', picked: props.initial.picked, result: props.initial.result }
      : { status: 'open' },
  );
  const [explaining, setExplaining] = useState(false);
  const sending = useRef(false);
  const pictures = useQuestionPictures(item);
  const pictureUri = (path: string) =>
    pictures.state.status === 'ready' ? pictures.state.urls[path] : undefined;

  const pick = async (option: number) => {
    if (sending.current || answer.status !== 'open') return;
    sending.current = true;
    setAnswer({ status: 'sending', picked: option });
    const res = props.submit
      ? await props.submit(option)
      : await submitAnswer(item.item_id, option);
    sending.current = false;
    if (res.ok) {
      setAnswer({ status: 'done', picked: option, result: res.result });
      onAnswered?.(res.result);
      analytics.track('answer_submitted', {
        unit_position: unitPosition,
        difficulty: item.difficulty,
        source: item.source,
        correct: res.result.is_correct,
      });
      return;
    }
    analytics.track('answer_failed', { reason: res.error });
    if (res.error === 'already_answered') {
      setAnswer({ status: 'locked' });
      onAnswered?.(null);
    } else {
      setAnswer({ status: 'open', error: res.error });
      if (res.error === 'free_limit_reached') onLimitReached?.();
    }
  };

  const locked =
    answer.status === 'done' || answer.status === 'locked' || answer.status === 'timedOut';
  const result = answer.status === 'done' || answer.status === 'timedOut' ? answer.result : null;

  return (
    <View testID="practice-question" style={styles.gap}>
      <View style={styles.tags}>
        <Tag testID="practice-tag-unit" label={unitName} colors={colors} strong />
        <Tag
          testID="practice-tag-level"
          label={t('units.level', { level: item.difficulty })}
          colors={colors}
        />
        <Tag
          testID="practice-tag-source"
          label={t(`practice.source.${item.source}`)}
          colors={colors}
        />
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text testID="practice-stem" style={[styles.stem, { color: colors.text }]}>
          {item.stem}
        </Text>
        {item.diagram_path && pictureUri(item.diagram_path) ? (
          <QuestionPicture
            testID="practice-diagram"
            uri={pictureUri(item.diagram_path)!}
            accessibilityLabel={t('practice.diagramA11y')}
          />
        ) : null}
        {pictures.state.status === 'loading' ? (
          <ActivityIndicator testID="practice-pictures-loading" color={colors.primary} />
        ) : null}
        {pictures.state.status === 'error' ? (
          <View style={styles.picturesError}>
            <Text
              testID="practice-pictures-error"
              accessibilityRole="alert"
              style={[styles.picturesErrorText, { color: colors.wrongText }]}
            >
              {t(`practice.picturesError.${pictures.state.error}`)}
            </Text>
            <Pressable
              testID="practice-pictures-retry"
              accessibilityRole="button"
              onPress={pictures.retry}
              style={({ pressed }) => [
                styles.retry,
                { borderColor: colors.primary },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.retryText, { color: colors.primary }]}>
                {t('practice.picturesRetry')}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View
        style={styles.gap}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('practice.optionsLabel')}
      >
        {item.options.map((option, i) => {
          const n = i + 1;
          const text = optionText(option);
          const imageUri = typeof option === 'string' ? undefined : pictureUri(option.image);
          const isCorrect = result?.correct_option === n;
          const isWrongPick =
            result !== null && answer.status === 'done' && answer.picked === n && !isCorrect;
          const isSending = answer.status === 'sending' && answer.picked === n;
          const mark = isCorrect
            ? t('practice.markCorrect')
            : isWrongPick
              ? t('practice.markWrong')
              : '';
          return (
            <Pressable
              key={n}
              testID={`practice-option-${n}`}
              accessibilityRole="radio"
              accessibilityLabel={[
                t('practice.optionA11y', { n, text: text ?? t('practice.pictureOptionA11y') }),
                isCorrect ? t('practice.optionCorrectA11y') : '',
                isWrongPick ? t('practice.optionWrongA11y') : '',
              ]
                .filter(Boolean)
                .join(', ')}
              accessibilityState={{
                checked:
                  (answer.status === 'done' || answer.status === 'sending') && answer.picked === n,
                disabled: locked || answer.status === 'sending',
                busy: isSending,
              }}
              disabled={locked || answer.status === 'sending'}
              onPress={() => void pick(n)}
              style={({ pressed }) => [
                styles.option,
                optionColors(colors, { isCorrect, isWrongPick, isSending }),
                locked && !isCorrect && !isWrongPick && styles.dimmed,
                pressed && !locked && styles.pressed,
              ]}
            >
              <View style={[styles.number, { backgroundColor: colors.glyph }]}>
                <Text style={[styles.numberText, { color: colors.glyphText }]}>({n})</Text>
              </View>
              {text !== null ? (
                <Text style={[styles.optionText, { color: colors.text }]}>{text}</Text>
              ) : (
                <View style={styles.optionPicture}>
                  {imageUri ? (
                    <QuestionPicture
                      testID={`practice-option-${n}-image`}
                      uri={imageUri}
                      accessibilityLabel={t('practice.optionPictureA11y', { n })}
                      compact
                    />
                  ) : null}
                </View>
              )}
              {isSending ? (
                <ActivityIndicator color={colors.primary} />
              ) : mark ? (
                <Text
                  testID={`practice-option-${n}-mark`}
                  style={[
                    styles.mark,
                    { color: isCorrect ? colors.correctText : colors.wrongText },
                  ]}
                >
                  {mark}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {result ? (
        <>
          <Text
            testID="practice-result"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              styles.result,
              result.is_correct
                ? { backgroundColor: colors.correctBg, color: colors.correctText }
                : { backgroundColor: colors.wrongBg, color: colors.wrongText },
            ]}
          >
            {result.is_correct
              ? t('practice.resultCorrect')
              : t('practice.resultWrong', {
                  n: result.correct_option,
                  text: answerText(item, result.correct_option, t('practice.pictureOption')),
                })}
          </Text>
          <Pressable
            testID="practice-explain"
            accessibilityRole="button"
            accessibilityLabel={t('practice.explain')}
            onPress={() => {
              setExplaining(true);
              analytics.track('explanation_opened', {
                unit_position: unitPosition,
                correct: result.is_correct,
              });
            }}
            style={({ pressed }) => [
              styles.explain,
              { borderColor: colors.primary, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.explainText, { color: colors.label }]}>
              {t('practice.explain')}
            </Text>
          </Pressable>
          <ExplanationSheet
            visible={explaining}
            item={item}
            result={result}
            picked={answer.status === 'done' ? answer.picked : undefined}
            unitPosition={unitPosition}
            onClose={() => setExplaining(false)}
            onSimilar={
              onSimilar
                ? () => {
                    setExplaining(false);
                    onSimilar();
                  }
                : undefined
            }
            setItemIds={props.setItemIds}
          />
        </>
      ) : answer.status === 'locked' ? (
        <Text
          testID="practice-result"
          accessibilityRole="alert"
          style={[styles.result, { backgroundColor: colors.surface, color: colors.text }]}
        >
          {t('practice.alreadyAnswered')}
        </Text>
      ) : answer.status === 'open' && answer.error ? (
        <Text
          testID="practice-answer-error"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.result, { backgroundColor: colors.dangerBg, color: colors.danger }]}
        >
          {t(`practice.answerErrors.${answer.error}`)}
        </Text>
      ) : null}
    </View>
  );
}

function optionColors(
  colors: Palette,
  s: { isCorrect: boolean; isWrongPick: boolean; isSending: boolean },
) {
  if (s.isCorrect)
    return { backgroundColor: colors.correctBg, borderColor: colors.correctBorder, borderWidth: 2 };
  if (s.isWrongPick)
    return { backgroundColor: colors.wrongBg, borderColor: colors.wrongBorder, borderWidth: 2 };
  if (s.isSending)
    return {
      backgroundColor: colors.optionSelected,
      borderColor: colors.optionSelectedBorder,
      borderWidth: 2,
    };
  return { backgroundColor: colors.option, borderColor: colors.optionBorder, borderWidth: 1 };
}

function Tag(props: { testID: string; label: string; colors: Palette; strong?: boolean }) {
  const { testID, label, colors, strong } = props;
  // The id sits on the text itself so end-to-end tests on Android can read it.
  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: strong ? colors.glyph : colors.surface,
          borderColor: colors.surfaceBorder,
        },
      ]}
    >
      <Text
        testID={testID}
        style={[styles.tagText, { color: strong ? colors.glyphText : colors.textMuted }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  picturesError: { gap: 8, marginTop: 10 },
  picturesErrorText: { fontSize: 14 },
  retry: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryText: { fontSize: 14, fontWeight: '600' },
  optionPicture: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderWidth: 1, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 10 },
  tagText: { fontSize: 12, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg },
  stem: { fontSize: 16, lineHeight: 26 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  dimmed: { opacity: 0.6 },
  explain: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explainText: { fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  number: {
    minWidth: 34,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontSize: 14, fontWeight: '700' },
  optionText: { flex: 1, fontSize: 16, lineHeight: 23 },
  mark: { fontSize: 13, fontWeight: '700' },
  result: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 21,
    padding: 12,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
});
