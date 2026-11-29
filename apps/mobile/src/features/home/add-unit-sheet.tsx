import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { TARGET_DEFAULT, TARGET_MAX, TARGET_MIN, stepTarget, unitName } from '@fizzix/shared';
import { PrimaryButton } from '@/components/primary-button';
import { ErrorMessage } from '@/components/error-message';
import { radius, space, useTheme } from '@/theme';
import type { AddTargetError, Unit } from './targets';

/**
 * ST-08 · bottom sheet: pick one unit not added yet, set MCQs per day with − / + (steps of
 * 5, 5–200, default 10), then "Add target". The button stays disabled until a unit is picked.
 * Unit names are learning content, shown in the student's exam medium.
 */
export function AddUnitSheet(props: {
  visible: boolean;
  units: Unit[];
  medium: string;
  busy: boolean;
  error: AddTargetError | null;
  onAdd(unitId: string, target: number): void;
  onClose(): void;
}) {
  const { visible, units, medium, busy, error, onAdd, onClose } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);
  const [count, setCount] = useState(TARGET_DEFAULT);

  // Every opening starts fresh: nothing picked, the default count.
  useEffect(() => {
    if (visible) {
      setPicked(null);
      setCount(TARGET_DEFAULT);
    }
  }, [visible]);

  const stepper = (direction: 1 | -1, disabled: boolean, label: string, testID: string) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => setCount((c) => stepTarget(c, direction))}
      style={[
        styles.step,
        { borderColor: colors.inputBorder, backgroundColor: colors.surface },
        disabled && styles.dim,
      ]}
    >
      <Text style={[styles.stepText, { color: colors.text }]}>{direction === 1 ? '+' : '−'}</Text>
    </Pressable>
  );

  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={styles.scrim}
          onPress={onClose}
          accessibilityLabel={t('home.sheet.close')}
        />
        <View
          testID="add-sheet"
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + space.xl },
          ]}
        >
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
              {t('home.sheet.title')}
            </Text>
            <Pressable
              testID="add-close"
              accessibilityRole="button"
              accessibilityLabel={t('home.sheet.close')}
              onPress={onClose}
              hitSlop={8}
              style={[styles.close, { borderColor: colors.surfaceBorder }]}
            >
              <Text style={[styles.closeText, { color: colors.text }]}>×</Text>
            </Pressable>
          </View>

          <Text style={[styles.label, { color: colors.fieldLabel }]}>
            {t('home.sheet.pickLabel')}
          </Text>
          {units.length === 0 ? (
            <Text testID="add-all-added" style={{ color: colors.textMuted }}>
              {t('home.sheet.allAdded')}
            </Text>
          ) : (
            <ScrollView style={styles.unitList} contentContainerStyle={styles.units}>
              <View accessibilityRole="radiogroup" style={styles.units}>
                {units.map((unit) => {
                  const selected = unit.id === picked;
                  return (
                    <Pressable
                      key={unit.id}
                      testID={`add-unit-${unit.position}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setPicked(unit.id)}
                      style={[
                        styles.unit,
                        selected
                          ? {
                              borderColor: colors.primary,
                              borderWidth: 2,
                              backgroundColor: colors.optionSelected,
                            }
                          : { borderColor: colors.inputBorder, borderWidth: 1 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.unitText,
                          { color: selected ? colors.primary : colors.text },
                          selected && styles.bold,
                        ]}
                      >
                        {unitName(unit.names, medium, unit.position)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          )}

          <Text style={[styles.label, { color: colors.fieldLabel }]}>
            {t('home.sheet.countLabel')}
          </Text>
          <View style={styles.stepper}>
            {stepper(-1, count <= TARGET_MIN, t('home.sheet.decrease'), 'add-dec')}
            <View
              testID="add-count"
              accessible
              accessibilityLabel={t('home.sheet.countA11y', { count })}
              style={[styles.count, { backgroundColor: colors.inputBg }]}
            >
              <Text style={[styles.countText, { color: colors.text }]}>{count}</Text>
            </View>
            {stepper(1, count >= TARGET_MAX, t('home.sheet.increase'), 'add-inc')}
          </View>

          {error ? (
            <ErrorMessage testID="add-error" message={t(`home.sheet.errors.${error}`)} />
          ) : null}

          <PrimaryButton
            testID="add-submit"
            label={t('home.sheet.submit')}
            disabled={picked === null}
            loading={busy}
            onPress={() => picked && onAdd(picked, count)}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  scrim: { flex: 1 },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: space.xl,
    paddingHorizontal: space.xl,
    gap: space.md,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  close: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 22, lineHeight: 24 },
  label: { fontSize: 13, fontWeight: '600' },
  unitList: { maxHeight: 220 },
  units: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unit: {
    minHeight: 40,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.xs,
    justifyContent: 'center',
  },
  unitText: { fontSize: 14 },
  bold: { fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  step: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 22, fontWeight: '700' },
  dim: { opacity: 0.4 },
  count: {
    flex: 1,
    height: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontSize: 20, fontWeight: '700' },
});
