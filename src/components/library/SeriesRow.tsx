import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { DotsThreeIcon } from '@/components/icons';
import { SeriesPicture } from '@/components/light/SeriesPicture';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { IconSize, Page, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { firstReadingLabel } from '@/lib/bookshelf';
import type { LibrarySeries } from '@/lib/library-sky';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';

const PICTURE = 72;

/** One series in the library's list: its picture, its name and how far it was read. */
export const SeriesRow = memo(function SeriesRow({ item, onOpen, onOptions }: {
  item: LibrarySeries;
  onOpen: (item: LibrarySeries) => void;
  onOptions: (item: LibrarySeries) => void;
}) {
  const { colors } = useTheme();
  const { series, figure, kept, state, drew } = item;
  const title = smartQuotes(series.title);
  const lines = [firstReadingLabel(series), state].filter(Boolean).join(' · ');
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <PressFade
        activeOpacity={PressOpacity.soft}
        onPress={() => onOpen(item)}
        onLongPress={() => onOptions(item)}
        accessibilityRole="button"
        accessibilityLabel={[title, lines, drew].filter(Boolean).join(', ')}
        accessibilityHint="Opens the series"
        testID={`library-row-${series.id}`}
        style={styles.open}
      >
        <SeriesPicture figure={figure} width={PICTURE} kept={kept} next={item.current ? kept.indexOf(false) : undefined} />
        <View style={styles.words}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.state, { color: item.current ? colors.accent : colors.textMuted }]}>{lines}</Text>
        </View>
      </PressFade>
      <PressFade onPress={() => onOptions(item)} accessibilityRole="button" accessibilityLabel={`Options for ${title}`} style={styles.options}>
        <DotsThreeIcon size={IconSize['2xl']} color={colors.textMuted} />
      </PressFade>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginHorizontal: Page.gutter, borderBottomWidth: Stroke.hair },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], paddingVertical: Spacing['3'] },
  words: { flex: 1, minWidth: 0, gap: Spacing['1'] },
  title: { ...Type.block.title.lg },
  state: { ...Type.block.text.footnote },
  options: { minWidth: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
});
