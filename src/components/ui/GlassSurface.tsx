import React, { useMemo } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '@/lib/theme';
import { Corner } from '@/constants/radius';
import { GLASS } from '@/constants/today-surfaces';
import { alpha } from './utils';
import { Fixed } from '@/constants/colors';
import { Stroke } from '@/constants/spacing';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  testID?: string;
  blurTestID?: string;
} & Omit<ViewProps, 'style' | 'children' | 'testID'>;

export function GlassSurface({
  children,
  style,
  radius = Corner.cardLead,
  testID,
  blurTestID = 'glass-surface-blur',
  ...rest
}: Props) {
  const { colors, isDark } = useTheme();
  const mode = isDark ? 'dark' : 'light';
  const isIOS = Platform.OS === 'ios';
  const outerStyle = useMemo(() => ({
    borderRadius: radius,
    overflow: 'hidden' as const,
    borderWidth: Stroke.hair,
    borderColor: alpha(colors.text, GLASS.borderAlpha[mode]),
    backgroundColor: alpha(
      colors.backgroundElevated,
      isIOS ? GLASS.tintAlpha[mode] : GLASS.androidTintAlpha,
    ),
  }), [mode, radius, colors.text, colors.backgroundElevated]);
  const highlightStyle = useMemo(() => ({
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    height: Stroke.line,
    backgroundColor: alpha(Fixed.white, GLASS.highlightAlpha[mode]),
  }), [mode, radius, colors.text, colors.backgroundElevated]);

  return (
    <View
      testID={testID}
      {...rest}
      style={[outerStyle, style]}
    >
      {isIOS ? (
        <BlurView
          pointerEvents="none"
          intensity={GLASS.blurIntensity[mode]}
          tint={mode}
          style={StyleSheet.absoluteFill}
          testID={blurTestID}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={highlightStyle}
      />
      {children}
    </View>
  );
}
