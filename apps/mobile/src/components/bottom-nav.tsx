import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme';

export type NavTab = 'home' | 'units' | 'settings';

const TABS: { tab: NavTab; path: '/home' | '/units' | '/settings' }[] = [
  { tab: 'home', path: '/home' },
  { tab: 'units', path: '/units' },
  { tab: 'settings', path: '/settings' },
];

/** Simple line icons drawn with views (no icon font or SVG library needed). */
function TabIcon({ tab, color, bg }: { tab: NavTab; color: string; bg: string }) {
  if (tab === 'settings') {
    // A gear: a ring with eight short teeth.
    return (
      <View style={styles.icon} importantForAccessibility="no-hide-descendants">
        <View style={styles.gear}>
          {[0, 45, 90, 135].map((deg) => (
            <View
              key={deg}
              style={[
                styles.tooth,
                { backgroundColor: color, transform: [{ rotate: `${deg}deg` }] },
              ]}
            />
          ))}
          <View style={[styles.ring, { borderColor: color, backgroundColor: bg }]} />
        </View>
      </View>
    );
  }
  if (tab === 'units') {
    return (
      <View style={styles.icon} importantForAccessibility="no-hide-descendants">
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.cell, { borderColor: color }]} />
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.icon} importantForAccessibility="no-hide-descendants">
      <View style={[styles.roof, { borderColor: color }]} />
      <View style={[styles.house, { borderColor: color }]} />
    </View>
  );
}

/**
 * The tab bar at the bottom of the main screens (design: Home, Units, Photo AI, Account).
 * ST-14 added Home and Units; Settings joined from staging feedback (2026-12-06); Photo AI
 * arrives with its story. Tabs swap the
 * screen in place, so Back never walks through every tab visited.
 */
export function BottomNav({ current }: { current: NavTab }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      testID="bottom-nav"
      accessibilityRole="tablist"
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.surfaceBorder },
      ]}
    >
      {TABS.map(({ tab, path }) => {
        const active = tab === current;
        const color = active ? colors.label : colors.textMuted;
        return (
          <Pressable
            key={tab}
            testID={`nav-${tab}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(`nav.${tab}`)}
            onPress={() => {
              if (!active) router.replace(path);
            }}
            style={styles.item}
          >
            <TabIcon tab={tab} color={color} bg={colors.surface} />
            <Text style={[styles.label, { color }, active && styles.activeLabel]}>
              {t(`nav.${tab}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, height: 64 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 },
  icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'flex-end' },
  grid: { width: 18, height: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginBottom: 2 },
  cell: { width: 8, height: 8, borderWidth: 1.6, borderRadius: 1 },
  roof: {
    position: 'absolute',
    top: 3,
    width: 12,
    height: 12,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  gear: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  tooth: { position: 'absolute', width: 4, height: 20, borderRadius: 1 },
  ring: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
  },
  house: { width: 14, height: 9, borderWidth: 2, borderTopWidth: 0, marginBottom: 2 },
  label: { fontSize: 12 },
  activeLabel: { fontWeight: '700' },
});
