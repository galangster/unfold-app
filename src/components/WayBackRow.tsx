import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { CaretRightIcon } from '@/components/icons';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils/alpha';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useWayBack } from '@/hooks/useWayBack';
import type { WayBack } from '@/lib/way-back';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { Type } from '@/constants/typography';

/**
 * An open reading applies a route's day once, and a swipe to another day does
 * not change the route. A new request makes it open the day the row names.
 */
function withDayRequest(href: WayBack['href']): Href {
  return typeof href === 'string' ? href : { ...href, params: { ...href.params, dayRequest: Date.now().toString(36) } } as Href;
}

/**
 * One quiet row that leads back to the day's reading from another tab. It
 * shows only while a reading waits, and leaves once the reader has read today.
 * `to` leads back to a reading the reader has just left instead, and `onUsed` tells that it did.
 */
export function WayBackRow({ style, to, onUsed }: { style?: StyleProp<ViewStyle>; to?: WayBack; onUsed?: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const waiting = useWayBack();
  const wayBack = to ?? waiting;
  if (!wayBack) return null;

  return (
    <PressFade
      testID="way-back-row"
      onPress={() => {
        Touch.tap();
        // `navigate` returns to a reading that is already open instead of stacking another.
        router.navigate(wayBack.kind === 'left' ? withDayRequest(wayBack.href) : wayBack.href);
        onUsed?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${wayBack.note}. ${wayBack.title}`}
      accessibilityHint={wayBack.action}
      style={[getSettingsCardStyle(colors), styles.row, style]}
    >
      <View style={[styles.halo, { backgroundColor: alpha(colors.accent, Tint.line) }]}>
        <View style={[styles.sun, { backgroundColor: colors.accent }]} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.note, { color: colors.textMuted }]}>{wayBack.note}</Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{wayBack.title}</Text>
      </View>
      <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.action,
    gap: Spacing['3'],
    // The settings card's gap to the next card. Here the page sets it.
    marginBottom: 0,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['4'],
  },
  halo: {
    width: Spacing['6'],
    height: Spacing['6'],
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sun: {
    width: Spacing['2.5'],
    height: Spacing['2.5'],
    borderRadius: Radius.full,
  },
  words: { flex: 1, gap: Spacing['0.5'] },
  note: {
    ...Type.block.text.footnote,
  },
  title: {
    ...Type.block.title.lg,
  },
});
