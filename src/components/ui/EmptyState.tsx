/**
 * The one look for "nothing here" and "that didn't work": an icon, what
 * happened, what it means, and at most one filled button.
 *
 * It lays out its own content only. The caller owns the space around it: a
 * page centers it, a list puts it where the rows would be.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { MarkGlow } from '@/components/light/MarkGlow';
import { Button } from '@/components/ui/Button';
import type { WarningCircleIcon } from '@/components/icons';
import { Type } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { IconSize, Spacing, IconWeight, Page, Size, Measure } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Tint } from '@/constants/tint';

interface EmptyStateProps {
  icon: typeof WarningCircleIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  /** Inside a sheet or a list, where a page-sized title would shout. */
  compact?: boolean;
  /** Suggestions, progress or quieter ways on. They sit under the button. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function EmptyState({ icon: Icon, title, message, actionLabel, onAction, actionDisabled, compact, children, style, testID }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, style]} testID={testID}>
      <View style={[styles.icon, compact && styles.iconCompact, { backgroundColor: alpha(colors.accent, Tint.wash) }]}>
        <MarkGlow size={compact ? Size.field : WELL} />
        <Icon size={compact ? IconSize['2xl'] : IconSize['3xl']} color={colors.accent} weight={IconWeight.base} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact, { color: colors.text }]}>{title}</Text>
      {message ? <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button size="lg" label={actionLabel} onPress={onAction} disabled={actionDisabled} style={styles.action} />
      ) : null}
      {children}
    </View>
  );
}

const WELL = 64;

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingHorizontal: Page.gutter },
  icon: {
    width: WELL,
    height: WELL,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['5'],
  },
  iconCompact: { width: Size.field, height: Size.field, marginBottom: Spacing['3'] },
  title: {
    ...Type.block.title['2xl'],
    textAlign: 'center',
  },
  titleCompact: { ...Type.block.title.lg },
  message: {
    ...Type.block.text.subhead,
    textAlign: 'center',
    maxWidth: Measure.note,
    marginTop: Spacing['2'],
  },
  action: { marginTop: Spacing['6'] },
});
