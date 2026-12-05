import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { NOTE_MAX } from '@fizzix/shared';
import { TextField } from '@/components/text-field';
import { PrimaryButton } from '@/components/primary-button';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';
import { reportError, type ReportError, type ReportReason } from './practice';

const REASONS: ReportReason[] = ['wrong_answer', 'unclear_explanation', 'other'];

type State =
  | { status: 'editing'; error?: ReportError }
  | { status: 'sending' }
  | { status: 'sent'; alreadyReported: boolean };

/**
 * ST-21 · "Found a mistake? Report it": a short form (wrong answer / unclear explanation /
 * other, plus an optional note). The report goes to the admin queue (AD-09) with the question
 * and the version the student saw. Shown in place of the explanation, so Back returns to it.
 */
export function ReportForm(props: { itemId: string; unitPosition: number; onDone(): void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { itemId, unitPosition, onDone } = props;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<State>({ status: 'editing' });
  const sending = useRef(false);

  const send = async () => {
    if (!reason || sending.current) return;
    sending.current = true;
    setState({ status: 'sending' });
    const res = await reportError(itemId, reason, note);
    sending.current = false;
    if (res.ok) {
      setState({ status: 'sent', alreadyReported: res.alreadyReported });
      analytics.track('error_reported', {
        reason,
        has_note: note.trim() !== '',
        already_reported: res.alreadyReported,
        unit_position: unitPosition,
      });
    } else {
      setState({ status: 'editing', error: res.error });
    }
  };

  if (state.status === 'sent') {
    return (
      <View testID="report-sent" style={styles.gap}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {state.alreadyReported ? t('report.alreadyTitle') : t('report.sentTitle')}
        </Text>
        <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textMuted }]}>
          {state.alreadyReported ? t('report.alreadyBody') : t('report.sentBody')}
        </Text>
        <PrimaryButton testID="report-done" label={t('report.done')} onPress={onDone} />
      </View>
    );
  }

  return (
    <View testID="report-form" style={styles.gap}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('report.title')}
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>{t('report.intro')}</Text>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('report.reasonLabel')}
        style={styles.gap}
      >
        {REASONS.map((r) => {
          const selected = reason === r;
          return (
            <Pressable
              key={r}
              testID={`report-reason-${r}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, selected }}
              accessibilityLabel={t(`report.reasons.${r}`)}
              onPress={() => setReason(r)}
              style={[
                styles.reason,
                selected
                  ? {
                      backgroundColor: colors.optionSelected,
                      borderColor: colors.optionSelectedBorder,
                      borderWidth: 2,
                    }
                  : {
                      backgroundColor: colors.option,
                      borderColor: colors.optionBorder,
                      borderWidth: 1,
                    },
              ]}
            >
              <View
                style={[
                  styles.radio,
                  { borderColor: selected ? colors.optionSelectedBorder : colors.radioOff },
                ]}
              >
                {selected ? (
                  <View style={[styles.dot, { backgroundColor: colors.optionSelectedBorder }]} />
                ) : null}
              </View>
              <Text style={[styles.reasonText, { color: colors.text }]}>
                {t(`report.reasons.${r}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextField
        testID="report-note"
        label={t('report.noteLabel')}
        placeholder={t('report.notePlaceholder')}
        value={note}
        onChangeText={setNote}
        maxLength={NOTE_MAX}
        multiline
      />
      <Text testID="report-count" style={[styles.count, { color: colors.textMuted }]}>
        {t('report.count', { n: note.length, max: NOTE_MAX })}
      </Text>

      {state.status === 'editing' && state.error ? (
        <Text
          testID="report-error"
          accessibilityRole="alert"
          style={[styles.error, { color: colors.danger, backgroundColor: colors.dangerBg }]}
        >
          {t(`report.errors.${state.error}`)}
        </Text>
      ) : null}

      <PrimaryButton
        testID="report-send"
        label={t('report.send')}
        onPress={() => void send()}
        disabled={!reason}
        loading={state.status === 'sending'}
      />
      <TextButton testID="report-cancel" label={t('report.cancel')} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  title: { fontSize: 20, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22 },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: radius.md,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  reasonText: { flex: 1, fontSize: 15 },
  count: { fontSize: 12, textAlign: 'right', marginTop: -space.sm },
  error: { fontSize: 14, padding: 12, borderRadius: radius.sm, overflow: 'hidden' },
});
