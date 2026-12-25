import { StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PictureChoice, PictureChoices } from '@/components/appearance/PictureChoice';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { DEVICE_WORD } from '@/lib/device-word';
import { hasReadingPagesChoice, windowHold, type ReadingPages, type WindowHold } from '@/lib/reading-pages';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const CHOICES: Record<WindowHold, { value: ReadingPages; label: string }[]> = {
  upright: [
    { value: 'one', label: 'One page' },
    { value: 'reading-first', label: 'Reading on top' },
    { value: 'reading-second', label: 'Reading below' },
  ],
  sideways: [
    { value: 'one', label: 'One page' },
    { value: 'reading-first', label: 'Reading on the left' },
    { value: 'reading-second', label: 'Reading on the right' },
  ],
};

const HOLD_NOTE: Record<WindowHold, string> = {
  upright: `For your ${DEVICE_WORD} held upright. Sideways has its own choice.`,
  sideways: `For your ${DEVICE_WORD} held sideways. Upright has its own choice.`,
};

const NOTHING_BESIDE = 'This reading has no reflection to set beside it, so it stays one page. Your choice is kept for other days.';

/** How long each line of the small page is. */
const WORDS = ['100%', '92%', '97%', '64%'] as const;

/**
 * One page or two, and the side the reading is on, each drawn as the window it
 * gives. It shows only where there is room for two, and changes the way the
 * device is held now.
 */
export function ReadingPagesControl({ hasReflection = true }: {
  /** False on a day that asks nothing, which is one page upright whatever is chosen. */
  hasReflection?: boolean;
}) {
  const { colors } = useTheme();
  const layout = useAdaptiveLayout();
  const hold = windowHold(layout);
  const chosen = useUnfoldStore((state) => state.readingPages[hold]);
  const setReadingPages = useUnfoldStore((state) => state.setReadingPages);
  if (!hasReadingPagesChoice(layout)) return null;

  return (
    <View style={styles.group} testID="reading-pages-control">
      <Text style={[styles.label, { color: colors.text }]}>Pages</Text>
      <PictureChoices>
        {CHOICES[hold].map(({ value, label }) => (
          <PictureChoice
            key={value}
            label={label}
            chosen={value === chosen}
            onPress={() => setReadingPages(hold, value)}
            testID={`reading-pages-${value}`}
            frame={[styles[hold], { backgroundColor: colors.background }]}
          >
            <SmallPages hold={hold} pages={value} />
          </PictureChoice>
        ))}
      </PictureChoices>
      <Text style={[styles.note, { color: colors.textMuted }]}>{!hasReflection && hold === 'upright' ? NOTHING_BESIDE : HOLD_NOTE[hold]}</Text>
    </View>
  );
}

/** The window in small: the reading as lines of words, and the reflection as a line to write on. */
function SmallPages({ hold, pages }: { hold: WindowHold; pages: ReadingPages }) {
  const { colors } = useTheme();
  const reading = (
    <View key="reading" style={styles.page}>
      {(pages === 'one' && hold === 'upright' ? [...WORDS, ...WORDS] : WORDS).map((width, index) => (
        <View key={index} style={[styles.words, { width, backgroundColor: colors.textMuted }]} />
      ))}
    </View>
  );
  if (pages === 'one') return <View style={hold === 'sideways' ? styles.alone : styles.whole}>{reading}</View>;
  const across = hold === 'sideways';
  const reflection = (
    <View key="reflection" style={styles.page}>
      <View style={[styles.words, styles.question, { backgroundColor: colors.accent }]} />
      <View style={[styles.rule, { backgroundColor: colors.borderStrong }]} />
    </View>
  );
  const spine = <View key="spine" style={[across ? styles.spineDown : styles.spineAcross, { backgroundColor: colors.border }]} />;
  return (
    <View style={[styles.whole, across ? styles.across : null]}>
      {pages === 'reading-first' ? [reading, spine, reflection] : [reflection, spine, reading]}
    </View>
  );
}

// An iPad or an open folding phone in small. The two are the same window turned.
const LONG = 88;
const SHORT = 64;
const frame = (width: number, height: number): ViewStyle => ({ width, height, alignSelf: 'center' });

const styles = StyleSheet.create({
  group: { gap: Spacing['2'] },
  label: { ...Type.line.medium.sm },
  upright: frame(SHORT, LONG),
  sideways: frame(LONG, SHORT),
  whole: { flex: 1 },
  alone: { flex: 1, width: '64%', alignSelf: 'center' },
  across: { flexDirection: 'row' },
  page: { flex: 1, justifyContent: 'center', gap: Spacing['1'], paddingHorizontal: Spacing['2'] },
  words: { height: Stroke.ring, borderRadius: Radius.full },
  question: { width: '70%' },
  rule: { height: Stroke.line, marginTop: Spacing['1.5'] },
  spineDown: { width: Stroke.line, height: '100%' },
  spineAcross: { height: Stroke.line, width: '100%' },
  note: { ...Type.block.text.footnote },
});
