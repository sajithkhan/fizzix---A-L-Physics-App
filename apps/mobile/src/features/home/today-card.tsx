import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { TARGET_MAX, TARGET_MIN, todayTotals, type MyTarget } from '@fizzix/shared';
import { radius, space, useTheme } from '@/theme';

/**
 * The Home dashboard. ST-09: MCQs done today out of the total daily target across all my
 * units, with a progress bar. ST-10: with a unit selected, that unit's done / target and
 * how many are left. ST-11: with a unit selected, − / + change its daily target and Remove
 * takes it off the list (after a confirm). Numbers come from the server (my_targets), so
 * they include answers from any unit as soon as Home is shown again. Tapping the card opens
 * practice for the selected unit, or Units when all are shown (staging feedback, 2026-12-06).
 */
export function TodayCard({
  targets,
  unit,
  editor,
  onOpen,
}: {
  targets: readonly MyTarget[];
  /** The selected unit and its name in the student's medium; none = the total (ST-09). */
  unit?: { target: MyTarget; name: string } | null;
  /** ST-11 controls for the selected unit. */
  editor?: { busy: boolean; onStep(direction: 1 | -1): void; onRemove(): void } | null;
  /** Tapping the card: practise the selected unit, or (all units) go to Units. */
  onOpen?(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { done, total, percent } = todayTotals(unit ? [unit.target] : targets);
  const left = Math.max(0, total - done);
  const label = unit ? t('home.today.unitLabel', { name: unit.name }) : t('home.today.label');
  const sub = unit
    ? left === 0
      ? t('home.today.unitDone')
      : t('home.today.left', { count: left })
    : total > 0 && done >= total
      ? t('home.today.allDone')
      : t('home.today.units', { count: targets.length });
  return (
    <View testID="home-today" style={[styles.card, { backgroundColor: colors.primary }]}>
      <Pressable
        testID="home-today-open"
        accessibilityRole="button"
        accessibilityHint={unit ? t('home.today.openUnitHint') : t('home.today.openAllHint')}
        disabled={!onOpen}
        onPress={onOpen}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <Text testID="home-today-label" style={[styles.label, { color: colors.onPrimary }]}>
          {label}
        </Text>
        <View style={styles.numbers}>
          <Text testID="home-today-done" style={[styles.done, { color: colors.onPrimary }]}>
            {done}
          </Text>
          <Text testID="home-today-total" style={[styles.total, { color: colors.onPrimary }]}>
            {t('home.today.ofTotal', { total })}
          </Text>
        </View>
        <View
          testID="home-today-progress"
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('home.today.progressA11y', { done, total })}
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={styles.track}
        >
          <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.accent }]} />
        </View>
        <Text testID="home-today-sub" style={[styles.sub, { color: colors.onPrimary }]}>
          {sub}
        </Text>
        {onOpen ? (
          <Text testID="home-today-cta" style={[styles.cta, { color: colors.onPrimary }]}>
            {unit ? t('home.today.practise') : t('home.today.chooseUnit')}
          </Text>
        ) : null}
      </Pressable>
      {unit && editor ? (
        <View style={styles.editRow}>
          <Text style={[styles.editLabel, { color: colors.onPrimary }]}>
            {t('home.edit.dailyTarget')}
          </Text>
          <StepButton
            testID="edit-dec"
            label={t('home.edit.decrease')}
            text="−"
            disabled={editor.busy || unit.target.target <= TARGET_MIN}
            onPress={() => editor.onStep(-1)}
            color={colors.onPrimary}
          />
          <Text
            testID="edit-target"
            style={[styles.editValue, { color: colors.onPrimary }]}
            accessibilityLabel={`${t('home.edit.dailyTarget')}: ${unit.target.target}`}
          >
            {unit.target.target}
          </Text>
          <StepButton
            testID="edit-inc"
            label={t('home.edit.increase')}
            text="+"
            disabled={editor.busy || unit.target.target >= TARGET_MAX}
            onPress={() => editor.onStep(1)}
            color={colors.onPrimary}
          />
          <StepButton
            testID="edit-remove"
            label={t('home.edit.remove', { name: unit.name })}
            text={t('home.edit.confirmOk')}
            wide
            disabled={editor.busy}
            onPress={editor.onRemove}
            color={colors.onPrimary}
          />
        </View>
      ) : null}
    </View>
  );
}

function StepButton(props: {
  testID: string;
  label: string;
  text: string;
  disabled: boolean;
  onPress(): void;
  color: string;
  wide?: boolean;
}) {
  const { testID, label, text, disabled, onPress, color, wide } = props;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={[styles.step, wide && styles.stepWide, disabled && styles.stepOff]}
    >
      <Text style={[wide ? styles.stepWideText : styles.stepText, { color }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, paddingVertical: 18, paddingHorizontal: 20, gap: space.md },
  open: { gap: space.md },
  pressed: { opacity: 0.8 },
  cta: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 14, opacity: 0.85 },
  numbers: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  done: { fontSize: 34, fontWeight: '700' },
  total: { fontSize: 20, fontWeight: '600', opacity: 0.85 },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: radius.pill },
  sub: { fontSize: 13, opacity: 0.85 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  editLabel: { flex: 1, fontSize: 13, opacity: 0.85 },
  editValue: { minWidth: 36, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  step: {
    width: 44,
    height: 44,
    borderRadius: radius.xs,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepWide: { width: 'auto', paddingHorizontal: 12 },
  stepOff: { opacity: 0.4 },
  stepText: { fontSize: 20, fontWeight: '700' },
  stepWideText: { fontSize: 13, fontWeight: '700' },
});
