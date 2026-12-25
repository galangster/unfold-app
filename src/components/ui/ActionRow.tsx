import { useCallback, useEffect, useRef, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Duration } from '@/constants/animations';
import { IconSize, IconWeight, Spacing, Stroke, Size } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { PressFade } from './PressFade';

export type RowIcon = ComponentType<{ size?: number; color?: string; weight?: 'light' }>;

/** One thing to do in a sheet: an icon, what it does, and a quiet line about it. */
export function ActionRow({ Icon, title, detail, destructive = false, onPress, testID }: {
  Icon: RowIcon; title: string; detail?: string; destructive?: boolean; onPress: () => void; testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <PressFade
      testID={testID}
      onPress={() => { Touch.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join('. ')}
      style={[actionRowStyles.row, { borderBottomColor: colors.border }]}
    >
      <Icon size={IconSize.lg} color={destructive ? colors.error : colors.accent} weight={IconWeight.base} />
      <View style={actionRowStyles.words}>
        <Text style={[Typography.uiLg, { color: destructive ? colors.error : colors.text }]}>{title}</Text>
        {detail ? <Text style={[actionRowStyles.detail, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
    </PressFade>
  );
}

/**
 * Runs a choice once its sheet is gone. iOS drops a sheet, alert or screen that
 * opens while this one is still leaving.
 */
export function useChoiceAfterClose(onClose: () => void) {
  const pending = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const handleClosed = useCallback(() => {
    onClose();
    const action = pending.current;
    pending.current = null;
    if (action) timer.current = setTimeout(action, Duration.fast);
  }, [onClose]);
  /** The first choice wins; another tap while the sheet leaves does nothing. */
  const choose = useCallback((dismiss: () => void, action: () => void) => () => {
    if (pending.current) return;
    pending.current = action;
    dismiss();
  }, []);
  return { handleClosed, choose };
}

/** The row's layout, for a row that holds more than one thing to press. */
export const actionRowStyles = StyleSheet.create({
  row: {
    minHeight: Size.rowLarge,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['4'],
    paddingVertical: Spacing['3'],
    borderBottomWidth: Stroke.hair,
  },
  words: { flex: 1 },
  detail: { ...Typography.uiMd, marginTop: Spacing['0.5'] },
});
