import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { ActionRow, useChoiceAfterClose, type RowIcon } from './ActionRow';
import { Sheet } from './Sheet';

export interface SheetAction {
  id: string;
  Icon: RowIcon;
  title: string;
  detail?: string;
  destructive?: boolean;
  onPress: () => void;
}

/** What can be done with one thing, such as a series in the library. */
export function ActionSheet({ visible, title, actions, onClose }: {
  visible: boolean; title: string; actions: readonly SheetAction[]; onClose: () => void;
}) {
  const { colors } = useTheme();
  const { handleClosed, choose } = useChoiceAfterClose(onClose);
  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => (
        <View>
          <Text accessibilityRole="header" style={[Typography.sheetTitle, styles.title, { color: colors.text }]}>{title}</Text>
          {actions.map(({ id, onPress, ...action }) => (
            <ActionRow key={id} testID={`action-${id}`} {...action} onPress={choose(dismiss, onPress)} />
          ))}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: Spacing['3'] },
});
