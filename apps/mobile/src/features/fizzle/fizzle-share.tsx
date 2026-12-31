import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { fizzleSeconds, fizzleShareText, type FizzleResult } from '@fizzix/shared';
import brand from '@/brand/brand.json';
import { analytics } from '@/lib/analytics';
import { radius, useTheme } from '@/theme';
import { shareFizzleLink, type FizzleShareCall } from './fizzle';

type ShareError = Extract<FizzleShareCall, { ok: false }>['error'];

/**
 * ST-61 · "Share" on the Fizzle result (Screen 15). The server makes a link for my play; the
 * phone's share sheet opens (WhatsApp, Status and the rest) with a short card: the day, ✅ or
 * ❌, my time and my place. Never the question or the answer.
 */
export function FizzleShare(props: { dayNumber: number; result: FizzleResult }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ShareError | null>(null);

  const share = async () => {
    setBusy(true);
    setError(null);
    const res = await shareFizzleLink();
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      analytics.track('fizzle_share_failed', { reason: res.error });
      return;
    }
    const r = props.result;
    const message = fizzleShareText(
      {
        day_number: props.dayNumber,
        is_correct: r.is_correct,
        timed_out: r.timed_out,
        seconds: fizzleSeconds(r.time_ms),
        top_percent: r.top_percent,
      },
      res.url,
      {
        title: (day) => t('fizzle.share.title', { app: brand.appName, day }),
        late: t('fizzle.timedOut'),
        top: (percent) => t('fizzle.share.top', { percent }),
        beatMe: t('fizzle.share.beatMe'),
      },
    );
    try {
      const sent = await Share.share({ message });
      if (sent.action === Share.sharedAction)
        analytics.track('fizzle_shared', { correct: r.is_correct });
    } catch {
      setError('internal');
    }
    setBusy(false);
  };

  return (
    <View style={styles.root}>
      <Pressable
        testID="fizzle-share"
        accessibilityRole="button"
        accessibilityLabel={t('fizzle.share.button')}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void share()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          pressed && styles.pressed,
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.primary }]}>
            {t('fizzle.share.button')}
          </Text>
        )}
      </Pressable>
      {error ? (
        <Text
          testID="fizzle-share-error"
          accessibilityRole="alert"
          style={[styles.error, { color: colors.onPrimary }]}
        >
          {t(`fizzle.share.errors.${error}`)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6, alignSelf: 'stretch' },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  error: { fontSize: 14, textAlign: 'center' },
});
