import { memo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { pointerStyle } from './utils/pointer';
import { AppText as Text } from '@/components/ui/AppText';
import { TravelingLine } from '@/components/light/TravelingLine';
import { FontSize, Tracking } from '@/constants/fonts';
import { Spacing, PressOpacity, Size, Stroke } from '@/constants/spacing';
import { Type, TextCap } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';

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
  /** What is being chosen, for a screen reader, where the labels alone don't say. */
  name?: string;
  /** Letters in the longest label, when all are short, so they stand side by side at larger text too. */
  longest?: number;
  style?: StyleProp<ViewStyle>;
}

/** Text stops growing here inside the tabs' own measurement. */
const MAX_MEASURED_SCALE = TextCap.app;
/** Room for the longest label, in average letters. */
const LABEL_LETTERS = 11;
const LETTER_WIDTH = 0.58;
/** How far the light rises from the line. */
const CAST = 30;

/**
 * Tabs on a hairline rule. The accent line under the selected one slides to the
 * next. At large text sizes the tabs stack, each with its own line.
 */
function SegmentTabsRow<T extends string>({ tabs, value, onChange, testID, inset = true, haptic = true, longest = LABEL_LETTERS, name, style }: SegmentTabsProps<T>) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === value));
  const tabWidth = width / tabs.length;
  const labelWidth = Math.ceil(FontSize.sm * Math.min(fontScale, MAX_MEASURED_SCALE) * LETTER_WIDTH * longest) + Spacing['4'];
  const stacked = width > 0 && tabWidth < labelWidth;


  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={name}
      testID={testID}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.row, inset && styles.inset, stacked && styles.rowStacked, { borderBottomColor: colors.border }, style]}
    >
      {tabWidth > 0 && !stacked && <TravelingLine x={activeIndex * tabWidth} width={tabWidth} reach={CAST} casts="up" color={colors.accent} />}
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => {
              if (selected) return;
              if (haptic) Touch.select();
              onChange(tab.id);
            }}
            activeOpacity={PressOpacity.default}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}${name ? `, ${name}` : ''} tab, ${tab.count === undefined ? '' : `${tab.count} ${tab.count === 1 ? 'item' : 'items'}, `}${index + 1} of ${tabs.length}`}
            style={[pointerStyle(), styles.tab, stacked && styles.tabStacked, stacked && { borderBottomColor: selected ? colors.accent : 'transparent' }]}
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
    minHeight: Size.touch,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: Stroke.hair,
  },
  inset: { marginHorizontal: Spacing['4'] },
  rowStacked: { flexDirection: 'column' },
  tab: {
    flex: 1,
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['2'],
  },
  tabStacked: { flex: 0, alignItems: 'flex-start', paddingVertical: Spacing['2'], borderBottomWidth: Stroke.ring },
  label: {
    ...Type.line.medium.sm,
    letterSpacing: Tracking.wide,
    textAlign: 'center',
  },
});
