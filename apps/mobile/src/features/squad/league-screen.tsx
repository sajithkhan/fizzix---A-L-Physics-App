import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  CHEER_KINDS,
  LOCALES,
  leagueScore,
  leagueTimeLeft,
  type CheerKind,
  type LeagueRow,
  type SquadLeague,
} from '@fizzix/shared';
import { ChoiceChips } from '@/components/choice-chips';
import { ErrorMessage } from '@/components/error-message';
import { Screen } from '@/components/screen';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import { cheerSquad, loadLeague, type LeagueError } from './league';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError | 'session_expired' }
  | { status: 'ready'; league: SquadLeague };

const CHEER_ICON: Record<CheerKind, string> = { fire: '🔥', clap: '👏', trophy: '🏆' };
const MEDAL = ['🥇', '🥈', '🥉'];

/** "28 Dec" for a week's Monday (YYYY-MM-DD). */
function weekLabel(week: string): string {
  const [y, m, d] = week.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/**
 * ST-67 · Weekly squad league (Screen 18). Squads of one medium ranked by their best-10
 * average this week; last week's top 3 and my squad's badges; three fixed cheers for my squad
 * (no chat, to keep younger students safe).
 */
export function LeagueScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [locale, setLocale] = useState<string | undefined>(undefined);
  const [cheerError, setCheerError] = useState<LeagueError | null>(null);
  const loaded = useRef(false);

  const load = useCallback(async (medium: string | undefined, quiet = false) => {
    if (!quiet) setState({ status: 'loading' });
    const res = await loadLeague(medium);
    if (!res.ok) {
      const error = res.error;
      setState({
        status: 'error',
        error: error === 'network' || error === 'session_expired' ? error : 'internal',
      });
      return;
    }
    if (!loaded.current)
      analytics.track('squad_league_viewed', {
        locale: res.value.locale,
        in_squad: res.value.squad !== null,
        place: res.value.squad?.place ?? 0,
      });
    loaded.current = true;
    setState({ status: 'ready', league: res.value });
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(locale, loaded.current);
    }, [load, locale]),
  );

  const pickMedium = (code: string) => {
    setLocale(code);
    analytics.track('squad_league_medium', { locale: code });
  };

  const cheer = async (kind: CheerKind) => {
    if (state.status !== 'ready' || !state.league.squad) return;
    setCheerError(null);
    const res = await cheerSquad(kind);
    if (!res.ok) {
      setCheerError(res.error);
      return;
    }
    const on = res.value.mine.includes(kind);
    analytics.track('squad_cheered', { kind, on });
    setState({
      status: 'ready',
      league: { ...state.league, squad: { ...state.league.squad, cheers: res.value } },
    });
  };

  const league = state.status === 'ready' ? state.league : null;
  const squad = league?.squad ?? null;
  const left = league ? leagueTimeLeft(league.ends_at) : null;
  const myRowShown = league?.rows.some((r) => r.is_mine) ?? false;

  return (
    <Screen testID="league-screen">
      <View style={styles.header}>
        <TextButton testID="league-back" label={t('squad.back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('league.title')}
        </Text>
        <Text style={[styles.rule, { color: colors.textMuted }]}>
          {t('league.rule', { best: league?.best_of ?? 10 })}
        </Text>
      </View>

      <ChoiceChips
        testID="league-medium"
        label={t('league.mediumLabel')}
        options={LOCALES.map((code) => ({ value: code, label: t(`language.medium.${code}`) }))}
        value={league?.locale ?? locale ?? null}
        onChange={pickMedium}
      />

      {state.status === 'loading' ? (
        <View
          testID="league-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={260} />
          <SkeletonBlock height={90} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="league-error"
          message={t(`league.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load(locale)}
        />
      ) : (
        <View style={styles.gap}>
          <View
            testID="league-table"
            style={[
              styles.panel,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}
          >
            <View style={styles.panelHead}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                {t('league.thisWeek')}
              </Text>
              <Text testID="league-left" style={[styles.note, { color: colors.textMuted }]}>
                {t('league.endsIn', { days: left!.days, hours: left!.hours })}
              </Text>
            </View>
            {league!.rows.length === 0 ? (
              <Text testID="league-empty" style={[styles.body, { color: colors.textMuted }]}>
                {t('league.empty')}
              </Text>
            ) : (
              league!.rows.map((row) => (
                <Row key={row.place} row={row} testID={`league-row-${row.place}`} />
              ))
            )}
            {squad && squad.in_this_medium && !myRowShown ? (
              <Text testID="league-mine" style={[styles.note, { color: colors.textMuted }]}>
                {squad.place
                  ? t('league.minePlace', {
                      name: squad.name,
                      place: squad.place,
                      score: leagueScore(squad.score),
                    })
                  : t('league.mineNone', { name: squad.name })}
              </Text>
            ) : null}
          </View>

          {league!.last_week.length > 0 ? (
            <View
              testID="league-last-week"
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
              ]}
            >
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                {t('league.lastWeek')}
              </Text>
              {league!.last_week.map((row) => (
                <Row key={row.place} row={row} medal testID={`league-last-${row.place}`} />
              ))}
            </View>
          ) : null}

          {squad ? (
            <>
              {squad.badges.length > 0 ? (
                <View testID="league-badges" style={styles.badges}>
                  <Text style={[styles.panelTitle, { color: colors.text }]}>
                    {t('league.badgesTitle', { name: squad.name })}
                  </Text>
                  <View style={styles.badgeRow}>
                    {squad.badges.map((b) => (
                      <Text
                        key={b.week}
                        testID={`league-badge-${b.week}`}
                        accessibilityLabel={t('league.badgeA11y', {
                          place: b.place,
                          week: weekLabel(b.week),
                        })}
                        style={[
                          styles.badge,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.surfaceBorder,
                            color: colors.text,
                          },
                        ]}
                      >
                        {`${MEDAL[b.place - 1]} ${t('league.badgeWeek', { week: weekLabel(b.week) })}`}
                      </Text>
                    ))}
                  </View>
                </View>
              ) : null}

              <View testID="league-cheers" style={styles.cheers}>
                <Text style={[styles.note, { color: colors.textMuted, textAlign: 'center' }]}>
                  {t('league.cheerTitle', { name: squad.name })}
                </Text>
                <View style={styles.cheerRow}>
                  {CHEER_KINDS.map((kind) => {
                    const on = squad.cheers.mine.includes(kind);
                    return (
                      <Pressable
                        key={kind}
                        testID={`league-cheer-${kind}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={t('league.cheerA11y', {
                          name: t(`league.cheer.${kind}`),
                          count: squad.cheers.counts[kind],
                        })}
                        onPress={() => void cheer(kind)}
                        style={({ pressed }) => [
                          styles.cheer,
                          {
                            backgroundColor: on ? colors.primary : colors.surface,
                            borderColor: on ? colors.primary : colors.surfaceBorder,
                          },
                          pressed && styles.dim,
                        ]}
                      >
                        <Text style={styles.cheerIcon}>{CHEER_ICON[kind]}</Text>
                        <Text
                          testID={`league-cheer-${kind}-count`}
                          style={[
                            styles.cheerCount,
                            { color: on ? colors.onPrimary : colors.text },
                          ]}
                        >
                          {squad.cheers.counts[kind]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.note, { color: colors.textMuted, textAlign: 'center' }]}>
                  {t('league.noChat')}
                </Text>
                {cheerError ? (
                  <ErrorMessage
                    testID="league-cheer-error"
                    message={t(`league.errors.${cheerError}`)}
                  />
                ) : null}
              </View>
            </>
          ) : (
            <Text testID="league-no-squad" style={[styles.body, { color: colors.textMuted }]}>
              {t('league.noSquad')}
            </Text>
          )}
        </View>
      )}
    </Screen>
  );
}

function Row(props: { row: LeagueRow; testID: string; medal?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const r = props.row;
  const top = r.place <= 3;
  return (
    <View
      testID={props.testID}
      accessible
      accessibilityLabel={t(r.is_mine ? 'league.rowMineA11y' : 'league.rowA11y', {
        place: r.place,
        name: r.name,
        score: leagueScore(r.score),
      })}
      style={[
        styles.row,
        r.is_mine && [styles.rowMine, { backgroundColor: colors.highlightRowBg }],
      ]}
    >
      <Text
        style={[
          styles.place,
          { color: r.is_mine ? colors.primary : top ? colors.warning : colors.textMuted },
        ]}
      >
        {props.medal && top ? MEDAL[r.place - 1] : r.place}
      </Text>
      <Text
        numberOfLines={1}
        style={[
          styles.name,
          { color: r.is_mine ? colors.primary : colors.text },
          r.is_mine && styles.bold,
        ]}
      >
        {r.is_mine ? t('league.mine', { name: r.name }) : r.name}
      </Text>
      <Text style={[styles.score, { color: r.is_mine ? colors.primary : colors.text }]}>
        {leagueScore(r.score)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  header: { gap: 6, alignItems: 'flex-start' },
  title: { fontSize: 24, fontWeight: '800' },
  rule: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 19 },
  panel: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    gap: 2,
  },
  panelHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  panelTitle: { fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  rowMine: { borderRadius: 10, paddingHorizontal: 8, marginHorizontal: -8 },
  place: { width: 24, fontSize: 14, fontWeight: '800' },
  name: { flex: 1, fontSize: 14 },
  bold: { fontWeight: '700' },
  score: { fontSize: 14, fontWeight: '700' },
  badges: { gap: 8 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '700',
    overflow: 'hidden',
  },
  cheers: { gap: 8, marginTop: 4 },
  cheerRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  cheer: {
    minWidth: 64,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  cheerIcon: { fontSize: 22 },
  cheerCount: { fontSize: 15, fontWeight: '700' },
  dim: { opacity: 0.7 },
});
