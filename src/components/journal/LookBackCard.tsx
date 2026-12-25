import { StyleSheet, View } from 'react-native';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils/alpha';
import { Corner } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type, Typography } from '@/constants/typography';
import type { LookBackPage } from '@/lib/journal-days';
import { openingWords } from '@/lib/journal-words';
import { useTheme } from '@/lib/theme';

/** One older page, in the reader's own words. */
export function LookBackCard({ page, title, onPress }: { page: LookBackPage; /** The reading it answers, or the note's name. */ title?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const { state: touchState, touch } = useTouchLight();
  return (
    <PressFade
      {...touch}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${page.when} you wrote: ${openingWords(page.words)}`}
      style={[styles.card, { backgroundColor: alpha(colors.accent, Tint.whisper), borderColor: alpha(colors.accent, Tint.wash) }]}
    >
      <TouchLight state={touchState} radius={Corner.cardNested} />
      <View pointerEvents="none" style={styles.words}>
        <Text style={[styles.when, { color: colors.accent }]}>{page.when}</Text>
        <Text style={[styles.quote, { color: colors.text }]} numberOfLines={4}>{page.words}</Text>
        {title ? <Text style={[styles.title, { color: colors.textMuted }]} numberOfLines={1}>{title}</Text> : null}
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Corner.cardNested, borderWidth: Stroke.line, padding: Spacing['5'] },
  words: { gap: Spacing['2'] },
  when: { ...Type.block.medium.footnote },
  quote: { ...Type.block.title.xl },
  title: { ...Typography.cardMeta },
});
