/**
 * The full-screen state for something that is not here: a removed entry, a
 * series this device no longer holds, a link that leads nowhere. It says what
 * happened, then gives one clear way on, so no reader is left on a blank page.
 *
 * The caller owns the screen around it (safe area, header, background).
 */
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

interface MissingContentProps {
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  testID?: string;
}

export function MissingContent({ title, message, actionLabel, onAction, testID }: MissingContentProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container} testID={testID}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
      <Button size="lg" label={actionLabel} onPress={onAction} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['10'],
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    textAlign: 'center',
    marginBottom: Spacing['3'],
  },
  message: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    textAlign: 'center',
  },
  action: { marginTop: Spacing['6'] },
});
