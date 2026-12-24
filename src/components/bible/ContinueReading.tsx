import { StyleSheet, View } from 'react-native';
import { CaretRightIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { Glowing } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { citationBookName } from '@/lib/bible-constants';
import type { BibleTranslation } from '@/lib/bible-db';
import type { BibleReadingPosition } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { labelReference } from '@/lib/bible-translations';

const POOL = 300;

/** The way back to where the reader stopped, with the words they stopped at. */
export function ContinueReading({ position, translation, onPress }: {
  position: Pick<BibleReadingPosition, 'bookId' | 'bookName' | 'chapter' | 'verse'>;
  translation: BibleTranslation;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const readingFont = useReadingFont();
  const { verses } = useBibleChapter({ bookId: position.bookId, chapter: position.chapter, translation, prefetch: false });
  const title = `${citationBookName(position.bookName)} ${position.chapter}`;
  const words = verses.find((verse) => verse.verse === (position.verse ?? 1))?.text;
  const label = labelReference(title, words ? translation : null);
  return (
    <PressScale
      onPress={onPress}
      testID="bible-continue"
      accessibilityRole="button"
      accessibilityLabel={`Continue reading ${label}`}
      style={[styles.card, { backgroundColor: colors.fillSubtle, borderColor: colors.border }]}
    >
      <View pointerEvents="none" style={styles.pool}>
        <LightPool width={POOL} height={POOL * 0.7} color={light} strength={Glowing.passage[mode]} />
      </View>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={0} style={[styles.title, { color: colors.text }]}>{label}</Text>
        <CaretRightIcon size={IconSize.md} color={colors.accent} weight={IconWeight.small} />
      </View>
      {/* Two lines are kept, so the page below doesn't move when the words come in. */}
      <Text maxFontSizeMultiplier={0} numberOfLines={2} style={[styles.words, { color: colors.textMuted, fontFamily: readingFont.body }]}>{words ?? '\n'}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing['5'], gap: Spacing['2'], borderRadius: Corner.card, borderWidth: Stroke.hair, overflow: 'hidden', marginBottom: Spacing['7'] },
  pool: { position: 'absolute', top: -POOL * 0.35, left: -POOL * 0.25 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['3'] },
  title: { ...Type.block.title['2xl'], flexShrink: 1 },
  words: { ...Type.read.text.base },
});
