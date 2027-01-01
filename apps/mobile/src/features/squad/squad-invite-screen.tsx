import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatSquadCode, parseSquadCode, squadInitials, type SquadInvite } from '@fizzix/shared';
import { ErrorMessage } from '@/components/error-message';
import { LimitState } from '@/components/limit-state';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import { joinSquad, loadSquadInvite, type SquadError } from './squad';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError | 'rate_limited' }
  | { status: 'ready'; invite: SquadInvite };

/**
 * ST-65 · Join a squad (Screen 17). A friend's invite link (…/s/<code>) or a typed code opens
 * here: the squad's name and school, its captain and how many members it has, with "Join".
 * The free plan is told squads are a Premium feature and sent to Premium. If I am already in a
 * squad I am told so (leave it first from the squad screen).
 */
export function SquadInviteScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = parseSquadCode(typeof params.code === 'string' ? params.code : '');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<SquadError | null>(null);

  const load = useCallback(async () => {
    if (!code) {
      setState({
        status: 'ready',
        invite: { status: 'unknown', app_name: '', download_url: null },
      });
      return;
    }
    setState({ status: 'loading' });
    const res = await loadSquadInvite(code);
    if (!res.ok) {
      setState({ status: 'error', error: res.error });
      return;
    }
    setState({ status: 'ready', invite: res.invite });
    analytics.track('squad_invite_opened', { status: res.invite.status });
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  const mySquad = () => router.replace('/squad');
  const premium = () => {
    analytics.track('squad_premium_opened');
    router.push('/premium');
  };

  const join = async () => {
    if (!code) return;
    setBusy(true);
    setJoinError(null);
    const res = await joinSquad(code);
    setBusy(false);
    if (!res.ok) {
      setJoinError(res.error);
      analytics.track('squad_join_failed', { reason: res.error });
      return;
    }
    analytics.track('squad_joined');
    mySquad();
  };

  return (
    <Screen testID="squad-invite-screen">
      <View style={styles.header}>
        <TextButton
          testID="squad-invite-back"
          label={t('squad.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('squadInvite.title')}
        </Text>
      </View>

      {state.status === 'loading' ? (
        <View testID="squad-invite-loading" accessible accessibilityLabel={t('common.loading')}>
          <SkeletonBlock height={180} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="squad-invite-error"
          message={t(`squadInvite.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.invite.status === 'unknown' ? (
        <View testID="squad-invite-unknown" style={styles.gap}>
          <Text style={[styles.body, { color: colors.text }]}>{t('squadInvite.unknown')}</Text>
          <PrimaryButton
            testID="squad-invite-mine"
            label={t('squadInvite.mySquad')}
            onPress={mySquad}
          />
        </View>
      ) : (
        <View style={styles.gap}>
          <View
            testID="squad-invite-card"
            style={[styles.card, { backgroundColor: colors.primary }]}
          >
            <View style={[styles.badge, { backgroundColor: colors.surface }]}>
              <Text style={[styles.badgeText, { color: colors.primary }]}>
                {squadInitials(state.invite.name)}
              </Text>
            </View>
            <Text testID="squad-invite-name" style={[styles.name, { color: colors.onPrimary }]}>
              {state.invite.name}
            </Text>
            {state.invite.school ? (
              <Text style={[styles.meta, { color: colors.onPrimary }]}>{state.invite.school}</Text>
            ) : null}
            <Text testID="squad-invite-meta" style={[styles.meta, { color: colors.onPrimary }]}>
              {[
                state.invite.captain ? t('squad.captainIs', { name: state.invite.captain }) : null,
                t('squad.members', { count: state.invite.member_count }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={[styles.meta, { color: colors.onPrimary }]}>
              {t('squadInvite.code', { code: formatSquadCode(state.invite.code) })}
            </Text>
          </View>

          {state.invite.me?.in_this_squad ? (
            <>
              <Text testID="squad-invite-already" style={[styles.body, { color: colors.text }]}>
                {t('squadInvite.inThis')}
              </Text>
              <PrimaryButton
                testID="squad-invite-mine"
                label={t('squadInvite.mySquad')}
                onPress={mySquad}
              />
            </>
          ) : state.invite.me?.in_other_squad || joinError === 'already_in_squad' ? (
            <>
              <Text testID="squad-invite-other" style={[styles.body, { color: colors.text }]}>
                {t('squadInvite.inOther')}
              </Text>
              <PrimaryButton
                testID="squad-invite-mine"
                label={t('squadInvite.mySquad')}
                onPress={mySquad}
              />
            </>
          ) : state.invite.me && !state.invite.me.can_join ? (
            <LimitState testID="squad-invite-premium" kind="premium_required" onUpgrade={premium} />
          ) : joinError === 'premium_required' ? (
            <LimitState testID="squad-invite-premium" kind="premium_required" onUpgrade={premium} />
          ) : (
            <>
              <PrimaryButton
                testID="squad-invite-join"
                label={t('squadInvite.join')}
                loading={busy}
                onPress={() => void join()}
              />
              {joinError ? (
                <ErrorMessage
                  testID="squad-invite-join-error"
                  message={t(`squad.errors.${joinError}`)}
                />
              ) : null}
            </>
          )}
          {state.invite.me && !state.invite.me.can_join ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>{t('squad.premiumNote')}</Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  header: { gap: 6, alignItems: 'flex-start' },
  title: { fontSize: 24, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 19 },
  card: { borderRadius: 24, padding: space.xl, gap: 6, alignItems: 'center' },
  badge: {
    width: 64,
    height: 64,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  badgeText: { fontSize: 24, fontWeight: '800' },
  name: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  meta: { fontSize: 14, textAlign: 'center', opacity: 0.9 },
});
