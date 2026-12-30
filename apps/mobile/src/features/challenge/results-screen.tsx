import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  clockTime,
  unitName,
  whatsAppShareUrl,
  type ChallengeFriendResult,
  type MyChallenge,
} from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/empty-state';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { useLocaleState } from '@/features/language/locale-context';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import { loadMyChallenges, markChallengeResultsSeen, shortDate } from './my-challenges';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError }
  | { status: 'ready'; challenges: MyChallenge[] };

/**
 * ST-38 · See who won (Screen 13, app). Every challenge I sent, with each friend who finished
 * it: my score and time beside theirs, the winner marked (worked out on the server: higher
 * score, then faster time) and the XP my set earned. Opening this clears Home's
 * "a friend finished your challenge" notice.
 */
export function ChallengeResultsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await loadMyChallenges();
    if (!res.ok) {
      setState({ status: 'error', error: res.error });
      return;
    }
    setState({ status: 'ready', challenges: res.value.challenges });
    analytics.track('challenge_results_viewed', {
      challenges: res.value.challenges.length,
      new_results: res.value.new_results,
    });
    if (res.value.new_results > 0) void markChallengeResultsSeen();
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen testID="results-screen">
      <View style={styles.header}>
        <TextButton testID="results-back" label={t('results.back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('results.title')}
        </Text>
        <Text style={[styles.rule, { color: colors.textMuted }]}>{t('results.rule')}</Text>
      </View>

      {state.status === 'loading' ? (
        <View
          testID="results-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={160} />
          <SkeletonBlock height={160} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="results-error"
          message={t(`results.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.challenges.length === 0 ? (
        <EmptyState
          testID="results-empty"
          title={t('results.emptyTitle')}
          body={t('results.emptyBody')}
          actionLabel={t('results.emptyAction')}
          onAction={() => router.replace('/')}
        />
      ) : (
        <View style={styles.gap}>
          {state.challenges.map((c, i) => (
            <ChallengeCard key={c.id} index={i} challenge={c} medium={medium} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function ChallengeCard(props: { index: number; challenge: MyChallenge; medium: 'ta' | 'si' }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const c = props.challenge;
  const unit = c.unit ? unitName(c.unit, props.medium) : t('results.anyUnit');
  return (
    <View
      testID={`challenge-${props.index}`}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <View style={styles.cardHead}>
        <Text style={[styles.unit, { color: colors.text }]}>{unit}</Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>
          {c.expired
            ? t('results.sentExpired', { date: shortDate(c.created_at) })
            : t('results.sent', { date: shortDate(c.created_at) })}
        </Text>
      </View>
      <Text testID={`challenge-${props.index}-mine`} style={[styles.meta, { color: colors.text }]}>
        {t('results.mine', {
          score: c.score,
          total: c.total,
          clock: clockTime(c.seconds),
          xp: c.xp,
        })}
      </Text>

      {c.results.length === 0 ? (
        <Text
          testID={`challenge-${props.index}-waiting`}
          style={[styles.meta, { color: colors.textMuted }]}
        >
          {c.expired ? t('results.nobodyExpired') : t('results.waiting')}
        </Text>
      ) : (
        c.results.map((r, j) => (
          <FriendRow
            key={`${r.nickname}-${r.finished_at}`}
            testID={`challenge-${props.index}-friend-${j}`}
            result={r}
            mine={{ score: c.score, seconds: c.seconds }}
            total={c.total}
            rematch={
              c.unit_id && c.unit_position
                ? { unitId: c.unit_id, position: c.unit_position, name: unit }
                : null
            }
          />
        ))
      )}
    </View>
  );
}

function FriendRow(props: {
  testID: string;
  result: ChallengeFriendResult;
  mine: { score: number; seconds: number };
  total: number;
  /** ST-39 · the unit a rematch starts in (none when the unit is gone). */
  rematch: { unitId: string; position: number; name: string } | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [noWhatsApp, setNoWhatsApp] = useState(false);
  const r = props.result;

  // ST-39: a new set of new questions in the same unit; its result sends the new challenge.
  const onRematch = () => {
    if (!props.rematch) return;
    analytics.track('challenge_rematch', { unit_position: props.rematch.position });
    router.push({
      pathname: '/practice',
      params: {
        unit: props.rematch.unitId,
        name: props.rematch.name,
        position: String(props.rematch.position),
      },
    });
  };

  // ST-39: tell the friend the result on WhatsApp (they pick the chat).
  const onTell = async () => {
    setNoWhatsApp(false);
    const text = t(`results.tell.${r.outcome}`, {
      name: r.nickname,
      mine: props.mine.score,
      myClock: clockTime(props.mine.seconds),
      theirs: r.score,
      theirClock: clockTime(r.seconds),
      total: props.total,
    });
    try {
      await Linking.openURL(whatsAppShareUrl(text));
      analytics.track('challenge_result_told', { outcome: r.outcome });
    } catch {
      setNoWhatsApp(true);
    }
  };
  const verdict =
    r.outcome === 'won'
      ? t('results.youWon')
      : r.outcome === 'lost'
        ? t('results.theyWon', { name: r.nickname })
        : t('results.draw');
  const you = {
    label: t('results.you'),
    score: props.mine.score,
    seconds: props.mine.seconds,
    winner: r.outcome === 'won',
  };
  const them = {
    label: r.nickname,
    score: r.score,
    seconds: r.seconds,
    winner: r.outcome === 'lost',
  };
  return (
    <View
      testID={props.testID}
      accessible
      accessibilityLabel={t('results.rowA11y', {
        verdict,
        you: props.mine.score,
        youClock: clockTime(props.mine.seconds),
        name: r.nickname,
        them: r.score,
        themClock: clockTime(r.seconds),
        total: props.total,
      })}
      style={[styles.row, { borderColor: colors.surfaceBorder }]}
    >
      <View style={styles.rowHead}>
        <Text style={[styles.verdict, { color: colors.text }]}>
          {r.outcome === 'draw' ? '🤝 ' : '🏆 '}
          {verdict}
        </Text>
        {r.new ? (
          <Text
            testID={`${props.testID}-new`}
            style={[styles.newTag, { backgroundColor: colors.primary, color: colors.onPrimary }]}
          >
            {t('results.new')}
          </Text>
        ) : null}
      </View>
      <View style={styles.sides}>
        {[you, them].map((side, k) => (
          <View
            key={k}
            style={[
              styles.side,
              {
                borderColor: side.winner ? colors.primary : colors.surfaceBorder,
                borderWidth: side.winner ? 2 : 1,
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.sideLabel, { color: colors.textMuted }]}>
              {side.winner ? '🏆 ' : ''}
              {side.label}
            </Text>
            <Text style={[styles.sideScore, { color: colors.text }]}>
              {t('results.score', { score: side.score, total: props.total })}
            </Text>
            <Text style={[styles.sideTime, { color: colors.textMuted }]}>
              {t('results.time', { clock: clockTime(side.seconds) })}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        {props.rematch ? (
          <Pressable
            testID={`${props.testID}-rematch`}
            accessibilityRole="button"
            accessibilityHint={t('results.rematchHint')}
            onPress={onRematch}
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: colors.primary },
              pressed && styles.dim,
            ]}
          >
            <Text style={[styles.actionText, { color: colors.onPrimary }]}>
              {t('results.rematch')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          testID={`${props.testID}-tell`}
          accessibilityRole="button"
          onPress={() => void onTell()}
          style={({ pressed }) => [
            styles.action,
            { borderColor: colors.primary, borderWidth: 2 },
            pressed && styles.dim,
          ]}
        >
          <Text numberOfLines={1} style={[styles.actionText, { color: colors.primary }]}>
            {t('results.tellButton', { name: r.nickname })}
          </Text>
        </Pressable>
      </View>
      {noWhatsApp ? (
        <Text
          testID={`${props.testID}-no-whatsapp`}
          style={[styles.meta, { color: colors.danger }]}
        >
          {t('results.noWhatsApp')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  header: { gap: 6, alignItems: 'flex-start' },
  title: { fontSize: 24, fontWeight: '800' },
  rule: { fontSize: 14, lineHeight: 20 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 10 },
  cardHead: { gap: 2 },
  unit: { fontSize: 17, fontWeight: '700' },
  meta: { fontSize: 14, lineHeight: 20 },
  row: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  verdict: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  newTag: {
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  sides: { flexDirection: 'row', gap: 10 },
  side: { flex: 1, alignItems: 'center', borderRadius: radius.card, paddingVertical: 8, gap: 2 },
  sideLabel: { fontSize: 13, fontWeight: '600', maxWidth: '90%' },
  sideScore: { fontSize: 24, fontWeight: '800' },
  sideTime: { fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  actionText: { fontSize: 15, fontWeight: '700' },
  dim: { opacity: 0.7 },
});
