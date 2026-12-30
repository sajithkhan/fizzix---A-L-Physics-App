import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { whatsAppShareUrl } from '@fizzix/shared';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import { createChallenge, type ChallengeError } from './practice';

/**
 * ST-36 · Send a challenge on WhatsApp (Screen 10). The server makes a challenge link for
 * this finished set (a random ID only: no answers, no phone number; same questions in the
 * same order; 7 days). WhatsApp opens with a ready message: my score, time and the link.
 */
export function ChallengeCard(props: {
  setId: string;
  correct: number;
  total: number;
  time: string;
  unitName: string;
  unitPosition: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChallengeError | 'no_whatsapp' | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await createChallenge(props.setId);
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      analytics.track('challenge_send_failed', { reason: res.error });
      return;
    }
    const text = t('challenge.message', {
      correct: props.correct,
      total: props.total,
      unit: props.unitName,
      time: props.time,
      url: res.url,
    });
    try {
      await Linking.openURL(whatsAppShareUrl(text));
      analytics.track('challenge_sent', {
        unit_position: props.unitPosition,
        correct: props.correct,
        size: props.total,
      });
    } catch {
      setError('no_whatsapp');
      analytics.track('challenge_send_failed', { reason: 'no_whatsapp' });
    }
    setBusy(false);
  };

  return (
    <View
      testID="challenge-card"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.correctBorder }]}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('challenge.title')}
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        {t('challenge.body', { total: props.total, correct: props.correct })}
      </Text>
      <Pressable
        testID="challenge-send"
        accessibilityRole="button"
        accessibilityLabel={t('challenge.button')}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void send()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.correctText },
          pressed && styles.pressed,
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.surface} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.surface }]}>
            {t('challenge.button')}
          </Text>
        )}
      </Pressable>
      {error ? (
        <Text
          testID="challenge-error"
          accessibilityRole="alert"
          style={[styles.error, { color: colors.text, borderColor: colors.danger }]}
        >
          {t(`challenge.errors.${error}`)}
        </Text>
      ) : null}
      <Text testID="challenge-note" style={[styles.note, { color: colors.textMuted }]}>
        {t('challenge.note')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: 8 },
  title: { fontSize: 17, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4,
  },
  buttonText: { fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  error: { borderWidth: 1, borderRadius: radius.sm, padding: 12, fontSize: 14, lineHeight: 21 },
  note: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
