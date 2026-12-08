import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PrimaryButton } from '@/components/primary-button';
import { TextButton } from '@/components/text-button';
import { space, useTheme } from '@/theme';
import type { BuyState } from './use-subscribe';

/**
 * ST-44 · the Subscribe button and what happens after it: Play's sheet, confirming with the
 * server, a payment still pending, or what went wrong. Says nothing the server did not.
 */
export function SubscribeBox(props: {
  price: string;
  state: BuyState;
  onSubscribe(): void;
  onRetry(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { state } = props;
  const busy =
    state.status === 'checking' || state.status === 'buying' || state.status === 'confirming';
  const canBuy = state.status === 'ready';

  let message: string | null = null;
  let testID = 'premium-buy-note';
  switch (state.status) {
    case 'checking':
      message = t('premium.buy.checking');
      break;
    case 'unavailable':
      message = t('premium.buy.unavailable');
      testID = 'premium-buy-unavailable';
      break;
    case 'ready':
    case 'buying':
      message = t('premium.buy.note');
      break;
    case 'confirming':
      message = t('premium.buy.confirming');
      testID = 'premium-buy-confirming';
      break;
    case 'pending':
      message = t('premium.buy.pending');
      testID = 'premium-buy-pending';
      break;
    case 'done':
      message = null;
      break;
    case 'error':
      message = t(`premium.buy.errors.${state.error}`);
      testID = 'premium-buy-error';
      break;
  }

  return (
    <View style={styles.root}>
      <Text testID="premium-price" style={[styles.price, { color: colors.text }]}>
        {t('premium.price', { price: props.price })}
      </Text>
      <PrimaryButton
        testID="premium-subscribe"
        label={
          state.status === 'confirming' ? t('premium.buy.confirmingShort') : t('premium.subscribe')
        }
        disabled={!canBuy && !busy}
        loading={busy}
        onPress={props.onSubscribe}
      />
      {message ? (
        <Text
          testID={testID}
          accessibilityLiveRegion="polite"
          style={[
            styles.note,
            { color: state.status === 'error' ? colors.danger : colors.textMuted },
          ]}
        >
          {message}
        </Text>
      ) : null}
      {state.status === 'error' && state.error !== 'session_expired' ? (
        <View style={styles.center}>
          <TextButton
            testID="premium-buy-retry"
            label={t('states.retry')}
            onPress={props.onRetry}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  price: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  note: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  center: { alignItems: 'center' },
});
