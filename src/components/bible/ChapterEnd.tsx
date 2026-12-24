import { StyleSheet, View } from 'react-native';
import { CaretRightIcon } from '@/components/icons';
import { WayBackRow } from '@/components/WayBackRow';
import { Kindled } from '@/components/light/Kindled';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { alpha } from '@/components/ui';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** The foot of a chapter: it is lit once it has been read, and the next one begins below it. */
export function ChapterEnd({ finished, bookDone, next, onNext }: {
  finished: boolean;
  /** The name of the book, where this chapter was its last one unread. */
  bookDone: string | null;
  next: { title: string; opening: string | null } | null;
  onNext: () => void;
}) {
  const { colors } = useTheme();
  // The bar at the foot of the tab already leads back to the reading it came from.
  const practiceReturn = useUnfoldStore((state) => state.scripturePracticeReturn);
  return (
    <View style={styles.end}>
      <View style={styles.mark}>
        <View style={[styles.waiting, { backgroundColor: alpha(colors.text, Tint.edge) }]} />
        <View style={styles.lit}><Kindled visible={finished} /></View>
      </View>
      {bookDone ? <Text maxFontSizeMultiplier={0} style={[styles.done, { color: colors.text }]}>You have read all of {bookDone}</Text> : null}
      {practiceReturn ? null : <WayBackRow />}
      {next ? (
        <PressScale
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel={`Continue to ${next.title}`}
          testID="bible-next-chapter"
          style={[styles.next, { borderColor: colors.border }]}
        >
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={0} style={[styles.title, { color: colors.text }]}>{next.title}</Text>
            {next.opening ? <Text maxFontSizeMultiplier={0} numberOfLines={2} style={[styles.opening, { color: colors.textMuted }]}>{next.opening}</Text> : null}
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.accent} weight={IconWeight.small} />
        </PressScale>
      ) : (
        <Text maxFontSizeMultiplier={0} style={[styles.done, { color: colors.textMuted }]}>The end</Text>
      )}
    </View>
  );
}

const MARK = 28;
const DOT = 6;

const styles = StyleSheet.create({
  end: { marginTop: Spacing['12'], gap: Spacing['8'] },
  mark: { height: MARK, alignItems: 'center', justifyContent: 'center' },
  waiting: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  lit: { position: 'absolute' },
  done: { ...Type.block.title.xl, textAlign: 'center' },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['4'],
    padding: Spacing['5'],
    borderWidth: Stroke.line,
    borderRadius: Corner.card,
  },
  words: { flex: 1, gap: Spacing['1.5'] },
  title: { ...Type.block.title.xl },
  opening: { ...Type.block.text.sm },
});
