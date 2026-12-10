import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { TextButton } from '@/components/text-button';
import { analytics } from '@/lib/analytics';
import { space, useTheme } from '@/theme';
import { restorePurchases, type RestoreResult } from './restore';

/**
 * ST-51 · "Restore purchase": re-checks with Google Play when something looks wrong (e.g. a
 * new phone and Premium not showing). Says plainly what it found. On success the caller
 * reloads the plan from the server.
 */
export function RestoreButton(props: { testID: string; onRestored(): void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RestoreResult | null>(null);

  const restore = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    analytics.track('restore_started', {});
    const outcome = await restorePurchases();
    analytics.track('restore_finished', { result: outcome });
    setBusy(false);
    setResult(outcome);
    if (outcome === 'restored') props.onRestored();
  };

  return (
    <View style={styles.root}>
      <TextButton
        testID={props.testID}
        label={busy ? t('restore.busy') : t('restore.button')}
        disabled={busy}
        onPress={() => void restore()}
      />
      {result ? (
        <Text
          testID={`${props.testID}-result`}
          accessibilityLiveRegion="polite"
          style={[
            styles.result,
            { color: result === 'restored' ? colors.correctText : colors.textMuted },
          ]}
        >
          {t(`restore.result.${result}`)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.xs },
  result: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
