import { useCallback, useRef, type ComponentRef } from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

type ScrollViewRef = ComponentRef<typeof ScrollView>;

/** The first field, in screen order, that has an error. */
export function firstErrorField<F extends string>(
  order: readonly F[],
  errors: Partial<Record<F, unknown>>,
): F | null {
  return order.find((field) => Boolean(errors[field])) ?? null;
}

/**
 * For long forms inside <Screen>: remembers where each field sits and scrolls the first
 * field with an error into view, so a student who taps the button at the bottom sees what
 * to fix. Wrap each field in a View with `onLayout={layout('name')}`.
 */
export function useScrollToField<F extends string>() {
  const ref = useRef<ScrollViewRef>(null);
  const positions = useRef<Partial<Record<F, number>>>({});

  const layout = useCallback(
    (field: F) => (event: LayoutChangeEvent) => {
      positions.current[field] = event.nativeEvent.layout.y;
    },
    [],
  );

  const scrollToFirstError = useCallback(
    (order: readonly F[], errors: Partial<Record<F, unknown>>): F | null => {
      const field = firstErrorField(order, errors);
      const y = field ? positions.current[field] : undefined;
      if (y !== undefined) ref.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
      return field;
    },
    [],
  );

  return { ref, layout, scrollToFirstError };
}
