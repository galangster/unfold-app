import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { forgetSearches, recentSearches } from '@/lib/bible-recent-searches';
import { useTheme } from '@/lib/theme';

const SUGGESTED = ['love', 'peace', 'forgiveness', 'hope', 'strength'];

export function SearchChips({ words, onPick, centered = false }: { words: readonly string[]; onPick: (words: string) => void; centered?: boolean }) {
  return (
    <View style={[styles.chips, centered && styles.centered]}>
      {words.map((one) => (
        <Chip key={one} variant="suggestion" size="touch" label={one} onPress={() => onPick(one)} accessibilityLabel={`Search for ${one}`} />
      ))}
    </View>
  );
}

export function SuggestedSearches({ onPick }: { onPick: (words: string) => void }) {
  return <SearchChips words={SUGGESTED} onPick={onPick} centered />;
}

/** Before anything is typed: what was looked for lately, and words to start with. */
export function SearchPrompt({ onPick, onlyRecent = false }: {
  onPick: (words: string) => void;
  /** No suggestions, where the page has something of its own to show. */
  onlyRecent?: boolean;
}) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const [recent, setRecent] = useState(recentSearches);
  if (onlyRecent && recent.length === 0) return null;
  return (
    <Animated.View entering={entering(Arrive.quick())} style={styles.box}>
      {recent.length > 0 ? (
        <View style={styles.group}>
          <View style={styles.line}>
            <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>Recent searches</Text>
            <Button
              variant="ghost"
              quiet
              size="sm"
              label="Clear"
              accessibilityLabel="Clear recent searches"
              onPress={() => {
                forgetSearches();
                setRecent([]);
              }}
            />
          </View>
          <SearchChips words={recent} onPick={onPick} />
        </View>
      ) : null}
      {onlyRecent ? null : (
        <View style={styles.group}>
          <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>Try a word or a theme</Text>
          <SearchChips words={SUGGESTED} onPick={onPick} />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing['6'], paddingHorizontal: Page.gutter, paddingBottom: Spacing['5'] },
  group: { gap: Spacing['3'] },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { ...Type.line.text.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] },
  centered: { justifyContent: 'center', marginTop: Spacing['6'] },
});
