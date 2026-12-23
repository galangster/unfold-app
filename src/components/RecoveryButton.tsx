import { Pressable, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { ColorTheme } from '@/constants/colors';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { DISABLED_OPACITY } from '@/components/ui/utils/constants';

interface RecoveryButtonProps {
  label: string;
  onPress: () => void;
  colors: ColorTheme;
  testID: string;
  primary?: boolean;
  subtle?: boolean;
  disabled?: boolean;
}

// Pressable with a style callback: no state writes during the press. A
// setState in onPressIn/onPressOut re-rendered mid-press and dropped the
// responder on react-native-web, so onPress never fired. Plain RN Pressable
// also needs no GestureHandlerRootView, which lives inside the boundary.
/** The button of the two screens that show when the app itself has failed. */
export function RecoveryButton({
  label,
  onPress,
  colors,
  testID,
  primary = false,
  subtle = false,
  disabled = false,
}: RecoveryButtonProps) {
  const textColor = subtle ? colors.textMuted : primary ? colors.accent : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        subtle
          ? styles.buttonSubtle
          : {
              backgroundColor: pressed ? colors.buttonBackgroundPressed : colors.buttonBackground,
              borderColor: primary ? colors.accent : pressed ? colors.borderFocused : colors.border,
            },
        disabled ? styles.buttonDisabled : null,
      ]}
    >
      <Text style={[styles.buttonText, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 220,
    alignItems: 'center',
    paddingVertical: Spacing['4'],
    paddingHorizontal: Spacing['8'],
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginTop: Spacing['3'],
  },
  buttonSubtle: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    paddingVertical: Spacing['2'],
  },
  buttonDisabled: {
    opacity: DISABLED_OPACITY,
  },
  buttonText: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.base,
  },
});
