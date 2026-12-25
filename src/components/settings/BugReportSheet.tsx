import { DEVICE_WORD } from '@/lib/device-word';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useChoiceAfterClose } from '@/components/ui/ActionRow';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Gap, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** Asks before a report leaves the phone, and for a word on what went wrong. */
export function BugReportSheet({ visible, onClose, onSend }: {
  visible: boolean;
  onClose: () => void;
  /** Runs once the sheet is gone. Without a note it gets nothing. */
  onSend: (note: string | undefined) => void;
}) {
  const { colors } = useTheme();
  const [note, setNote] = useState('');
  const { handleClosed, choose } = useChoiceAfterClose(() => {
    setNote('');
    onClose();
  });
  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => (
        <View style={styles.page}>
          <View style={styles.words}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Report a bug</Text>
            <Text style={[styles.message, { color: colors.textMuted }]}>
              It includes details about this {DEVICE_WORD} and the app. Add a note if you like.
            </Text>
          </View>
          <Input
            value={note}
            onChangeText={setNote}
            multiline
            placeholder="What went wrong?"
            accessibilityLabel="What went wrong"
            accessibilityHint="You can leave this empty."
            testID="bug-report-note"
            containerStyle={styles.field}
          />
          <View style={styles.actions}>
            <Button label="Send" fullWidth testID="bug-report-send" onPress={choose(dismiss, () => onSend(note.trim() || undefined))} />
            <Button label="Not now" variant="ghost" quiet fullWidth testID="bug-report-cancel" onPress={dismiss} />
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { gap: Spacing[5] },
  words: { gap: Gap.inside },
  title: { ...Typography.sheetTitle },
  message: { ...Type.read.text.sm },
  field: { minHeight: 110, maxHeight: 220 },
  actions: { gap: Spacing[2] },
});
