/**
 * Says what a reply kept about the reader, and opens the page where they can
 * remove it. It goes once the note is forgotten.
 */
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { HeartIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { resolveCompanionMemory } from '@/lib/companion-notes';
import { Touch } from '@/lib/haptics';
import { smartQuotes } from '@/lib/smart-quotes';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export function RememberedLine({ notes }: { notes: readonly string[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  // A string, so the row re-renders only when one of these notes comes or goes.
  const kept = useUnfoldStore((state) =>
    resolveCompanionMemory(state.user?.companionMemory).notes.filter(({ id }) => notes.includes(id)).map(({ text }) => text).join(' '),
  );
  if (!kept) return null;

  return (
    <PressScale
      testID="companion-remembered"
      onPress={() => {
        Touch.tap();
        router.push('/companion-memory');
      }}
      accessibilityRole="button"
      accessibilityLabel={`Remembered: ${kept}`}
      accessibilityHint="Opens everything the companion remembers"
      style={styles.line}
    >
      <HeartIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.firm} />
      <Text numberOfLines={2} style={[styles.words, { color: colors.textMuted }]}>{`Remembered: ${smartQuotes(kept)}`}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing['2'],
    minHeight: Size.touch,
    marginTop: Spacing['2'],
  },
  words: { ...Typography.cardMeta, flexShrink: 1, textDecorationLine: 'underline' },
});
