import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  battleScore,
  battleShareText,
  battleTimeLeft,
  parseSquadCode,
  squadInitials,
  unitName,
  whatsAppShareUrl,
  type BattleSide,
  type MySquad,
  type MyUnit,
  type SquadBattle,
} from '@fizzix/shared';
import { ChoiceChips } from '@/components/choice-chips';
import { EmptyState } from '@/components/empty-state';
import { ErrorMessage } from '@/components/error-message';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { useLocaleState } from '@/features/language/locale-context';
import { loadMyUnits } from '@/features/units/units';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import { createBattle, loadBattles, playBattle, type BattleError } from './battle';
import { loadMySquad } from './squad';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError | 'session_expired' }
  | { status: 'no_squad' }
  | { status: 'ready'; squad: MySquad; battles: SquadBattle[] };

/**
 * ST-66 · Squad vs squad battle (Screen 18). The captain enters another squad's code and picks
 * a unit; both squads get the same questions for 24 hours. Each member plays once (sat like a
 * model paper, on the server's clock). A squad's score is the average of its best 10 members.
 * When the battle closes, both squads see who won and can share the result.
 */
export function BattlesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const loaded = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState({ status: 'loading' });
    const [squad, battles] = await Promise.all([loadMySquad(), loadBattles()]);
    if (!squad.ok || !battles.ok) {
      const error = !squad.ok ? squad.error : !battles.ok ? battles.error : 'internal';
      setState({
        status: 'error',
        error: error === 'network' || error === 'session_expired' ? error : 'internal',
      });
      return;
    }
    if (!squad.value.squad) {
      setState({ status: 'no_squad' });
      return;
    }
    loaded.current = true;
    setState({ status: 'ready', squad: squad.value.squad, battles: battles.value.battles });
  }, []);

  // Back from a play: the scores may have changed.
  useFocusEffect(
    useCallback(() => {
      void load(loaded.current);
    }, [load]),
  );

  useEffect(() => {
    if (state.status === 'ready')
      analytics.track('battles_viewed', {
        battles: state.battles.length,
        captain: state.squad.my_role === 'captain',
      });
    // Once per load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  return (
    <Screen testID="battles-screen">
      <View style={styles.header}>
        <TextButton testID="battles-back" label={t('squad.back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('battle.title')}
        </Text>
        <Text style={[styles.rule, { color: colors.textMuted }]}>{t('battle.rule')}</Text>
      </View>

      {state.status === 'loading' ? (
        <View
          testID="battles-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={200} />
          <SkeletonBlock height={120} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="battles-error"
          message={t(`squad.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.status === 'no_squad' ? (
        <EmptyState
          testID="battles-no-squad"
          title={t('battle.noSquadTitle')}
          body={t('battle.noSquadBody')}
          actionLabel={t('battle.noSquadAction')}
          onAction={() => router.replace('/squad')}
        />
      ) : (
        <View style={styles.gap}>
          {state.squad.my_role === 'captain' ? (
            <NewBattle onCreated={() => void load(true)} />
          ) : (
            <Text testID="battles-captain-only" style={[styles.note, { color: colors.textMuted }]}>
              {t('battle.captainOnly')}
            </Text>
          )}
          {state.battles.length === 0 ? (
            <Text testID="battles-empty" style={[styles.body, { color: colors.textMuted }]}>
              {t('battle.empty')}
            </Text>
          ) : (
            state.battles.map((b, i) => <BattleCard key={b.id} index={i} battle={b} />)
          )}
        </View>
      )}
    </Screen>
  );
}

function NewBattle(props: { onCreated(): void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [code, setCode] = useState('');
  const [unit, setUnit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BattleError | 'bad_code' | 'pick_unit' | null>(null);

  useEffect(() => {
    void loadMyUnits(null).then((r) => {
      // A battle needs a full set of questions.
      if (r.ok) setUnits(r.units.filter((u) => u.questions >= 10));
    });
  }, []);

  const send = async () => {
    const parsed = parseSquadCode(code);
    if (!parsed) return setError('bad_code');
    if (!unit) return setError('pick_unit');
    setBusy(true);
    setError(null);
    const res = await createBattle(parsed, unit);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      analytics.track('battle_create_failed', { reason: res.error });
      return;
    }
    analytics.track('battle_created', {
      unit_position: units.find((u) => u.unitId === unit)?.position ?? 0,
    });
    setCode('');
    setUnit(null);
    props.onCreated();
  };

  return (
    <View
      testID="battle-new"
      style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <Text style={[styles.panelTitle, { color: colors.text }]}>{t('battle.newTitle')}</Text>
      <TextField
        testID="battle-code"
        label={t('battle.codeLabel')}
        value={code}
        onChangeText={(v) => {
          setCode(v);
          if (error) setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={10}
        status={
          error === 'bad_code'
            ? { kind: 'error', text: t('squad.errors.bad_code') }
            : { kind: 'hint', text: t('squad.codeHint') }
        }
      />
      {units.length === 0 ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>{t('battle.noUnits')}</Text>
      ) : (
        <ChoiceChips
          testID="battle-unit"
          label={t('battle.unitLabel')}
          options={units.map((u) => ({
            value: u.unitId,
            label: unitName(u.names, medium, u.position),
          }))}
          value={unit}
          onChange={(v) => {
            setUnit(v);
            if (error) setError(null);
          }}
        />
      )}
      {error && error !== 'bad_code' ? (
        <ErrorMessage testID="battle-new-error" message={t(`battle.errors.${error}`)} />
      ) : null}
      <PrimaryButton
        testID="battle-send"
        label={t('battle.send')}
        loading={busy}
        onPress={() => void send()}
      />
    </View>
  );
}

function BattleCard(props: { index: number; battle: SquadBattle }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { saved } = useLocaleState();
  const medium = saved ?? 'ta';
  const b = props.battle;
  const id = `battle-${props.index}`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BattleError | 'no_share' | null>(null);
  const [, tick] = useState(0);

  // The time left, once a second while the battle is open.
  useEffect(() => {
    if (!b.open) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [b.open]);

  const play = async () => {
    setBusy(true);
    setError(null);
    const res = await playBattle(b.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      analytics.track('battle_play_failed', { reason: res.error });
      return;
    }
    analytics.track(b.me.started ? 'battle_play_resumed' : 'battle_play_started');
    router.push({ pathname: '/paper-sit', params: { set: res.value.set_id, battle: '1' } });
  };

  const share = async () => {
    setError(null);
    const text = battleShareText(b, {
      verdict: b.outcome ? t(`battle.share.${b.outcome}`) : '',
      line: (us, usScore, them, themScore) =>
        t('battle.share.line', { us, usScore, them, themScore }),
    });
    try {
      await Linking.openURL(whatsAppShareUrl(text));
      analytics.track('battle_result_shared', { outcome: b.outcome ?? 'draw', via: 'whatsapp' });
    } catch {
      try {
        await Share.share({ message: text });
        analytics.track('battle_result_shared', { outcome: b.outcome ?? 'draw', via: 'share' });
      } catch {
        setError('no_share');
      }
    }
  };

  const unit = b.unit ? unitName(b.unit, medium) : t('results.anyUnit');
  const status = b.final
    ? t(`battle.outcome.${b.outcome ?? 'draw'}`)
    : b.open
      ? t('battle.closesIn', { time: battleTimeLeft(b.closes_at) })
      : t('battle.counting');

  return (
    <View testID={id} style={styles.gap}>
      <View style={[styles.card, { backgroundColor: colors.primary }]}>
        <Text style={[styles.cardMeta, { color: colors.onPrimary }]}>
          {t('battle.unitLine', { unit, total: b.total })}
        </Text>
        <Text testID={`${id}-status`} style={[styles.status, { color: colors.onPrimary }]}>
          {status}
        </Text>
        <View style={styles.vs}>
          <Side testID={`${id}-us`} side={b.us} mine />
          <Text style={[styles.vsText, { color: colors.onPrimary }]}>{t('invite.vs')}</Text>
          <Side testID={`${id}-them`} side={b.them} />
        </View>
      </View>

      {b.me.finished && b.me.score !== null ? (
        <Text
          testID={`${id}-mine`}
          style={[
            styles.mine,
            {
              backgroundColor: colors.correctBg,
              borderColor: colors.correctBorder,
              color: colors.correctText,
            },
          ]}
        >
          {t('battle.mine', { score: b.me.score, total: b.total })}
        </Text>
      ) : null}

      {b.me.can_play ? (
        <PrimaryButton
          testID={`${id}-play`}
          label={b.me.started ? t('battle.continue') : t('battle.play', { total: b.total })}
          loading={busy}
          onPress={() => void play()}
        />
      ) : null}

      {b.final ? (
        <Pressable
          testID={`${id}-share`}
          accessibilityRole="button"
          onPress={() => void share()}
          style={({ pressed }) => [
            styles.share,
            { borderColor: colors.primary },
            pressed && styles.dim,
          ]}
        >
          <Text style={[styles.shareText, { color: colors.primary }]}>
            {t('battle.shareButton')}
          </Text>
        </Pressable>
      ) : null}

      {error ? <ErrorMessage testID={`${id}-error`} message={t(`battle.errors.${error}`)} /> : null}
    </View>
  );
}

function Side(props: { testID: string; side: BattleSide; mine?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const s = props.side;
  const score = battleScore(s.score);
  return (
    <View
      testID={props.testID}
      accessible
      accessibilityLabel={t('battle.sideA11y', {
        name: s.name,
        score: score ?? t('battle.noScore'),
        played: s.played,
        members: s.members,
      })}
      style={styles.side}
    >
      <View
        style={[styles.badge, { backgroundColor: props.mine ? colors.surface : colors.background }]}
      >
        <Text style={[styles.badgeText, { color: colors.primary }]}>{squadInitials(s.name)}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.sideName, { color: colors.onPrimary }]}>
        {s.name}
      </Text>
      <Text
        testID={`${props.testID}-score`}
        style={[styles.sideScore, { color: colors.onPrimary }]}
      >
        {score ?? '–'}
      </Text>
      <Text style={[styles.sidePlayed, { color: colors.onPrimary }]}>
        {t('battle.played', { played: s.played, members: s.members })}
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
  panel: { borderWidth: 1, borderRadius: 20, padding: space.lg, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: '800' },
  card: { borderRadius: 24, padding: 16, gap: 10 },
  cardMeta: { fontSize: 13, textAlign: 'center', opacity: 0.9 },
  status: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  vs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vsText: { fontSize: 18, fontWeight: '800', opacity: 0.85 },
  side: { flex: 1, alignItems: 'center', gap: 4 },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 20, fontWeight: '800' },
  sideName: { fontSize: 14, fontWeight: '700', maxWidth: '100%' },
  sideScore: { fontSize: 30, fontWeight: '800' },
  sidePlayed: { fontSize: 11, opacity: 0.9 },
  mine: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 12,
    fontSize: 14,
    fontWeight: '700',
    overflow: 'hidden',
  },
  share: {
    minHeight: 48,
    borderWidth: 2,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareText: { fontSize: 15, fontWeight: '700' },
  dim: { opacity: 0.7 },
});
