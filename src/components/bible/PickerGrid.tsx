import { memo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { selectedAccentSurface } from '@/constants/contrast';
import { FontFamily } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { BOOK_BY_ID } from '@/lib/bible-constants';
import { pickCell, pickName, type PickGrid } from '@/lib/place-picker';
import { useTheme } from '@/lib/theme';

const NONE: ReadonlySet<number> = new Set();
const ACTIVATE = Platform.OS === 'android' ? [{ name: 'activate' }] : [];

/**
 * The books, chapters or verses to choose from. It only draws them: the finger is
 * followed by the picker around it. A screen reader chooses them here, one by one.
 */
export const PickerGrid = memo(function PickerGrid({ grid, of, current, read = NONE, names, reachable, onChoose, onVerses }: {
  grid: PickGrid;
  of: 'Book' | 'Chapter' | 'Verse';
  /** The number of the one the reader is in. */
  current?: number;
  /** Chapters that have been read. They are lit. */
  read?: ReadonlySet<number>;
  /** How large the names of the books are. */
  names: keyof typeof NAMES;
  /** It is on screen and stays there. */
  reachable: boolean;
  onChoose: (index: number) => void;
  /** Goes on to the verses of a chapter, which a finger does by staying on it. */
  onVerses?: (index: number) => void;
}) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const isBooks = of === 'Book';
  const testament = isBooks ? pickCell(grid, grid.breakAt).y - grid.cellHeight * 0.225 : 0;
  return (
    <Animated.View entering={entering(Arrive.quick())} exiting={exiting(Leave.quick())} style={StyleSheet.absoluteFill}>
      {isBooks ? <View style={[styles.between, { top: testament, left: grid.x + Spacing['2'], right: grid.x + Spacing['2'], backgroundColor: colors.border }]} /> : null}
      {Array.from({ length: grid.count }, (_, index) => {
        const number = index + 1;
        const { x, y, width, height } = pickCell(grid, index);
        const isCurrent = number === current;
        const isRead = read.has(number);
        const name = isBooks ? BOOK_BY_ID[number]?.name : `${of} ${number}`;
        return (
          <View
            key={number}
            accessible={reachable}
            accessibilityRole="button"
            accessibilityState={{ selected: isCurrent }}
            accessibilityLabel={`${name}${isCurrent ? `, current ${of.toLowerCase()}` : ''}${isRead ? ', read' : ''}`}
            accessibilityActions={onVerses ? [...ACTIVATE, { name: 'verses', label: 'Choose a verse' }] : ACTIVATE}
            onAccessibilityTap={() => onChoose(index)}
            onAccessibilityAction={({ nativeEvent }) => (nativeEvent.actionName === 'verses' ? onVerses?.(index) : onChoose(index))}
            style={[styles.cell, { left: x, top: y, width, height }]}
          >
            {isRead || isCurrent ? (
              <View
                style={[styles.mark, {
                  backgroundColor: isRead || isBooks ? selectedAccentSurface(colors.accent) : undefined,
                  borderColor: isCurrent ? colors.accent : 'transparent',
                }]}
              />
            ) : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={TextCap.label}
              style={[
                isBooks ? NAMES[names] : styles.number,
                { color: isCurrent || isRead ? colors.accent : colors.text },
                isBooks && isCurrent && styles.currentName,
              ]}
            >
              {isBooks ? pickName(number) : number}
            </Text>
          </View>
        );
      })}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  between: { position: 'absolute', height: Stroke.hair },
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing['0.5'] },
  mark: {
    position: 'absolute', top: Spacing.px, bottom: Spacing.px, left: Spacing['0.5'], right: Spacing['0.5'],
    borderRadius: Corner.row, borderWidth: Stroke.line,
  },
  small: { ...Type.line.text.footnote, textAlign: 'center' },
  usual: { ...Type.line.text.sm, textAlign: 'center' },
  large: { ...Type.line.text.base, textAlign: 'center' },
  currentName: { fontFamily: FontFamily.uiMedium },
  number: { ...Type.line.title.xl, textAlign: 'center' },
});

const NAMES = { small: styles.small, usual: styles.usual, large: styles.large };
