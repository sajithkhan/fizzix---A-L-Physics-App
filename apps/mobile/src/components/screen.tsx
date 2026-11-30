import type { ComponentRef, ReactNode, Ref } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

/** Full-screen container: safe area, theme background, scrolls on small phones. */
export function Screen({
  children,
  testID,
  scrollRef,
  footer,
}: {
  children: ReactNode;
  testID?: string;
  /** Lets a form scroll to its first error. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /** Stays at the bottom while the content scrolls (the tab bar). */
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      testID={testID}
      style={[styles.root, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 40, paddingHorizontal: 24, paddingBottom: 32, gap: 24 },
});
