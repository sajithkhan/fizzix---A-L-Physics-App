import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { passwordChecks } from '@fizzix/shared';
import { useTheme } from '@/theme';

/**
 * Live password rules under a new-password field: "8+ characters · a letter · a number".
 * Each turns green with a tick as it is met, so the student sees what is missing while
 * typing, not only after pressing the button. After a failed submit, unmet rules show red.
 */
export function PasswordRules({
  password,
  testID,
  showErrors = false,
}: {
  password: string;
  testID: string;
  showErrors?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const checks = passwordChecks(password);
  const rules = [
    { key: 'length', ok: checks.length, label: t('password.rules.length') },
    { key: 'letter', ok: checks.letter, label: t('password.rules.letter') },
    { key: 'digit', ok: checks.digit, label: t('password.rules.digit') },
  ] as const;
  const summary = rules
    .map((r) => t(r.ok ? 'password.rules.met' : 'password.rules.missing', { rule: r.label }))
    .join(', ');
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={summary}
      accessibilityLiveRegion="polite"
      style={styles.row}
    >
      {rules.map((r) => (
        <Text
          key={r.key}
          testID={`${testID}-${r.key}`}
          accessibilityState={{ checked: r.ok }}
          style={[
            styles.rule,
            {
              color: r.ok ? colors.success : showErrors ? colors.danger : colors.textMuted,
              fontWeight: r.ok ? '700' : '400',
            },
          ]}
        >
          {`${r.ok ? '✓' : '•'} ${r.label}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  rule: { fontSize: 12, lineHeight: 18 },
});
