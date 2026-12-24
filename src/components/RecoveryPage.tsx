import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import type { ColorTheme } from '@/constants/colors';
import { Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Measure, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';

/**
 * The page of the two screens that show when the app itself has failed. It has
 * the look of `EmptyState`, drawn without the theme, light or motion those
 * screens may have lost.
 */
export function RecoveryPage({ colors, title, testID, children }: { colors: ColorTheme; title: string; testID: string; children: ReactNode }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.container} testID={testID}>
      <View style={styles.content}>
        <Text style={[styles.logo, { color: colors.accent }]}>Unfold</Text>
        <View style={[styles.mark, { backgroundColor: alpha(colors.accent, Tint.wash) }]}>
          <Text style={[styles.star, { color: colors.accent }]} accessibilityElementsHidden importantForAccessibility="no">✦</Text>
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        {children}
      </View>
    </ScrollView>
  );
}

/** A paragraph on it. */
export function RecoveryMessage({ color, testID, children }: { color: string; testID?: string; children: string }) {
  return <Text style={[styles.message, { color }]} testID={testID}>{children}</Text>;
}

const MARK = 64;

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing['6'],
  },
  content: {
    width: '100%',
    maxWidth: Measure.note,
    alignItems: 'center',
  },
  logo: {
    ...Type.line.title.xl,
    marginBottom: Spacing['8'],
    letterSpacing: Tracking.label,
  },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing['5'],
  },
  star: { ...Type.line.text.headline },
  title: {
    ...Type.block.title['2xl'],
    marginBottom: Spacing['2'],
    textAlign: 'center',
  },
  message: {
    ...Type.block.text.subhead,
    textAlign: 'center',
    marginBottom: Spacing['4'],
  },
});
