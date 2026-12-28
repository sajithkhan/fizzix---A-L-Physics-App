import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as Print from 'expo-print';
import { questionImagePaths, unitName, type ModelPaperPreview, type MyUnit } from '@fizzix/shared';
import brand from '@/brand/brand.json';
import { TextButton } from '@/components/text-button';
import { signQuestionPictures } from '@/features/practice/question-pictures';
import { analytics } from '@/lib/analytics';
import { radius, useTheme } from '@/theme';
import { loadPaperPrint, type ShareError } from './paper';
import { paperPrintHtml } from './print-html';

type PrintError = ShareError | 'print_failed';

/**
 * ST-34 · "Print / PDF" (Screen 8). Builds an A4 exam-style page of my paper (questions only,
 * in my medium) and opens the phone's print screen, where "Save as PDF" makes the PDF. The
 * answer key is never printed: it is in the app after the paper. The free plan's paper is
 * view only, so the server says premium_required and we point to Premium.
 */
export function PaperPrint(props: {
  paper: Pick<ModelPaperPreview, 'set_id'>;
  units: MyUnit[];
  medium: string;
  formatTime(minutes: number): string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PrintError | null>(null);

  const print = async () => {
    setBusy(true);
    setError(null);
    const res = await loadPaperPrint(props.paper.set_id);
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      analytics.track('paper_print_failed', { reason: res.error });
      return;
    }
    const paper = res.paper;
    const paths = paper.items.flatMap((item) => questionImagePaths(item));
    let pictures: Record<string, string> = {};
    if (paths.length > 0) {
      const signed = await signQuestionPictures(paths);
      if (!signed.ok) {
        setBusy(false);
        setError(signed.error);
        analytics.track('paper_print_failed', { reason: signed.error });
        return;
      }
      pictures = signed.urls;
    }
    const html = paperPrintHtml(
      paper,
      {
        title: t('paper.print.title', { app: brand.appName, number: paper.number }),
        meta: t('paper.print.meta', { time: props.formatTime(paper.minutes), total: paper.total }),
        instructions: t('paper.print.instructions'),
        units: paper.units.map((u) => {
          const unit = props.units.find((x) => x.unitId === u.unit_id);
          const name = unit ? unitName(unit.names, props.medium, unit.position) : '';
          return t('paper.print.unit', { name, count: u.count });
        }),
        footer: t('paper.print.footer', { app: brand.appName }),
        pictureAlt: t('paper.print.pictureAlt'),
      },
      pictures,
    );
    try {
      await Print.printAsync({ html });
      analytics.track('paper_printed', { total: paper.total });
    } catch {
      setError('print_failed');
      analytics.track('paper_print_failed', { reason: 'print_failed' });
    }
    setBusy(false);
  };

  return (
    <View style={styles.root}>
      <Pressable
        testID="paper-print"
        accessibilityRole="button"
        accessibilityLabel={t('paper.print.button')}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void print()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.surface, borderColor: colors.inputBorder },
          pressed && styles.pressed,
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.text }]}>{t('paper.print.button')}</Text>
        )}
      </Pressable>
      {error === 'premium_required' ? (
        <View
          testID="paper-print-locked"
          accessibilityRole="alert"
          style={[
            styles.notice,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text style={[styles.noticeText, { color: colors.text }]}>{t('paper.print.locked')}</Text>
          <TextButton
            testID="paper-print-premium"
            label={t('paper.share.seePremium')}
            onPress={() => router.push('/premium')}
          />
        </View>
      ) : error ? (
        <Text
          testID="paper-print-error"
          accessibilityRole="alert"
          style={[
            styles.notice,
            styles.noticeText,
            { color: colors.text, backgroundColor: colors.surface, borderColor: colors.danger },
          ]}
        >
          {t(`paper.print.errors.${error}`)}
        </Text>
      ) : null}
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
});
