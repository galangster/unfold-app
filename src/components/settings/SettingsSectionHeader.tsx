import { createContext, useContext } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { ViewStyle } from 'react-native';
import { Corner } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** True on a page that shows one group and already carries its name at the top. */
export const GroupNamedByPage = createContext(false);

/** Section label rendered above each grouped settings card. */
export function SettingsSectionHeader({ label }: { label: string }) {
  const { colors } = useTheme();
  if (useContext(GroupNamedByPage)) return null;
  return (
    <View>
      <Text
        accessibilityRole="header"
        style={{
          ...Typography.sectionHeader,
          color: colors.text,
          marginBottom: Spacing['3'],
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Grouped-card chrome shared by the settings section cards. */
export function getSettingsCardStyle(colors: { backgroundElevated: string; border: string }): ViewStyle {
  return {
    backgroundColor: colors.backgroundElevated,
    borderRadius: Corner.cardPanel,
    borderWidth: Stroke.line,
    borderColor: colors.border,
    marginBottom: Spacing['6'],
  };
}
