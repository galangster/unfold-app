import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { BookBookmarkIcon, TextAaIcon } from '@/components/icons';
import { Corner } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Type } from '@/constants/typography';

export function CompactEditorToolbar({
  onOpenFormatting,
  onInsertScripture,
  formattingExpanded = false,
}: {
  onOpenFormatting: () => void;
  onInsertScripture: () => void;
  formattingExpanded?: boolean;
}) {
  const { colors } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const stackActions = fontScale >= 1.3 || width < 360;

  return (
    <View
      testID="compact-editor-toolbar"
      style={[
        styles.container,
        { backgroundColor: colors.backgroundElevated, borderColor: colors.border },
      ]}
    >
      <PressFade
        accessibilityRole="button"
        accessibilityLabel={formattingExpanded ? 'Close formatting' : 'Formatting'}
        accessibilityState={{ expanded: formattingExpanded }}
        onPress={onOpenFormatting}
        style={[styles.action, stackActions && styles.actionStacked]}
      >
        <TextAaIcon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
        <Text style={[styles.label, { color: colors.text }]}>Formatting</Text>
      </PressFade>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <PressFade
        accessibilityRole="button"
        accessibilityLabel="Insert Scripture"
        onPress={onInsertScripture}
        style={[styles.action, stackActions && styles.actionStacked]}
      >
        <BookBookmarkIcon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
        <Text style={[styles.label, { color: colors.text }]}>Insert Scripture</Text>
      </PressFade>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: Size.touch,
    marginHorizontal: Spacing['3'],
    borderRadius: Corner.cardPanel,
    borderWidth: Stroke.line,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: Size.touch,
    paddingHorizontal: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  actionStacked: {
    flexDirection: 'column',
    paddingVertical: Spacing['1.5'],
    gap: Spacing['1'],
  },
  divider: {
    width: Stroke.hair,
    marginVertical: Spacing['2'],
  },
  label: {
    flexShrink: 1,
    ...Type.block.medium.footnote,
    textAlign: 'center',
  },
});
