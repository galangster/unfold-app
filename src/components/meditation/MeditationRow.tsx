import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { BookmarkSimpleIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { lengthsOf, minutesOf, type Length, type Meditation } from '@/lib/meditation/model';
import { useTheme } from '@/lib/theme';

/** How long it is at the reader's own length, or as short as it only comes. */
export const minutesFor = (one: Meditation, length: Length): number =>
  minutesOf(one.practice, lengthsOf(one.practice).includes(length) ? length : 'short');

/** One meditation in a list. `note` takes the place of its passage and length, such as how much is left. */
export const MeditationRow = memo(function MeditationRow({ meditation, length, saved = false, note, first = false, onPress }: {
  meditation: Meditation;
  length: Length;
  saved?: boolean;
  note?: string;
  /** No line above it. */
  first?: boolean;
  onPress: (meditation: Meditation) => void;
}) {
  const { colors } = useTheme();
  const detail = note ?? `${meditation.reference} · ${minutesFor(meditation, length)} min`;
  return (
    <PressFade
      onPress={() => onPress(meditation)}
      accessibilityRole="button"
      accessibilityLabel={`${meditation.title}. ${detail}${saved ? '. Saved' : ''}`}
      accessibilityHint={meditation.line}
      style={[styles.row, first ? null : { borderTopWidth: Stroke.hair, borderTopColor: colors.border }]}
      testID={`meditation-${meditation.id}`}
    >
      <View style={styles.words}>
        <Text style={[styles.title, { color: colors.text }]}>{meditation.title}</Text>
        <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text>
      </View>
      {saved ? <BookmarkSimpleIcon size={IconSize.md} color={colors.accent} weight={IconWeight.on} /> : null}
    </PressFade>
  );
});

const styles = StyleSheet.create({
  row: { minHeight: Size.rowTall, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], paddingVertical: Spacing['3'] },
  words: { flex: 1, gap: Spacing['0.5'] },
  title: { ...Type.block.title.xl },
  detail: { ...Typography.cardMeta },
});
