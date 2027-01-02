import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { stepTarget, unitName, type MyTarget } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/empty-state';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { InfoDialog } from '@/components/info-dialog';
import { BottomNav } from '@/components/bottom-nav';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { useLocaleState } from '@/features/language/locale-context';
import { useDayChange } from '@/hooks/use-day-change';
import { loadMyProfile } from '@/features/settings/profile';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme, type Palette } from '@/theme';
import { AddUnitSheet } from './add-unit-sheet';
import { TodayCard } from './today-card';
import { latestNewFriend, loadMyChallenges } from '@/features/challenge/my-challenges';
import { loadFizzle } from '@/features/fizzle/fizzle';
import { loadMyRank } from '@/features/rank/rank';
import { loadMistakes } from '@/features/mistakes/mistakes';
import { RankBadge } from '@/features/rank/rank-badge';
import type { MyRank } from '@fizzix/shared';
import { RenewalBanner } from '@/features/premium/renewal-banner';
import {
  addTarget,
  loadMyTargets,
  loadStreak,
  loadUnits,
  removeTarget,
  setTarget,
  type AddTargetError,
  type EditTargetError,
  type Unit,
} from './targets';

type Load = { status: 'loading' } | { status: 'error'; error: LoadError } | { status: 'ready' };

/**
 * Screen 2 · Home. ST-08: "My units" with an Add button; a bottom sheet adds a unit with a
 * daily target, which then shows as a selected chip. Chips scroll sideways (ST-10).
 * ST-09: the dashboard shows today's total across all units, refreshed whenever Home is
 * shown again (e.g. after answering MCQs). ST-10: tapping a unit chip shows that unit's
 * numbers; tapping it again, or "All", goes back to the total. ST-11: − / + and Remove on
 * the dashboard for the selected unit. ST-12: the streak chip (days in a row with 5+ MCQs).
 * ST-13: counts start again at midnight Sri Lanka time; Home reloads when the day changes.
 * ST-14: tapping the streak chip explains how the streak works; the tab bar leads to Units.
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [targets, setTargets] = useState<MyTarget[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [name, setName] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<AddTargetError | null>(null);
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState<EditTargetError | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [streak, setStreak] = useState<number | null>(null);
  const [streakInfo, setStreakInfo] = useState(false);
  // ST-38: friends who finished my challenges since I last looked (null until known).
  const [newResults, setNewResults] = useState<{ count: number; name: string | null } | null>(null);
  const refreshChallenges = useCallback(() => {
    void loadMyChallenges().then((res) => {
      if (res.ok)
        setNewResults({
          count: res.value.new_results,
          name: latestNewFriend(res.value.challenges),
        });
    });
  }, []);

  // ST-60: today's Fizzle on Home: my streak and whether I played today (null until known).
  const [fizzle, setFizzle] = useState<{ streak: number; done: boolean } | null>(null);
  const refreshFizzle = useCallback(() => {
    void loadFizzle().then((res) => {
      if (res.ok) setFizzle({ streak: res.value.streak, done: res.value.state === 'done' });
    });
  }, []);

  // ST-63: my rank this season (null until known; a failed load keeps the tile without it).
  const [rank, setRank] = useState<MyRank | null>(null);
  const refreshRank = useCallback(() => {
    void loadMyRank().then((res) => {
      if (res.ok) setRank(res.value);
    });
  }, []);

  // ST-68: questions due for review today (null until known; a failed load shows the hint).
  const [mistakesDue, setMistakesDue] = useState<number | null>(null);
  const refreshMistakes = useCallback(() => {
    void loadMistakes().then((res) => {
      if (res.ok) setMistakesDue(res.value.due);
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoad({ status: 'loading' });
    const [mine, all] = await Promise.all([loadMyTargets(), loadUnits()]);
    if (!mine.ok || !all.ok) {
      setLoad({ status: 'error', error: !mine.ok ? mine.error : !all.ok ? all.error : 'internal' });
      return;
    }
    setTargets(mine.targets);
    setUnits(all.units);
    setLoad({ status: 'ready' });
  }, []);

  useEffect(() => {
    void refresh();
    void loadMyProfile().then((p) => setName(p.name));
    void loadStreak().then(setStreak);
    refreshChallenges();
    refreshFizzle();
    refreshRank();
    refreshMistakes();
  }, [refresh, refreshChallenges, refreshFizzle, refreshRank, refreshMistakes]);

  // ST-13: at midnight Sri Lanka time every unit's count starts again at 0 (the server
  // counts from 00:00). If Home is open then, or opened again on a later day, reload.
  useDayChange(() => {
    void loadMyTargets().then((mine) => {
      if (mine.ok) setTargets(mine.targets);
    });
    void loadStreak().then((value) => {
      if (value !== null) setStreak(value);
    });
  });

  // ST-09: counts change as soon as the student answers in any unit. Coming back to Home
  // reloads today's numbers quietly (no skeleton); a failure keeps the last numbers shown.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void loadMyTargets().then((mine) => {
        if (mine.ok) setTargets(mine.targets);
      });
      // ST-12: answering may have completed today's 5 MCQs. A failed load keeps the last value.
      void loadStreak().then((value) => {
        if (value !== null) setStreak(value);
      });
      // ST-38: a friend may have finished my challenge meanwhile (or I just looked).
      refreshChallenges();
      refreshFizzle();
      // ST-63: answers, the Fizzle and challenge wins add points.
      refreshRank();
      // ST-68: a wrong answer or a finished review changes what is due.
      refreshMistakes();
    }, [refreshChallenges, refreshFizzle, refreshRank, refreshMistakes]),
  );

  const available = useMemo(() => {
    const added = new Set(targets.map((tg) => tg.unitId));
    return units.filter((u) => !added.has(u.id));
  }, [targets, units]);

  const openSheet = () => {
    setAddError(null);
    setSheetOpen(true);
  };

  const onAdd = async (unitId: string, target: number) => {
    if (adding) return;
    setAdding(true);
    setAddError(null);
    const result = await addTarget(unitId, target);
    if (!result.ok) {
      setAdding(false);
      setAddError(result.error);
      analytics.track('target_add_failed', { reason: result.error });
      return;
    }
    const position = units.find((u) => u.id === unitId)?.position ?? 0;
    analytics.track('target_added', { unit_position: position, target });
    const mine = await loadMyTargets();
    // The add succeeded even if the reload fails: show it now, the next open reloads.
    setTargets((current) =>
      mine.ok
        ? mine.targets
        : current.concat([
            {
              unitId,
              position,
              names: units.find((u) => u.id === unitId)?.names ?? {},
              target,
              done: 0,
            },
          ]),
    );
    setSelected(unitId);
    setAdding(false);
    setSheetOpen(false);
  };

  // ST-10: a selected unit shows its own numbers; a unit that is gone falls back to the total.
  const selectedTarget = targets.find((tg) => tg.unitId === selected) ?? null;
  const selectedUnit = selectedTarget
    ? {
        target: selectedTarget,
        name: unitName(selectedTarget.names, medium, selectedTarget.position),
      }
    : null;

  // ST-11: − / + save at once; the number changes straight away and goes back if the save
  // fails. Remove asks first; past progress in the unit is kept on the server.
  const onStep = async (direction: 1 | -1) => {
    if (!selectedTarget || editing) return;
    const before = selectedTarget.target;
    const next = stepTarget(before, direction);
    if (next === before) return;
    const unitId = selectedTarget.unitId;
    const put = (value: number) =>
      setTargets((all) => all.map((tg) => (tg.unitId === unitId ? { ...tg, target: value } : tg)));
    setEditError(null);
    setEditing(true);
    put(next);
    const result = await setTarget(unitId, next);
    setEditing(false);
    if (!result.ok) {
      put(before);
      setEditError(result.error);
      analytics.track('target_change_failed', { reason: result.error });
      return;
    }
    analytics.track('target_changed', { unit_position: selectedTarget.position, target: next });
  };

  const onRemove = async () => {
    setConfirmRemove(false);
    if (!selectedTarget || editing) return;
    const { unitId, position } = selectedTarget;
    setEditError(null);
    setEditing(true);
    const result = await removeTarget(unitId);
    setEditing(false);
    if (!result.ok && result.error !== 'target_not_found') {
      setEditError(result.error);
      analytics.track('target_remove_failed', { reason: result.error });
      return;
    }
    // Gone (or already gone elsewhere): off the list, back to the total.
    setTargets((all) => all.filter((tg) => tg.unitId !== unitId));
    setSelected(null);
    analytics.track('target_removed', { unit_position: position });
  };

  const totalDone = targets.reduce((sum, tg) => sum + tg.done, 0);
  const totalTarget = targets.reduce((sum, tg) => sum + tg.target, 0);

  return (
    <Screen testID="home-screen" footer={<BottomNav current="home" />}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.hello, { color: colors.text }]}>
          {name ? t('home.greeting', { name }) : t('home.greetingNoName')}
        </Text>
        {streak !== null ? (
          <Pressable
            testID="home-streak"
            accessibilityRole="button"
            accessibilityLabel={t('home.streak.a11y', { count: streak })}
            accessibilityHint={t('home.streak.hint')}
            onPress={() => {
              setStreakInfo(true);
              analytics.track('streak_info_opened', { streak });
            }}
            hitSlop={6}
            style={[styles.streak, { borderColor: colors.warning }]}
          >
            <Text style={[styles.streakText, { color: colors.warning }]}>
              {streak > 0 ? t('home.streak.days', { count: streak }) : t('home.streak.none')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* ST-52: a failed renewal payment (grace period or Premium paused). */}
      <RenewalBanner />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {t('home.myUnits')}
            {load.status === 'ready' ? (
              <Text
                style={[styles.count, { color: colors.textMuted }]}
              >{` (${targets.length})`}</Text>
            ) : null}
          </Text>
          <Pressable
            testID="home-add"
            accessibilityRole="button"
            accessibilityLabel={t('home.addA11y')}
            accessibilityState={{ disabled: load.status !== 'ready' }}
            disabled={load.status !== 'ready'}
            onPress={openSheet}
            style={[
              styles.addButton,
              { backgroundColor: colors.primary },
              load.status !== 'ready' && styles.dim,
            ]}
          >
            <Text
              style={[styles.addText, { color: colors.onPrimary }]}
            >{`+ ${t('home.add')}`}</Text>
          </Pressable>
        </View>

        {load.status === 'loading' ? (
          <View
            testID="home-loading"
            accessible
            accessibilityLabel={t('common.loading')}
            style={styles.chips}
          >
            {[0, 1, 2].map((i) => (
              <SkeletonBlock key={i} width={110} height={64} />
            ))}
          </View>
        ) : load.status === 'error' ? (
          <ErrorMessage
            testID="home-error"
            message={t(`home.errors.${load.error}`)}
            actionLabel={t('states.retry')}
            onAction={() => void refresh()}
          />
        ) : targets.length === 0 ? (
          <EmptyState
            testID="home-empty"
            title={t('home.emptyTitle')}
            body={t('home.emptyBody')}
            actionLabel={t('home.emptyAction')}
            onAction={openSheet}
          />
        ) : (
          <ScrollView
            testID="home-chips"
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Chip
              testID="chip-all"
              name={t('home.all')}
              done={totalDone}
              target={totalTarget}
              selected={selectedTarget === null}
              onPress={() => setSelected(null)}
              colors={colors}
            />
            {targets.map((tg) => (
              <Chip
                key={tg.unitId}
                testID={`chip-unit-${tg.position}`}
                name={unitName(tg.names, medium, tg.position)}
                done={tg.done}
                target={tg.target}
                selected={selected === tg.unitId}
                onPress={() => setSelected((s) => (s === tg.unitId ? null : tg.unitId))}
                colors={colors}
              />
            ))}
          </ScrollView>
        )}
      </View>

      {load.status === 'ready' && targets.length > 0 ? (
        <TodayCard
          targets={targets}
          unit={selectedUnit}
          onOpen={() => {
            if (!selectedUnit) {
              analytics.track('home_today_opened', { scope: 'all' });
              router.replace('/units');
              return;
            }
            analytics.track('home_today_opened', {
              scope: 'unit',
              unit_position: selectedUnit.target.position,
            });
            router.push({
              pathname: '/practice',
              params: {
                unit: selectedUnit.target.unitId,
                name: selectedUnit.name,
                position: String(selectedUnit.target.position),
              },
            });
          }}
          editor={{
            busy: editing,
            onStep: (direction) => void onStep(direction),
            onRemove: () => setConfirmRemove(true),
          }}
        />
      ) : null}

      {/* ST-38: a friend finished my challenge (in-app notice until I look). */}
      {newResults && newResults.count > 0 ? (
        <Pressable
          testID="home-challenge-new"
          accessibilityRole="button"
          onPress={() => {
            analytics.track('challenge_notice_opened', { count: newResults.count });
            router.push('/challenges');
          }}
          style={({ pressed }) => [
            styles.notice,
            { backgroundColor: colors.primary },
            pressed && styles.dim,
          ]}
        >
          <Text style={[styles.noticeText, { color: colors.onPrimary }]}>
            {'🏆 '}
            {newResults.count === 1 && newResults.name
              ? t('home.challengeNew_one', { name: newResults.name })
              : t('home.challengeNew_other', { count: newResults.count })}
          </Text>
        </Pressable>
      ) : null}

      {/* ST-60: Screen 15, one question a day for everyone, and my Fizzle streak. */}
      <Pressable
        testID="home-fizzle"
        accessibilityRole="button"
        accessibilityHint={fizzle?.done ? t('home.fizzleDone') : t('home.fizzleHint')}
        onPress={() => {
          analytics.track('home_fizzle_opened', { done: fizzle?.done ?? false });
          router.push('/fizzle');
        }}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <View style={styles.fizzleHead}>
          <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.fizzle')}</Text>
          {fizzle && fizzle.streak > 0 ? (
            <Text
              testID="home-fizzle-streak"
              style={[styles.fizzleStreak, { color: colors.label }]}
            >
              {t('home.fizzleStreak', { count: fizzle.streak })}
            </Text>
          ) : null}
        </View>
        <Text testID="home-fizzle-hint" style={[styles.tileHint, { color: colors.textMuted }]}>
          {fizzle?.done ? t('home.fizzleDone') : t('home.fizzleHint')}
        </Text>
      </Pressable>

      {/* ST-68: Review my mistakes (spaced repetition). */}
      <Pressable
        testID="home-mistakes"
        accessibilityRole="button"
        accessibilityHint={t('home.mistakesHint')}
        onPress={() => {
          analytics.track('home_mistakes_opened', { due: mistakesDue ?? 0 });
          router.push('/mistakes');
        }}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.mistakes')}</Text>
        <Text
          testID="home-mistakes-hint"
          style={[styles.tileHint, { color: mistakesDue ? colors.label : colors.textMuted }]}
        >
          {mistakesDue ? t('home.mistakesDue', { count: mistakesDue }) : t('home.mistakesHint')}
        </Text>
      </Pressable>

      {/* ST-63: Screen 16, my rank this season. */}
      <Pressable
        testID="home-rank"
        accessibilityRole="button"
        accessibilityHint={t('home.rankHint')}
        onPress={() => router.push('/rank')}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <View style={styles.fizzleHead}>
          <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.rank')}</Text>
          {rank ? <RankBadge rank={rank.tier} testID="home-rank-badge" /> : null}
        </View>
        {rank ? (
          <Text testID="home-rank-points" style={[styles.tileHint, { color: colors.textMuted }]}>
            {t('home.rankPoints', { points: rank.points.toLocaleString('en-US') })}
          </Text>
        ) : null}
      </Pressable>

      {/* ST-29: Screen 8, build a model paper from the units I pick. */}
      <Pressable
        testID="home-paper"
        accessibilityRole="button"
        accessibilityHint={t('home.paperHint')}
        onPress={() => router.push('/paper')}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.paper')}</Text>
        <Text style={[styles.tileHint, { color: colors.textMuted }]}>{t('home.paperHint')}</Text>
      </Pressable>

      {/* ST-38: the challenges I sent and who won. */}
      <Pressable
        testID="home-challenges"
        accessibilityRole="button"
        accessibilityHint={t('home.challengesHint')}
        onPress={() => router.push('/challenges')}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.challenges')}</Text>
        <Text style={[styles.tileHint, { color: colors.textMuted }]}>
          {t('home.challengesHint')}
        </Text>
      </Pressable>

      {/* ST-64: Screen 17, my squad. */}
      <Pressable
        testID="home-squad"
        accessibilityRole="button"
        accessibilityHint={t('home.squadHint')}
        onPress={() => router.push('/squad')}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.dim,
        ]}
      >
        <Text style={[styles.tileTitle, { color: colors.text }]}>{t('home.squad')}</Text>
        <Text style={[styles.tileHint, { color: colors.textMuted }]}>{t('home.squadHint')}</Text>
      </Pressable>

      {editError ? (
        <ErrorMessage testID="edit-error" message={t(`home.edit.errors.${editError}`)} />
      ) : null}

      <ConfirmDialog
        testID="remove-confirm"
        visible={confirmRemove}
        title={t('home.edit.confirmTitle', { name: selectedUnit?.name ?? '' })}
        body={t('home.edit.confirmBody')}
        confirmLabel={t('home.edit.confirmOk')}
        cancelLabel={t('home.edit.confirmCancel')}
        destructive
        onConfirm={() => void onRemove()}
        onCancel={() => setConfirmRemove(false)}
      />

      <InfoDialog
        testID="streak-info"
        visible={streakInfo}
        title={t('home.streak.infoTitle')}
        body={
          streak && streak > 0
            ? `${t('home.streak.infoCount', { count: streak })} ${t('home.streak.infoBody')}`
            : t('home.streak.infoBody')
        }
        okLabel={t('home.streak.infoOk')}
        onClose={() => setStreakInfo(false)}
      />

      <AddUnitSheet
        visible={sheetOpen}
        units={available}
        medium={medium}
        busy={adding}
        error={addError}
        onAdd={(unitId, target) => void onAdd(unitId, target)}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

function Chip(props: {
  testID: string;
  name: string;
  done: number;
  target: number;
  selected: boolean;
  onPress(): void;
  colors: Palette;
}) {
  const { t } = useTranslation();
  const { testID, name, done, target, selected, onPress, colors } = props;
  const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={t('home.chipA11y', { name, done, target })}
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary, borderWidth: 2 }
          : { backgroundColor: colors.surface, borderColor: colors.inputBorder, borderWidth: 1 },
      ]}
    >
      <Text style={[styles.chipName, { color: selected ? colors.onPrimary : colors.text }]}>
        {name}
      </Text>
      <Text style={[styles.chipCount, { color: selected ? colors.onPrimary : colors.textMuted }]}>
        {t('home.chipProgress', { done, target })}
      </Text>
      <View
        style={[
          styles.track,
          { backgroundColor: selected ? 'rgba(255,255,255,0.3)' : colors.surfaceBorder },
        ]}
      >
        <View
          style={[
            styles.fill,
            { width: `${pct}%`, backgroundColor: selected ? colors.accent : colors.primary },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fizzleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fizzleStreak: { fontSize: 13, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  streak: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  streakText: { fontSize: 13, fontWeight: '700' },
  hello: { flexShrink: 1, fontSize: 22, fontWeight: '700' },
  section: { gap: space.md },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  count: { fontSize: 13, fontWeight: '500' },
  addButton: {
    height: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 14, fontWeight: '700' },
  dim: { opacity: 0.5 },
  notice: { borderRadius: radius.card, padding: space.md },
  noticeText: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  tile: { borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 4, minHeight: 64 },
  tileTitle: { fontSize: 15, fontWeight: '700' },
  tileHint: { fontSize: 13 },
  chips: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 64,
    minWidth: 96,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    justifyContent: 'center',
    gap: 3,
  },
  chipName: { fontSize: 14, fontWeight: '700' },
  chipCount: { fontSize: 12 },
  track: { height: 4, borderRadius: radius.pill, overflow: 'hidden', minWidth: 56 },
  fill: { height: 4, borderRadius: radius.pill },
});
