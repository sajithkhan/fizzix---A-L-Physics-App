import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, space, useTheme } from '@/theme';

/**
 * AD-03 · one picture of a question (its diagram, or a picture option), as cut from the
 * paper: black on a light card in both themes, as wide as it may be, at its own shape.
 * If it fails to draw, a short note takes its place.
 */
export function QuestionPicture(props: {
  testID: string;
  uri: string;
  accessibilityLabel: string;
  /** Option pictures are smaller than the question's diagram. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [aspect, setAspect] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <Text testID={`${props.testID}-error`} style={[styles.note, { color: colors.textMuted }]}>
        {t('practice.pictureFailed')}
      </Text>
    );
  }
  return (
    <View
      style={[
        styles.frame,
        props.compact && styles.compact,
        { backgroundColor: colors.pictureBg, borderColor: colors.surfaceBorder },
      ]}
    >
      <Image
        testID={props.testID}
        accessible
        accessibilityRole="image"
        accessibilityLabel={props.accessibilityLabel}
        source={{ uri: props.uri }}
        resizeMode="contain"
        onLoad={(e) => {
          const { width, height } = e.nativeEvent.source ?? {};
          if (width && height) setAspect(width / height);
        }}
        onError={() => setFailed(true)}
        style={[styles.image, { aspectRatio: aspect ?? (props.compact ? 2 : 4 / 3) }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.sm,
    overflow: 'hidden',
  },
  compact: { padding: space.xs },
  image: { width: '100%', maxHeight: 360 },
  note: { fontSize: 13, fontStyle: 'italic' },
});
