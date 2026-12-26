import { memo } from 'react';
import { AccessibilityInfo, findNodeHandle, StyleSheet, View, type Text as NativeText } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { PlusIcon } from '@/components/icons';
import type { wordsView } from '@/components/light/prayer-wall-view';
import { share } from '@/components/light/sunrise';
import { IconSize, IconWeight, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { FADES, type WallLayout } from '@/lib/prayer-wall';
import type { Prayer } from '@/lib/prayers';
import { useTheme } from '@/lib/theme';

/** Takes a screen reader along, since what it stood on is gone. */
export const readerGoesTo = (part: View | NativeText | null) => {
  const handle = part && findNodeHandle(part);
  if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
};

/** What stands in a cell: a prayer, or the empty niche where one can be lit. */
export type Cell = Prayer | null;

/**
 * The words under one row of niches. They hang in the page and follow the same
 * numbers the drawing does, so a lamp and its words never come apart on the way.
 */
export const RowWords = memo(function RowWords({ cells, row, layout, view }: { cells: readonly Cell[]; row: number; layout: WallLayout; view: SharedValue<ReturnType<typeof wordsView>> }) {
  const { colors } = useTheme();
  const { cell, top, height } = layout;
  const y = row * cell.height + layout.words;
  const style = useAnimatedStyle(() => {
    const at = top + y * view.value.grown + view.value.y;
    return { opacity: share(at, top + FADES.words.head[0], top + FADES.words.head[1]) * (1 - share(at + Spacing['10'], height - FADES.words.foot[0], height - FADES.words.foot[1])) };
  });
  return (
    <Animated.View style={[styles.row, { top: y, left: layout.left }, style]}>
      {cells.map((prayer, i) => (
        <View key={prayer?.key ?? `empty-${i}`} style={[styles.cell, { width: cell.width }]}>
          {prayer ? null : (
            <View style={[styles.plus, { height: layout.words, top: -layout.words }]}>
              <PlusIcon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
            </View>
          )}
          <Text numberOfLines={2} style={[layout.wide ? styles.large : styles.words, { color: prayer?.isAnswered ? colors.accent : prayer ? colors.text : colors.textMuted }]}>
            {prayer ? prayer.text.trim() : 'Light one'}
          </Text>
        </View>
      ))}
    </Animated.View>
  );
});

/** What a finger and a screen reader find in that row. */
export const RowTouches = memo(function RowTouches({ cells, row, layout, returnsTo, onReturned, onOpen, onLight }: { cells: readonly Cell[]; row: number; layout: WallLayout; /** The prayer that was just left. A screen reader goes back to its lamp. */ returnsTo?: string; onReturned: () => void; onOpen: (key: string) => void; onLight: () => void }) {
  const { cell } = layout;
  return (
    <View style={[styles.row, { top: row * cell.height, left: layout.left, height: cell.height }]}>
      {cells.map((prayer, i) => (
        <PressFade
          key={prayer?.key ?? `empty-${i}`}
          ref={prayer && prayer.key === returnsTo ? (part) => {
            // Once: a row that scrolls out and in again must not call the reader back.
            if (!part) return;
            readerGoesTo(part);
            onReturned();
          } : undefined}
          testID={prayer ? 'prayer-niche' : 'empty-niche'}
          onPress={() => (prayer ? onOpen(prayer.key) : onLight())}
          accessibilityRole="button"
          accessibilityLabel={prayer ? `${prayer.text.trim()}. ${prayer.isAnswered ? 'Answered' : 'Waiting'}` : 'Write a prayer'}
          style={[styles.touch, { width: cell.width }]}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { position: 'absolute', flexDirection: 'row' },
  cell: { paddingHorizontal: Spacing['1.5'] },
  touch: { height: '100%' },
  words: { ...Type.block.title.subhead, textAlign: 'center' },
  large: { ...Type.block.title.lg, textAlign: 'center' },
  plus: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', paddingTop: Spacing['6'] },
});
