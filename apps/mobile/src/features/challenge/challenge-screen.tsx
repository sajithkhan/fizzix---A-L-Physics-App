import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { clockTime, unitName, type ChallengeInvite } from '@fizzix/shared';
import { Screen } from '@/components/screen';
import { PrimaryButton } from '@/components/primary-button';
import { ErrorMessage } from '@/components/error-message';
import { SkeletonBlock } from '@/components/skeleton';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import { loadChallenge } from './challenge';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError }
  | { status: 'ready'; invite: ChallengeInvite };

const RULES = ['invite.rule1', 'invite.rule2', 'invite.rule3'] as const;

/**
 * GU-01 · Open a challenge link (Screen 12, app). With the app installed, the link opens here
 * (Android App Links, or "Open in the app" on the web page): who challenged me (first name
 * only), "VS", the score and time to beat, the unit and three short rules. An expired or
 * wrong link says so kindly. Playing the challenge comes in a later story.
 */
export function ChallengeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await loadChallenge(token);
    if (!res.ok) {
      setState({ status: 'error', error: res.error });
      analytics.track('challenge_open_failed', { reason: res.error });
      return;
    }
    setState({ status: 'ready', invite: res.invite });
    analytics.track('challenge_opened', {
      status: res.invite.status,
      ...(res.invite.status === 'open' ? { size: res.invite.total } : {}),
    });
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const home = (
    <PrimaryButton
      testID="invite-home"
      label={t('invite.home')}
      onPress={() => router.replace('/')}
    />
  );

  return (
    <Screen testID="invite-screen">
      {state.status === 'loading' ? (
        <View
          testID="invite-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={220} />
          <SkeletonBlock height={140} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="invite-error"
          message={t(`invite.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.invite.status !== 'open' ? (
        <View testID="invite-gone" style={styles.gap}>
          <Text accessibilityRole="header" style={[styles.goneTitle, { color: colors.text }]}>
            {t('invite.goneTitle')}
          </Text>
          <Text testID="invite-gone-body" style={[styles.body, { color: colors.textMuted }]}>
            {t(state.invite.status === 'expired' ? 'invite.expired' : 'invite.unknown')}
          </Text>
          {home}
        </View>
      ) : (
        <Invite invite={state.invite} footer={home} />
      )}
    </Screen>
  );
}

function Invite({
  invite,
  footer,
}: {
  invite: Extract<ChallengeInvite, { status: 'open' }>;
  footer: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View testID="invite" style={styles.gap}>
      <View style={[styles.card, { backgroundColor: colors.primary }]}>
        <Text
          testID="invite-title"
          accessibilityRole="header"
          style={[styles.title, { color: colors.onPrimary }]}
        >
          {invite.sender ? t('invite.title', { sender: invite.sender }) : t('invite.titleNoName')}
        </Text>
        <View style={styles.vsRow}>
          <View style={styles.side}>
            <Text style={[styles.label, { color: colors.onPrimary }]}>
              {invite.sender ?? t('invite.friend')}
            </Text>
            <Text
              testID="invite-score"
              accessibilityLabel={t('invite.scoreA11y', {
                score: invite.score,
                total: invite.total,
              })}
              style={[styles.score, { color: colors.onPrimary }]}
            >
              {t('invite.score', { score: invite.score, total: invite.total })}
            </Text>
            <Text testID="invite-time" style={[styles.label, { color: colors.onPrimary }]}>
              {t('invite.time', { clock: clockTime(invite.seconds) })}
            </Text>
          </View>
          <Text importantForAccessibility="no" style={[styles.vs, { color: colors.onPrimary }]}>
            {t('invite.vs')}
          </Text>
          <View style={styles.side}>
            <Text style={[styles.label, { color: colors.onPrimary }]}>{t('invite.you')}</Text>
            <Text style={[styles.score, { color: colors.onPrimary }]}>?</Text>
            <Text style={styles.label}> </Text>
          </View>
        </View>
        {invite.unit ? (
          <Text testID="invite-unit" style={[styles.label, { color: colors.onPrimary }]}>
            {unitName(invite.unit, invite.medium)}
          </Text>
        ) : null}
      </View>

      <View
        style={[
          styles.rules,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text accessibilityRole="header" style={[styles.rulesTitle, { color: colors.text }]}>
          {t('invite.rulesTitle')}
        </Text>
        {RULES.map((key, i) => (
          <Text
            key={key}
            testID={`invite-rule-${i + 1}`}
            style={[styles.body, { color: colors.text }]}
          >
            {`${i + 1}. ${t(key, { total: invite.total })}`}
          </Text>
        ))}
      </View>

      <Text testID="invite-play-soon" style={[styles.note, { color: colors.textMuted }]}>
        {t('invite.playSoon')}
      </Text>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  card: { borderRadius: radius.card, padding: space.lg, gap: 10, alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  vsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  side: { alignItems: 'center', minWidth: 96 },
  label: { fontSize: 14, fontWeight: '600' },
  score: { fontSize: 36, fontWeight: '800' },
  vs: { fontSize: 22, fontWeight: '900' },
  rules: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 6 },
  rulesTitle: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22 },
  goneTitle: { fontSize: 20, fontWeight: '700' },
  note: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
