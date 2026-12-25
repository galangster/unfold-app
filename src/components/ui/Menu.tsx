/**
 * Unfold Design System — Menu
 * A short list of things to do that opens beside the button it came from. For
 * more than a few, or for anything that needs a word of explanation, use
 * `ActionSheet`.
 */

import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { IconSize, IconWeight, Layer, Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { FloatingSurface } from './FloatingSurface';
import { PressFade } from './PressFade';
import { TapAway } from './TapAway';
import { renderIcon } from './utils';

export interface MenuItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onPress: () => void;
  /** It is on now, such as a favorite. */
  selected?: boolean;
  /** It takes something away. */
  destructive?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

interface MenuProps {
  items: MenuItem[];
  onClose: () => void;
  /** Where it opens, from the top left of the page it covers. */
  place: Pick<ViewStyle, 'top' | 'left' | 'right' | 'bottom' | 'width'>;
  closeLabel?: string;
  testID?: string;
  backdropTestID?: string;
}

export function Menu({ items, onClose, place, closeLabel = 'Close menu', testID, backdropTestID }: MenuProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  return (
    <View style={styles.page} pointerEvents="box-none" testID={testID}>
      <TapAway onPress={onClose} label={closeLabel} testID={backdropTestID} />
      <Animated.View entering={reducedMotion ? undefined : Arrive.quick()} onAccessibilityEscape={onClose} style={[styles.place, place]}>
        <FloatingSurface shape="menu" style={styles.surface}>
          {items.map((item, index) => (
            <React.Fragment key={item.key}>
              {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
              <PressFade
                onPress={item.onPress}
                testID={item.testID}
                accessible
                accessibilityRole="button"
                accessibilityLabel={item.accessibilityLabel ?? item.label}
                accessibilityHint={item.accessibilityHint}
                accessibilityState={item.selected === undefined ? undefined : { selected: item.selected }}
                style={styles.item}
              >
                {renderIcon(item.icon, {
                  size: IconSize.md,
                  color: item.destructive ? colors.error : item.selected ? colors.accent : colors.textMuted,
                  weight: item.selected ? IconWeight.on : IconWeight.base,
                })}
                <Text style={[styles.label, { color: item.destructive ? colors.error : colors.text }]}>{item.label}</Text>
              </PressFade>
            </React.Fragment>
          ))}
        </FloatingSurface>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: Layer.toast },
  place: { position: 'absolute' },
  surface: { paddingVertical: Spacing['1.5'] },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    minHeight: Size.touch,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[2],
  },
  label: { ...Type.line.text.sm, flexShrink: 1 },
  divider: { height: Stroke.hair, marginHorizontal: Spacing[4] },
});
