import { Pressable, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { pointerStyle } from '@/components/ui/utils/pointer';
import type { ColorTheme } from '@/constants/colors';
import { Corner } from '@/constants/radius';
import { PressOpacity, Spacing, Stroke, Reach } from '@/constants/spacing';
import { Type } from '@/constants/typography';

interface RecoveryButtonProps {
  label: string;
  onPress: () => void;
  colors: ColorTheme;
  testID: string;
  primary?: boolean;
  /** Confirms an erase that can't be undone. */
  destructive?: boolean;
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
  destructive = false,
  subtle = false,
  disabled = false,
}: RecoveryButtonProps) {
  const fill = disabled ? undefined : destructive ? colors.error : primary ? colors.accent : undefined;
  // Words such as "Resetting…" stay readable while the button waits.
  const textColor = disabled || subtle ? colors.textMuted : fill ? colors.contrastText ?? colors.background : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      hitSlop={Reach.close}
      style={({ pressed }) => [
        styles.button,
        pointerStyle(disabled),
        subtle
          ? styles.buttonSubtle
          : {
              backgroundColor: fill ?? (pressed ? colors.buttonBackgroundPressed : colors.buttonBackground),
              borderColor: fill ?? (pressed ? colors.borderFocused : colors.border),
              opacity: pressed && fill ? PressOpacity.default : 1,
            },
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
    borderRadius: Corner.button,
    borderWidth: Stroke.line,
    marginTop: Spacing['3'],
  },
  buttonSubtle: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    paddingVertical: Spacing['2'],
  },
  buttonText: {
    ...Type.line.strong.base,
  },
});
