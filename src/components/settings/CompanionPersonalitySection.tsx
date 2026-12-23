import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { CompanionPersonalityOptions } from '@/components/companion/CompanionPersonalityOptions';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { SettingsSectionHeader } from './SettingsSectionHeader';

export function CompanionPersonalitySection() {
  const { colors } = useTheme();
  const companionName = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));

  return (
    <>
      <SettingsSectionHeader label="Companion" />
      <Text style={[styles.description, { color: colors.textMuted }]}>
        Choose how {companionName ?? 'your Companion'} talks with you. Change it anytime. Your devotional writing stays the same.
      </Text>
      <CompanionPersonalityOptions />
    </>
  );
}

const styles = StyleSheet.create({
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20], marginBottom: Spacing['3'] },
});
