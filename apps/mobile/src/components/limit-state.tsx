import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { freeResetLabel } from '@/lib/reset-date';
import { PrimaryButton } from './primary-button';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-59 / ST-43 · free limit reached / Premium needed. Says what the free plan allows, when
 * it renews (the 1st of next month, Sri Lanka time, the same rule the server uses) and that
 * other units still have theirs, and offers Premium.
 */
export function LimitState(props: {
  testID: string;
  kind: 'free_limit' | 'premium_required';
  /** Free questions a month in each unit, e.g. 5 (from app_config on the server). */
  limit?: number;
  /** The unit whose questions are used up. */
  unitName?: string;
  now?: Date;
  /** Opens Premium. Left out: no button, and no Premium line. */
  onUpgrade?(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { testID, kind, limit, unitName, now, onUpgrade } = props;
  return (
    <View
      testID={testID}
      style={[styles.root, { backgroundColor: colors.surface, borderColor: colors.warning }]}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t(`states.${kind}.title`)}
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        {kind === 'free_limit'
          ? t(onUpgrade ? 'states.free_limit.body' : 'states.free_limit.bodyWait', {
              limit: limit ?? 0,
              unit: unitName || t('states.free_limit.thisUnit'),
              date: freeResetLabel(t, now),
            })
          : t('states.premium_required.body')}
      </Text>
      {onUpgrade ? (
        <PrimaryButton
          testID={`${testID}-upgrade`}
          label={t('states.upgrade')}
          onPress={onUpgrade}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderWidth: 1, borderRadius: radius.card, padding: space.xl, gap: space.md },
  title: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 22 },
});
