import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import * as Haptics from 'expo-haptics';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';

export type SegmentTab<T extends string> = { id: T; label: string; /** How many it holds. */ count?: number };

interface SegmentTabsProps<T extends string> {
  tabs: readonly SegmentTab<T>[];
  value: T;
  onChange: (id: T) => void;
  testID?: string;
  /** `false` when the row around it already keeps the page's margin. */
  inset?: boolean;
  /** `false` when `onChange` plays its own. */
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Text stops growing here inside the tabs' own measurement. */
const MAX_MEASURED_SCALE = 1.8;
/** Room for the longest label, in average letters. */
const LABEL_LETTERS = 11;
const LETTER_WIDTH = 0.58;

/**
 * Tabs on a hairline rule. The accent line under the selected one slides to the
 * next. At large text sizes the tabs stack, each with its own line.
 */
function SegmentTabsRow<T extends string>({ tabs, value, onChange, testID, inset = true, haptic = true, style }: SegmentTabsProps<T>) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === value));
  const tabWidth = width / tabs.length;
  const labelWidth = Math.ceil(FontSize.sm * Math.min(fontScale, MAX_MEASURED_SCALE) * LETTER_WIDTH * LABEL_LETTERS) + Spacing['4'];
  const stacked = width > 0 && tabWidth < labelWidth;

  const lineX = useSharedValue(0);
  const placed = useRef({ index: activeIndex, tabWidth: 0 });
  useEffect(() => {
    if (tabWidth <= 0) return;
    // A new width puts the line in place; only a new tab moves it.
    const moves = placed.current.index !== activeIndex && placed.current.tabWidth === tabWidth && !reducedMotion;
    placed.current = { index: activeIndex, tabWidth };
    lineX.value = moves
      ? withTiming(activeIndex * tabWidth, { duration: Duration.normal, easing: Ease.out })
      : activeIndex * tabWidth;
  }, [activeIndex, lineX, reducedMotion, tabWidth]);
  const lineStyle = useAnimatedStyle(() => ({ width: tabWidth, transform: [{ translateX: lineX.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      testID={testID}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.row, inset && styles.inset, stacked && styles.rowStacked, { borderBottomColor: colors.border }, style]}
    >
      {tabWidth > 0 && !stacked && <Animated.View style={[styles.line, { backgroundColor: colors.accent }, lineStyle]} />}
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => {
              if (selected) return;
              if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onChange(tab.id);
            }}
            activeOpacity={PressOpacity.default}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label} tab, ${tab.count === undefined ? '' : `${tab.count} ${tab.count === 1 ? 'item' : 'items'}, `}${index + 1} of ${tabs.length}`}
            style={[styles.tab, stacked && styles.tabStacked, stacked && { borderBottomColor: selected ? colors.accent : 'transparent' }]}
          >
            <Text numberOfLines={2} style={[styles.label, { color: selected ? colors.text : colors.textMuted }]}>
              {tab.label}
              {tab.count === undefined ? null : <Text style={{ color: colors.textMuted }}>{`  ${tab.count}`}</Text>}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export const SegmentTabs = memo(SegmentTabsRow) as typeof SegmentTabsRow;

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inset: { marginHorizontal: Spacing['4'] },
  rowStacked: { flexDirection: 'column' },
  line: { position: 'absolute', bottom: 0, left: 0, height: 2, borderRadius: Radius.full },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['2'],
  },
  tabStacked: { flex: 0, alignItems: 'flex-start', paddingVertical: Spacing['2'], borderBottomWidth: 2 },
  label: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    letterSpacing: Tracking.wide,
    textAlign: 'center',
  },
});
