import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  PAPER_COUNT_MIN,
  PAPER_LEVELS,
  PAPER_MAX,
  canAddToPaper,
  paperMinutes,
  paperTotal,
  setPaperLevel,
  stepPaperCount,
  togglePaperUnit,
  unitName,
  type ModelPaperPreview,
  type MyUnit,
  type PaperLevel,
  type PaperPick,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { PrimaryButton } from '@/components/primary-button';
import { TextButton } from '@/components/text-button';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { useLocaleState } from '@/features/language/locale-context';
import { loadMyUnits } from '@/features/units/units';
import { createModelPaper, type GenerateError } from './paper';
import { PaperPreview } from './paper-preview';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme, type Palette } from '@/theme';

type Load = { status: 'loading' } | { status: 'error'; error: LoadError } | { status: 'ready' };

/**
 * Screen 8 · My model paper, the builder (ST-29). Every unit has a tick box; a ticked unit
 * gets a question count (steps of 5, at least 5) and a difficulty (1, 2, 3 or mixed), and the
 * total above adds up the ticked units. ST-30 keeps the paper at 50 MCQs or fewer, like the
 * real exam, shows the time it takes (50 MCQs = 2 hours, scaled) and turns "Make the paper" off
 * at 0. ST-31 sends the choice to the server, which draws the paper, and shows the preview;
 * "Change choices" comes back here with the choices kept.
 */
export function PaperScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [picks, setPicks] = useState<readonly PaperPick[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<GenerateError | null>(null);
  const [paper, setPaper] = useState<ModelPaperPreview | null>(null);

  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++latest.current;
    setLoad({ status: 'loading' });
    const result = await loadMyUnits(null);
    if (id !== latest.current) return;
    if (result.ok) {
      setUnits(result.units);
      // A unit that has lost its questions since cannot stay on the paper.
      setPicks((all) =>
        all.filter((p) => result.units.some((u) => u.unitId === p.unitId && u.questions > 0)),
      );
      setLoad({ status: 'ready' });
    } else {
      setLoad({ status: 'error', error: result.error });
    }
  }, []);

  useEffect(() => {
    analytics.track('paper_builder_opened');
    void refresh();
  }, [refresh]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const change = (next: readonly PaperPick[]) => {
    if (next === picks) return false;
    setPicks(next);
    setFailure(null);
    if (paperTotal(picks) < PAPER_MAX && paperTotal(next) >= PAPER_MAX) {
      analytics.track('paper_limit_reached');
    }
    return true;
  };

  const toggle = (unit: MyUnit) => {
    if (unit.questions === 0) return;
    const ticked = !picks.some((p) => p.unitId === unit.unitId);
    if (change(togglePaperUnit(picks, unit.unitId))) {
      analytics.track('paper_unit_toggled', { unit_position: unit.position, ticked });
    }
  };

  const step = (unit: MyUnit, direction: 1 | -1) => {
    const before = picks.find((p) => p.unitId === unit.unitId);
    const next = stepPaperCount(picks, unit.unitId, direction);
    const after = next.find((p) => p.unitId === unit.unitId);
    if (!before || !after || after.count === before.count) return;
    change(next);
    analytics.track('paper_count_changed', { unit_position: unit.position, count: after.count });
  };

  // ST-31: the server draws the paper; the preview replaces the builder until "Change choices".
  const generate = async () => {
    if (picks.length === 0 || busy) return;
    setBusy(true);
    setFailure(null);
    const result = await createModelPaper(picks);
    setBusy(false);
    if (!result.ok) {
      setFailure(result.error);
      analytics.track('paper_generate_failed', { reason: result.error });
      return;
    }
    setPaper(result.paper);
    analytics.track('paper_generated', {
      total: result.paper.total,
      units: result.paper.units.length,
      short: result.paper.units.some((u) => u.served < u.requested),
    });
  };

  const rebuild = () => {
    setPaper(null);
    analytics.track('paper_rebuild');
  };

  const pickLevel = (unit: MyUnit, level: PaperLevel) => {
    setPicks((all) => setPaperLevel(all, unit.unitId, level));
    analytics.track('paper_level_changed', { unit_position: unit.position, level });
  };

  const total = paperTotal(picks);
  const room = canAddToPaper(picks);
  const time = formatMinutes(paperMinutes(total), t);

  return (
    <Screen
      testID="paper-screen"
      footer={
        paper ? undefined : (
          <View
            style={[
              styles.footer,
              { backgroundColor: colors.surface, borderTopColor: colors.surfaceBorder },
            ]}
          >
            {failure ? (
              <View style={styles.failure}>
                <Text
                  testID="paper-notice"
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={[styles.footerNotice, { color: colors.text }]}
                >
                  {failure === 'free_limit_reached'
                    ? t('premium.reason.model_paper')
                    : t(`paper.generateErrors.${failure}`)}
                </Text>
                {failure === 'free_limit_reached' ? (
                  <TextButton
                    testID="paper-premium"
                    label={t('paper.seePremium')}
                    onPress={() =>
                      router.push({ pathname: '/premium', params: { reason: 'model_paper' } })
                    }
                  />
                ) : null}
              </View>
            ) : null}
            <PrimaryButton
              testID="paper-generate"
              label={t('paper.generate')}
              disabled={total === 0}
              loading={busy}
              onPress={() => void generate()}
            />
          </View>
        )
      }
    >
      <View style={styles.header}>
        <Pressable
          testID="paper-back"
          accessibilityRole="button"
          accessibilityLabel={t('paper.back')}
          onPress={back}
          style={[
            styles.back,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text style={[styles.backText, { color: colors.text }]}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('paper.title')}
        </Text>
      </View>

      {paper ? (
        <PaperPreview
          paper={paper}
          units={units}
          medium={medium}
          formatTime={(minutes) => formatMinutes(minutes, t)}
          onRebuild={rebuild}
          onStart={() => router.push({ pathname: '/paper-sit', params: { set: paper.set_id } })}
        />
      ) : (
        <>
          <View
            testID="paper-summary"
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={
              total > 0
                ? t('paper.summaryA11y', { count: total, max: PAPER_MAX, time })
                : t('paper.summaryEmptyA11y', { max: PAPER_MAX })
            }
            style={[styles.totalCard, { backgroundColor: colors.primary }]}
          >
            <View style={styles.totalTop}>
              <Text style={[styles.totalLabel, { color: colors.onPrimary }]}>
                {t('paper.totalLabel')}
              </Text>
              <Text testID="paper-time" style={[styles.totalLabel, { color: colors.onPrimary }]}>
                {total > 0 ? t('paper.time', { time }) : t('paper.timeNone')}
              </Text>
            </View>
            <Text testID="paper-total" style={[styles.total, { color: colors.onPrimary }]}>
              {t('paper.total', { count: total, max: PAPER_MAX })}
            </Text>
            <View style={[styles.track, { backgroundColor: colors.onPrimary + '40' }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.min(100, (total / PAPER_MAX) * 100)}%`,
                    backgroundColor: colors.onPrimary,
                  },
                ]}
              />
            </View>
          </View>

          {!room ? (
            <Text
              testID="paper-full"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.notice,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.warning,
                },
              ]}
            >
              {t('paper.full', { max: PAPER_MAX })}
            </Text>
          ) : null}

          <Text style={[styles.section, { color: colors.text }]}>{t('paper.pickUnits')}</Text>

          {load.status === 'loading' ? (
            <View
              testID="paper-loading"
              accessible
              accessibilityLabel={t('common.loading')}
              style={styles.list}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <SkeletonBlock key={i} height={60} />
              ))}
            </View>
          ) : load.status === 'error' ? (
            <ErrorMessage
              testID="paper-error"
              message={t(`paper.errors.${load.error}`)}
              actionLabel={t('states.retry')}
              onAction={() => void refresh()}
            />
          ) : units.length === 0 ? (
            <Text testID="paper-empty" style={[styles.empty, { color: colors.textMuted }]}>
              {t('paper.none')}
            </Text>
          ) : (
            <View testID="paper-list" style={styles.list}>
              {units.map((unit) => (
                <UnitCard
                  key={unit.unitId}
                  unit={unit}
                  name={unitName(unit.names, medium, unit.position)}
                  pick={picks.find((p) => p.unitId === unit.unitId)}
                  room={room}
                  onToggle={() => toggle(unit)}
                  onStep={(direction) => step(unit, direction)}
                  onLevel={(level) => pickLevel(unit, level)}
                  colors={colors}
                />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function UnitCard(props: {
  unit: MyUnit;
  name: string;
  pick: PaperPick | undefined;
  /** Room for 5 more questions (ST-30): else + and new ticks are off. */
  room: boolean;
  onToggle(): void;
  onStep(direction: 1 | -1): void;
  onLevel(level: PaperLevel): void;
  colors: Palette;
}) {
  const { t } = useTranslation();
  const { unit, name, pick, room, onToggle, onStep, onLevel, colors } = props;
  const id = `paper-unit-${unit.position}`;
  const empty = unit.questions === 0;
  const on = pick !== undefined;
  const blocked = empty || (!on && !room);

  const stepper = (direction: 1 | -1) => {
    const disabled = direction === -1 ? (pick?.count ?? 0) <= PAPER_COUNT_MIN : !room;
    return (
      <Pressable
        testID={`${id}-${direction === 1 ? 'inc' : 'dec'}`}
        accessibilityRole="button"
        accessibilityLabel={t(direction === 1 ? 'paper.increase' : 'paper.decrease', { name })}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onStep(direction)}
        style={[
          styles.step,
          { borderColor: colors.inputBorder, backgroundColor: colors.surface },
          disabled && styles.dim,
        ]}
      >
        <Text style={[styles.stepText, { color: colors.text }]}>{direction === 1 ? '+' : '−'}</Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface },
        on
          ? { borderColor: colors.primary, borderWidth: 2 }
          : { borderColor: colors.surfaceBorder, borderWidth: 1 },
      ]}
    >
      <Pressable
        testID={id}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled: blocked }}
        disabled={blocked}
        onPress={onToggle}
        style={styles.tickRow}
      >
        <View
          style={[
            styles.box,
            on
              ? { backgroundColor: colors.primary, borderColor: colors.primary }
              : {
                  backgroundColor: colors.surface,
                  borderColor: blocked ? colors.disabledBorder : colors.radioOff,
                },
          ]}
        >
          {on ? <Text style={[styles.tick, { color: colors.onPrimary }]}>✓</Text> : null}
        </View>
        <View style={styles.tickBody}>
          <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
          {empty ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>{t('paper.noQuestions')}</Text>
          ) : null}
        </View>
        {on ? (
          <Text style={[styles.pickCount, { color: colors.label }]}>
            {t('paper.unitCount', { count: pick.count })}
          </Text>
        ) : null}
      </Pressable>

      {on ? (
        <View style={[styles.controls, { borderTopColor: colors.surfaceBorder }]}>
          <View style={styles.controlRow}>
            <Text style={[styles.controlLabel, { color: colors.textMuted }]}>
              {t('paper.count')}
            </Text>
            {stepper(-1)}
            <Text
              testID={`${id}-count`}
              accessible
              accessibilityLabel={t('paper.countA11y', { count: pick.count, name })}
              style={[styles.count, { color: colors.text, backgroundColor: colors.background }]}
            >
              {pick.count}
            </Text>
            {stepper(1)}
          </View>
          <View style={styles.controlRow}>
            <Text style={[styles.controlLabel, { color: colors.textMuted }]}>
              {t('paper.difficulty')}
            </Text>
            <View
              style={styles.levels}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('paper.levelGroup', { name })}
            >
              {PAPER_LEVELS.map((level) => {
                const selected = pick.level === level;
                return (
                  <Pressable
                    key={String(level)}
                    testID={`${id}-level-${level}`}
                    accessibilityRole="radio"
                    accessibilityLabel={
                      level === 'mixed' ? t('paper.mixedA11y') : t('paper.levelA11y', { level })
                    }
                    accessibilityState={{ selected, checked: selected }}
                    onPress={() => onLevel(level)}
                    style={[
                      styles.level,
                      selected
                        ? { borderColor: colors.primary, borderWidth: 2 }
                        : { borderColor: colors.inputBorder, borderWidth: 1 },
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <Text
                      style={[
                        styles.levelText,
                        { color: selected ? colors.label : colors.text },
                        selected && styles.levelTextOn,
                      ]}
                    >
                      {level === 'mixed' ? t('paper.mixed') : t('paper.level', { level })}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}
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
  title: { flexShrink: 1, fontSize: 20, fontWeight: '700' },
  totalCard: { borderRadius: radius.lg, padding: 18, gap: 4 },
  totalTop: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  totalLabel: { fontSize: 14 },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden', marginTop: 6 },
  fill: { height: 8, borderRadius: radius.pill },
  notice: {
    fontSize: 14,
    lineHeight: 21,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  footer: { borderTopWidth: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, gap: 8 },
  footerNotice: { fontSize: 14, textAlign: 'center' },
  failure: { alignItems: 'center', gap: 4 },
  total: { fontSize: 28, fontWeight: '700' },
  section: { fontSize: 15, fontWeight: '700', marginBottom: -12 },
  list: { gap: 10 },
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: space.xl },
  card: { borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 8 },
  tickRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: { fontSize: 14, fontWeight: '700', lineHeight: 16 },
  tickBody: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 12 },
  pickCount: { fontSize: 13, fontWeight: '700' },
  controls: { borderTopWidth: 1, marginTop: 10, paddingTop: 10, paddingBottom: 4, gap: 10 },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  controlLabel: { width: 76, fontSize: 13 },
  step: {
    width: 44,
    height: 44,
    borderRadius: radius.xs,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 20, fontWeight: '700' },
  count: {
    flex: 1,
    height: 44,
    lineHeight: 44,
    borderRadius: radius.xs,
    overflow: 'hidden',
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  levels: { flex: 1, flexDirection: 'row', gap: 6 },
  level: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: { fontSize: 13 },
  levelTextOn: { fontWeight: '700' },
  dim: { opacity: 0.5 },
});

/** "12 min", "1 h", "1 h 12 min". */
export function formatMinutes(minutes: number, t: TFunction): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('paper.minutes', { m });
  return m === 0 ? t('paper.hours', { h }) : t('paper.hoursMinutes', { h, m });
}
