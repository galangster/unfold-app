import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/ui/AppText';
import { ChatCircleIcon } from '@/components/icons';
import { CompanionPersonalityOptions } from '@/components/companion/CompanionPersonalityOptions';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { SettingsReveal, SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';

export function CompanionPersonalitySection() {
  const { colors } = useTheme();
  const companionName = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
  const selected = useUnfoldStore((state) => resolveCompanionPersonality(state.user?.companionPersonality));
  const [open, setOpen] = useState(false);

  return (
    <>
      <SettingsSectionHeader label="Companion" />
      <View style={getSettingsCardStyle(colors)}>
        <SettingsRow
          icon={ChatCircleIcon}
          label={`How ${companionName ?? 'your Companion'} talks`}
          detail={COMPANION_PERSONALITIES.find((option) => option.value === selected)?.label}
          expanded={open}
          last={!open}
          onPress={() => {
            void Haptics.selectionAsync();
            setOpen(!open);
          }}
        />
        {open && (
          <SettingsReveal last>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Choose how {companionName ?? 'your Companion'} talks with you. Change it anytime. Your devotional writing stays the same.
            </Text>
            <CompanionPersonalityOptions bare />
          </SettingsReveal>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[20], paddingHorizontal: Spacing['4'], paddingTop: Spacing['4'] },
});
