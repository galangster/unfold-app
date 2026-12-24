import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { alpha } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { selectedAccentSurface } from '@/constants/contrast';
import { FontFamily } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

const GAP = Spacing['1.5'];
const MOST_COLUMNS = 10;
const NONE: ReadonlySet<number> = new Set();

/** The chapters of a book, or the verses of a chapter. Chapters that have been read are lit. */
export function NumberGrid({ count, of, current, read = NONE, onSelect }: {
  count: number;
  of: 'Chapter' | 'Verse';
  current?: number;
  read?: ReadonlySet<number>;
  onSelect: (number: number) => void;
}) {
  const { colors } = useTheme();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const width = measured || windowWidth - Spacing['12'];
  const columns = Math.max(3, Math.min(MOST_COLUMNS, Math.floor((width + GAP) / (Size.large * Math.max(1, fontScale) + GAP))));
  // Rounded down, so the last cell of a row never wraps.
  const cell = Math.floor((width - GAP * (columns - 1)) / columns);
  return (
    <View style={styles.grid} onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}>
      {Array.from({ length: count }, (_, index) => index + 1).map((number) => {
        const isCurrent = number === current;
        const isRead = read.has(number);
        return (
          <PressScale
            key={number}
            onPress={() => onSelect(number)}
            accessibilityRole="button"
            accessibilityState={{ selected: isCurrent }}
            accessibilityLabel={`${of} ${number}${isCurrent ? `, current ${of.toLowerCase()}` : ''}${isRead ? ', read' : ''}`}
            style={[
              styles.cell,
              {
                width: cell,
                backgroundColor: isRead ? selectedAccentSurface(colors.accent) : alpha(colors.text, Tint.whisper),
                borderColor: isCurrent ? colors.accent : 'transparent',
              },
            ]}
          >
            <Text maxFontSizeMultiplier={0} style={[styles.number, { color: isRead || isCurrent ? colors.accent : colors.text }, isCurrent && styles.current]}>{number}</Text>
          </PressScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  cell: { minHeight: Size.large, borderRadius: Corner.row, borderWidth: Stroke.strong, alignItems: 'center', justifyContent: 'center' },
  number: { ...Type.line.text.subhead },
  current: { fontFamily: FontFamily.uiSemiBold },
});
