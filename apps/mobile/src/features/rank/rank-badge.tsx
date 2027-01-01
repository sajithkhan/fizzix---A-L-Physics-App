import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { RankBadge as Badge } from '@fizzix/shared';
import { useTheme } from '@/theme';

/** ST-63 · my rank as a small badge: the rank's colour and its name. */
export function RankBadge(props: { rank: Badge; testID: string; onPrimary?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      testID={props.testID}
      accessible
      accessibilityLabel={t('rank.badgeA11y', { name: props.rank.name })}
      style={styles.row}
    >
      <View style={[styles.mark, { backgroundColor: props.rank.colour }]} />
      <Text style={[styles.name, { color: props.onPrimary ? colors.onPrimary : colors.text }]}>
        {props.rank.name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mark: { width: 14, height: 14, borderRadius: 4 },
  name: { fontSize: 14, fontWeight: '700' },
});
