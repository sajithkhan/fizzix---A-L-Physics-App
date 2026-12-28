import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  PAPER_COUNT_MIN,
  PAPER_LEVELS,
  paperTotal,
  setPaperLevel,
  stepPaperCount,
  togglePaperUnit,
  unitName,
  type MyUnit,
  type PaperLevel,
  type PaperPick,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { useLocaleState } from '@/features/language/locale-context';
import { loadMyUnits } from '@/features/units/units';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme, type Palette } from '@/theme';

type Load = { status: 'loading' } | { status: 'error'; error: LoadError } | { status: 'ready' };

/**
 * Screen 8 · My model paper, the builder (ST-29). Every unit has a tick box; a ticked unit
 * gets a question count (steps of 5, at least 5) and a difficulty (1, 2, 3 or mixed), and the
 * total above adds up the ticked units. The 50-question limit and time estimate (ST-30) and
 * generating the paper (ST-31) build on this state.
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

  const toggle = (unit: MyUnit) => {
    if (unit.questions === 0) return;
    const ticked = !picks.some((p) => p.unitId === unit.unitId);
    setPicks((all) => togglePaperUnit(all, unit.unitId));
    analytics.track('paper_unit_toggled', { unit_position: unit.position, ticked });
  };

  const step = (unit: MyUnit, direction: 1 | -1) => {
    const before = picks.find((p) => p.unitId === unit.unitId);
    const next = stepPaperCount(picks, unit.unitId, direction);
    const after = next.find((p) => p.unitId === unit.unitId);
    if (!before || !after || after.count === before.count) return;
    setPicks(next);
    analytics.track('paper_count_changed', { unit_position: unit.position, count: after.count });
  };

  const pickLevel = (unit: MyUnit, level: PaperLevel) => {
    setPicks((all) => setPaperLevel(all, unit.unitId, level));
    analytics.track('paper_level_changed', { unit_position: unit.position, level });
  };

  const total = paperTotal(picks);

  return (
    <Screen testID="paper-screen">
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

      <View
        accessible
        accessibilityLiveRegion="polite"
        style={[styles.totalCard, { backgroundColor: colors.primary }]}
      >
        <Text style={[styles.totalLabel, { color: colors.onPrimary }]}>
          {t('paper.totalLabel')}
        </Text>
        <Text testID="paper-total" style={[styles.total, { color: colors.onPrimary }]}>
          {t('paper.total', { count: total })}
        </Text>
      </View>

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
              onToggle={() => toggle(unit)}
              onStep={(direction) => step(unit, direction)}
              onLevel={(level) => pickLevel(unit, level)}
              colors={colors}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function UnitCard(props: {
  unit: MyUnit;
  name: string;
  pick: PaperPick | undefined;
  onToggle(): void;
  onStep(direction: 1 | -1): void;
  onLevel(level: PaperLevel): void;
  colors: Palette;
}) {
  const { t } = useTranslation();
  const { unit, name, pick, onToggle, onStep, onLevel, colors } = props;
  const id = `paper-unit-${unit.position}`;
  const empty = unit.questions === 0;
  const on = pick !== undefined;

  const stepper = (direction: 1 | -1) => {
    const disabled = direction === -1 && (pick?.count ?? 0) <= PAPER_COUNT_MIN;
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
        accessibilityState={{ checked: on, disabled: empty }}
        disabled={empty}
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
                  borderColor: empty ? colors.disabledBorder : colors.radioOff,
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
            {t('paper.total', { count: pick.count })}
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
  totalLabel: { fontSize: 14 },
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
