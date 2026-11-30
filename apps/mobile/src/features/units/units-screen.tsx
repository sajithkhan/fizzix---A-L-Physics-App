import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  DIFFICULTIES,
  completionPercent,
  matchesUnitSearch,
  unitName,
  type Difficulty,
  type MyUnit,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { BottomNav } from '@/components/bottom-nav';
import { TextField } from '@/components/text-field';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { useLocaleState } from '@/features/language/locale-context';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme, type Palette } from '@/theme';
import { loadMyUnits } from './units';

type Load = { status: 'loading' } | { status: 'error'; error: LoadError } | { status: 'ready' };

/**
 * Screen 3 · Units (ST-14). Every syllabus unit with my completion %, a search box that
 * matches unit and topic names, and a difficulty filter (All, 1, 2, 3) that narrows both the
 * counts and the practice set. Tapping a unit starts a practice set from it.
 */
export function UnitsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';

  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Only the latest request may update the list (a quick filter change must not be
  // overwritten by a slower, older answer).
  const latest = useRef(0);
  const refresh = useCallback(async (level: Difficulty | null, quiet = false) => {
    const id = ++latest.current;
    if (!quiet) setLoad({ status: 'loading' });
    const result = await loadMyUnits(level);
    if (id !== latest.current) return;
    if (result.ok) {
      setUnits(result.units);
      setLoad({ status: 'ready' });
    } else if (!quiet) {
      setLoad({ status: 'error', error: result.error });
    }
  }, []);

  useEffect(() => {
    void refresh(difficulty);
  }, [difficulty, refresh]);

  // Coming back from a practice set: progress has changed. Reload quietly.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refresh(difficulty, true);
    }, [difficulty, refresh]),
  );

  // Android Back from a tab goes to Home first, like any tabbed app.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace('/home');
        return true;
      });
      return () => sub.remove();
    }, [router]),
  );

  const shown = useMemo(
    () => units.filter((u) => matchesUnitSearch(u, query, medium)),
    [units, query, medium],
  );

  const pickDifficulty = (level: Difficulty | null) => {
    if (level === difficulty) return;
    setNotice(null);
    setDifficulty(level);
    analytics.track('units_filtered', { difficulty: level ?? 'all' });
  };

  const openUnit = (unit: MyUnit) => {
    const name = unitName(unit.names, medium, unit.position);
    analytics.track('unit_opened', {
      unit_position: unit.position,
      difficulty: difficulty ?? 'all',
      has_questions: unit.questions > 0,
    });
    if (unit.questions === 0) {
      setNotice(
        difficulty
          ? t('units.noQuestionsLevel', { name, level: difficulty })
          : t('units.noQuestions', { name }),
      );
      return;
    }
    setNotice(null);
    router.push({
      pathname: '/practice',
      params: {
        unit: unit.unitId,
        position: String(unit.position),
        name,
        ...(difficulty ? { difficulty: String(difficulty) } : {}),
      },
    });
  };

  const levels: { value: Difficulty | null; label: string; a11y: string }[] = [
    { value: null, label: t('units.levelAll'), a11y: t('units.levelAllA11y') },
    ...DIFFICULTIES.map((d) => ({
      value: d,
      label: t('units.level', { level: d }),
      a11y: t('units.levelA11y', { level: d }),
    })),
  ];

  return (
    <Screen testID="units-screen" footer={<BottomNav current="units" />}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('units.title')}
      </Text>

      <View style={styles.controls}>
        <TextField
          testID="units-search"
          label={t('units.searchLabel')}
          placeholder={t('units.searchPlaceholder')}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setNotice(null);
          }}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        <View
          style={styles.levels}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('units.levelGroup')}
        >
          {levels.map(({ value, label, a11y }) => {
            const selected = value === difficulty;
            return (
              <Pressable
                key={String(value)}
                testID={`units-level-${value ?? 'all'}`}
                accessibilityRole="radio"
                accessibilityLabel={a11y}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => pickDifficulty(value)}
                style={[
                  styles.level,
                  selected
                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                    : { backgroundColor: colors.surface, borderColor: colors.inputBorder },
                ]}
              >
                <Text
                  style={[
                    styles.levelText,
                    { color: selected ? colors.onPrimary : colors.text },
                    selected && styles.levelTextOn,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {notice ? (
        <Text
          testID="units-notice"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.notice,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.warning },
          ]}
        >
          {notice}
        </Text>
      ) : null}

      {load.status === 'loading' ? (
        <View
          testID="units-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.list}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} height={72} />
          ))}
        </View>
      ) : load.status === 'error' ? (
        <ErrorMessage
          testID="units-error"
          message={t(`units.errors.${load.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void refresh(difficulty)}
        />
      ) : shown.length === 0 ? (
        <View testID="units-no-match" style={styles.noMatch}>
          <Text style={[styles.noMatchText, { color: colors.textMuted }]}>
            {units.length === 0 ? t('units.none') : t('units.noMatch')}
          </Text>
          {query ? (
            <TextButton
              testID="units-clear"
              label={t('units.clearSearch')}
              onPress={() => setQuery('')}
            />
          ) : null}
        </View>
      ) : (
        <View testID="units-list" style={styles.list}>
          {shown.map((unit) => (
            <UnitRow
              key={unit.unitId}
              unit={unit}
              name={unitName(unit.names, medium, unit.position)}
              onPress={() => openUnit(unit)}
              colors={colors}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function UnitRow(props: { unit: MyUnit; name: string; onPress(): void; colors: Palette }) {
  const { t } = useTranslation();
  const { unit, name, onPress, colors } = props;
  const pct = completionPercent(unit);
  const meta =
    unit.questions === 0
      ? t('units.rowEmpty')
      : t('units.rowMeta', { pct, done: unit.done, count: unit.questions });
  return (
    <Pressable
      testID={`unit-row-${unit.position}`}
      accessibilityRole="button"
      accessibilityLabel={t('units.rowA11y', { name, meta })}
      accessibilityHint={unit.questions > 0 ? t('units.rowHint') : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.badge, { backgroundColor: colors.glyph }]}>
        <Text style={[styles.badgeText, { color: colors.glyphText }]}>{unit.position}</Text>
      </View>
      <View style={styles.rowBody}>
        <Text
          testID={`unit-row-${unit.position}-name`}
          style={[styles.rowName, { color: colors.text }]}
        >
          {name}
        </Text>
        <View style={[styles.track, { backgroundColor: colors.surfaceBorder }]}>
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors.primary }]} />
        </View>
        <Text
          testID={`unit-row-${unit.position}-meta`}
          style={[styles.rowMeta, { color: colors.textMuted }]}
        >
          {meta}
        </Text>
      </View>
      <Text importantForAccessibility="no" style={[styles.chevron, { color: colors.textMuted }]}>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '700' },
  controls: { gap: space.md },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  level: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: { fontSize: 13 },
  levelTextOn: { fontWeight: '700' },
  notice: {
    fontSize: 14,
    lineHeight: 21,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  list: { gap: 10 },
  noMatch: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  noMatchText: { fontSize: 14, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 72,
  },
  pressed: { opacity: 0.7 },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 15, fontWeight: '700' },
  rowBody: { flex: 1, gap: 6, minWidth: 0 },
  rowName: { fontSize: 15, fontWeight: '600' },
  track: { height: 5, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 5, borderRadius: radius.pill },
  rowMeta: { fontSize: 12 },
  chevron: { fontSize: 24, lineHeight: 26 },
});
