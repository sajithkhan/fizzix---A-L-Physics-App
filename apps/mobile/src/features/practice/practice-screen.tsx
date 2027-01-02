import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  unitName,
  type Difficulty,
  type GetPracticeSetResponse,
  type SetResult as SetResultData,
  type UnitNames,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { TextButton } from '@/components/text-button';
import { PrimaryButton } from '@/components/primary-button';
import { ErrorMessage } from '@/components/error-message';
import { LimitState } from '@/components/limit-state';
import { EmptyState } from '@/components/empty-state';
import { SkeletonBlock } from '@/components/skeleton';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import {
  finishSet,
  loadFreeUnitLimit,
  startPractice,
  startSimilar,
  type FinishError,
  type StartError,
} from './practice';
import { McqQuestion } from './mcq-question';
import { useLocaleState } from '@/features/language/locale-context';
import { startReview } from '@/features/mistakes/mistakes';
import { SetResult } from './set-result';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: StartError }
  | { status: 'ready'; set: GetPracticeSetResponse };

/** ST-35: the server's result for the finished set. */
type ResultState =
  | { status: 'loading' }
  | { status: 'error'; error: FinishError }
  | { status: 'ready'; result: SetResultData };

const SKELETON_OPTIONS = [1, 2, 3, 4, 5];

function toDifficulty(value: unknown): Difficulty | null {
  return value === '1' ? 1 : value === '2' ? 2 : value === '3' ? 3 : null;
}

/**
 * ST-14 · tapping a unit starts a practice set from it, at the difficulty chosen on the
 * units screen. The server picks the questions, applies the free monthly limit and records what
 * was served; questions arrive without answers. ST-15: answer it with instant feedback.
 * ST-16: the top bar shows "7 / 10" and a progress bar; "Next question" moves on, and after
 * the last one the result opens. ST-35: the server's game score (score, time, stars, XP, level,
 * wrong answers with their explanations); a similar question keeps the short score card.
 * ST-20: with `similar`, it serves one question like an answered one; Back returns to the set.
 * ST-68: with `review`, it serves my due mistakes (each with its own unit); the server moves
 * each one to its next review day as it is answered, so the end shows the short score card.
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
    /** ST-20: an answered item; serve one question like it instead of a set. */
    similar?: string;
    /** ST-68: a review set of my due mistakes. */
    review?: string;
  }>();
  const unitId = typeof params.unit === 'string' ? params.unit : '';
  const name = typeof params.name === 'string' ? params.name : '';
  const position = Number(params.position) || 0;
  const difficulty = toDifficulty(params.difficulty);
  const similarTo = typeof params.similar === 'string' ? params.similar : null;
  const review = params.review === '1';
  // A review set or a single similar question has no game result, only the short score card.
  const shortResult = review || similarTo !== null;
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const [reviewUnits, setReviewUnits] = useState<
    Record<string, { names: UnitNames; position: number }>
  >({});

  const [state, setState] = useState<State>({ status: 'loading' });
  const [limit, setLimit] = useState<number | null>(null);
  const busy = useRef(false);
  // ST-16: where I am in the set, and each answer's result (true/false; null = locked unknown).
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, boolean | null>>({});
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<ResultState>({ status: 'loading' });
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // ST-43: this month's free questions in the unit are used: Premium opens; closing it
  // comes back here.
  const openPremium = useCallback(() => {
    analytics.track('limit_reached', { feature: 'mcq' });
    router.push({ pathname: '/premium', params: { reason: 'mcq', unit: name } });
  }, [router, name]);

  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ status: 'loading' });
    setIndex(0);
    setResults({});
    setFinished(false);
    setResult({ status: 'loading' });
    const result = review
      ? await startReview().then((res) => {
          if (!res.ok) return res;
          const { units, ...set } = res.value;
          setReviewUnits(
            Object.fromEntries(
              units.map((u) => [u.item_id, { names: u.names, position: u.position }]),
            ),
          );
          return { ok: true as const, set };
        })
      : similarTo
        ? await startSimilar(similarTo)
        : await startPractice(unitId, difficulty);
    busy.current = false;
    if (!result.ok) {
      setState({ status: 'error', error: result.error });
      analytics.track('practice_start_failed', { reason: result.error });
      if (result.error === 'free_limit_reached') {
        void loadFreeUnitLimit().then(setLimit);
        openPremium();
      }
      return;
    }
    setState({ status: 'ready', set: result.set });
    if (review) {
      analytics.track('review_started', { size: result.set.items.length });
      return;
    }
    analytics.track('practice_started', {
      unit_position: position,
      difficulty: difficulty ?? 'all',
      size: result.set.items.length,
    });
  }, [unitId, difficulty, position, similarTo, review, openPremium]);

  // One set per visit: a re-render never starts another.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/units'));

  const items = state.status === 'ready' ? state.set.items : [];
  const current = finished ? undefined : items[index];
  const total = items.length;
  const answered = current ? current.item_id in results : false;
  const isLast = index === total - 1;
  const correct = Object.values(results).filter((r) => r === true).length;
  const title = review ? t('practice.reviewTitle') : name;
  const currentUnit = current && review ? reviewUnits[current.item_id] : undefined;

  // ST-35: the server works out and stores the result; asking again gives the same one.
  const loadResult = useCallback(async () => {
    if (state.status !== 'ready' || shortResult) return;
    setResult({ status: 'loading' });
    const res = await finishSet(state.set.set_id);
    if (!res.ok) {
      setResult({ status: 'error', error: res.error });
      analytics.track('set_result_failed', { reason: res.error });
      return;
    }
    setResult({ status: 'ready', result: res.result });
    analytics.track('set_result_shown', {
      unit_position: position,
      size: res.result.total,
      correct: res.result.correct,
      stars: res.result.stars,
      xp: res.result.xp.total,
      level: res.result.level.level,
    });
  }, [state, shortResult, position]);

  const next = () => {
    if (!answered) return;
    if (isLast) {
      setFinished(true);
      void loadResult();
      if (review) analytics.track('review_finished', { size: total, correct });
      else
        analytics.track('practice_finished', {
          unit_position: position,
          difficulty: difficulty ?? 'all',
          size: total,
          correct,
        });
    } else {
      setIndex((i) => i + 1);
    }
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Screen testID="practice-screen" scrollRef={scrollRef}>
      <View style={styles.top}>
        <TextButton testID="practice-back" label={t('practice.back')} onPress={back} />
      </View>
      {current ? (
        <View testID="practice-topbar" style={styles.topbar}>
          <View style={styles.countRow}>
            <Text
              accessibilityRole="header"
              accessibilityLabel={t('practice.progress', { n: index + 1, count: total })}
              style={[styles.title, { color: colors.text }]}
            >
              {title}
            </Text>
            <Text testID="practice-count" style={[styles.count, { color: colors.text }]}>
              {t('practice.count', { n: index + 1, count: total })}
            </Text>
          </View>
          <View
            testID="practice-bar"
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: total, now: index + 1 }}
            style={[styles.track, { backgroundColor: colors.surfaceBorder }]}
          >
            <View
              style={[
                styles.fill,
                { width: `${((index + 1) / total) * 100}%`, backgroundColor: colors.primary },
              ]}
            />
          </View>
        </View>
      ) : (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
      )}

      {state.status === 'loading' ? (
        <View
          testID="practice-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={20} width="40%" />
          <SkeletonBlock height={96} />
          {SKELETON_OPTIONS.map((n) => (
            <SkeletonBlock key={n} height={52} />
          ))}
        </View>
      ) : state.status === 'error' ? (
        state.error === 'free_limit_reached' ? (
          <LimitState
            testID="practice-limit"
            kind="free_limit"
            limit={limit ?? undefined}
            unitName={name}
            onUpgrade={openPremium}
          />
        ) : state.error === 'no_similar' ? (
          <EmptyState
            testID="practice-no-similar"
            title={t('practice.noSimilarTitle')}
            body={t('practice.noSimilarBody')}
            actionLabel={t('practice.backToSet')}
            onAction={back}
          />
        ) : state.error === 'no_due' ? (
          <EmptyState
            testID="practice-no-due"
            title={t('mistakes.dueNone')}
            body={t('practice.errors.no_due')}
            actionLabel={t('practice.backToMistakes')}
            onAction={back}
          />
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
      ) : finished ? (
        <View testID="practice-done" style={styles.gap}>
          {shortResult || (result.status === 'error' && result.error === 'set_not_finished') ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
              ]}
            >
              <Text accessibilityRole="header" style={[styles.doneTitle, { color: colors.text }]}>
                {t('practice.doneTitle')}
              </Text>
              <Text testID="practice-score" style={[styles.doneBody, { color: colors.textMuted }]}>
                {t('practice.doneScore', { correct, count: total })}
              </Text>
              {review ? (
                <Text
                  testID="practice-review-note"
                  style={[styles.doneBody, { color: colors.textMuted }]}
                >
                  {t('practice.reviewDone')}
                </Text>
              ) : null}
            </View>
          ) : result.status === 'loading' ? (
            <View
              testID="set-result-loading"
              accessible
              accessibilityLabel={t('result.loading')}
              style={styles.gap}
            >
              <SkeletonBlock height={190} />
              <SkeletonBlock height={120} />
            </View>
          ) : result.status === 'error' ? (
            <ErrorMessage
              testID="set-result-error"
              message={t(`result.errors.${result.error}`)}
              actionLabel={result.error === 'session_expired' ? undefined : t('states.retry')}
              onAction={result.error === 'session_expired' ? undefined : () => void loadResult()}
            />
          ) : (
            <SetResult
              result={result.result}
              items={items}
              unitName={name}
              unitPosition={position}
            />
          )}
          {shortResult ? null : (
            <PrimaryButton
              testID="practice-again"
              label={t('practice.again')}
              onPress={() => void start()}
            />
          )}
          <TextButton
            testID="practice-done-back"
            label={
              review
                ? t('practice.backToMistakes')
                : similarTo
                  ? t('practice.backToSet')
                  : t('practice.back')
            }
            onPress={back}
          />
        </View>
      ) : current ? (
        <View style={styles.gap}>
          <McqQuestion
            key={current.item_id}
            item={current}
            unitName={
              currentUnit ? unitName(currentUnit.names, medium, currentUnit.position) : name
            }
            unitPosition={currentUnit?.position ?? position}
            onAnswered={(r) =>
              setResults((prev) => ({ ...prev, [current.item_id]: r ? r.is_correct : null }))
            }
            onLimitReached={openPremium}
            onSimilar={
              review
                ? undefined
                : () => {
                    analytics.track('similar_requested', { unit_position: position });
                    router.push({
                      pathname: '/practice',
                      params: {
                        unit: unitId,
                        name,
                        position: String(position),
                        similar: current.item_id,
                      },
                    });
                  }
            }
            setItemIds={Object.keys(results)}
          />
          {answered ? (
            <PrimaryButton
              testID="practice-next"
              label={isLast ? t('practice.finish') : t('practice.next')}
              onPress={next}
            />
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start', marginTop: -space.md },
  title: { flexShrink: 1, fontSize: 20, fontWeight: '700' },
  topbar: { gap: 8 },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  count: { fontSize: 15, fontWeight: '700' },
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill },
  gap: { gap: 12 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 6 },
  doneTitle: { fontSize: 20, fontWeight: '700' },
  doneBody: { fontSize: 15, lineHeight: 22 },
});
