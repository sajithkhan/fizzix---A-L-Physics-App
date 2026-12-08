import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { analytics } from '@/lib/analytics';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-45 · "No card? Pay with your mobile balance" and a 3-step "How do I pay with a reload?"
 * help under Subscribe. The app has no payment form of its own: Google Play's sheet shows the
 * methods that work on the phone (card, or mobile billing on supported networks). Network
 * names come from app_config.payment_carriers; the amount is the server's price.
 */
export function PayHelp(props: { carriers: string[]; amount: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const { carriers, amount } = props;

  const toggle = () => {
    if (!open) analytics.track('pay_help_opened', {});
    setOpen(!open);
  };

  const steps = [
    t('premium.pay.steps.1', { amount }),
    carriers[0] ? t('premium.pay.steps.2', { carrier: carriers[0] }) : t('premium.pay.steps.2Any'),
    t('premium.pay.steps.3'),
  ];

  return (
    <View
      testID="pay-help"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <Text testID="pay-help-no-card" style={[styles.lead, { color: colors.text }]}>
        {carriers.length
          ? t('premium.pay.noCard', { carriers: carriers.join(', ') })
          : t('premium.pay.noCardAny')}
      </Text>
      <Pressable
        testID="pay-help-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={styles.toggle}
        hitSlop={8}
      >
        <Text style={[styles.toggleText, { color: colors.primary }]}>{t('premium.pay.howTo')}</Text>
        <Text style={[styles.toggleText, { color: colors.primary }]}>{open ? '−' : '+'}</Text>
      </Pressable>
      {open ? (
        <View testID="pay-help-steps" style={styles.steps}>
          {steps.map((text, i) => (
            <View
              key={i}
              testID={`pay-help-step-${i + 1}`}
              style={styles.step}
              accessible
              accessibilityLabel={`${t('premium.pay.steps_label', { n: i + 1 })}: ${text}`}
            >
              <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                <Text style={[styles.badgeText, { color: colors.onPrimary }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.stepText, { color: colors.text }]}>{text}</Text>
            </View>
          ))}
          {(['sim', 'dualSim', 'parent'] as const).map((note) => (
            <Text
              key={note}
              testID={`pay-help-note-${note}`}
              style={[styles.note, { color: colors.textMuted }]}
            >
              {t(`premium.pay.notes.${note}`)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  lead: { fontSize: 14, lineHeight: 21 },
  toggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  toggleText: { fontSize: 14, fontWeight: '700' },
  steps: { gap: space.md },
  step: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 14, lineHeight: 21 },
  note: { fontSize: 13, lineHeight: 19 },
});
