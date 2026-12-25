import { DEVICE_WORD } from '@/lib/device-word';
import { StyleSheet, View } from 'react-native';
import { BookOpenTextIcon, CreditCardIcon, GearSixIcon, GiftIcon, NotePencilIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { useChoiceAfterClose } from '@/components/ui/ActionRow';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Gap, IconSize, IconWeight, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

const GOES = [
  { Icon: BookOpenTextIcon, words: 'Your readings, highlights and saved verses' },
  { Icon: NotePencilIcon, words: 'Your journal, check-ins and companion chats' },
  { Icon: GearSixIcon, words: 'Your name, picture, settings and reminders' },
] as const;

const STAYS = [
  { Icon: CreditCardIcon, words: 'Your subscription. Restore it in Unfold, or cancel it in the App Store' },
  { Icon: GiftIcon, words: 'Gift records, unless you delete your gift account first' },
] as const;

/** What erasing takes and what it leaves, before the question that cannot be undone. */
export function EraseEverythingSheet({ visible, onClose, onErase }: {
  visible: boolean; onClose: () => void; onErase: () => void;
}) {
  const { colors } = useTheme();
  const { handleClosed, choose } = useChoiceAfterClose(onClose);
  const group = (title: string, rows: readonly { Icon: typeof GearSixIcon; words: string }[], color: string) => (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.label, { color: colors.textMuted }]}>{title}</Text>
      {rows.map(({ Icon, words }) => (
        <View key={words} style={styles.row}>
          <Icon size={IconSize.lg} color={color} weight={IconWeight.base} />
          <Text style={[styles.words, { color: colors.text }]}>{words}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => (
        <View style={styles.sheet}>
          <Text accessibilityRole="header" style={[Typography.sheetTitle, { color: colors.text }]}>Erase everything?</Text>
          {group(`Goes from this ${DEVICE_WORD} and Unfold’s servers`, GOES, colors.error)}
          {group('Stays', STAYS, colors.textMuted)}
          <View style={styles.buttons}>
            <Button variant="destructive" size="lg" fullWidth haptic={false} label="Erase everything" onPress={choose(dismiss, onErase)} testID="erase-continue" />
            <Button variant="ghost" quiet fullWidth haptic={false} label="Keep everything" onPress={dismiss} testID="erase-cancel" />
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: Spacing['6'] },
  group: { gap: Gap.inside },
  label: { ...Type.block.medium.footnote },
  row: { flexDirection: 'row', gap: Spacing['3'] },
  words: { flex: 1, ...Type.block.text.subhead },
  buttons: { gap: Spacing['2'] },
});
