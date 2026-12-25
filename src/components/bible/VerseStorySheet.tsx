import { StyleSheet, View } from 'react-native';
import { ChatCircleIcon, NotePencilIcon, WavesIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Sheet } from '@/components/ui/Sheet';
import { alpha } from '@/components/ui/utils/alpha';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { whenOf, type StoryPart } from '@/lib/verse-story';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What the reader already has with these verses, and the ways on from here. */
export function VerseStorySheet({ visible, reference, parts, companion, onClose, onOpen, onWrite, onAsk, onSit }: {
  visible: boolean;
  reference: string;
  parts: readonly StoryPart[];
  /** What the reader calls the companion, if they gave it a name. */
  companion: string | null;
  onClose: () => void;
  onOpen: (part: StoryPart) => void;
  onWrite: () => void;
  onAsk: () => void;
  /** Left out where there is no meditation on these verses. */
  onSit?: () => void;
}) {
  const { colors } = useTheme();
  const ways = [
    { label: 'Write', Icon: NotePencilIcon, onPress: onWrite },
    { label: companion ? `Ask ${companion}` : 'Ask the companion', Icon: ChatCircleIcon, onPress: onAsk },
    ...(onSit ? [{ label: 'Sit with it', Icon: WavesIcon, onPress: onSit }] : []),
  ];
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      bottomPadding={Spacing['4']}
      footer={(
        <View style={[styles.ways, { borderTopColor: colors.border }]}>
          {ways.map(({ label, Icon, onPress }) => (
            <PressFade key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.way}>
              <Icon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
              <Text style={[styles.wayText, { color: colors.textMuted }]}>{label}</Text>
            </PressFade>
          ))}
        </View>
      )}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{`You and ${reference}`}</Text>
      <View>
        <View style={[styles.line, { backgroundColor: alpha(colors.accent, Tint.line) }]} />
        {parts.map((part) => {
          const now = part.kind === 'reading' && part.today;
          const words = part.kind === 'reading' ? part.words : undefined;
          const what = part.kind === 'note' ? 'Your note' : words ? 'You wrote' : part.series;
          const when = whenOf(part.at)?.replace(/^in /, '');
          return (
            <PressFade key={part.key} accessibilityRole="button" onPress={() => onOpen(part)} style={styles.part}>
              <View style={styles.mark}>
                <View style={[styles.dot, { borderColor: colors.accent, backgroundColor: now ? colors.accent : colors.backgroundElevated }]} />
              </View>
              <View style={styles.words}>
                <Text style={[styles.when, { color: now ? colors.accent : colors.textMuted }]}>{when ? `${capital(when)} · ${what}` : what}</Text>
                <Text numberOfLines={3} style={[words ? styles.own : styles.name, { color: colors.text }]}>{words ? `“${words}”` : part.title}</Text>
                {words && part.kind === 'reading' ? <Text style={[styles.when, { color: colors.textMuted }]}>{`${part.series}, day ${part.dayNumber}`}</Text> : null}
              </View>
            </PressFade>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.sheetTitle, marginBottom: Spacing['4'] },
  line: { position: 'absolute', left: Spacing['1.5'] - Stroke.hair / 2, top: Spacing['6'], bottom: Spacing['12'], width: Stroke.line },
  part: { flexDirection: 'row', gap: Spacing['4'], paddingVertical: Spacing['3'] },
  mark: { width: Spacing['3'], paddingTop: Spacing['1'], alignItems: 'center' },
  dot: { width: Spacing['2.5'], height: Spacing['2.5'], borderRadius: Radius.full, borderWidth: Stroke.line },
  words: { flex: 1, gap: Spacing['1'] },
  when: { ...Type.block.text.footnote },
  name: { ...Type.block.title.lg },
  own: { ...Type.read.title.lg },
  ways: { flexDirection: 'row', borderTopWidth: Stroke.hair, paddingTop: Spacing['2'] },
  way: { flex: 1, minHeight: Size.action, alignItems: 'center', justifyContent: 'center', gap: Spacing['1'] },
  wayText: { ...Type.line.medium.xs },
});
