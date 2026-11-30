import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Difficulty, GetPracticeSetResponse } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { TextButton } from '@/components/text-button';
import { ErrorMessage } from '@/components/error-message';
import { LimitState } from '@/components/limit-state';
import { EmptyState } from '@/components/empty-state';
import { SkeletonBlock } from '@/components/skeleton';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import { loadFreeDailyLimit, startPractice, type StartError } from './practice';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: StartError }
  | { status: 'ready'; set: GetPracticeSetResponse };

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function toDifficulty(value: unknown): Difficulty | null {
  return value === '1' ? 1 : value === '2' ? 2 : value === '3' ? 3 : null;
}

/**
 * ST-14 · tapping a unit starts a practice set from it, at the difficulty chosen on the
 * units screen. The server picks the questions, applies the free daily limit and records what
 * was served; questions arrive without answers. This screen shows the set's first question.
 * Answering with instant feedback is ST-15.
 */
export function PracticeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    unit?: string;
    name?: string;
    position?: string;
    difficulty?: string;
  }>();
  const unitId = typeof params.unit === 'string' ? params.unit : '';
  const name = typeof params.name === 'string' ? params.name : '';
  const position = Number(params.position) || 0;
  const difficulty = toDifficulty(params.difficulty);

  const [state, setState] = useState<State>({ status: 'loading' });
  const [limit, setLimit] = useState<number | null>(null);
  const busy = useRef(false);

  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ status: 'loading' });
    const result = await startPractice(unitId, difficulty);
    busy.current = false;
    if (!result.ok) {
      setState({ status: 'error', error: result.error });
      analytics.track('practice_start_failed', { reason: result.error });
      if (result.error === 'daily_limit_reached') void loadFreeDailyLimit().then(setLimit);
      return;
    }
    setState({ status: 'ready', set: result.set });
    analytics.track('practice_started', {
      unit_position: position,
      difficulty: difficulty ?? 'all',
      size: result.set.items.length,
    });
  }, [unitId, difficulty, position]);

  // One set per visit: a re-render never starts another.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/units'));

  const first = state.status === 'ready' ? state.set.items[0] : undefined;

  return (
    <Screen testID="practice-screen">
      <View style={styles.top}>
        <TextButton testID="practice-back" label={t('practice.back')} onPress={back} />
      </View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {name}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          {difficulty ? t('units.level', { level: difficulty }) : t('practice.allLevels')}
        </Text>
      </View>

      {state.status === 'loading' ? (
        <View
          testID="practice-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={20} width="40%" />
          <SkeletonBlock height={96} />
          {LETTERS.map((l) => (
            <SkeletonBlock key={l} height={52} />
          ))}
        </View>
      ) : state.status === 'error' ? (
        state.error === 'daily_limit_reached' ? (
          <LimitState testID="practice-limit" kind="daily_limit" limit={limit ?? undefined} />
        ) : state.error === 'no_questions' ? (
          <EmptyState
            testID="practice-empty"
            title={t('practice.emptyTitle')}
            body={t('practice.emptyBody')}
            actionLabel={t('practice.back')}
            onAction={back}
          />
        ) : (
          <ErrorMessage
            testID="practice-error"
            message={t(`practice.errors.${state.error}`)}
            actionLabel={state.error === 'session_expired' ? undefined : t('states.retry')}
            onAction={state.error === 'session_expired' ? undefined : () => void start()}
          />
        )
      ) : first ? (
        <View testID="practice-question" style={styles.gap}>
          <Text testID="practice-progress" style={[styles.progress, { color: colors.textMuted }]}>
            {t('practice.progress', { n: first.position, count: state.set.items.length })}
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}
          >
            <Text testID="practice-stem" style={[styles.stem, { color: colors.text }]}>
              {first.stem}
            </Text>
          </View>
          <View style={styles.gap}>
            {first.options.map((option, i) => (
              <View
                key={LETTERS[i]}
                testID={`practice-option-${i + 1}`}
                style={[
                  styles.option,
                  { backgroundColor: colors.option, borderColor: colors.optionBorder },
                ]}
              >
                <View style={[styles.letter, { backgroundColor: colors.glyph }]}>
                  <Text style={[styles.letterText, { color: colors.glyphText }]}>{LETTERS[i]}</Text>
                </View>
                <Text style={[styles.optionText, { color: colors.text }]}>{option}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start', marginTop: -space.md },
  heading: { gap: 4 },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { fontSize: 14 },
  gap: { gap: 10 },
  progress: { fontSize: 13, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg },
  stem: { fontSize: 16, lineHeight: 25 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  letter: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { fontSize: 14, fontWeight: '700' },
  optionText: { flex: 1, fontSize: 15, lineHeight: 22 },
});
