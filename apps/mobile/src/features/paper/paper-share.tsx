import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { whatsAppShareUrl, type ModelPaperPreview } from '@fizzix/shared';
import brand from '@/brand/brand.json';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { radius, useTheme } from '@/theme';
import { createPaperShare, type ShareError } from './paper';

/**
 * ST-33 · "Share on WhatsApp" (Screen 8). The server makes a link to a page with the
 * questions only (no answers), the app name and the download link; WhatsApp opens with a
 * short message and the link. The free plan's paper is view only, so the server says
 * premium_required and we point to Premium.
 */
export function PaperShare(props: {
  paper: Pick<ModelPaperPreview, 'set_id' | 'total' | 'minutes'>;
  time: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ShareError | 'no_whatsapp' | null>(null);

  const share = async () => {
    setBusy(true);
    setError(null);
    const res = await createPaperShare(props.paper.set_id);
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      analytics.track('paper_share_failed', { reason: res.error });
      return;
    }
    const text = t('paper.share.message', {
      app: brand.appName,
      total: props.paper.total,
      time: props.time,
      url: res.url,
    });
    try {
      await Linking.openURL(whatsAppShareUrl(text));
      analytics.track('paper_shared', { total: props.paper.total });
    } catch {
      setError('no_whatsapp');
      analytics.track('paper_share_failed', { reason: 'no_whatsapp' });
    }
    setBusy(false);
  };

  return (
    <View style={styles.root}>
      <Pressable
        testID="paper-share"
        accessibilityRole="button"
        accessibilityLabel={t('paper.share.button')}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void share()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.surface, borderColor: colors.correctBorder },
          pressed && styles.pressed,
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.correctText} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.correctText }]}>
            {t('paper.share.button')}
          </Text>
        )}
      </Pressable>
      {error === 'premium_required' ? (
        <View
          testID="paper-share-locked"
          accessibilityRole="alert"
          style={[
            styles.notice,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text style={[styles.noticeText, { color: colors.text }]}>{t('paper.share.locked')}</Text>
          <TextButton
            testID="paper-share-premium"
            label={t('paper.share.seePremium')}
            onPress={() => router.push('/premium')}
          />
        </View>
      ) : error ? (
        <Text
          testID="paper-share-error"
          accessibilityRole="alert"
          style={[
            styles.notice,
            styles.noticeText,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.danger },
          ]}
        >
          {t(`paper.share.errors.${error}`)}
        </Text>
      ) : null}
      <Text testID="paper-share-note" style={[styles.note, { color: colors.textMuted }]}>
        {t('paper.share.note')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  button: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonText: { fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  notice: { borderWidth: 1, borderRadius: radius.sm, padding: 12, gap: 6 },
  noticeText: { fontSize: 14, lineHeight: 21 },
  note: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
