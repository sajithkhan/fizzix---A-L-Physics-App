import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { fizzleSeconds, type FizzleDay, type FizzleResponse } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/empty-state';
import { ErrorMessage } from '@/components/error-message';
import { PrimaryButton } from '@/components/primary-button';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { McqQuestion } from '@/features/practice/mcq-question';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme, type Palette } from '@/theme';
import { FizzleShare } from './fizzle-share';
import { answerFizzle, loadFizzle, startFizzle, type FizzleError } from './fizzle';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: FizzleError }
  | { status: 'ready'; fizzle: FizzleResponse };

type Played = Extract<FizzleResponse, { state: 'new' | 'playing' | 'done' }>;

/**
 * ST-60 · Fizzle (Screen 15): one question a day, the same for every student in my medium.
 * One try with a 60-second clock run on the server; then right or wrong, my time, my place
 * among today's players and the explanation. Free and Premium both play; it does not use the
 * free plan's questions. My streak and my week show at the top.
 */
export function FizzleScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<FizzleError | null>(null);
  // Answered on this screen: the question stays mounted and shows its own result.
  const answeredHere = useRef(false);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await loadFizzle();
    setState(
      res.ok ? { status: 'ready', fizzle: res.value } : { status: 'error', error: res.error },
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const start = async () => {
    setStarting(true);
    setStartError(null);
    const res = await startFizzle();
    setStarting(false);
    if (!res.ok) {
      setStartError(res.error);
      return;
    }
    setState({ status: 'ready', fizzle: res.value });
    analytics.track('fizzle_started', { streak: res.value.streak });
  };

  const fizzle = state.status === 'ready' ? state.fizzle : null;

  return (
    <Screen testID="fizzle-screen">
      <View style={styles.header}>
        <TextButton testID="fizzle-close" label={t('fizzle.close')} onPress={() => router.back()} />
        <View style={styles.titleBox}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.label }]}>
            {t('fizzle.title')}
          </Text>
          {fizzle && fizzle.state !== 'none' ? (
            <Text testID="fizzle-day" style={[styles.sub, { color: colors.textMuted }]}>
              {t('fizzle.day', { n: fizzle.day_number })}
            </Text>
          ) : null}
        </View>
        {fizzle ? <StreakBadge streak={fizzle.streak} colors={colors} /> : <View />}
      </View>

      {state.status === 'loading' ? (
        <View
          testID="fizzle-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={140} />
          <SkeletonBlock height={260} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="fizzle-error"
          message={t(`fizzle.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.fizzle.state === 'none' ? (
        <EmptyState
          testID="fizzle-none"
          title={t('fizzle.noneTitle')}
          body={t('fizzle.noneBody')}
          actionLabel={t('fizzle.backHome')}
          onAction={() => router.back()}
        />
      ) : state.fizzle.state === 'new' ? (
        <View style={styles.gap}>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}
          >
            <Text
              testID="fizzle-unit"
              style={[styles.chip, { color: colors.glyphText, backgroundColor: colors.glyph }]}
            >
              {state.fizzle.unit.name}
            </Text>
            <Text style={[styles.introTitle, { color: colors.text }]}>
              {t('fizzle.introTitle')}
            </Text>
            <Text style={[styles.body, { color: colors.textMuted }]}>
              {t('fizzle.introBody', { seconds: state.fizzle.seconds })}
            </Text>
          </View>
          <Week week={state.fizzle.week} colors={colors} />
          {startError ? (
            <ErrorMessage testID="fizzle-start-error" message={t(`fizzle.errors.${startError}`)} />
          ) : null}
          <PrimaryButton
            testID="fizzle-start"
            label={t('fizzle.start')}
            loading={starting}
            onPress={() => void start()}
          />
        </View>
      ) : (
        <Playing
          key={`${state.fizzle.item?.item_id}:${state.fizzle.state === 'done' && !answeredHere.current ? 'done' : 'live'}`}
          fizzle={state.fizzle}
          onAnswered={(next) => {
            answeredHere.current = true;
            setState({ status: 'ready', fizzle: next });
            if (next.state === 'done' && next.result)
              analytics.track('fizzle_answered', {
                correct: next.result.is_correct,
                timed_out: next.result.timed_out,
                seconds: fizzleSeconds(next.result.time_ms),
                streak: next.streak,
              });
          }}
          onTimeUp={(next) => setState({ status: 'ready', fizzle: next })}
          onReload={() => void load()}
        />
      )}
    </Screen>
  );
}

function Playing(props: {
  fizzle: Played;
  onAnswered(next: Played): void;
  onTimeUp(next: Played): void;
  onReload(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { fizzle } = props;
  const item = fizzle.item;
  const done = fizzle.state === 'done';
  const [left, setLeft] = useState(fizzle.seconds_left ?? 0);
  const asking = useRef(false);

  // The screen's clock is only a display: when it reaches 0 the server is asked, and its
  // own clock decides whether the time is really up.
  useEffect(() => {
    if (done) return;
    const deadline = Date.now() + (fizzle.seconds_left ?? 0) * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(next);
      if (next === 0 && !asking.current) {
        asking.current = true;
        void answerFizzle(null).then((res) => {
          asking.current = false;
          if (res.ok && res.value.state === 'done') props.onTimeUp(res.value);
          else if (res.ok && res.value.state === 'playing') setLeft(res.value.seconds_left ?? 0);
        });
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, fizzle.seconds_left]);

  if (!item) return null;
  const result = fizzle.result;
  const elapsed = fizzle.seconds - left;

  return (
    <View style={styles.gap}>
      {!done ? (
        <View style={styles.gap}>
          <View style={styles.timerRow}>
            <Text
              testID="fizzle-unit"
              style={[styles.chip, { color: colors.glyphText, backgroundColor: colors.glyph }]}
            >
              {fizzle.unit.name}
            </Text>
            <Text
              testID="fizzle-timer"
              accessibilityLabel={t('fizzle.timerA11y', { left })}
              style={[styles.timer, { color: left <= 10 ? colors.wrongText : colors.textMuted }]}
            >
              {t('fizzle.timer', { elapsed: clock(elapsed), total: clock(fizzle.seconds) })}
            </Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceBorder }]}>
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: colors.primary,
                  width: `${Math.min(100, (elapsed / fizzle.seconds) * 100)}%`,
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      <McqQuestion
        item={item}
        unitName={fizzle.unit.name}
        unitPosition={fizzle.unit.position}
        initial={result ? { picked: result.selected, result } : undefined}
        submit={async (option) => {
          const res = await answerFizzle(option);
          if (!res.ok) {
            if (res.error === 'already_answered') props.onReload();
            return {
              ok: false,
              error:
                res.error === 'no_fizzle' || res.error === 'already_answered'
                  ? 'already_answered'
                  : res.error,
            };
          }
          if (res.value.state !== 'done' || !res.value.result)
            return { ok: false, error: 'internal' };
          props.onAnswered(res.value);
          const r = res.value.result;
          return {
            ok: true,
            result: {
              is_correct: r.is_correct,
              correct_option: r.correct_option,
              explanation: r.explanation,
            },
          };
        }}
      />

      {done && result ? (
        <View
          testID="fizzle-result"
          style={[styles.resultCard, { backgroundColor: colors.primary }]}
        >
          <Text
            testID="fizzle-result-title"
            accessibilityRole="alert"
            style={[styles.resultTitle, { color: colors.onPrimary }]}
          >
            {result.timed_out
              ? t('fizzle.timedOut')
              : result.is_correct
                ? t('fizzle.right', { seconds: fizzleSeconds(result.time_ms) })
                : t('fizzle.wrong', { seconds: fizzleSeconds(result.time_ms) })}
          </Text>
          {result.top_percent !== null ? (
            <Text testID="fizzle-top" style={[styles.resultSub, { color: colors.onPrimary }]}>
              {t('fizzle.top', { percent: result.top_percent })}
            </Text>
          ) : null}
          <Text style={[styles.resultSub, { color: colors.onPrimary }]}>
            {t('fizzle.comeBack')}
          </Text>
          <Week week={fizzle.week} colors={colors} onPrimary />
          <FizzleShare dayNumber={fizzle.day_number} result={result} />
        </View>
      ) : null}
    </View>
  );
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function StreakBadge(props: { streak: number; colors: Palette }) {
  const { t } = useTranslation();
  return (
    <View
      testID="fizzle-streak"
      accessible
      accessibilityLabel={t('fizzle.streakA11y', { count: props.streak })}
      style={[
        styles.badge,
        { backgroundColor: props.colors.highlightBg, borderColor: props.colors.highlightBorder },
      ]}
    >
      <Text style={[styles.badgeText, { color: props.colors.text }]}>
        {t('fizzle.streak', { count: props.streak })}
      </Text>
    </View>
  );
}

/** My last 7 days, oldest first: ✓ right, ✗ wrong or late, · not played (never colour alone). */
function Week(props: { week: FizzleDay[]; colors: Palette; onPrimary?: boolean }) {
  const { t } = useTranslation();
  const { colors } = props;
  const right = props.week.filter((d) => d.correct === true).length;
  const wrong = props.week.filter((d) => d.correct === false).length;
  return (
    <View
      testID="fizzle-week"
      accessible
      accessibilityLabel={t('fizzle.weekA11y', { right, wrong })}
      style={styles.week}
    >
      <Text
        style={[styles.weekLabel, { color: props.onPrimary ? colors.onPrimary : colors.textMuted }]}
      >
        {t('fizzle.week')}
      </Text>
      {props.week.map((d) => (
        <View
          key={d.day}
          style={[
            styles.dayBox,
            d.correct === true
              ? { backgroundColor: colors.correctBg, borderColor: colors.correctBorder }
              : d.correct === false
                ? { backgroundColor: colors.wrongBg, borderColor: colors.wrongBorder }
                : { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text
            style={[
              styles.dayMark,
              {
                color:
                  d.correct === true
                    ? colors.correctText
                    : d.correct === false
                      ? colors.wrongText
                      : colors.textMuted,
              },
            ]}
          >
            {d.correct === true ? '✓' : d.correct === false ? '✗' : '·'}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: space.md,
  },
  titleBox: { alignItems: 'center', flex: 1 },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 12 },
  gap: { gap: 12 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 10 },
  chip: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 99,
    overflow: 'hidden',
  },
  introTitle: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22 },
  timerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timer: { fontSize: 14, fontWeight: '700' },
  track: { height: 6, borderRadius: 99, overflow: 'hidden' },
  fill: { height: '100%' },
  resultCard: { borderRadius: radius.card, padding: space.lg, gap: 8 },
  resultTitle: { fontSize: 20, fontWeight: '800' },
  resultSub: { fontSize: 14 },
  badge: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 99,
    borderWidth: 1,
    justifyContent: 'center',
  },
  badgeText: { fontSize: 13, fontWeight: '700' },
  week: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  weekLabel: { fontSize: 12, marginRight: 4 },
  dayBox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayMark: { fontSize: 12, fontWeight: '700' },
});
