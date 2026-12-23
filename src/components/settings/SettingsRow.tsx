import { View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { AppText as Text } from '@/components/ui/AppText';
import { CaretRightIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

/** One row of a grouped settings card that opens something. */
export function SettingsRow({ icon: RowIcon, label, detail, onPress, opensLink = false, last = false }: {
  icon: typeof CaretRightIcon;
  label: string;
  detail?: string;
  onPress: () => void;
  /** Leaves the app, so VoiceOver calls it a link. */
  opensLink?: boolean;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole={opensLink ? 'link' : 'button'}
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing['4'],
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View
        style={{
          width: 36, height: 36, borderRadius: Radius.chip,
          backgroundColor: colors.buttonBackground,
          justifyContent: 'center', alignItems: 'center',
        }}
      >
        <RowIcon size={IconSize.lg} color={colors.text} weight="light" />
      </View>
      <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>{label}</Text>
        {detail ? (
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
            {detail}
          </Text>
        ) : null}
      </View>
      <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
    </TouchableOpacity>
  );
}
