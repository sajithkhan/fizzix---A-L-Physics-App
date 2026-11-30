import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, useTheme } from '@/theme';

/** A short themed explanation over the screen with one "OK" button (e.g. how the streak works). */
export function InfoDialog(props: {
  testID: string;
  visible: boolean;
  title: string;
  body: string;
  okLabel: string;
  onClose(): void;
}) {
  const { colors } = useTheme();
  const { testID, visible, title, body, okLabel, onClose } = props;
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
          <Pressable
            testID={`${testID}-ok`}
            accessibilityRole="button"
            onPress={onClose}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{okLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: space.xl,
  },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.xl, gap: space.md },
  title: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 22 },
  button: {
    minHeight: 48,
    marginTop: space.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700' },
});
