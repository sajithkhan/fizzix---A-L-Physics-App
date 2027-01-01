import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  formatCountdown,
  optionText,
  unitName,
  type FinishModelPaperResponse,
  type MyUnit,
  type PaperItem,
  type StartModelPaperResponse,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ErrorMessage } from '@/components/error-message';
import { PrimaryButton } from '@/components/primary-button';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { useLocaleState } from '@/features/language/locale-context';
import { ExplanationSheet } from '@/features/practice/explanation-sheet';
import { QuestionPicture } from '@/features/practice/question-picture';
import { useQuestionPictures } from '@/features/practice/question-pictures';
import { loadMyUnits } from '@/features/units/units';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme, type Palette } from '@/theme';
import { formatMinutes } from './paper-screen';
import { finishPaper, savePaperAnswer, startPaper, type SitError } from './paper';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: SitError }
  | { status: 'sitting'; paper: StartModelPaperResponse }
  | { status: 'finishing'; paper: StartModelPaperResponse | null }
  | {
      status: 'result';
      paper: StartModelPaperResponse | null;
      result: FinishModelPaperResponse;
      timeUp: boolean;
    };

/**
 * ST-32 · sit my model paper like the real exam (Screens 8 and 4). "Write now" starts the
 * server's clock; the countdown here follows it (the server decides when time is up). Choices
 * are saved one by one and can be changed; nothing says right or wrong until the end. Then:
 * score, time taken, each unit, and every question with a link to its explanation.
 */
export function SitScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const params = useLocalSearchParams<{ set?: string; battle?: string }>();
  const setId = typeof params.set === 'string' ? params.set : '';
  // ST-66: a squad battle play is sat the same way; it ends back on the battles.
  const battle = params.battle === '1';
  const doneRoute = battle ? '/battles' : '/home';

  const [state, setState] = useState<State>({ status: 'loading' });
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [explain, setExplain] = useState<string | null>(null);
  const endsAt = useRef(0);
  const finishing = useRef(false);

  const finish = useCallback(
    async (paper: StartModelPaperResponse | null, timeUp: boolean) => {
      if (finishing.current) return;
      finishing.current = true;
      setConfirm(false);
      setState({ status: 'finishing', paper });
      const res = await finishPaper(setId);
      finishing.current = false;
      if (!res.ok) {
        if (paper) {
          setState({ status: 'sitting', paper });
          setSaveError(
            t(`sit.finishErrors.${res.error === 'unknown_paper' ? 'internal' : res.error}`),
          );
        } else {
          setState({ status: 'error', error: res.error });
        }
        return;
      }
      setState({ status: 'result', paper, result: res.result, timeUp });
      if (timeUp) analytics.track('paper_time_up');
      analytics.track('paper_finished', {
        total: res.result.total,
        score: res.result.score,
        answered: res.result.answered,
        time_up: timeUp,
      });
    },
    [setId, t],
  );

  const start = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await startPaper(setId);
    if (!res.ok) {
      // Already over (for example the time ran out while the app was closed): show the result.
      if (res.error === 'paper_finished') {
        void finish(null, false);
        return;
      }
      setState({ status: 'error', error: res.error });
      return;
    }
    const { paper } = res;
    endsAt.current = Date.now() + paper.seconds_left * 1000;
    setSecondsLeft(paper.seconds_left);
    setAnswers(Object.fromEntries(paper.answers.map((a) => [a.item_id, a.selected])));
    setIndex(0);
    setState({ status: 'sitting', paper });
    analytics.track('paper_started', {
      total: paper.items.length,
      resumed: paper.seconds_left < paper.time_limit_seconds || paper.answers.length > 0,
    });
  }, [setId, finish]);

  useEffect(() => {
    void start();
    void loadMyUnits(null).then((r) => {
      if (r.ok) setUnits(r.units);
    });
  }, [start]);

  // The countdown: follows the server's deadline; at 0 the paper ends by itself.
  const sitting = state.status === 'sitting' ? state.paper : null;
  useEffect(() => {
    if (!sitting) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) void finish(sitting, true);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sitting, finish]);

  const pick = async (item: PaperItem, n: number) => {
    const before = answers[item.item_id];
    if (before === n) return;
    setSaveError(null);
    setAnswers((all) => ({ ...all, [item.item_id]: n }));
    const res = await savePaperAnswer(item.item_id, n);
    if (res.ok) {
      endsAt.current = Date.now() + res.secondsLeft * 1000;
      return;
    }
    setAnswers((all) => {
      const next = { ...all };
      if (before === undefined) delete next[item.item_id];
      else next[item.item_id] = before;
      return next;
    });
    if (res.error === 'time_up' || res.error === 'paper_finished') {
      void finish(sitting, res.error === 'time_up');
      return;
    }
    setSaveError(t(`sit.saveErrors.${res.error}`));
    analytics.track('paper_answer_save_failed', { reason: res.error });
  };

  const name = (unitId: string) => {
    const unit = units.find((u) => u.unitId === unitId);
    return unit ? unitName(unit.names, medium, unit.position) : '';
  };

  const header = (
    <View style={styles.header}>
      <Pressable
        testID="sit-back"
        accessibilityRole="button"
        accessibilityLabel={t('sit.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        style={[
          styles.back,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text style={[styles.backText, { color: colors.text }]}>‹</Text>
      </Pressable>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {battle ? t('battle.sitTitle') : t('sit.title')}
      </Text>
      {sitting ? (
        <Text
          testID="sit-timer"
          accessibilityRole="timer"
          accessibilityLabel={t('sit.timerA11y', {
            time: formatMinutes(Math.ceil(secondsLeft / 60), t),
          })}
          style={[
            styles.timer,
            {
              color: secondsLeft <= 300 ? colors.wrongText : colors.text,
              backgroundColor: secondsLeft <= 300 ? colors.wrongBg : colors.surface,
              borderColor: secondsLeft <= 300 ? colors.wrongBorder : colors.surfaceBorder,
            },
          ]}
        >
          {formatCountdown(secondsLeft)}
        </Text>
      ) : null}
    </View>
  );

  if (state.status === 'loading' || state.status === 'finishing') {
    return (
      <Screen testID="sit-screen">
        {header}
        <View
          testID="sit-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.list}
        >
          {state.status === 'finishing' ? (
            <Text style={[styles.muted, { color: colors.textMuted }]}>{t('sit.finishing')}</Text>
          ) : null}
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} height={64} />
          ))}
        </View>
      </Screen>
    );
  }

  if (state.status === 'error') {
    return (
      <Screen testID="sit-screen">
        {header}
        <ErrorMessage
          testID="sit-error"
          message={t(`sit.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void start()}
        />
      </Screen>
    );
  }

  if (state.status === 'result') {
    const { result, paper, timeUp } = state;
    const open = explain ? result.items.find((i) => i.item_id === explain) : undefined;
    const openItem = open ? paper?.items.find((i) => i.item_id === open.item_id) : undefined;
    return (
      <Screen testID="sit-screen">
        {header}
        <View testID="sit-result" style={styles.list}>
          {timeUp ? (
            <Text
              testID="sit-time-up"
              accessibilityRole="alert"
              style={[
                styles.notice,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.warning,
                },
              ]}
            >
              {t('sit.timeUp')}
            </Text>
          ) : null}
          <View style={[styles.scoreCard, { backgroundColor: colors.primary }]}>
            <Text style={[styles.scoreLabel, { color: colors.onPrimary }]}>
              {t('sit.resultTitle')}
            </Text>
            <Text
              testID="sit-score"
              accessibilityLabel={t('sit.scoreA11y', { score: result.score, total: result.total })}
              style={[styles.score, { color: colors.onPrimary }]}
            >
              {t('sit.score', { score: result.score, total: result.total })}
            </Text>
            <Text testID="sit-time" style={[styles.scoreLabel, { color: colors.onPrimary }]}>
              {t('sit.time', {
                taken: formatMinutes(Math.round(result.time_taken_seconds / 60), t),
                limit: formatMinutes(Math.round(result.time_limit_seconds / 60), t),
              })}
            </Text>
          </View>

          <Text style={[styles.section, { color: colors.text }]}>{t('sit.unitsTitle')}</Text>
          {result.units.map((u, i) => (
            <View
              key={u.unit_id}
              testID={`sit-unit-${i + 1}`}
              style={[
                styles.row,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
              ]}
            >
              <Text style={[styles.rowName, { color: colors.text }]}>{name(u.unit_id)}</Text>
              <Text style={[styles.rowScore, { color: colors.label }]}>
                {t('sit.unitScore', { correct: u.correct, total: u.total })}
              </Text>
            </View>
          ))}

          {/* ST-34 · the answer key: only here in the app, never in the printed paper. */}
          <Text style={[styles.section, { color: colors.text }]}>{t('sit.keyTitle')}</Text>
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t('sit.keyHint')}</Text>
          <View
            testID="sit-key"
            accessibilityLabel={t('sit.keyTitle')}
            style={[
              styles.key,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}
          >
            {result.items.map((it) => (
              <Text
                key={it.item_id}
                testID={`sit-key-${it.position}`}
                accessibilityLabel={t('sit.keyA11y', {
                  n: it.position,
                  correct: it.correct_option,
                })}
                style={[styles.keyCell, { color: colors.text }]}
              >
                {t('sit.keyCell', { n: it.position, correct: it.correct_option })}
              </Text>
            ))}
          </View>

          <Text style={[styles.section, { color: colors.text }]}>{t('sit.questionsTitle')}</Text>
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t('sit.questionsHint')}</Text>
          {result.items.map((it) => (
            <Pressable
              key={it.item_id}
              testID={`sit-q-${it.position}`}
              accessibilityRole="button"
              onPress={() => {
                setExplain(it.item_id);
                analytics.track('paper_explanation_opened', { position: it.position });
              }}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor:
                    it.selected === null
                      ? colors.surface
                      : it.is_correct
                        ? colors.correctBg
                        : colors.wrongBg,
                  borderColor:
                    it.selected === null
                      ? colors.surfaceBorder
                      : it.is_correct
                        ? colors.correctBorder
                        : colors.wrongBorder,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.rowName,
                  {
                    color:
                      it.selected === null
                        ? colors.text
                        : it.is_correct
                          ? colors.correctText
                          : colors.wrongText,
                  },
                ]}
              >
                {it.selected === null
                  ? t('sit.qBlank', { n: it.position, correct: it.correct_option })
                  : it.is_correct
                    ? t('sit.qRight', { n: it.position, picked: it.selected })
                    : t('sit.qWrong', {
                        n: it.position,
                        picked: it.selected,
                        correct: it.correct_option,
                      })}
              </Text>
              <Text
                importantForAccessibility="no"
                style={[styles.chevron, { color: colors.textMuted }]}
              >
                ›
              </Text>
            </Pressable>
          ))}

          <PrimaryButton
            testID="sit-done"
            label={battle ? t('battle.backToBattles') : t('sit.done')}
            onPress={() => router.replace(doneRoute)}
          />
        </View>

        {open && openItem ? (
          <ExplanationSheet
            visible
            item={openItem}
            result={{
              is_correct: open.is_correct,
              correct_option: open.correct_option,
              explanation: open.explanation,
            }}
            picked={open.selected ?? undefined}
            onClose={() => setExplain(null)}
          />
        ) : null}
      </Screen>
    );
  }

  // Sitting.
  const paper = state.paper;
  const item = paper.items[index]!;
  const total = paper.items.length;
  const blank = paper.items.filter((i) => answers[i.item_id] === undefined).length;

  return (
    <Screen
      testID="sit-screen"
      footer={
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.surfaceBorder },
          ]}
        >
          <View style={styles.nav}>
            <View style={styles.navButton}>
              <TextButton
                testID="sit-prev"
                label={t('sit.prev')}
                disabled={index === 0}
                onPress={() => setIndex((i) => Math.max(0, i - 1))}
              />
            </View>
            <View style={styles.navButton}>
              <TextButton
                testID="sit-next"
                label={t('sit.next')}
                disabled={index === total - 1}
                onPress={() => setIndex((i) => Math.min(total - 1, i + 1))}
              />
            </View>
          </View>
          <PrimaryButton
            testID="sit-finish"
            label={t('sit.finish')}
            onPress={() => setConfirm(true)}
          />
        </View>
      }
    >
      {header}

      <Text testID="sit-count" style={[styles.muted, { color: colors.textMuted }]}>
        {t('sit.count', { n: index + 1, total })}
      </Text>

      {saveError ? (
        <Text
          testID="sit-save-error"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.notice,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.danger },
          ]}
        >
          {saveError}
        </Text>
      ) : null}

      <PaperQuestion
        key={item.item_id}
        item={item}
        picked={answers[item.item_id]}
        onPick={(n) => void pick(item, n)}
        colors={colors}
      />

      <View accessibilityLabel={t('sit.mapLabel')} style={styles.map}>
        {paper.items.map((it, i) => {
          const done = answers[it.item_id] !== undefined;
          const current = i === index;
          return (
            <Pressable
              key={it.item_id}
              testID={`sit-map-${it.position}`}
              accessibilityRole="button"
              accessibilityLabel={
                done
                  ? t('sit.mapAnsweredA11y', { n: it.position })
                  : t('sit.mapA11y', { n: it.position })
              }
              accessibilityState={{ selected: current }}
              onPress={() => setIndex(i)}
              style={[
                styles.mapCell,
                {
                  backgroundColor: done ? colors.primary : colors.surface,
                  borderColor: current ? colors.text : done ? colors.primary : colors.inputBorder,
                  borderWidth: current ? 2 : 1,
                },
              ]}
            >
              <Text style={[styles.mapText, { color: done ? colors.onPrimary : colors.text }]}>
                {it.position}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ConfirmDialog
        testID="sit-confirm"
        visible={confirm}
        title={t('sit.confirmTitle')}
        body={
          blank > 0 ? t('sit.confirmBody', { blank, total }) : t('sit.confirmBodyAll', { total })
        }
        confirmLabel={t('sit.confirmOk')}
        cancelLabel={t('sit.confirmCancel')}
        onConfirm={() => void finish(paper, false)}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

/** One question with five choices (radio buttons). No right or wrong is shown. */
function PaperQuestion(props: {
  item: PaperItem;
  picked: number | undefined;
  onPick(n: number): void;
  colors: Palette;
}) {
  const { t } = useTranslation();
  const { item, picked, onPick, colors } = props;
  const pictures = useQuestionPictures(item);
  const uri = (path: string) =>
    pictures.state.status === 'ready' ? pictures.state.urls[path] : undefined;
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <Text testID="sit-stem" style={[styles.stem, { color: colors.text }]}>
        {item.stem}
      </Text>
      {item.diagram_path && uri(item.diagram_path) ? (
        <QuestionPicture
          testID="sit-diagram"
          uri={uri(item.diagram_path)!}
          accessibilityLabel={t('sit.diagramA11y')}
        />
      ) : null}
      {pictures.state.status === 'loading' ? (
        <ActivityIndicator testID="sit-pictures-loading" color={colors.primary} />
      ) : null}
      <View accessibilityRole="radiogroup" style={styles.options}>
        {item.options.map((option, i) => {
          const n = i + 1;
          const selected = picked === n;
          const text = optionText(option);
          const imageUri = typeof option === 'string' ? undefined : uri(option.image);
          return (
            <Pressable
              key={n}
              testID={`sit-option-${n}`}
              accessibilityRole="radio"
              accessibilityLabel={
                text === null
                  ? t('sit.optionPictureA11y', { n })
                  : `${t('sit.optionA11y', { n })}: ${text}`
              }
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onPick(n)}
              style={[
                styles.option,
                selected
                  ? {
                      backgroundColor: colors.optionSelected,
                      borderColor: colors.optionSelectedBorder,
                      borderWidth: 2,
                    }
                  : {
                      backgroundColor: colors.option,
                      borderColor: colors.optionBorder,
                      borderWidth: 1,
                    },
              ]}
            >
              <View
                style={[
                  styles.glyph,
                  { backgroundColor: selected ? colors.primary : colors.glyph },
                ]}
              >
                <Text
                  style={[
                    styles.glyphText,
                    { color: selected ? colors.onPrimary : colors.glyphText },
                  ]}
                >
                  {n}
                </Text>
              </View>
              <View style={styles.optionBody}>
                {text !== null ? (
                  <Text style={[styles.optionText, { color: colors.text }]}>{text}</Text>
                ) : imageUri ? (
                  <QuestionPicture
                    testID={`sit-option-${n}-image`}
                    uri={imageUri}
                    compact
                    accessibilityLabel={t('sit.optionPictureA11y', { n })}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  back: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 28, lineHeight: 30 },
  title: { flex: 1, fontSize: 20, fontWeight: '700' },
  timer: {
    minWidth: 76,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  list: { gap: 10 },
  muted: { fontSize: 13 },
  notice: { fontSize: 14, lineHeight: 21, padding: 12, borderWidth: 1, borderRadius: radius.sm },
  card: { borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 12 },
  stem: { fontSize: 16, lineHeight: 26 },
  options: { gap: 8 },
  option: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.sm,
    padding: 10,
  },
  glyph: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphText: { fontSize: 14, fontWeight: '700' },
  optionBody: { flex: 1, minWidth: 0 },
  optionText: { fontSize: 15, lineHeight: 22 },
  map: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mapCell: {
    width: 44,
    height: 44,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapText: { fontSize: 13, fontWeight: '700' },
  footer: { borderTopWidth: 1, paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, gap: 8 },
  nav: { flexDirection: 'row', justifyContent: 'space-between' },
  navButton: { minWidth: 96 },
  scoreCard: { borderRadius: radius.lg, padding: 18, gap: 4 },
  scoreLabel: { fontSize: 14 },
  score: { fontSize: 32, fontWeight: '700' },
  section: { fontSize: 15, fontWeight: '700', marginTop: 6 },
  key: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  keyCell: { width: '20%', fontSize: 14, paddingVertical: 4, fontVariant: ['tabular-nums'] },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowName: { flex: 1, fontSize: 14, fontWeight: '600' },
  rowScore: { fontSize: 14, fontWeight: '700' },
  chevron: { fontSize: 24, lineHeight: 26 },
  pressed: { opacity: 0.7 },
});
